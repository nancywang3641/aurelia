// ----------------------------------------------------------------
// place_view.js — 奧瑞亞預設城市的場所平面圖（正俯視、整層看得到、人用頭像）
// 圖稿在 os_phone/map/places/<批>.js（產生的檔），點進那個場所才載那一支；這支只管載圖、擺人、點人看資訊。
//   MAP_PLACE_VIEW.has(sceneId)
//   MAP_PLACE_VIEW.mount(host, { id, minute, people, finds, intro, onTalk(idx) })：host 換成 .amp（.amp-tabs／.amp-floor／.amp-info）
// 圖做成 <img>：SVG 裡的漸層、濾鏡 id 跟大地圖不會撞名，陰影也只算一次。
// 在場的人從外面給（排程、探索此地）；圖稿自帶的只有路人和座位座標。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const SCRIPT = (document.currentScript && document.currentScript.src) || '';
    const BASE = SCRIPT ? SCRIPT.replace(/[?#].*$/, '').replace(/place_view\.js$/, 'places/') : 'os_phone/map/places/';
    const QS = SCRIPT.indexOf('?') >= 0 ? SCRIPT.slice(SCRIPT.indexOf('?')) : '';
    const W = 820, H = 634, MAX = 9;   // 圖稿的畫布；畫面上最多幾顆頭像（真的在場的人不受這個限制）
    const FILE = {};
    const reg = (f, ids) => ids.split(' ').forEach(id => { FILE[id] = f; });
    reg('public', 'A_Lumen_Loop B_Decibel_Ruins B_B_Street_24 E_Crimson_Cellar E_Tin_Garage F_Dock_Canteen');
    reg('b', 'B_LUXA_DOME B_NOVA_Mall B_Graffiti_Buildings B_Night_Market B_Nocturne_Arena B_Nocturne_Police B_Residential_Zone');
    reg('c', 'C_Civic_Hall C_Horizon_Medical C_Central_Library C_Light_Square C_Daily_Market C_Council_Hall C_Education_District C_Residential_Zone');
    reg('d', 'D_Vigil_Spire D_Black_Obsidian D_Sky_Dome_Port D_Platinum_Promenade D_Diamond_Marina D_Noble_Social_Club D_Ivory_High_School');
    reg('e', 'E_Wreckspire E_Shadow_Furnace E_Glitch_Dome E_Null_Sanctuary E_Pulse_Street E_Silent_Haven E_Tin_City E_Mod_Workshop');
    reg('f', 'F_Container_Dock F_Aether_Towers F_Harbor_Loft');
    reg('g', 'G_Silver_Tier G_Gold_Tier G_Diamond_VIP G_Sky_Palace_Hotel G_Entertainment_Hub G_Underground_Ring');

    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
    const has = id => !!FILE[id];

    // 一支只插一次；載不到的下次再試
    const got = {};
    function load(id) {
        const f = FILE[id];
        if (!f) return Promise.reject(new Error('沒有這個場所的圖'));
        return (got[f] || (got[f] = new Promise((ok, no) => {
            const s = document.createElement('script');
            s.src = BASE + f + '.js' + QS;
            s.onload = ok;
            s.onerror = () => { got[f] = null; s.remove(); no(new Error('載不到 ' + f)); };
            document.head.appendChild(s);
        }))).then(() => win.MAP_PLACES[id]);
    }

    // 兩張時段圖（一亮一暗）挑哪張：白天只用亮的、夜裡只用暗的，跟大地圖的「白天／夜晚」（19～4 點）對得上；
    //   清晨、傍晚，或兩張都是夜裡的場所，才看哪張的時間離現在近（跨午夜也算）
    const isDay = m => m >= 360 && m < 1020, isNight = m => m >= 1140 || m < 240;
    function pickTime(times, minute) {
        const far = k => { const d = Math.abs(times[k].at - minute) % 1440; return Math.min(d, 1440 - d); };
        const dark = isDay(times[1].at) && !isDay(times[0].at) ? 0 : 1;   // 清晨開門的場所，第一張才是暗的
        const fits = k => isDay(minute) ? k !== dark || isDay(times[k].at) : isNight(minute) ? k === dark || isNight(times[k].at) : true;
        if (fits(0) !== fits(1)) return fits(1) ? 1 : 0;
        return far(1) < far(0) ? 1 : 0;
    }

    const STYLE = ['.evening{opacity:0}', '.dayOnly{display:none}#light{opacity:.1}.gleam{opacity:.25}'];
    const urls = new Map();   // 圖留最近 4 張：在分頁、上一個場所之間來回不用重畫
    function picture(id, vi, view, t, small) {
        const key = [id, vi, t, small ? 1 : 0].join('|');
        if (urls.has(key)) { const u = urls.get(key); urls.delete(key); urls.set(key, u); return u; }
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W * 2 + '" height="' + H * 2 + '" viewBox="0 0 ' + W + ' ' + H + '"><style>' + STYLE[t] +
            (small ? '.sign{transform:scale(1.3)}' : '') + '</style>' + view.art() + '</svg>';
        const u = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
        urls.set(key, u);
        while (urls.size > 4) { const k = urls.keys().next().value; URL.revokeObjectURL(urls.get(k)); urls.delete(k); }
        return u;
    }

    const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 66;
    const hash = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.codePointAt(0)) >>> 0; return h; };

    // 誰坐哪：真的在場的人先坐圖稿留給常客的座位，再坐另一個時段的座位和路人位；剩下的位子給路人
    function seatAll(view, t, people) {
        const now = view.times[t], other = view.times[1 - t];
        const spots = [], add = p => { if (!spots.some(q => near(p, q))) spots.push([p[0], p[1]]); };
        now.seats.forEach(add); other.seats.forEach(add); other.pass.forEach(add); now.pass.forEach(add);
        const order = people.map((p, i) => i).sort((a, b) => hash(people[a].name) - hash(people[b].name));   // 照名字排：重畫不會換位子
        const at = {}, used = [];
        order.forEach((i, k) => {
            const p = spots[k] || [90 + (hash(people[i].name) % 640), 90 + (hash(people[i].name + 'y') % 450)];
            at[i] = p; used.push(p);
        });
        const pass = now.pass.filter(p => !used.some(q => near(p, q))).slice(0, Math.max(0, MAX - people.length));
        // 沒幾個人的時候，從另一個時段借幾位路人補到四個；句子裡帶時間的不借，免得白天有人在說宵夜
        const lend = other.pass.filter(p => !/[夜晚早晨]|開市|收攤|打烊|散場|換班/.test(p[3] + p[4]));
        while (people.length + pass.length < 4 && lend.length) {
            const p = lend.shift();
            if (!used.concat(pass).some(q => near(p, q))) pass.push(p);
        }
        const taken = used.concat(pass);
        return { at, pass, free: spots.filter(p => !taken.some(q => near(p, q))), taken };
    }

    // 沒有頭像的人：圈裡寫名字（外國名取姓氏前那段，最多四個字）
    function tag(name) {
        const s = [...String(name).split(/[·・\s]/)[0]].slice(0, 4);
        return '<b' + (s.length > 3 ? ' class="is-4"' : s.length > 2 ? ' class="is-3"' : '') + '>' + esc(s.join('')) + '</b>';
    }

    async function faces(root, names) {
        const T = win.OS_STORY_THREADS || window.OS_STORY_THREADS;
        if (!T || typeof T.headsOf !== 'function' || !names.length) return;
        let heads = {};
        try { heads = (await T.headsOf(names)) || {}; } catch (e) { return; }
        root.querySelectorAll('[data-who]').forEach(b => {
            const h = heads[b.dataset.who];
            if (!h || !h.u) return;
            const im = document.createElement('img');
            im.alt = ''; im.draggable = false; im.src = h.u;
            if (!h.face) im.className = 'is-full';
            im.addEventListener('error', () => { im.remove(); b.classList.remove('has-img'); }, { once: true });
            b.querySelector('.amp-face').appendChild(im);
            b.classList.add('has-img');
        });
    }

    function mount(host, opt) {
        const same = host._amp && host._amp.id === opt.id ? host._amp : null;   // 探索完重畫：留在同一個分頁
        const st = host._amp = { id: opt.id, vi: same ? same.vi : 0, opt, sel: null };
        if (!same) host.innerHTML = '<div class="amp-floor"><div class="amp-box is-wait"><span class="amp-wait">' + ((win.AureliaSeek && win.AureliaSeek.html('mid')) || '') + '</span></div></div><div class="amp-info"></div>';
        load(opt.id).then(place => { if (host._amp === st) draw(host, st, place); })
            .catch(e => {
                console.warn('[MapPlace] 場所的圖沒載到', e);
                if (host._amp !== st) return;
                host.innerHTML = '<div class="amp-floor"><div class="amp-box"><button type="button" class="pxb-btn amp-again">圖沒載到，再試一次</button></div></div><div class="amp-info"></div>';
                host._amp = null;
                host.querySelector('.amp-again').onclick = () => mount(host, opt);
            });
        return st;
    }

    function draw(host, st, place) {
        const o = st.opt, view = place.views[st.vi], t = pickTime(view.times, o.minute);
        const people = st.vi === 0 ? (o.people || []) : [], finds = st.vi === 0 ? (o.finds || []) : [];
        const S = seatAll(view, t, people);
        const pos = p => 'left:' + (p[0] / W * 100).toFixed(2) + '%;top:' + (p[1] / H * 100).toFixed(2) + '%';
        const free = S.free.slice();
        const pins = finds.map(f => { const p = free.shift() || [Math.max(40, Math.min(W - 40, f.x / 100 * W)), Math.max(60, Math.min(H - 40, f.y / 100 * H))]; return { f, p }; });
        host.innerHTML =
            (place.views.length > 1 ? '<div class="amp-tabs" role="group">' + place.views.map((v, i) => '<button type="button" class="amp-tab" data-v="' + i + '" aria-pressed="' + (i === st.vi) + '">' + esc(v.name) + '</button>').join('') + '</div>' : '') +
            '<div class="amp-floor"><div class="amp-box">' +
            '<img class="amp-pic" alt="" draggable="false">' +
            S.pass.map((p, i) => '<button type="button" class="amp-head" data-k="p' + i + '" aria-label="' + esc(p[3]) + '"><span class="amp-face">' + place.head(p[2]) + '</span></button>').join('') +
            pins.map((x, i) => '<button type="button" class="amp-pin" data-k="f' + i + '" aria-label="' + esc(x.f.label) + '"><i class="fa-solid fa-magnifying-glass"></i></button>').join('') +
            people.map((p, i) => '<button type="button" class="amp-head is-main' + (p.isLive ? ' is-live' : '') + '" data-k="m' + i + '" data-who="' + esc(p.name) + '" aria-label="' + esc(p.name) + '">' +
                '<span class="amp-face">' + tag(p.name) + '</span><span class="amp-name">' + esc(p.name) + '</span></button>').join('') +
            '</div></div><div class="amp-info" aria-live="polite"></div>' +
            '<div class="amp-list">' +
            people.map((p, i) => '<button type="button" class="amp-row" data-k="m' + i + '" data-who="' + esc(p.name) + '"><span class="amp-face is-main">' + tag(p.name) + '</span><span class="amp-tx"><strong>' + esc(p.name) + '</strong>' + esc(p.action || p.role) + '</span></button>').join('') +
            S.pass.map((p, i) => '<button type="button" class="amp-row" data-k="p' + i + '"><span class="amp-face">' + place.head(p[2]) + '</span><span class="amp-tx"><strong>' + esc(p[3]) + '</strong>' + esc(p[4]) + '</span></button>').join('') +
            '</div>';
        const box = host.querySelector('.amp-box'), info = host.querySelector('.amp-info'), pic = host.querySelector('.amp-pic');
        const put = (k, p) => { const e = box.querySelector('[data-k="' + k + '"]'); e.style.cssText = pos(p); };
        S.pass.forEach((p, i) => put('p' + i, p)); pins.forEach((x, i) => put('f' + i, x.p)); people.forEach((p, i) => put('m' + i, S.at[i]));
        box.classList.add('is-wait');
        pic.onload = pic.onerror = () => box.classList.remove('is-wait');
        const small = box.getBoundingClientRect().width < 560;   // 圖小：標牌的字放大一點
        pic.src = picture(st.id, st.vi, view, t, small);

        const show = k => {
            st.sel = k;
            host.classList.toggle('is-sel', !!k);   // 小螢幕：情報卡和資訊共用一格，點了人才換成資訊
            host.querySelectorAll('[data-k]').forEach(e => e.setAttribute('aria-pressed', String(e.dataset.k === k)));
            const kind = k && k[0], i = k && +k.slice(1);
            if (kind === 'm') {
                const c = people[i], idx = c.idx;
                info.innerHTML = '<div class="amp-say"><strong>' + esc(c.name) + '</strong>' + (c.role ? '<em>' + esc(c.role) + '</em>' : '') +
                    (c.action ? '<p>' + esc(c.action) + '</p>' : '') + (c.dialogue && c.dialogue !== '...' ? '<p class="amp-line">「' + esc(c.dialogue) + '」</p>' : '') + '</div>' +
                    '<button type="button" class="pxb-btn amp-talk">搭話</button>';
                info.querySelector('.amp-talk').onclick = () => o.onTalk(idx);
            } else if (kind === 'p') {
                info.innerHTML = '<div class="amp-say"><strong>' + esc(S.pass[i][3]) + '</strong><p>' + esc(S.pass[i][4]) + '</p></div>';
            } else if (kind === 'f') {
                info.innerHTML = '<div class="amp-say"><strong>' + esc(pins[i].f.label) + '</strong><p>' + esc(pins[i].f.description) + '</p></div>';
            } else {
                const intro = st.vi === 0 ? (o.intro || []) : [];
                info.innerHTML = '<div class="amp-say">' + (intro.length ? intro.map(x => '<p>' + esc(x) + '</p>').join('') : '<p class="amp-hint">' + (people.length + S.pass.length ? '點頭像，看這個人在做什麼。' : '現在沒有人在。') + '</p>') + '</div>';
            }
        };
        const tap = e => { const b = e.target.closest('[data-k]'); show(b && b.dataset.k !== st.sel ? b.dataset.k : null); };
        box.onclick = tap; host.querySelector('.amp-list').onclick = tap;
        host.querySelectorAll('.amp-tab').forEach(b => { b.onclick = () => { st.vi = +b.dataset.v; draw(host, st, place); }; });
        host.classList.remove('is-sel');
        show(!info.offsetWidth || ((o.intro || []).length && st.vi === 0) ? null : (people.length ? 'm0' : (S.pass.length ? 'p0' : null)));
        faces(host, people.map(p => p.name));
    }

    win.MAP_PLACE_VIEW = window.MAP_PLACE_VIEW = { has, mount, load, pickTime, ids: () => Object.keys(FILE) };
})();
