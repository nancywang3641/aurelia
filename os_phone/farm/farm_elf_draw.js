// ============================================================
// farm_elf_draw.js — 小精靈的樣子（11-23，程式畫的 SVG）
// ------------------------------------------------------------
// 丹和阿洛雇的小精靈（規則在 VPS garden_elves.js）。同一種動物（12-15 起是芽尾鼯，零件在 farm_elf_parts.js），
//   每隻照 id 固定一組耳朵、尾巴葉子、頭大小、眼睛，再換色；配件分個性——勤奮＝頭巾、偷懶＝叼著草、怪癖＝花帽子。
// 姿勢：work（站著，畫面上會一彈一彈）、sit（坐著打瞌睡，眼睛閉起來）、sleep（夜裡縮成一團）。
// FarmElfDraw.svg({ id, color, acc, pose }) → SVG 字串（viewBox 0 -4 40 56，腳底在下緣）；沒給 id＝原型那組
// 做客畫面共用（11-23 起牧場也畫小精靈）：後院（farm_visit.js）和牧場（farm_ranch.js 做客模式）
//   照同一套決定牠現在在哪、什麼樣子——FarmElfDraw.view(e, log, day, night, hasRanch) → { pose, where, rec }、say()、node()。
// ============================================================
(function () {
    'use strict';

    // 顏色來自伺服器（#rrggbb）：只認這種格式，別的換成預設綠
    function safeColor(c) { return /^#[0-9a-fA-F]{6}$/.test(String(c || '')) ? c : '#7fb069'; }
    function shade(hex, k) {
        var n = parseInt(hex.slice(1), 16);
        var r = Math.round(((n >> 16) & 255) * k), g = Math.round(((n >> 8) & 255) * k), b = Math.round((n & 255) * k);
        return 'rgb(' + Math.min(255, r) + ',' + Math.min(255, g) + ',' + Math.min(255, b) + ')';
    }

    // 亮面：往奶油白拉一半（零件原稿的亮面都是偏暖的淺色）
    function light(hex) {
        var n = parseInt(hex.slice(1), 16), to = [255, 250, 222];
        var c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(function (v, i) { return Math.round(v + (to[i] - v) * 0.5); });
        return 'rgb(' + c.join(',') + ')';
    }

    // ── 樣子（12-15 換成芽尾鼯，零件在 farm_elf_parts.js，程式產生）──
    // 每隻固定一組 head／ears／eyes／leaf，照 id 算（同一隻永遠同一個樣子）；配件照個性；只換主色、暗面、亮面三個色。
    // 縮到 40px 時閉眼差別不明顯，所以先分耳朵和尾巴葉子（hash 的低位），再分頭大小、眼睛。
    var EARS = ['normal', 'big', 'drop'], LEAVES = ['curl', 'heart', 'maple'], EYES = ['normal', 'big', 'squint'], HEADS = ['normal', 'big'];
    var ACCS = { scarf: 1, straw: 1, hat: 1 };
    var PROTO = { head: 'normal', ears: 'normal', eyes: 'normal', leaf: 'curl' };
    function mix32(str) {   // FNV-1a＋收尾打散：id 是 'e'＋亂數 base36，前綴一樣也要散得開
        var h = 2166136261;
        for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
        h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
        return h >>> 0;
    }
    function lookOf(id) {
        if (id == null || id === '') return PROTO;
        var h = mix32(String(id)), el = h % 9;
        h = Math.floor(h / 9);
        return { ears: EARS[el % 3], leaf: LEAVES[Math.floor(el / 3)], head: HEADS[h % 2], eyes: EYES[Math.floor(h / 2) % 3] };
    }
    var RE_PAL = /#91c572|#558750|#caec96/g;
    var cache = {}, cacheN = 0;
    function svg(opt) {
        var o = opt || {}, col = safeColor(o.color);
        var pose = o.pose === 'sit' || o.pose === 'sleep' ? o.pose : 'work';
        var lk = lookOf(o.id), acc = ACCS[o.acc] ? o.acc : '';
        var key = pose + '|' + lk.head + lk.ears + lk.eyes + lk.leaf + '|' + acc + '|' + col;
        if (cache[key]) return cache[key];
        var F = window.FarmElfParts;
        if (!F) return '<svg class="fe-svg" viewBox="0 -4 40 56" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"></svg>';
        var m = F.M[pose][lk.head], pal = { '#91c572': col, '#558750': shade(col, 0.66), '#caec96': light(col) };
        var pick = { leaf: 'leaf-' + lk.leaf, cover: 'cover-' + lk.leaf, body: 'body-base', ears: 'ears-' + lk.ears, face: 'face-base', eyes: 'eyes-' + lk.eyes, paws: 'paws-base', accessory: acc ? 'accessory-' + acc : '' };
        var body = '';
        F.ORDER[pose].forEach(function (slot) { var k = pick[slot]; if (k && m[k] != null) body += F.P[m[k]]; });
        var out = '<svg class="fe-svg" viewBox="0 -4 40 56" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" stroke-linejoin="round" stroke-linecap="round">' +
            '<g transform="translate(.5 11) scale(.0972)">' + body.replace(RE_PAL, function (c) { return pal[c]; }) + '</g></svg>';
        // 一間後院幾隻×三個姿勢，存不了多少；保險起見滿 200 種就整份清掉
        if (++cacheN > 200) { cache = {}; cacheN = 1; }
        cache[key] = out;
        return out;
    }

    // ── 做客畫面：牠現在在哪 ──
    var SLOTN = { am: '早班', pm: '晚班' };
    // 一班裡做的事分兩邊：牧場那幾樣、後院那幾樣（伺服器那邊的 rec.did，見 VPS garden_elves.js 的 DID）
    var RANCH_DID = ['feed', 'refill', 'collect', 'milk', 'shear', 'clean', 'pull', 'pet', 'shelter'];
    var YARD_DID = ['water', 'harvest', 'plant', 'rush', 'honey', 'ship', 'tie'];
    function seedOf(str) { var h = 0; for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0; return Math.abs(h); }
    function todayRec(e, log, day) {
        var list = (log || []).filter(function (r) { return r.kind === 'shift' && r.elf === e.id && r.day === day; });
        return list[list.length - 1] || null;
    }
    // pose：夜裡 sleep；今天還沒上過班 wait（工具棚邊等）；請假 away（不在）；做到一半打瞌睡 sit；其他 work
    // where：sleep／wait 在後院工具棚邊；怕動物那種、他家沒牧場的一律後院；這班只做了牧場的事＝牧場，兩邊都做了＝每個鐘頭換一邊
    function view(e, log, day, night, hasRanch) {
        var rec = todayRec(e, log, day), pose;
        if (night) pose = 'sleep';
        else if (!rec) pose = 'wait';
        else if (rec.status === 'absent' || rec.status === 'rest' || rec.status === 'quit') pose = 'away';   // 請假、放假、辭職：不在
        else pose = rec.slept ? 'sit' : 'work';
        var where = 'yard';
        if ((pose === 'work' || pose === 'sit') && hasRanch && !/不肯進牧場/.test(e.quirk || '')) {
            var did = (rec && rec.did) || {};
            var r = RANCH_DID.some(function (k) { return did[k]; }), y = YARD_DID.some(function (k) { return did[k]; });
            var hour = new Date(Date.now() + 8 * 3600 * 1000).getUTCHours();
            if (r && !y) where = 'ranch';
            else if (r && y) where = seedOf(e.id + ':' + day + ':' + hour) % 2 ? 'ranch' : 'yard';
        }
        return { pose: pose, where: where, rec: rec };
    }
    function say(e, v) {
        if (v.pose === 'sleep') return '夜裡在工具棚邊睡覺';
        if (v.pose === 'wait') return '今天' + SLOTN[e.slot] + '還沒上（' + (e.slot === 'am' ? '09:00' : '15:00') + '開始）';
        return v.rec && v.rec.text ? v.rec.text.replace(/^第 \d+ 日/, '今天') : '';
    }
    function escName(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
    // 畫面上那一隻：外層 fw-pos 跟底圖一樣大（translate 的 % ＝底圖的 %），樣式在 farm.css 的 .fv-elf
    function node(e, pose, at) {
        var pos = document.createElement('div');
        pos.className = 'fw-pos fv-elf-pos';
        pos.style.transform = 'translate(' + at.x.toFixed(2) + '%,' + at.y.toFixed(2) + '%)';
        var el = document.createElement('div');
        var lie = pose === 'sit' || pose === 'sleep';
        el.className = 'fw-player fv-elf is-' + pose + ' k-' + e.kind;
        el.setAttribute('data-fw-key', 'elf:' + e.id);   // 點牠＝走到牠旁邊（走路那支認這個）
        el.innerHTML = '<div class="fw-body">' + svg({ id: e.id, color: e.color, acc: e.acc, pose: lie ? pose : 'work' }) + '</div>' +
            (lie ? '<span class="fv-zzz" aria-hidden="true"><i>z</i><i>z</i><i>z</i></span>' : '') +
            '<span class="fv-name">' + escName(e.name) + '</span>';
        pos.appendChild(el);
        return { pos: pos, el: el };
    }
    function title(e) { return '小精靈' + e.name + '（' + e.kindName + '・' + SLOTN[e.slot] + '）'; }

    // 伺服器那份小精靈資料讀進來先過這裡（後院、牧場、名冊同一份）：
    //   bad＝整份格式不對（不是物件、沒有 owners），跟「真的沒雇」分開；
    //   同 id 只留第一隻；缺 id 的先照班表日誌的名字找回原本的 id（牠在牧場還是後院靠日誌對 id），找不到照名冊順序給一個固定的鍵；
    //   名字空的給預設稱呼、太長的截短（名牌只有一行）
    var NAME_MAX = 12;
    function roster(doc, slot) {
        if (!doc || typeof doc !== 'object' || !doc.owners || typeof doc.owners !== 'object') return { bad: true, elves: [], log: [], plan: {} };
        var o = doc.owners[slot] || {};
        var log = Array.isArray(o.log) ? o.log : [], list = Array.isArray(o.elves) ? o.elves : [];
        var ids = {}, out = [];
        list.forEach(function (e) { if (e && e.id != null && e.id !== '') ids[e.id] = 1; });
        list.forEach(function (e, i) {
            if (!e || typeof e !== 'object') return;
            var id = e.id != null && e.id !== '' ? String(e.id) : '';
            if (!id) {
                var hit = log.find(function (r) { return r && r.elf != null && !ids[r.elf] && r.name != null && String(r.name) === String(e.name || ''); });
                id = hit ? String(hit.elf) : 'noid' + i;
            }
            if (out.some(function (x) { return x.id === id; })) return;
            ids[id] = 1;
            var nm = Array.from(String(e.name == null ? '' : e.name).replace(/\s+/g, ' ').trim());
            out.push(Object.assign({}, e, { id: id, name: !nm.length ? '沒取名的小精靈' : nm.length > NAME_MAX ? nm.slice(0, NAME_MAX).join('') + '…' : nm.join('') }));
        });
        return { bad: false, elves: out, log: log, plan: o.plan && typeof o.plan === 'object' ? o.plan : {} };
    }

    window.FarmElfDraw = { svg: svg, lookOf: lookOf, safeColor: safeColor, view: view, say: say, node: node, title: title, seedOf: seedOf, roster: roster, SLOTN: SLOTN };
})();
