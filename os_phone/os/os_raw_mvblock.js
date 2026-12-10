// ----------------------------------------------------------------
// [檔案] os_raw_mvblock.js（素顏企劃：MV 走位編排）
//   錄音室主打的 CD 盒「排走位」開這支：一段歌一個隊形，她自己拖每個人站哪、拖路線中間的點決定怎麼繞過去、點人＝這段 C 位，
//   每段挑鏡頭（自動／全景／跟唱的人／特寫 C 位），挑 MV 場景（城裡的地標圖，或照這首歌生成一張）。
//   自己掌鏡不在這裡做（一邊排站位一邊拖鏡頭太亂）：場記板「存分鏡・開拍」存好就關掉這頁、叫 o.onShoot 開 MV 那支的掌鏡全畫面。
//   舊存檔裡 cam 4（以前的我來掌鏡，存在 hand）照樣播，單子上不再給挑。
//   右邊鏡頭畫面照 MV 那支同一張地板換算（OS_RAW_OFFICE.homOf＋練習室的 fl），存起來的就是 MV 播的。
//   走位分：副歌 C 位要是門面、站正中間前面；其他段只看唱的人有沒有被擋；每段看有沒有人撞在一起、走太遠來不及到位。整首換算 MV 品質最多 +10（第一次存、MV 拍好前才加）。
//
//   資料（存在 OS_RAW 那支 MV 上 mv.block）：
//     { v: 1, scene: { id: 預設場景 id | 'gen', key（生成那張存錄音室資料庫的鑰匙）}, secs: { 段落鑰匙: { pos: { 團員 id: [x, y] }, bend: { 團員 id: [x, y] }, c: 團員 id, cam: 0～4, hand: [x, y, z] } } }
//     x、y 都是 0～1：x 左右、y 越大越靠鏡頭（片場俯視圖往下＝往前）。段落鑰匙＝段落種類＋第幾次（v1#0、ch#1…），兩邊照同一份 OS_RAW_MV.sections 算。
//   給 MV 的：planOf(block, 段落（有真的秒數）, 人 id 順序) → 小人專案走位引擎 DANCE_SHOW 的走位檔（拍子＝秒×2）；camTarget(…) → 那段的鏡頭。
//   open(host, o) → { close }。o：{ song, lyrics, secKey, members, faceId, block, sceneUrl(scene)→Promise<url>, genScene()→Promise<{key,url}>|null,
//                                 onSave(block, score), onShoot()（存好之後要開掌鏡；沒給＝存完留在這頁）, onPreview(block, 段落鑰匙), esc, fa, toast, onClose }
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    // 預設場景（12-11 換成阿洛照這六個地點畫的舞台，sound-files raw_agency_v1/mv_venues_v1/，原檔在本機 參考資料/raw_showcase_concept/mv_venues_v1/；
    //   俱樂部、Loft 原圖是直的，裁中間那段放大成 1536×1024）。floor＝這張圖上台面的地板：fl 四點（公尺 x -2～2、z 0.5 前～2.5 後 → 畫面 px），
    //   standY＝人在那一排畫多高（照台面寬換算，練習室前排 953px 寬＝199px 高）。走位編排、MV 都照它站；沒有 floor 的（照這首歌生成的）照練習室那份
    const MVV = 'https://raw.githubusercontent.com/nancywang3641/sound-files/main/raw_agency_v1/mv_venues_v1/';
    const SCENES = [
        { id: 'decibel', name: '聲波廢墟俱樂部', url: MVV + '01.webp', floor: { fl: [[-2, 0.5, 292, 915], [2, 0.5, 1244, 915], [2, 2.5, 1202, 435], [-2, 2.5, 334, 435]], standY: [[435, 181.3], [915, 198.8]] } },
        { id: 'graffiti', name: '藝術街區', url: MVV + '02.webp', floor: { fl: [[-2, 0.5, 331, 745], [2, 0.5, 1203, 745], [2, 2.5, 1168, 630], [-2, 2.5, 368, 630]], standY: [[630, 167.1], [745, 182.1]] } },
        { id: 'square', name: '光語廣場', url: MVV + '03.webp', floor: { fl: [[-2, 0.5, 321, 760], [2, 0.5, 1214, 760], [2, 2.5, 1189, 595], [-2, 2.5, 346, 595]], standY: [[595, 176.1], [760, 186.5]] } },
        { id: 'marina', name: '鑽石遊艇碼頭', url: MVV + '04.webp', floor: { fl: [[-2, 0.5, 331, 730], [2, 0.5, 1205, 730], [2, 2.5, 1124, 590], [-2, 2.5, 411, 590]], standY: [[590, 148.9], [730, 182.5]] } },
        { id: 'dock', name: '貨櫃碼頭', url: MVV + '05.webp', floor: { fl: [[-2, 0.5, 335, 720], [2, 0.5, 1201, 720], [2, 2.5, 1112, 560], [-2, 2.5, 424, 560]], standY: [[560, 143.6], [720, 180.8]] } },
        { id: 'loft', name: '港口 Loft', url: MVV + '06.webp', floor: { fl: [[-2, 0.5, 292, 915], [2, 0.5, 1244, 915], [2, 2.5, 1203, 590], [-2, 2.5, 333, 590]], standY: [[590, 181.7], [915, 198.8]] } },
    ];
    const CAMS = ['自動', '全景', '跟唱的人', '特寫 C 位', '我來掌鏡'];
    const LABEL = { in: '前奏', out: '尾奏', v1: '主歌', v2: '主歌', ch: '副歌', br: '橋段' };
    const COLORS = ['#5a6fa8', '#c0504d', '#8a5a3a', '#4f8a5b', '#8a5aa8'];
    const DANCE_OF = { ch: 'dance2', br: 'dance3' };   // 副歌跳第二套、橋段第三套，其他第一套

    // ── 段落：OS_RAW_MV.sections 的結果加上鑰匙、名字、誰唱
    function secList(lyrics, secKey, parts, dur) {
        const MVP = win.OS_RAW_MV || window.OS_RAW_MV;
        const raw = MVP && MVP.sections ? MVP.sections(lyrics, dur || 150, secKey) : [{ k: '', label: '', start: 0, end: dur || 150, lines: [] }];
        const seen = {};
        return raw.map(s => {
            const k = s.k || 'x', n = seen[k] = (seen[k] == null ? 0 : seen[k] + 1);
            const v = parts && s.k ? parts[s.k] : null;
            const sing = !s.k || s.k === 'in' || s.k === 'out' ? null : v === 'all' ? 'all' : Array.isArray(v) ? v : v ? [v] : (s.k === 'ch' ? 'all' : null);
            return Object.assign({}, s, { key: k + '#' + n, name: LABEL[s.k] || s.label || '段落', sing });
        });
    }
    // 一開始的隊形（人數 1～5）：門面在前面中間
    const BASE = {
        1: [[0.5, 0.62]], 2: [[0.4, 0.62], [0.6, 0.62]], 3: [[0.5, 0.66], [0.3, 0.5], [0.7, 0.5]],
        4: [[0.5, 0.66], [0.33, 0.52], [0.67, 0.52], [0.18, 0.4]], 5: [[0.5, 0.68], [0.32, 0.55], [0.68, 0.55], [0.17, 0.42], [0.83, 0.42]],
    };
    const PRESETS = {
        'V 字': (n) => Array.from({ length: n }, (_, i) => { const r = i - (n - 1) / 2; return [0.5 + r * 0.17, 0.66 - Math.abs(r) * 0.12]; }),
        '一排': (n) => Array.from({ length: n }, (_, i) => [n === 1 ? 0.5 : 0.18 + i * (0.64 / (n - 1)), 0.6]),
        '兩排': (n) => Array.from({ length: n }, (_, i) => { const back = i % 2, j = Math.floor(i / 2), m = back ? Math.floor(n / 2) : Math.ceil(n / 2); return [m === 1 ? 0.5 : 0.25 + j * (0.5 / Math.max(1, m - 1)), back ? 0.4 : 0.7]; }),
        '菱形': (n) => [[0.5, 0.78], [0.3, 0.55], [0.7, 0.55], [0.5, 0.32], [0.5, 0.55]].slice(0, n),
        '散開': (n) => [[0.5, 0.7], [0.2, 0.35], [0.78, 0.3], [0.35, 0.52], [0.88, 0.62]].slice(0, n),
    };
    // 誰排第一個（門面優先）：預設隊形的第一格是前面中間
    function ordered(ids, faceId) { return faceId && ids.includes(faceId) ? [faceId].concat(ids.filter(x => x !== faceId)) : ids.slice(); }
    function presetPos(name, ids, faceId) {
        const o = ordered(ids, faceId), pts = (PRESETS[name] || PRESETS['V 字'])(o.length), out = {};
        o.forEach((id, i) => { out[id] = (pts[i] || [0.5, 0.5]).slice(); });
        return out;
    }
    function defaultPos(ids, faceId) {
        const o = ordered(ids, faceId), pts = BASE[Math.min(5, Math.max(1, o.length))], out = {};
        o.forEach((id, i) => { out[id] = (pts[i] || [0.5, 0.5]).slice(); });
        return out;
    }
    // 某一段實際站哪：這段沒排就照前面最近排過的那段，都沒排＝預設隊形
    function posAt(block, secs, i, ids, faceId) {
        for (let k = i; k >= 0; k--) { const b = block && block.secs && block.secs[secs[k].key]; if (b && b.pos) { const out = {}; ids.forEach(id => { out[id] = (b.pos[id] || defaultPos(ids, faceId)[id]).slice(); }); return out; } }
        return defaultPos(ids, faceId);
    }
    const secOf = (block, sec) => (block && block.secs && block.secs[sec.key]) || null;
    function centerAt(block, secs, i, ids, faceId) {
        const b = secOf(block, secs[i]), s = secs[i];
        if (b && b.c && ids.includes(b.c)) return b.c;
        if (s.k === 'ch' || s.sing === 'all' || !s.sing) return faceId && ids.includes(faceId) ? faceId : ids[0];
        return s.sing.find(id => ids.includes(id)) || ids[0];
    }
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

    // ── 走位分：每段幾項、過了幾項；name(id) 給字用
    function checks(block, secs, i, ids, faceId, name) {
        const s = secs[i], f = posAt(block, secs, i, ids, faceId), out = [], nm = name || (x => x);
        if (s.k === 'ch') {
            const c = centerAt(block, secs, i, ids, faceId), p = f[c];
            out.push(!faceId || c === faceId ? { ok: 1, t: `副歌的 C 位是門面（${nm(c)}）` } : { ok: 0, t: `副歌 C 位該是門面 ${nm(faceId)}，現在是 ${nm(c)}` });
            const mid = Math.abs(p[0] - 0.5) < 0.12, front = ids.every(id => id === c || f[id][1] <= p[1] + 0.05);
            out.push(mid && front ? { ok: 1, t: `${nm(c)} 在正中間前面` } : { ok: 0, t: nm(c) + (mid ? ' 被別人站到前面' : ' 沒站正中間') });
            const off = ids.filter(id => f[id][0] < 0.08 || f[id][0] > 0.92);
            out.push(off.length ? { ok: 0, t: off.map(nm).join('、') + ' 站出畫面' } : { ok: 1, t: '全員都在畫面裡' });
        } else if (Array.isArray(s.sing)) {
            s.sing.filter(id => ids.includes(id)).forEach(sid => {
                const b = ids.find(j => j !== sid && Math.abs(f[j][0] - f[sid][0]) < 0.07 && f[j][1] > f[sid][1] + 0.05);
                out.push(b ? { ok: 0, t: `${nm(sid)} 在唱，被 ${nm(b)} 擋住` } : { ok: 1, t: `${nm(sid)} 在唱，鏡頭拍得到` });
            });
        }
        let hit = null;
        for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) if (dist(f[ids[a]], f[ids[b]]) < 0.11) hit = [ids[a], ids[b]];
        out.push(hit ? { ok: 0, t: `${nm(hit[0])}和${nm(hit[1])}撞在一起` } : { ok: 1, t: '沒人撞在一起' });
        if (i > 0) {
            const pf = posAt(block, secs, i - 1, ids, faceId), b = secOf(block, s), far = ids.filter(id => { const w = b && b.bend && b.bend[id]; return (w ? dist(pf[id], w) + dist(w, f[id]) : dist(pf[id], f[id])) > 0.75; });
            out.push(far.length ? { ok: 0, t: far.map(nm).join('、') + ' 走太遠，來不及到位' } : { ok: 1, t: '大家都來得及到位' });
        }
        return out;
    }
    function score(block, secs, ids, faceId) {
        let ok = 0, all = 0;
        secs.forEach((s, i) => { const c = checks(block, secs, i, ids, faceId); all += c.length; ok += c.filter(x => x.ok).length; });
        return { ok, all, pts: all ? Math.round(ok / all * 10) : 0 };
    }

    // ── 給 MV：走位檔。x、y → 練習室地板公尺（x −1.7～1.7、z 0.7 前～2.4 後）；拍子＝秒×2（bpm 120）
    const toM = (p) => [+((p[0] - 0.5) * 3.4).toFixed(3), +(0.7 + (1 - p[1]) * 1.7).toFixed(3)];
    function planOf(block, secs, ids, faceId) {
        if (!block || !block.secs || !Object.keys(block.secs).length || !secs.length) return null;
        const steps = [];
        secs.forEach((s, i) => {
            const f = posAt(block, secs, i, ids, faceId), b = secOf(block, s), to = ids.map(id => toM(f[id]));
            const c = ids.indexOf(centerAt(block, secs, i, ids, faceId)), dance = DANCE_OF[s.k] || 'dance1';
            const len = Math.max(1, ((i === 0 ? s.end : s.end - s.start)) * 2);
            if (i === 0) { steps.push({ walk: 0, to, dance, beats: len, center: c }); return; }
            const walk = Math.min(6, Math.max(2, len * 0.35)), bends = b && b.bend ? ids.filter(id => b.bend[id]) : [];
            if (bends.length) {   // 有人繞路：先一起走到半路（繞路的人走到那個點、其他人走到直線中間），再走到位
                const pf = posAt(block, secs, i - 1, ids, faceId);
                steps.push({ walk: walk / 2, to: ids.map(id => toM(b.bend[id] || [(pf[id][0] + f[id][0]) / 2, (pf[id][1] + f[id][1]) / 2])), center: c });
                steps.push({ walk: walk / 2, to, dance, beats: Math.max(1, len - walk), center: c });
            } else steps.push({ walk, to, dance, beats: Math.max(1, len - walk), center: c });
        });
        return { bpm: 120, steps };
    }
    // 跟拍唱歌的人＝拍上半身（12-11）：照人的身高 h 放大到框住頭到腰、對著胸口；幾個人一起唱就放大到剛好框住他們全部的上半身。
    //   pos(id)→{x,y 身體中間,h 身高}（畫面比例，OS_RAW_OFFICE 的 posOf 那種）；沒給身高回 null（呼叫的照舊用自己的）。close＝特寫，再近一點只到胸口
    function upperOf(list, pos, close) {
        const ps = list.map(pos).filter(p => p && p.h > 0);
        if (!ps.length) return null;
        const h = ps.reduce((a, p) => a + p.h, 0) / ps.length;
        const xs = ps.map(p => p.x), x = xs.reduce((a, v) => a + v, 0) / xs.length, y = ps.reduce((a, p) => a + p.y, 0) / ps.length - h * (close ? 0.18 : 0.13);
        const sUp = 1 / ((close ? 0.8 : 1.1) * h), sW = 1 / (Math.max(...xs) - Math.min(...xs) + 0.6 * h);   // 畫面 3:2，人寬約身高×0.9 → 換成寬的比例×0.6
        return { s: clamp(Math.min(sUp, sW), 1.2, 2.8), x, y };   // 最多 2.8 倍：小人烤好的格子和場景圖再放大就糊了
    }
    // 那段的鏡頭：0 自動＝回 null 交給 MV 原本的運鏡；pos(id)→{x,y,h}（畫面比例）
    function camTarget(block, sec, ids, faceId, pos, t) {
        const b = secOf(block, sec), mode = b ? (b.cam | 0) : 0;
        if (!mode) return null;
        const avg = (list) => { const ps = list.map(pos).filter(Boolean); return ps.length ? { x: ps.reduce((a, p) => a + p.x, 0) / ps.length, y: ps.reduce((a, p) => a + p.y, 0) / ps.length } : { x: 0.5, y: 0.5 }; };
        if (mode === 4) { const h = b.hand || [0.5, 0.55, 1.6]; return { s: clamp(h[2], 1, 2.6), x: h[0], y: h[1] }; }
        if (mode === 1) { const p = avg(ids); return { s: 1.12, x: p.x + Math.sin((t || 0) * 0.3) * 0.04, y: p.y }; }
        const c = b.c && ids.includes(b.c) ? b.c : (sec.k === 'ch' || !Array.isArray(sec.sing)) ? (faceId && ids.includes(faceId) ? faceId : ids[0]) : sec.sing[0];
        if (mode === 3) { const u = upperOf([c], pos, true); if (u) return u; const p = avg([c]); return { s: 2.3, x: p.x, y: p.y }; }
        const who = Array.isArray(sec.sing) ? sec.sing.filter(id => ids.includes(id)) : ids;
        const u = upperOf(who.length ? who : [c], pos, false); if (u) return u;
        const p = avg(who.length ? who : [c]);
        return { s: who.length === 1 ? 2.1 : 1.45, x: p.x, y: p.y };
    }
    function floorOf(block) { const sc = sceneOf(block); return sc && sc.floor ? sc.floor : null; }
    function sceneOf(block) { const id = block && block.scene && block.scene.id; return SCENES.find(x => x.id === id) || (id === 'gen' ? { id: 'gen', name: '這首歌的場景' } : SCENES[0]); }

    // ── 編排畫面
    function open(host, o) {
        const esc = o.esc || (x => String(x == null ? '' : x)), fa = o.fa || (n => `<i class="fa-solid ${n}"></i>`);
        const members = (o.members || []).slice(0, 5), ids = members.map(m => m.id), faceId = o.faceId && ids.includes(o.faceId) ? o.faceId : ids[0];
        const secs = secList(o.lyrics, o.secKey, o.song && o.song.parts, 150);
        const nm = (id) => (members.find(m => m.id === id) || {}).name || '';
        // 片場上的小字：名字最後一個字，撞到別人就多拿一個字
        const shorts = {};
        ids.forEach(id => { const n = nm(id); let k = 1; while (k < n.length && ids.some(j => j !== id && nm(j).slice(-k) === n.slice(-k))) k++; shorts[id] = n.slice(-k); });
        const short = (id) => shorts[id] || nm(id).slice(-1);
        const col = (id) => COLORS[ids.indexOf(id) % COLORS.length];
        const block = JSON.parse(JSON.stringify(o.block || {}));
        block.v = 1; block.secs = block.secs || {}; block.scene = block.scene || { id: SCENES[0].id };
        let cur = 0, dirty = false, sceneUrl = '';
        const OFF = win.OS_RAW_OFFICE || window.OS_RAW_OFFICE, REH = (OFF && OFF.LAYOUTS && OFF.LAYOUTS.reh) || {};
        // 地板照現在挑的場景（floorOf）：換場景時 loadScene 重算；沒有就照練習室那份
        let hom = null, R = REH;
        const setFloor = () => { R = floorOf(block) || REH; hom = OFF && OFF.homOf && R.fl ? OFF.homOf(R.fl) : null; };
        setFloor();
        // 片場一點 → MV 畫面比例（跟 MV 同一張地板），人有多高照練習室的 standY
        const toFrac = (p) => { if (!hom) return { x: p[0], y: 0.45 + p[1] * 0.4 }; const m = toM(p), [u, v] = hom.toPx(m[0], m[1]); return { x: u / 1536, y: v / 1024 }; };
        const tall = (fy) => { const sy = R.standY; if (!sy) return 0.18; const v = fy * 1024, [a, b] = sy, k = clamp((v - a[0]) / (b[0] - a[0]), 0, 1.4); return (a[1] + (b[1] - a[1]) * k) / 1024; };
        const ensure = (i) => { const s = secs[i]; if (!block.secs[s.key]) block.secs[s.key] = { pos: posAt(block, secs, i, ids, faceId), bend: {}, c: '', cam: 0, hand: [0.5, 0.55, 1.6] }; const b = block.secs[s.key]; if (!b.pos) b.pos = posAt(block, secs, i, ids, faceId); b.bend = b.bend || {}; return b; };

        // 12-11 改版：場景照片就是片場，小人直接站在照片上拖（照 MV 同一張地板的透視）；右上監看螢幕＝鏡頭畫面、旋鈕換鏡頭；
        //   左下場記本＝場景、套隊形、這段的走位分；底下分鏡條＝每段一格縮圖；右下場記板＝存起來。道具圖在 o.art（studio_v1/mv_*.webp）
        const ART = o.art || '';
        const root = document.createElement('div');
        root.className = 'rmb';
        root.innerHTML = `<div class="rmb-win">
  <div class="rmb-stage" data-s="stagebox"><div class="rmb-floor" data-s="floor" role="img" aria-label="片場：拖人排站位">
    <img class="rmb-bg" data-s="bg" alt="" draggable="false">
    ${ART ? `<img class="rmb-prop is-light" src="${ART}mv_light.webp" alt="" draggable="false">` : ''}
    <svg class="rmb-paths" data-s="paths" viewBox="0 0 1000 667" preserveAspectRatio="none"></svg>
    <div class="rmb-ppl" data-s="ppl"></div>
    <svg class="rmb-paths is-top" data-s="handles" viewBox="0 0 1000 667" preserveAspectRatio="none"></svg>
    ${ART ? `<img class="rmb-prop is-camera" src="${ART}mv_camera.webp" alt="" draggable="false">` : ''}
  </div></div>
  <button type="button" class="rmb-close" aria-label="關閉走位編排">${fa('fa-arrow-left')}<span>回 CD 盒</span></button>
  <div class="rmb-mon">${ART ? `<img class="rmb-mon-img" src="${ART}mv_monitor.webp" alt="" draggable="false">` : ''}
    <div class="rmb-cam" data-s="cam"><div class="rmb-cam-in" data-s="camin"></div><p class="rmb-mon-top"><i></i><b data-s="monmode"></b><span data-s="monsec"></span></p></div>
    <button type="button" class="rmb-knob" data-a="knob" aria-label="換鏡頭"></button>
    <p class="rmb-mon-lbl">鏡頭 <b data-s="camcap"></b></p>
    <div class="rmb-chips" data-s="cams" hidden></div>
  </div>
  <button type="button" class="rmb-cliptab" data-a="clip">${fa('fa-clipboard')}場記本</button>
  <div class="rmb-clip"><i class="rmb-nail" aria-hidden="true"></i><i class="rmb-nail" aria-hidden="true"></i><i class="rmb-nail" aria-hidden="true"></i><i class="rmb-nail" aria-hidden="true"></i>
    <div class="rmb-paper">
      <h3>場記本</h3>
      <label class="rmb-sel"><span>場景</span><select data-s="scene" aria-label="MV 場景">${SCENES.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}<option value="gen">這首歌生成的</option></select></label>
      ${o.genScene ? `<button type="button" class="rmb-btn is-gen" data-a="gen">${fa('fa-wand-magic-sparkles')}照這首歌生成（1 通）</button>` : ''}
      <label class="rmb-sel"><span>套隊形</span><select data-s="preset" aria-label="套一個隊形"><option value="">挑一個…</option>${Object.keys(PRESETS).map(k => `<option>${k}</option>`).join('')}<option value="__prev">照上一段</option></select></label>
      <div class="rmb-checks" data-s="checks"></div>
      <p class="rmb-score" data-s="score"></p>
    </div>
  </div>
  <div class="rmb-strip">
    <div class="rmb-pv"><button type="button" class="rmb-btn is-pv" data-a="one">${fa('fa-play')}預演</button><button type="button" class="rmb-btn is-all" data-a="all">${fa('fa-film')}整首</button></div>
    <div class="rmb-secs" data-s="secs"></div>
    <button type="button" class="rmb-slate" data-a="save" aria-label="存分鏡，開拍">${ART ? `<img src="${ART}mv_slate.webp" alt="" draggable="false">` : ''}<b>${o.onShoot ? `<small>存分鏡</small><span>${fa('fa-video')}開拍</span>` : fa('fa-check') + '存分鏡'}</b></button>
  </div>
  <small class="rmb-tip">拖人＝站位・拖小圓點＝怎麼繞過去（雙擊改回直走）・點一下人＝這段 C 位</small>
</div>`;
        host.appendChild(root);
        const $ = (k) => root.querySelector(`[data-s="${k}"]`);
        const floor = $('floor'), paths = $('paths'), handles = $('handles'), ppl = $('ppl'), camIn = $('camin'), NS = 'http://www.w3.org/2000/svg';
        const el = (t, a, p) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
        // 片場一點（0～1 的地板座標）↔ 照片上的位置（照片寬高的比例）。反過來沒有公式，用牛頓法從現在的位置找回去（透視只差一點點，幾步就收）
        const SX = 1000, SY = 667, PX = (q) => [q.x * SX, q.y * SY];
        function invFrac(fx, fy, p0) {
            let p = (p0 || [0.5, 0.5]).slice();
            for (let k = 0; k < 8; k++) {
                const f = toFrac(p), e = 0.002, fa = toFrac([p[0] + e, p[1]]), fb = toFrac([p[0], p[1] + e]);
                const a = (fa.x - f.x) / e, b = (fb.x - f.x) / e, c = (fa.y - f.y) / e, d = (fb.y - f.y) / e, det = a * d - b * c;
                if (!det) break;
                const rx = fx - f.x, ry = fy - f.y;
                p = [clamp(p[0] + (d * rx - b * ry) / det, 0.03, 0.97), clamp(p[1] + (-c * rx + a * ry) / det, 0.02, 0.97)];
            }
            return p;
        }
        const DOLL = {};
        if (o.dollSvg) members.forEach(m => Promise.resolve(o.dollSvg(m)).then(svg => { if (!svg || !alive) return; DOLL[m.id] = svg; const d = ppl.querySelector(`[data-m="${m.id}"] .rmb-man-doll`); if (d) d.innerHTML = svg; }).catch(() => {}));

        async function loadScene() {
            setFloor();
            const sc = block.scene || {};
            $('scene').value = sc.id === 'gen' && sc.key ? 'gen' : (SCENES.find(x => x.id === sc.id) ? sc.id : SCENES[0].id);
            let u = '';
            try { u = o.sceneUrl ? await o.sceneUrl(sc) : ''; } catch (e) { u = ''; }
            if (!u) u = (SCENES.find(x => x.id === sc.id) || SCENES[0]).url;
            sceneUrl = u;
            $('bg').src = u;
            const bg = camIn.querySelector('.rmb-cam-bg');
            if (bg) bg.src = u;
            paintSecs();
        }
        // 片場：這段每個人站哪（腳下打 X、C 位一圈金光）、從上一段怎麼走過來（虛線＋小圓點）、攝影機照向哪
        function paintFloor() {
            paths.innerHTML = ''; handles.innerHTML = '';
            const f = posAt(block, secs, cur, ids, faceId), b = secOf(block, secs[cur]);
            const corner = [[0, 0], [1, 0], [1, 1], [0, 1]].map(q => PX(toFrac(q)));
            el('polygon', { points: corner.map(q => q.join(',')).join(' '), fill: '#f5d27a08', stroke: '#f5d27a', 'stroke-opacity': 0.25, 'stroke-dasharray': '6 6', 'vector-effect': 'non-scaling-stroke' }, paths);
            const ct = camTarget(block, secs[cur], ids, faceId, (id) => { const q = toFrac(f[id]), h = tall(q.y); return { x: q.x, y: q.y - h * 0.55, h }; }, 0) || { s: 1.12, x: 0.5, y: 0.5 };
            const lens = [430, 0.66 * SY], tx = clamp(ct.x, 0.04, 0.96) * SX, ty = clamp(ct.y, 0.1, 0.9) * SY, w = 260 / clamp(ct.s || 1.12, 1, 2.6);
            el('polygon', { points: `${lens[0]},${lens[1]} ${tx - w},${ty} ${tx + w},${ty}`, fill: '#f5d27a', opacity: 0.13 }, paths);
            el('polygon', { points: `${lens[0]},${lens[1]} ${tx - w},${ty} ${tx + w},${ty}`, fill: 'none', stroke: '#f5d27a', 'stroke-opacity': 0.5, 'vector-effect': 'non-scaling-stroke' }, paths);
            if (cur > 0) {
                const pf = posAt(block, secs, cur - 1, ids, faceId);
                ids.forEach(id => {
                    const a = pf[id], z = f[id], wv = b && b.bend && b.bend[id], mid = wv || [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2];
                    if (!wv && dist(a, z) < 0.04) return;   // 這段沒換位置：沒有路線可以繞
                    const A = PX(toFrac(a)), M = PX(toFrac(mid)), Z = PX(toFrac(z));
                    el('circle', { cx: A[0], cy: A[1], r: 9, fill: col(id), opacity: 0.35, stroke: '#fff', 'stroke-dasharray': '3 3', 'vector-effect': 'non-scaling-stroke' }, paths);
                    el('polyline', { points: [A, M, Z].map(q => q.join(',')).join(' '), fill: 'none', stroke: '#f5d27a', 'stroke-width': 3, 'stroke-dasharray': '10 8', 'vector-effect': 'non-scaling-stroke' }, paths);
                    const h = el('circle', { cx: M[0], cy: M[1], r: wv ? 8 : 6, fill: '#fff', stroke: col(id), 'stroke-width': 3, class: 'rmb-bend', 'vector-effect': 'non-scaling-stroke' }, handles);   // 小圓點放在人上面一層，被人擋住也點得到
                    h.dataset.bend = id;
                });
            }
            const c = centerAt(block, secs, cur, ids, faceId), sing = singOf(secs[cur]);
            ppl.innerHTML = ids.slice().sort((x, y) => f[x][1] - f[y][1]).map(id => {
                const q = toFrac(f[id]), h = tall(q.y);
                return `<div class="rmb-man${id === c ? ' is-c' : ''}${sing.includes(id) ? ' is-sing' : ''}" data-m="${esc(id)}" style="--x:${(q.x * 100).toFixed(2)}%;--y:${(q.y * 100).toFixed(2)}%;--h:${(h * 100 * 1.1).toFixed(2)}%;--c:${col(id)}"><span class="rmb-man-x"></span><span class="rmb-man-doll">${DOLL[id] || `<i class="rmb-man-blob">${esc(short(id))}</i>`}</span><b class="rmb-man-n">${esc(short(id))}</b>${id === c ? '<em class="rmb-man-c">C 位</em>' : ''}</div>`;
            }).join('');
        }
        const singOf = (s) => Array.isArray(s.sing) ? s.sing : s.sing === 'all' ? ids : [];
        // 監看螢幕：場景圖＋每人一個代表（站得越前越大），照這段的鏡頭放大、移過去；旋鈕底下寫現在是哪種鏡頭
        function paintCam() {
            const f = posAt(block, secs, cur, ids, faceId), s = secs[cur];
            if (!camIn.querySelector('.rmb-cam-bg')) camIn.innerHTML = `<img class="rmb-cam-bg" alt="" draggable="false"${sceneUrl ? ` src="${esc(sceneUrl)}"` : ''}><div class="rmb-cam-ppl"></div>`;
            const cp = camIn.querySelector('.rmb-cam-ppl'), sing = singOf(s);
            const c = centerAt(block, secs, cur, ids, faceId);
            cp.innerHTML = ids.slice().sort((a, b) => f[a][1] - f[b][1]).map(id => {
                const p = toFrac(f[id]), h = tall(p.y);
                return `<span class="rmb-cam-man${sing.includes(id) ? ' is-sing' : ''}${id === c ? ' is-c' : ''}" style="--x:${(p.x * 100).toFixed(2)}%;--y:${(p.y * 100).toFixed(2)}%;--h:${(h * 100).toFixed(2)}%;--c:${col(id)}"><i>${esc(short(id))}</i></span>`;
            }).join('');
            const posH = (id) => { const p = toFrac(f[id]), h = tall(p.y); return { x: p.x, y: p.y - h * 0.55, h }; };
            const ct = camTarget(block, s, ids, faceId, posH, 0);
            const t = ct || (s.k === 'v1' || s.k === 'v2' ? upperOf(sing.length ? sing : ids, posH, false) : null) || { s: 1.12, x: 0.5, y: 0.55 };   // 自動的主歌＝跟唱的人，跟 MV 那邊同一種拍法（上半身）
            const sc = clamp(t.s, 1, 2.8), tx = clamp(0.5 - t.x * sc, 1 - sc, 0), ty = clamp(0.5 - t.y * sc, 1 - sc, 0);
            camIn.style.setProperty('--s', sc.toFixed(3)); camIn.style.setProperty('--tx', (tx * 100).toFixed(2) + '%'); camIn.style.setProperty('--ty', (ty * 100).toFixed(2) + '%');
            const b = secOf(block, s), mode = b ? (b.cam | 0) : 0, auto = s.k === 'v1' || s.k === 'v2' ? '跟唱的人' : '全景';
            $('camcap').textContent = mode ? CAMS[mode] : '自動（' + auto + '）';
            $('monmode').textContent = mode ? CAMS[mode] : auto;
            $('monsec').textContent = s.name + (ids.length > 1 ? '・C 位 ' + nm(c) : '');
        }
        function paintSide() {
            const b = secOf(block, secs[cur]), mode = b ? (b.cam | 0) : 0;
            $('cams').innerHTML = CAMS.slice(0, 4).map((n, i) => `<button type="button" class="rmb-chip${mode === i ? ' is-on' : ''}" data-cam="${i}">${n}</button>`).join('');
            const cs = checks(block, secs, cur, ids, faceId, nm), c = centerAt(block, secs, cur, ids, faceId);
            $('checks').innerHTML = `<p class="rmb-ck-h"><b>${esc(secs[cur].name)}</b>　C 位：${esc(nm(c))}</p>` + cs.map(x => `<p class="${x.ok ? 'is-ok' : 'is-bad'}">${fa(x.ok ? 'fa-check' : 'fa-xmark')}${esc(x.t)}</p>`).join('');
        }
        // 分鏡條：每段一格縮圖（場景＋每個人一個點），底下段落名和狀態
        function paintSecs() {
            $('secs').innerHTML = secs.map((s, i) => {
                const cs = checks(block, secs, i, ids, faceId), bad = cs.filter(x => !x.ok).length, own = !!block.secs[s.key];
                const who = s.sing === 'all' ? '全員' : Array.isArray(s.sing) ? s.sing.map(short).join('、') + ' 唱' : '沒人唱';
                const f = posAt(block, secs, i, ids, faceId), c = centerAt(block, secs, i, ids, faceId);
                const dots = ids.map(id => { const q = toFrac(f[id]); return `<i style="--x:${(q.x * 100).toFixed(1)}%;--y:${(q.y * 100).toFixed(1)}%;--c:${col(id)}"${id === c ? ' class="is-c"' : ''}></i>`; }).join('');
                return `<button type="button" class="rmb-sec${i === cur ? ' is-on' : ''}" data-sec="${i}"><span class="rmb-sec-pic">${sceneUrl ? `<img src="${esc(sceneUrl)}" alt="" draggable="false">` : ''}${dots}</span><b>${esc(s.name)}</b><small>${esc(who)}・${own ? (bad ? `<em class="is-bad">${bad} 個問題</em>` : '<em class="is-ok">OK</em>') : '照上一段'}</small></button>`;
            }).join('');
            const on = $('secs').querySelector('.is-on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        }
        function paintScore() { const r = score(block, secs, ids, faceId); $('score').innerHTML = `走位分 <b>${r.ok}／${r.all}</b>・MV 品質 +${r.pts}`; }
        function paint() { paintSecs(); paintFloor(); paintCam(); paintSide(); paintScore(); }

        // ── 拖人、拖路線點、點人＝C 位
        let drag = null;
        const pt = (e, p0) => { const r = floor.getBoundingClientRect(); return invFrac((e.clientX - r.left) / (r.width || 1), (e.clientY - r.top) / (r.height || 1), p0); };
        floor.addEventListener('pointerdown', (e) => {
            const g = e.target.closest('[data-m], [data-bend]');
            if (!g) return;
            e.preventDefault();
            drag = { m: g.dataset.m || null, b: g.dataset.bend || null, x: e.clientX, y: e.clientY, moved: false };
            try { floor.setPointerCapture(e.pointerId); } catch (x) {}
        });
        floor.addEventListener('pointermove', (e) => {
            if (!drag) return;
            if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 4) drag.moved = true;
            if (!drag.moved) return;
            const b = ensure(cur), p = pt(e, drag.m ? b.pos[drag.m] : b.bend[drag.b]);
            if (drag.m) b.pos[drag.m] = p; else b.bend[drag.b] = p;
            dirty = true; paintFloor(); paintCam();
        });
        const up = () => {
            if (!drag) return;
            if (!drag.moved && drag.m) { const b = ensure(cur); b.c = b.c === drag.m ? '' : drag.m; dirty = true; }
            drag = null; paint();
        };
        floor.addEventListener('pointerup', up); floor.addEventListener('pointercancel', up);
        floor.addEventListener('dblclick', (e) => { const h = e.target.closest('[data-bend]'); if (!h) return; const b = ensure(cur); delete b.bend[h.dataset.bend]; dirty = true; paint(); });
        root.addEventListener('change', async (e) => {
            const t = e.target;
            if (t === $('scene')) {
                if (t.value === 'gen') { if (!(block.scene && block.scene.key)) { t.value = block.scene.id === 'gen' ? 'gen' : block.scene.id; if (o.toast) o.toast('還沒生成過，先按「照這首歌生成」', 'bad'); return; } block.scene = { id: 'gen', key: block.scene.key }; }
                else block.scene = Object.assign({}, block.scene, { id: t.value });
                dirty = true; await loadScene(); paint(); return;
            }
            if (t === $('preset')) {
                const v = t.value; t.value = '';
                if (!v) return;
                const b = ensure(cur);
                if (v === '__prev') { if (cur > 0) b.pos = posAt(block, secs, cur - 1, ids, faceId); }
                else b.pos = presetPos(v, ids, faceId);
                b.bend = {}; dirty = true; paint();
            }
        });
        let busy = false;
        root.addEventListener('click', async (e) => {
            const t = e.target;
            const sb = t.closest('[data-sec]'); if (sb) { cur = +sb.dataset.sec; paint(); return; }
            const cb = t.closest('[data-cam]'); if (cb) { const b = ensure(cur); b.cam = +cb.dataset.cam; dirty = true; $('cams').hidden = true; paint(); return; }
            const pk = root.querySelector('.rmb-chips'); if (pk && !pk.hidden && !t.closest('.rmb-chips, .rmb-knob')) pk.hidden = true;   // 鏡頭單子開著：點別處收起來
            if (t.closest('.rmb-close')) { close(); return; }
            const a = t.closest('[data-a]'); if (!a) return;
            const k = a.dataset.a;
            if (k === 'knob') { $('cams').hidden = !$('cams').hidden; return; }
            if (k === 'clip') { root.classList.toggle('is-clip'); return; }
            if (k === 'one' || k === 'all') { if (o.onPreview) o.onPreview(JSON.parse(JSON.stringify(block)), k === 'one' ? secs[cur].key : ''); return; }
            if (k === 'save') {
                const r = score(block, secs, ids, faceId); if (o.onSave) o.onSave(JSON.parse(JSON.stringify(block)), r); dirty = false;
                if (o.onShoot) { const go = o.onShoot; await close(); go(); }   // 走位定了：換到掌鏡全畫面
                return;
            }
            if (k === 'gen' && o.genScene && !busy) {
                busy = true; a.disabled = true; const old = a.innerHTML; a.innerHTML = fa('fa-spinner fa-spin') + '在畫場景…';
                try { const r = await o.genScene(); if (r && r.key) { block.scene = { id: 'gen', key: r.key }; dirty = true; await loadScene(); paint(); } }
                catch (x) { if (o.toast) o.toast('場景沒畫出來：' + String((x && x.message) || x).slice(0, 60), 'bad'); }
                busy = false; if (a.isConnected) { a.disabled = false; a.innerHTML = old; }
            }
        });
        let alive = true;
        async function close() {
            if (!alive) return;
            if (dirty) { const A = win.AUI || window.AUI; if (A && A.confirm && !(await A.confirm('走位還沒存，直接關掉嗎？'))) return; }
            alive = false; root.remove(); if (o.onClose) o.onClose();
        }
        loadScene().then(() => { if (alive) paintCam(); });
        requestAnimationFrame(() => { const sb = $('stagebox'); if (sb && sb.scrollWidth > sb.clientWidth) sb.scrollLeft = (sb.scrollWidth - sb.clientWidth) / 2; });   // 手機直的：片場比窗寬，一開始對著中間
        paint();
        return { close, get _block() { return block; }, get _secs() { return secs; } };   // _block、_secs：測試用
    }

    win.OS_RAW_MVBLOCK = { SCENES, CAMS, secList, planOf, camTarget, upperOf, floorOf, checks, score, sceneOf, posAt, open };
    if (win !== window) window.OS_RAW_MVBLOCK = win.OS_RAW_MVBLOCK;
})();
