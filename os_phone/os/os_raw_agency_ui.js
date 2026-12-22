// ----------------------------------------------------------------
// [檔案] os_phone/os/os_raw_agency_ui.js
// 職責：「素顏企劃 RAW」的畫面。規則在 os_raw_agency.js（OS_RAW，要排在這支前面）。
//   入口：手機殼「素顏企劃」→ AureliaControlCenter.launchGameApp('raw') → OS_RAW_UI.launch(container)。
//   版面：課表模式＝左邊桌上散著拍立得（點了換人）、右邊課表木板，小人在木板左上角的小窗；木板收起來＝房間模式（宿舍／排練室／辦公室）鋪滿。
//   進遊戲先看到辦公室（os_raw_office.js 畫，要排在這支前面）：家具就是入口，白板＝通告、軟木板＝名片盒、筆電＝論壇週報、
//   電話＝來電和星探、檔案櫃＝練習生資料夾、保險箱＝帳本。
//   課表旁邊一排拍立得（試鏡照，沒照片的用衣櫥頭像）點了換人；課表下面「待排區」放通告、企劃、成員請求、約見面的方塊，
//   拖進日期格佔連續幾天、拖出來放回去（規則在 OS_RAW 的 trayBlocks／canPlace／placeBlock／unplace）。
//   通告抽屜、全團課表、週報、星探、帳本、Demo 試聽、公演都是浮在上面的單子，不換頁；週日外出開奧瑞亞大地圖。
//   小人走 LobbyEmber.look（跟大廳共用排隊和快取）；拿不到衣櫥（網頁版、朋友的酒館）就畫名字第一個字。
//   畫面上的小人每 0.1 秒重畫一格：主畫面只畫一位，房間模式全員但放慢到 0.16 秒；容器拆掉就停。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const R = () => win.OS_RAW || window.OS_RAW;
    // 寫戲那幾通（偶遇、團員小事件、主戲、結局、這週的戲）在酒館會帶寫作預設：預設條目照帶，但抓聊天的巨集清掉（OS_SIDE_PLAY.ask 的 noChat），
    //   再寫明這場在素顏企劃自己的時間線，不接主線。預設裡常有「以下是用户最新输入」這種框，清空後模型可能還是會往主線想，所以兩邊都要
    const RAW_ALONE = { noChat: true };
    const rawTime = () => { const st = R() && R().get ? R().get() : null; return `【時間】這場戲發生在素顏企劃自己的時間線（第 ${(st && st.week) || 1} 週）。世界觀和人物設定照用，但跟主線故事分開：不接續、不推進任何主線劇情；前面預設裡提到的歷史故事、用戶最新輸入都跟這場無關，只照這裡的指示寫。劇本、選擇、旁白一律用繁體中文。`; };
    const E = () => win.LobbyEmber || window.LobbyEmber;

    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fa = (name) => `<i class="fa-solid ${esc(name)}" aria-hidden="true"></i>`;
    const money = (n) => 'ℛ ' + Math.round(n).toLocaleString();
    const payLabel = (trainee = R().get().stage < 3) => trainee ? '生活費' : '薪水';
    const weeklyPayLabel = () => R().get().stage < 3 ? '每週生活費' : '週薪';
    const wait = (ms) => new Promise(r => setTimeout(r, ms));

    let root = null, offEmit = null, timer = 0, toastT = 0;
    const ui = { sel: null, brush: 'vocal', room: true, place: 'office', dormRoom: 'dorm_common', running: false, skip: false, day: -1, fx: {}, openJob: null, painting: false, pick: null, drag: null, home: true };

    // ── 試鏡照長相（規則層 LOOKS 的英文）→ 衣櫥小人：髮型對最像的那頂常客頭（只拿年輕、三面都齊的那幾頂）、髮色、膚色
    const HEAD_OF = {
        boy: {
            'short messy layered hair with a soft fringe': 'trades-man', 'ear-length hair with center-parted curtain bangs': 'fashion-man',
            'two-block cut with a textured top': 'street-man', 'wavy medium-length hair tucked behind the ears': 'creative-man',
            'short tousled hair swept up off the forehead': 'traveler-man', 'nape-length wolf cut': 'creative-man',
            'neat side-parted short hair': 'office-man', 'shaggy hair long enough to cover the ears': 'student-boy',
            'short buzz cut with a sharp hairline': 'street-man', 'loose curly hair with heavy bangs': 'creative-man',
        },
        girl: {
            'shoulder-length bob with see-through bangs': 'trades-woman', 'long straight hair with blunt bangs': 'street-woman',
            'high ponytail with face-framing strands': 'student-girl', 'long wavy hair with a deep side part': 'creative-woman',
            'short pixie cut': 'office-woman', 'low twin tails with soft bangs': 'traveler-woman', 'half-up bun with loose waves': 'student-girl',
            'collarbone-length layered hush cut': 'fashion-woman', 'chin-length bob tucked behind one ear': 'trades-woman',
            'long hair in a loose side braid': 'traveler-woman',
        },
    };
    // 髮色是頭髮主色（中間調），陰影、高光由 lobby_ember.js 照原本那頂的明暗關係推
    const HAIR_HEX = {
        'jet black': '2a2830', 'dark brown': '4a352c', 'chestnut brown': '7b4c35', 'ash grey': '8f8d94', 'platinum blonde': 'e8dbb5', 'blue-black': '262c40',
        'copper red': 'b0532f', 'honey brown': 'b0814a', 'dusty pink-brown': 'a87470', 'silver white': 'dcdee6', 'dark navy': '2c3758', 'warm caramel': 'a8703f',
        'silver blue': '9fb4d6',   // 只給世界書裡現成的人用（規則層 FIXED），模型的清單沒有
    };
    // 衣櫥色票的 caramel 偏深，插畫的 tan 其實只是小麥色；中性那排（sand、olive）在小人身上是灰黃、沒血色，一律對到帶紅的暖色（深的小麥、淺的蜜桃和粉杏）
    const SKIN_OF = { fair: 'peach', light: 'pinkpeach', 'warm beige': 'pinkpeach', tan: 'wheat', olive: 'wheat', golden: 'wheat' };
    const SKIN_DEF = 'peach';
    // 眼睛（12-11）：顏色照試鏡照那個（衣櫥入口 eyeColor 換色 0.1 秒）；款式從衣櫥 eyeSets 挑六款，每人照 id 固定一款。
    //   男團用細長的「跑團帥氣眼」、女團用大眼有睫毛的 LoRA 那六款；原本的眼色（紅、粉、藍）一律被試鏡照的顏色蓋掉。
    //   每款每台裝置第一次用要等衣櫥做一次（約 10～20 秒），之後衣櫥快取。長相 id 第六格「款式~hex」（lobby_ember.js 的 _parseMix）
    const EYE_HEX = { 'dark brown': '4a2e1f', hazel: '8a6a3a', grey: '6f7a86', amber: 'c07a1e', 'deep green': '2f6b4a', 'light brown': '9a6a44' };
    const EYE_SETS = {
        boy: ['跑團帥氣眼 04', '跑團帥氣眼 07', '跑團帥氣眼 12', '跑團帥氣眼 13', '跑團帥氣眼 21', '跑團帥氣眼 24'],
        girl: ['LoRA 鮑伯頭', 'LoRA 包包頭', 'LoRA 縱捲雙馬尾', 'LoRA 側編辮', 'LoRA 編髮冠', 'LoRA 單眼遮髮'],
    };

    // ── 衣櫥小人：長相分配、角色快取、畫一格
    // 一段 svg 裡自己定義的 id 全部加同一個尾巴（引用的 url(#…)、href="#…" 跟著改；引用外面的不動）
    let idSeq = 0;
    function uniqIds(svg) {
        if (!svg) return svg;
        const ids = new Set(); svg.replace(/\sid="([^"]+)"/g, (m, id) => { ids.add(id); return m; });
        if (!ids.size) return svg;
        const sfx = '-u' + (++idSeq).toString(36);
        return svg.replace(/(\sid=")([^"]+)(")/g, (m, a, id, c) => a + id + sfx + c)
            .replace(/url\((['"]?)#([^)'"]+)\1\)/g, (m, q, id) => ids.has(id) ? 'url(' + q + '#' + id + sfx + q + ')' : m)
            .replace(/(href=")#([^"]+)(")/g, (m, a, id, c) => ids.has(id) ? a + '#' + id + sfx + c : m);
    }
    const Looks = {
        rt: null, tried: false, faces: new Map(),
        female: (id) => { const s = String(id || ''); const head = s.indexOf('mix:') === 0 ? s.slice(4).split('|')[0] : s; return /-(woman|girl)$/.test(head); },
        // 練習生要年輕：常客裡退休族、富豪那兩款是中年長相，頭和衣服都不拿
        young: (id) => { const s = String(id || ''); const parts = s.indexOf('mix:') === 0 ? s.slice(4).split('|').slice(0, 2) : [s]; return parts.every(p => !/^(retired|wealthy)-/.test(p)); },
        async init() {
            if (this.tried) return this.rt;
            this.tried = true;
            try { if (E() && E().runtime) this.rt = await E().runtime(); } catch (e) { this.rt = null; }
            return this.rt;
        },
        // 星探候選人（和簽下來、有試鏡照的）照照片那組長相拼：髮型挑最像的常客頭、髮色把頭髮染成那色、膚色照色票、衣服借一位常客的。
        //   長相 id 'mix:頭|衣服|膚色|髮色hex'（lobby_ember.js 的拼法多一格染髮）。開局那位沒有照片，照舊用常客原樣。
        fromApp(app, girl, guests) {
            const a = app || {};
            const head = (girl ? HEAD_OF.girl : HEAD_OF.boy)[a.hair];
            const h = guests.includes(head) ? head : guests[Math.floor(Math.random() * guests.length)];
            const others = guests.filter(g => g !== h);
            const outfit = others.length ? others[Math.floor(Math.random() * others.length)] : h;
            const dye = HAIR_HEX[a.hairColor] || HAIR_HEX['dark brown'];
            return 'mix:' + h + '|' + outfit + '|' + (SKIN_OF[a.skin] || SKIN_DEF) + '|' + dye;
        },
        dyed: (id) => /^mix:[^|]*\|[^|]*\|[^|]*\|[0-9a-f]{6}(\|[^|]*)?(\|[^|]*)?$/i.test(String(id || '')),
        // 眼睛那格：款式照 id 雜湊固定一款、顏色照試鏡照
        eyeSeg(m, girl) {
            const list = EYE_SETS[girl ? 'girl' : 'boy'];
            let h = 0; for (const ch of String(m.id || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
            return list[h % list.length] + '~' + (EYE_HEX[m.app && m.app.eyes] || '');
        },
        withEyes(look, m, girl) {
            const a = String(look).slice(4).split('|');
            while (a.length < 5) a.push('');
            a[5] = this.eyeSeg(m, girl);
            return 'mix:' + a.join('|');
        },
        // 每位練習生配一個衣櫥長相：先用常客（團別相同），用完再拼路人；存進存檔，之後固定
        async assign() {
            const st = R().get();
            if (!this.rt || !st || !st.team) return false;
            const girl = st.team === 'girl';
            const guests = this.rt.cast().filter(g => g.kind === 'guest' && this.female(g.id) === girl && this.young(g.id)).map(g => g.id);
            const pool = st.scoutPool || [];
            const people = st.members.concat(pool);
            const used = new Set(people.map(m => m.look).filter(Boolean));
            let changed = false;
            for (const m of people) {
                if (m.app && this.dyed(m.look)) {   // 已存檔的長相照現在的膚色對照表換掉膚色那格（對照表改過，舊檔才跟得上）
                    const p = m.look.slice(4).split('|'), want = SKIN_OF[m.app.skin] || SKIN_DEF;
                    if (p[2] !== want) { p[2] = want; m.look = 'mix:' + p.join('|'); changed = true; }
                    if (!p[5]) { m.look = this.withEyes(m.look, m, girl); changed = true; }   // 12-11 以前配的：補上眼睛那格
                }
                if (m.app && guests.length && (m.photo || pool.includes(m)) && !this.dyed(m.look)) {
                    m.look = this.withEyes(this.fromApp(m.app, girl, guests), m, girl); used.add(m.look); changed = true;
                    continue;
                }
                if (m.look) continue;
                let id = guests.find(g => !used.has(g));
                for (let i = 0; !id && i < 16 && E().mixLook; i++) { const x = await E().mixLook(); if (x && this.female(x) === girl && this.young(x) && !used.has(x)) id = x; }
                if (!id && guests.length) id = guests[Math.floor(Math.random() * guests.length)];
                if (id) { m.look = id; used.add(id); changed = true; }
            }
            if (changed) R().save();
            return changed;
        },
        char(look) {
            if (!look || !this.rt || !E() || !E().look) return Promise.resolve(null);
            // 角色只留在大廳那份快取，取用時才會經過喚醒，也不會拿到大廳已收掉的角色。
            return E().look(look).then(v => v && v.c);
        },
        // 頭像（靜態一格）。每次交出去都換一組 id：同一張臉同時放在好幾處（監控底下那排、課表拍立得、企劃單子…）時，
        //   url(#id) 會拿整頁第一個同名的；那份若在藏起來（display:none）的地方，漸層、遮罩畫不出來＝臉變色、沒眼睛
        async face(look, expr) {
            const k = look + '|' + (expr || 'calm');
            if (this.faces.has(k)) return uniqIds(this.faces.get(k));
            const c = await this.char(look);
            if (!c) return '';
            let svg = '';
            try { svg = c.frame({ view: 'front', t: 0, motion: 'idle', expr: expr || 'calm' }); } catch (e) { svg = ''; }
            if (svg) this.faces.set(k, svg);
            return uniqIds(svg);
        },
    };

    // ── 偶遇的人：週日去徒步區／舞蹈教室／河濱公園，規則層決定碰到什麼樣的人（練習生候選人或幫手），
    //   這裡叫模型把他寫成一個人（一次外出最多一通，task raw_meet）。沒寫成就當作這次沒碰到人，不拿小清單拼。
    const Meet = {
        busy: false,
        HELP_EN: { choreo: 'a freelance choreographer who teaches classes', vocal: 'a vocal coach or session singer', stylist: 'a stylist or someone who makes and alters clothes', photo: 'a photographer who shoots for small brands and friends', driver: 'someone who drives a van for deliveries and odd jobs' },
        SPOT_EN: { street: 'a busy pedestrian street on a weekend, with buskers and people handing out flyers', dance: 'a rented dance studio where classes run back to back', park: 'a riverside park, people walking dogs and jogging' },
        SYS: [
            '你要替一款偶像經紀公司養成遊戲寫「經紀人週日出門時偶然遇到的一個人」。遊戲設定在一座虛構的現代城市。玩家是一個快被母公司砍掉的練習生班的經紀人，週日帶著練習生出門辦點事，碰巧認識了這個人。',
            '這不是星探面試：對方不知道你在找人，你也不能一見面就說要簽他。這次只是認識，他留了一張名片給你，之後要慢慢熟起來。',
            '<person> 裡寫了在哪裡遇到、他大概是什麼樣的人（可能成為練習生的人，或是之後能來幫忙的人）、性別。有 about 的是這個世界裡已經有的人，名字、年紀、身分、個性、外表、他跟誰認識全部照 about 寫，不准改、不准加感情線；長相那幾項不用寫。',
            '',
            '全部用繁體中文寫下面這些：',
            '- name：中文全名或大家怎麼叫他（有給名字就原封不動抄）。新的人兩到三個字，像在華語城市長大的人真的會叫的名字，不要跟 <taken> 裡的名字共用字，不要網路小說那種輕飄飄的名字。',
            '- age：數字。可能成為練習生的人 16 到 23；幫手 20 到 45。',
            '- title：他現在的身分，五到十個字（例如「夜市飲料攤打工」「接案編舞老師」）。',
            '- card：他名片上印的字，一行，像真的名片：名字、身分，可以有一個小小的個人細節；不要寫電話、網址、社群帳號。',
            '- found：你們怎麼遇到的，用「你」稱呼經紀人。要有現場的小事：一點誤會、一個小麻煩、一句意外的對話，最後他為什麼把名片給你。三到五句。',
            '- life：他現在怎麼過日子：住哪、做什麼、一天怎麼過、身邊有誰。兩三句。',
            '- personality：他跟人相處的樣子，一個優點和一個讓人頭痛的地方，最好是同一件事的兩面。兩三句。',
            '- voice：他講話的口氣，後面接一句他真的會說的話，用「」括起來。',
            '- want：他心裡想要什麼、卡在哪裡。可能成為練習生的人寫他對唱歌跳舞上台的心思和放不下的現實；幫手寫他為什麼可能願意來幫一群不紅的練習生。兩句。',
            '- next：要跟他變熟，下次可以怎麼做（去哪裡可能再碰到他、他會吃哪一套）。一兩句。',
            '- again1、again2：之後在同一個地方又碰到他的兩個小場面，各一兩句，用「你」，一次比一次熟一點。',
            '- 如果是可能成為練習生的人，另外寫試鏡照用的長相：hair、hair_color、eyes、skin 各從 <options> 清單原封不動抄一個；outfit 用英文短句寫他那天穿的衣服；sing 用英文短句寫他唱歌的聲音（音色、音域、擅長怎麼唱，不寫性別和年紀）。幫手不用寫這幾項。',
            '',
            '寫成一個有自己生活的真人，不要每句都在講夢想，也不要寫成完美的人。',
            '',
            '寫完人以後，把「你們怎麼遇到的」那一段演成一場短短的劇（視覺小說劇本），包在 <content></content> 裡：',
            '- 在場的有：經紀人（玩家）、<buddy> 裡那位跟著出門的練習生、這個人；路人、店員可以有一兩句，沒有立繪。',
            '- 旁白用第二人稱「你」寫經紀人；經紀人開口時角色名寫「經紀人」。練習生和這個人照各自的口氣說話。',
            '- 照 found 寫的經過演：先交代這趟出門是來做什麼的，接著現場出一點小狀況或小摩擦，你們因此搭上話，聊兩三個來回，最後他把名片給你（或約了下次）。不要一見面就說要簽他、不要提星探。',
            '- 二十到三十行左右，一場戲就好，不要換場。',
            '',
            '只輸出下面的格式，不要其他文字：',
            '<person><name></name><age></age><title></title><card></card><found></found><life></life><personality></personality><voice></voice><want></want><next></next><again1></again1><again2></again2><hair></hair><hair_color></hair_color><eyes></eyes><skin></skin><outfit></outfit><sing></sing></person>',
            '<content>（劇本）</content>',
            '<spark><moment>這趟出門，<buddy> 那位練習生會一直記得的一個畫面（十五字內，看得到的東西）</moment><heart>他心裡沒說出口的一句話（第一人稱，二十字內，不要講夢想、不要總結學到什麼）</heart><feel>那一刻他心裡的情緒或態度（八字內，只寫感覺、不寫發生什麼事；不一定是努力或成長，甜、心動、囂張、耍廢、吃醋、俏皮、莫名其妙都可以，照這趟真的發生的事挑最貼的）</feel></spark>',
        ].join('\n'),
        lastWhy: '',   // 上一次 write 回 null 的原因：noreply／unreadable／taken
        async write(ask) {
            this.lastWhy = 'noreply';
            const r = R(), st = r.get(), L = r.LOOKS;
            const team = ask.gender === 'female' ? 'girl' : 'boy';
            const taken = st.members.map(m => m.name).concat((st.people || []).map(p => p.name));
            const lines = ['<taken>' + (taken.join('、') || '(none)') + '</taken>'];
            if (L && ask.role === 'trainee') lines.push('<options>\nhair: ' + L.hair[team].join(' | ') + '\nhair_color: ' + L.hairColor.join(' | ') + '\neyes: ' + L.eyes.join(' | ') + '\nskin: ' + L.skin.join(' | ') + '\n</options>');
            lines.push('<person>\nwhere: ' + (this.SPOT_EN[ask.spot] || ask.place) + '（' + ask.place + '）\ngender: ' + ask.gender +
                '\nwho: ' + (ask.role === 'rival' ? 'the lead vocal of the other rookie group in the same company, a friendly rival who already knows the manager' : ask.role === 'trainee' ? 'someone who could become a trainee idol later (sings or dances for fun, has never been scouted)' : this.HELP_EN[ask.help]) +
                (ask.fixed ? '\nname: ' + ask.name + '\nabout: ' + ask.about + (ask.role === 'rival' ? '\n（這個人不是陌生人：寫成在外面巧遇以前一起練習過的熟面孔，前面講初次認識的地方照這一條改；名片是分組以後新印的。這個人不會加入這個團，也不會來幫忙，熟了以後只是會多聊幾句）' : ask.role === 'helper' ? '\n（這一局是女團，他熟了以後會來幫忙開直播）' : '\n（這一局是男團，他熟了以後說不定願意當練習生）') : '') + '\n</person>');
            if (ask.buddy) lines.push('<buddy>\n名字：' + ask.buddy.name + '\n位置：' + ask.buddy.role + '\n個性：' + ask.buddy.trait + (ask.buddy.voice ? '\n講話：' + ask.buddy.voice : '') + (ask.buddy.tagline ? '\n' + ask.buddy.tagline : '') + '\n</buddy>');
            // 劇本格式、插圖規則、寫作預設：跟其他小劇場同一份（os_side_play.js）
            const SP = win.OS_SIDE_PLAY || window.OS_SIDE_PLAY;
            const sys = this.SYS + '\n\n' + (SP ? await SP.rules() : '');
            let raw = null;
            try { raw = SP ? await SP.ask([{ role: 'system', content: sys + '\n\n' + rawTime() }, { role: 'user', content: lines.join('\n') }], Object.assign({}, RAW_ALONE, { task: 'raw_meet', route: 'raw_meet', label: '素顏企劃・週日偶遇的人', config: People.cfg(), meta: { keepCodeFences: true } })) : null; }
            catch (e) { console.warn('[RAW] 偶遇沒寫成', e); raw = null; }
            if (!raw) { this.lastWhy = 'noreply'; return null; }
            this.lastWhy = 'unreadable';   // 下面哪一步讀不懂就停在這裡；畫面照它講實話（不是一律說模型沒回）
            const tag = (k) => { const m = raw.match(new RegExp('<' + k + '>([\\s\\S]*?)</' + k + '>')); return m ? m[1].replace(/<[^>]+>/g, '').trim() : ''; };
            let name = ask.fixed ? ask.name : tag('name');
            if (!name && !ask.fixed) { const c0 = tag('card').split(/[｜|]/)[0].trim(); if (/^[一-鿿]{2,4}$/.test(c0)) name = c0; }   // 名字那格空的：名片第一格通常就是名字
            if (!/^[一-鿿]{2,4}$/.test(name)) return null;
            if (taken.includes(name)) { this.lastWhy = 'taken'; return null; }
            const w = { name, title: tag('title').slice(0, 30), card: tag('card').slice(0, 80) };
            const age = parseInt(tag('age'), 10); if (age >= 14 && age <= 60) w.age = age;
            for (const k of ['found', 'life', 'personality', 'voice', 'want', 'next']) w[k] = tag(k).slice(0, 500);
            w.again = [tag('again1'), tag('again2')].filter(Boolean).map(x => x.slice(0, 300));
            w.spark = { moment: tag('moment').slice(0, 40), heart: tag('heart').slice(0, 60), feel: tag('feel').slice(0, 16) };   // 跟著出門那位的生活碎片（錄音室抽靈感卡用）
            if (!w.found) return null;
            this.lastWhy = '';
            // 劇本：完整一對才用；被截斷的補上收尾（照大廳小劇場的做法）
            w.scene = SP.content(raw);
            if (ask.app) w.app = Object.assign({}, ask.app);
            else if (ask.role === 'trainee' && L) {
                const inList = (arr, v) => arr.find(x => x.toLowerCase() === String(v || '').toLowerCase());
                w.app = { hair: inList(L.hair[team], tag('hair')) || L.hair[team][0], hairColor: inList(L.hairColor, tag('hair_color')) || 'dark brown', eyes: inList(L.eyes, tag('eyes')) || L.eyes[0], skin: inList(L.skin, tag('skin')) || 'light' };
                const of = tag('outfit'); if (/^[\x20-\x7e]{4,120}$/.test(of)) w.app.outfit = of;
                const sg = tag('sing'); if (/^[\x20-\x7e]{4,160}$/.test(sg)) w.app.sing = sg;
            }
            return w;
        },
        // 長相：世界書裡的人照給好的；練習生候選人照模型寫的長相拼；幫手借一位還沒人用的常客
        async lookFor(ask, w) {
            if (ask.look) return ask.look;
            const rt = await Looks.init();
            if (!rt) return null;
            const girl = ask.gender === 'female';
            const guests = rt.cast().filter(g => g.kind === 'guest' && Looks.female(g.id) === girl && Looks.young(g.id)).map(g => g.id);
            if (!guests.length) return null;
            if (w.app) return Looks.fromApp(w.app, girl, guests);
            const st = R().get(), used = new Set(st.members.map(m => m.look).concat((st.people || []).map(p => p.look)));
            return guests.find(g => !used.has(g)) || guests[Math.floor(Math.random() * guests.length)];
        },
    };

    // ── 偶遇那場戲：借劇情播放器演（故事編號 raw_theater，vn_core.js 的 SIDE_PLAYS），演完回素顏企劃拿名片。
    //   立繪走劇情一般那條（圖鑑、世界書、沒有就照 [Avatar|] 的外觀生）：有試鏡照長相的人（候選人、簽下來的練習生）
    //   在劇本最後宣告那組長相（OS_SIDE_PLAY.avatars），畫出來跟試鏡照同一個人；沒有的（幫手、開局那位）照模型自己寫的那行。
    function lookText(x) {
        const a = x && x.app;
        if (!a) return '';
        const girl = (x.gender || (R().get().team === 'girl' ? 'female' : 'male')) === 'female';
        const age = +x.age || 0;
        return [girl ? '1girl' : '1boy', age && age < 18 ? (girl ? 'teenage girl' : 'teenage boy') : (girl ? 'young woman' : 'young man'),
            ((a.hairColor ? a.hairColor + ' ' : '') + (a.hair || '')).trim(), a.eyes ? a.eyes + ' eyes' : '', a.skin ? a.skin + ' skin' : '', a.outfit ? 'wearing ' + a.outfit : '']
            .filter(Boolean).join(', ');
    }
    let pendingCard = null;   // 演完重開素顏企劃時要接著給的名片
    let pendingOut = null;    // 從大地圖點了外出地點：重開素顏企劃時接著演那一趟
    async function playScene(p) {
        const r = R(), st = r.get();
        const V = win.VN_Core || window.VN_Core, CC = win.AureliaControlCenter || window.AureliaControlCenter;
        if (!p || !p.scene || !V || !V._enterTheater || !CC || !CC.showVnPanel) return false;
        const buddy = st.members.find(m => m.id === p.buddy);
        const SP = win.OS_SIDE_PLAY || window.OS_SIDE_PLAY;
        const scene = SP ? SP.avatars(p.scene, [{ name: p.name, look: lookText(p) }, buddy ? { name: buddy.name, look: lookText(buddy) } : null]) : p.scene;
        try { (win.PhoneSystem || window.PhoneSystem).goHome(); } catch (e) {}   // 先收掉素顏企劃，劇情頁才不會被蓋住
        V._enterTheater('raw_theater', '素顏企劃');
        win._lobbyPendingChapter = { title: `在${p.place}遇見${p.name}`, storyId: 'raw_theater', storyTitle: '素顏企劃', content: scene, createdAt: Date.now() };
        window._lobbyPendingChapter = win._lobbyPendingChapter;
        // 演完（vn_core.js 交回來）：關掉劇情、重開素顏企劃，接著給名片。半路按退出的話 stopGame 會把這個鉤子收掉
        const back = () => backToRaw(() => { pendingCard = p.id; });
        win.__AURELIA_SIDE_STORY_END = back; window.__AURELIA_SIDE_STORY_END = back;
        CC.showVnPanel('autoload');
        return true;
    }

    // ── 星探試鏡照：照片卡片用插畫（攝影機畫面才用小人）。照片先來：每位候選人帶一組長相描述（規則層 c.app），
    //   拍立得 2×2 範本當唯一參考圖，一通帶圖編輯畫四張，切開存 OS_DB images（raw_photo_<id>）。
    //   名字不叫模型寫（會寫錯、會照抄範例），底下留白，畫面上由這邊蓋上去。
    //   一個按鈕一通：不在星探帶回試鏡帶時自動畫。要「星探試鏡照」那列走自訂接口（帶圖編輯）。
    //   簽下來的小人照同一組長相拼（Looks.fromApp）：先用衣櫥裡最像的那頂、髮色和膚色照照片；簽下那一下再照試鏡照畫三欄髮片，換成他自己那頂（Hairs.make）。
    const PHOTO_USE = 'raw_scout';
    // 製作人前輩 TRI 的插畫（阿洛角色表右上那格錄音室），事件卡上用
    const TRI_PIC = 'https://raw.githubusercontent.com/nancywang3641/sound-files/main/raw_agency_v1/tri_studio.webp';
    const POLAROID_TPL = 'https://raw.githubusercontent.com/nancywang3641/sound-files/main/raw_agency_v1/polaroid_2x2.webp';
    const Photos = {
        urls: new Map(), busy: false, note: '',
        async url(key) {
            if (!key) return '';
            if (/^https?:\/\//.test(key)) return key;   // 開局主唱的照片放素材庫，存的就是網址
            if (this.urls.has(key)) return this.urls.get(key);
            let u = '';
            try { u = (win.OS_DB && await win.OS_DB.getImage(key)) || ''; } catch (e) { u = ''; }
            if (u) this.urls.set(key, u);
            return u;
        },
        // 舊存檔補照片：簽下時候選人還沒拍照（或簽完才拍），團員那份沒有 photo，只剩小人頭像。
        //   照片存在 raw_photo_<id>：星探名單裡同一個人有就照抄，名單換過了就看圖庫裡有沒有那張
        async heal() {
            const st = R().get();
            let changed = false;
            for (const m of st.members || []) {
                if (m.photo || !m.id) continue;
                const c = (st.scoutPool || []).find(x => x.id === m.id && x.photo);
                let key = c ? c.photo : '';
                if (!key) { const k = 'raw_photo_' + m.id; if (await this.url(k)) key = k; }
                if (key) { m.photo = key; changed = true; }
            }
            if (changed) R().save();
            return changed;
        },
        ready() { const M = win.OS_IMAGE_MANAGER; return !!(M && M.capiEdit && M.takesRefImages && M.takesRefImages(PHOTO_USE)); },
        async img(src) {
            const im = new Image();
            im.crossOrigin = 'anonymous';
            await new Promise((ok, no) => { im.onload = ok; im.onerror = () => no(new Error('圖讀不進來')); im.src = src; });
            return im;
        },
        async template() {
            const im = await this.img(POLAROID_TPL);
            const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height;
            cv.getContext('2d').drawImage(im, 0, 0);
            return cv.toDataURL('image/png');
        },
        prompt(team, cands) {
            const POS = ['TOP LEFT', 'TOP RIGHT', 'BOTTOM LEFT', 'BOTTOM RIGHT'];
            const who = team === 'girl' ? 'young adult woman, about 20, idol trainee' : 'young adult man, about 20, idol trainee';
            const cell = (c, i) => {
                const a = c.app || {};
                return [POS[i],
                    `Identity: ${who}, ${c.role === '主唱' ? 'main vocalist' : c.role === '主舞' ? 'main dancer' : 'visual'} candidate.`,
                    `Appearance: ${a.skin || 'light'} skin, ${a.eyes || 'dark brown'} eyes, ${a.hair || 'short hair'}, ${a.hairColor || 'black'} hair.`,
                    `Styling: wearing ${a.outfit || 'a casual jacket'}.`,
                    a.feature ? `Distinctive feature: ${a.feature}.` : '',
                    `Photo scene: ${a.scene || 'in a rehearsal room, smiling at the camera'}.`].join('\n');
            };
            return [
                'Use the attached 2x2 Polaroid template as the only layout reference. Generate one square sheet with four scouting photos.',
                'Keep the four frames, their positions, the gutters, and the thicker cream strip at the bottom of every card. Replace the stick-figure sketches with finished portraits.',
                'The sketches only mark the frame and framing. Do not copy their poses; give every card its own pose, gesture, expression and camera angle from its scene.',
                'ART STYLE: detailed anime illustration with visible fine linework, softly painted skin, expressive eyes, layered hair, warm natural lighting and subtly blurred backgrounds. Same rendering style and film texture across all four cards.',
                'Draw four distinct people. Frame each from the chest or waist up. Each must have exactly the hairstyle and hair color written for them.',
                cands.map(cell).join('\n\n'),
                'Leave every cream strip completely blank. No text, no names, no signatures, no numbers, no watermark anywhere. Keep all four frames fully visible and separated for cropping.',
            ].join('\n\n');
        },
        // 切回四張：整張拍立得（含下面那條奶油色）一格一張，內縮一點避開格線，存 512×512 JPEG
        async cut(dataUrl) {
            const im = await this.img(dataUrl);
            const out = [], W = im.width / 2, H = im.height / 2, inset = 0.012;
            for (let i = 0; i < 4; i++) {
                const cv = document.createElement('canvas'); cv.width = cv.height = 512;
                const sx = (i % 2) * W + W * inset, sy = Math.floor(i / 2) * H + H * inset;
                cv.getContext('2d').drawImage(im, sx, sy, W * (1 - 2 * inset), H * (1 - 2 * inset), 0, 0, 512, 512);
                out.push(await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.88)));
            }
            return out;
        },
        async shoot(onStep) {
            const st = R().get(), cands = (st.scoutPool || []).slice(0, 4);
            if (this.busy || !cands.length) return;
            if (!this.ready()) throw new Error('設置 → 圖片裡「星探試鏡照」那一列要選自訂接口（能帶圖的 GPT 那種），才能拍試鏡照。');
            this.busy = true;
            try {
                onStep('正在拍四張試鏡照（畫一次，約半分鐘到一分鐘）…');
                const r = await win.OS_IMAGE_MANAGER.capiEdit(PHOTO_USE, this.prompt(st.team, cands), [await this.template()], '1024x1024');
                const blobs = await this.cut(r.image);
                for (let i = 0; i < cands.length; i++) {
                    const key = 'raw_photo_' + cands[i].id;
                    await win.OS_DB.saveImage(key, blobs[i]);
                    this.urls.delete(key);
                    cands[i].photo = key;
                    const m = (st.members || []).find(x => x.id === cands[i].id); if (m) m.photo = key;   // 先簽下才拍的：團員那份是簽下時複製的，也要掛上
                }
                R().save();
            } finally { this.busy = false; }
        },
        // ── 定裝照（12-10）：挑好舞台裝以後按「拍定裝照」才畫。同一張拍立得 2×2 範本，一通四個人（五人以上兩通），
        //   每格照那個人的試鏡照長相、穿他那套（錄音室那邊照 OS_RAW.costumeOf 寫好的衣服描述）。存 OS_DB images raw_fit_<id>，之後做小卡拿來用。
        //   list：[{ id, name, desc（英文衣服）, center }]；cos：那張卡（name、en）；回 { id: 圖的 key }
        fitPrompt(team, cos, cells) {
            const POS = ['TOP LEFT', 'TOP RIGHT', 'BOTTOM LEFT', 'BOTTOM RIGHT'];
            const who = team === 'girl' ? 'young adult woman, about 20, K-pop idol' : 'young adult man, about 20, K-pop idol';
            const body = POS.map((pos, i) => {
                const c = cells[i];
                if (!c) return pos + '\nNo person: an empty seamless studio backdrop with soft light.';
                return [pos, `Person: ${who}${c.center ? ', the center member' : ''}. Reference photo ${c.ref} shows this exact person: copy the face, hairstyle and hair color exactly.`,
                    `Stage outfit: ${c.desc}.`].join('\n');
            }).join('\n\n');
            return [
                'Use the first attached image (a 2x2 Polaroid template) as the only layout reference. Generate one square sheet with four costume-fitting photos for a debut stage.',
                'Keep the four frames, their positions, the gutters, and the thicker cream strip at the bottom of every card. Replace the stick-figure sketches with finished photos.',
                `The group's stage concept is "${cos.en}". Every outfit shares this concept and color palette, but each person wears different pieces, as real idol stylists do. The center member's outfit is the most striking.`,
                'Each card: one person, full body from head to shoes, standing in a relaxed fitting-room pose in front of a plain studio backdrop, so the whole outfit is visible. Give every card its own pose.',
                'ART STYLE: detailed anime illustration with visible fine linework, softly painted skin, expressive eyes, layered hair, soft studio lighting. Same rendering style across all four cards.',
                body,
                'Leave every cream strip completely blank. No text, no names, no numbers, no watermark anywhere. Keep all four frames fully visible and separated for cropping.',
            ].join('\n\n');
        },
        async fit(cos, list, onStep) {
            const st = R().get();
            if (this.busy) throw new Error('正在畫別的照片');
            if (!this.ready()) throw new Error('設置 → 圖片裡「星探試鏡照」那一列要選能帶圖的自訂接口，才能拍定裝照。');
            this.busy = true;
            const out = {};
            try {
                const tpl = await this.template();
                for (let g = 0; g < list.length; g += 4) {
                    const grp = list.slice(g, g + 4), imgs = [tpl], cells = [];
                    for (const x of grp) {
                        const m = st.members.find(y => y.id === x.id), u = m && m.photo ? await this.url(m.photo) : '';
                        let ref = '';
                        if (u) { try { imgs.push(await Hairs.dataUrl(u)); ref = '#' + imgs.length; } catch (e) { ref = ''; } }
                        cells.push(Object.assign({}, x, { ref: ref || '(none: draw a fitting young idol)' }));
                    }
                    if (onStep) onStep(`正在拍定裝照（第 ${g / 4 + 1} 張，約一分鐘）…`);
                    const r = await win.OS_IMAGE_MANAGER.capiEdit(PHOTO_USE, this.fitPrompt(st.team, cos, cells), imgs, '1024x1024');
                    const blobs = await this.cut(r.image);
                    for (let i = 0; i < grp.length; i++) {
                        const key = 'raw_fit_' + grp[i].id;
                        await win.OS_DB.saveImage(key, blobs[i]);
                        this.urls.delete(key);
                        out[grp[i].id] = key;
                    }
                }
            } finally { this.busy = false; }
            return out;
        },
        // ── 小卡（12-10）：直的 2×2（1024×1536，一格 512×768＝小卡 2:3），一通四張，沒有範本；參考圖用定裝照，沒有就用試鏡照。存 raw_card_<id>
        cardPrompt(team, cos, title, cells) {
            const POS = ['TOP LEFT', 'TOP RIGHT', 'BOTTOM LEFT', 'BOTTOM RIGHT'];
            const who = team === 'girl' ? 'young adult woman, about 20, K-pop idol trainee' : 'young adult man, about 20, K-pop idol trainee';
            const body = POS.map((pos, i) => {
                const c = cells[i];
                if (!c) return pos + '\nNo person: a soft pastel gradient with a few light sparkles.';
                const wear = c.wear === 'own' ? `his or her own everyday clothes${c.own ? ': ' + c.own : ''}` : `stage outfit: ${c.desc || 'the group stage outfit'}`;
                return [pos, `Person: ${who}. Reference photo ${c.ref} shows this exact person: copy the face, hairstyle and hair color exactly.`,
                    `Shot: ${c.shot || 'a candid phone snapshot in the practice room'}.`, `Wearing: ${wear}.`].join('\n');
            }).join('\n\n');
            return [
                'Generate one portrait sheet split into a 2x2 grid of four K-pop album photocards. Each quadrant is one photocard filled edge to edge, portrait orientation, with a thin even gap between quadrants so they can be cut apart.',
                `These are the photocards inside the debut single "${title}"${cos ? ` (stage concept: ${cos.en})` : ''}. Photocards are not promotional posters: each one is a private, candid moment, as if taken on a phone or a small film camera by the person named in its shot.`,
                'Follow every card\'s shot exactly: who holds the camera, the place, the camera angle and distance, what the person is doing and holding, and the expression. Real everyday locations with their own clutter and light, natural or practical lighting (window light, phone flash, fluorescent tubes, street lights), slightly imperfect casual framing. Not everyone looks at the camera. No studio backdrop unless the shot says a photographer took it in a studio.',
                'ART STYLE: detailed anime illustration with visible fine linework, softly painted skin, expressive eyes, layered hair, rendered with a real snapshot feel (phone camera perspective, natural shadows). Same rendering style across all four cards.',
                body,
                'No text, no names, no logos, no numbers, no watermark anywhere.',
            ].join('\n\n');
        },
        async cutCards(dataUrl) {
            const im = await this.img(dataUrl);
            const out = [], W = im.width / 2, H = im.height / 2, inset = 0.01;
            for (let i = 0; i < 4; i++) {
                const cv = document.createElement('canvas'); cv.width = 400; cv.height = 600;
                const sx = (i % 2) * W + W * inset, sy = Math.floor(i / 2) * H + H * inset, sw = W * (1 - 2 * inset), sh = H * (1 - 2 * inset);
                // 格子不一定剛好 2:3：照 2:3 從中間切
                const r = 2 / 3, cw = Math.min(sw, sh * r), ch = cw / r;
                cv.getContext('2d').drawImage(im, sx + (sw - cw) / 2, sy + (sh - ch) / 2, cw, ch, 0, 0, 400, 600);
                out.push(await new Promise(res => cv.toBlob(res, 'image/jpeg', 0.88)));
            }
            return out;
        },
        // 專輯視覺照（12-13）：團體明信片＋主題視覺照兩張一通（直的一張紙上下兩半，各切成 4:3 橫照）；全員的定裝照（沒有就試鏡照）當參考
        albumPrompt(team, cos, title, plan, refs) {
            const who = team === 'girl' ? 'young adult women, about 20, a K-pop idol girl group' : 'young adult men, about 20, a K-pop idol boy group';
            return [
                'Generate one portrait sheet split into two equal horizontal halves (top and bottom) with a thin even gap between them. Each half is one landscape photo (4:3) filled edge to edge, so the sheet can be cut into two photos.',
                `These are the two large photos inside the deluxe edition of the debut single "${title}"${cos ? ` (stage concept: ${cos.en})` : ''}.`,
                `TOP HALF: the group postcard, like the group photo on the back of an album. All ${refs.length} members of ${who} stand together wearing the stage outfits, full or three-quarter body, everyone's face clearly visible. ${plan.groupShot || 'A clean styled group photo that fits the song.'}`,
                `BOTTOM HALF: the theme visual photo, a concept photo of the song's mood. The scene, the light and the props are the subject; people may be all members, or only one or two seen from behind or from the side. ${plan.themeShot || 'A cinematic concept photo of the song.'}`,
                'Members (copy each face, hairstyle and hair color exactly from the reference photo): ' + refs.map(x => `${x.ref}: ${x.desc ? 'stage outfit: ' + x.desc : 'the group stage outfit'}`).join('; ') + '.',
                'ART STYLE: detailed anime illustration with visible fine linework, softly painted skin, expressive eyes, layered hair, polished album photography lighting. Same rendering style in both halves.',
                'No text, no names, no logos, no numbers, no watermark anywhere.',
            ].join('\n\n');
        },
        async cutAlbum(dataUrl) {
            const im = await this.img(dataUrl);
            const out = [], W = im.width, H = im.height / 2, inset = 0.01;
            for (let i = 0; i < 2; i++) {
                const cv = document.createElement('canvas'); cv.width = 800; cv.height = 600;
                const sx = W * inset, sy = i * H + H * inset, sw = W * (1 - 2 * inset), sh = H * (1 - 2 * inset);
                const r = 4 / 3, cw = Math.min(sw, sh * r), ch = cw / r;   // 半張不一定剛好 4:3：照 4:3 從中間切
                cv.getContext('2d').drawImage(im, sx + (sw - cw) / 2, sy + (sh - ch) / 2, cw, ch, 0, 0, 800, 600);
                out.push(await new Promise(res => cv.toBlob(res, 'image/jpeg', 0.88)));
            }
            return out;
        },
        async album(cos, title, plan, onStep) {
            const st = R().get();
            if (this.busy) throw new Error('正在畫別的照片');
            if (!this.ready()) throw new Error('設置 → 圖片裡「星探試鏡照」那一列要選能帶圖的自訂接口，才能拍。');
            this.busy = true;
            try {
                const fit = st.demo && st.demo.fit && st.demo.fit.keys || {}, imgs = [], refs = [];
                const main = st.demo.song, cId = (main && main.parts && main.parts.center) || (R().showCenterDefault ? R().showCenterDefault() : '');
                for (const m of st.members) {
                    const key = fit[m.id] || m.photo || '', u = key ? await this.url(key) : '';
                    let ref = '';
                    if (u) { try { imgs.push(await Hairs.dataUrl(u)); ref = 'Reference photo #' + imgs.length; } catch (e) { ref = ''; } }
                    refs.push({ ref: ref || 'a fitting young idol (no reference)', desc: R().costumeDesc ? R().costumeDesc(m.id, cId) : '' });
                }
                if (onStep) onStep('正在拍團體明信片和主題照（一張，約一分鐘）…');
                const r = await win.OS_IMAGE_MANAGER.capiEdit(PHOTO_USE, this.albumPrompt(st.team, cos, title, plan || {}, refs), imgs, '1024x1536');
                const blobs = await this.cutAlbum(r.image), keys = {};
                for (const [i, k] of ['group', 'theme'].entries()) {
                    const key = 'raw_al_' + k;
                    await win.OS_DB.saveImage(key, blobs[i]);
                    this.urls.delete(key);
                    keys[k] = key;
                }
                return keys;
            } finally { this.busy = false; }
        },
        async cards(cos, title, list, onStep) {
            const st = R().get();
            if (this.busy) throw new Error('正在畫別的照片');
            if (!this.ready()) throw new Error('設置 → 圖片裡「星探試鏡照」那一列要選能帶圖的自訂接口，才能拍小卡。');
            this.busy = true;
            const out = {};
            try {
                const fit = st.demo && st.demo.fit && st.demo.fit.keys || {};
                for (let g = 0; g < list.length; g += 4) {
                    const grp = list.slice(g, g + 4), imgs = [], cells = [];
                    for (const [i, x] of grp.entries()) {
                        const m = st.members.find(y => y.id === x.id), key = fit[x.id] || (m && m.photo) || '', u = key ? await this.url(key) : '';
                        let ref = '';
                        if (u) { try { imgs.push(await Hairs.dataUrl(u)); ref = '#' + imgs.length; } catch (e) { ref = ''; } }
                        cells.push(Object.assign({}, x, { ref: ref || '(none: draw a fitting young idol)', own: (m && m.app && m.app.outfit) || '' }));
                    }
                    if (onStep) onStep(`正在拍小卡（第 ${g / 4 + 1} 張，約一分鐘）…`);
                    const r = await win.OS_IMAGE_MANAGER.capiEdit(PHOTO_USE, this.cardPrompt(st.team, cos, title, cells), imgs, '1024x1536');
                    const blobs = await this.cutCards(r.image);
                    for (let i = 0; i < grp.length; i++) {
                        const key = 'raw_card_' + grp[i].id;
                        await win.OS_DB.saveImage(key, blobs[i]);
                        this.urls.delete(key);
                        out[grp[i].id] = key;
                    }
                }
            } finally { this.busy = false; }
            return out;
        },
    };

    // ── 簽下來的人的小人頭髮：試鏡照＋衣櫥光頭兩張圖，照三欄髮片版型畫一張（前髮、後髮各一片，有顏色），拆成小人自己的一頂（core/void/lobby_hair_sheet.js）。
    //   簽下那一下自動跑，跟試鏡照同一列接口（一個人一通）；沒試鏡照、接口不能帶圖、拿不到衣櫥就不畫，照舊用最像的那頂常客頭髮。
    //   拆好的頭髮存 app_data raw_agency/raw_hair_<id>，長相 id 第五格指它；打開遊戲時先讀回來登記，小人才不會先長成常客的頭髮。
    const Hairs = {
        busy: new Set(), loaded: new Set(), parts: new Map(),
        keyOf: (look) => { const a = String(look || '').split('|'); return /^mix:/.test(String(look || '')) && a[4] ? a[4] : ''; },
        // 帶圖生圖只收 data: 網址；圖庫給的可能是 blob:
        async dataUrl(u) {
            if (/^data:/.test(u)) return u;
            const b = await (await fetch(u)).blob();
            return new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(b); });
        },
        async loadAll() {
            const st = R().get(), H = E();
            if (!st || !H || !H.setHair || !win.OS_DB || !win.OS_DB.getAppData) return;
            for (const m of st.members) {
                const key = this.keyOf(m.look);
                if (!key || this.loaded.has(key)) continue;
                try {
                    let parts = await win.OS_DB.getAppData('raw_agency', key);
                    let dirty = false;
                    if (parts && this.oldAdj(parts)) { parts = this.fixAdj(parts); dirty = true; }
                    if (parts && this.needCut(parts)) { const np = await this.fixCut(parts, m.look).catch(e => { console.warn('[RAW] 側面頭髮沒改成橫切', key, e); return null; }); if (np) { parts = np; dirty = true; } }
                    if (dirty) win.OS_DB.saveAppData('raw_agency', key, parts).catch(() => {});
                    if (parts) { H.setHair(key, parts); this.loaded.add(key); this.parts.set(key, parts); }
                } catch (e) { console.warn('[RAW] 小人頭髮讀不回來', key, e); }
            }
        },
        // 修整的位移縮放：12-11 起三面各一份 adj＝{ front, side, back }（各 { dx, dy, s }，都是那一面畫面上的方向）。
        //   以前三面共用一份 { dx, dy, s }（背面左右相反、側面只跟上下和大小）：側面那頂是照「落在頭上／頭外面」切成兩片的，
        //   跟著縮放、挪動，切口就離開頭的邊，露出一圈頭皮。舊的照原樣換成各面一份，側面回到原本那頂
        oldAdj: (parts) => !!(parts && parts.orig && parts.adj && parts.adj.front == null && ('dx' in parts.adj || 'dy' in parts.adj || 's' in parts.adj)),
        fixAdj(parts) {
            const a = parts.adj, one = { dx: a.dx || 0, dy: a.dy || 0, s: a.s || 1 };
            return Object.assign({}, parts, { adj: { front: one, back: { dx: -one.dx, dy: one.dy, s: one.s }, side: { dx: 0, dy: 0, s: 1 } },
                sideFront: parts.orig.sideFront, sideBack: parts.orig.sideBack });
        },
        // 側面改成照下巴橫切（lobby_hair_sheet.js fromQuad 的 sideCut）：下巴以上整片在頭前面，縮放、挪動都不露頭皮。
        //   之前照頭的輪廓切成兩片的存檔沒留原圖重拆，改用裁切：頭後面那片下巴以上那截複製到頭前面、以下留在身體後面，效果同橫切
        needCut: (parts) => !!(parts && parts.sideBack && parts.sideCut == null),
        async fixCut(parts, look) {
            const S = win.LobbyHairSheet || window.LobbyHairSheet;
            const k = S && S.kit && await S.kit(String(look).slice(4).split('|')[0]);
            const V = k && k.views && k.views.side;
            if (!V || !V.cal || !V.cal.d || !V.skin) return null;
            const y = (V.skin.y1 - V.cal.f) / V.cal.d, ov = 2 / Math.abs(V.cal.d), tag = Math.random().toString(36).slice(2, 8);
            const clip = (str, nm, y0, y1) => String(str).replace('<g data-hair-sheet="1">',
                `<g data-hair-sheet="1" clip-path="url(#${nm})"><defs><clipPath id="${nm}"><rect x="-4000" y="${y0.toFixed(2)}" width="8000" height="${(y1 - y0).toFixed(2)}"/></clipPath></defs>`);
            // 搬到前面那截描一圈同色細邊：跟原本頭前面那片是沿著頭的輪廓接起來的，兩邊反鋸齒會透出一點點亮縫
            const seal = (str) => String(str).replace(/fill="(#[0-9a-f]{6})"/gi, 'fill="$1" stroke="$1" stroke-width="1.2" stroke-linejoin="round"');
            const split = (f, b) => !b ? { f, b } : { f: clip(seal(b), 'rhcT' + tag, -4000, y + ov) + (f || ''), b: clip(b, 'rhcB' + tag, y, 4000) };
            const cur = split(parts.sideFront, parts.sideBack);
            const out = Object.assign({}, parts, { sideFront: cur.f, sideBack: cur.b, sideCut: y });
            if (parts.orig) { const o = split(parts.orig.sideFront, parts.orig.sideBack); out.orig = Object.assign({}, parts.orig, { sideFront: o.f, sideBack: o.b }); }
            return out;
        },
        // hand＝從個人資料那顆按的：已經有自己那頂也重畫一次；畫不了要講原因（簽約時自動跑的那次不講）
        async make(id, hand) {
            const S = win.LobbyHairSheet || window.LobbyHairSheet, H = E();
            const find = () => (R().get().members || []).find(x => x.id === id);
            const m = find();
            const why = !m ? '找不到這位' : !m.photo ? heShe() + '還沒有試鏡照' : !Looks.dyed(m.look) ? heShe() + '的小人長相還沒配好' : this.busy.has(id) ? '正在畫了' : !Photos.ready() ? '設置 → 圖片裡「星探試鏡照」那一列要選能帶圖的自訂接口' : (!S || !H || !H.setHair || !win.OS_DB || !win.OS_DB.saveAppData) ? '大廳的衣櫥沒接上' : '';
            if (why || (this.keyOf(m.look) && !hand)) { if (hand && why) toast('畫不了：' + why, 'bad'); return; }
            this.busy.add(id);
            try {
                const photo = await Photos.url(m.photo);
                const k = photo && await S.kit(m.look.slice(4).split('|')[0]);
                if (!k) return;
                toast(`正在畫${m.name}的小人頭髮（約一分鐘）`);
                // 四格・綠臉（正面臉／前髮／背髮／側臉）：綠臉當定位點、側面有自己那頂；第三張是排法範例（lobby_hair_sheet.js 的 fromQuad）
                const quad = !!(S.fromQuad && S.promptQuad && k.views && k.views.side);
                const imgs = [await this.dataUrl(photo), k.bald].concat(quad ? [await this.dataUrl(S.QUAD_EXAMPLE)] : []);
                const r = await win.OS_IMAGE_MANAGER.capiEdit(PHOTO_USE, quad ? S.promptQuad() : S.prompt(), imgs, quad ? S.QUAD_SIZE : S.SIZE);
                const parts = quad ? await S.fromQuad(r.image, k) : await S.fromTrio(r.image, k);
                // 跟髮片同筆備份。修整換 key 時整筆帶走，不把原圖放進 orig 或小人圖層。
                if (quad) parts.quadImage = r.image;
                // 重畫的換一個新名字：小人是照長相 id 快取的，名字不換、畫面上那位不會換頭髮；舊的那份存檔畫好後刪掉
                const old = this.keyOf(m.look), key = 'raw_hair_' + id + (old ? '_' + Date.now().toString(36) : '');
                await this.put(id, key, parts, old);
                // 畫好彈展示窗（正面、側面、背面），可以接著修整；別的窗開著或這週正在跑就不搶，提示到資料頁看
                if (root && !root.querySelector('.rawa-mask') && !ui.running) this.show(id);
                else toast(`${m.name}的小人換上照片那頂頭髮了：資料頁「修整髮型」看得到`, 'good');
            } catch (e) {
                console.warn('[RAW] 小人頭髮沒做成', e);
                if (/^closed$/.test(e && e.message)) return;
                toast(`${m.name}的小人頭髮沒畫成：${e.message || e}`, 'bad');
            } finally { this.busy.delete(id); }
        },
        // 存一頂、換到這位的長相上（長相 id 第五格）。名字每次換新：小人是照長相 id 快取的，名字不換畫面上那位不會換頭髮；舊的那份刪掉
        async put(id, key, parts, old) {
            const H = E();
            await win.OS_DB.saveAppData('raw_agency', key, parts);
            H.setHair(key, parts); this.loaded.add(key); this.parts.set(key, parts);
            const now = (R().get().members || []).find(x => x.id === id);
            if (now) { const a = now.look.split('|'); while (a.length < 5) a.push(''); a[4] = key; now.look = a.join('|'); R().save(); }   // 第六格（眼睛）留著
            if (old && old !== key) { this.parts.delete(old); if (win.OS_DB.deleteAppData) win.OS_DB.deleteAppData('raw_agency', old).catch(() => {}); }
            renderAll();
        },
        // ── 展示窗＋修整：正面前後髮、側面上下半、背面各自調整；保存＝原本那頂外面包一層位移縮放（orig 留著，再修整從原本那頂算，不會越修越歪）
        //   拖的時候只改畫面上頭髮那層的 transform（衣櫥小人的頭髮是原樣塞進去的 <g data-hair-sheet>），不叫衣櫥重做
        VIEWS: [['front', 'is-big'], ['side', ''], ['back', '']],
        BOX: { x: 0, y: -30, w: 380, h: 405 },
        async show(id, edit) {
            const st = R().get(), m = (st.members || []).find(x => x.id === id), key = m && this.keyOf(m.look);
            if (!m) return;
            const body = sheet(`${m.name}的小人頭髮`, `<div class="rawa-hair" tabindex="-1" data-hair="${esc(id)}">
<div class="rawa-hair-views">${this.VIEWS.map(([v, c]) => `<figure class="rawa-hair-view ${c}" data-hv="${v}">${win.AureliaSeek ? win.AureliaSeek.html('mid') : ''}</figure>`).join('')}</div>
<p class="rawa-note" data-hair-tip>正面、側面、背面。頭髮歪了、太大太小，按「修整髮型」自己調。</p>
<div class="rawa-row rawa-hair-size" data-hair-size hidden>
<button type="button" class="rawa-btn" data-hair-layer hidden></button><button type="button" class="rawa-btn" data-hair-layer hidden></button>
<button type="button" class="rawa-btn" data-hair-do="smaller" aria-label="小一點">${fa('fa-minus')}<span>小一點</span></button><button type="button" class="rawa-btn" data-hair-do="bigger" aria-label="大一點">${fa('fa-plus')}<span>大一點</span></button><button type="button" class="rawa-btn" data-hair-do="reset">${fa('fa-rotate-left')}回到原本</button></div>
<div class="rawa-row" data-hair-btns></div></div>`, { cls: 'rawa-hair-sheet', stack: true });
            const box = body.querySelector('.rawa-hair');
            const NS = 'http://www.w3.org/2000/svg';
            const mask = body.closest('.rawa-mask');
            const btns = box.querySelector('[data-hair-btns]'), tip = box.querySelector('[data-hair-tip]'), size = box.querySelector('[data-hair-size]');
            const waitTip = '小人還沒準備好，稍等一下再開';
            const look = m.look;
            let parts = this.parts.get(key);
            if (key && !parts) {
                try { parts = await win.OS_DB.getAppData('raw_agency', key); }
                catch (e) { tip.textContent = waitTip; return; }
                if (!box.isConnected) return;
            }
            if (!parts) { tip.textContent = '這頂是常客的頭髮，先按「畫小人頭髮」畫一頂自己的。'; return; }
            const switches = [...size.querySelectorAll('[data-hair-layer]')];
            const labels = { frontF: '前髮', frontB: '後髮', sideF: '上半', sideB: '下半' };
            // 衣櫥把後髮、下半放在獨立的群組。舊檔 fixCut 的上半可能有兩段，一起量、一起動。
            const layerOf = (g, v) => v === 'back' ? v : v + (g.closest('[data-mochi="head-back"], [data-mochi="side-hair-back"]') ? 'B' : 'F');
            const center = (boxes) => [
                (Math.min(...boxes.map(b => b.x)) + Math.max(...boxes.map(b => b.x + b.width))) / 2,
                (Math.min(...boxes.map(b => b.y)) + Math.max(...boxes.map(b => b.y + b.height))) / 2,
            ];
            let views, layers;
            const drawView = (c, v) => {
                const fig = box.querySelector(`[data-hv="${v}"]`);
                fig.innerHTML = c.frame({ view: v, t: 0, motion: 'idle', blink: 0, expr: 'calm', box: this.BOX });
                const el = fig.querySelector('svg');
                if (!el) return false;
                const groups = [...el.querySelectorAll('g[data-hair-sheet]')];
                if (!groups.length) return true;
                const boxes = groups.map(g => g.getBBox());
                const keys = (v === 'back' ? [v] : [v + 'F', v + 'B']).filter(k => groups.some(g => layerOf(g, v) === k));
                views[v] = { el, keys, active: keys[0], p: center(boxes) };
                for (const k of keys) layers[k] = { v, wraps: new Set(), boxes: [] };
                groups.forEach((g, i) => {
                    const l = layers[layerOf(g, v)];
                    let w = g.parentNode;
                    if (!w.hasAttribute('data-hair-adj')) { w = document.createElementNS(NS, 'g'); w.setAttribute('data-hair-adj', '1'); g.parentNode.insertBefore(w, g); w.appendChild(g); }
                    l.wraps.add(w);
                    // getBBox 不扣掉裁切區。舊檔按下巴裁過的那段，只取實際留下的高度。
                    const clip = g.querySelector('clipPath rect'), b = boxes[i];
                    if (!clip) { l.boxes.push(b); return; }
                    const y = Math.max(b.y, clip.y.baseVal.value), end = Math.min(b.y + b.height, clip.y.baseVal.value + clip.height.baseVal.value);
                    if (end > y) l.boxes.push({ x: b.x, y, width: b.width, height: end - y });
                });
                return true;
            };
            const draw = (c) => {
                views = {}; layers = {};
                if (!this.VIEWS.every(([v]) => drawView(c, v))) return false;
                // 舊三格稿沒有自訂側髮，短髮也可能沒有下半。只要求存檔裡有的片。
                const fields = { frontF: 'front', frontB: 'back', sideF: 'sideFront', sideB: 'sideBack', back: 'backFront' };
                return !!views.front && Object.entries(fields).every(([k, field]) => !parts[field] || layers[k]);
            };
            // 再取一次會重新檢查衣櫥是否醒著。畫不全時不開放保存，也不引導重畫。
            let drawn = false;
            for (let i = 0; i < 2 && !drawn; i++) {
                const c = await Looks.char(look);
                if (!box.isConnected) return;
                try { drawn = c && draw(c); } catch (e) { console.warn('[RAW] 髮型預覽畫不出來', e); }
            }
            if (!drawn) { tip.textContent = waitTip; return; }
            if (this.oldAdj(parts)) parts = this.fixAdj(parts);
            const base = parts.adj || {}, ed = {};
            for (const [k, l] of Object.entries(layers)) {
                const old = views[l.v].p;
                l.p = l.boxes.length ? center(l.boxes) : old;
                const a = base[k] || base[l.v] || {};
                const e = ed[k] = { dx: a.dx || 0, dy: a.dy || 0, s: a.s || 1 };
                // 舊檔繞整頂中心縮放。換成單片中心時補回兩中心的位移差，第一次打開仍在原位。
                if (!base[k] && e.s !== 1) {
                    e.dx += (old[0] - l.p[0]) * (1 - e.s);
                    e.dy += (old[1] - l.p[1]) * (1 - e.s);
                }
            }
            const tf = (k) => {
                const [cx, cy] = layers[k].p, e = ed[k];
                return `translate(${(cx + e.dx).toFixed(2)} ${(cy + e.dy).toFixed(2)}) scale(${e.s.toFixed(3)}) translate(${(-cx).toFixed(2)} ${(-cy).toFixed(2)})`;
            };
            const paint = (k) => layers[k].wraps.forEach(w => w.setAttribute('transform', tf(k)));
            Object.keys(layers).forEach(paint);
            let cur = 'front', mode = edit ? 'edit' : 'view';
            const active = () => views[cur].active;
            const pick = (v, k) => {
                cur = v;
                if (k) views[v].active = k;
                box.querySelectorAll('[data-hv]').forEach(f => f.classList.toggle('is-cur', mode === 'edit' && f.dataset.hv === v));
                const keys = views[v].keys;
                switches.forEach((b, i) => {
                    b.hidden = keys.length < 2;
                    if (b.hidden) return;
                    b.dataset.hairLayer = keys[i];
                    b.textContent = labels[keys[i]];
                    b.classList.toggle('is-gold', active() === keys[i]);
                    b.setAttribute('aria-pressed', String(active() === keys[i]));
                });
            };
            const setMode = (md) => {
                mode = md;
                box.classList.toggle('is-edit', md === 'edit');
                size.hidden = md !== 'edit';
                tip.textContent = md === 'edit' ? '三面各調各的：在哪張拖就動哪張的頭髮；大小鈕和方向鍵調框起來那張。' : '正面、側面、背面。頭髮歪了、太大太小，按「修整髮型」自己調。';
                pick(cur);
                btns.innerHTML = md === 'edit'
                    ? `<button type="button" class="rawa-btn" data-hair-do="cancel">${fa('fa-xmark')}取消</button><button type="button" class="rawa-btn is-gold" data-hair-do="save">${fa('fa-check')}保存</button>`
                    : `<button type="button" class="rawa-btn" data-hair-do="edit">${fa('fa-scissors')}修整髮型</button><button type="button" class="rawa-btn is-gold" data-hair-do="ok">${fa('fa-check')}好</button>`;
                box.focus({ preventScroll: true });
            };
            setMode(mode);
            let drag = null;
            Object.keys(views).forEach(v => {
                const el = views[v].el;
                el.addEventListener('pointerdown', (e) => {
                    if (mode !== 'edit') return;
                    e.preventDefault();
                    pick(v);
                    box.focus({ preventScroll: true });
                    const k = active(), [wrap] = layers[k].wraps, M = wrap.parentNode.getScreenCTM();
                    drag = { v, k, x: e.clientX, y: e.clientY, dx: ed[k].dx, dy: ed[k].dy, sx: M.a, sy: M.d };
                    try { el.setPointerCapture(e.pointerId); } catch (x) {}
                });
                el.addEventListener('pointermove', (e) => {
                    if (!drag || drag.v !== v) return;
                    const k = drag.k;
                    ed[k].dx = drag.dx + (e.clientX - drag.x) / drag.sx;
                    ed[k].dy = drag.dy + (e.clientY - drag.y) / drag.sy;
                    paint(k);
                });
                const up = () => { drag = null; };
                el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
            });
            mask.addEventListener('keydown', (e) => {
                if (mode !== 'edit') return;
                const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
                if (!step) return;
                const k = active();
                e.preventDefault(); ed[k].dx += step[0] * 2; ed[k].dy += step[1] * 2; paint(k);
            });
            box.addEventListener('click', async (e) => {
                const layer = e.target.closest('[data-hair-layer]');
                if (layer) { pick(cur, layer.dataset.hairLayer); return; }
                const b = e.target.closest('[data-hair-do]'); if (!b) return;
                const d = b.dataset.hairDo, k = active();
                if (d === 'ok' || d === 'cancel') { mask.remove(); return; }
                if (d === 'edit') { setMode('edit'); return; }
                if (d === 'smaller' || d === 'bigger') { ed[k].s = Math.max(0.6, Math.min(1.6, ed[k].s + (d === 'bigger' ? 0.04 : -0.04))); paint(k); return; }
                if (d === 'reset') { ed[k] = { dx: 0, dy: 0, s: 1 }; paint(k); return; }
                if (d === 'save') {
                    b.disabled = true;
                    try {
                        const orig = parts.orig || { front: parts.front, back: parts.back, backFront: parts.backFront, sideFront: parts.sideFront, sideBack: parts.sideBack };
                        const wrap = (str, key) => str && layers[key] ? `<g data-hair-adj="1" transform="${tf(key)}">${str}</g>` : str;
                        const np = Object.assign({}, parts, { orig, adj: JSON.parse(JSON.stringify(ed)),
                            front: wrap(orig.front, 'frontF'), back: wrap(orig.back, 'frontB'), backFront: wrap(orig.backFront, 'back'),
                            sideFront: wrap(orig.sideFront, 'sideF'), sideBack: wrap(orig.sideBack, 'sideB') });
                        const nk = 'raw_hair_' + id + '_' + Date.now().toString(36);
                        await this.put(id, nk, np, key);
                        toast(`${m.name}的頭髮修好了`, 'good');
                        mask.remove();
                    } catch (x) {
                        console.warn('[RAW] 修整髮型沒存成', x);
                        toast('沒存成：' + (x.message || x), 'bad'); b.disabled = false;
                    }
                }
            });
        },
    };

    // ── 星探找來的人（和開局那位）：名字、來歷、黎昂的評語、試鏡照長相交給模型寫，一批一通（名冊 raw_people，預設副模型）。
    //   數字（能力、星等、簽約金、特質效果）照規則層算好不動，只拿來描述個性；寫不成就留規則層拼的那份。
    const People = {
        busy: false,
        ROLE: { 主唱: 'main vocalist', 主舞: 'main dancer', 門面: 'visual' },
        TIER: { street: 'found on the street, at a school, or at a part-time job', circle: 'poached from a dance studio, a small agency, or the indie music scene', vip: 'an experienced trainee lured away from a big company with money' },
        TRAIT: { perfectionist: 'has a voice of their own but is too hard on themselves', stage: 'comes alive the moment a camera is on, still rough', viral: 'draws attention online without trying', stamina: 'can practise until midnight and still smile', budget: 'frugal, keeps the company\'s costs down', moodmaker: 'keeps the practice room lively' },
        SYS: [
            '你要替一款偶像經紀公司養成遊戲寫「星探找來的練習生」。遊戲設定在一座虛構的現代城市。星探叫黎昂，嘴硬、話少、看人很準，平常窩在 E 區車廠修車，掛名經紀公司的負責人。',
            '每位候選人的遊戲數字已經定好，寫在 <candidates> 裡：性別、位置、唱歌跳舞魅力哪項強哪項弱、個性特質、從哪種管道找來。你的工作是把每一位寫成一個真的、有自己生活的年輕人，讓玩家光看資料就知道自己想不想簽他。數字只拿來決定他是什麼樣的人，內文不要出現數字、星等或能力的名稱。',
            '',
            '每位都要寫下面這些，全部用繁體中文（試鏡照那幾項除外）：',
            '- name：中文全名，兩到三個字，像 2005 年前後出生、在華語城市長大的人真的會叫的名字。同一批裡姓不重複、名字裡的字也不重複，也不要跟 <taken> 裡任何名字共用字。不要網路小說、偶像小說那種輕飄飄的單字名；家常的、長輩取的、有點少見的混著用。',
            '- age：17 到 23 之間的數字。',
            '- tagline：一句讓人記住他是誰的話，十五個字以內。',
            '- found：黎昂在哪裡、怎麼遇到他，他當時正在做什麼。兩三句。',
            '- life：他現在怎麼過日子：家裡的狀況、住在哪、在讀書還是打工、一天大概怎麼過。兩三句。',
            '- personality：他跟人相處的樣子，寫出一個優點和一個讓人頭痛的地方，而且這兩者是同一件事的兩面。兩三句。',
            '- why：他為什麼想出道，以及他不太會主動說出口的那一部分。一兩句。',
            '- habits：三個具體的小習慣或喜好，用「、」隔開。',
            '- voice：他講話的口氣，後面接一句他真的會說的話，用「」括起來。',
            '- sing：他唱歌的聲音，用英文短句寫音色、音域、擅長怎麼唱（給錄歌的機器看），要跟他唱歌的強弱和位置對得上；不寫性別和年紀。',
            '- leon：黎昂對他的評語，用黎昂自己的口氣，一到兩句。要指著這個人身上具體的東西講（從 found、life 或他的強項弱項），不准是空泛的稱讚。',
            '- 試鏡照（照片要看得出他是誰）：hair、hair_color、eyes、skin 各從 <options> 的清單裡原封不動抄一個；outfit 用英文短句寫他那天剛好穿的衣服；scene 用英文短句寫照片在哪裡拍的、什麼姿勢和表情，地點要接得上 found；feature 用英文短句寫一個讓人一眼認出他的外表特徵（臉上、手上、身上戴的東西這一類，不要寫髮型、髮色、眼睛顏色）。',
            '',
            '同一批的人要彼此明顯不同：出身、家庭、個性、說話口氣、想出道的理由都不要撞，句子也不要每位都用同一個套路寫。',
            '',
            '只輸出下面的格式，每位一塊，不要其他文字：',
            '<candidate id="ID"><name></name><age></age><tagline></tagline><found></found><life></life><personality></personality><why></why><habits></habits><voice></voice><sing></sing><leon></leon><hair></hair><hair_color></hair_color><eyes></eyes><skin></skin><outfit></outfit><scene></scene><feature></feature></candidate>',
        ].join('\n'),
        cfg() {
            const OS = win.OS_SETTINGS || window.OS_SETTINGS;
            let c = {};
            if (OS) { const sec = OS.getSecondaryConfig ? OS.getSecondaryConfig() : null; c = (sec && (sec.key || (sec.useSystemApi && sec.stProfileId))) ? sec : (OS.getConfig ? OS.getConfig() : {}); }
            return Object.assign({}, c || {}, { route: 'raw_people' });
        },
        chat(msgs, task, label) {
            const api = win.OS_API || window.OS_API;
            if (!api || !api.chat) return Promise.resolve(null);
            const cfg = Object.assign(this.cfg(), { route: task || 'raw_people' });
            return new Promise((res) => {
                try { api.chat(msgs, cfg, null, (r) => res(String(r == null ? '' : r)), () => res(null), { task: task || 'raw_people', label: label || '素顏企劃・星探找來的人', keepCodeFences: true }); }
                catch (e) { res(null); }
            });
        },
        level: (v) => v >= 42 ? 'strong' : v >= 30 ? 'decent' : 'weak',
        // list＝要寫的人（候選人或開局那位）；tier＝哪種星探找的。回寫成幾位
        async write(list, tier) {
            const r = R(), st = r.get(), L = r.LOOKS;
            if (!list.length || !L) return 0;
            const team = st.team === 'girl' ? 'girl' : 'boy';
            const taken = st.members.filter(m => !list.includes(m)).map(m => m.name);
            const user = '<taken>' + (taken.join('、') || '(none)') + '</taken>\n<options>\nhair: ' + L.hair[team].join(' | ') + '\nhair_color: ' + L.hairColor.join(' | ') +
                '\neyes: ' + L.eyes.join(' | ') + '\nskin: ' + L.skin.join(' | ') + '\n</options>\n<candidates>\n' + list.map(c =>
                    '<candidate id="' + c.id + '">\ngender: ' + (team === 'girl' ? 'female' : 'male') + '\nposition: ' + (this.ROLE[c.role] || c.role) +
                    '\nwhere found: ' + (this.TIER[tier] || this.TIER.street) +
                    '\nsinging: ' + this.level(c.vocal) + ', dancing: ' + this.level(c.dance) + ', charisma: ' + this.level(c.charm) +
                    '\npersonality: ' + (this.TRAIT[c.traitKey] || '') + '\n</candidate>').join('\n') + '\n</candidates>';
            const raw = await this.chat([{ role: 'system', content: this.SYS }, { role: 'user', content: user }]);
            if (!raw) return 0;
            const tag = (b, k) => { const m = b.match(new RegExp('<' + k + '>([\\s\\S]*?)</' + k + '>')); return m ? m[1].replace(/<[^>]+>/g, '').trim() : ''; };
            const inList = (arr, v) => arr.find(x => x.toLowerCase() === String(v || '').toLowerCase());
            const usedNames = new Set(taken);
            let n = 0;
            for (const m of raw.matchAll(/<candidate\s+id="([^"]+)"\s*>([\s\S]*?)<\/candidate>/g)) {
                const c = list.find(x => x.id === m[1]);
                if (!c) continue;
                const b = m[2], name = tag(b, 'name');
                if (/^[一-鿿]{2,3}$/.test(name) && !usedNames.has(name)) { c.name = name; usedNames.add(name); }
                const age = parseInt(tag(b, 'age'), 10); if (age >= 15 && age <= 26) c.age = age;
                const prof = {};
                for (const k of ['tagline', 'found', 'life', 'personality', 'why', 'habits', 'voice']) { const v = tag(b, k); if (v) prof[k] = v.slice(0, 400); }
                if (Object.keys(prof).length) c.profile = prof;
                const leon = tag(b, 'leon'); if (leon) c.note = leon.slice(0, 200);
                const a = Object.assign({}, c.app || {});
                const h = inList(L.hair[team], tag(b, 'hair')); if (h) a.hair = h;
                const hc = inList(L.hairColor, tag(b, 'hair_color')); if (hc) a.hairColor = hc;
                const e = inList(L.eyes, tag(b, 'eyes')); if (e) a.eyes = e;
                const sk = inList(L.skin, tag(b, 'skin')); if (sk) a.skin = sk;
                const of = tag(b, 'outfit'); if (/^[\x20-\x7e]{4,120}$/.test(of)) a.outfit = of;
                const sc = tag(b, 'scene'); if (/^[\x20-\x7e]{4,240}$/.test(sc)) a.scene = sc;
                const ft = tag(b, 'feature'); if (/^[\x20-\x7e]{4,160}$/.test(ft)) a.feature = ft;
                const sg = tag(b, 'sing'); if (/^[\x20-\x7e]{4,160}$/.test(sg)) a.sing = sg;
                c.app = a; n++;
            }
            if (n) r.save();
            return n;
        },
    };

    // ── 小工具
    function toast(msg, tone) {
        if (!root) return;
        let el = root.querySelector('.rawa-toast');
        if (!el) { el = document.createElement('div'); el.className = 'rawa-toast'; el.setAttribute('role', 'status'); root.appendChild(el); }
        el.className = 'rawa-toast' + (tone ? ' is-' + tone : '');
        el.textContent = msg;
        el.hidden = false;
        clearTimeout(toastT);
        toastT = setTimeout(() => { el.hidden = true; }, 2600);
    }
    function cur() {
        const st = R().get();
        if (!st || !st.members.length) return null;
        let m = st.members.find(x => x.id === ui.sel);
        if (!m) { m = st.members[0]; ui.sel = m.id; }
        return m;
    }
    function moodExpr(m) { return m.sta < 25 ? 'tired' : m.mood < 35 ? 'meh' : m.mood > 80 ? 'happy' : 'calm'; }

    // ── 封面（12-07，照 Nova 的 raw_home_v2 版面）：進遊戲先到這裡。這一團的開局主唱站左邊＋右邊兩顆大入口、四顆小入口；
    //   房間（辦公室、排練室、宿舍）改成「監控」看小人，家具不再當入口，只留換房間的門。
    //   入口圖示照視覺稿畫成小物件（課表夾、通告票、企劃信封、拍立得、麥克風、電視），直接畫在牌子上、不套底框。
    const COVER_ART = 'https://raw.githubusercontent.com/nancywang3641/sound-files/main/raw_agency_v1/cover_v1/';
    const START_ART = 'https://raw.githubusercontent.com/nancywang3641/sound-files/main/raw_agency_v1/start_v1/';
    const HOME_IDLE = '「今天先從哪裡開始？」';
    const STAR = '0,-7 1.76,-2.43 6.66,-2.16 2.85,0.93 4.11,5.66 0,3 -4.11,5.66 -2.85,0.93 -6.66,-2.16 -1.76,-2.43';
    const HOME_ICONS = {   // 64×64；顏色走 CSS 的 .rhi-*（奶油、酒紅、金、深）
        sched: `<rect class="rhi-c" x="9" y="11" width="40" height="48" rx="4"/><rect class="rhi-p" x="15" y="20" width="28" height="31"/>
<path class="rhi-ln" d="M15 28h28M15 36h28M15 44h28M22 20v31M29 20v31M36 20v31"/><rect class="rhi-w0" x="22" y="28" width="7" height="8"/><rect class="rhi-w0" x="36" y="36" width="7" height="8"/><rect class="rhi-w0" x="15" y="44" width="7" height="7"/>
<rect class="rhi-g" x="21" y="5" width="16" height="10" rx="3"/><g transform="rotate(38 50 44)"><rect class="rhi-g" x="46" y="24" width="8" height="26" rx="1"/><path class="rhi-c" d="M46 50h8l-4 8z"/></g>`,
        jobs: `<g transform="rotate(-8 32 32)"><path class="rhi-c" d="M5 16H59V28A4 4 0 0 0 59 36V48H5V36A4 4 0 0 0 5 28Z"/><rect class="rhi-w" x="11" y="21" width="28" height="22" rx="2"/>
<polygon class="rhi-g" transform="translate(25 32)" points="${STAR}"/><path class="rhi-dash" d="M44 18v28"/><circle class="rhi-w" cx="51.5" cy="27" r="4"/><path class="rhi-dk" d="M51.5 31v9"/></g>`,
        proj: `<rect class="rhi-w" x="6" y="16" width="52" height="40" rx="3"/><path class="rhi-w2" d="M7 17L32 38L57 17"/><circle class="rhi-g" cx="32" cy="38" r="7"/>
<polygon class="rhi-wst" transform="translate(32 38) scale(.62)" points="${STAR}"/>`,
        files: `<g transform="rotate(-6 32 34)"><rect class="rhi-c" x="12" y="10" width="40" height="50" rx="2"/><rect class="rhi-ph" x="17" y="15" width="30" height="31"/>
<circle class="rhi-sk" cx="32" cy="27" r="6"/><path class="rhi-sk" d="M20 46C20 36 44 36 44 46Z"/><rect class="rhi-g" x="27" y="4" width="10" height="12" rx="2"/></g>`,
        demo: `<path class="rhi-lt" d="M15 21v7a17 17 0 0 0 34 0v-7"/><rect class="rhi-g" x="22" y="3" width="20" height="34" rx="10"/>
<path class="rhi-ln2" d="M24 11h16M23.5 17h17M24 30h16"/><rect class="rhi-w" x="22" y="21" width="20" height="5"/><path class="rhi-lt" d="M32 45v12M20 59h24"/>`,
        forum: `<rect class="rhi-c" x="8" y="18" width="42" height="29" rx="3"/><rect class="rhi-ph" x="13" y="23" width="32" height="19" rx="1"/><path class="rhi-ln" d="M18 29h16M18 35h11"/>
<path class="rhi-c" d="M3 50h52l-5 7H8z"/><path class="rhi-g" d="M38 3h20a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3H48l-6 5v-5h-4a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3z"/><path class="rhi-dk" d="M41 10h14M41 15h9"/>`,
        watch: `<path class="rhi-lt" d="M32 17L22 5M32 17L44 7"/><rect class="rhi-c" x="5" y="17" width="54" height="38" rx="6"/><rect class="rhi-ph" x="11" y="23" width="33" height="26" rx="4"/>
<circle class="rhi-sk" cx="27.5" cy="32" r="4.5"/><path class="rhi-sk" d="M19 49C19 40 36 40 36 49Z"/><circle class="rhi-w" cx="51" cy="29" r="3"/><circle class="rhi-w" cx="51" cy="39" r="3"/><path class="rhi-lt" d="M14 55l-3 5M50 55l3 5"/>`,
    };
    HOME_ICONS.out = `<path class="rhi-c" d="M5 16L21 10L41 16L59 10V50L41 56L21 50L5 56Z"/><path class="rhi-fold" d="M21 10V50M41 16V56"/><path class="rhi-river" d="M6 42C16 38 26 46 36 41S52 36 58 38"/>
<path class="rhi-road" d="M9 26L56 22M31 12L33 54"/><path class="rhi-w" d="M38 28c0-6 4-10 9-10s9 4 9 10c0 7-9 16-9 16S38 35 38 28Z"/><circle class="rhi-pinhole" cx="47" cy="28" r="3"/>`;
    const homeIcon = (k) => `<svg class="rawa-home-svg" viewBox="0 0 64 64" aria-hidden="true">${HOME_ICONS[k]}</svg>`;
    // 封面＝雜誌封面（12-12）：課表是大標，其他五個是封面小標（公演 12-14 起改成能開才出現的入口）（英文小字＋名字＋一行說明＋圖示）；hot＝有事時小字後面多一句（取代以前看不懂的小金點）
    const HOME_BTNS = [
        { k: 'sched', size: 'hero', name: '課表', en: 'THIS WEEK', sub: '排這週的課', quote: '「這週的課表排好了嗎？」' },
        { k: 'out', name: '外出', en: 'OUTING', sub: '週日出門走走', hot: '這週還沒去', quote: '「週日要不要出去走走？」' },
        { k: 'forum', name: '八卦板', en: 'GOSSIP', sub: '論壇和週報', hot: '有新週報', quote: '「論壇上又有人在聊我們了。週報也在筆電裡。」' },
        { k: 'files', name: '練習生', en: 'TRAINEES', sub: '大家的資料', quote: '「要看一下大家的資料跟狀態嗎？」' },
        { k: 'demo', name: '錄音室', en: 'STUDIO', sub: '寫歌錄歌', quote: '「Demo 的幾個版本都在這，要聽聽看嗎？」' },
        { k: 'watch', name: '監控', en: 'CCTV', sub: '看看大家在幹嘛', quote: '「辦公室、排練室跟宿舍的監視器都開著。」' },
    ];
    const HOME_TOOLS = [
        { act: 'restart', icon: 'fa-rotate-left', name: '重來' },
    ];
    // 別的檔掛上來的按鈕（測試那支 os_raw_test.js 用）：畫在封面右上、重來前面。那支拿掉這裡不用動
    const extraTools = [];
    function addTool(t) { if (t && t.name && typeof t.run === 'function') { extraTools.push(t); if (root) Home.render(); } }
    const toolApi = () => ({ sheet: (title, body, o) => sheet(title, body, o), closeSheet, toast, renderAll, R });
    // rawa-home-busy＝之後「派出去」的誰在忙那排（沒人出門就藏著）；quote-go＝之後封面提醒句的「去看」（還沒接，先藏著）
    function homeHtml() {
        const btn = (b) => `<button type="button" class="rawa-home-ln${b.size === 'hero' ? ' is-head' : ''}" data-home="${b.k}" data-quote="${esc(b.quote)}">
<span class="rawa-home-in"><span class="rawa-home-ico">${homeIcon(b.k)}</span><span class="rawa-home-txt"><small class="rawa-home-k">${b.en}${b.hot ? `<b class="rawa-home-tag">${b.hot}</b>` : ''}</small><span class="rawa-home-lb">${b.name}</span><em class="rawa-home-note">${b.sub}</em></span></span></button>`;
        return `<section class="rawa-home is-stand" data-r="home" hidden>
  <div class="rawa-home-bg"><img class="rawa-home-hero" data-r="hero" alt="" draggable="false"></div>
  <div class="rawa-home-figbox"><img class="rawa-home-fig is-half" data-r="fig" alt="" draggable="false"></div>
  <header class="rawa-home-top">
    <div class="rawa-home-logo"><img src="${START_ART}logo.webp" alt="素顏企劃 RAW" draggable="false"></div>
    <div class="rawa-home-tools"><span class="rawa-home-xtools" data-r="xtools"></span>${HOME_TOOLS.map(x => `<button type="button" class="rawa-ico" data-act="${x.act}" title="${x.name}" aria-label="${x.name}">${fa(x.icon)}</button>`).join('')}
      <button type="button" class="rawa-ico" data-act="close-game" title="離開" aria-label="離開">${fa('fa-xmark')}</button></div>
  </header>
  <div class="rawa-home-mast"><span class="rawa-home-vol" data-r="hvol"></span><div class="rawa-home-stat" data-r="hstat"></div></div>
  <div class="rawa-home-busy" data-r="busy" hidden></div>
  <div class="rawa-home-fg">
    <blockquote class="rawa-home-quote"><span data-r="quote">${HOME_IDLE.replace(/^「|」$/g, '')}</span><button type="button" class="rawa-home-go" data-r="quote-go" hidden>去看</button></blockquote>
    <div class="rawa-home-stagebox"><button type="button" class="rawa-home-stage" data-r="stage" data-home="show" hidden><i class="fa-solid fa-crown rawa-home-stage-ico" aria-hidden="true"></i><span class="rawa-home-stage-body"><small class="rawa-home-stage-k" data-r="stage-k">DEBUT STAGE</small><b class="rawa-home-stage-lb">公演開始</b></span></button></div>
    <nav class="rawa-home-menu" aria-label="主頁入口">${HOME_BTNS.map(btn).join('')}</nav>
  </div>
</section>`;
    }

    // ── 骨架（只建一次）
    function shell() {
        root.innerHTML = `
<div class="rawa-top">
  <div class="rawa-title">素顏企劃 <i>RAW</i></div>
  <div class="rawa-when" data-r="when"></div>
  <div class="rawa-money" data-r="money"></div>
</div>
<div class="rawa-body" data-r="body">
  <section class="rawa-cam is-rehearsal" data-r="cam">
    <div class="rawa-cam-hud"></div>
    <div class="rawa-place" data-r="place"></div>
    <div class="rawa-rec" data-r="rec">REC</div>
    <div class="rawa-roomsw" data-r="roomsw" hidden>
      <button type="button" data-place="dorm">宿舍</button><button type="button" data-place="rehearsal">排練室</button><button type="button" data-place="office">辦公室</button>
    </div>
    <div class="rawa-dormsw" data-r="dormsw" hidden></div>
    <div class="rawa-floor" data-r="floor"><div class="rawa-office-host" data-r="office" hidden></div></div>
    <div class="rawa-strip" data-r="strip"></div>
  </section>
  <nav class="rawa-clip-tabs" aria-label="夾板分頁">
    <button type="button" class="rawa-clip-tab is-on" data-act="sched" aria-current="page">本週排程</button>
    <button type="button" class="rawa-clip-tab" data-act="jobs">通告</button>
    <button type="button" class="rawa-clip-tab" data-act="proj">企劃</button>
    <button type="button" class="rawa-clip-tab" data-act="contacts">名片盒<b class="rawa-clip-n" data-r="boxN" hidden></b></button>
    <button type="button" class="rawa-clip-tab" data-act="ledger">帳本</button>
  </nav>
  <section class="rawa-board" data-r="boardWrap">
    <div class="rawa-board-top"><div class="rawa-board-mini" data-r="mini"></div><div class="rawa-board-id" data-r="bhead"></div></div>
    <div class="rawa-board-in" data-r="board"></div>
    <div class="rawa-board-book" data-r="book" hidden></div>
  </section>
</div>${homeHtml()}
<button type="button" class="rawa-homebtn" data-act="home" aria-label="回主頁">${fa('fa-house')}<span>主頁</span></button>`;
        root.addEventListener('click', onClick);
        root.addEventListener('change', (e) => {   // 星圈自動刷新的三個數字
            const el = e.target.closest && e.target.closest('[data-cc-set]');
            const T = el && Circle.trig();
            if (T) { T.setCfg({ [el.dataset.ccSet]: Number(el.value) }, '素顏企劃星圈自動刷新'); openLaptop('circle'); }
        });
        Home.bind();
        root.addEventListener('pointerdown', onDown);
        document.addEventListener('pointermove', onMove);
        document.addEventListener('pointerup', onUp);
        document.addEventListener('pointercancel', onUp);
    }
    const $ = (k) => root ? root.querySelector('[data-r="' + k + '"]') : null;   // 面板收掉之後晚到的重畫：畫面不在就不畫

    // 出道前封面左下那句：還差什麼（以前點公演那列才跳的提示）；能開了就指下面那顆入口。沒過要等幾週的那句由 nextGoal 講
    function showNeedText() {
        const r = R(), st = r.get(), lock = r.showLock ? r.showLock() : null;
        if (st.showcase || lock) return '';
        if (r.showReady()) return 'Demo 定好了，粉絲也夠了。按「公演開始」就上台。';
        const need = [];
        if (!st.demo.finished) { const dq = r.demoCur && r.demoCur(); need.push(dq ? `Demo 錄完（《${dq.title}》${dq.doneDays}/${dq.needDays} 天）` : st.demo.unlocked ? '在錄音室寫一首歌、排進課表錄完' : '月考通過、錄完 Demo'); }
        else if (!st.demo.final) need.push('去錄音室選一版 Demo 定稿');
        if (st.fans < 500) need.push(`粉絲 500（現在 ${st.fans.toLocaleString()}）`);
        return need.length ? '出道公演還差：' + need.join('、') + '。' : '';
    }
    // 公演第一次能開的演出（12-14）：照劇情線索頁的新線索演出（rpg/story_threads.js 的 _reveal）的節奏和聲音——
    //   門面那位的 Q 版頭從旁邊彈出、旁邊冒對話泡泡（長相照「派出去」小樣的 Q 版頭＋泡泡；420ms、thread_new）→ 說明一個字一個字打 → 停 1.4 秒
    //   → 頭和泡泡整組縮小飛落到封面下方那顆入口（620ms）→ 落定 thread_slot；
    //   擋板點一下跳一步、滾輪或右下「跳過」直接演完；演出動畫關掉不演。開始演就記在存檔 st.showRv（同一場不重演，沒過再開算新的一場）
    const rvSfx = (kind) => { try { const U = win.VN_UiSfx || window.VN_UiSfx; if (U && U.story) U.story(kind); else (win.VoidUiSfx || window.VoidUiSfx)?.play?.(kind); } catch (e) {} };
    const StageRv = {
        rv: null,
        key() { const d = R().get().debut; return 'debut:' + ((d && d.tries) | 0); },
        need() { const st = R().get(); return !st.showcase && st.showRv !== this.key(); },
        // 封面真的在最上面（量封面正中間那一點最上層是不是封面自己的東西）：錄音室、公演那種整頁蓋上去的時候不演，免得演在後面看不到又記掉
        onTop(home) {
            const b = home.getBoundingClientRect();
            if (!b.width || !b.height) return false;
            const hit = home.ownerDocument.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
            return !!hit && home.contains(hit);
        },
        why() {
            const r = R(), st = r.get(), t = st.demo.song && st.demo.song.title, f = st.fans.toLocaleString();
            if (st.debut && !st.debut.passed) return `上次差一點，等了 ${r.SHOW_WAIT} 週。現在粉絲 ${f} 人，再上一次台吧。`;
            return `${t ? `Demo《${t}》` : 'Demo'}定稿了，粉絲也到了 ${f} 人（要 500）。`;
        },
        // 講話的人：團的門面（定位「門面」）→ 開局那位 → 第一位團員
        who() { const ms = R().get().members; return ms.find(m => m.role === '門面') || ms.find(m => m.lead) || ms[0] || null; },
        end() {
            const rv = this.rv;
            if (!rv) return;
            this.rv = null; rv.done = true;
            try { rv.step && rv.step(); } catch (e) {}
            rv.anims.forEach(a => { try { a.cancel(); } catch (e) {} });
            [rv.card, rv.shield, rv.skip].forEach(n => { try { n && n.remove(); } catch (e) {} });
            rv.btn.classList.remove('is-ghost');
        },
        async play(home, btn) {
            this.end();
            const doc = home.ownerDocument, rv = this.rv = { anims: new Set(), step: null, done: false, btn };
            const alive = () => this.rv === rv && !rv.done && home.isConnected && !home.hidden;
            const wait = (ms) => new Promise(res => { const t = setTimeout(() => { rv.step = null; res(); }, ms); rv.step = () => { clearTimeout(t); rv.step = null; res(); }; });
            const anim = (elm, kf, ms, opt) => { const a = elm.animate(kf, Object.assign({ duration: ms, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' }, opt || {})); rv.anims.add(a); return a.finished.catch(() => {}); };
            const mk = (tag, cls, html) => { const n = doc.createElement(tag); n.className = cls; if (html) n.innerHTML = html; home.appendChild(n); return n; };
            btn.classList.add('is-ghost');   // 位子先留著（量得到飛去哪），看不到
            const why = this.why(), m = this.who();
            rv.shield = mk('div', 'rawa-srv-shield');
            rv.card = mk('div', 'rawa-srv-grp', `<span class="rawa-srv-head" data-r="srv-head"><span class="rawa-pol-init">${esc(m ? m.name.slice(-1) : '')}</span></span>
<div class="rawa-srv-say"><b class="rawa-srv-lb">可以開始公演囉！</b><p class="rawa-srv-tx"><span class="rawa-srv-typed"></span><span class="rawa-srv-caret"></span><span class="rawa-srv-rest">${esc(why)}</span></p><small class="rawa-srv-hint">點一下放到封面上</small></div>`);
            if (m && m.look) Looks.face(m.look, 'happy').then(svg => { const h = rv.card.querySelector('[data-r="srv-head"]'); if (svg && h && alive()) h.innerHTML = svg; });   // 衣櫥小人的頭，裁法同 .rawa-face
            rv.skip = mk('button', 'rawa-srv-skip', fa('fa-forward') + ' 跳過');
            rv.skip.type = 'button';
            rv.skip.addEventListener('click', (e) => { e.stopPropagation(); this.end(); });
            rv.shield.addEventListener('click', (e) => { e.stopPropagation(); if (rv.step) rv.step(); });
            rv.shield.addEventListener('wheel', () => this.end(), { passive: true });
            const head = rv.card.querySelector('.rawa-srv-head'), say = rv.card.querySelector('.rawa-srv-say');
            await wait(450); if (!alive()) return;
            rvSfx('thread_new');
            rv.card.style.opacity = '1';
            anim(head, [{ opacity: 0, transform: 'translateX(-70px) scale(.3)' }, { opacity: 1, transform: 'translateX(0) scale(1)' }], 420, { easing: 'cubic-bezier(.3,1.4,.6,1)' });
            await wait(160); if (!alive()) return;
            await anim(say, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1)' }], 380, { easing: 'cubic-bezier(.3,1.4,.6,1)' });
            if (!alive()) return;
            const typed = rv.card.querySelector('.rawa-srv-typed'), rest = rv.card.querySelector('.rawa-srv-rest');
            const chars = Array.from(why), per = Math.max(14, Math.min(38, Math.round(2600 / chars.length)));
            await new Promise(res => {
                let k = 0, t = 0;
                rv.step = () => { clearTimeout(t); typed.textContent = why; rest.textContent = ''; rv.step = null; res(); };
                const tick = () => {
                    if (!alive()) return res();
                    k++; typed.textContent = chars.slice(0, k).join(''); rest.textContent = chars.slice(k).join('');
                    if (k >= chars.length) { rv.step = null; return res(); }
                    t = setTimeout(tick, per);
                };
                tick();
            });
            if (!alive()) return;
            await wait(1400); if (!alive()) return;
            rv.card.querySelector('.rawa-srv-caret')?.remove();
            const E = home.getBoundingClientRect(), k = (home.offsetWidth && E.width) ? E.width / home.offsetWidth : 1;
            const a = rv.card.getBoundingClientRect(), b = btn.getBoundingClientRect();
            const dx = ((b.left + b.width / 2) - (a.left + a.width / 2)) / k, dy = ((b.top + b.height / 2) - (a.top + a.height / 2)) / k;
            await anim(rv.card, [{ opacity: 1, transform: 'translate(0,0) scale(1)' }, { opacity: .9, transform: `translate(${dx}px,${dy}px) scale(${b.width / a.width},${b.height / a.height})` }], 620, { easing: 'cubic-bezier(.5,0,.2,1)' });
            if (!alive()) return;
            btn.classList.add('is-just');
            setTimeout(() => btn.classList.remove('is-just'), 1600);
            rvSfx('thread_slot');
            this.end();
        },
    };

    // ── 封面：立繪、本週狀態、滑過入口換一句話、滑鼠視差（只在指標移動時跑 rAF，停了就收；觸控不跑）
    const unq = (t) => String(t || '').replace(/^「|」$/g, '');   // 封面引言的引號是畫上去的大「，字裡不再帶
    const Home = {
        raf: 0, tx: 0, ty: 0, cx: 0, cy: 0,
        // 這一團的開局主唱（去背、畫到膝上）站在經紀公司辦公室空景前；背景稍微糊一點、壓暗，人才跳得出來
        BG: COVER_ART + 'office.webp',
        paintHero() {
            const img = root && $('hero'), fig = root && $('fig');
            if (!img || !fig) return;
            const st = R().get(), fu = COVER_ART + (st && st.team === 'girl' ? 'kui' : 'yan') + '.webp';
            if (img.getAttribute('src') !== this.BG) img.src = this.BG;
            if (fig.getAttribute('src') !== fu) fig.src = fu;
        },
        render() {
            const el = $('home');
            if (!el) return;
            const st = R().get(), r = R();
            const show = ui.home && st && st.phase === 'play';
            el.hidden = !show;
            root.classList.toggle('is-home', show);
            if (!show) { StageRv.end(); this.still(); return; }
            const day = ui.running && ui.day >= 0 ? `週${r.DAYS[ui.day]}` : '週日';
            $('hvol').textContent = 'VOL.' + String(st.week).padStart(2, '0');
            $('hstat').innerHTML = `<span>第 ${st.week} 週・${day}</span><span>粉絲 ${st.fans.toLocaleString()}</span><span class="${st.money < r.weeklyCost().total ? 'is-low' : ''}">${money(st.money)}</span>`;
            const tool = (k) => el.querySelector('[data-act="' + k + '"]');
            const showOk = r.showReady() || !!st.showcase;
            tool('restart').disabled = ui.running;
            const xt = $('xtools');
            if (xt && xt.childElementCount !== extraTools.length) xt.innerHTML = extraTools.map((x, i) => `<button type="button" class="rawa-ico" data-xtool="${i}" title="${esc(x.name)}" aria-label="${esc(x.name)}">${fa(x.icon || 'fa-flask')}</button>`).join('');
            // 有公演能開（或演到一半）才出現的入口：第一次能開時先演一場（StageRv），之後進封面直接在定點呼吸發光；演出動畫關掉＝is-still 靜態
            const stg = $('stage');
            if (stg) {
                const on = showOk && !ui.running;
                stg.classList.toggle('is-still', !!(FX() && FX().off()));
                stg.dataset.quote = st.showcase ? '「公演還在播，回去接著演。」' : '「Demo 定好了，粉絲也夠了。要開出道公演嗎？」';
                $('stage-k').textContent = st.showcase ? 'ON AIR・接著演' : 'DEBUT STAGE';
                stg.hidden = !on;
                if (!on) StageRv.end();
                else if (StageRv.need() && !root.querySelector('.rawa-mask:not(.rfx-closing)') && StageRv.onTop(el)) {   // 上面蓋著窗、錄音室、公演就先不演（收窗 closeSheet、關錄音室 onClose 都會再叫一次 render）
                    st.showRv = StageRv.key(); R().save();
                    if (FX() && !FX().off()) StageRv.play(el, stg);
                }
            }
            const ob = el.querySelector('[data-home="out"]'); if (ob) ob.classList.toggle('is-hot', !st.sundayOutDone && !ui.running);   // 這週還沒出門
            const fb = el.querySelector('[data-home="forum"]'); if (fb) fb.classList.toggle('is-hot', !!st.lastReport && st.lastReport.week !== ui.seenReport);   // 有沒看過的週報
            el.querySelectorAll('[data-home]').forEach(b => { b.classList.toggle('is-wait', ui.running && !['sched', 'watch'].includes(b.dataset.home)); });
            const out0 = st.members.find(r.wantsOut);
            const ng = r.nextGoal ? r.nextGoal() : null;   // 公演打完以後，平常那句換成下一步
            if (!ui.quoteHold) $('quote').textContent = unq(ui.running ? '「這週進行中，碰到事情會叫你。」' : out0 ? `${out0.name}最近在想要不要走。去練習生的「團的事」看看${heShe()}。` : ng ? ng.text : showNeedText() || HOME_IDLE);
            this.paintHero();
        },
        bind() {
            const el = $('home');
            el.addEventListener('pointermove', (e) => {
                if (e.pointerType === 'touch' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
                const b = el.getBoundingClientRect();
                this.tx = Math.max(-1, Math.min(1, ((e.clientX - b.left) / (b.width || 1) - 0.5) * 2));
                this.ty = Math.max(-1, Math.min(1, ((e.clientY - b.top) / (b.height || 1) - 0.5) * 2));
                this.nudge();
            }, { passive: true });
            el.addEventListener('pointerleave', () => { this.tx = 0; this.ty = 0; this.nudge(); });
            el.addEventListener('pointerover', (e) => {
                const b = e.target.closest && e.target.closest('[data-quote]');
                if (!b || ui.running || e.pointerType === 'touch') return;   // 手機點一下會觸發 over、不一定有 out：台詞會卡住
                ui.quoteHold = true; $('quote').textContent = unq(b.dataset.quote);
            });
            el.addEventListener('pointerout', (e) => {
                const b = e.target.closest && e.target.closest('[data-quote]');
                if (!b || (e.relatedTarget && b.contains(e.relatedTarget))) return;
                ui.quoteHold = false; this.render();
            });
            this.render();
        },
        nudge() { if (!this.raf) this.raf = requestAnimationFrame(() => this.step()); },
        step() {
            this.raf = 0;
            const el = root && $('home');
            if (!el || el.hidden) return;
            this.cx += (this.tx - this.cx) * 0.08;
            this.cy += (this.ty - this.cy) * 0.08;
            el.style.setProperty('--px', this.cx.toFixed(4));
            el.style.setProperty('--py', this.cy.toFixed(4));
            if (Math.abs(this.tx - this.cx) > 0.001 || Math.abs(this.ty - this.cy) > 0.001) this.nudge();
        },
        still() { if (this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; } },
    };

    // ── 畫：頂列
    function renderTop() {
        const st = R().get(), r = R();
        const day = ui.running && ui.day >= 0 ? `週${r.DAYS[ui.day]}` : '週日';
        $('when').innerHTML = `第 <b>${st.week}</b> 週　${day}　粉絲 <b>${st.fans.toLocaleString()}</b>`;
        const mEl = $('money');
        mEl.textContent = money(st.money);
        mEl.classList.toggle('is-low', st.money < r.weeklyCost().total);
    }

    // ── 畫：攝影機（地點、狀態卡、頭像列、房間切換）
    function renderCam() {
        const st = R().get(), m = cur();
        const cam = $('cam');
        const inOffice = officeOn(), key = sceneKey();
        if (ui.room && cam.parentNode !== $('body')) $('body').insertBefore(cam, $('body').firstChild);
        else if (!ui.room && cam.parentNode !== $('mini')) $('mini').appendChild(cam);
        cam.classList.toggle('is-mini', !ui.room);
        cam.classList.toggle('is-dorm', ui.room && ui.place === 'dorm' && !inOffice);   // 舊的平面宿舍（畫不出房間時才用）
        cam.classList.toggle('is-office', inOffice);
        cam.classList.toggle('is-rehearsal', !(ui.room && (ui.place === 'dorm' || ui.place === 'office')));
        $('place').textContent = inOffice ? sceneName() : ui.room ? (ui.place === 'dorm' ? '宿舍' : '排練室') : (m && m.doing && ui.running ? m.doing : '排練室');
        $('office').hidden = !inOffice;
        if (inOffice && !ui.home) {   // 封面蓋著不蓋房間：離開封面、真的要看才蓋
            const lvKey = ui.place === 'office' ? String(R().officeLevel()) : null;
            // 辦公室、宿舍：小人專案那份正式碼現場算（os_raw_rooms.js → OS_ROOM_ACTS）；練習室的跳舞那段還沒搬過去，照舊走 os_raw_office.js
            const RR = win.OS_RAW_ROOMS || window.OS_RAW_ROOMS, impl = RR && RR.supported(key.layout) ? 'rooms' : 'office';
            if (office && office.impl !== impl) { const keepLast = office.lastOffice; office.destroy(); office = null; officeLast = keepLast; }
            if (!office) { office = (impl === 'rooms' ? RR : win.OS_RAW_OFFICE).create($('office'), { level: key.layout, room: key.id, charOf: (x) => Looks.char(x.look), exprOf: moodExpr, onEntry: openEntry, entryOk: isDoor, officeLevel: () => R().officeLevel(), onMove: paintDormSw }); office.impl = impl; office.room = key.id; office.lastOffice = officeLast; }
            else if (office.room !== key.id) {
                const upgraded = lvKey && office.lastOffice && office.lastOffice !== lvKey;
                office.setLevel(key.layout, true, key.id); office.room = key.id;
                if (upgraded) toast('辦公室換了：' + R().OFFICE[R().officeLevel()].name, 'good');
            }
            if (lvKey) { office.lastOffice = lvKey; officeLast = lvKey; }
        }
        // 宿舍：客廳、兩間房、浴室（房門也點得進去）
        $('dormsw').hidden = !(inOffice && ui.place === 'dorm');
        paintDormSw();
        $('rec').classList.toggle('is-live', ui.running);
        $('roomsw').hidden = !ui.room;
        root.querySelectorAll('[data-place]').forEach(b => b.classList.toggle('is-on', b.dataset.place === ui.place));
        $('body').classList.toggle('is-room', ui.room);
        // 頭像列
        const strip = $('strip');
        strip.innerHTML = st.members.map(x => `<button type="button" class="rawa-face${x.id === (m && m.id) ? ' is-on' : ''}" data-face="${esc(x.id)}" title="${esc(x.name)}" aria-label="${esc(x.name)}">
<span class="rawa-face-initial">${esc(x.name.slice(-1))}</span>${x.sta < 30 ? '<span class="rawa-face-tired"></span>' : ''}</button>`).join('')
            + (st.members.length < R().MAX_MEMBERS && !ui.running ? `<button type="button" class="rawa-face-add" data-act="scout" title="星探" aria-label="星探">${fa('fa-plus')}</button>` : '');
        st.members.forEach(x => {
            if (!x.look) return;
            Looks.face(x.look, moodExpr(x)).then(svg => {
                if (!svg || !root) return;
                const b = strip.querySelector('[data-face="' + CSS.escape(x.id) + '"]');
                if (!b || b.querySelector('svg')) return;
                b.querySelector('.rawa-face-initial').remove();
                b.insertAdjacentHTML('afterbegin', svg);
            });
        });
    }
    const clampPct = (v) => Math.max(0, Math.min(100, +v || 0));
    // 名片盒那個分頁耳上的數字：還沒簽的人有幾位（12-08 起課表整團一張，桌上那疊拍立得和名片盒拿掉，拍立得在課表每一列的頭）
    function renderPols() {
        const st = R().get(), bn = $('boxN'), n = (st.people || []).filter(p => !p.signed).length;
        bn.hidden = !n; bn.textContent = n || '';
    }
    // 房間模式的三個地方（辦公室、排練室、宿舍）都用 os_raw_office.js 那套畫；拿不到（舊快取）就照舊用平面圖
    let office = null, officeLast = null;
    const officeOn = () => ui.room && ['office', 'rehearsal', 'dorm'].includes(ui.place) && !!(win.OS_RAW_OFFICE || window.OS_RAW_OFFICE);
    // 宿舍：客廳、寢室（兩人一間，人多了才開下一間，最多 5 間）、淋浴間。寢室五間共用 os_raw_office.js 的 dorm_bed 那一份
    // 兩人一間、最多幾間：照隔壁 DORM_HOME 的住宿名單（PER_ROOM／MAX_ROOMS），拿不到才用 2／5
    const DORM_HOME_ = () => win.DORM_HOME || window.DORM_HOME || {};
    let DORM_PER_ROOM = 2;
    function dormRooms() {
        DORM_PER_ROOM = DORM_HOME_().PER_ROOM || 2;
        const n = Math.max(1, Math.min(DORM_HOME_().MAX_ROOMS || 5, Math.ceil(R().get().members.length / DORM_PER_ROOM)));
        const beds = Array.from({ length: n }, (_, i) => ({ id: 'dorm_bed_' + (i + 1), name: (i + 1) + ' 號房', layout: 'dorm_bed' }));
        return [{ id: 'dorm_common', name: '客廳', layout: 'dorm_common' }].concat(beds, [{ id: 'dorm_bath', name: '淋浴間', layout: 'dorm_bath' }]);
    }
    function sceneKey() {
        if (ui.place === 'office') { const k = String(R().officeLevel()); return { id: 'office' + k, layout: k }; }
        if (ui.place === 'rehearsal') return { id: 'reh', layout: 'reh' };
        const rooms = dormRooms(), d = rooms.find(x => x.id === ui.dormRoom) || rooms[0];
        ui.dormRoom = d.id;
        return { id: d.id, layout: d.layout };
    }
    function sceneName() {
        if (ui.place === 'office') return R().OFFICE[R().officeLevel()].name;
        if (ui.place === 'rehearsal') return '排練室';
        const rooms = dormRooms();
        return '宿舍・' + (rooms.find(x => x.id === ui.dormRoom) || rooms[0]).name;
    }
    // 宿舍裡誰在哪：照順序兩人一間（第 1、2 位住 1 號房…）；這一週照名字抽一次（累的人多半在自己房間，淋浴間最多一位）
    function dormWhere() {
        const st = R().get(), out = {};
        let bath = false;
        st.members.forEach((m, i) => {
            const own = 'dorm_bed_' + Math.min(DORM_HOME_().MAX_ROOMS || 5, Math.floor(i / DORM_PER_ROOM) + 1);
            let h = 7; for (const ch of m.id + ':' + st.week) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
            const r = h % 100;
            let at = m.sta < 40 ? own : r < 55 ? 'dorm_common' : r < 92 ? own : 'dorm_bath';
            if (at === 'dorm_bath') { if (bath) at = own; bath = true; }
            out[m.id] = at;
        });
        return out;
    }
    // 誰在哪：辦公室、宿舍新畫法由過日子決定（office.where()）；舊畫法才照名字抽
    const liveWhere = () => office && office.impl === 'rooms' && office.where ? office.where() : null;
    function dormCounts() { const w = liveWhere() || dormWhere(), n = {}; Object.values(w).forEach(k => { if (k) n[k] = (n[k] || 0) + 1; }); return n; }
    function paintDormSw() {
        const dsw = $('dormsw');
        if (!dsw || dsw.hidden) return;
        const n = dormCounts();
        const html = dormRooms().map(d => `<button type="button" data-dorm="${d.id}" class="${d.id === ui.dormRoom ? 'is-on' : ''}">${d.name}${n[d.id] ? `<small>${n[d.id]}</small>` : ''}</button>`).join('');
        if (dsw.innerHTML !== html) dsw.innerHTML = html;
    }
    // 排練室（舊畫法）：只放課表這一天、這個時段該在排練室上課的人（OS_RAW_ROOMS.placeNow）；拿不到就照舊全團
    function rehMembers() {
        const st = R().get(), RR = win.OS_RAW_ROOMS || window.OS_RAW_ROOMS;
        return RR && RR.placeNow ? st.members.filter(m => RR.placeNow(m) === 'rehearsal') : st.members;
    }
    function sceneMembers() {
        const st = R().get();
        if (office && office.impl === 'rooms') return st.members;   // 新畫法：全團交進去，誰在這間由過日子決定
        if (ui.place === 'rehearsal') return rehMembers();
        if (ui.place !== 'dorm') return st.members;
        const w = dormWhere();
        return st.members.filter(m => w[m.id] === ui.dormRoom);
    }
    // 轉場（os_raw_fx.js）：拿不到就直接換
    const FX = () => win.OS_RAW_FX || window.OS_RAW_FX || null;
    // 音效（os_raw_sfx.js）：sfx(名字, { at: 晚幾秒, fx: 跟著演出動畫開關 })
    const sfx = (n, o) => { const S = win.OS_RAW_SFX || window.OS_RAW_SFX; return S ? S.play(n, o) : null; };
    // 監控換房間：整個監控開著（不是課表旁邊那格小的）才演錄影機切鏡，房間那張圖跟著推近拉回
    function camGo(swap) {
        const fx = FX(), cam = $('cam');
        if (!fx || !ui.room || ui.home || !cam) { swap(); return; }
        fx.cut(cam, swap, { zoom: () => $('office') });
    }
    // 房間只拿來看（12-07）：家具不做成可點的，功能都從封面進；留下換房間的門（宿舍的門、地墊回辦公室）
    const isDoor = (k) => /^(room|place):/.test(k);
    function openEntry(k) {
        if (k === 'schedule') { ui.room = false; renderAll(); return; }
        // 宿舍的門：左門淋浴間、右門選寢室（只有一間就直接進去）、寢室和淋浴間門口地墊回客廳；客廳和練習室門口地墊回辦公室
        if (k === 'room:bath' || k === 'room:common') { camGo(() => { ui.dormRoom = k === 'room:bath' ? 'dorm_bath' : 'dorm_common'; renderAll(); }); return; }
        if (k === 'room:pick') {
            const beds = dormRooms().filter(d => d.layout === 'dorm_bed'), w = dormWhere(), st = R().get();
            if (beds.length === 1) { camGo(() => { ui.dormRoom = beds[0].id; renderAll(); }); return; }
            sheet('去哪一間', `<div class="rawa-picks">${beds.map(d => { const who = st.members.filter((m, i) => 'dorm_bed_' + Math.min(DORM_HOME_().MAX_ROOMS || 5, Math.floor(i / DORM_PER_ROOM) + 1) === d.id).map(m => m.name);
                return `<button type="button" class="rawa-pick" data-dorm="${d.id}">${fa('fa-bed')}<b>${esc(d.name)}</b><small>${esc(who.length ? who.join('、') : '空房')}</small></button>`; }).join('')}</div>`);
            return;
        }
        if (k === 'place:office') { camGo(() => { ui.place = 'office'; renderAll(); }); return; }
        if (ui.running) { toast('這週跑完再來辦公室'); return; }
        if (k === 'notice') { ui.openJob = null; openJobs(); }
        else if (k === 'contacts') openContacts();
        else if (k === 'laptop') openLaptop();
        else if (k === 'phone') openPhone();
        else if (k === 'trainees') openFolder();
        else if (k === 'ledger') openLedger(false);
        else if (k === 'out') goOutMap();
    }

    // ── 小人：主畫面一位、房間模式全員；元素照人留著，只換位置和那一格
    const dolls = new Map();   // id → { el, look, c }
    function syncDolls() {
        const st = R().get(), floor = $('floor');
        if (officeOn() && office) office.sync(sceneMembers(), ui.sel);
        const list = officeOn() ? [] : ui.room ? st.members : (cur() ? [cur()] : []);
        const keep = new Set(list.map(m => m.id));
        dolls.forEach((d, id) => { if (!keep.has(id)) { d.el.remove(); dolls.delete(id); } });
        list.forEach((m, i) => {
            let d = dolls.get(m.id);
            if (!d) {
                const el = document.createElement('div');
                el.className = 'rawa-doll';
                el.innerHTML = `<div class="rawa-doll-fallback">${esc(m.name.slice(-1))}</div><div class="rawa-bubble"></div>`;
                floor.appendChild(el);
                d = { el, look: null, c: null };
                dolls.set(m.id, d);
            }
            if (d.look !== m.look) {
                d.look = m.look; d.c = null;
                Looks.char(m.look).then(c => { if (dolls.get(m.id) === d && d.look === m.look) d.c = c; });
            }
            d.el.classList.toggle('is-small', ui.room);
            const n = list.length;
            const x = ui.room ? (n === 1 ? 50 : 10 + i * (80 / (n - 1))) : 50;
            d.el.style.left = x + '%';
            d.el.style.zIndex = String(3 + (ui.room ? i % 2 : 0));
            d.el.style.bottom = ui.room ? (i % 2 ? '4%' : '10%') : '';
            let tag = d.el.querySelector('.rawa-name-tag');
            if (ui.room) {
                if (!tag) { tag = document.createElement('span'); tag.className = 'rawa-name-tag'; d.el.appendChild(tag); }
                tag.textContent = m.name;
            } else if (tag) tag.remove();
        });
    }
    function drawDolls(t) {
        const st = R().get();
        dolls.forEach((d, id) => {
            if (!d.c || !d.el.isConnected) return;
            const m = st.members.find(x => x.id === id);
            if (!m || E().wakeForDraw()) return;
            const fx = ui.running ? ui.fx[id] : null;
            const motion = fx ? fx.motion : (ui.room && ui.place === 'dorm' ? (m.sta < 40 ? 'idle' : 'phone') : 'idle');
            const expr = fx ? fx.expr : moodExpr(m);
            let svg = '';
            try { svg = d.c.frame({ view: 'front', t, motion, expr }); } catch (e) { return; }
            let old = d.el.querySelector(':scope > svg');
            const fb = d.el.querySelector('.rawa-doll-fallback');
            if (fb) fb.remove();
            if (old) old.outerHTML = svg; else d.el.insertAdjacentHTML('afterbegin', svg);
        });
    }
    let lastDraw = 0, rehSig = '', rehAt = 0, rehWaking = null;
    function tick() {
        if (!root || !root.isConnected) { stop(); return; }
        if (ui.home) return;   // 封面整個蓋住房間和課表：小人看不到就不畫（公演的小人另外在 drawShow 畫）
        const now = performance.now();
        if (office && officeOn()) office.tick(now);
        // 排練室是舊的那支在畫：過日子的鐘由這裡推，每秒看一次該在排練室的人換了沒（下課、上課）
        if (office && officeOn() && office.impl === 'office' && ui.place === 'rehearsal' && now - rehAt > 1000) {
            rehAt = now;
            const RR = win.OS_RAW_ROOMS || window.OS_RAW_ROOMS;
            if (RR && RR.advance) RR.advance(now);
            const list = rehMembers(), sig = list.map(m => m.id).join(',');
            // 排練室常常空著：衣櫥共用面板沒人畫會睡，睡著時舊的那支畫人會丟錯 → 有人要畫先叫醒（同 os_raw_mv.js、os_raw_rooms.js）
            const LE = win.LobbyEmber || window.LobbyEmber;
            if (list.length && LE && LE.runtime && !rehWaking) {
                rehWaking = LE.runtime().then(rt => (rt && rt.asleep && rt.wake ? rt.wake() : null)).catch(e => console.warn('[RAW] 衣櫥叫不醒', e)).finally(() => { rehWaking = null; });
            }
            if (sig !== rehSig) { rehSig = sig; (rehWaking || Promise.resolve()).then(() => { if (office && office.impl === 'office' && ui.place === 'rehearsal') office.sync(rehMembers(), ui.sel); }); }
        }
        if (now - lastDraw < (ui.room ? 160 : 100)) return;
        lastDraw = now;
        if (ui.room) drawDolls(now / 1000);
        else if (ui.running) drawRun(now / 1000);
    }

    // ── 畫：課表木板
    const STAT_UI = { vocal: ['唱', 'fa-microphone', 120], dance: ['跳', 'fa-shoe-prints', 120], charm: ['魅', 'fa-wand-magic-sparkles', 120], sta: ['體力', 'fa-bolt', 100], form: ['狀態', 'fa-heart-pulse', 100], mood: ['心情', 'fa-face-smile', 100], trust: ['信任', 'fa-handshake', 100] };
    // 招牌技一行（12-14）：有的列名字（太久沒練的標「生疏」），沒有的說怎麼練出來
    function sigLine(m) {
        const r = R(), list = r.sigList ? r.sigList(m) : null;
        if (!list) return '';
        const top = ['vocal', 'dance', 'charm'].filter(k => m[k] >= r.STAT_TOP);
        return `<p class="rawa-sigs">${fa('fa-star')}${list.length ? list.map(s => `<span class="${s.on ? '' : 'is-off'}">${esc(s.name)}${s.on ? '' : '（生疏）'}</span>`).join('')
            : `<small>${top.length ? `${top.map(k => ({ vocal: '唱', dance: '跳', charm: '魅' })[k]).join('、')}到頂了，再上那堂課練出招牌技` : `唱跳魅練到 ${r.STAT_TOP} 以後，再上那堂課會練出招牌技`}</small>`}</p>`;
    }
    function statBar(k, v, d) {
        const [n, ic, max] = STAT_UI[k];
        return `<div class="rawa-stat s-${k}${k === 'sta' || k === 'mood' || k === 'form' ? (v < 30 ? ' is-low' : '') : ''}" title="${n} ${v}"><span class="rawa-stat-ic">${fa(ic)}</span><span class="rawa-stat-n">${n}</span><i class="rawa-stat-bar"><b data-w="${Math.round(v / max * 100)}"></b></i><span class="rawa-stat-v">${v}</span>${d ? `<em class="${d > 0 ? 'is-up' : 'is-down'}">${d > 0 ? '+' : '−'}${Math.abs(d)}</em>` : ''}</div>`;
    }
    const meter = (lbl, v) => `<span class="rawa-meter${v < 30 ? ' is-low' : ''}"><span>${lbl}</span><i><b data-w="${v}"></b></i><span>${v}</span></span>`;
    function renderBoard() {
        const st = R().get(), board = $('board');
        if (!cur()) { board.innerHTML = ''; return; }
        const plan = !ui.running && !(ui.manual || !R().WEEK_PLANS);
        const wrap = $('boardWrap'); if (wrap) wrap.classList.toggle('is-plan', plan);
        if (ui.running) renderRun(board); else if (!plan) renderTeam(board); else renderPlan(board);
        board.querySelectorAll('[data-w]').forEach(b => { b.style.width = clampPct(b.dataset.w) + '%'; });
        paintPols(board);
    }
    // 全團能力：一人一列唱跳魅，每一欄最強的綠、最弱的紅（兩個人以上才標），底下一行團體短板（最低分最低的那一科）。
    //   以前右邊一次只看選中的那個人，要比誰落後得一個個點；點一列照舊選那個人（data-face 跟拍立得同一個）
    // 個人粉一行：滿門檻才寫路線（哪種粉最多），沒滿寫還看不出來；不列每種粉的數字
    function fanLine(m) {
        const r = R(), n = r.personalFans(m), rt = r.routeOf(m);
        return '個人粉 ' + n + (rt ? '・' + rt.name + '（' + rt.fan + '最多）' : '・還看不出路線');
    }
    const CMP_K = [['vocal', '唱'], ['dance', '跳'], ['charm', '魅']];
    function teamCmp(st, sel) {
        const ms = st.members, r = R(), two = ms.length > 1;
        const hi = {}, lo = {};
        CMP_K.forEach(([k]) => { const vs = ms.map(x => x[k]); hi[k] = Math.max(...vs); lo[k] = Math.min(...vs); });
        const main = (role) => { const t = r.ROLE_MUL[role]; return t ? Object.keys(t).reduce((a, k) => t[k] > t[a] ? k : a) : ''; };
        const rows = ms.map(x => `<button type="button" class="rawa-cmp-row${x.id === sel.id ? ' is-on' : ''}" data-face="${esc(x.id)}" aria-pressed="${x.id === sel.id}">
<span class="rawa-cmp-name"><b>${esc(x.name)}</b><small>${esc(x.role)}${r.routeOf(x) ? '・' + esc(r.routeOf(x).name.replace('路線', '')) : ''}</small></span>${CMP_K.map(([k]) => {
            const c = ['rawa-cmp-v'];
            if (two && x[k] === hi[k] && hi[k] !== lo[k]) c.push('is-hi');
            if (two && x[k] === lo[k] && hi[k] !== lo[k]) c.push('is-lo');
            if (main(x.role) === k) c.push('is-main');
            return `<span class="${c.join(' ')}"><b>${x[k]}</b><i><b data-w="${Math.round(x[k] / 120 * 100)}"></b></i></span>`;
        }).join('')}</button>`).join('');
        let weak = '';
        if (two) {
            const k = CMP_K.map(([k]) => k).reduce((a, k) => lo[k] < lo[a] ? k : a);
            const who = ms.filter(x => x[k] === lo[k]).map(x => x.name).join('、');
            weak = `<p class="rawa-cmp-weak">${fa('fa-circle-exclamation')}團體短板：${CMP_K.find(x => x[0] === k)[1]}（最低 ${lo[k]}，${esc(who)}）</p>`;
        }
        return `<div class="rawa-cmp"><p class="rawa-cmp-t">全團能力</p><div class="rawa-cmp-h"><span></span>${CMP_K.map(([, n]) => `<span>${n}</span>`).join('')}</div>${rows}${weak}</div>`;
    }
    // 排課表：一人一列、拍立得當列頭（點了選這個人，右邊看他的數字），一到六刷課、日鎖著；待排區、選中那位在右邊
    // 週一安排（12-14 改版）：課表第一層。左邊每人一句提醒（唱／跳／魅／休息，訓練團員自己排）；
    //   右邊這週的工作（接過的通告一定排、板子上直接接的勾 1～3 張、錄音、拍 MV）：點頭像派人、點日子換天，底下排好的樣子。
    //   要自己調每一格按「手排課表」（照這頁排好的帶過去，進第二層那頁）。試鏡的通告照舊在通告抽屜試
    const PL_STAT = { vocal: '唱', dance: '跳', charm: '魅' };
    const PL_HINT = [['vocal', '唱', 'fa-microphone'], ['dance', '跳', 'fa-person-running'], ['charm', '魅', 'fa-star'], ['rest', '休息', 'fa-bed']];
    function planPicks() {
        const st = R().get();
        if (ui.planWeek !== st.week) { ui.planWeek = st.week; ui.picks = []; ui.plWho = {}; ui.plDay = {}; ui.plDays = {}; ui.plOff = {}; ui.hints = Object.assign({}, R().planHints ? R().planHints() : {}); }
        const can = new Set(st.boardJobs.map(j => j.uid));
        ui.picks = (ui.picks || []).filter(id => can.has(id));
        return ui.picks;
    }
    // 交給規則層的那份：板子上勾的＋接過的（帶派誰、哪天）＋錄音拍 MV（帶派誰、哪幾天、這週錄不錄）
    function planArgs() {
        const st = R().get(), ps = planPicks();
        const list = ps.concat(st.activeJobs.map(j => j.uid)).map(uid => ({ uid, who: ui.plWho[uid], day: ui.plDay[uid] }));
        ['demo_rec', 'mv_shoot'].forEach(sid => list.push({ uid: sid, off: !!ui.plOff[sid], who: ui.plWho[sid], days: ui.plDays[sid] }));
        return list;
    }
    const plFace = (m, attrs, inner, on) => `<button type="button" class="rawa-plf${on ? ' is-on' : ''}" data-plf="${esc(m.id)}" ${attrs}><span class="rawa-plf-pic"><span class="rawa-pol-init">${esc(m.name.slice(-1))}</span></span>${inner || ''}</button>`;
    function renderPlan(board) {
        const r = R(), st = r.get(), picks = planPicks(), max = r.planJobMax('self');
        const PX = win.PxBase, bt = PX ? 'pxb-btn' : 'rawa-btn';
        board.classList.toggle('pxb-paper', !!PX);
        const pv = r.planPreview('self', planArgs(), { hints: ui.hints }), at = pv.at || {}, miss = pv.miss || [];
        const jobs = r.planJobs(), nNew = picks.length, names = {};
        jobs.forEach(j => { names[j.uid] = j.title; });
        const dayBtns = (key, on, best, attr) => `<span class="rawa-pl-days">${r.DAYS.map((d, i) => `<button type="button" class="${on.includes(i) ? 'is-on' : ''}${best === i ? ' is-best' : ''}" ${attr}="${esc(key)}" data-d="${i}" aria-pressed="${on.includes(i)}" title="${best === i ? '甲方希望這天開拍' : '週' + d}">${d}</button>`).join('')}</span>`;
        // 團員表的提醒那段（一人四顆：唱跳魅寫現在幾分、休息寫體力）
        const hintBtns = (m) => {
            const h = ui.hints[m.id] || '';
            // 唱跳魅三顆鈕直接寫現在幾分（挑提醒要看得到誰哪項弱）：最低那項標出來；練到頂的那項提醒了也不會練（規則層 hint 跳過 STAT_TOP）
            const sv = ['vocal', 'dance', 'charm'].map(k => m[k] || 0), lo = Math.min(...sv);
            const val = (k) => k === 'rest' ? `<b>體${m.sta}</b>` : `<b>${(m[k] || 0) >= r.STAT_TOP ? '頂' : m[k] || 0}</b>`;
            const cls = (k) => k === 'rest' ? ' is-rest' : (m[k] || 0) >= r.STAT_TOP ? ' is-max' : (m[k] || 0) === lo ? ' is-weak' : '';
            const tip = (k, n) => k === 'rest' ? `提醒${m.name}多休息（體力 ${m.sta}）` : (m[k] || 0) >= r.STAT_TOP ? `${m.name}的${n}已經練到頂，提醒了也會改練別的` : `提醒${m.name}加強${n}（現在 ${m[k] || 0}${(m[k] || 0) === lo ? '，三項裡最弱' : ''}）`;
            return `<span class="rawa-pl-hints">${PL_HINT.map(([k, n, ic]) => `<button type="button" class="${h === k ? 'is-on' : ''}${cls(k)}" data-hint="${esc(m.id)}" data-k="${k}" aria-pressed="${h === k}" title="${esc(tip(k, n))}">${fa(ic)}<span>${n}</span>${val(k)}</button>`).join('')}</span>`;
        };
        // 右邊：工作
        const jobHtml = jobs.map(j => {
            const on = j.have || picks.includes(j.uid), lock = j.have, full = !on && nNew >= max, bad = on && miss.includes(j.uid);
            const tag = j.mode === 'red' ? (j.have ? '紅標・已接' : '公司紅標') : j.have ? '已接' : j.mode === 'invite' ? `指名・${esc(j.inviteName)}` : '直接接';
            const place = at[j.uid], chose = !j.inviteFor && ui.plWho[j.uid] && ui.plWho[j.uid][0], lit = chose || (place && place.who);   // 排不下也亮玩家派的那個人
            const who = j.inviteFor ? st.members.filter(m => m.id === j.inviteFor) : st.members;
            const top = Math.max(...st.members.map(m => m[j.reqStat] || 0));
            const assign = on ? `<div class="rawa-pl-as"><span class="rawa-pl-whos">${who.map(m => plFace(m, `data-who="${esc(j.uid)}" aria-pressed="${lit === m.id}" title="派${esc(m.name)}去（${PL_STAT[j.reqStat] || ''} ${m[j.reqStat] || 0}）"`, `<em class="${(m[j.reqStat] || 0) === top ? 'is-top' : ''}">${PL_STAT[j.reqStat] || ''}${m[j.reqStat] || 0}</em>`, lit === m.id)).join('')}${j.inviteFor ? `<small class="rawa-pl-lock">${fa('fa-lock')}只能指名的人去</small>` : ''}</span>
${dayBtns(j.uid, place ? Array.from({ length: place.days }, (_, i) => place.day + i) : [], j.best, 'data-jday')}</div>` : '';
            return `<div class="rawa-pl-job${on ? ' is-on' : ''}${lock ? ' is-lock' : ''}${bad ? ' is-miss' : ''}">
<button type="button" class="rawa-pl-pk" data-pick="${esc(j.uid)}"${lock || full ? ' disabled' : ''} aria-pressed="${on}"><span class="rawa-pl-cb">${on ? fa('fa-check') : ''}</span><span class="rawa-pl-pic">${fa(r.TYPE_ICON[j.type] || 'fa-clipboard')}</span>
<span class="rawa-pl-tt"><b>${esc(j.title)}</b><small><em class="${j.mode === 'invite' || j.mode === 'red' ? 'is-red' : ''}">${tag}</em>${esc(j.from || '')}・${j.days} 天・${money(j.pay)}${j.have && j.leftW <= 1 ? '・這週不做完就違約' : ''}</small></span></button>
${assign}${bad ? `<p class="rawa-pl-miss">${fa('fa-triangle-exclamation')}這週排不下：換個人，或先把${heShe()}別的工作挪開</p>` : ''}</div>`;
        }).join('');
        const works = r.planWorks().map(w => {
            const off = !!ui.plOff[w.sid], cells = at[w.sid] || [], who = [...new Set(cells.map(c => c[0]))], days = [...new Set(cells.map(c => c[1]))];
            const lack = pv.short && pv.short[w.sid];
            const top = Math.max(...st.members.map(m => m[w.stat] || 0));
            const nm = w.sid === 'demo_rec' ? '錄 Demo' : '拍 MV';
            const assign = off ? '' : `<div class="rawa-pl-as"><span class="rawa-pl-whos">${st.members.map(m => plFace(m, `data-wwho="${w.sid}" aria-pressed="${who.includes(m.id)}" title="${who.includes(m.id) ? '不派' : '派'}${esc(m.name)}去${nm}"`, `<em class="${(m[w.stat] || 0) === top ? 'is-top' : ''}">${PL_STAT[w.stat]}${m[w.stat] || 0}</em>`, who.includes(m.id))).join('')}</span>
${dayBtns(w.sid, days, null, 'data-wday')}</div>`;
            return `<div class="rawa-pl-job is-work${off ? '' : ' is-on'}">
<button type="button" class="rawa-pl-pk" data-woff="${w.sid}" aria-pressed="${!off}"><span class="rawa-pl-cb">${off ? '' : fa('fa-check')}</span><span class="rawa-pl-pic is-work">${fa(w.sid === 'demo_rec' ? 'fa-compact-disc' : 'fa-video')}</span>
<span class="rawa-pl-tt"><b>${nm}《${esc(w.title)}》</b><small><em>作品</em>還差 ${w.need} 格・${off ? '這週不排' : `這週排 ${cells.length} 格${lack ? `，還差 ${lack}` : ''}`}</small></span></button>
${assign}</div>`;
        }).join('');
        // 排好的樣子：一人一列，連著幾天的同一件事併成一塊；工作那塊疊上去的人的頭像
        const hintOf = (m) => ui.hints[m.id] ? (ui.hints[m.id] === 'rest' ? '偏休息' : '偏' + PL_STAT[ui.hints[m.id]]) : '';
        const kindOf = (sid) => {
            if (names[sid]) return { k: 'job', key: sid, t: names[sid] };
            if (sid === 'demo_rec' || sid === 'mv_shoot') return { k: 'work', key: sid, t: sid === 'demo_rec' ? '錄音' : '拍 MV' };
            if (r.isBlock(sid) || sid === 'music_show') { const info = r.slotInfo(sid); return { k: 'blk', key: sid, t: info.name }; }
            return { k: 'self', key: 'self', t: '' };
        };
        const rows = st.members.map(m => {
            const seg = [];
            (pv[m.id] || []).forEach(sid => { const c = kindOf(sid), last = seg[seg.length - 1]; if (last && last.key === c.key) last.n++; else seg.push(Object.assign({ n: 1 }, c)); });
            const face = `<span class="rawa-plf-pic is-sm" data-plf="${esc(m.id)}"><span class="rawa-pol-init">${esc(m.name.slice(-1))}</span></span>`;
            return `<div class="rawa-pl-mem"><span class="rawa-pl-who">${plFace(m, 'tabindex="-1" disabled')}<span class="rawa-pl-mn"><b>${esc(m.name)}</b><small><i class="${m.sta < 30 ? 'is-low' : ''}">體力 ${m.sta}</i>・信任 ${m.trust != null ? m.trust : 60}</small></span></span>${hintBtns(m)}<div class="rawa-pl-row" data-name="${esc(m.name)}">${seg.map(x => `<span class="is-${x.k}" data-n="${x.n}" title="${esc(x.t || '自己練')}">${x.k === 'job' || x.k === 'work' ? face : ''}<em>${esc(x.k === 'self' ? (x.n >= 2 ? '自己練' : '自練') + (x.n >= 3 && hintOf(m) ? '・' + hintOf(m) : '') : x.t)}</em></span>`).join('')}</div></div>`;
        }).join('');
        const table = `<div class="rawa-pl-mem is-head"><span class="rawa-pl-who">團員</span><span class="rawa-pl-hh">提醒・點一下偏那項</span><div class="rawa-pl-row is-head">${r.DAYS.map(d => `<span>${d}</span>`).join('')}</div></div>` + rows;
        const tray = r.trayBlocks().filter(b => b.kind === 'proj' || b.kind === 'meet');
        const hint = !st.planHint && st.week > 1 ? `<p class="rawa-pl-hint">${fa('fa-circle-info')}訓練交給團員自己排，你給每人一句提醒就好；通告、錄音由你派人。</p>` : '';
        const tabNow = ui.plTab === 'mem' ? 'mem' : 'work';
        const nHint = Object.keys(ui.hints).filter(id => st.members.some(m => m.id === id)).length;
        board.innerHTML = `
<div class="rawa-pl" data-pltab="${tabNow}">
  <div class="rawa-pl-top">
    <div class="rawa-tm-head"><h2 class="rawa-tm-title">${PX ? PX.title('這週的安排', 'This Week') : '這週的安排'}</h2></div>
    ${hint}
    ${r.redOpen && r.redOpen() ? `<p class="rawa-pl-red">${fa('fa-flag')}<span>紅標《${esc(r.redOpen().job.title)}》勾了就接；不接按拒絕（團員信任 +4），${r.redOpen().leftW} 週沒回當作沒接</span><button type="button" class="rawa-pl-no" data-act="red-no">拒絕</button></p>` : ''}
    ${r.promoOn && r.promoOn() ? `<p class="rawa-pl-red is-promo">${fa('fa-tv')}<span>打歌期：每週${r.DAYS[r.PROMO_DAY]}全團錄音樂節目，已經排好${st.promo.final ? '，這週是決戰' : ''}</span></p>` : ''}
    <div class="rawa-pl-tabs" role="tablist">${[['work', '工作', fa('fa-briefcase'), miss.length ? `<em class="is-bad">${miss.length}</em>` : ''], ['mem', '團員', fa('fa-users'), `<em>提醒 ${nHint}/${st.members.length}</em>`]].map(([k, n, ic, b]) => `<button type="button" role="tab" class="${tabNow === k ? 'is-on' : ''}" data-pltab-go="${k}" aria-selected="${tabNow === k}">${ic}${n}${b}</button>`).join('')}</div>
  </div>
  <section class="rawa-pl-sec" data-sec="work">
    <p class="rawa-pl-h">這週的工作<em>通告勾 1～${max} 張（${nNew}／${max}）・點頭像派人、點日子換天</em></p>
    <div class="rawa-pl-jobs">${jobHtml}${works}${!jobs.length && !works ? `<p class="rawa-pl-empty">板子上沒有直接接的通告。試鏡的在通告抽屜。</p>` : ''}</div>
  </section>
  <section class="rawa-pl-sec" data-sec="mem">
    <p class="rawa-pl-h">團員這週${miss.length ? `<em class="is-bad">${miss.length} 張這週排不下</em>` : tray.length ? `<em>待排區還有 ${tray.length} 塊，手排才放得進去</em>` : `<em>訓練團員自己排：提醒加強哪一項就偏那邊，信任高比較聽，累了會自己休息；週報寫有沒有照做</em>`}</p>
    <div class="rawa-pl-team">${table}</div>
  </section>
</div>
<div class="rawa-tm-foot">
  <button type="button" class="${bt}" data-act="plan-manual">${fa('fa-table-cells')}手排課表</button>
  <span class="rawa-pl-gap"></span>
  <button type="button" class="rawa-go-btn" data-act="plan-go">${fa('fa-play')}開始這週</button>
</div>${PX ? PX.foot(pxbFoot()) : ''}`;
        board.querySelectorAll('.rawa-pl-row [data-n]').forEach(x => { x.style.gridColumn = 'span ' + x.dataset.n; });
        paintPlFaces(board);
    }
    // 週一安排頁的頭像：同一個人的臉只要一次，貼到每個 data-plf 上（試鏡照優先，沒有用衣櫥頭像）
    function paintPlFaces(box) {
        const st = R().get();
        st.members.forEach(m => {
            const els = box.querySelectorAll(`[data-plf="${CSS.escape(m.id)}"]`);
            if (!els.length) return;
            const put = (html) => { if (!html) return; els.forEach(el => { const pic = el.classList.contains('rawa-plf-pic') ? el : el.querySelector('.rawa-plf-pic'); if (pic && el.isConnected) pic.innerHTML = html; }); };
            if (m.photo) Photos.url(m.photo).then(u => { if (u) put(`<img src="${esc(u)}" alt="">`); else if (m.look) Looks.face(m.look, moodExpr(m)).then(put); });
            else if (m.look) Looks.face(m.look, moodExpr(m)).then(put);
        });
    }
    // 週一安排頁的點擊：回 true＝處理掉了
    function planClick(t) {
        if (ui.running) return false;
        const tb = t.closest('[data-pltab-go]');
        if (tb) { ui.plTab = tb.dataset.pltabGo; renderBoard(); return true; }
        const hb = t.closest('[data-hint]');
        if (hb) { const id = hb.dataset.hint, k = hb.dataset.k; if (ui.hints[id] === k) delete ui.hints[id]; else ui.hints[id] = k; renderBoard(); return true; }
        const wb = t.closest('[data-who]');
        if (wb && !wb.disabled) { ui.plWho[wb.dataset.who] = [wb.dataset.plf]; renderBoard(); return true; }
        const jd = t.closest('[data-jday]');
        if (jd) { ui.plDay[jd.dataset.jday] = +jd.dataset.d; renderBoard(); return true; }
        // 錄音拍 MV：第一次點先把現在推薦的人和日子抄下來，再加減
        const curW = (sid) => { const pv = R().planPreview('self', planArgs(), { hints: ui.hints }), cells = (pv.at && pv.at[sid]) || []; return { who: [...new Set(cells.map(c => c[0]))], days: [...new Set(cells.map(c => c[1]))] }; };
        const ww = t.closest('[data-wwho]');
        if (ww) {
            const sid = ww.dataset.wwho, id = ww.dataset.plf, c = curW(sid);
            const who = ui.plWho[sid] || c.who, days = ui.plDays[sid] || c.days;
            ui.plWho[sid] = who.includes(id) ? who.filter(x => x !== id) : who.concat(id);
            ui.plDays[sid] = days;
            if (!ui.plWho[sid].length) ui.plOff[sid] = true;   // 一個人都不派＝這週不排
            renderBoard(); return true;
        }
        const wd = t.closest('[data-wday]');
        if (wd) {
            const sid = wd.dataset.wday, d = +wd.dataset.d, c = curW(sid);
            const days = ui.plDays[sid] || c.days;
            ui.plWho[sid] = ui.plWho[sid] || c.who;
            ui.plDays[sid] = days.includes(d) ? days.filter(x => x !== d) : days.concat(d);
            if (!ui.plDays[sid].length) ui.plOff[sid] = true;
            renderBoard(); return true;
        }
        const wo = t.closest('[data-woff]');
        if (wo) { const sid = wo.dataset.woff; ui.plOff[sid] = !ui.plOff[sid]; if (!ui.plOff[sid] && ui.plWho[sid] && (!ui.plWho[sid].length || (ui.plDays[sid] && !ui.plDays[sid].length))) { delete ui.plWho[sid]; delete ui.plDays[sid]; } renderBoard(); return true; }
        return false;
    }
    function planApply() {
        const r = R(), st = r.get(), res = r.applyPlan('self', planArgs(), { hints: ui.hints });
        ui.picks = []; ui.plWho = {}; ui.plDay = {}; ui.plDays = {}; ui.plOff = {};
        if (!st.planHint) { st.planHint = true; r.save(); }
        return res;
    }
    function renderTeam(board) {
        const st = R().get(), r = R(), m = cur();
        const list = r.brushes();
        if (!list.some(b => b.id === ui.brush)) ui.brush = 'vocal';
        // 正在拖／點選一塊：每一列能放的起始日亮、甲方（或成員）希望的那天亮金色、手指底下那幾格框起來
        const moving = ui.drag ? ui.drag.id : ui.pick;
        const mb = moving ? r.trayBlocks().find(x => x.id === moving) : null;
        const hover = ui.drag && ui.drag.over != null && mb && r.canPlace(mb.id, m.id, ui.drag.over) ? ui.drag.over : -1;
        const head = `<span class="rawa-tm-corner">練習生</span>${r.DAYS.map(d => `<span class="rawa-tm-dh">${d}</span>`).join('')}<span class="rawa-tm-dh is-sun">日</span>`;
        const rows = st.members.map(x => {
            const pol = `<button type="button" class="rawa-tm-pol${x.id === m.id ? ' is-on' : ''}" data-face="${esc(x.id)}" aria-pressed="${x.id === m.id}" aria-label="${esc(x.name)}">
<span class="rawa-pol-pic"><span class="rawa-pol-init">${esc(x.name.slice(-1))}</span></span><span class="rawa-tm-name">${esc(x.name)}</span>
<span class="rawa-tm-bars"><i class="${x.sta < 30 ? 'is-low' : ''}" title="體力 ${x.sta}"><b data-w="${x.sta}"></b></i><i class="is-mood${x.mood < 30 ? ' is-low' : ''}" title="心情 ${x.mood}"><b data-w="${x.mood}"></b></i></span></button>`;
            const cells = x.sched.map((sid, d) => {
                const info = r.slotInfo(sid), blk = r.isBlock(sid);
                const cls = ['rawa-day', 't-' + info.kind];
                if (blk) cls.push('is-block');
                if (x.id === m.id) cls.push('is-sel');
                if (mb && r.canPlace(mb.id, x.id, d)) cls.push(mb.best === d ? 'is-best' : 'is-ok');
                if (x.id === m.id && hover >= 0 && d >= hover && d < hover + mb.days) cls.push('is-hover');
                const sub = blk ? (info.job ? `${info.job.days} 天` : info.kind === 'meet' ? '約見面' : info.kind === 'req' ? '請求' : '企劃') : '';
                return `<button type="button" class="${cls.join(' ')}" data-day="${d}" data-mid="${esc(x.id)}" aria-label="${esc(x.name)}週${r.DAYS[d]}：${esc(info.name)}${blk ? '（可以拖回待排區）' : ''}">
<span class="rawa-day-b">${fa(info.icon)}<span>${esc(info.name)}</span>${sub ? `<small>${sub}</small>` : ''}</span></button>`;
            }).join('');
            return pol + cells + `<div class="rawa-day is-sun" aria-label="週日：外出"><span class="rawa-day-b">${fa('fa-lock')}</span></div>`;
        }).join('');
        const add = st.members.length < r.MAX_MEMBERS ? `<button type="button" class="rawa-tm-add" data-act="scout">${fa('fa-plus')}找人</button>` : '';
        const brushes = list.map(b => `<button type="button" class="rawa-brush${b.id === ui.brush ? ' is-on' : ''}${b.kind === 'job' || b.kind === 'proj' ? ' is-job' : ''}" data-brush="${esc(b.id)}" title="${esc(b.name)}">
${fa(b.icon)}<span>${esc(b.name)}</span><small>${esc(b.sub)}</small></button>`).join('');
        // 週末預估：照現在的課表算這週結束剩多少；做不完的通告提醒還差幾格
        const fc = r.forecast();
        const bits = [`訓練 -${fc.train + fc.demo}`, `房租＋${payLabel()} -${fc.fixed}`];
        if (fc.proj) bits.push(`企劃 -${fc.proj}`);
        if (fc.income) bits.push(`通告 +${fc.income}`);
        if (fc.royalty) bits.push(`版稅 +${fc.royalty}`);
        const short = fc.short.map(x => `<small class="rawa-est-short">《${esc(x.title)}》還差 ${x.need} 格${x.leftW <= 1 ? '，這週不排完就違約' : ''}</small>`).join('');
        // 視差底只拿標題、一般按鈕、狀態列；夾板、紙、拍立得、課程色塊、開始這週那顆照素顏企劃自己的
        const PX = win.PxBase, bt = PX ? 'pxb-btn' : 'rawa-btn';
        board.classList.toggle('pxb-paper', !!PX);
        board.innerHTML = `
<div class="rawa-tm">
  <div class="rawa-tm-main">
    <div class="rawa-tm-head"><h2 class="rawa-tm-title">${PX ? PX.title('本週排程', 'Schedule') : '本週排程'}</h2>${r.WEEK_PLANS ? `<button type="button" class="${bt}" data-act="plan-back">${fa('fa-chevron-left')}回這週安排</button>` : ''}<button type="button" class="rawa-fold" data-act="fold" title="收起課表，看房間" aria-label="收起課表，看房間">${fa('fa-angles-right')}</button></div>
    <div class="rawa-brushes">${brushes}</div>
    <p class="rawa-sec">選一種，再點格子（可以一路刷過去）；點拍立得看那個人</p>
    <div class="rawa-tm-grid" data-r="days">${head}${rows}</div>
    <div class="rawa-row rawa-tm-tools">${add}
      <button type="button" class="${bt}" data-act="weekdays">${fa('fa-layer-group')}${esc(m.name)}的週一至週五套用</button>
      <button type="button" class="${bt}" data-act="undo" ${r.canUndo() ? '' : 'disabled'}>${fa('fa-rotate-left')}復原</button>
      <button type="button" class="${bt}" data-act="proj">${fa('fa-tower-broadcast')}做企劃</button></div>
  </div>
  <aside class="rawa-tm-side">
    ${trayHtml()}
    ${teamCmp(st, m)}
    <div class="rawa-tm-who">
      <div class="rawa-tm-who-h"><b>${esc(m.name)}</b>${m.profile ? `<button type="button" class="${bt}" data-profile="${esc(m.id)}">${fa('fa-id-card')}資料</button>` : ''}</div>
      <div class="rawa-who"><span>${esc(m.role)}・${esc(m.trait)}</span></div>
      ${r.roleText(m.role) ? `<p class="rawa-cmp-grow">練起來：${esc(r.roleText(m.role))}</p>` : ''}
      <p class="rawa-cmp-grow">${fanLine(m)}</p>
      <div class="rawa-stats">${['sta', 'form', 'mood', 'trust'].map(k => statBar(k, k === 'trust' ? (m.trust != null ? m.trust : 60) : k === 'form' ? r.formOf(m) : m[k])).join('')}</div>
      ${sigLine(m)}
    </div>
  </aside>
</div>
<div class="rawa-tm-foot">
  <div class="rawa-est${fc.end < 0 ? ' is-bad' : ''}"><span>週末預估</span><b>${fc.end < 0 ? '-' : ''}${money(Math.abs(fc.end))}</b><small>${bits.join('、')}</small>${short}</div>
  <button type="button" class="${bt}" data-act="ledger">${fa('fa-book-open')}帳本</button>
  <button type="button" class="rawa-go-btn" data-act="go">${fa('fa-play')}開始這週</button>
</div>${PX ? PX.foot(pxbFoot()) : ''}`;
    }
    // 開始這週：一人一扇小窗，小人在做今天排的事，中上大字標週幾、一到六一格一格亮過去，底下是這一天的數字變化
    //   小窗背景是阿洛畫的七間（sound-files raw_agency_v1/week_v1/）：照今天做的事挑一間
    const RUN_BG = { vocal: 'vocal', demo: 'vocal', dance: 'dance', charm: 'charm', rest: 'rest', req: 'rest', meet: 'talk' };
    const JOB_BG = { stage: 'stage', fan: 'stage', variety: 'talk', drama: 'photo', ad_wear: 'photo', ad_food: 'photo', ad_drink: 'photo', ad_shoot: 'photo', ad_brand: 'photo', ad_luxury: 'photo', mv: 'stage' };
    function runBg(m, d) {
        const r = R(), st = r.get(), sid = m.sched[d], info = r.slotInfo(sid);
        if (/休養|休息|自習/.test(m.doing || '')) return 'rest';
        if (info.job) return info.job.type === 'fan' && info.job.key === 'live' ? 'talk' : JOB_BG[info.job.type] || 'stage';
        const pj = (st.projects || []).find(x => x.uid === sid);
        if (pj || info.kind === 'proj') return pj && pj.kind === 'merch' ? 'photo' : 'talk';
        return RUN_BG[sid] || RUN_BG[info.kind] || 'dance';
    }
    function renderRun(board) {
        const st = R().get(), r = R(), d = Math.max(0, ui.day);
        const tabs = r.DAYS.map((x, i) => `<span class="rawa-run-tab${i < d ? ' is-done' : i === d ? ' is-now' : ''}">${x}${i < d ? fa('fa-check') : ''}</span>`).join('');
        const wins = st.members.map(m => {
            const sid = m.sched[d], info = r.slotInfo(sid), dl = (ui.delta && ui.delta[m.id]) || [];
            const doing = String(m.doing || info.name).replace(/中$/, '');
            return `<div class="rawa-run-win" data-run="${esc(m.id)}">
  <div class="rawa-run-cam is-${runBg(m, d)}"><div class="rawa-run-doll"><span class="rawa-doll-fallback">${esc(m.name.slice(-1))}</span></div><div class="rawa-bubble"></div></div>
  <div class="rawa-run-card"><div class="rawa-run-name"><b>${esc(m.name)}</b><span class="rawa-run-act">${fa(info.icon)}${esc(doing)}</span></div>
  <div class="rawa-stats rawa-run-d">${dl.length ? dl.map(x => statBar(x.k, m[x.k] || 0, x.v)).join('') : '<span class="rawa-run-none">—</span>'}</div></div>
</div>`;
        }).join('');
        board.innerHTML = `
<div class="rawa-run">
  <h2 class="rawa-run-day"><span>週${r.DAYS[d]}</span></h2>
  <div class="rawa-run-tabs">${tabs}</div>
  <div class="rawa-run-wins">${wins}</div>
  <div class="rawa-run-foot"><span class="rawa-run-cost">今日支出 <b>${money(ui.spentToday || 0)}</b></span>
    <button type="button" class="rawa-btn" data-act="pause">${fa(ui.paused ? 'fa-play' : 'fa-pause')}${ui.paused ? '繼續' : '暫停'}</button>
    <button type="button" class="rawa-go-btn is-small" data-act="skip">${fa('fa-forward')}快轉</button></div>
</div>`;
        // 小人：每扇窗綁這個人的衣櫥角色，tick 照今天的動作畫
        runDolls.clear();
        st.members.forEach(m => {
            const el = board.querySelector('[data-run="' + CSS.escape(m.id) + '"] .rawa-run-doll');
            if (!el) return;
            const slot = { el, c: null, id: m.id };
            runDolls.set(m.id, slot);
            Looks.char(m.look).then(c => { if (runDolls.get(m.id) === slot) slot.c = c; });
        });
    }
    const runDolls = new Map();
    function drawRun(t) {
        runDolls.forEach((s, id) => {
            if (!s.c || !s.el.isConnected || E().wakeForDraw()) return;
            const fx = ui.fx[id] || {};
            let svg = '';
            try { svg = s.c.frame({ view: 'front', t: t + s.el.offsetLeft / 300, motion: fx.motion || 'idle', expr: fx.expr || 'calm' }); } catch (e) { return; }
            const fb = s.el.querySelector('.rawa-doll-fallback'); if (fb) fb.remove();
            const old = s.el.querySelector(':scope > svg');
            if (old) old.outerHTML = svg; else s.el.insertAdjacentHTML('afterbegin', svg);
        });
    }
    // 拍立得的照片：有試鏡照用照片，沒有用衣櫥頭像（課表每一列的頭）
    function paintPols(box) {
        const st = R().get();
        box.querySelectorAll('.rawa-tm-pol[data-face]').forEach(b => {
            const x = st.members.find(m => m.id === b.dataset.face);
            if (!x) return;
            const put = (html) => { const el = b.querySelector('.rawa-pol-pic'); if (el && html && b.isConnected) el.innerHTML = html; };
            if (x.photo) Photos.url(x.photo).then(u => { if (u) put(`<img src="${esc(u)}" alt="">`); else if (x.look) Looks.face(x.look, moodExpr(x)).then(put); });
            else if (x.look) Looks.face(x.look, moodExpr(x)).then(put);
        });
    }

    // 待排區：一塊一種顏色（通告梅紫、成員請求玫瑰、約見面薄荷、企劃奶杏），寬度照天數
    const BLK_NAME = { job: '通告', req: '成員請求', meet: '約見面', proj: '企劃' };
    function trayHtml() {
        const r = R(), list = r.trayBlocks();
        const when = (b) => b.best == null ? '' : b.kind === 'job' ? `最好週${r.DAYS[b.best]}開拍` : b.kind === 'meet' ? `約在週${r.DAYS[b.best]}` : `希望週${r.DAYS[b.best]}`;
        const due = (b) => b.leftW == null ? '這週排就好' : b.due === 'soon' ? '這週要排好' : `剩 ${b.leftW} 週要排好`;
        const blocks = list.map(b => `<button type="button" class="rawa-blk k-${b.kind} due-${b.due}${ui.pick === b.id ? ' is-picked' : ''}${ui.drag && ui.drag.id === b.id && ui.drag.moved ? ' is-lifted' : ''}" data-block="${esc(b.id)}" style="flex-grow:${b.days}" ${ui.running ? 'disabled' : ''}>
<span class="rawa-blk-k">${fa(b.icon)}${BLK_NAME[b.kind]}・${b.days} 天</span><span class="rawa-blk-from">${esc(b.from || '')}</span>
<b class="rawa-blk-t">${esc(b.title)}</b>${when(b) ? `<span class="rawa-blk-w">${esc(when(b))}</span>` : ''}
<span class="rawa-blk-due">${due(b)}</span><span class="rawa-blk-bars">${'<i></i>'.repeat(b.days)}</span></button>`).join('');
        return `<section class="rawa-tray" data-r="tray"><div class="rawa-tray-h"><b>待排區</b>${list.length ? `<span class="rawa-tray-n">${list.length}</span>` : ''}<small>${ui.pick ? '點亮起來的日期放進去，再點一次方塊取消' : '拖到日期格・排好的可以拖回來'}</small></div>
<div class="rawa-tray-list">${blocks || '<p class="rawa-tray-empty">沒有要排的。接通告、做企劃、答應成員的請求、約人見面，都會放到這裡。</p>'}</div></section>`;
    }

    function renderAll() {
        if (!root || !R().get() || ui.picking) return;   // 選團的結果正在送進劇情：停在選團頁，不翻到封面
        const st = R().get();
        if (st.phase !== 'play') { const hm = root.querySelector('[data-r="home"]'); if (hm) hm.hidden = true; renderStart(); return; }   // 重來回選團：封面（z 比選團頁高）要藏起來，不然蓋住選團那兩顆
        { const RR = win.OS_RAW_ROOMS || window.OS_RAW_ROOMS, gd = ui.running && ui.day >= 0 ? ui.day : 6; if (RR && RR.setDay) RR.setDay(st.week + ':' + gd, gd); }   // 房間的星期幾跟頂列同一天（跑一週時那天、沒在跑＝週日）
        const start = root.querySelector('.rawa-start');
        if (start) start.remove();
        if (ui.running) ui.book = null;
        renderTop(); renderCam(); renderPols(); renderBoard(); syncDolls(); Home.render();
        if (ui.book && !ui.room && !ui.home) openBook(null); else markClip();
        if (st.showcase && !root.querySelector('.rawa-show')) openShow();
        if (!ui.running && !root.querySelector('.rawa-mask')) Plot.resume();   // 主戲演完回來：給選擇
    }

    // 這次是劇情帶過來的（底下就是停在章末的那一章）：關掉會回到劇情
    const fromStory = () => { const P = win.OS_LINE_PANEL || window.OS_LINE_PANEL; return !!(P && P.underStory && P.underStory()); };
    // 選好男團或女團。劇情帶過來選的：結果直接當成下一句送進劇情、接著寫下一章，不回章末畫面；送出了才收面板。
    //   其他（自己從大廳打開的、送不出去）照舊進封面
    async function pickTeam(k) {
        const r = R(), P = win.OS_LINE_PANEL || window.OS_LINE_PANEL;
        if (ui.picking) return;
        const enterHome = () => { ui.home = true; ui.sel = null; };
        if (!fromStory() || !P.tell) { pageGo(() => { enterHome(); r.startGame(k); setupLooks(); }); return; }
        ui.picking = k;
        const s = root.querySelector('.rawa-start');
        if (s) {
            s.dataset.lit = s.dataset.picked = k;
            s.querySelectorAll('button').forEach(b => { b.disabled = true; });
            const t = s.querySelector('.rawa-start-head p'); if (t) t.textContent = '劇情接著寫下去';
        }
        r.startGame(k);
        await r.flush();   // 面板一收，每輪帶給正文的現況就改讀存檔
        const st = r.get(), me = (st.members.find(m => m.lead) || st.members[0] || {}).name, o = r.rivalLead(), team = k === 'girl' ? '女團' : '男團';
        P.did('raw', `已決定：${team}`);
        const res = await P.tell(`[System:玩家選了${team}]\n${me}留在素顏企劃這一組，當主唱起步。${o ? `${o.name}從這天起調去公司另一組新人企劃，在那邊當主唱，沒有離開公司。` : ''}\n下一章接著上一章停住的地方寫，從主角說出這個決定開始。`);
        ui.picking = '';
        if (!root) return;
        if (res === 'sent') { close(); return; }
        pageGo(() => { enterHome(); renderAll(); setupLooks(); });
        setTimeout(() => toldStory(res), 900);
    }
    // 送不出去的時候：講一句結果，給回劇情的路
    const TOLD_WHY = { noapi: '劇情還沒接上模型，這個決定先記著。', busy: '劇情那邊還在寫，這個決定先記著。', stuck: '這個決定沒有送出去，內容留在輸入框，回去按發送就會接著寫。' };
    function toldStory(why) {
        const r = R(), st = r.get();
        if (!root || !st || !st.team || !fromStory()) return;
        const me = (st.members.find(m => m.lead) || st.members[0] || {}).name, o = r.rivalLead();
        sheet(st.team === 'girl' ? '選了女團' : '選了男團', `<div class="rawa-told"><p>${esc(me)}留在這一組，當主唱起步。</p>${o ? `<p>${esc(o.name)}調去公司另一組，在那邊當主唱。</p>` : ''}${TOLD_WHY[why] ? `<p>${TOLD_WHY[why]}</p>` : ''}
<div class="rawa-row"><button type="button" class="rawa-btn is-gold" data-act="close-game">${fa('fa-book-open')}回到劇情</button><button type="button" class="rawa-btn" data-act="sheet-close">先看排練室</button></div></div>`);
    }

    // ── 開局：男團或女團
    function renderStart() {
        if (root.querySelector('.rawa-start')) return;
        // 12-07 照阿洛的選團頁：幕布舞台當底、剪影一層（左半男、右半女，滑過哪顆鈕那半邊亮起來）、標題字；鈕是程式畫的
        root.insertAdjacentHTML('beforeend', `<div class="rawa-start">${fromStory() ? `<button type="button" class="rawa-homebtn" data-act="close-game">${fa('fa-chevron-left')}<span>回到劇情</span></button>` : ''}
<div class="rawa-start-art" aria-hidden="true"><img class="rawa-start-stage" src="${START_ART}stage.webp" alt="" draggable="false">
<img class="rawa-start-sh is-boy" src="${START_ART}shadows.webp" alt="" draggable="false"><img class="rawa-start-sh is-girl" src="${START_ART}shadows.webp" alt="" draggable="false"></div>
<div class="rawa-start-head"><img class="rawa-start-logo" src="${START_ART}logo.webp" alt="素顏企劃 RAW" draggable="false"><h1>選擇經營團體</h1>
<p>維斯頓娛樂 VGB 底下快被砍掉的練習生班。五個人、一間排練室，帶他們出道。<br>沒選的那一位，會去公司另一組當主唱。</p></div>
<div class="rawa-start-picks">
  <button type="button" class="rawa-start-pick is-boy" data-team="boy"><span class="rawa-start-in"><b>男團</b>${fa('fa-chevron-right')}</span></button>
  <button type="button" class="rawa-start-pick is-girl" data-team="girl"><span class="rawa-start-in"><b>女團</b>${fa('fa-chevron-right')}</span></button>
</div></div>`);
        const s = root.querySelector('.rawa-start');
        s.querySelectorAll('.rawa-start-pick').forEach(b => {
            const side = b.dataset.team;
            b.addEventListener('pointerenter', () => s.dataset.lit = side);
            b.addEventListener('focus', () => s.dataset.lit = side);
            const dim = () => { if (!s.dataset.picked) delete s.dataset.lit; };   // 選定之後那半邊一直亮著
            b.addEventListener('pointerleave', dim);
            b.addEventListener('blur', dim);
        });
    }

    // ── 單子（浮在上面）
    function sheet(title, body, opts) {
        opts = opts || {};
        const had = root && root.querySelector('.rawa-mask:not(.rfx-closing)');   // 窗換窗（換分頁、換人）不演，只有從沒有窗到有窗才浮上來
        if (!opts.stack) closeSheet(true);   // 修整髮型疊在原頁上，保留目前團員和捲動位置
        const mask = document.createElement('div');
        mask.className = 'rawa-mask' + (opts.drawer ? ' is-drawer' : '');
        // opts.pxb：這扇窗套共用的視差底（core/aurelia_pxbase.js）；拿不到 PxBase 就照舊的長相
        const PX = opts.pxb && win.PxBase;
        mask.innerHTML = `<div class="rawa-sheet${opts.wide ? ' is-wide' : ''}${opts.cls ? ' ' + opts.cls : ''}${PX ? ' pxb-win' : ''}" role="dialog" aria-label="${esc(title)}">
<div class="rawa-sheet-head"><h2>${PX ? PX.title(title, opts.pxb.en) : esc(title)}</h2>${opts.noClose || ui.home ? '' : `<button type="button" class="rawa-sheet-close" data-act="sheet-close" aria-label="關閉">${fa('fa-xmark')}</button>`}</div>
<div class="rawa-sheet-body">${body}</div>${PX ? PX.foot(pxbFoot()) : ''}</div>`;
        if (!opts.noClose) mask.addEventListener('click', (e) => {
            if (opts.stack && (e.target === mask || e.target.closest('[data-act="sheet-close"]'))) { e.stopPropagation(); mask.remove(); }
            else if (e.target === mask) closeSheet();
        });
        root.appendChild(mask);
        if (PX) opts.pxb.seed = PX.mountNet(mask.querySelector('.rawa-sheet'), opts.pxb.seed);
        if (!had && FX()) FX().sheetIn(mask);
        return mask.querySelector('.rawa-sheet-body');
    }
    // now＝馬上拆（接著要開別的窗）；平常收窗演一下淡出，正在淡出的那扇不擋點擊、再收一次就直接拆
    function closeSheet(now) {
        ui.relOn = false;
        if (root) root.querySelectorAll('.rawa-mask').forEach(x => { if (now === true || x.classList.contains('rfx-closing') || !FX()) x.remove(); else FX().sheetOut(x); });
        stopTake();
        if (root && ui.home) setTimeout(() => { if (root && ui.home && !root.querySelector('.rawa-mask:not(.rfx-closing)')) Home.render(); }, 520);   // 蓋著時沒演的公演入口演出，收完窗再看一次
    }
    // 窗底狀態列：遊戲名、第幾週星期幾、座標（照開場登入頁的座標小字）
    function pxbFoot() { const st = R().get(), day = ui.running && ui.day >= 0 ? `週${R().DAYS[ui.day]}` : '週日'; return { name: '素顏企劃 RAW', mid: `第 ${st.week} 週・${day}`, end: 'X +0.0 Z 15.6' }; }

    // 通告卡的封面：阿洛的六格拼圖（舞台、棚內耳機、場記板、衣架、米飯、汽水瓶），直播用耳機、簽售和 MV 用舞台
    const COVER = { stage: 'stage', variety: 'variety', drama: 'drama', ad_wear: 'wear', ad_food: 'food', ad_drink: 'drink', ad_shoot: 'food', ad_brand: 'drink', ad_luxury: 'wear', mv: 'stage' };   // 新的三種廣告借最像的那張
    const coverOf = (j) => j.type === 'fan' ? (j.key === 'live' ? 'variety' : 'stage') : (COVER[j.type] || 'stage');
    // 通告抽屜
    const SCALE_TAG = { '街區': '街區', '城市': '城市', '頭部': '頭部檔期' };
    // 一張通告點開的那段：條件、按鈕（白板上那張展開、筆記本右頁都用這份）
    function jobBits(j, m, btn) {
        const r = R(), st = r.get();
        const val = m[j.reqStat], need = j.reqVal, rate = r.passRate(m, j);
        const lines = [`看重${r.STAT_NAME[j.reqStat]} ${need} 以上：${esc(m.name)}現在 ${val}${val >= need ? '' : '（不夠，完成時報酬打九折）'}`, `每天耗體力 ${-j.sta}`];
        if (j.note) lines.push(esc(j.note));
        let acts = '';
        if (j.mode !== 'audition') acts = `<button type="button" class="${btn(true)}" data-job-take="${esc(j.uid)}">${fa('fa-check')}接下來</button>`;
        else {
            if (j.q) lines.push(`<q>${esc(j.q)}</q>`);
            if (!j.failed) acts += `<button type="button" class="${btn(true)}" data-job-aud="${esc(j.uid)}" data-style="raw">硬氣接招 <span class="rawa-rate${rate < 50 ? ' is-low' : ''}">${rate}%</span></button>
<button type="button" class="${btn(false)}" data-job-aud="${esc(j.uid)}" data-style="soft">放軟配合 <span class="rawa-rate">${Math.min(96, rate + 8)}%</span></button>`;
            else lines.push(`${esc(m.name)}這次沒選上。`);
            if (j.pushCost) {
                const royal = val < need;
                acts += `<button type="button" class="${btn(false)}" data-job-push="${esc(j.uid)}" ${st.money < j.pushCost ? 'disabled' : ''}>帶資進組 ${money(j.pushCost)}</button>`;
                lines.push(royal ? `帶資塞${esc(m.name)}會被說是皇族：隊友心情 -12、口碑 -8` : `${esc(m.name)}夠格，帶資算精準投資：口碑 +4`);
            }
        }
        return { lines, acts };
    }
    const jobsSorted = () => R().get().boardJobs.slice().sort((a, b) => (b.mode === 'invite') - (a.mode === 'invite') || a.leftW - b.leftW);
    const jobMode = (j) => j.mode === 'invite' ? `<span class="rawa-tag is-invite">指名・${esc(j.inviteName)}</span>` : j.mode === 'direct' ? '<span class="rawa-tag">直接接</span>' : '<span class="rawa-tag">公開試鏡</span>';
    // 辦公室點白板＝攤開一塊白板（置中）；課表那邊（夾板分頁、加通告）＝筆記本的「通告」那頁
    function openJobs() {
        if (!ui.room) { openBook('jobs'); return; }
        const st = R().get(), r = R(), m = cur();
        const btn = (main) => `rawa-btn${main ? ' is-gold' : ''}`;
        const card = (j) => {
            const open = ui.openJob === j.uid;
            let more = '';
            if (open) { const x = jobBits(j, m, btn); more = `<div class="rawa-job-more">${x.lines.map(y => `<div>${y}</div>`).join('')}<div class="rawa-row">${x.acts}</div></div>`; }
            return `<div class="rawa-job"><button type="button" class="rawa-job-top" data-job-open="${esc(j.uid)}" aria-expanded="${open}">
<span class="rawa-job-pic cv-${coverOf(j)}" aria-hidden="true"></span>
<span><span class="rawa-job-from">${esc(j.from)}</span><br><span class="rawa-job-title">${esc(j.title)}</span><br>
<span class="rawa-job-meta">拍 ${j.days} 天｜<b>${money(j.pay)}</b>｜${j.leftW <= 1 ? '本週截止' : `剩 ${j.leftW} 週`}</span></span>
<span>${jobMode(j)}<br><span class="rawa-tag">${SCALE_TAG[j.scale] || ''}</span><br><span class="rawa-tag is-fan">${fa('fa-user-group')}${esc(r.FAN_KIND[r.fanKindOf(j)].n)}</span></span></button>${more}</div>`;
        };
        const jobs = jobsSorted();
        const active = st.activeJobs.length ? `<p class="rawa-sec">已接下的通告（在課表的待排區，拖進日期格排）</p>
<ul class="rawa-list is-gold">${st.activeJobs.map(j => `<li>${esc(j.title)}：做了 ${j.doneDays}/${j.days} 天，剩 ${j.leftW} 週</li>`).join('')}</ul>` : '';
        sheet('白板・這週通告', `${active}
<p class="rawa-sec">這週的通告（要面試的派${esc(m.name)}去）</p>
${jobs.length ? jobs.map(card).join('') : '<p class="rawa-note">這週沒有新的通告了。下週日會再刷新。</p>'}`, { wide: true, cls: 'is-whiteboard' });
    }

    // ── 筆記本（12-11）：課表旁的通告、企劃、名片、帳本收成同一本。左頁＝清單、右頁＝點開的那一項；手機一次看一頁（點了清單換右頁，右頁左上回清單）。
    //   課表頁點夾板右緣的分頁耳＝夾板裡直接換成那一頁（不另外浮一扇窗，分頁耳就是夾板那排）；ui.book 空＝本週排程。
    //   從主頁、辦公室打開（夾板不在畫面上）才浮一本，自帶索引貼。辦公室的家具（白板、名片盒、帳冊）照舊開那件東西
    const BOOK_TABS = [['jobs', '通告'], ['proj', '企劃'], ['cards', '名片'], ['ledger', '帳本']];
    const CLIP_OF = { jobs: 'jobs', proj: 'proj', cards: 'contacts', ledger: 'ledger' };
    // 夾板現在是課表還是筆記本哪一頁：分頁耳亮哪顆、夾板裡顯示哪一層
    function markClip() {
        const wrap = $('boardWrap'), host = $('book'), on = !ui.room && !ui.home && ui.book ? ui.book : null;
        if (!wrap || !host) return;
        wrap.classList.toggle('is-book', !!on);
        host.hidden = !on;
        if (!on) host.innerHTML = '';
        const want = on ? CLIP_OF[on] : 'sched';
        root.querySelectorAll('.rawa-clip-tab').forEach(b => { const me = b.dataset.act === want; b.classList.toggle('is-on', me); if (me) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    }
    function openBook(tab, o) {
        o = o || {};
        if (tab) { if (tab !== ui.book) ui.bookDetail = false; ui.book = tab; }
        tab = ui.book || 'jobs';
        const inBoard = !ui.room && !ui.home && !ui.running;
        if (o.detail != null) ui.bookDetail = o.detail;
        const r = R(), st = r.get(), m = cur();
        let L = '', Rt = '', after = null;
        if (tab === 'jobs') {
            const jobs = jobsSorted();
            if (!jobs.some(j => j.uid === ui.openJob)) ui.openJob = jobs[0] ? jobs[0].uid : null;
            const j = jobs.find(x => x.uid === ui.openJob);
            L = `<h4>這週的通告</h4>${jobs.length ? jobs.map(x => `<button type="button" class="rawa-bk-item${x.uid === ui.openJob ? ' is-on' : ''}" data-job-open="${esc(x.uid)}">
<span class="rawa-job-pic cv-${coverOf(x)}" aria-hidden="true"></span><span class="rawa-bk-item-t"><small>${esc(x.from)}</small><b>${esc(x.title)}</b><small>拍 ${x.days} 天・${money(x.pay)}・${x.leftW <= 1 ? '本週截止' : `剩 ${x.leftW} 週`}</small></span></button>`).join('') : '<p class="rawa-lg-pencil">這週沒有新的通告了。下週日會再刷新。</p>'}
${st.activeJobs.length ? `<h4>已接下（在待排區）</h4>${st.activeJobs.map(x => `<div class="rawa-lg-row"><span>${esc(x.title)}</span><i></i><b>${x.doneDays}/${x.days} 天</b></div>`).join('')}` : ''}`;
            if (j && m) {
                const x = jobBits(j, m, (main) => `rawa-ink${main ? ' is-red' : ''}`);
                Rt = `<p class="rawa-bk-from">${esc(j.from)}</p><h3 class="rawa-bk-ttl">${esc(j.title)}</h3>
<div class="rawa-bk-tags">${jobMode(j)}<span class="rawa-tag">${SCALE_TAG[j.scale] || ''}</span><span class="rawa-tag is-fan">${fa('fa-user-group')}${esc(r.FAN_KIND[r.fanKindOf(j)].n)}</span></div>
<div class="rawa-lg-row"><span>拍幾天</span><i></i><b>${j.days} 天</b></div><div class="rawa-lg-row"><span>報酬</span><i></i><b>${money(j.pay)}</b></div><div class="rawa-lg-row"><span>期限</span><i></i><b>${j.leftW <= 1 ? '本週截止' : `剩 ${j.leftW} 週`}</b></div>
<h4>派${esc(m.name)}去</h4><div class="rawa-bk-lines">${x.lines.map(y => `<p>${y}</p>`).join('')}</div><div class="rawa-inks">${x.acts}</div>`;
            } else Rt = '<p class="rawa-lg-pencil">沒有通告可以看。</p>';
        } else if (tab === 'proj') {
            const kind = ui.projKind || 'live', pick = (ui.projPick || []).filter(id => st.members.some(x => x.id === id));
            ui.projKind = kind; ui.projPick = pick;
            const n = pick.length;
            L = `<h4>要做哪一種</h4><div class="rawa-seg" role="group" aria-label="企劃種類">
<button type="button" data-proj-kind="merch" class="${kind === 'merch' ? 'is-on' : ''}">${fa('fa-camera')}拍物料</button>
<button type="button" data-proj-kind="live" class="${kind === 'live' ? 'is-on' : ''}">${fa('fa-tower-broadcast')}開直播</button></div>
<h4>出鏡成員</h4><div class="rawa-proj-members">${st.members.map(x => `<button type="button" class="rawa-face rawa-proj-m${pick.includes(x.id) ? ' is-on' : ''}" data-proj-m="${esc(x.id)}" aria-pressed="${pick.includes(x.id)}" title="${esc(x.name)}">
<span class="rawa-face-initial">${esc(x.name.slice(-1))}</span>${pick.includes(x.id) ? `<span class="rawa-proj-check">${fa('fa-check')}</span>` : ''}</button>`).join('')}</div>`;
            Rt = `<h4>這個企劃</h4>${n ? `<h3 class="rawa-bk-ttl">${esc(r.projLabel(kind, n))}</h3><p class="rawa-bk-lines">${esc(r.projEffect(kind, n))}</p>` : '<p class="rawa-lg-pencil">至少選一個人。</p>'}
<p class="rawa-lg-pencil">加進去之後放在課表的待排區，拖到哪一天，參加的人那天一起排上。</p>
<div class="rawa-inks"><button type="button" class="rawa-ink is-red" data-act="proj-ok" ${n ? '' : 'disabled'}>${fa('fa-play')}加入課表</button></div>`;
            after = (body) => st.members.forEach(x => {
                if (!x.look) return;
                Looks.face(x.look, 'happy').then(svg => {
                    const bt = body.querySelector('[data-proj-m="' + CSS.escape(x.id) + '"]');
                    if (!bt || !svg || bt.querySelector('svg')) return;
                    const i = bt.querySelector('.rawa-face-initial'); if (i) i.remove();
                    bt.insertAdjacentHTML('afterbegin', svg);
                });
            });
        } else if (tab === 'cards') {
            const list = r.contacts();
            if (!list.some(p => p.id === ui.bookPerson)) ui.bookPerson = list[0] ? list[0].id : null;
            const metN = list.filter(p => p.met).length;
            L = `<h4>名片</h4><div class="rawa-bk-ncs">${list.map(p => `<button type="button" class="rawa-nc-btn${p.id === ui.bookPerson ? ' is-on' : ''}" data-person="${esc(p.id)}" aria-label="${esc(p.name)}">${nameCard(p)}</button>`).join('')}</div>
<p class="rawa-lg-pencil">${metN ? '熟到「願意」：想出道的人可以簽約，會做事的人會來幫忙。' : '週日去徒步區、舞蹈教室、河濱公園走走，有機會碰到人、拿到名片。'}</p>`;
            const pv = ui.bookPerson ? personHtml(ui.bookPerson) : null;
            Rt = pv ? pv.html : '<p class="rawa-lg-pencil">還沒有名片。</p>';
            after = (body) => { if (pv) pv.bind(body); fillFaces(body); };
        } else {
            const lg = ledgerPages(!!o.confirm);
            L = lg.left; Rt = lg.right;
        }
        const tabs = BOOK_TABS.map(([k, n]) => `<button type="button" class="rawa-bk-tab${k === tab ? ' is-on' : ''}" data-bk-tab="${k}"${k === tab ? ' aria-current="page"' : ''}>${n}</button>`).join('');
        const back = `<button type="button" class="rawa-bk-back" data-bk-back="1">${fa('fa-arrow-left')}${{ jobs: '全部通告', proj: '選人', cards: '全部名片', ledger: '回前一頁' }[tab]}</button>`;
        const spread = (nav) => `<div class="rawa-bk${ui.bookDetail ? ' is-detail' : ''}${nav ? '' : ' is-inboard'}" data-tab="${tab}">
${nav ? `<nav class="rawa-bk-tabs" aria-label="筆記本分頁">${tabs}</nav>` : ''}
<div class="rawa-lg rawa-bk-spread"><div class="rawa-lg-page rawa-bk-page is-l">${L}</div><div class="rawa-lg-page rawa-bk-page is-r">${back}${Rt}</div></div></div>`;
        let body;
        if (inBoard) {
            closeSheet();
            body = $('book');
            if (!body) return;
            // 換頁時兩頁捲到哪留著（點清單換右頁、按鈕重畫都不跳回頂）
            const keep = [...body.querySelectorAll('.rawa-bk-page')].map(x => x.scrollTop), same = body.firstElementChild && body.firstElementChild.dataset.tab === tab;
            body.innerHTML = spread(false);
            if (same) body.querySelectorAll('.rawa-bk-page').forEach((x, i) => { x.scrollTop = keep[i] || 0; });
            markClip();
        } else body = sheet({ jobs: '通告', proj: '企劃', cards: '名片', ledger: '帳本' }[tab], spread(true), { wide: true, cls: 'is-obj is-book' });
        if (after) after(body);
    }

    function afterWin(res) {
        if (!res || !res.ok) return;
        sfx(res.pass === false ? 'down' : 'stamp');
        if (res.job && res.job.inviteFor && R().get().members.some(x => x.id === res.job.inviteFor)) ui.sel = res.job.inviteFor;   // 指名誰就回誰的課表
        toast(res.msg + (res.job ? '，放進待排區了' : ''), res.pass === false || res.royal ? 'bad' : 'good');
        if (res.pass === false) { openJobs(); return; }
        closeSheet(); ui.book = null;   // 接下來的通告放在待排區：回課表那頁
        renderAll();
    }

    // 自營企劃：選拍物料或開直播、勾出鏡成員（一人單播、兩人雙播、三人以上團播），加入課表後當一種課去排
    function openProj() {
        if (!ui.room) { openBook('proj'); return; }
        const r = R(), st = r.get(), kind = ui.projKind, pick = ui.projPick.filter(id => st.members.some(m => m.id === id));
        ui.projPick = pick;
        const n = pick.length;
        const chips = st.members.map(m => `<button type="button" class="rawa-face rawa-proj-m${pick.includes(m.id) ? ' is-on' : ''}" data-proj-m="${esc(m.id)}" aria-pressed="${pick.includes(m.id)}" title="${esc(m.name)}">
<span class="rawa-face-initial">${esc(m.name.slice(-1))}</span>${pick.includes(m.id) ? `<span class="rawa-proj-check">${fa('fa-check')}</span>` : ''}</button>`).join('');
        const body = sheet('自營企劃', `<div class="rawa-seg" role="group" aria-label="企劃種類">
<button type="button" data-proj-kind="merch" class="${kind === 'merch' ? 'is-on' : ''}">${fa('fa-camera')}拍物料</button>
<button type="button" data-proj-kind="live" class="${kind === 'live' ? 'is-on' : ''}">${fa('fa-tower-broadcast')}開直播</button></div>
<p class="rawa-sec">出鏡成員</p>
<div class="rawa-proj-members">${chips}</div>
<div class="rawa-proj-sum">${n ? `<b>${esc(r.projLabel(kind, n))}</b><small>${esc(r.projEffect(kind, n))}</small>` : '<small>至少選一個人</small>'}</div>
<div class="rawa-row"><button type="button" class="rawa-btn is-dark" data-act="sheet-close">返回課表</button>
<button type="button" class="rawa-btn is-gold" data-act="proj-ok" ${n ? '' : 'disabled'}>${fa('fa-play')}加入課表</button></div>`);
        st.members.forEach(m => {
            if (!m.look) return;
            Looks.face(m.look, 'happy').then(svg => {
                const b = body.querySelector('[data-proj-m="' + CSS.escape(m.id) + '"]');
                if (!b || !svg || b.querySelector('svg')) return;
                const i = b.querySelector('.rawa-face-initial'); if (i) i.remove();
                b.insertAdjacentHTML('afterbegin', svg);
            });
        });
    }

    // 全團課表
    function openAll() {
        const st = R().get(), r = R();
        const head = '<span></span>' + r.DAYS.map(d => `<span class="rawa-grid-h">${d}</span>`).join('');
        const rows = st.members.map(m => `<span class="rawa-grid-name">${esc(m.name)}</span>` + m.sched.map((sid, d) => {
            const info = r.slotInfo(sid);
            return `<button type="button" class="rawa-grid-cell t-${info.kind}" data-grid="${esc(m.id)}" data-day="${d}" aria-label="${esc(m.name)}週${r.DAYS[d]}：${esc(info.name)}">${fa(info.icon)}<span>${esc(info.name)}</span></button>`;
        }).join('')).join('');
        const b = r.brushes().find(x => x.id === ui.brush);
        sheet('全團課表', `<p class="rawa-note">點格子就排進「${esc(b ? b.name : '')}」。要換課程，回課表上選。</p><div class="rawa-grid">${head}${rows}</div>`, { wide: true });
    }

    // 跑一週
    // 成員來找你：答應／拒絕（答應了這週先別開始，讓你把那塊排進去）
    function requestSheet(q) {
        return new Promise(res => {
            const st = R().get(), m = st.members.find(x => x.id === q.who);
            const body = sheet(`${q.name}來找你`, `<div class="rawa-ask"><span class="rawa-ask-pic" data-r="ask-pic"><span class="rawa-pol-init">${esc(q.name.slice(-1))}</span></span>
<div class="rawa-scene">${esc(q.text)}</div></div>
<p class="rawa-note">答應會在待排區多一塊，這週要排掉；拒絕${esc(q.name)}會有點失落（心情 -6、信任 -5）。</p>
<div class="rawa-picks"><button type="button" class="rawa-pick" data-ask="1"><b>答應</b><small>放進待排區，先排好再開始這週</small></button><button type="button" class="rawa-pick" data-ask="0"><b>拒絕</b><small>照原本的課表開始這週</small></button></div>`, { noClose: true });
            if (m && m.photo) Photos.url(m.photo).then(u => { const el = body.querySelector('[data-r="ask-pic"]'); if (el && u) el.innerHTML = `<img src="${esc(u)}" alt="">`; });
            else if (m && m.look) Looks.face(m.look, 'calm').then(svg => { const el = body.querySelector('[data-r="ask-pic"]'); if (el && svg) el.innerHTML = svg; });
            body.addEventListener('click', (e) => {
                const b = e.target.closest('[data-ask]');
                if (!b) return;
                closeSheet();
                res(b.dataset.ask === '1');
            });
        });
    }
    async function runWeek() {
        const r = R();
        if (ui.running) return;
        const q = r.requestRoll();
        if (q) {
            const yes = await requestSheet(q);
            const msg = r.answerRequest(q, yes);
            if (yes) { ui.sel = q.who; ui.pick = null; renderAll(); toast(msg, 'good'); return; }
            toast(msg, 'bad');
            if (!root) return;
        }
        ui.running = true; ui.skip = false; ui.day = 0; ui.fx = {};
        Pair.weekStart();
        closeSheet();
        const rep = r.newReport(), plan = r.weekPlan();
        renderAll();
        const STATS = ['vocal', 'dance', 'charm', 'sta', 'form', 'mood', 'trust'];
        for (let d = 0; d < 6; d++) {
            if (!root) return;
            ui.day = d;
            const before = {}, spent0 = rep.spent || 0;
            r.get().members.forEach(m => { before[m.id] = STATS.map(k => m[k]); });
            const fx = r.stepDay(d, rep);
            ui.fx = {}; fx.forEach(f => { ui.fx[f.id] = f; });
            ui.delta = {};
            r.get().members.forEach(m => { const b = before[m.id] || []; ui.delta[m.id] = STATS.map((k, i) => ({ k, v: (m[k] || 0) - (b[i] || 0) })).filter(x => x.v).slice(0, 3); });
            ui.spentToday = (rep.spent || 0) - spent0;
            renderAll();
            sfx('day');
            if (!ui.skip) { const ds = Object.values(ui.delta).flat().filter(x => x.k !== 'mood' && x.k !== 'trust'); if (ds.some(x => x.v > 0)) sfx('up', { at: .15 }); else if (ds.some(x => x.v < 0)) sfx('down', { at: .15 }); }
            showFx(fx);
            Pair.onDay(d, rep);
            if (plan.eventDay === d) { ui.skip = false; await eventSheet(plan.event, rep); if (!root) return; renderAll(); }
            if (d === PLOT_DAY && Plot.P()) { ui.skip = false; await Plot.offer(rep); if (!root) return; renderAll(); }
            if (Pair.queue.length) { ui.skip = false; await Pair.showQueued(); if (!root) return; renderAll(); }
            for (const lv of (rep.lives || []).filter(x => x.d === d && !x.shown)) { lv.shown = true; ui.skip = false; await liveSheet(lv, rep); if (!root) return; renderAll(); }
            await wait(ui.skip ? 140 : 2000);
            while (ui.paused && !ui.skip && root) await wait(200);
        }
        ui.day = -1; ui.fx = {}; ui.delta = {}; ui.paused = false; runDolls.clear();
        if (Pair.queue.length) { await Pair.showQueued(); if (!root) return; }
        const done = r.endWeek(rep);
        sfx('week');
        if ((rep.earned || 0) > 0) sfx('money', { at: .35 });
        Circle.onWeek();
        ui.running = false;
        ui.room = true; ui.place = 'office';   // 週日回辦公室
        renderAll();
        if (done.left && done.left.length) await new Promise(res => leftScene(done.left, res));   // 有練習生走了：先看他離開，再看週報
        if (!root) return;
        reportSheet(done);
    }
    function showFx(fx) {
        const m = cur();
        fx.forEach(f => {
            const rw = !ui.room && root.querySelector('[data-run="' + CSS.escape(f.id) + '"] .rawa-bubble');
            if (rw && f.bubble) { rw.textContent = f.bubble; rw.classList.add('is-on'); setTimeout(() => rw.classList.remove('is-on'), 1600); }
            const d = dolls.get(f.id);
            if (d) {
                const b = d.el.querySelector('.rawa-bubble');
                if (b && (!ui.room || f.id === (m && m.id))) { b.textContent = f.bubble; b.classList.add('is-on'); setTimeout(() => b.classList.remove('is-on'), 1200); }
                const fl = document.createElement('div');
                fl.className = 'rawa-float' + (f.tone ? ' is-' + f.tone : '');
                fl.textContent = f.float;
                d.el.appendChild(fl);
                setTimeout(() => fl.remove(), 1300);
            }
            const face = root.querySelector('[data-face="' + CSS.escape(f.id) + '"]');
            if (face && !(d && !ui.room)) {
                const p = document.createElement('span');
                p.className = 'rawa-face-pop' + (f.tone === 'bad' ? ' is-bad' : '');
                p.textContent = f.float;
                face.appendChild(p);
                setTimeout(() => p.remove(), 1300);
            }
        });
    }
    function eventSheet(ev, rep) {
        return new Promise(res => {
            const r = R(), ctx = r.eventCtx(ev);
            const npc = ev.npc === 'tri' ? `<figure class="rawa-npc"><img src="${TRI_PIC}" alt="TRI"><figcaption>${esc(r.TRI.full)}・${esc(r.TRI.title)}</figcaption></figure>` : '';
            const body = sheet(ev.title, `${npc}<div class="rawa-scene"><small>週${r.DAYS[Math.max(0, ui.day)]}</small>${esc(ev.text(r.get(), ctx))}</div>
<div class="rawa-picks">${ev.choices.map((c, i) => `<button type="button" class="rawa-pick" data-ev="${i}"><b>${esc(c.label)}</b></button>`).join('')}</div>`, { noClose: true });
            body.addEventListener('click', (e) => {
                const b = e.target.closest('[data-ev]');
                if (!b) return;
                const out = r.resolveEvent(ev, ctx, +b.dataset.ev, rep);
                renderAll();
                body.innerHTML = `<div class="rawa-scene">${esc(out)}</div><div class="rawa-row"><button type="button" class="rawa-btn is-gold" data-ev-ok>${fa('fa-play')}繼續</button></div>`;
                body.querySelector('[data-ev-ok]').addEventListener('click', () => { closeSheet(); res(); });
            });
        });
    }
    function reportPaper(rep) {
        const net = rep.earned - rep.spent;
        const PL = win.OS_RAW_PLOT || window.OS_RAW_PLOT, pd = PL && PL.pend(), pc = pd && pd.chosen < 0 ? pd.ev : null;
        const sg = (n) => (n > 0 ? '+' : n < 0 ? '−' : '±') + Math.abs(n | 0).toLocaleString();
        const debts = PL ? PL.debts().slice(0, 4) : [];
        let maybe = [];
        try { const c = PL && PL.candidates(); if (c) maybe = [c.milestone, c.main].filter(Boolean).map(x => x.title).concat(c.state.map(x => x.title)).filter((x, i, a) => a.indexOf(x) === i).slice(0, 3); } catch (e) { maybe = []; }
        const notes = (rep.notes || []).slice(0, 6).concat(rep.notes && rep.notes.length > 6 ? [`…還有 ${rep.notes.length - 6} 件`] : []);
        const row = (k, v, cls) => `<div class="rawa-lg-row${cls ? ' ' + cls : ''}"><span>${k}</span><i></i><b>${v}</b></div>`;
        const list = (h, arr) => arr && arr.length ? `<h5>${h}</h5><ul>${arr.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
        return `<div class="rawa-rp"><p class="rawa-rp-head">維斯頓娛樂 VGB・${Team().named() ? esc(Team().named()) : '練習生班'}<b>第 ${rep.week} 週週報</b></p>
${pc ? `<p class="rawa-rp-play"><span>這週的戲</span><b>${esc(pc.title)}</b>${esc(pc.premise)}</p>` : ''}
${rep.fansD != null ? row('全團粉絲', sg(rep.fansD), rep.fansD > 0 ? 'is-green' : rep.fansD < 0 ? 'is-red' : '') : ''}${rep.repD ? row('口碑', sg(rep.repD), rep.repD > 0 ? 'is-green' : 'is-red') : ''}
${row('收入', '+' + money(rep.earned), 'is-green')}${row('支出', '-' + money(rep.spent), 'is-red')}
${row('其中房租雜支／' + payLabel(rep.trainee), `${money(rep.rent)}／${money(rep.wages)}`)}${rep.royalty ? row('版稅', '+' + money(rep.royalty), 'is-green') : ''}
${row('這週淨收支', (net < 0 ? '-' : '+') + money(Math.abs(net)), net < 0 ? 'is-red is-total' : 'is-green is-total')}
${list('完成的通告', rep.jobs)}${list('這週發生的事', notes)}${rep.signs && rep.signs.length ? `<h5>想走的練習生</h5><ul>${rep.signs.map(x => `<li>${esc(x.name)}，還有 ${x.left} 週可以留${heShe()}</li>`).join('')}</ul>` : ''}${list('論壇風向', rep.forum)}
${rep.form && rep.form.length ? `<h5>本週狀態</h5><p class="rawa-rp-form">${rep.form.map(x => `<span class="${x.form < 30 ? 'is-low' : ''}">${esc(x.name)} <b>${x.form}</b>${x.sigs && x.sigs.length ? `<small>${x.sigs.map(esc).join('、')}</small>` : ''}</span>`).join('')}</p>` : ''}
${debts.length ? `<h5>還掛著的帳</h5><ul>${debts.map(d => `<li>${esc(d.text)}<small class="rawa-rp-since">第 ${d.at} 週起</small></li>`).join('')}</ul>` : ''}
${maybe.length ? `<h5>下週可能</h5><p class="rawa-rp-next">${maybe.map(esc).join('、')}</p>` : ''}
${rep.next ? `<h5>下一步</h5><p class="rawa-rp-next">${esc(rep.next)}</p>` : ''}
${R().get().money < 0 ? '<p class="rawa-rp-warn">公司透支了。多接通告、少排付費課，或去車廠找黎昂。</p>' : ''}</div>`;
    }
    function reportSheet(rep, again) {
        if (again) { openLaptop('report'); return; }
        sheet(`第 ${rep.week} 週週報`, `<div class="rawa-rp-sheet">${reportPaper(rep)}</div>
<div class="rawa-inks is-center">${Plot.ready() ? `<button type="button" class="rawa-ink is-gilt" data-act="plot-play">${fa('fa-masks-theater')}看這週的主戲</button>` : ''}${rep.signs && rep.signs.length ? `<button type="button" class="rawa-ink is-gilt" data-act="stay">${fa('fa-person-walking-arrow-right')}${esc(rep.signs[0].name)}想走</button>` : ''}${Later.list.length ? `<button type="button" class="rawa-ink is-gilt" data-act="later-play">${fa('fa-clapperboard')}看這週的戲（${Later.list.length} 場${Later.pending().length ? '・1 通' : ''}）</button>` : ''}<button type="button" class="rawa-ink is-red" data-act="sheet-close">${fa('fa-sun')}進入週日</button></div>`, { cls: 'is-obj is-report' });
        if (rep.demoDone) toast('Demo 錄完了，週日去錄音室試聽定稿', 'good');
    }

    // 週日外出＝奧瑞亞大地圖（跟大廳的「出門」同一個 showOsApp('map')）。能去的地方掛在地圖上對應的地點（AUREALIS_MAP.setGuest）：
    //   點了地圖先關、素顏企劃重開，接著演那一趟（runOut：好處、偶遇、名片）。地點照 map_data 七區挑，視差書咖不在城裡、不放。
    //   宿舍談心不是城裡的地方，放在地圖左下那張小卡；錄音室不算外出，封面有自己的鈕。
    const OUT_AT = {
        street: { zone: 'A', fac: 'Commerce_District' },   // 徒步區＝日暉區商業街
        dance: { zone: 'B', fac: 'Graffiti_Buildings' },   // 舞蹈教室＝夜韻街區藝術街
        park: { zone: 'C', fac: 'Light_Square' },          // 河濱公園＝地平綠域（有河那區）光語廣場
        leon: { zone: 'E', fac: 'Tin_Garage' },            // 黎昂的車廠＝空塔街坊白鐵車庫
        exam: { zone: 'D', fac: 'Platinum_Promenade' },    // VGB（世界書：象牙高地藝文區）
    };
    function goOutMap() {
        const r = R(), st = r.get(), CC = win.AureliaControlCenter || window.AureliaControlCenter;
        const M = win.AUREALIS_MAP || window.AUREALIS_MAP;
        if (ui.running) { toast('這週跑完再來'); return; }
        if (M && M.setGuest) {
            if (st.sundayOutDone) { M.setGuest(null); toast('這個週日已經出去過了，逛逛就好'); }
            else {
                const outs = r.outings();
                M.setGuest({
                    title: '素顏企劃・週日外出', tip: '點地圖上有金色星星的地方',
                    spots: outs.filter(o => OUT_AT[o.id] && !o.disabled).map(o => ({ id: o.id, zone: OUT_AT[o.id].zone, fac: OUT_AT[o.id].fac, label: o.title, sub: o.sub })),
                    extra: outs.filter(o => o.id === 'dorm' && !o.disabled).map(o => ({ id: o.id, label: o.title, sub: o.sub, icon: 'fa-house' })),
                    go: (id) => { pendingOut = id; setTimeout(() => { try { CC.launchGameApp('raw'); } catch (e) {} }, 300); },
                });
            }
        }
        // 收掉自己（計時器、音樂、房間），窗不關：直接在同一格換成地圖。以前先 goHome 收窗再等 300ms 開地圖，
        //   收窗淡出那段會露出底下的大廳（書咖）閃一下
        stop();
        try { CC.showOsApp('map'); } catch (e) {}
    }
    function runOut(id) {
        const r = R();
        if (Meet.busy) return;
        const o = (r.outings() || []).find(x => x.id === id);
        const res = r.goOut(id);
        if (res && res.studio) { openDemo(); return; }
        if (res && res.meet) { meetScene(res); return; }
        // 沒碰到人：結果放一張單子等人按「回去」——從地圖切回來那一下提示條一閃就沒了，看起來像點了沒反應
        if (res && res.msg) sheet(o ? `在${o.title}` : '週日外出', `<p class="rawa-note">${esc(res.msg)}</p><div class="rawa-row"><button type="button" class="rawa-btn is-gold" data-act="sheet-close">${fa('fa-check')}回去</button></div>`);
    }
    // 偶遇那一幕：又碰到＝模型當初寫好的那句；新的人＝現在叫模型寫，寫好給名片
    async function meetScene(res) {
        const r = R(), q = res.meet;
        if (q.kind === 'again') {
            const p = r.personById(q.id);
            const body = sheet(`又碰到${q.name}`, `<div class="rawa-ask"><span class="rawa-ask-pic" data-r="ask-pic"><span class="rawa-pol-init">${esc(q.name.slice(0, 1))}</span></span><div class="rawa-scene">${esc(q.text)}</div></div>
<p class="rawa-note">${esc(res.msg)}。和${esc(q.name)}熟度 +${q.dv}（現在 ${p ? p.v : ''}）。</p><div class="rawa-row"><button type="button" class="rawa-btn is-gold" data-act="sheet-close">${fa('fa-check')}回去</button></div>`);
            if (p && p.look) Looks.face(p.look, 'happy').then(svg => { const el = body.querySelector('[data-r="ask-pic"]'); if (el && svg) el.innerHTML = svg; });
            return;
        }
        Meet.busy = true;
        const body = sheet(`在${q.place}`, `<p class="rawa-note">${esc(res.msg)}。</p><div class="rawa-scene">你好像碰到一個人……</div>`, { noClose: true });
        const bm = cur();
        if (bm) q.buddy = { id: bm.id, name: bm.name, role: bm.role, trait: bm.trait, voice: bm.profile && bm.profile.voice, tagline: bm.profile && bm.profile.tagline };
        let w = null, p = null;
        try { w = await Meet.write(q); } catch (e) { console.warn('[RAW] 偶遇的人沒寫成', e); }
        if (w) { w.look = await Meet.lookFor(q, w).catch(() => null); w.buddy = bm ? bm.id : null; p = r.addPerson(Object.assign({}, q, { look: q.look || w.look }), w); }
        if (p && bm && w.spark && w.spark.moment) r.addSpark({ who: bm.name, whoId: bm.id, from: '週日・' + q.place, moment: w.spark.moment, heart: w.spark.heart, feel: w.spark.feel });
        Meet.busy = false;
        if (!root) return;
        if (!p) {
            // 照 Meet.write 停在哪一步講：回了但讀不懂、碰到的是認識的人、真的沒回
            const why = Meet.lastWhy === 'unreadable' ? '這次回覆看不懂，沒碰到人'
                : Meet.lastWhy === 'taken' ? '碰到的是已經認識的人，這次沒有新朋友'
                : '這次沒碰到聊得來的人' + ((win.OS_API || window.OS_API) ? '（模型沒回）' : '');
            body.innerHTML = `<p class="rawa-note">${esc(res.msg)}。${why}。</p><div class="rawa-row"><button type="button" class="rawa-btn is-gold" data-act="sheet-close">${fa('fa-check')}回去</button></div>`;
            return;
        }
        if (p.scene && await playScene(p)) return;   // 演完回來由 launch 接著給名片（cardSheet）
        cardSheet(p, body);
    }
    // 名片：演完回來、或沒辦法演的時候
    function cardSheet(p, body) {
        const r = R(), he = p.gender === 'female' ? '她' : '他';
        if (!body) body = sheet(`認識了${p.name}`, '');
        body.innerHTML = `<div class="rawa-ask"><span class="rawa-ask-pic" data-r="ask-pic"><span class="rawa-pol-init">${esc(p.name.slice(0, 1))}</span></span><div class="rawa-scene">${esc(p.found)}</div></div>
${p.voice ? `<blockquote>${esc(p.voice)}</blockquote>` : ''}
<div class="rawa-card"><b>${esc(p.name)}</b><span>${esc(p.card || p.title)}</span></div>
<p class="rawa-note">${esc(p.name)}留了一張名片給你。${p.role === 'rival' ? `${he}在公司另一組，跟你們是對手；之後出門還會碰到。` : p.role === 'trainee' ? `${he}好像也喜歡唱歌跳舞，熟了以後說不定願意試試。` : `${he}做${esc(r.HELP[p.help].name)}，熟了以後說不定願意來幫忙。`}</p>
<div class="rawa-row"><button type="button" class="rawa-btn is-gold" data-act="sheet-close">${fa('fa-address-card')}收進名片盒</button><button type="button" class="rawa-btn" data-person="${esc(p.id)}">看${he}的資料</button></div>`;
        if (p.look) Looks.face(p.look, 'calm').then(svg => { const el = body.querySelector('[data-r="ask-pic"]'); if (el && svg) el.innerHTML = svg; });
    }

    // 星探
    function openScout() {
        const r = R(), st = r.get();
        const tiers = Object.entries(r.SCOUT).map(([k, t]) => `<button type="button" class="rawa-btn is-dark" data-tier="${k}" ${st.money < t.cost ? 'disabled' : ''}>${esc(t.name)} ${money(t.cost)}</button>`).join('');
        const full = st.members.length >= r.MAX_MEMBERS;
        const pool = st.scoutPool || [];
        const needShot = pool.length && pool.some(c => !c.photo);
        const shot = !pool.length ? '' : needShot
            ? `<div class="rawa-row rawa-shoot"><button type="button" class="rawa-btn is-gold" data-act="shoot" ${Photos.busy || People.busy ? 'disabled' : ''}>${fa('fa-camera')}拍試鏡照</button>
<span class="rawa-note" data-r="shoot-note">${esc(People.busy ? '黎昂在整理試鏡帶，寫好才能拍照、簽人…' : Photos.note || (Photos.ready() ? '四位一次畫成一張，用「星探試鏡照」那列的生圖接口。' : '要先到 設置 → 圖片，把「星探試鏡照」那列選成自訂接口（能帶圖的 GPT 那種）。'))}</span></div>` : '';
        const cands = pool.map(c => `<div class="rawa-cand">
<div class="rawa-cand-photo${c.photo ? ' has-photo' : ''}" data-cand-photo="${esc(c.id)}">${c.photo ? `<span class="rawa-cand-sign">${esc(c.name)}</span>` : `<span>${fa('fa-camera')}還沒拍照</span>`}</div>
<b>${esc(c.name)}${c.age ? `<small>${c.age} 歲</small>` : ''}</b>${c.profile && c.profile.tagline ? `<p class="rawa-cand-tag">${esc(c.profile.tagline)}</p>` : ''}<small>${esc(c.role)}・${'★'.repeat(c.stars)}・${weeklyPayLabel()} ${money(r.weeklyPay(c))}</small>
<small>唱 ${c.vocal}　跳 ${c.dance}　魅 ${c.charm}　${esc(c.trait)}</small>${R().roleText(c.role) ? `<small>練起來：${esc(R().roleText(c.role))}</small>` : ''}
<blockquote>${esc(c.note)}<br>— 黎昂</blockquote>
${c.profile ? `<button type="button" class="rawa-btn" data-profile="${esc(c.id)}">${fa('fa-id-card')}看資料</button>` : ''}
<button type="button" class="rawa-btn ${c.signed ? '' : 'is-gold'}" data-sign="${esc(c.id)}" ${c.signed || full || st.money < c.signFee || People.busy ? 'disabled' : ''}>${c.signed ? '已簽下' : full ? '人數已滿' : `簽下 ${money(c.signFee)}`}</button></div>`).join('');
        const body = sheet('星探', `<p class="rawa-note">現在 ${st.members.length}／${r.MAX_MEMBERS} 人。選一種方式找人，會帶回四卷試鏡帶。</p>
<div class="rawa-row">${tiers}</div>${shot}${cands ? `<div class="rawa-cands">${cands}</div>` : ''}`, { wide: true });
        const fresh = Photos.fresh; Photos.fresh = false;   // 剛拍好的那一輪：照片一張張顯影
        pool.forEach((c, i) => {
            if (!c.photo) return;
            Photos.url(c.photo).then(u => {
                const el = body.querySelector('[data-cand-photo="' + CSS.escape(c.id) + '"]');
                if (!el || !u) return;
                const im = document.createElement('img'); im.alt = c.name; im.src = u;
                el.insertBefore(im, el.firstChild);   // 名字那行留著，蓋在拍立得下面的留白上
                if (fresh && FX()) FX().develop(im, i);   // 先掛進畫面再顯影：不在畫面上的 img 拿不到 CSS 動畫，顯影聲跟不上
            });
        });
    }
    // 叫模型寫人（People.write）；寫的時候星探單上的簽下、拍照先鎖住
    async function writePeople(list, tier, note) {
        if (!list.length || People.busy) return 0;
        People.busy = true;
        if (note) toast(note);
        let n = 0;
        try { n = await People.write(list, tier); }
        catch (e) { console.warn('[RAW] 候選人資料沒寫成', e); }
        finally { People.busy = false; }
        if (!n) toast('候選人的資料沒寫成（模型沒回），先用預設的', 'bad');
        if (root) renderAll();
        return n;
    }
    function openProfile(id) {
        const st = R().get(), p = (st.members || []).concat(st.scoutPool || []).find(x => x.id === id);
        if (!p || !p.profile) return;
        const f = p.profile, row = (k, v) => v ? `<div class="rawa-prof-row"><b>${k}</b><p>${esc(v)}</p></div>` : '';
        const members = st.members.filter(x => x.profile);
        const tabs = members.includes(p) && members.length > 1 ? `<div class="rawa-tabs">${members.map(x => `<button type="button" class="rawa-tabx${x === p ? ' is-on' : ''}" data-profile="${esc(x.id)}">${esc(x.name)}</button>`).join('')}</div>` : '';
        sheet(p.name + (p.age ? `・${p.age} 歲` : ''), `${tabs}${f.tagline ? `<p class="rawa-prof-tag">${esc(f.tagline)}</p>` : ''}
${row('怎麼遇到的', f.found)}${row('日常', f.life)}${row('個性', f.personality)}${row('為什麼想出道', f.why)}${row('小習慣', f.habits)}${row('講話', f.voice)}
<blockquote>${esc(p.note)}<br>— 黎昂</blockquote>
${(st.scoutPool || []).includes(p) ? `<div class="rawa-row"><button type="button" class="rawa-btn" data-act="scout">${fa('fa-arrow-left')}回星探</button></div>` : ''}
${(st.members || []).includes(p) && p.photo ? `<div class="rawa-row"><button type="button" class="rawa-btn" data-hair-make="${esc(p.id)}">${fa('fa-paintbrush')}${Hairs.keyOf(p.look) ? '重畫小人頭髮' : '畫小人頭髮'}</button>${Hairs.keyOf(p.look) ? `<button type="button" class="rawa-btn" data-hair-edit="${esc(p.id)}">${fa('fa-scissors')}修整髮型</button>` : ''}</div>` : ''}`);
    }
    async function shootPhotos() {
        const step = (t) => { Photos.note = t; const n = root && root.querySelector('[data-r="shoot-note"]'); if (n) n.textContent = t; };
        const btn = root.querySelector('[data-act="shoot"]'); if (btn) btn.disabled = true;
        const fx = FX(), cells = () => root ? [...root.querySelectorAll('[data-cand-photo]')] : [];
        if (fx && Photos.ready()) cells().forEach(el => fx.milk(el));
        try { await Photos.shoot(step); Photos.note = ''; Photos.fresh = true; toast('試鏡照拍好了', 'good'); }
        catch (e) { Photos.note = ''; if (fx) cells().forEach(el => fx.unmilk(el)); toast((e && e.message) || '試鏡照沒拍成', 'bad'); }
        if (root && root.querySelector('[data-cand-photo]')) openScout();
    }
    // ── 辦公室的單子：每一樣都畫成那件東西本身（帳冊、電話留言便條、名片、牛皮紙資料夾、筆電螢幕），不再是深色框裡疊卡片
    const LEON_PIC = 'https://raw.githubusercontent.com/nancywang3641/sound-files/main/raw_agency_v1/leon_chibi.webp';
    const LIANA_PIC = 'https://raw.githubusercontent.com/nancywang3641/sound-files/main/raw_agency_v1/liana_chibi.webp';
    const PIC_OF = { leon: LEON_PIC, liana: LIANA_PIC, tri: TRI_PIC };
    const hashOf = (s) => { let h = 7; for (const ch of String(s || '')) h = (h * 31 + ch.codePointAt(0)) >>> 0; return h; };
    const picOf = (p, cls) => PIC_OF[p.id] ? `<img class="${cls}" src="${PIC_OF[p.id]}" alt="">` : `<span class="${cls} is-init" data-ct-face="${esc(p.id)}">${esc(p.name.slice(0, 1))}</span>`;
    // 偶遇的人用他的衣櫥頭像
    function fillFaces(body) {
        body.querySelectorAll('[data-ct-face]').forEach(el => {
            const pp = R().personById(el.dataset.ctFace);
            if (pp && pp.look) Looks.face(pp.look, 'calm').then(svg => { if (svg && el.isConnected) { el.innerHTML = svg; el.classList.add('has-face'); } });
        });
    }
    // 熟度：四格鉛筆刻度（陌生／認識／熟／願意），走到哪一格塗到哪
    const bondMarks = (p) => `<span class="rawa-nc-bond" aria-label="熟度 ${p.score}／100，${esc(p.stage)}">${[0, 1, 2, 3].map(i => `<i class="${i < p.stageIdx ? 'is-full' : i === p.stageIdx ? 'is-now' : ''}"></i>`).join('')}<em>${esc(p.stage)}</em></span>`;
    const nameCard = (p, big) => `<span class="rawa-nc${big ? ' is-big' : ''}${p.company ? ' is-co' : ''}">
<span class="rawa-nc-org">${esc(p.place)}</span>${picOf(p, 'rawa-nc-pic')}
<span class="rawa-nc-txt"><small>${esc(p.role)}</small><b>${esc(p.name)}</b></span>
<span class="rawa-nc-foot"><span>上次見面 ${esc(p.last)}</span>${bondMarks(p)}</span><span class="rawa-nc-stamp">${esc(p.stage)}</span></span>`;

    // 名片盒（辦公室的軟木板、課表上的名片盒都開這個）：木盒裡一張張名片
    function openContacts() {
        if (!ui.room) { openBook('cards'); return; }
        const list = R().contacts();
        const metN = list.filter(p => p.met).length;
        const body = sheet('名片盒', `<div class="rawa-ncs">${list.map(p => `<button type="button" class="rawa-nc-btn" data-person="${esc(p.id)}" aria-label="${esc(p.name)}">${nameCard(p)}</button>`).join('')}</div>
<p class="rawa-box-note">${metN ? '熟到「願意」：想出道的人可以簽約，會做事的人會來幫忙。' : '週日去徒步區、舞蹈教室、河濱公園走走，有機會碰到人、拿到名片。'}</p>`, { wide: true, cls: 'is-obj is-cardbox' });
        fillFaces(body);
    }
    // 一個人：左邊那張名片放大，右邊是你夾在後面的筆記紙
    function personHtml(id) {
        const r = R(), p = r.contacts().find(x => x.id === id);
        if (!p) return null;
        const pp = p.person, st = r.get();
        const he = pp && pp.gender === 'female' ? '她' : '他';
        const line = (k, v) => v ? `<div class="rawa-note-ln"><b>${k}</b><p>${esc(v)}</p></div>` : '';
        let act = '', hint = '';
        if (pp && p.stageIdx >= 3 && pp.role === 'trainee') {
            const fee = r.signFeeOf(pp), full = st.members.length >= r.MAX_MEMBERS;
            act += `<button type="button" class="rawa-ink is-red" data-sign-p="${esc(pp.id)}" ${full || st.money < fee ? 'disabled' : ''}>${fa('fa-file-signature')}${full ? '人數已滿' : `邀${he}簽約 ${money(fee)}`}</button>`;
        } else if (pp && pp.role === 'helper') {
            const taken = r.helperOn(pp.help) && !pp.helping;
            if (pp.helping) hint = `在幫忙：${r.HELP[pp.help].desc}。`;
            else if (p.stageIdx >= 3) act += `<button type="button" class="rawa-ink is-red" data-hire-p="${esc(pp.id)}" ${taken ? 'disabled' : ''}>${fa('fa-handshake')}${taken ? `已經有人在幫${esc(r.HELP[pp.help].name)}` : `請${he}來幫忙`}</button>`;
            else hint = `熟到「願意」就能請${he}來幫忙：${r.HELP[pp.help].desc}。`;
        } else if (pp && pp.role === 'rival') hint = `${he}在公司另一組，不能簽也不能請來幫忙，見面只會越來越熟。`;
        else if (pp) hint = `熟到「願意」就能邀${he}簽約（認識久了，簽約金比星探便宜）。`;
        const booked = (st.meets || []).some(x => x.contact === p.id);
        act += `<button type="button" class="rawa-ink" data-meet="${esc(p.id)}" ${booked ? 'disabled' : ''}>${fa('fa-location-dot')}${booked ? '約好了，在待排區' : `約${esc(p.name)}見面`}</button>`;
        if (pp && pp.scene) act += `<button type="button" class="rawa-ink" data-replay-p="${esc(pp.id)}">${fa('fa-clapperboard')}重看認識那天</button>`;
        // 筆記紙上緣一排索引貼，一次只看一段（整疊攤開太長）；下次、按鈕固定在紙底
        const pages = (pp ? [['相遇', p.story], ['日常', pp.life], ['個性', pp.personality], ['講話', pp.voice], ['想要的', pp.want]] : [[`${he}是誰`, p.story]]).filter(x => x[1]);
        const tabs = pages.length > 1 ? `<div class="rawa-ntabs" role="tablist">${pages.map(([k], i) => `<button type="button" class="rawa-ntab${i ? '' : ' is-on'}" role="tab" aria-selected="${i ? 'false' : 'true'}" data-ntab="${i}">${esc(k)}</button>`).join('')}</div>` : '';
        const html = `<div class="rawa-person">
  <div class="rawa-person-card">${nameCard(p, true)}${pp && pp.card ? `<p class="rawa-nc-print">${esc(pp.card)}</p>` : ''}</div>
  <div class="rawa-notewrap${tabs ? ' has-tabs' : ''}">${tabs}<div class="rawa-notepaper">
    <div class="rawa-npages">${pages.map(([, v], i) => `<p class="rawa-npage" data-npage="${i}"${i ? ' hidden' : ''}>${esc(v)}</p>`).join('')}</div>
    <div class="rawa-nfoot">${line('下次', p.next)}${hint ? `<p class="rawa-note-hint">${esc(hint)}</p>` : ''}
    <div class="rawa-inks">${act}</div>
    <p class="rawa-note-hint">約見面：待排區多一塊，排一天帶一位練習生去，熟度 +6。</p></div>
  </div></div>
</div>`;
        const bind = (body) => {
            body.querySelectorAll('[data-ntab]').forEach(b => b.addEventListener('click', () => {
                const i = b.dataset.ntab;
                body.querySelectorAll('[data-ntab]').forEach(t => { const on = t === b; t.classList.toggle('is-on', on); t.setAttribute('aria-selected', on ? 'true' : 'false'); });
                body.querySelectorAll('[data-npage]').forEach(pg => { pg.hidden = pg.dataset.npage !== i; });
            }));
        };
        return { html, bind };
    }
    function openPerson(id) {
        if (!ui.room) { ui.bookPerson = id; openBook('cards', { detail: true }); return; }
        const pv = personHtml(id);
        if (!pv) return;
        const body = sheet('名片盒', `<button type="button" class="rawa-box-back" data-act="contacts">${fa('fa-arrow-left')}全部名片</button>
${pv.html}`, { wide: true, cls: 'is-obj is-cardbox' });
        pv.bind(body);
        fillFaces(body);
    }

    // 電話：桌上那支電話旁的留言便條＋底座的快撥鍵
    function callsNow() {
        const r = R(), st = r.get(), out = [];
        if (st.money < r.weeklyCost().total) out.push(['黎昂', '帳上又快見底了？週日來車廠，冰飲跟補貼都留著。']);
        else if (!st.sundayOutDone) out.push(['黎昂', '週日有空就過來，冰飲留了一箱。']);
        if (st.stage === 1) out.push(['莉安娜', `月考標準不會降：全團唱、跳、魅平均 34。現在是 ${r.avg('vocal')}／${r.avg('dance')}／${r.avg('charm')}。`]);
        else if (st.stage === 2) out.push(['莉安娜', st.demo.finished ? (st.demo.final ? 'Demo 定稿了？粉絲到 500 就開公演。' : 'Demo 錄完了，去錄音室收進抽屜。') : R().demoCur && R().demoCur() ? 'Demo 錄到哪了？下週給我進度。' : '錄音室開給你們了，先寫一首歌。']);
        else out.push(['莉安娜', '出道以後的檔期表我讓人放在白板上了。']);
        const tri = st.bond && st.bond.tri;
        if (tri && tri.last > 0) out.push(['TRI', R().demoCur && R().demoCur() ? '錄音那天別遲到。' : '有新東西就帶來給我聽。']);
        return out;
    }
    function openPhone() {
        const st = R().get(), calls = callsNow();
        sheet('電話留言', `<div class="rawa-memo">
  <div class="rawa-memo-top"><span>WHILE YOU WERE OUT</span><b>留言 ${calls.length} 則</b></div>
  ${calls.map(([who, line], i) => `<div class="rawa-memo-ln"><span class="rawa-memo-who">${esc(who)}<small>${['剛剛', '早上', '昨天'][i] || '昨天'}來電</small></span><p>${esc(line)}</p></div>`).join('')}
</div>
<div class="rawa-dial">
  <button type="button" class="rawa-key is-hot" data-act="scout" ${st.members.length >= R().MAX_MEMBERS ? 'disabled' : ''}><span>1</span>黎昂・介紹人</button>
  <button type="button" class="rawa-key" data-act="out"><span>2</span>週日外出</button>
  <button type="button" class="rawa-key" data-act="contacts"><span>3</span>名片盒</button>
</div>`, { cls: 'is-obj is-phone' });
    }

    // 筆電：螢幕裡開著論壇（練習生八卦板）；週報在同一台螢幕的另一個分頁
    const NICKS = ['吃瓜的貓', '第一排', '路過看看', '深夜不睡', '維斯頓觀察站', '舞台燈', '小卡收集中', '練習室隔壁', '素顏派', '耳機一直戴'];
    const TAG_OF = (t) => { const m = String(t).match(/^【([^】]+)】/); return m ? m[1] : '討論'; };
    function forumHtml(posts) {
        if (!posts.length) return '<p class="rawa-web-empty">還沒有人在聊你們。接通告、開直播、出去發傳單，就會有人開始討論。</p>';
        return posts.map(x => {
            const h = hashOf(x), nick = NICKS[h % NICKS.length], tag = TAG_OF(x), text = String(x).replace(/^【[^】]+】/, '');
            return `<article class="rawa-post"><span class="rawa-post-av c${h % 5}">${esc(nick.slice(0, 1))}</span>
<div><div class="rawa-post-who"><b>${esc(nick)}</b><span>#${1000 + h % 9000}</span><em class="${/爆|撕|炒/.test(tag) ? 'is-hot' : ''}">${esc(tag)}</em></div>
<p>${esc(text)}</p><div class="rawa-post-ft"><span>${fa('fa-comment')} ${3 + h % 180}</span><span>${fa('fa-heart')} ${12 + (h >> 3) % 900}</span></div></div></article>`;
        }).join('');
    }

    // ── 星圈：筆電的一個分頁。誰會發文、開不開心、誰爬牆由規則層算（OS_RAW.circleBrief），這裡組提示詞、叫一通、收回來。
    //   叫模型只有兩種時候：按「刷新星圈」，或開了自動、週末那一刻 OS_TRIGGER 擲中（預設關，花的是她的錢）
    // 資源帳：每項兩個數字，斜線前嚴格算、後面寬鬆算；最多的綠、最少的紅（照嚴格算比）
    const RES_TAB = '__res';
    function resHtml() {
        const r = R(), rows = r.resTable(), two = rows.length > 1;
        const cols = [['lines', 'linesAll', '唱段（行）'], ['center', null, '站中間'], ['seen', 'seenAll', '出鏡']];
        const hi = {}, lo = {};
        cols.forEach(([k]) => { const vs = rows.map(x => x[k]); hi[k] = Math.max(...vs); lo[k] = Math.min(...vs); });
        const cell = (x, k, k2) => { const c = ['rawa-res-v']; if (two && hi[k] !== lo[k]) { if (x[k] === hi[k]) c.push('is-hi'); if (x[k] === lo[k]) c.push('is-lo'); }
            return `<span class="${c.join(' ')}"><b>${x[k]}</b>${k2 ? `<small>／${x[k2]}</small>` : ''}</span>`; };
        return `<div class="rawa-res"><p class="rawa-res-t"><b>資源帳</b><small>從第 ${r.resSince()} 週開始記。粉絲拉表用的就是這份，但他們只挑對自家有利的算法。</small></p>
<div class="rawa-res-h"><span>成員</span>${cols.map(c => `<span>${c[2]}</span>`).join('')}<span>個人通告</span></div>
${rows.map(x => `<div class="rawa-res-row"><span class="rawa-res-name"><b>${esc(x.name)}</b><small>${esc(x.role)}</small></span>${cols.map(([k, k2]) => cell(x, k, k2)).join('')}<span class="rawa-res-jobs">${x.jobs.length ? x.jobs.map(j => esc(j.name) + ' ' + j.n).join('・') : '—'}</span></div>`).join('')}
<p class="rawa-res-key">斜線前是嚴格算：只算自己獨唱的行、個人通告和站中間。斜線後是寬鬆算：合唱、團體露面、參加的歌和公演都算進去。</p></div>`;
    }
    // ── 小卡背面的話（12-11）：一通寫完要寫的那幾個人（task raw_card）；拍小卡之後順便叫、缺的人「補寫背面」叫。存規則層 setCardNotes
    const CardNote = {
        busy: false,
        SYS: ['你在替素顏企劃的練習生寫首張單曲小卡背面的手寫留言：粉絲買到小卡翻過來，看到他本人用筆寫給粉絲的一小段話。',
            '每人二到四句、合計 30～70 字，用他自己的口氣和講話方式；寫這陣子真的發生過的具體小事（錄音錄了幾遍、哪段唱不上去、跟哪個團員怎樣、宿舍、練習室），從給你的事實裡挑，不要編大事。',
            '像隨手寫的：可以有口頭禪、可以有點彆扭或冷淡、可以只寫一件小事加一句謝謝；每個人要明顯不一樣。',
            '不要「夢想」「閃耀」「一起加油」「我們是一家人」「永遠」「謝謝你的支持」這類套話，不要寫成感謝狀。',
            '用繁體中文；他平常講話會夾韓文或英文的話可以夾一兩個字。'].join('\n'),
        // 拍小卡那通多要「這張怎麼拍」：照人設和這陣子的事替每個人想一張真的小卡，畫圖那通照這個畫
        SHOT: ['這次也要替每個人決定他那張小卡的照片怎麼拍。小卡不是宣傳海報：粉絲想看的是他私下的樣子、只有這張才看得到的瞬間。照他的個性和這陣子發生的事去想：',
            '・誰拿的相機：他自己自拍、哪個團員偷拍或幫他拍、經紀人隨手拍、還是攝影師在棚裡拍',
            '・在哪：他會待的地方（宿舍床上、練習室鏡子前、錄音間、便利商店、頂樓、車上…）',
            '・角度和距離：手機舉高自拍、對鏡自拍、俯拍、仰拍、很近只拍半張臉、從門縫或背後拍',
            '・在做什麼、手上拿什麼、什麼表情；不一定要看鏡頭、不一定要笑',
            '・穿舞台裝（stage）還是自己平常的衣服（own），照這個場合合不合理決定',
            '每個人的地點、角度、拿相機的人都不要重複。「正面看鏡頭比 V／托腮」只給真的會這樣拍的那個人。',
            '背面的話要跟這張照片接得上（例如照片是誰拍的、那天在幹嘛）。',
            '寫拍法用英文一句話（給畫圖的人看），裡面不要用雙引號。'].join('\n'),
        fmt(shot) {
            return '只回這個格式，一人一個：\n<card who="名字" sign="他會怎麼簽（名字、暱稱或縮寫，8 字內）" doodle="heart|star|smile|note|sun|none 挑一個"' + (shot ? ' wear="stage 或 own"' : '') + '>\n' + (shot ? '<shot>英文拍法：who holds the camera, where, angle and distance, what he is doing or holding, expression</shot>\n' : '') + '<note>背面的話</note>\n</card>';
        },
        parse(raw, st) {
            const out = {};
            String(raw || '').replace(/<card\b([^>]*)>([\s\S]*?)<\/card>/gi, (_, a, body) => {
                const at = (k) => ((a.match(new RegExp(k + '\\s*=\\s*"([^"]*)"')) || [])[1] || '').trim();
                const inner = (k) => { const m = body.match(new RegExp('<' + k + '>([\\s\\S]*?)</' + k + '>', 'i')); return m ? m[1].replace(/<[^>]+>/g, '').trim() : ''; };
                const m = st.members.find(x => x.name === at('who'));
                const text = inner('note') || body.replace(/<shot>[\s\S]*?<\/shot>/i, '').replace(/<[^>]+>/g, '').trim();
                if (m && text) out[m.id] = { text, sign: at('sign') || m.name, doodle: at('doodle'), shot: inner('shot'), wear: /^own/i.test(at('wear')) ? 'own' : 'stage' };
                return '';
            });
            return out;
        },
        // 專輯視覺照（12-13）：拍小卡那通順便要兩張大照的拍法和背面（不另開一通）
        ALBUM: ['這次還要拍兩張比小卡大的橫照，放進精裝版和限量版：',
            '① 團體明信片：全員穿這次的舞台裝站在一起，像專輯封底的團體照；照這首歌的主題決定在哪、怎麼站、光從哪來。',
            '② 主題視覺照：照這首歌的意境拍的概念照，重點在場景、光、道具；人可以是全員，也可以只露一兩個人的背影或側臉。',
            '兩張的拍法各用英文一句話（給畫圖的人看，裡面不要用雙引號）；背面：團體明信片寫一句全團一起說的話（12～30 字，不要套話），主題照寫一句歌詞或概念短句（20 字內，從歌詞挑或照意境寫）。',
            '格式（放在所有 card 後面，只要一組）：\n<album>\n<group_shot>英文一句</group_shot>\n<theme_shot>英文一句</theme_shot>\n<group_line>一句團體的話</group_line>\n<theme_line>一句歌詞或概念短句</theme_line>\n</album>'].join('\n'),
        parseAlbum(raw) {
            const b = (String(raw || '').match(/<album>([\s\S]*?)<\/album>/i) || [])[1];
            if (!b) return null;
            const g = (k) => { const m = b.match(new RegExp('<' + k + '>([\\s\\S]*?)</' + k + '>', 'i')); return m ? m[1].replace(/<[^>]+>/g, '').replace(/"/g, '').trim() : ''; };
            const a = { groupShot: g('group_shot'), themeShot: g('theme_shot'), groupLine: g('group_line'), themeLine: g('theme_line') };
            return a.groupShot || a.themeShot || a.groupLine || a.themeLine ? a : null;
        },
        // ids：要寫的人。opt.shot＝拍小卡前那通（多要拍法、不存，回 { got } 讓照片畫好才存）；平常＝補寫背面（直接存，回 { n }）
        //   opt.album＝順便要專輯視覺照兩張的拍法和背面（回 { album }，畫好才存）
        async write(ids, opt) {
            const r = R(), st = r.get(), SP = win.OS_SIDE_PLAY || window.OS_SIDE_PLAY, shot = !!(opt && opt.shot), album = !!(opt && opt.album);
            if (this.busy) throw new Error('正在寫');
            if (!SP || !SP.ask) throw new Error('叫不到模型');
            ids = (ids || []).filter(id => st.members.some(m => m.id === id));
            if (!ids.length) return { n: 0, got: {} };
            this.busy = true;
            try {
                const sys = this.SYS + '\n\n' + (shot ? this.SHOT + '\n\n' : '') + this.fmt(shot) + (album ? '\n\n' + this.ALBUM : '');
                let rawOut = '';
                const got = this.parse(rawOut = await SP.ask([{ role: 'system', content: sys }, { role: 'user', content: r.cardBrief(ids, shot, album) }], { task: 'raw_card', preset: false, label: shot ? '素顏企劃・小卡拍法和背面' : '素顏企劃・小卡背面' }), st);
                const keep = {}; ids.forEach(id => { if (got[id]) keep[id] = got[id]; });
                if (!Object.keys(keep).length) throw new Error('模型回的格式不對，沒寫到');
                if (!shot && !(opt && opt.keep)) r.setCardNotes(keep);   // keep＝只為了兩張大照的背面叫的（小卡背面都寫好了），小卡那段不存
                return { n: Object.keys(keep).length, got: keep, album: album ? this.parseAlbum(rawOut) : null };
            } finally { this.busy = false; }
        },
    };

    // ── 團員小事件（12-10）：跑一週時偶爾挑兩個人發生點小事（一場一通 task raw_pair），三到五句、兩人現在的關係一句、冷熱；
    //   關係記在規則層 st.rel（OS_RAW.relApply），下一場帶著舊的寫。一週最多幾場她在資料夾「他們之間」調（0～3），自動擲骰走 OS_TRIGGER 'raw_pair'；
    //   手動＝那頁按「讓他們發生點事」才叫。大轉折（big）卡上多一顆「演出來」＝再一通寫成劇情、借劇情播放器（raw_theater）演。
    //   寫好的卡：這週還在跑就停下來看（像事件卡），跑完才寫好的跳提示，記錄都在「他們之間」。
    const Pair = {
        busy: 0, queue: [], week: null,
        trig() {
            const T = win.OS_TRIGGER || window.OS_TRIGGER;
            if (!T) return null;
            if (!this._t) this._t = T.define('raw_pair', { mode: 'auto', events: ['day'], perDay: 0, mins: 0, chance: 45 });
            return this._t;
        },
        SYS: ['你在寫素顏企劃練習生之間的一個小片段，像側拍：給你兩個人今天的狀況和他們之間的過去，寫一件真的會發生在練習生之間的小事。',
            '三到五句，有動作有對話（動作寫在括號裡）。照兩人的個性和講話方式寫。可以尷尬、可以沒解決、可以只是很小的事（借一條毛巾、搶最後一個便當、對著鏡子糾正彼此的手）。',
            '不要說教、不要每次都和好收尾、不要「夢想」「閃耀」「一起加油」「我們是一家人」這類話。',
            '只回這個格式：',
            '<line who="名字">台詞或（動作）</line>　（3～5 行；who 留空＝旁白）',
            '<rel>寫完這件事，兩人現在的關係一句話（20 字內，具體，例如「搶過同一段 Rap，表面客氣」）</rel>',
            '<delta>-10 到 10 的整數：變近是正、變遠是負</delta>',
            '<big>yes 或 no：是不是兩人關係的大轉折（吵翻、和好、說開了）；大部分是 no</big>'].join('\n'),
        parse(raw, A, B) {
            let txt = String(raw || '');
            // 整份貼兩次時只讀第一份：第一個 <rel> 之後又出現 <line>＝第二份開始，從那裡切掉
            const r0 = txt.search(/<rel>/i), r1 = r0 >= 0 ? txt.slice(r0).search(/<line\b/i) : -1;
            if (r1 > 0) txt = txt.slice(0, r0 + r1);
            const tag = (k) => { const m = txt.match(new RegExp('<' + k + '>([\\s\\S]*?)</' + k + '>', 'i')); return m ? m[1].replace(/<[^>]+>/g, '').trim() : ''; };
            const lines = [];
            txt.replace(/<line\b([^>]*)>([\s\S]*?)<\/line>/gi, (_, a, b) => {
                const n = ((a.match(/who\s*=\s*"([^"]*)"/) || [])[1] || '').trim(), t = b.replace(/<[^>]+>/g, '').trim();
                if (t && lines.length < 6) lines.push({ who: n === A.name ? A.id : n === B.name ? B.id : '', text: t.slice(0, 80) });
                return '';
            });
            if (lines.length < 2) return null;
            const d = parseInt(tag('delta'), 10);
            return { lines, rel: tag('rel').slice(0, 40), delta: isFinite(d) ? Math.max(-10, Math.min(10, d)) : 0, big: /^y/i.test(tag('big')) };
        },
        async write(a, b, d, notes, why) {
            const r = R(), st = r.get(), A = st.members.find(m => m.id === a), B = st.members.find(m => m.id === b);
            const SP = win.OS_SIDE_PLAY || window.OS_SIDE_PLAY;
            if (!A || !B || !SP || !SP.ask) return null;
            const user = r.pairBrief(a, b, d, notes) + (why && why.length ? '\n這次被挑到的原因：' + why.join('、') : '');
            let ev = null;
            try { ev = this.parse(await SP.ask([{ role: 'system', content: this.SYS }, { role: 'user', content: user }], { task: 'raw_pair', preset: false, label: '素顏企劃・團員小事件' }), A, B); }
            catch (e) { console.warn('[RAW 小事件] 沒寫成', e); }
            if (!ev) return null;
            ev.a = a; ev.b = b; ev.d = d; ev.id = 'pe_' + Date.now().toString(36);
            const nm = (id) => id === a ? A.name : id === b ? B.name : '';
            r.relApply(a, b, { delta: ev.delta, line: ev.rel, text: ev.lines.map(x => (nm(x.who) ? nm(x.who) + '：' : '') + x.text).join(' ').slice(0, 120), lines: ev.lines, day: d, big: ev.big, id: ev.id });
            return ev;
        },
        weekStart() { this.week = { left: R().relCfg().perWeek, used: new Set() }; },
        // 每天跑完問一次：自動模式、這週還有額度、擲骰中了才挑一對寫（背景寫，不擋這週跑）
        onDay(d, rep) {
            const r = R(), T = this.trig();
            if (win.OS_RAW_PLOT || window.OS_RAW_PLOT) return;   // 12-14 起團員之間的事併進每週主戲（兩人線、內鬨），跑一週不再另外擲骰寫小事件
            if (!this.week || this.week.left <= 0 || r.get().members.length < 2 || !T || T.cfg().mode !== 'auto') return;
            if (!T.check('day').ok) return;
            const pk = r.pairPick(d, this.week.used);
            if (!pk) return;
            this.week.left--; this.week.used.add(r.relKey(pk.a, pk.b)); T.fired();
            this.start(pk.a, pk.b, d, (rep.notes || []).slice(), pk.why);
        },
        start(a, b, d, notes, why, quiet) {
            this.busy++;
            return this.write(a, b, d, notes, why).then(ev => {
                if (!ev) return null;
                if (quiet) return ev;
                if (ui.running) this.queue.push(ev);
                else if (root) { const st = R().get(), n = (id) => (st.members.find(m => m.id === id) || {}).name || ''; toast(`${n(ev.a)}和${n(ev.b)}之間發生了點事：資料夾「${heShe()}們之間」看得到`, 'good'); if (ui.relOn) openRel(); }
                return ev;
            }).finally(() => { this.busy--; });
        },
        async showQueued() { while (this.queue.length && root) await pairSheet(this.queue.shift()); },
        // 手動：她在「他們之間」按一下＝現在挑一對（或她選的那對）寫一場
        async now(a, b) {
            const r = R();
            if (this.busy) { toast('上一場還在寫'); return; }
            const back = ui.relOn, pk = a && b ? { a, b, why: [] } : r.pairPick(-1, null);
            if (!pk) { toast(`要兩個人以上才有「${heShe()}們之間」`, 'bad'); return; }
            const T = this.trig(); if (T) T.fired();
            toast('正在寫…');
            const ev = await this.start(pk.a, pk.b, -1, (r.get().lastReport && r.get().lastReport.notes) || [], pk.why, true);
            if (!ev) { toast('這次沒寫出來，等等再試一次', 'bad'); return; }
            ui.relSel = r.relKey(pk.a, pk.b);
            await pairSheet(ev);
            if (back && root) openRel();
        },
        // 舊存檔：還沒有任何關係時，照這幾週的紀錄一通補上每一對現在的關係
        async backfill() {
            const r = R(), st = r.get(), SP = win.OS_SIDE_PLAY || window.OS_SIDE_PLAY;
            if (this.busy || !SP || !SP.ask || st.members.length < 2) return;
            this.busy++;
            toast(`正在照這幾週的紀錄補上${heShe()}們的關係…`);
            const feed = ((st.circle && st.circle.feed) || []).slice(-12).map(x => x.text || '').filter(Boolean);
            const who = st.members.map(m => `${m.name}（${r.roleOf(m)}，個性：${m.trait}${m.profile && m.profile.tagline ? '，' + m.profile.tagline : ''}；站過中心位 ${(st.res && st.res[m.id] && st.res[m.id].center) || 0} 次）`).join('\n');
            const sys = ['素顏企劃的練習生已經一起練了 ' + st.week + ' 週，但團員彼此的關係一直沒記下來。照每個人的個性、位置和這幾週發生過的事，替每一對寫現在的關係。',
                '要有好有壞、有遠有近，不要每對都很好；具體到一件事（例如「同一天進公司，宿舍睡上下鋪」「為了中心位冷戰過一週」）。',
                '每一對一行，只回：<pair a="名字" b="名字" v="-60 到 60 的整數">一句話（20 字內）</pair>'].join('\n');
            const user = who + (feed.length ? '\n\n這幾週的事：\n' + feed.join('\n') : '') + (st.lastReport && st.lastReport.notes ? '\n上週：' + st.lastReport.notes.slice(-5).join('；') : '');
            let n = 0;
            try {
                const raw = await SP.ask([{ role: 'system', content: sys }, { role: 'user', content: user }], { task: 'raw_pair', preset: false, label: '素顏企劃・補上團員關係' });
                String(raw || '').replace(/<pair\b([^>]*)>([\s\S]*?)<\/pair>/gi, (_, at, body) => {
                    const g = (k) => ((at.match(new RegExp(k + '\\s*=\\s*"([^"]*)"')) || [])[1] || '').trim();
                    const A = st.members.find(m => m.name === g('a')), B = st.members.find(m => m.name === g('b')), v = parseInt(g('v'), 10), line = body.replace(/<[^>]+>/g, '').trim();
                    if (!A || !B || A === B || !line) return '';
                    const k = r.relKey(A.id, B.id), cur = r.rels()[k];
                    if (cur && cur.line) return '';
                    r.rels()[k] = { v: isFinite(v) ? Math.max(-60, Math.min(60, v)) : 0, line: line.slice(0, 40), log: [{ w: st.week, d: -1, text: '（前幾週）' + line.slice(0, 40), big: false, id: '', lines: [] }] };
                    n++; return '';
                });
                if (n) r.save();
            } catch (e) { console.warn('[RAW 小事件] 補關係沒成', e); }
            this.busy--;
            toast(n ? `補上 ${n} 對的關係` : '這次沒補成，等等再試一次', n ? 'good' : 'bad');
            if (ui.relOn) openRel();
        },
        // 大轉折演出來：再一通寫成劇情（劇本格式、插圖規則照小劇場共用那份），借劇情播放器演，演完回素顏企劃
        // 跑一週的半路不能直接切去劇情畫面（素顏企劃會關掉、這週跑不完）：先在背景寫，週報那張「先看這週的戲」再演
        playBig(ev) {
            const st = R().get(), A = st.members.find(m => m.id === ev.a), B = st.members.find(m => m.id === ev.b);
            if (!A || !B) return;
            if (ui.running) { Later.queue(`${A.name}和${B.name}`, { kind: 'pair', brief: this.briefOf(ev, A, B), cast: [A, B] }); toast('記下了，週報那裡跟這週其他的戲一起寫（一通）', 'good'); return; }
            toast('正在把這一場寫成劇情…');
            this.bigScene(ev, A, B).then(c => { if (c) playTheater(`${A.name}和${B.name}`, c); else toast('這次沒寫出來，等等再試一次', 'bad'); });
        },
        SCENE_SYS: '把素顏企劃兩個練習生之間剛發生的這件事，寫成一場完整的小劇場（10～20 句），照原本那幾句往前補來龍去脈、往後寫到這件事落定。照兩人的個性和講話方式寫，不說教。',
        briefOf(ev, A, B) {
            const nm = (id) => id === A.id ? A.name : id === B.id ? B.name : '';
            return R().pairBrief(A.id, B.id, ev.d, []) + '\n\n剛發生的：\n' + ev.lines.map(x => (nm(x.who) ? nm(x.who) + '：' : '') + x.text).join('\n') + '\n兩人現在：' + (ev.rel || '');
        },
        async bigScene(ev, A, B) {
            const r = R(), SP = win.OS_SIDE_PLAY || window.OS_SIDE_PLAY;
            if (!SP || !SP.ask) return '';
            const sys = this.SCENE_SYS + '\n\n劇本寫完另外輸出 <memo>…</memo>（放在劇本外面）：' + r.MEMO_ASK + '寫這兩人之間的。\n\n' + (await SP.rules()), user = this.briefOf(ev, A, B);
            let scene = '';
            try { const raw = r.memoPull(await SP.ask([{ role: 'system', content: sys + '\n\n' + rawTime() }, { role: 'user', content: user }], Object.assign({}, RAW_ALONE, { task: 'raw_pair', label: '素顏企劃・團員小事件演出來', meta: { keepCodeFences: true } }))); scene = SP.content(raw.text); if (raw.memos['']) r.relMemo(A.id, B.id, raw.memos['']); }
            catch (e) { console.warn('[RAW 小事件] 劇情沒寫成', e); }
            return scene ? SP.avatars(scene, [{ name: A.name, look: lookText(A) }, { name: B.name, look: lookText(B) }]) : '';
        },
    };
    // ── 這週跑完再演的戲（團員小事件演出來、看直播）：按的時候就在背景寫，週報那張「先看這週的戲」一場一場演；演完回素顏企劃接著下一場
    //   12-14：跑週時記下要看的（直播卡、團員小事件「演出來」）先不叫模型，週報按「看這週的戲」時這週全部併成一通（Batch.write），回來照標記切開一場一場演
    // ── 這週的主戲（12-14，#458 第 5 段）：週三停一下給這週的題目（OS_RAW_PLOT.pick），按「推進這週」在背景寫一通（task raw_week_plot），
    //   這週跑完在週報按「看這週的主戲」借劇情畫面演；演完回來給選擇（選之前只看得到字），選了才套效果、顯示動了什麼。
    //   主線里程碑那場選完可以再叫一通長結局（task raw_week_end）。寫好的那份存在存檔（OS_RAW_PLOT.pend），中途關掉也還在
    const PLOT_DAY = 2;
    const Plot = {
        job: null,
        P() { return win.OS_RAW_PLOT || window.OS_RAW_PLOT || null; },
        SYS() {
            const r = R();
            return ['這一通寫素顏企劃這一週的主戲：一場小劇場，演到經紀人要拿主意的那一刻停下；接著列出經紀人能做的選擇，每個選擇各自寫好收尾和造成的變化。經紀人就是看這齣戲的人，劇本裡不替他說話、不替他做決定。',
                '題目是程式照這週的狀況挑好的，照題目演，不要換題；「出場」列的人是主角，其他團員可以帶過或不出現。照每個人的個性、講話方式、這週的心情體力和狀態寫；兩人以上要有彼此的互動，照他們之間的關係。劇本十五到三十句。',
                '劇本寫完，在劇本外面依序輸出：',
                '<choice>…</choice> 兩到三個，每個裡面有 <label>（經紀人做的事，一句）、<after>（選了以後的收尾，三到六句，旁白或對話都可以）、<fx>（這個選擇造成的變化，一行一項，寫「種類 對象 數字」）。每個選擇都有得有失，不要有一個明顯最好的；收尾和變化要對得上。',
                'fx 的種類只有這幾種：trust 對經紀人的信任、mood 心情、form 本週狀態（這三種對象寫一個團員的名字）；rel 兩個團員之間的冷熱（對象寫兩個名字，中間用 + 連）；rep 口碑、fans 粉絲、money 錢（這三種對象寫「團」）；open 讓一個團員的個人線下一章提前開（對象寫名字，數字寫 1）。數字寫帶正負號的整數：信任、心情、狀態、冷熱一項最多 10，口碑最多 5，粉絲最多 300，錢最多 3000。',
                '<trend>…</trend> 這週星圈的一條熱搜，一句，寫外面看得到的那一面。',
                '<memo>…</memo> ' + r.MEMO_ASK,
                '<debt act="open" who="團員名">…</debt> 這場留下、之後還要收的事，一句；沒有就不寫，最多一條。',
                '<debt act="close" id="帳的代號">…</debt> 這場把哪一條還掛著的帳結掉了、怎麼結的，一句。user 有列「還掛著的帳」時，這場至少推進或結掉其中一條。'].join('\n');
        },
        user(ev, notes) {
            const r = R(), st = r.get(), P = this.P();
            const one = (m) => { const F = m.profile || {}; return [`${m.name}（${m.age ? m.age + ' 歲，' : ''}${m.bench ? '還沒出道的練習生，' : ''}${R().roleOf(m)}，個性：${m.trait}${F.tagline ? '，' + F.tagline : ''}）`, F.voice ? `講話：${F.voice}` : '',
                `心情 ${m.mood}、體力 ${m.sta}、本週狀態 ${r.formOf ? r.formOf(m) : ''}、對經紀人的信任 ${m.trust != null ? m.trust : 60}`].filter(Boolean).join('；'); };
            const cast = st.members.filter(m => (ev.cast || []).includes(m.id)), others = st.members.filter(m => !(ev.cast || []).includes(m.id));
            const rel = [];
            for (let i = 0; i < cast.length; i++) for (let j = i + 1; j < cast.length; j++) { const x = r.relOf(cast[i].id, cast[j].id); if (x && x.line) rel.push(`${cast[i].name}和${cast[j].name}：${x.line}`); }
            return [`第 ${st.week} 週，${st.members.length} 人的${st.team === 'girl' ? '女團' : '男團'}練習生班素顏企劃 RAW（維斯頓娛樂底下），全團粉絲 ${st.fans}、口碑 ${st.rep}。${r.teamLine()}`,
                P.brief(ev), cast.length ? '主角：' : '', ...cast.map(one), others.length ? '其他團員：' : '', ...others.map(one),
                rel.length ? '他們之間：' + rel.join('；') : '', notes && notes.length ? '這週發生的事：' + notes.slice(-5).join('；') : ''].filter(Boolean).join('\n');
        },
        // 週三那張單子：這週演什麼、誰、還掛著的帳；推進＝背景寫，跑一週照常往下走
        offer(rep) {
            const P = this.P(), r = R(), st = r.get();
            if (!P || this.job) return Promise.resolve();
            const old = P.pend();
            if (old && old.chosen < 0) P.dropPend();   // 上週寫了沒看的那場不留
            const ev = P.pick();
            if (!ev || ev.done) return Promise.resolve();
            return new Promise(res => {
                const who = st.members.filter(m => (ev.cast || []).includes(m.id));
                const kind = { main: ev.milestone ? '主線・里程碑' : '主線', state: '狀態', daily: '日常', personal: '個人線', pair: '兩人線' }[ev.kind] || '';
                const db = P.debts();
                const body = sheet(`週${r.DAYS[PLOT_DAY]}・這週的主戲`, `<div class="rawa-pe is-plot">
<div class="rawa-scene"><small>${esc(kind)}${ev.actName ? '・' + esc(ev.actName) : ''}</small><b class="rawa-plot-t">${esc(ev.title)}</b>${esc(ev.premise)}</div>
${who.length ? `<p class="rawa-pe-rel"><span>出場</span>${esc(who.map(m => m.name).join('、'))}</p>` : ''}
${db.length ? `<div class="rawa-plot-debts"><b>還掛著的帳</b>${db.map(d => `<span>${esc(d.text)}</span>`).join('')}</div>` : ''}
<p class="rawa-pe-note">推進以後在背景寫，這週照常跑；週報那裡看，看完再選怎麼做。</p>
<div class="rawa-row"><button type="button" class="rawa-btn is-dark" data-pl="skip">${fa('fa-forward')}這週先不演</button><button type="button" class="rawa-btn is-gold" data-pl="go">${fa('fa-clapperboard')}推進這週（1 通）</button></div>
</div>`, { noClose: true, cls: 'is-pe' });
                body.addEventListener('click', (e) => {
                    const b = e.target.closest('[data-pl]');
                    if (!b) return;
                    closeSheet(); res();
                    if (b.dataset.pl === 'go') this.start(ev, (rep && rep.notes || []).slice());
                });
            });
        },
        start(ev, notes) {
            const P = this.P(), SP = win.OS_SIDE_PLAY || window.OS_SIDE_PLAY, me = { ev, p: null };
            if (!P || !SP || !SP.ask) { toast('劇情寫不了（缺小劇場模組）', 'bad'); return; }
            me.p = (async () => {
                try {
                    const sys = this.SYS() + '\n\n' + (await SP.rules());
                    const raw = await SP.ask([{ role: 'system', content: sys + '\n\n' + rawTime() }, { role: 'user', content: this.user(ev, notes) }], Object.assign({}, RAW_ALONE, { task: 'raw_week_plot', label: '素顏企劃・這週的主戲', meta: { keepCodeFences: true } }));
                    const got = P.setPend(ev, P.parseWeek(raw));
                    if (!got) console.warn('[RAW 主戲] 回來的格式不對（劇本或選擇不夠）');
                    return got;
                } catch (e) { console.warn('[RAW 主戲] 沒寫成', e); return null; }
            })();
            this.job = me;
            toast('這週的主戲在背景寫，週報那裡看');
        },
        ready() { const P = this.P(), p = P && P.pend(); return !!(this.job || (p && p.chosen < 0 && !p.played)); },
        // 週報「看這週的主戲」：等寫好、借劇情畫面演；演完回來由 resume 給選擇
        async play() {
            const P = this.P(), job = this.job;
            toast('劇本在收尾…');
            if (job) await job.p;
            this.job = null;
            const p = P && P.pend();
            if (!p || p.chosen >= 0) { toast('這週的主戲沒寫出來', 'bad'); return; }
            P.markPlayed();
            await R().flush();
            if (!this.show(p)) { toast('劇情畫面打不開，直接選', 'bad'); this.resume(true); }
        },
        // 照存檔裡那份劇本（plot.pend.script）演；選之前從選擇單「再看一次」也走這裡，不再叫模型
        show(p) {
            const st = R().get(), SP = win.OS_SIDE_PLAY || window.OS_SIDE_PLAY;
            if (!p || !p.script) return false;
            const cast = st.members.filter(m => (p.ev.cast || []).includes(m.id));
            const content = SP && SP.avatars ? SP.avatars(p.script, cast.map(m => ({ name: m.name, look: lookText(m) }))) : p.script;
            return playTheater(p.ev.title, content);
        },
        // 演完回來（或剛打開遊戲）有一場演過還沒選的：開選擇單；選之前只看得到每個選擇的字
        resume(force) {
            const P = this.P(), p = P && P.pend();
            if (!p || p.chosen >= 0 || !(p.played || force) || ui.running) return;
            const key = p.ev.id + '@' + p.ev.week;
            if (ui.plotAsked === key && !force) return;
            ui.plotAsked = key;
            const body = sheet(`這週的主戲・${p.ev.title}`, `<div class="rawa-pe is-plot">
<div class="rawa-scene"><small>演完了，你怎麼做？</small>${esc(p.ev.premise)}</div>
<div class="rawa-picks">${p.choices.map((c, i) => `<button type="button" class="rawa-pick" data-plc="${i}"><b>${esc(c.label)}</b></button>`).join('')}</div>
<div class="rawa-row"><button type="button" class="rawa-btn is-dark" data-plr="1">${fa('fa-rotate-left')}再看一次這場</button></div>
</div>`, { noClose: true, cls: 'is-pe' });
            body.addEventListener('click', (e) => {
                if (e.target.closest('[data-plr]')) {   // 選之前再看一次：照存著的那份演，演完回來照樣給這張
                    closeSheet(true); ui.plotAsked = '';
                    if (!this.show(p)) { toast('劇情畫面打不開', 'bad'); this.resume(true); }
                    return;
                }
                const b = e.target.closest('[data-plc]');
                if (b) {
                    const out = P.choose(+b.dataset.plc);
                    if (!out) return;
                    sfx('stamp');
                    renderAll();
                    body.innerHTML = `<div class="rawa-pe is-plot"><div class="rawa-scene"><small>${esc(p.choices[+b.dataset.plc].label)}</small>${esc(out.after || '')}</div>
${out.applied.length ? `<div class="rawa-plot-fx">${out.applied.map(x => `<span>${esc(x)}</span>`).join('')}</div>` : ''}
<div class="rawa-row">${p.ev.milestone ? `<button type="button" class="rawa-btn is-dark" data-ple="end">${fa('fa-film')}看完整結局（1 通）</button>` : ''}<button type="button" class="rawa-btn is-gold" data-ple="ok">${fa('fa-check')}好</button></div></div>`;
                    return;
                }
                const k = e.target.closest('[data-ple]');
                if (!k) return;
                closeSheet();
                if (k.dataset.ple === 'end') this.ending(p);
            });
        },
        // 里程碑選完的長結局：照選的那個收尾往下寫一場，演完回素顏企劃
        async ending(p) {
            const SP = win.OS_SIDE_PLAY || window.OS_SIDE_PLAY, st = R().get(), c = p.choices[p.chosen];
            if (!SP || !SP.ask || !c) return;
            toast('結局在寫…');
            let raw = '';
            try {
                const sys = ['把這場主戲在經紀人做了選擇之後的完整結局寫成一場小劇場，二十到四十句：接著選擇之後的收尾往下演，演到這件事對這個團真正留下了什麼。照每個人的個性和現在的狀態寫，經紀人就是看戲的人，不替他說話。'].join('\n') + '\n\n' + (await SP.rules());
                const user = [this.user(p.ev, []), `經紀人的選擇：${c.label}`, `選了以後：${c.after}`, p.applied && p.applied.length ? '結果：' + p.applied.join('；') : ''].filter(Boolean).join('\n');
                raw = await SP.ask([{ role: 'system', content: sys + '\n\n' + rawTime() }, { role: 'user', content: user }], Object.assign({}, RAW_ALONE, { task: 'raw_week_end', label: '素顏企劃・主線大轉折結局', meta: { keepCodeFences: true } }));
            } catch (e) { console.warn('[RAW 主戲結局] 沒寫成', e); }
            const script = String(raw || '').replace(/<memo\b[\s\S]*?<\/memo>/gi, '').trim();
            if (!script) { toast('結局沒寫出來', 'bad'); return; }
            const cast = st.members.filter(m => (p.ev.cast || []).includes(m.id));
            await R().flush();
            if (!playTheater(p.ev.title + '・結局', SP.avatars ? SP.avatars(script, cast.map(m => ({ name: m.name, look: lookText(m) }))) : script)) toast('劇情畫面打不開', 'bad');
        },
    };
    const Later = {
        list: [],
        add(title, p) { this.list.push({ title, p: Promise.resolve(p).catch(() => '') }); },
        queue(title, job) { this.list.push({ title, job }); return this.list[this.list.length - 1]; },
        drop(it) { const i = this.list.indexOf(it); if (i >= 0) this.list.splice(i, 1); },
        pending() { return this.list.filter(it => it.job && !it.p); },
        writeAll() {
            const jobs = this.pending();
            if (!jobs.length) return;
            const all = Batch.write(jobs.map(it => it.job)).catch(() => []);
            jobs.forEach((it, i) => { it.p = all.then(r => r[i] || ''); });
        },
        async playNext() {
            this.writeAll();
            const it = this.list.shift();
            if (!it) return;
            toast('劇本在收尾…');
            const content = await it.p;
            if (!content) { toast(`「${it.title}」沒寫出來`, 'bad'); if (this.list.length) setTimeout(() => { if (root) this.playNext(); }, 1600); return; }   // 切不開、少一場：照有的演，不再補叫；提示留一下再接下一場（不然馬上被「劇本在收尾」蓋掉）
            if (playTheater(it.title, content)) this.chain = true; else toast('劇情畫面打不開', 'bad');
        },
    };
    // ── 這週的戲併成一通：每場開頭一行「=== 第N場 ===」，回來照它切；直播、團員小事件的寫法各自照 Live.SYS、Pair.SYS（有哪種才帶哪種）
    const Batch = {
        MARK: /^[ \t]*={2,}[ \t]*第[ \t]*(\d+)[ \t]*場[ \t]*={2,}[ \t]*$/gm,
        async write(jobs) {
            const SP = win.OS_SIDE_PLAY || window.OS_SIDE_PLAY;
            if (!SP || !SP.ask || !jobs.length) return [];
            const hasLive = jobs.some(j => j.kind === 'live'), hasPair = jobs.some(j => j.kind === 'pair');
            const r = R();
            const sys = [`這一通要寫 ${jobs.length} 場，照 user 列的順序一場一場寫。每場開頭單獨一行寫「=== 第N場 ===」（N 從 1 起），其他地方不要出現這種行；每場各自完整，不要把幾場串成一場。`,
                `每場寫完另外輸出 <memo id="第N場">…</memo>（放在劇本外面）：${r.MEMO_ASK}直播那幾場共用一份直播記事，後面的直播接著前面的寫；團員小事件寫那兩人之間的。`,
                '有「之前的記事」「上次的重點」的場，照著往下接，同一通裡後面的場也接著前面的場。',
                hasLive ? '【直播那幾場】\n' + Live.SYS : '', hasPair ? '【團員小事件那幾場】\n' + Pair.SCENE_SYS : ''].filter(Boolean).join('\n\n') + '\n\n' + (await SP.rules());
            const user = jobs.map((j, i) => `第${i + 1}場（${j.kind === 'live' ? '直播' : '團員小事件'}）\n${j.brief}`).join('\n\n');
            let text = '';
            let memos = {};
            try { const raw = r.memoPull(await SP.ask([{ role: 'system', content: sys + '\n\n' + rawTime() }, { role: 'user', content: user }], Object.assign({}, RAW_ALONE, { task: hasLive ? 'raw_live' : 'raw_pair', label: `素顏企劃・這週的戲（${jobs.length} 場）`, meta: { keepCodeFences: true } }))); memos = raw.memos; text = SP.content(raw.text) || ''; }
            catch (e) { console.warn('[RAW 這週的戲] 劇情沒寫成', e); }
            const parts = this.split(text, jobs.length);
            // 收記事：直播照順序蓋（最後一場的最新）、上一場三句重點跟著換；小事件記在那兩人的關係上
            jobs.forEach((j, i) => {
                const mm = memos['第' + (i + 1) + '場'] || '';
                if (j.kind === 'live' && parts[i]) r.memoSet('live', mm, { last: r.liveRecap(parts[i]) });
                if (j.kind === 'pair' && mm && j.cast[1]) r.relMemo(j.cast[0].id, j.cast[1].id, mm);
            });
            return jobs.map((j, i) => parts[i] ? SP.avatars(parts[i], j.cast.map(m => ({ name: m.name, look: lookText(m) }))) : '');
        },
        split(text, n) {
            const out = [], marks = [];
            let m; this.MARK.lastIndex = 0;
            while ((m = this.MARK.exec(text))) marks.push({ n: +m[1], at: m.index, end: m.index + m[0].length });
            marks.forEach((k, i) => { const body = text.slice(k.end, i + 1 < marks.length ? marks[i + 1].at : text.length).trim(); if (k.n >= 1 && k.n <= n && body && !out[k.n - 1]) out[k.n - 1] = body; });
            if (!marks.length && n === 1 && text.trim()) out[0] = text.trim();   // 只有一場、模型沒寫標記：整段就是那場
            return out;
        },
    };
    // ── 直播（12-11）：企劃「開直播」、通告「深夜素顏直播」跑到那天停下來給一張直播卡（數字照舊算），按「看直播（1 通）」才寫成劇情、借劇情畫面演（task raw_live）
    const Live = {
        SYS: ['把素顏企劃練習生的這場直播寫成一場小劇場（15～25 句），照直播的樣子演：他們對著手機鏡頭講話、念彈幕、回粉絲的問題、收到禮物道謝，鏡頭外偶爾出小狀況（有人路過入鏡、訊號卡住、經紀人在鏡頭外舉牌提醒）。',
            '彈幕寫成旁白，一行一則，開頭寫「彈幕：」，要像真的觀眾：有人刷暱稱、有人問很私人的事、有人吵 CP、有人只打表情。',
            '照每個人的個性、講話方式和現在的心情體力寫；兩人以上要有彼此的互動，照他們之間的關係（關係差的可以尷尬、搶話、冷場）。',
            '可以聊到不該聊的被打斷、可以冷場、可以累到打瞌睡；不要說教，不要每句都在謝謝支持，不要「夢想」「閃耀」「一起加油」「我們是一家人」。'].join('\n'),
        title(lv) { const st = R().get(), who = st.members.filter(m => lv.who.includes(m.id)); return `${lv.name}・${who.map(m => m.name).join('、')}`; },
    };
    function liveSheet(lv, rep) {
        return new Promise(res => {
            const st = R().get(), who = st.members.filter(m => lv.who.includes(m.id));
            if (!who.length) { res(); return; }
            const face = (m) => `<span class="rawa-pe-face" data-pe-face="${esc(m.id)}"><span class="rawa-pol-init">${esc(m.name.slice(-1))}</span></span>`;
            const body = sheet(`週${R().DAYS[lv.d] || ''}晚上・${lv.name}`, `<div class="rawa-pe is-live">
<div class="rawa-pe-who"><i class="is-onair">${fa('fa-tower-broadcast')}</i>${who.map(face).join('')}</div>
<p class="rawa-pe-rel"><span>這場</span>${esc(who.map(m => m.name).join('、'))}開播，粉絲 +${lv.fans}${lv.extra ? '，' + esc(lv.extra) : ''}</p>
<p class="rawa-pe-note">這場會記進週報的「看這週的戲」，跟這週其他場一起寫（整週一通）。</p>
<div class="rawa-row"><button type="button" class="rawa-btn is-dark" data-pe="skip">${fa('fa-eye-slash')}這場不看</button><button type="button" class="rawa-btn is-gold" data-pe="ok">${fa('fa-play')}繼續</button></div>
</div>`, { noClose: true, cls: 'is-pe' });
            who.forEach(m => {
                const put = (html) => { const el = body.querySelector(`[data-pe-face="${CSS.escape(m.id)}"]`); if (el && html) el.innerHTML = html; };
                if (m.photo) Photos.url(m.photo).then(u => u ? put(`<img src="${esc(u)}" alt="">`) : m.look && Looks.face(m.look, 'happy').then(put));
                else if (m.look) Looks.face(m.look, 'happy').then(put);
            });
            body.addEventListener('click', (e) => {
                const b = e.target.closest('[data-pe]');
                if (!b) return;
                if (b.dataset.pe === 'skip') { b.classList.toggle('is-on'); b.innerHTML = b.classList.contains('is-on') ? `${fa('fa-eye')}改成要看` : `${fa('fa-eye-slash')}這場不看`; return; }
                const skip = !!body.querySelector('[data-pe="skip"].is-on');
                closeSheet(); res();
                if (!skip) Later.queue(Live.title(lv), { kind: 'live', brief: R().liveBrief(lv, (rep && rep.notes || []).slice()), cast: who });
            });
        });
    }
    // 演完回素顏企劃：先蓋一層深色，再關劇情、重開素顏企劃（這次不演進場擦拭），畫好才淡出；
    //   以前關劇情和重開中間露出大廳書咖、擦拭再從大廳掃過去，看起來像跳出遊戲又進來
    function backToRaw(after) {
        const CC = win.AureliaControlCenter || window.AureliaControlCenter;
        // 蓋在奧瑞亞那一格裡（酒館的奧瑞亞是個浮窗，蓋 body 會整個瀏覽器閃一片紫）；找不到那一格才退回整頁
        const D = (win.document || document), host = D.getElementById('aurelia-phone-screen');
        const cov = D.createElement('div');
        cov.className = 'rawa-back-cover' + (host ? '' : ' is-page');
        (host || D.body).appendChild(cov);
        try { (win.VN_PLAYER || window.VN_PLAYER).stopGame(); } catch (e) { try { CC.hideVnPanel(); } catch (x) {} }
        if (after) after();
        setTimeout(() => {
            win.__RAW_SKIP_ENTER = window.__RAW_SKIP_ENTER = true;
            try { CC.launchGameApp('raw'); } catch (e) {}
            const t0 = Date.now();
            const done = () => { cov.classList.add('is-out'); setTimeout(() => cov.remove(), 450); };
            const wait = () => { const r = document.querySelector('.rawa'); if ((r && r.childElementCount && Date.now() - t0 > 1300) || Date.now() - t0 > 4000) done(); else setTimeout(wait, 100); };   // 等整格開窗的動畫跑完（約 1.2 秒）才淡出，不然透出大廳
            wait();
        }, 300);
    }
    // 借劇情播放器演一場（偶遇那場的同一條路，演完回素顏企劃，不給名片）
    function playTheater(title, content) {
        const V = win.VN_Core || window.VN_Core, CC = win.AureliaControlCenter || window.AureliaControlCenter;
        if (!content || !V || !V._enterTheater || !CC || !CC.showVnPanel) return false;
        try { (win.PhoneSystem || window.PhoneSystem).goHome(); } catch (e) {}
        V._enterTheater('raw_theater', '素顏企劃');
        win._lobbyPendingChapter = { title, storyId: 'raw_theater', storyTitle: '素顏企劃', content, createdAt: Date.now() };
        window._lobbyPendingChapter = win._lobbyPendingChapter;
        const back = () => backToRaw();
        win.__AURELIA_SIDE_STORY_END = back; window.__AURELIA_SIDE_STORY_END = back;
        CC.showVnPanel('autoload');
        return true;
    }
    // 小事件那張卡：兩張臉、三到五句、現在的關係；大轉折多一顆「演出來」
    function pairSheet(ev) {
        return new Promise(res => {
            const r = R(), st = r.get(), A = st.members.find(m => m.id === ev.a), B = st.members.find(m => m.id === ev.b);
            if (!A || !B) { res(); return; }
            const nm = (id) => id === A.id ? A.name : id === B.id ? B.name : '';
            const tone = ev.delta > 2 ? ['is-warm', '變近了一點'] : ev.delta < -2 ? ['is-cold', '有點疏遠了'] : ['', '沒什麼變'];
            const face = (m) => `<span class="rawa-pe-face" data-pe-face="${esc(m.id)}"><span class="rawa-pol-init">${esc(m.name.slice(-1))}</span></span>`;
            const body = sheet(`${A.name} × ${B.name}`, `<div class="rawa-pe">
<div class="rawa-pe-who">${face(A)}<i class="${tone[0]}">${fa(ev.delta < -2 ? 'fa-heart-crack' : 'fa-link')}</i>${face(B)}</div>
<div class="rawa-pe-lines">${ev.lines.map(x => `<p${x.who ? '' : ' class="is-nar"'}>${nm(x.who) ? `<b>${esc(nm(x.who))}</b>` : ''}${esc(x.text)}</p>`).join('')}</div>
<p class="rawa-pe-rel">${ev.rel ? `<span>現在</span>${esc(ev.rel)}` : ''}<em class="${tone[0]}">${tone[1]}</em></p>
<div class="rawa-row">${ev.big ? `<button type="button" class="rawa-btn is-dark" data-pe="big">${fa('fa-clapperboard')}演出來（1 通）</button>` : ''}<button type="button" class="rawa-btn is-gold" data-pe="ok">${fa('fa-play')}${ui.running ? '繼續' : '好'}</button></div>
</div>`, { noClose: true, cls: 'is-pe' });
            [A, B].forEach(m => {
                const put = (html) => { const el = body.querySelector(`[data-pe-face="${CSS.escape(m.id)}"]`); if (el && html) el.innerHTML = html; };
                if (m.photo) Photos.url(m.photo).then(u => u ? put(`<img src="${esc(u)}" alt="">`) : m.look && Looks.face(m.look, 'calm').then(put));
                else if (m.look) Looks.face(m.look, 'calm').then(put);
            });
            body.addEventListener('click', (e) => {
                const b = e.target.closest('[data-pe]');
                if (!b) return;
                closeSheet(); res();
                if (b.dataset.pe === 'big') Pair.playBig(ev);
            });
        });
    }
    // 資料夾「他們之間」：左邊全團圍一圈、兩兩連線（暖＝金、冷＝藍灰、很差＝紅），右邊點一對看那對的事；底下一週最多幾場、自動／手動
    function openRel() {
        const r = R(), st = r.get(), ms = st.members, T = Pair.trig(), cfg = r.relCfg(), auto = !!(T && T.cfg().mode === 'auto');
        const pairs = [];
        for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) pairs.push({ a: ms[i], b: ms[j], k: r.relKey(ms[i].id, ms[j].id), rel: r.relOf(ms[i].id, ms[j].id) });
        if (!pairs.some(p => p.k === ui.relSel)) ui.relSel = (pairs.find(p => p.rel && p.rel.line) || pairs[0] || {}).k || '';
        const n = ms.length, R0 = 38, pos = ms.map((m, i) => { const t = -Math.PI / 2 + i / Math.max(1, n) * Math.PI * 2; return { m, x: 50 + Math.cos(t) * R0, y: 50 + Math.sin(t) * R0 }; });
        const P = (id) => pos.find(p => p.m.id === id);
        const temp = (rel) => !rel || !rel.line ? 'is-none' : rel.v >= 25 ? 'is-warm' : rel.v <= -25 ? 'is-bad' : rel.v < 0 ? 'is-cold' : 'is-ok';
        const lines = pairs.map(p => { const a = P(p.a.id), b = P(p.b.id); return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" class="${temp(p.rel)}${p.k === ui.relSel ? ' is-sel' : ''}" data-rel-k="${esc(p.k)}"/>`; }).join('');
        const sel = pairs.find(p => p.k === ui.relSel);
        const detail = sel ? `<div class="rawa-rel-head"><b>${esc(sel.a.name)} × ${esc(sel.b.name)}</b>${sel.rel && sel.rel.line ? `<span class="${temp(sel.rel)}">${esc(sel.rel.line)}</span>` : '<span class="is-none">還沒什麼交集</span>'}</div>
<div class="rawa-rel-log">${sel.rel && sel.rel.log.length ? sel.rel.log.map(x => `<div class="rawa-rel-ev${x.big ? ' is-big' : ''}"><small>第 ${x.w} 週${x.d >= 0 ? '・週' + r.DAYS[x.d] : ''}${x.big ? '・大轉折' : ''}</small>${x.lines && x.lines.length ? x.lines.map(l => `<p${l.who ? '' : ' class="is-nar"'}>${l.who ? `<b>${esc(l.who === sel.a.id ? sel.a.name : l.who === sel.b.id ? sel.b.name : '')}</b>` : ''}${esc(l.text)}</p>`).join('') : `<p>${esc(x.text)}</p>`}</div>`).join('') : '<p class="rawa-note">這兩個人還沒有事件紀錄。</p>'}</div>
<button type="button" class="rawa-ink" data-rel-now="${esc(sel.k)}"${Pair.busy ? ' disabled' : ''}>${fa('fa-wand-magic-sparkles')}讓這兩個人發生點事（1 通）</button>` : '';
        const empty = !pairs.some(p => p.rel && p.rel.line);
        const body = sheet('練習生資料夾', `${folderTabs('rel')}
${n < 2 ? `<p class="rawa-note">要兩個人以上才有「${heShe()}們之間」。</p>` : `<div class="rawa-rel">
  <div class="rawa-rel-map"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>${pos.map(p => `<button type="button" class="rawa-rel-face" data-rel-face="${esc(p.m.id)}" data-x="${p.x}" data-y="${p.y}" title="${esc(p.m.name)}"><span class="rawa-pol-init">${esc(p.m.name.slice(-1))}</span><em>${esc(p.m.name)}</em></button>`).join('')}</div>
  <div class="rawa-rel-side">${detail}</div>
</div>
<div class="rawa-rel-foot">${(win.OS_RAW_PLOT || window.OS_RAW_PLOT) ? '<span>每週主戲也會演兩人線和內鬨。</span>' : `<span>跑一週時，一週最多</span><span class="rawa-seg is-mini" role="group" aria-label="一週最多幾場">${[0, 1, 2, 3].map(k => `<button type="button" data-rel-per="${k}" class="${cfg.perWeek === k ? 'is-on' : ''}">${k}</button>`).join('')}</span><span>場</span>
<button type="button" class="rawa-ink${auto ? ' is-on' : ''}" data-rel-auto>${fa(auto ? 'fa-toggle-on' : 'fa-toggle-off')}${auto ? '自動發生' : '只在我按的時候'}</button>`}
${empty && st.week >= 2 ? `<button type="button" class="rawa-ink is-red" data-rel-fill${Pair.busy ? ' disabled' : ''}>${fa('fa-clock-rotate-left')}照這 ${st.week} 週補上關係（1 通）</button>` : ''}</div>`}`, { wide: true, cls: 'is-obj is-folder is-rel' });
        ui.relOn = true;
        body.querySelectorAll('[data-rel-face]').forEach(b => { b.style.left = b.dataset.x + '%'; b.style.top = b.dataset.y + '%'; });
        pos.forEach(p => {
            const put = (html) => { const el = body.querySelector(`[data-rel-face="${CSS.escape(p.m.id)}"]`); if (el && html) { const i = el.querySelector('.rawa-pol-init'); if (i) i.remove(); el.insertAdjacentHTML('afterbegin', html); } };
            if (p.m.photo) Photos.url(p.m.photo).then(u => u ? put(`<img src="${esc(u)}" alt="">`) : p.m.look && Looks.face(p.m.look, moodExpr(p.m)).then(put));
            else if (p.m.look) Looks.face(p.m.look, moodExpr(p.m)).then(put);
        });
        body.addEventListener('click', (e) => {
            const t = e.target;
            const ln = t.closest('[data-rel-k]'); if (ln) { ui.relSel = ln.dataset.relK; openRel(); return; }
            const fc = t.closest('[data-rel-face]');
            if (fc) {   // 點一個人：選他跟下一個人那對（再點換下一對）
                const id = fc.dataset.relFace, mine = pairs.filter(p => p.a.id === id || p.b.id === id), i = mine.findIndex(p => p.k === ui.relSel);
                ui.relSel = (mine[(i + 1) % mine.length] || {}).k || ui.relSel; openRel(); return;
            }
            const pw = t.closest('[data-rel-per]'); if (pw) { r.setRelCfg({ perWeek: +pw.dataset.relPer }); openRel(); return; }
            if (t.closest('[data-rel-auto]')) { if (T) T.setCfg({ mode: auto ? 'manual' : 'auto' }, '素顏企劃團員小事件'); openRel(); return; }
            const nw = t.closest('[data-rel-now]'); if (nw) { const [a, b] = nw.dataset.relNow.split('|'); Pair.now(a, b); return; }
            if (t.closest('[data-rel-fill]')) { Pair.backfill(); return; }
        });
    }
    const Circle = {
        busy: false, note: '',
        trig() {
            const T = win.OS_TRIGGER || window.OS_TRIGGER;
            if (!T) return null;
            if (!this._t) this._t = T.define('raw_circle', { mode: 'manual', events: ['week'], perDay: 3, mins: 60, chance: 50 });
            return this._t;
        },
        ask(b) {
            const STANCE = { happy: '開心', calm: '平常', upset: '不滿', leaving: '失望到要離開這個圈' };
            const sys = [
                '你替一個經紀公司養成遊戲寫粉絲討論區「星圈」裡的貼文。星圈分成一個全團的圈和每個成員各自的圈，這是一個' + (b.team === 'girl' ? '女團' : '男團') + '。',
                '下面是每個圈這陣子發生的事，和圈裡的大粉。大粉是固定的粉絲帳號，各有一個執念；他們這次的心情已經算好了，照著寫，不要改。',
                '- 每個圈寫兩到四則貼文。心情不是「平常」的大粉一定要發一則，講的事要跟他的執念有關；其他貼文由路人發，路人每則換一個暱稱。',
                '- 寫得像真的粉絲在網路上發文：口語、短（八十字內），可以有情緒和粉圈的說法，不要像新聞稿或公司公告。',
                '- 只講材料裡有的事和人；沒發生的事、沒列出的名字不要編。這陣子沒事的圈，就聊成員本身、等新消息。',
                '- 標「新大粉」的：先替他取一個像真的粉絲帳號的名字（跟他的執念或他追的人有關），寫一句他是什麼樣的粉絲，再給一個兩到四個字的身分標籤，然後用這個帳號發文。',
                '- 心情是「失望到要離開這個圈」的大粉，寫一則告別或說要去追別人的貼文。',
                '- 最後附「資源帳」：每個成員拿了多少資源，每一項有嚴格算、寬鬆算兩個數字。',
                '- 粉絲會「拉表」：拿資源帳的數字比成員，替自家喊冤或炫耀。拉表的人只挑對自家有利的那幾項和那種算法（喊冤挑嚴格的、炫耀挑寬鬆的），可以歪著解讀（把合唱算成唱段、把團體露面算成出鏡），也可以故意不提對自家不利的數字；但每個數字都照資源帳抄，不准編。',
                '- 最會拉表的是心情「不滿」、執念是要舞台或個人資源的大粉；對家可以在自己的圈用另一種算法回嘴。整個星圈這次最多兩則拉表，資源帳的數字都還是 0 就不要拉表。',
                '- 拉表的貼文在 post 加 kind="table"，內文先列兩到四行數字（一項一行，像「唱段：某某 16 行／某某 4 行」），再一兩句結論；這種可以寫到一百五十字。',
                '只輸出下面這些標籤，標籤外不要有別的字：',
                '<fan id="大粉的 id"><handle>帳號名</handle><persona>一句話</persona><tag>身分標籤</tag></fan>（只有新大粉要，一位一個）',
                '<circle id="圈的 id"><post fan="大粉的 id">內文</post><post by="路人暱稱">內文</post><post fan="大粉的 id" kind="table">拉表的內文</post></circle>（每個圈一個）',
                '<memo id="圈的 id">這個圈的記事</memo>（每個圈一個）：' + R().MEMO_ASK + '寫這個圈最近在吵什麼、誰跟誰不對盤、大家在等什麼。',
                '- 每個圈有「之前的記事」「大粉上次說的」的話，照著往下接：吵過的串接著吵或吵出結果，大粉記得自己說過什麼，不要把上次的話換句話再說一次。',
            ].join('\n');
            const lines = ['這是第 ' + b.week + ' 週。'];
            if (b.rival) lines.push('對手：' + b.rival + '\n粉絲會拿兩個團比，也有人兩邊都追；整個星圈這次最多兩則提到他們，不要每則都提。');
            b.circles.forEach(c => {
                lines.push('', '【圈】id=' + c.id + '　' + c.name + '（' + (c.group ? '全團的圈' : '個人圈，' + c.role + (c.route ? '，' + c.route : '')) + '，粉絲 ' + c.fans + '）');
                lines.push('這陣子：' + (c.news.length ? c.news.join('；') : '沒什麼新消息'));
                if (c.memo) lines.push('之前的記事：' + c.memo);
                c.bigFans.forEach(f => lines.push(f.isNew
                    ? '新大粉 id=' + f.id + '　執念：' + f.want + '　心情：' + STANCE[f.stance]
                    : '大粉 id=' + f.id + '　帳號：' + f.handle + '（' + f.persona + '）　執念：' + f.want + '　心情：' + STANCE[f.stance] + (f.last ? '　上次說：「' + f.last.slice(0, 60) + '」' : '')));
            });
            if (b.circles.some(c => c.memo || c.bigFans.some(f => f.last))) lines.push('', R().MEMO_AGAIN);
            lines.push('', '【資源帳】從第 ' + b.resSince + ' 週開始記。每項「嚴格算／寬鬆算」：');
            (b.res || []).forEach(x => lines.push(x.name + '（' + x.role + '）：唱段 只算自己獨唱 ' + x.lines + ' 行／連合唱 ' + x.linesAll + ' 行；站中間 ' + x.center + ' 次；'
                + '出鏡 只算個人通告和站中間 ' + x.seen + ' 次／連團體露面、參加的歌、公演都算 ' + x.seenAll + ' 次；'
                + '個人通告 ' + (x.jobs.length ? x.jobs.map(j => j.name + ' ' + j.n).join('、') : '0') + '；團體露面 ' + x.group + ' 次；參加的歌 ' + x.songs + ' 首；公演 ' + x.shows + ' 場'));
            return [{ role: 'system', content: sys }, { role: 'user', content: lines.join('\n') }];
        },
        parse(raw) {
            const txt = String(raw || '').replace(/<thinking>[\s\S]*?<\/thinking>/gi, '');
            const attr = (a, k) => { const m = a.match(new RegExp(k + '\\s*=\\s*"([^"]*)"')); return m ? m[1].trim() : ''; };
            const tag = (b, t) => { const m = b.match(new RegExp('<' + t + '>([\\s\\S]*?)<\\/' + t + '>', 'i')); return m ? m[1].trim() : ''; };
            const fans = [], posts = [];
            // 模型偶爾把整份回覆貼兩次：同一通裡同圈同作者同內文的貼文、同 id 的大粉只收第一份
            const seenFan = new Set(), seenPost = new Set();
            txt.replace(/<fan\b([^>]*)>([\s\S]*?)<\/fan>/gi, (_, a, b) => { const id = attr(a, 'id'); if (seenFan.has(id)) return ''; seenFan.add(id); fans.push({ id, handle: tag(b, 'handle'), persona: tag(b, 'persona'), tag: tag(b, 'tag') }); return ''; });
            txt.replace(/<circle\b([^>]*)>([\s\S]*?)<\/circle>/gi, (_, a, b) => {
                const cid = attr(a, 'id');
                b.replace(/<post\b([^>]*)>([\s\S]*?)<\/post>/gi, (__, pa, pt) => {
                    const t = pt.replace(/<[^>]+>/g, '').trim(), p = { circle: cid, fan: attr(pa, 'fan'), by: attr(pa, 'by'), kind: attr(pa, 'kind'), text: t };
                    const k = [p.circle, p.fan, p.by, p.kind, t].join('\u0001');
                    if (t && !seenPost.has(k)) { seenPost.add(k); posts.push(p); }
                    return '';
                });
                return '';
            });
            const memos = R().memoPull(txt).memos;
            return { fans, posts, memos };
        },
        async refresh(how) {
            if (this.busy) return false;
            const SP = win.OS_SIDE_PLAY || window.OS_SIDE_PLAY;
            if (!SP || !SP.ask) { this.note = '這個版本叫不到模型，星圈刷新不了。'; return false; }
            const r = R(), cs = r.circles().map(c => c.id);
            this.busy = true; this.note = '粉絲們正在發文…';
            if (how !== 'auto') sfx('typing');
            if (ui.web === 'circle') openLaptop('circle');
            let ok = false;
            try {
                const raw = await SP.ask(this.ask(r.circleBrief()), { task: 'raw_circle', preset: false, label: '素顏企劃・星圈' });
                const res = this.parse(raw);
                res.posts = res.posts.filter(p => cs.includes(p.circle));
                if (res.posts.length) { r.circleApply(res); ok = true; this.note = ''; }
                else this.note = '這次沒寫出貼文，再刷新一次試試。';
                const T = this.trig(); if (T) T.fired();
            } catch (e) {
                console.warn('[RAW 星圈] 刷新失敗', e);
                this.note = '刷新失敗：' + String((e && e.message) || e).slice(0, 80);
            }
            this.busy = false;
            if (ok && root) sfx('post');
            if (root && ui.web === 'circle') openLaptop('circle');
            else if (ok && how === 'auto') toast('星圈有新貼文了，筆電上看得到');
            return ok;
        },
        // 週末那一刻問一次：開了自動、擲中才叫
        onWeek() { const T = this.trig(); if (T && T.check('week').ok) this.refresh('auto'); },
        html() {
            const r = R(), list = r.circles();
            if (!ui.circle || (ui.circle !== RES_TAB && !list.some(c => c.id === ui.circle))) ui.circle = list[0] && list[0].id;
            const cur = list.find(c => c.id === ui.circle);
            const T = this.trig(), cfg = T ? T.cfg() : null, stt = T ? T.status() : null;
            const side = `<button type="button" class="rawa-cc-item is-res${ui.circle === RES_TAB ? ' is-on' : ''}" data-circle="${RES_TAB}"><span class="rawa-cc-rank">${fa('fa-table-list')}</span><span class="rawa-cc-name"><b>資源帳</b><small>公司內部的數字</small></span><span></span></button>` + list.map((c, i) => `<button type="button" class="rawa-cc-item${c.id === ui.circle ? ' is-on' : ''}" data-circle="${esc(c.id)}">
<span class="rawa-cc-rank">${i + 1}</span><span class="rawa-cc-name"><b>${c.group && Team().color() ? `<i class="rtm-dot" style="--rtm:${Team().color().hex}"></i>` : ''}${esc(c.name)}</b><small>${c.group ? '團體星圈' : '個人星圈' + (c.route ? '・' + esc(c.route.name) : '')}</small></span><span class="rawa-cc-n">${c.fans.toLocaleString()}</span></button>`).join('');
            const fans = cur ? r.circleFans(cur.id) : [];
            const posts = cur ? r.circlePosts(cur.id) : [];
            const postHtml = ui.circle === RES_TAB ? '' : posts.length ? posts.map(p => {
                const h = hashOf(p.by);
                return `<article class="rawa-post${p.fan ? ' is-big' : ''}${p.kind === 'table' ? ' is-table' : ''}"><span class="rawa-post-av c${h % 5}">${esc(String(p.by).slice(0, 1))}</span>
<div><div class="rawa-post-who"><b>${esc(p.by)}</b>${p.kind === 'table' ? `<em class="is-table">${fa('fa-table-list')}拉表</em>` : ''}${p.tag ? `<em class="is-big">${esc(p.tag)}</em>` : '<span>路人</span>'}<span class="rawa-post-wk">第 ${p.week} 週</span></div>
<p>${esc(p.text)}</p><div class="rawa-post-ft"><span>${fa('fa-comment')} ${p.replies}</span><span>${fa('fa-heart')} ${p.likes}</span></div></div></article>`;
            }).join('') : `<p class="rawa-web-empty">${cur && cur.fans ? '還沒有人在這裡發文。按「刷新星圈」看看粉絲在聊什麼。' : '粉絲還太少，這個圈還沒熱起來。'}</p>`;
            const auto = cfg && cfg.mode === 'auto';
            const ctl = T ? `<div class="rawa-cc-auto"><button type="button" class="rawa-btn${auto ? ' is-on' : ''}" data-cc-auto>${fa(auto ? 'fa-toggle-on' : 'fa-toggle-off')}週末自動刷新</button>
${auto ? `<label>機率<input type="number" min="0" max="100" step="10" value="${cfg.chance}" data-cc-set="chance">%</label><label>每天最多<input type="number" min="0" max="20" value="${cfg.perDay}" data-cc-set="perDay">次</label><label>至少隔<input type="number" min="0" max="1440" step="10" value="${cfg.mins}" data-cc-set="mins">分鐘</label><small>今天刷了 ${stt.today} 次</small>` : '<small>關著＝只有按刷新才會叫模型</small>'}</div>` : '';
            return `<div class="rawa-web-head"><b>星圈</b><span>粉絲的圈子，照粉絲數排</span>
<button type="button" class="rawa-btn is-gold rawa-cc-go" data-cc-refresh ${this.busy ? 'disabled' : ''}>${fa('fa-rotate')}${this.busy ? '刷新中…' : '刷新星圈'}</button></div>
${this.note ? `<p class="rawa-cc-note">${esc(this.note)}</p>` : ''}${ctl}
<div class="rawa-cc"><nav class="rawa-cc-list">${side}</nav><div class="rawa-cc-feed">
${ui.circle === RES_TAB ? resHtml() : ''}${fans.length ? `<div class="rawa-cc-fans">${fans.map(f => `<span title="${esc(f.persona)}"><b>${esc(f.handle)}</b>${esc(f.tag)}</span>`).join('')}</div>` : ''}${postHtml}</div></div>`;
        },
    };

    function openLaptop(tab) {
        const st = R().get(), rep = st.lastReport;
        const posts = st.forum.slice().reverse().concat(rep && rep.forum ? rep.forum.slice().reverse() : []);
        const onRep = tab === 'report' && rep, onCir = tab === 'circle';
        ui.web = onCir ? 'circle' : onRep ? 'report' : 'forum';
        sheet('筆電', `<div class="rawa-web">
  <div class="rawa-web-bar"><i></i><i></i><i></i>
    <button type="button" class="rawa-web-tab${onRep || onCir ? '' : ' is-on'}" data-act="forum">練習生八卦板</button>
    <button type="button" class="rawa-web-tab is-short${onCir ? ' is-on' : ''}" data-act="circle">星圈</button>
    <button type="button" class="rawa-web-tab${onRep ? ' is-on' : ''}" data-act="report" ${rep ? '' : 'disabled'}>${rep ? `第 ${rep.week} 週週報` : '週報（跑完一週才有）'}</button></div>
  <div class="rawa-web-page">${onCir ? Circle.html() : onRep ? reportPaper(rep) : `<div class="rawa-web-head"><b>練習生八卦板</b><span>維斯頓娛樂 VGB 討論區</span></div>${forumHtml(posts)}`}</div>
</div>`, { wide: true, cls: 'is-obj is-laptop' });
    }

    // 檔案櫃：牛皮紙資料夾，上面一排人名索引標籤，翻到誰就是誰的檔案
    // 從資料夾去監控看他：照課表這一刻他在哪（OS_RAW_ROOMS.placeNow）開那間；資料夾那張照片飛到監控底下他的頭像
    function watchMember(id) {
        const st = R().get(), m = st.members.find(x => x.id === id);
        if (!m) return;
        const RR = win.OS_RAW_ROOMS || window.OS_RAW_ROOMS, pl = RR && RR.placeNow ? RR.placeNow(m) : 'office';
        if (pl === 'job') { toast(`${m.name}出門了（通告、錄音或見面），房間裡看不到`); return; }
        const src = root.querySelector('.rawa-mask:not(.rfx-closing) [data-r="file-photo"]');
        const swap = () => {
            closeSheet(true);
            ui.home = false; ui.room = true; ui.quoteHold = false; ui.sel = m.id;
            ui.place = pl === 'rehearsal' ? 'rehearsal' : pl === 'dorm' ? 'dorm' : 'office';
            renderAll();
            if (ui.place === 'dorm') { const w = liveWhere() || dormWhere(); if (w[m.id] && /^dorm_/.test(w[m.id]) && w[m.id] !== ui.dormRoom) { ui.dormRoom = w[m.id]; renderAll(); } }
        };
        const fx = FX();
        if (!fx || !src) { swap(); return; }
        fx.fly(root, src, swap, () => root.querySelector('[data-r="strip"] [data-face="' + CSS.escape(m.id) + '"]'));
    }
    // 練習生資料夾的分頁耳：每個人、他們之間、團的履歷（出道公演紀錄，打過才有）、找人
    function folderTabs(on) {
        const st = R().get(), ms = st.members, tab = (k, attr, html) => `<button type="button" class="rawa-tabx${on === k ? ' is-on' : ''}" ${attr}>${html}</button>`;
        return `<div class="rawa-tabs">${tab('team', 'data-act="team"', fa('fa-flag') + '團的事')}${ms.map(x => tab(x.id, `data-file="${esc(x.id)}"`, esc(x.name))).join('')}${ms.length > 1 || on === 'rel' ? tab('rel', 'data-act="rel"', fa('fa-people-arrows') + heShe() + '們之間') : ''}${ms.length < R().MAX_MEMBERS ? `<button type="button" class="rawa-tabx is-add" data-act="scout">${fa('fa-plus')}找人</button>` : ''}</div>`;
    }
    function openFolder(id) {
        ui.relOn = false;
        const st = R().get(), r = R();
        const m = st.members.find(x => x.id === id) || cur();
        if (!m) return;
        const bar = (k, v) => `<span class="rawa-file-bar"><b>${k}</b><i><u data-w="${Math.min(100, v)}"></u></i><em>${v}</em></span>`;
        const f = m.profile || {};
        const body = sheet('練習生資料夾', `${folderTabs(m.id)}
<div class="rawa-dossier">
  <div class="rawa-dossier-photo" data-r="file-photo" data-file-watch="${esc(m.id)}" role="button" tabindex="0" title="去監控看他"><span class="rawa-pol-init">${esc(m.name.slice(-1))}</span></div>
  <div class="rawa-dossier-main">
    <h3>${esc(m.name)}${m.age ? `<small>${m.age} 歲</small>` : ''}</h3>
    <p class="rawa-dossier-typed">${m.bench ? '練習生（還沒出道）　' : ''}位置：${esc(R().roleOf(m))}${R().roleText(m.role) ? `（${esc(R().roleText(m.role))}）` : ''}　個性：${esc(m.trait)}　${esc(fanLine(m))}　${weeklyPayLabel()}：${money(r.weeklyPay(m))}　信任：${m.trust != null ? m.trust : 60}</p>
    ${f.tagline ? `<p class="rawa-dossier-quote">「${esc(f.tagline)}」</p>` : ''}
    <div class="rawa-file-bars">${bar('唱', m.vocal)}${bar('跳', m.dance)}${bar('魅', m.charm)}${bar('體力', m.sta)}${bar('狀態', R().formOf(m))}${bar('心情', m.mood)}</div>
    ${sigLine(m)}
    <div class="rawa-inks">${m.profile ? `<button type="button" class="rawa-ink" data-profile="${esc(m.id)}">${fa('fa-id-card')}完整資料</button>` : ''}<button type="button" class="rawa-ink" data-file-watch="${esc(m.id)}">${fa('fa-video')}去看${heShe()}</button><button type="button" class="rawa-ink" data-file-sched="${esc(m.id)}">${fa('fa-calendar-week')}排${esc(m.name)}的課</button><button type="button" class="rawa-ink" data-act="all">${fa('fa-users')}全團課表</button></div>
  </div>
</div>`, { wide: true, cls: 'is-obj is-folder' });
        body.querySelectorAll('[data-w]').forEach(b => { b.style.width = clampPct(b.dataset.w) + '%'; });
        const put = (html) => { const el = body.querySelector('[data-r="file-photo"]'); if (el && html) el.innerHTML = html; };
        if (m.photo) Photos.url(m.photo).then(u => { if (u) put(`<img src="${esc(u)}" alt="">`); else if (m.look) Looks.face(m.look, moodExpr(m)).then(put); });
        else if (m.look) Looks.face(m.look, moodExpr(m)).then(put);
    }

    // 帳本：攤開的帳冊。左頁現金和這週要付的，右頁上週的帳和人事
    function openLedger(confirmReset) {
        if (!ui.room) { openBook('ledger', { confirm: !!confirmReset }); return; }
        const lg = ledgerPages(confirmReset);
        sheet('帳本', `<div class="rawa-lg"><div class="rawa-lg-page">${lg.left}</div><div class="rawa-lg-page">${lg.right}</div></div>`, { wide: true, cls: 'is-obj is-ledger' });
    }
    function ledgerPages(confirmReset) {
        const r = R(), st = r.get(), fc = r.weeklyCost(), est = r.forecast(), rep = st.lastReport;
        const row = (k, v, cls) => `<div class="rawa-lg-row${cls ? ' ' + cls : ''}"><span>${k}</span><i></i><b>${v}</b></div>`;
        const sign = (n) => (n < 0 ? '-' : '+') + money(Math.abs(n));
        const left = `
  <h4>現金</h4><p class="rawa-lg-cash${st.money < fc.total ? ' is-red' : ''}">${money(st.money)}</p>
  <h4>每週要付</h4>${row('房租雜支', '-' + money(fc.rent), 'is-red')}${row(payLabel(), '-' + money(fc.wages), 'is-red')}
  ${row('版稅', st.stage >= 3 ? '+' + money(r.royalty()) : '出道後才有', st.stage >= 3 ? 'is-green' : 'is-pencil')}
  <h4>照這週的課表跑完</h4>${row('週末大概剩', (est.end < 0 ? '-' : '') + money(Math.abs(est.end)), est.end < 0 ? 'is-red' : '')}
  <h4>公司</h4>${row('粉絲', st.fans.toLocaleString())}${row('口碑', st.rep + '／100')}`;
        const right = `
  <h4>${rep ? `第 ${rep.week} 週的帳` : '上週的帳'}</h4>
  ${rep ? row('收入', '+' + money(rep.earned), 'is-green') + row('支出', '-' + money(rep.spent), 'is-red') + row('淨', sign(rep.earned - rep.spent), rep.earned - rep.spent < 0 ? 'is-red' : 'is-green') : '<p class="rawa-lg-pencil">還沒跑完第一週。</p>'}
  <h4>人事</h4>${st.members.map(x => `<div class="rawa-lg-row"><span>${esc(x.name)}</span><i></i><b>-${money(r.weeklyPay(x))}</b>${st.members.length > 1 ? `<button type="button" class="rawa-lg-x" data-release-id="${esc(x.id)}" title="解約（違約金 ${money(400)}）" aria-label="和${esc(x.name)}解約">解約</button>` : ''}</div>`).join('')}
  <button type="button" class="rawa-lg-reset${confirmReset ? ' is-sure' : ''}" data-act="${confirmReset ? 'reset-yes' : 'reset'}">${confirmReset ? '真的要撕掉這本、重新選團開始？再按一次' : '撕掉這本重來'}</button>`;
        return { left, right };
    }

    // Demo 錄完 → 錄音室（os_raw_studio.js）：跟 TRI 做一首真的歌、定稿；定過的再進來是重聽
    const Studio = () => win.OS_RAW_STUDIO || window.OS_RAW_STUDIO;
    function openDemo() {
        const S = Studio();
        if (!S) { toast('錄音室還沒準備好'); return; }
        closeSheet();
        const st = R().get(), m = R().team().find(x => x.lead) || R().team()[0];
        S.open({ root, R: R(), member: m, toast, fa, esc, charOf: (x) => Looks.char(x && x.look), fitShoot: (cos, list, step) => Photos.fit(cos, list, step), cardShoot: (cos, title, list, step) => Photos.cards(cos, title, list, step), albumShoot: (cos, title, plan, step) => Photos.album(cos, title, plan, step), cardWrite: (ids, opt) => CardNote.write(ids, opt), fitReady: () => Photos.ready(), photoUrl: (k) => Photos.url(k), faceOf: (x) => x.photo ? Photos.url(x.photo).then(u => u ? `<img src="${esc(u)}" alt="">` : x.look ? Looks.face(x.look, moodExpr(x)) : '') : x.look ? Looks.face(x.look, moodExpr(x)) : '', onClose: () => { if (root) renderAll(); } });   // faceOf：CD 盒旁拍立得的照片，跟課表那排同一套（試鏡照優先）
    }
    function stopTake() { }   // 舊合成音試聽留下的呼叫點；錄音室自己管聲音

    // 出道公演打完的紀錄（12-14）：練習生資料夾的「團的履歷」那一頁（封面不再有公演那列）
    const Team = () => win.OS_RAW_TEAM || window.OS_RAW_TEAM;
    const heShe = () => R().get().team === 'girl' ? '她' : '他';
    // 公演過了、名單公布以後沒上台的人：先看小人走出排練室（不叫模型），想看誰才按「看他怎麼走」演一場（一通）
    function cutScene() {
        const st = R().get(), ids = (st.debut && st.debut.passed && st.debut.out) || [], ppl = st.members.filter(m => ids.includes(m.id));
        if (!root || !ppl.length) return;
        exitOf(ppl, '名單公布了', `${ppl.map(m => m.name).join('、')}這次沒有出道，先留在公司繼續練習。準備新單曲的時候，可以再加進團裡。`,
            `這位練習生剛知道自己沒有進出道名單。${heShe()}沒有離開公司，之後還有加入的機會；這場只寫名單公布以後、${heShe()}走出排練室的這一段。`);
    }
    // 等不了自己走的人（已經不在團員名單裡，資料在 st.gone）
    function leftScene(ppl, then) {
        exitOf(ppl, `${ppl.map(m => m.name).join('、')}離開公司了`, `一直沒等到出道的位置，${ppl.length > 1 ? heShe() + '們' : heShe()}決定去別的地方試試。`,
            '這位練習生一直沒有等到出道的位置，自己決定離開公司。這場寫' + heShe() + '收拾好、離開公司的這一段；之後要去哪裡不要寫死。', { close: '看週報', then });
    }
    function exitOf(ppl, title, note, situation, more) {
        Team().exitScene(root, { title, note, people: ppl, esc, fa, charOf: (m) => Looks.char(m.look), asleep: () => E().wakeForDraw(), still: !FX() || FX().off(),
            btn: (m) => `看${ppl.length > 1 ? m.name : heShe()}怎麼走`, onScene: (m) => exitTheater(m, situation), close: more && more.close, onClose: () => { if (root) renderAll(); if (more && more.then) more.then(); } });
    }
    async function exitTheater(m, situation) {
        const r = R(), st = r.get(), SP = win.OS_SIDE_PLAY || window.OS_SIDE_PLAY, P = m.profile || {};
        if (!SP || !SP.ask) { toast('現在寫不了劇情', 'bad'); return false; }
        toast('正在把這一場寫成劇情…');
        const sys = '把一位素顏企劃練習生的這個時刻寫成一場完整的小劇場（10～20 句）。照' + heShe() + '的個性和講話方式寫，不說教，不替' + heShe() + '把心情說破。經紀人就是看這齣戲的人，劇本裡不替經紀人說話、不替經紀人做決定。\n\n' + (await SP.rules()) + '\n\n' + rawTime();
        const user = [`第 ${st.week} 週，素顏企劃 RAW（維斯頓娛樂底下的${st.team === 'girl' ? '女團' : '男團'}企劃）。${r.teamLine()}`, '這一場：' + situation,
            `主角：${m.name}（${m.age ? m.age + ' 歲，' : ''}${r.roleOf(m)}，個性：${m.trait}${P.tagline ? '，' + P.tagline : ''}）${P.voice ? '；講話：' + P.voice : ''}${P.why ? '；想要的：' + P.why : ''}`,
            `心情 ${m.mood}、對經紀人的信任 ${m.trust != null ? m.trust : 60}`, '出道的人：' + r.team().map(x => x.name).join('、')].join('\n');
        let c = '';
        try { c = SP.content(r.memoPull(await SP.ask([{ role: 'system', content: sys }, { role: 'user', content: user }], Object.assign({}, RAW_ALONE, { task: 'raw_pair', label: '素顏企劃・團員小事件演出來', meta: { keepCodeFences: true } }))).text); }
        catch (e) { console.warn('[RAW 團的事] 劇情沒寫成', e); }
        if (!c) { toast('這次沒寫出來，等等再試一次', 'bad'); return false; }
        return playTheater(m.name, SP.avatars(c, [{ name: m.name, look: lookText(m) }]));
    }
    function openTeam(tab) {
        const body = sheet('練習生資料夾', `${folderTabs('team')}<div class="rawa-debut-rec is-team"><div class="rtm-body" data-r="team"></div></div>`, { wide: true, cls: 'is-obj is-folder' });
        Team().paint(body.querySelector('[data-r="team"]'), { esc, fa, toast, tab: tab || (R().trainees().some(R().wantsOut) ? 'lineup' : 'name'), record: debutRecord(), face: (x) => x.photo ? Photos.url(x.photo).then(v => v ? `<img src="${esc(v)}" alt="" draggable="false">` : '') : '', redraw: (k) => { sfx('slot'); openTeam(k); } });
    }
    function debutRecord() {
        const r = R(), st = r.get(), d = st.debut;
        if (!d) return '';
        const cm = st.members.find(m => m.id === d.center), ng = r.nextGoal ? r.nextGoal() : null;
        const facts = d.old ? '<p class="rawa-note">這場是更早以前打的，只留下「通過」。</p>'
            : `<div class="rawa-sum"><div>哪一週<b>第 ${d.week} 週</b></div><div>三段狀況<b>${d.score}／3 成功</b></div>
<div>公演收入<b class="is-good">+${money(d.money)}</b></div><div>新增粉絲<b>+${(d.fans | 0).toLocaleString()}</b></div></div>
${cm ? `<p class="rawa-note">站中間：${esc(cm.name)}${d.tries > 1 ? `・第 ${d.tries} 次上台才過` : ''}</p>` : d.tries > 1 ? `<p class="rawa-note">第 ${d.tries} 次上台才過</p>` : ''}`;
        return `<h3 class="rawa-debut-h">${fa('fa-crown')}出道公演紀錄</h3><div class="rawa-scene"><small>DEBUT STAGE</small>${d.passed ? esc(Team().name()) + (/[A-Za-z0-9]$/.test(Team().name()) ? ' ' : '') + '正式出道。' : '這場沒過。'}</div>${facts}
${ng ? `<p class="rawa-note">下一步：${esc(ng.text)}</p>` : ''}`;
    }
    // 公演（蓋滿整個窗）
    const showDolls = [];
    function openShow() {
        const r = R(), st = r.get();
        let el = root.querySelector('.rawa-show');
        if (!el) {
            el = document.createElement('div');
            el.className = 'rawa-show';
            el.innerHTML = `<div class="rawa-show-stage" data-r="show-stage"><div class="rawa-show-onair">ON AIR</div><div class="rawa-show-title">${esc(Team().name())}・出道公演</div></div><div class="rawa-show-panel" data-r="show-panel"></div>`;
            root.appendChild(el);
            const tc = Team().color(), stg0 = el.querySelector('.rawa-show-stage');
            if (tc) { stg0.classList.add('has-team'); stg0.style.setProperty('--rtm', tc.hex); }
            buildShowDolls(el.querySelector('[data-r="show-stage"]'), st.showcase ? st.showcase.center : (r.showTeam().some(m => m.id === ui.showCenter) ? ui.showCenter : r.showCenterDefault()));
        }
        const panel = el.querySelector('[data-r="show-panel"]');
        const big = el.querySelector('.rawa-show-big');
        if (big) big.remove();
        const ss = st.showcase;
        if (!ss && !r.showTeam().some(m => m.id === ui.showCenter)) ui.showCenter = r.showCenterDefault();
        placeShowDolls(ss ? ss.center : ui.showCenter);
        if (!ss) {
            const pp = r.showPrep(), sg = (v) => (v > 0 ? '+' : '') + v + '%';
            const prep = `<div class="rawa-show-prep">
<span${pp.song.score == null ? ' class="is-none"' : ''}>${fa('fa-compact-disc')}主打${pp.song.title ? `《${esc(pp.song.title)}》` : ''}${pp.song.score == null ? '還沒評分' : ` ${pp.song.score} 分`}<b>${sg(pp.song.add)}</b></span>
<span${pp.mv.done ? '' : ' class="is-none"'}>${fa('fa-film')}MV ${pp.mv.done ? pp.mv.grade + ' 級' : '還沒拍好'}<b>${sg(pp.mv.add)}</b></span>
<span${pp.cd.done ? '' : ' class="is-none"'}>${fa('fa-record-vinyl')}實體 CD ${pp.cd.done ? `首週 ${pp.cd.sales.toLocaleString()} 張` : '還沒發'}<b>${sg(pp.cd.add)}</b></span>
<span${pp.cos ? '' : ' class="is-none"'}>${fa('fa-shirt')}${pp.cos ? `穿「${esc(pp.cos)}」` : '還沒定裝，穿平常的衣服'}</span>
<button type="button" class="rawa-show-team${Team().named() ? '' : ' is-unset'}" data-act="show-team">${fa('fa-flag')}${Team().named() ? esc(Team().named()) : '還沒取團名'}</button>
<small>每段成功率照上面加減；公演收入和新粉絲 ×${pp.mult}</small></div>`;
            panel.innerHTML = `${prep}<p class="rawa-note">定稿：${st.demo.final === 'stage' ? '舞台版' : '清唱版'}。播出中會碰到三個狀況，每次選一種處理方式。</p>
${st.members.length > 1 ? `<div class="rawa-show-c"><span>誰站中間</span>${r.showTeam().map(m => `<button type="button" class="rawa-show-cbtn${m.id === ui.showCenter ? ' is-on' : ''}" data-show-center="${esc(m.id)}" aria-pressed="${m.id === ui.showCenter}">${esc(m.name)}</button>`).join('')}<button type="button" class="rawa-show-cbtn is-swap" data-act="show-lineup">${fa('fa-people-group')}換上台的人（${r.showTeam().length}／${st.members.length}）</button><small>站中間的人多拿舞台粉，資源帳記一次中心。</small></div>` : ''}
<div class="rawa-row"><button type="button" class="rawa-btn is-dark" data-act="show-close">先不要</button><button type="button" class="rawa-btn is-rose" data-act="show-start">${fa('fa-circle')}開始正式播出</button></div>`;
            return;
        }
        if (ss.step < 3) {
            const sc = r.showScenes()[ss.step];
            panel.innerHTML = `${ss.react ? `<p class="rawa-note">${esc(ss.react)}</p>` : ''}
<div class="rawa-scene"><small>LIVE ${ss.step + 1}／3・${esc(sc.act)}</small>${esc(sc.text)}</div>
<div class="rawa-picks">${[sc.a, sc.b].map((c, i) => `<button type="button" class="rawa-pick" data-show-ch="${i}"><b>${esc(c.label)}</b><small>成功率 ${r.showRate(c.stat)}%</small></button>`).join('')}</div>`;
            return;
        }
        const res = r.showResult();
        el.querySelector('[data-r="show-stage"]').insertAdjacentHTML('beforeend', `<div class="rawa-show-big">${res.passed ? '通過' : '留級'}</div>`);
        panel.innerHTML = `<p class="rawa-note">${res.passed ? '正式出道！之後每週照粉絲數拿版稅，品牌大案也會找上門。' : '差一點，回排練室再磨兩週。'}${r.rivalAtShow(res.passed) ? `<br>${esc(r.rivalAtShow(res.passed))}` : ''}</p>
<div class="rawa-sum"><div>公演收入<b class="is-good">+${money(res.money)}</b></div><div>新增粉絲<b>+${res.fans}</b></div></div>
${res.mult !== 1 ? `<p class="rawa-note">主打、MV、CD 的加成 ×${res.mult}</p>` : ''}
<div class="rawa-row"><button type="button" class="rawa-btn is-gold" data-act="show-finish">${fa('fa-house')}回到公司</button></div>`;
    }
    // 公演台上的小人穿定裝（12-11）：同一張舞台裝卡、每人照 OS_RAW.costumeOf 配自己那套（中心位最亮），跟 MV 同一套換法（衣櫥 restyle）；
    //   挑中心位會換人穿哪套，所以換中心就整排重做；做出來的角色收在 showMade，關掉公演一起 dispose
    const showMade = [];
    function dressedChar(m, centerId) {
        const r = R(), cos = r.costumeOf ? r.costumeOf(m.id, centerId) : null, base = Looks.char(m.look);
        if (!cos) return base;
        const E = win.LobbyEmber || window.LobbyEmber;
        return Promise.resolve(base).then(async (b) => {
            if (!b || !b.pack || !E || !E.packChar || !E.queued) return b;
            const nc = await E.packChar(b.pack, (b.spec && b.spec.skin) || null);
            if (!nc) return b;
            await E.queued(() => nc.restyle(cos));
            showMade.push(nc);
            return nc;
        }).catch(e => { console.warn('[RAW 公演] 舞台裝沒換成', e); return base; });
    }
    function showDispose() { showDolls.length = 0; showMade.splice(0).forEach(c => { try { c.dispose(); } catch (e) {} }); }
    function buildShowDolls(stage, centerId) {
        const st = R().get();
        stage.querySelectorAll('.rawa-doll').forEach(x => x.remove());
        showDispose();
        const cast = R().showTeam().slice().sort((a, b) => (b.vocal + b.dance + b.charm) - (a.vocal + a.dance + a.charm)).slice(0, 7);
        if (centerId && !cast.some(m => m.id === centerId)) { const cm = st.members.find(m => m.id === centerId); if (cm) cast.splice(cast.length - 1, 1, cm); }
        stage.style.setProperty('--n', String(Math.max(1, cast.length)));   // CSS 照人數算小人多大
        const tok = (buildShowDolls.tok = (buildShowDolls.tok || 0) + 1);
        cast.forEach((m) => {
            const d = document.createElement('div');
            d.className = 'rawa-doll is-small';
            d.innerHTML = `<div class="rawa-doll-fallback">${esc(m.name.slice(-1))}</div>`;
            stage.appendChild(d);
            const slot = { el: d, c: null, m };
            showDolls.push(slot);
            Promise.resolve(dressedChar(m, centerId)).then(c => { if (tok === buildShowDolls.tok) slot.c = c; });
        });
        placeShowDolls(centerId);
    }
    // 公演的小人：站中間那位排正中，其他人照原本順序排兩邊
    function placeShowDolls(centerId) {
        const n = showDolls.length;
        if (!n) return;
        const others = showDolls.filter(s => s.m.id !== centerId), mid = showDolls.find(s => s.m.id === centerId);
        const order = mid ? others.slice(0, Math.floor((n - 1) / 2)).concat([mid], others.slice(Math.floor((n - 1) / 2))) : showDolls.slice();
        order.forEach((s, i) => { s.el.style.left = (n === 1 ? 50 : 14 + i * (72 / (n - 1))) + '%'; s.el.style.bottom = s === mid ? '17%' : (i % 2 ? '8%' : '12%'); s.el.classList.toggle('is-center', s === mid); });
    }
    function drawShow(t) {
        showDolls.forEach(s => {
            if (!s.c || !s.el.isConnected || E().wakeForDraw()) return;
            let svg = '';
            try { svg = s.c.frame({ view: 'front', t: t + s.el.offsetLeft / 300, motion: 'mic', expr: 'beam' }); } catch (e) { return; }
            const fb = s.el.querySelector('.rawa-doll-fallback'); if (fb) fb.remove();
            const old = s.el.querySelector(':scope > svg');
            if (old) old.outerHTML = svg; else s.el.insertAdjacentHTML('afterbegin', svg);
        });
    }

    // ── 事件
    // 封面六顆入口：課表、監控換整頁（左上的房子回封面）；其他照舊開單子，蓋在封面上
    // 換整頁一律網點擦拭＋視差（現在這頁退後、三層掃過蓋滿、換頁、開孔露出新的一頁）：
    //   選團→封面、封面↔課表／監控／錄音室／公演、回封面、公演收掉、重來；小窗、換房間（錄影機切鏡）、照片飛不走這裡
    function curPage() {
        if (!root) return null;
        return root.querySelector('.rawa-show') || root.querySelector('.rsd') || root.querySelector('.rawa-start') || root.querySelector(ui.home ? '[data-r="home"]' : '[data-r="body"]');
    }
    function pageGo(swap, from) {
        const fx = FX();
        if (!fx || !root) { swap(); return; }
        fx.cover(root, swap, { from: from === undefined ? curPage() : from });
    }
    const bigGo = (open) => pageGo(open);
    function homeGo(k) {
        if (k === 'sched' || k === 'watch') {
            pageGo(() => { ui.home = false; ui.room = k === 'watch'; ui.quoteHold = false; renderAll(); });
            return;
        }
        if (ui.running) { toast('這週跑完再來'); return; }
        if (k === 'show') {   // 封面下方那顆入口：能開（或演到一半）才出現；還差什麼由封面左下那句講
            if (R().showReady() || R().get().showcase) bigGo(openShow);
            else toast(showNeedText() || '現在沒有公演可以開');
        }
        else if (k === 'out') goOutMap();
        else if (k === 'forum') { const rep = R().get().lastReport; if (rep) ui.seenReport = rep.week; openLaptop(rep ? 'report' : undefined); Home.render(); }
        else if (k === 'files') { sfx('folder'); openFolder(); }
        else if (k === 'demo') {
            const d = R().get().demo;   // 月考過了就能進錄音室寫歌；寫好的歌排進課表「錄 Demo」錄
            if (d.unlocked || d.finished) bigGo(openDemo);
            else toast('月考通過之後，錄音室才會開');
        }
    }
    function onClick(e) {
        const t = e.target;
        const r = R();
        const team = t.closest('[data-team]');
        if (team) { pickTeam(team.dataset.team); return; }   // 開局主唱是固定的人，資料不叫模型寫
        const hm = t.closest('[data-home]');
        if (hm) { homeGo(hm.dataset.home); return; }
        const pk = t.closest('[data-proj-kind]');
        if (pk) { ui.projKind = pk.dataset.projKind; openProj(); return; }
        const pm = t.closest('[data-proj-m]');
        if (pm) { const id = pm.dataset.projM; ui.projPick = ui.projPick.includes(id) ? ui.projPick.filter(x => x !== id) : ui.projPick.concat(id); openProj(); return; }
        const scb = t.closest('[data-show-center]');
        if (scb) { ui.showCenter = scb.dataset.showCenter; const stg = root.querySelector('.rawa-show [data-r="show-stage"]'); if (stg && !R().get().showcase) buildShowDolls(stg, ui.showCenter); openShow(); return; }   // 換中心＝換誰穿最亮那套，整排重做
        const cc = t.closest('[data-circle]');
        if (cc) { ui.circle = cc.dataset.circle; openLaptop('circle'); return; }
        if (t.closest('[data-cc-refresh]')) { Circle.refresh('manual'); return; }
        if (t.closest('[data-cc-auto]')) { const T = Circle.trig(); if (T) { T.setCfg({ mode: T.cfg().mode === 'auto' ? 'manual' : 'auto' }, '素顏企劃星圈自動刷新'); openLaptop('circle'); } return; }
        const face = t.closest('[data-face]');
        if (face) { ui.sel = face.dataset.face; if (ui.pick && !R().trayBlocks().some(b => b.id === ui.pick)) ui.pick = null; renderAll(); return; }
        if (planClick(t)) return;
        const pkb = t.closest('[data-pick]');
        if (pkb && !ui.running && !pkb.disabled) { const id = pkb.dataset.pick, ps = planPicks(); ui.picks = ps.includes(id) ? ps.filter(x => x !== id) : ps.concat(id).slice(0, R().planJobMax('self')); renderBoard(); return; }
        const br = t.closest('[data-brush]');
        if (br && !ui.running) { ui.brush = br.dataset.brush; renderBoard(); return; }
        const dr = t.closest('[data-dorm]');
        if (dr) { closeSheet(); if (dr.dataset.dorm === ui.dormRoom) return; camGo(() => { ui.dormRoom = dr.dataset.dorm; renderAll(); }); return; }   // 宿舍分頁鈕、右門的選房間單子
        const pl = t.closest('[data-place]');
        if (pl) { if (pl.dataset.place === ui.place) return; camGo(() => { ui.place = pl.dataset.place; renderCam(); syncDolls(); }); return; }
        const bkt = t.closest('[data-bk-tab]');
        if (bkt) { openBook(bkt.dataset.bkTab); return; }
        if (t.closest('[data-bk-back]')) { openBook(null, { detail: false }); return; }
        const jo = t.closest('[data-job-open]');
        if (jo) {
            if (!ui.room) { ui.openJob = jo.dataset.jobOpen; openBook('jobs', { detail: true }); return; }   // 筆記本：點哪張右頁就換那張（不收合）
            ui.openJob = ui.openJob === jo.dataset.jobOpen ? null : jo.dataset.jobOpen; openJobs(); return;
        }
        const jt = t.closest('[data-job-take]');
        if (jt) { afterWin(r.acceptJob(jt.dataset.jobTake)); return; }
        const ja = t.closest('[data-job-aud]');
        if (ja) { afterWin(r.audition(ja.dataset.jobAud, cur().id, ja.dataset.style)); return; }
        const jp = t.closest('[data-job-push]');
        if (jp) { afterWin(r.pushIn(jp.dataset.jobPush, cur().id)); return; }
        const gc = t.closest('[data-grid]');
        if (gc) { r.beginEdit(); r.paint(gc.dataset.grid, +gc.dataset.day, ui.brush); sfx('slot'); openAll(); return; }
        const tier = t.closest('[data-tier]');
        if (tier) { if (r.scoutRoll(tier.dataset.tier)) { sfx('instax'); const pool = (r.get().scoutPool || []).slice(); writePeople(pool, tier.dataset.tier).then(() => Looks.assign()).then(() => { if (root && root.querySelector('[data-cand-photo]')) openScout(); }); openScout(); } return; }
        const spb = t.closest('[data-sign-p]');
        if (spb) { const m = r.signPerson(spb.dataset.signP); if (m) { sfx('stamp'); sfx('sign', { at: .3 }); toast(`${m.name}簽下來了`, 'good'); ui.sel = m.id; Hairs.make && m.app && Hairs.make(m.id); closeSheet(); renderAll(); } return; }
        const rpb = t.closest('[data-replay-p]');
        if (rpb) { const pp = r.personById(rpb.dataset.replayP); closeSheet(); pendingCard = null; playScene(pp).then(ok => { if (!ok) toast('劇情畫面打不開', 'bad'); }); return; }
        const hpb = t.closest('[data-hire-p]');
        if (hpb) { if (r.hireHelper(hpb.dataset.hireP)) toast('答應來幫忙了', 'good'); openPerson(hpb.dataset.hireP); return; }
        const mtb = t.closest('[data-meet]');
        if (mtb) { if (r.addMeet(mtb.dataset.meet)) toast('約好了，課表的待排區多一塊', 'good'); openPerson(mtb.dataset.meet); return; }
        const fl = t.closest('[data-file]');
        if (fl) { sfx('folder'); openFolder(fl.dataset.file); return; }
        const rl = t.closest('[data-release-id]');
        if (rl) { if (!rl.dataset.sure) { rl.dataset.sure = '1'; rl.textContent = '確定解約？'; rl.classList.add('is-sure'); return; } const m = r.get().members.find(x => x.id === rl.dataset.releaseId); if (m && r.release(m.id)) { toast(`和${m.name}解約了`); if (ui.sel === m.id) ui.sel = null; openLedger(false); } return; }
        const ps = t.closest('[data-person]');
        if (ps) { openPerson(ps.dataset.person); return; }
        const fwt = t.closest('[data-file-watch]');
        if (fwt) { watchMember(fwt.dataset.fileWatch); return; }
        const fs = t.closest('[data-file-sched]');
        if (fs) { const go = () => { ui.sel = fs.dataset.fileSched; ui.home = false; ui.room = false; closeSheet(); renderAll(); }; if (ui.home) pageGo(go); else go(); return; }   // 從封面的資料夾按：換到課表那一頁
        const hmk = t.closest('[data-hair-make]');
        if (hmk) { closeSheet(); Hairs.make(hmk.dataset.hairMake, true); return; }
        const hed = t.closest('[data-hair-edit]');
        if (hed) { Hairs.show(hed.dataset.hairEdit, true); return; }
        const pf = t.closest('[data-profile]');
        if (pf) { openProfile(pf.dataset.profile); return; }
        const sg = t.closest('[data-sign]');
        if (sg) { const c = (r.get().scoutPool || []).find(x => x.id === sg.dataset.sign); if (r.sign(sg.dataset.sign)) { sfx('stamp'); sfx('sign', { at: .3 }); toast(`簽下${c ? c.name : ''}`, 'good'); if (c) Hairs.make(c.id); } openScout(); return; }
        const sc = t.closest('[data-show-ch]');
        if (sc) { const ok = r.showChoose(+sc.dataset.showCh); sfx(ok ? 'up' : 'down'); toast(ok ? '成功！' : '有點小瑕疵', ok ? 'good' : 'bad'); openShow(); return; }
        const xb = t.closest('[data-xtool]');
        if (xb) { const x = extraTools[+xb.dataset.xtool]; if (x) { try { x.run(toolApi()); } catch (err) { console.warn('[RAW] 掛上來的按鈕出錯', err); } } return; }
        const act = t.closest('[data-act]');
        if (!act || act.disabled) return;
        switch (act.dataset.act) {
            case 'sheet-close': closeSheet(); break;
            case 'later-play': closeSheet(); Later.playNext(); break;
            case 'plot-play': closeSheet(); Plot.play(); break;
            case 'home': {
                const S = Studio();
                if (S && S.busy()) {
                    const A = win.AUI || window.AUI;
                    if (A && A.confirm) { A.confirm('歌還在錄。現在離開，這首就不要了（已經付出去的不會退）。', { title: '離開錄音室' }).then(ok => { if (ok) pageGo(() => { S.close(); closeSheet(); ui.home = true; renderAll(); }); }); break; }
                }
                const back = () => { if (S) S.close(); closeSheet(); ui.home = true; renderAll(); };
                if (!ui.home || root.querySelector('.rsd')) pageGo(back); else back();   // 已經在封面（只是關窗）就不擦
                break;
            }
            case 'close-game': close(); break;
            case 'go': runWeek(); break;
            case 'plan-go': { const res = planApply(); if (res.short.length) { ui.manual = true; renderAll(); toast(`《${res.short[0].title}》排不下，在手排課表自己放`); break; } runWeek(); break; }
            case 'plan-manual': planApply(); ui.manual = true; renderAll(); break;
            case 'plan-back': ui.manual = false; renderAll(); break;
            case 'red-no': { const msg = r.refuseRed(); if (msg) toast(msg, 'good'); ui.picks = (ui.picks || []).filter(id => r.get().boardJobs.some(j => j.uid === id)); renderBoard(); break; }
            case 'skip': ui.skip = true; ui.paused = false; break;
            case 'pause': ui.paused = !ui.paused; renderBoard(); break;
            case 'fold': ui.room = true; renderAll(); break;
            case 'all': openAll(); break;
            case 'rel': openRel(); break;
            case 'team': sfx('folder'); openTeam(); break;
            case 'debut': sfx('folder'); openTeam('record'); break;
            case 'show-team': case 'show-lineup': pageGo(() => { const s = root.querySelector('.rawa-show'); if (s) { showDispose(); s.remove(); } openTeam(act.dataset.act === 'show-lineup' ? 'lineup' : 'name'); }); break;
            case 'sched': ui.book = null; renderAll(); break;
            case 'jobs': ui.openJob = null; openJobs(); break;
            case 'stay': openTeam('lineup'); break;
            case 'weekdays': { const m = cur(); if (m) { if (r.applyWeekdays(m.id, ui.brush)) { sfx('slot'); toast('週一到週五排好了，週六和通告格沒動'); } else toast('企劃只排一天，點一個日期就好'); } break; }
            case 'proj': ui.projKind = ui.projKind || 'live'; ui.projPick = cur() ? [cur().id] : []; openProj(); break;
            case 'proj-ok': {
                const p = r.makeProject(ui.projKind, ui.projPick);
                if (p) { sfx('stamp'); closeSheet(); ui.book = null; renderAll(); toast(`${p.name}放進待排區了：拖到一天，參加的人那天會一起排上`, 'good'); }
                break;
            }
            case 'undo': if (r.undo()) { sfx('tap'); toast('復原了一步'); } break;
            case 'out': goOutMap(); break;
            case 'contacts': openContacts(); break;
            case 'laptop': { const rep = r.get().lastReport; if (rep) ui.seenReport = rep.week; openLaptop(rep && ui.home ? 'report' : undefined); Home.render(); break; }
            case 'files': sfx('folder'); openFolder(); break;
            case 'report': if (r.get().lastReport) openLaptop('report'); break;
            case 'circle': openLaptop('circle'); break;
            case 'forum': openLaptop('forum'); break;   // 筆電裡的分頁：'laptop' 是封面那顆，有週報會直接翻到週報，分頁不能共用它
            case 'scout': openScout(); break;
            case 'shoot': sfx('shutter'); shootPhotos(); break;
            case 'ledger': openLedger(false); break;
            case 'reset': openLedger(true); break;
            case 'restart': sheet('重來', `<p class="rawa-note">清空這一局，回到選男團、女團。</p>
<div class="rawa-row"><button type="button" class="rawa-btn is-dark" data-act="reset-yes">確定重來</button></div>`); break;
            case 'reset-yes': closeSheet(); pageGo(() => { r.reset(); ui.sel = null; dolls.forEach(d => d.el.remove()); dolls.clear(); if (office) { office.destroy(); office = null; } ui.room = true; ui.place = 'office'; ui.home = true; renderAll(); }); break;
            case 'release': { const m = cur(); if (m && r.release(m.id)) { toast(`和${m.name}解約了`); ui.sel = null; closeSheet(); } break; }
            case 'show': openShow(); break;
            case 'show-start': { r.showStart(ui.showCenter); openShow(); const el = root.querySelector('.rawa-show'); if (el && FX() && !FX().off()) FX().spot(el, { onHit: (j) => { const h = sfx('scream'); if (h) j.snd.push(h); } }); else sfx('scream'); break; }   // 舞台被照亮那一格觀眾才叫、點一下跳完跟著收；演出動畫關掉＝公演開始那一下直接叫
            case 'show-close': { const el = root.querySelector('.rawa-show'); pageGo(() => { if (el) el.remove(); showDispose(); }, el); break; }
            case 'show-finish': { r.showFinish(); sfx('cheer'); const el = root.querySelector('.rawa-show'); pageGo(() => { if (el) el.remove(); showDispose(); renderAll(); cutScene(); }, el); break; }
        }
    }
    // 連刷：按下去那一格開始，拖過的格子都刷；放開算一筆（復原一次回到按下去之前）
    function dayAt(x, y) { const el = document.elementFromPoint(x, y); return el && el.closest ? el.closest('.rawa-day[data-day]') : null; }
    function blockOwner(id) {
        const b = R().trayBlocks().find(x => x.id === id);
        return b && b.who && b.who.length && !b.who.includes(ui.sel) ? b.who[0] : null;
    }
    // 這塊方塊能不能放到這個人：有指定是誰的（成員請求）只能放那個人
    function blockFor(id, mid) { const b = R().trayBlocks().find(x => x.id === id); return !b || !b.who || !b.who.length || b.who.includes(mid); }
    function onDown(e) {
        if (ui.running || !e.target.closest) return;
        const blk = e.target.closest('[data-block]');
        const cell0 = e.target.closest('.rawa-day[data-day]');
        if (cell0 && cell0.dataset.mid && cell0.dataset.mid !== ui.sel) {
            if (ui.pick && !blockFor(ui.pick, cell0.dataset.mid)) { toast('這塊只能排給提出的人', 'bad'); return; }
            ui.sel = cell0.dataset.mid;
        }
        const m0 = cur();
        if (blk && !blk.disabled) {
            e.preventDefault();
            ui.drag = { id: blk.dataset.block, from: 'tray', x0: e.clientX, y0: e.clientY, moved: false, over: null, label: blk.querySelector('.rawa-blk-t').textContent, kind: [...blk.classList].find(c => c.indexOf('k-') === 0) };
            return;
        }
        if (cell0 && m0 && !cell0.disabled && R().isBlock(m0.sched[+cell0.dataset.day]) && !ui.pick) {
            e.preventDefault();
            ui.drag = { id: m0.sched[+cell0.dataset.day], from: 'cell', day: +cell0.dataset.day, x0: e.clientX, y0: e.clientY, moved: false, over: null, label: R().slotInfo(m0.sched[+cell0.dataset.day]).name, kind: 'k-' + R().slotInfo(m0.sched[+cell0.dataset.day]).kind };
            return;
        }
        if (cell0 && m0 && ui.pick && !cell0.disabled) {
            e.preventDefault();
            const d = +cell0.dataset.day;
            if (R().placeBlock(ui.pick, m0.id, d)) { sfx('slot'); ui.pick = null; renderBoard(); }
            else toast('這一天放不下（要連著幾天、不能跨到週日、不能壓到別的方塊）', 'bad');
            return;
        }
        const cell = cell0;
        if (!cell || cell.disabled) return;
        const m = m0;
        if (!m) return;
        if (R().isBlock(m.sched[+cell.dataset.day])) { toast('這格排了方塊，先拖回待排區再換課'); return; }
        e.preventDefault();
        R().beginEdit();
        ui.painting = true;
        R().paint(m.id, +cell.dataset.day, ui.brush);
        sfx('slot');
    }
    function onMove(e) {
        if (ui.drag && root) { dragMove(e); return; }
        if (!ui.painting || !root) return;
        const cell = dayAt(e.clientX, e.clientY);
        const m = cur();
        if (cell && m && (!cell.dataset.mid || cell.dataset.mid === m.id)) R().paint(m.id, +cell.dataset.day, ui.brush);
    }
    function dragMove(e) {
        const g = ui.drag;
        if (!g.moved) {
            if (Math.hypot(e.clientX - g.x0, e.clientY - g.y0) < 6) return;
            g.moved = true;
            ui.pick = null;
            if (g.from === 'cell') { const m = cur(); if (m) R().unplace(m.id, g.day); }   // 拖起來那一刻就回到待排區，放到哪算哪
            const own = blockOwner(g.id);
            if (own) { ui.sel = own; renderAll(); }
            const gh = document.createElement('div');
            gh.className = 'rawa-ghost ' + (g.kind || '');
            gh.textContent = g.label;
            root.appendChild(gh);
            g.ghost = gh;
        }
        const rr = root.getBoundingClientRect();
        g.ghost.style.left = (e.clientX - rr.left) + 'px';
        g.ghost.style.top = (e.clientY - rr.top) + 'px';
        const cell = dayAt(e.clientX, e.clientY);
        if (cell && cell.dataset.mid && cell.dataset.mid !== ui.sel && blockFor(g.id, cell.dataset.mid)) { ui.sel = cell.dataset.mid; g.over = null; }
        const over = cell && (!cell.dataset.mid || cell.dataset.mid === ui.sel) ? +cell.dataset.day : null;
        if (over !== g.over) { g.over = over; renderBoard(); }
    }
    function onUp(e) {
        ui.painting = false;
        const g = ui.drag;
        if (!g) return;
        ui.drag = null;
        if (g.ghost) g.ghost.remove();
        if (!root) return;
        const m = cur();
        if (!g.moved) {
            if (g.from === 'tray') {
                ui.pick = ui.pick === g.id ? null : g.id;
                const own = ui.pick && blockOwner(g.id);
                if (own) { ui.sel = own; renderAll(); return; }
                if (ui.pick && m && ![0, 1, 2, 3, 4, 5].some(d => R().canPlace(g.id, m.id, d))) toast(`${m.name}這週排不下這塊，先把擋到的方塊拖回來`, 'bad');
            }
            renderBoard();
            return;
        }
        const cell = e && dayAt(e.clientX, e.clientY);
        if (cell && m && (!cell.dataset.mid || cell.dataset.mid === m.id)) {
            if (!R().placeBlock(g.id, m.id, +cell.dataset.day)) { toast('這一天放不下（要連著幾天、不能跨到週日、不能壓到別的方塊）', 'bad'); renderBoard(); }
        } else renderBoard();
    }

    // ── 進出
    async function setupLooks() {
        const rt = await Looks.init();
        if (!rt || !root) return;
        await Hairs.loadAll();
        if (!root) return;
        try { await Photos.heal(); } catch (e) { console.warn('[RAW] 補試鏡照沒成', e); }
        if (!root) return;
        if (await Looks.assign()) renderAll();
        dolls.forEach(d => { d.look = null; });
        renderAll();
    }
    function stop() {
        clearInterval(timer); timer = 0;
        if (offEmit) { offEmit(); offEmit = null; }
        document.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerup', onUp);
        document.removeEventListener('pointercancel', onUp);
        stopTake();
        { const S = Studio(); if (S) S.close(); }
        { const B = win.OS_RAW_BGM || window.OS_RAW_BGM; if (B) B.stop(); }
        Home.still();
        dolls.clear(); showDispose();
        if (office) { office.destroy(); office = null; }
        root = null;
        ui.home = true;   // 下次打開（包括演完劇情回來）先到封面
        ui.running = false;
        ui.picking = '';
    }
    function close() {
        const r = root;
        stop();
        if (win.PhoneSystem && typeof win.PhoneSystem.goHome === 'function') win.PhoneSystem.goHome();
        else if (r && r.parentNode) r.parentNode.removeChild(r);
    }
    // 世界書裡現成的人（規則層 FIXED）：從酒館的世界書讀他那張卡交給規則層；感情線那段剪掉（這裡只碰得到人，不談戀愛）。
    //   讀不到（網頁版沒有酒館世界書、沒掛那本）就不給，規則層就不會讓他出現
    let loreTried = false;
    async function loadFixedLore() {
        if (loreTried) return;
        loreTried = true;
        const TH = win.TavernHelper || window.TavernHelper || win.AureliaAPI || window.AureliaAPI;
        if (!TH || !TH.getLorebookEntries) return;
        const books = {};
        for (const [key, f] of Object.entries(R().FIXED || {})) {
            try {
                if (!books[f.book]) books[f.book] = (await TH.getLorebookEntries(f.book)) || [];
                const e = books[f.book].find(x => x && x.content && (String(x.comment || '').indexOf(f.name) >= 0 || String(x.content).indexOf('角色卡：' + f.name) === 0));
                if (!e) continue;
                let txt = String(e.content);
                const cut = txt.search(/（[^）\n]*感情線|感情線[:：]|暗戀/);
                if (cut > 0) txt = txt.slice(0, cut);
                txt = txt.split('\n').filter(l => !/暗戀|戀人|曖昧|感情線|CP/.test(l)).join('\n').trim();
                if (txt.length > 40) R().setFixedLore(key, txt.slice(0, 2400));
            } catch (err) { console.warn('[RAW] 讀世界書的人物沒讀到', f.name, err); }
        }
    }
    async function enter() {
        const id = await R().currentId();
        if (id) return id;
        if (await win.OS_LINES.rawEntry()) return R().currentId();
        return '';
    }
    let shownId = '';
    async function launch(container, id) {
        if (!id) id = await enter();
        if (!id || id !== win.OS_STORY_TOOLS.getChatId()) return;
        loadFixedLore();
        if (root) stop();
        root = document.createElement('div');
        root.className = 'rawa';
        container.innerHTML = '';
        container.appendChild(root);
        { const B = win.OS_RAW_BGM || window.OS_RAW_BGM; if (B) B.start(root); }   // 自己的背景音樂（大廳那首開遊戲時已經停了）
        { const S = win.OS_RAW_SFX || window.OS_RAW_SFX; if (S) S.prime(root); }   // 音效：點第一下才建音訊、開始抓錄好的檔（iOS 要點過才出聲）
        root.innerHTML = '<div class="rawa-loading">讀取存檔…</div>';
        const mounted = root;
        if (!await R().load() || mounted !== root || R().owner !== id) return;
        if (shownId !== id) {
            shownId = id;
            ui.planWeek = ui.sel = ui.pick = ui.openJob = null;
            ui.manual = false;
            pendingCard = pendingOut = null;
            Later.list.length = 0;
            Later.chain = false;
        }
        shell();
        offEmit = R().on(() => { if (root && !ui.painting) renderAll(); else if (root) { renderBoard(); } });
        renderAll();
        timer = setInterval(() => { tick(); if (showDolls.length) drawShow(performance.now() / 1000); }, 50);
        setupLooks();
        if (pendingCard) { const pp = R().personById(pendingCard); pendingCard = null; if (pp) cardSheet(pp); }
        if (pendingOut) { const id = pendingOut; pendingOut = null; runOut(id); }
        else if (Later.chain) { Later.chain = false; if (Later.list.length) setTimeout(() => { if (root && !ui.running) Later.playNext(); }, 700); }   // 剛演完一場、還有排著的就接著演
    }

    win.OS_RAW_UI = { launch, enter, close, addTool, _hairs: Hairs, _looks: Looks, _setManual: (v) => { ui.manual = !!v; if (root) renderAll(); } };   // _setManual：測試直接排好課表時，跳過週一方針那層   // _hairs、_looks：測試用（讀檔時舊格式的修整怎麼換、眼睛那格）
    window.OS_RAW_UI = win.OS_RAW_UI;
})();
