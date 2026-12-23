/* aurelia_gate.js — 開場：連線入口 → 行李箱 → 回到奧瑞亞。整層蓋在最上面（#aurelia-gate），樣式 css/aurelia_gate.css。
   由實驗室 D:\Vproject\AURELIA_RUNNER_LAB 的 gate.html＋login.html 搬來，拿掉測試面板；海和聲音在 core/aurelia_void_sea.js。

   什麼時候播（AureliaGate.auto）：
   - 兩邊都只有第一次（網頁版 index.html 開機完成時叫，開機層留在入口下方；酒館 index.js 第一次掛上大廳那一刻叫）。
     手機把網頁版收掉再開是家常便飯，每次都播會一直回到連線入口。之後要看按大廳設置的「播放開場」。
   - 大廳設置的「每次啟動都播開場」（AUTO_KEY＝'every'，預設關）打開，兩邊才每次播；AUTO_KEY＝'0'＝連第一次都不播。
   行李箱只認兩樣東西，都是奧瑞亞原本就有的，這裡不另存一份：
   - 名字：酒館＝使用者角色（OS_PERSONA，只讀）；網頁版＝吊牌可以改，出發時寫回目前那個人設（OS_PERSONA.setName）。
   - 樣子：大廳那個小人（LobbyStage.playerLook，裝扮頁換過的造型，沒有就是剪影）。按「到裝扮頁換樣子」＝回到大廳後開裝扮頁。
   SEEN_KEY 記第一次走完的時間：有它＝回訪（吊牌、標題、托運單的字換成回訪那套）。

   兩種演法（decide 決定）：
   - 完整版：真正第一次來的人（沒有 SEEN_KEY，也沒有自己講過話的大廳存檔；查存檔逾時＝當老玩家）。
     一打開就是行李箱 → 出發 → 穿梭（TRAV 秒）→ 壞掉＋撕開空間（core/aurelia_gate_rift.js）→ 雨夜 → 全黑 → 掉進 404 房
     （VoidTerminal.enter404Room，不播 404 那支開場片、柴郡先不講話）→ 開場收掉後接新玩家的橋接劇本（core/void/lobby_intro.js，
     LobbyIntro.play；略過開場也接，劇本自己有略過）。大廳設置「重看開場」也演完整版，但播完回原地、不接劇本。
   - 一般版：其他人。連線入口 → 行李箱 → 抵達，跟以前一樣；連線衝刺時偶爾（MINI_ODDS）打嗝三下（rift 的 mini）。 */
(function () {
'use strict';
const win = window.parent || window;
const doc = win.document;

const SEEN_KEY = 'aurelia_gate_seen_v1';
const AUTO_KEY = 'aurelia_gate_auto';     // 'every'＝每次啟動都播／'0'＝都不自動播／其他（含沒存過、舊的 '1'）＝只有第一次
const HZ = .6, DIVE = 2.4;
const W = 300, H = 200, D = 48, D2 = 24, T = 10;   // 行李箱：長、寬、箱身深、箱蓋深、殼厚
const CHIME_UP = [1, 1.125, 1.25, 1.5];            // 東西依序浮出來時的音高倍率：一、二、三、五度往上
const STEPS = ['離開地球 ONLINE', '對準座標', '行李交寄'];
const TRAV = 3.6, TRAV_STEPS = ['離開地球 ONLINE', '對準座標'];   // 完整版：正常穿梭幾秒才開始出狀況
const MINI_ODDS = .3;                                             // 一般版連線時打嗝的機率

let root = null, sea = null, timers = [], ivs = [], phase = 'off', resolveDone = null, busy = false;
let prep = null, rift = null;
const M = { full: false, land: false };   // 這次演哪一版、演完要不要掉進 404 房
const $ = (s) => root && root.querySelector(s);
const later = (f, ms) => timers.push(setTimeout(f, ms));
const sfx = () => win.VoidSfx || window.VoidSfx || null;
const play = (n, r) => { const s = sfx(); if (s) s.play(n, r); };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function isStandalone() { try { return !(win.SillyTavern && win.SillyTavern.getContext); } catch (e) { return true; } }
function seen() { try { return !!localStorage.getItem(SEEN_KEY); } catch (e) { return false; } }
function autoMode() { try { return localStorage.getItem(AUTO_KEY) || ''; } catch (e) { return ''; } }
function autoOn() { return autoMode() === 'every'; }
function personaName() {
    const P = win.OS_PERSONA || window.OS_PERSONA;
    let n = '';
    try { n = (P && P.getName && P.getName()) || ''; } catch (e) {}
    if (!n) { try { n = (win.OS_API && win.OS_API.getGlobalUserName && win.OS_API.getGlobalUserName()) || ''; } catch (e) {} }
    n = String(n || '').trim();
    return (n === 'User') ? '' : n;   // 網頁版沒取過名字時人設叫 User，吊牌當空的讓她寫
}

/* ================= 外殼 ================= */
function build() {
    root = doc.createElement('div');
    root.id = 'aurelia-gate';
    root.innerHTML =
        '<canvas class="ag-sea"></canvas>' +
        '<div class="ag-gate-page">' +
            '<div class="ag-haze"></div>' +
            '<main class="ag-hero">' +
                '<h1 class="ag-h1">NEXUS PARALLAX</h1>' +
                '<div class="ag-h2">視差 · 奧瑞亞</div>' +
                '<div class="ag-rule"></div>' +
                '<button class="ag-ring" type="button"><i></i><i></i>連線</button>' +
                '<div class="ag-back"></div>' +
            '</main>' +
            '<div class="ag-status"></div>' +
            '<div class="ag-hud l"></div><div class="ag-hud r"></div>' +
        '</div>' +
        '<div class="ag-case-page">' +
            '<main class="ag-wrap">' +
                '<section class="ag-left">' +
                    '<div class="ag-brand">NEXUS PARALLAX</div>' +
                    '<div class="ag-brand2"></div>' +
                    '<div class="ag-scene" title="點行李箱打開"><div class="ag-shadow"></div><div class="ag-float"><div class="ag-case"></div></div></div>' +
                    '<div class="ag-tagbox"><div class="ag-string"></div>' +
                        '<div class="ag-tag"><small>行李吊牌 · 旅客</small><input class="ag-name" maxlength="12" placeholder="寫上你的名字" autocomplete="off"><div class="ag-src"></div></div>' +
                    '</div>' +
                    '<div class="ag-hint"></div>' +
                '</section>' +
                '<section class="ag-panel">' +
                    '<div class="ag-ptitle"></div>' +
                    '<div class="ag-psub"></div>' +
                    '<div class="ag-it"><div class="ag-card ag-slip">' +
                        '<h4>托運單 · BAGGAGE</h4>' +
                        '<div class="ag-row"><span>旅客</span><b class="ag-sname">—</b></div>' +
                        '<div class="ag-row"><span>出發地</span><b>地球 ONLINE</b></div>' +
                        '<div class="ag-row"><span>抵達</span><b>視差 · 奧瑞亞</b></div>' +
                        '<div class="ag-row"><span>內容物</span><b>本人</b></div>' +
                        '<div class="ag-stamp">待確認</div>' +
                    '</div></div>' +
                    '<div class="ag-it"><div class="ag-card ag-lookcard">' +
                        '<div class="ag-lbl">小人的樣子</div>' +
                        '<div class="ag-looks"></div>' +
                        '<button class="ag-ghost ag-dress" type="button">到了再去造型店細調</button>' +
                    '</div></div>' +
                    '<div class="ag-it"><button class="ag-go" type="button">出發</button></div>' +
                '</section>' +
            '</main>' +
            '<div class="ag-flash"></div>' +
            '<div class="ag-line"></div>' +
            '<div class="ag-dest"><div class="d1"></div><div class="d2"></div><div class="d3"></div></div>' +
        '</div>' +
        '<div class="ag-white"></div>' +
        '<div class="ag-black"></div>' +
        '<div class="ag-toast"></div>' +
        '<button class="ag-skip" id="aurelia-gate-close" type="button" title="略過開場">略過</button>';
    doc.body.appendChild(root);
}

function teardown() {
    timers.splice(0).forEach(clearTimeout);
    ivs.splice(0).forEach(clearInterval);
    if (rift) { rift.destroy(); rift = null; }
    if (prep) { prep.close(300); prep = null; }
    if (sea) { sea.destroy(); sea = null; }
    win.removeEventListener('resize', fitHz);
    if (root) { root.remove(); root = null; }
    phase = 'off';
}
function finish(result) {
    const s = sfx(); if (s) s.fade(900);
    if (!root) return;
    root.classList.add('ag-out');
    const r = root;
    const revealed = new Promise(resolve => setTimeout(() => {
        if (root === r) teardown();
        resolve();
    }, 950));
    const done = resolveDone; resolveDone = null;
    if (done) done(result || { skipped: true });
    // 掉進 404 的那一次：開場收掉後演橋接劇本；挑了「到了先開造型店」的，劇本演完才開
    if (result && result.landed404) {
        const wantDress = C.wantDress;
        // 黑幕淡出時先擺好演員；幕收完的同一拍才開始掉落。
        const LI = win.LobbyIntro || window.LobbyIntro;
        const run = LI?.play ? LI.play({ revealed }) : revealed;
        _introRun = true;
        run.catch(() => {}).then(() => { _introRun = false; if (wantDress) setTimeout(openDress, 400); });
    }
}
function fitHz() { if (root) root.style.setProperty('--ag-hz', Math.round(win.innerHeight * HZ) + 'px'); }
let _tt = 0;
function toast(t) { const e = $('.ag-toast'); if (!e) return; e.textContent = t; e.classList.add('show'); clearTimeout(_tt); _tt = setTimeout(() => e.classList.remove('show'), 2400); }

/* ================= 第一頁：連線入口 ================= */
const SFX_OF = { pick: 'pick', ripple: 'ripple', signal: 'ping' };
function startGate() {
    phase = 'gate';
    const VS = win.VoidSea || window.VoidSea;
    sea = VS ? VS.mount($('.ag-sea'), { horizon: HZ, params: { space: 'white', sea: 'dots', amp: 55, speed: 35, ghost: true, air: true, sig: true },
        on: ev => { if (SFX_OF[ev]) play(SFX_OF[ev]); } }) : null;
    fitHz(); win.addEventListener('resize', fitHz);
    const n = personaName();
    const back = $('.ag-back');
    if (seen() && n) { back.append('上次的旅客　'); const b = doc.createElement('b'); b.textContent = n; back.append(b); }
    const hud = () => {
        if (!sea || !root) return;
        const c = sea.cam;
        $('.ag-hud.l').innerHTML = 'X <b>' + (c.x >= 0 ? '+' : '') + c.x.toFixed(1) + '</b>　Z <b>' + c.z.toFixed(1).padStart(7, '0') + '</b>';
    };
    const clock = () => { if (!root) return; const d = new Date(); $('.ag-hud.r').innerHTML = '地球 ONLINE　<b>' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + '</b>'; };
    hud(); clock(); ivs.push(setInterval(hud, 100), setInterval(clock, 20000));
    const s = sfx(); if (s) s.ambient();
    $('.ag-ring').onclick = connect;
}
function say(t) { const el = $('.ag-status'); el.textContent = t; el.classList.add('show'); play('step'); }
function connect() {
    if (phase !== 'gate' || (sea && sea.phase !== 'idle')) return;
    phase = 'diving';
    if (sea) sea.dive(DIVE);
    root.classList.add('ag-going');
    play('connect');
    const s = sfx(); if (s) s.fade(1900);   // 背景在衝刺途中淡掉，全白那刻剛好是靜的；抵達那一聲在行李箱那頁播
    const reduce = !sea || sea.reduce;
    if (!reduce) play('dive');
    if (reduce) { $('.ag-white').classList.add('show'); later(startCase, 750); return; }
    STEPS.forEach((t, i) => later(() => say(i === 1 && sea.pick ? t + '　' + win.VoidSea.coord(sea.pick.X, sea.pick.Z) : t), i * 650));
    const AR = win.AureliaRift || window.AureliaRift;
    if (AR && Math.random() < MINI_ODDS) {   // 偶爾訊號不穩：打嗝三下就好，不壞、不撕
        prep = AR.prepare({ only: ['glitch'] });
        later(() => { if (root && sea) rift = prep.run(root, sea, { mini: true }); }, 250);
    }
    later(() => sea.signalAhead(), 650);    // 「對準座標」那一句出來時送一道訊號帶路
    later(() => { $('.ag-status').classList.remove('show'); $('.ag-white').classList.add('show'); }, DIVE * 1000 - 650);
    later(startCase, DIVE * 1000 + 120);
}

/* ================= 第二頁：行李箱 ================= */
const C = { first: true, name: '', host: 'pwa', look: null, cur: null, own: false, pick: null, wantDress: false };
/* 預設的樣子＝書咖常客拍好的走路圖（素材庫 cafe_dolls_v1/walk，3×4：往下／往左／往右／往上 × 踏一步／站著／踏另一步），
   跟大廳主角換造型的走路圖同一種格式，挑了直接存成主角的造型；網頁版、朋友的酒館（拿不到衣櫥）也看得到。
   ref 跟 lobby_cafe_regulars.js 的 DOLL_REF 同一個 commit。頭髮顏色、細的髮型之後在理髮店／裝扮頁換 */
const DOLL_BASE = 'https://cdn.jsdelivr.net/gh/nancywang3641/sound-files@488343b4479f44171a5675cd4d62db3640387db7/cafe_dolls_v1/walk/';
// 只留一男一女，其他樣子到造型店、裝扮頁挑。要用沒有常客在用的（常客的 look 在 os_cafe_regulars.js 的名冊）：用了常客那套，他來書咖會跟主角撞臉
const PRESETS = ['traveler-man', 'wealthy-woman'];
const NPC_H = 209, PLAYER_H = 190;   // 常客那格多高／主角多高（lobby_cafe_regulars.js、lobby_stage.js）：挑了常客的圖，主角跟常客一樣大
const presetSkin = (id) => ({ kind: 'sheet', ref: { url: DOLL_BASE + id + '.webp' }, preset: id, smooth: true, hk: +(NPC_H / PLAYER_H).toFixed(3) });
function face(cls, st) { const d = doc.createElement('div'); d.className = 'ag-face ' + cls; Object.assign(d.style, st); return d; }
function walls(parent, w, h, d, pre) {
    const f = {
        wf: face(pre + ' ag-wf', { left: 0, top: (h - d) + 'px', width: w + 'px', height: d + 'px', transformOrigin: '50% 100%', transform: 'rotateX(-90deg)' }),
        wb: face(pre + ' ag-wb', { left: 0, top: 0, width: w + 'px', height: d + 'px', transformOrigin: '50% 0', transform: 'rotateX(90deg)' }),
        wl: face(pre + ' ag-wl', { left: 0, top: 0, width: d + 'px', height: h + 'px', transformOrigin: '0 50%', transform: 'rotateY(-90deg)' }),
        wr: face(pre + ' ag-wr', { left: (w - d) + 'px', top: 0, width: d + 'px', height: h + 'px', transformOrigin: '100% 50%', transform: 'rotateY(90deg)' }),
    };
    Object.values(f).forEach(e => parent.appendChild(e)); return f;
}
function shell(parent, w, h, d, pre, rimZ) {
    const out = walls(parent, w, h, d, pre);                         // 外牆
    const inner = doc.createElement('div'); inner.className = 'ag-inwrap';   // 內牆：往內縮 T，讓殼有兩層
    Object.assign(inner.style, { left: T + 'px', top: T + 'px', width: (w - 2 * T) + 'px', height: (h - 2 * T) + 'px' });
    parent.appendChild(inner); walls(inner, w - 2 * T, h - 2 * T, d, 'ag-inw');
    const rim = face('ag-rimband', { transform: 'translateZ(' + rimZ + 'px)' });   // 牆頂的厚度邊
    rim.style.setProperty('--t', T + 'px'); parent.appendChild(rim);
    return out;
}
function buildCase() {
    const cs = $('.ag-case');
    const floor = face('ag-floor', {}); floor.innerHTML = '<div class="ag-glow"></div>'; cs.appendChild(floor);
    cs.appendChild(face('ag-bottom', { transform: 'translateZ(-1px)' }));
    const bw = shell(cs, W, H, D, 'ag-bw', D);
    bw.wf.innerHTML = '<div class="ag-handle"></div><div class="ag-latch l1"></div><div class="ag-latch l2"></div><i class="ag-cg cl"></i><i class="ag-cg cr"></i>';
    const lid = doc.createElement('div'); lid.className = 'ag-lid'; cs.appendChild(lid);
    const llin = face('ag-llin', {}); llin.innerHTML = '<div class="ag-pocket">隨身口袋</div><div class="ag-strap"></div>'; lid.appendChild(llin);
    const lw = shell(lid, W, H, D2, 'ag-lw', 0);
    lw.wf.innerHTML = '<i class="ag-cg cl"></i><i class="ag-cg cr"></i>';
    const top = face('ag-ltop', {});
    top.innerHTML = '<div class="ag-rim"></div><div class="ag-st"></div><div class="ag-st s2"></div>' +
        '<div class="ag-stk earth">地球<br>ONLINE</div><div class="ag-stk n404">404</div><div class="ag-stk np">NEXUS PARALLAX</div>';
    lid.appendChild(top);
    const mc = doc.createElement('div'); mc.className = 'ag-mc'; cs.appendChild(mc);
}
/* 小人的樣子：走路圖取第一列中間那格（朝下站好），單張圖整張放。
   素材庫的圖 jsDelivr 偶爾 403（倉庫超過上限時隨機擋）：先用一張 Image 試，載不到換抓 GitHub raw，跟大廳一樣 */
function rawOf(u) {
    const m = /^https:\/\/(?:cdn|fastly|testingcf|gcore)\.jsdelivr\.net\/gh\/([^/]+)\/([^@/]+)@([^/]+)\/(.+)$/.exec(u);
    return m ? 'https://raw.githubusercontent.com/' + m[1] + '/' + m[2] + '/' + m[3] + '/' + m[4] : '';
}
function paintLook(box, L) {
    box.textContent = '';
    if (!L || (!L.sheet && !L.src)) return;
    const u = L.sheet || L.src, im = new Image();
    const put = (url) => {
        if (L.sheet) { const d = doc.createElement('div'); d.className = 'ag-sheet'; d.style.backgroundImage = 'url("' + url.replace(/"/g, '%22') + '")'; box.replaceChildren(d); }
        else { const i = doc.createElement('img'); i.alt = ''; i.src = url; box.replaceChildren(i); }
    };
    im.onload = () => put(im.src);
    im.onerror = () => { const r = rawOf(u); if (r && im.src !== r) im.src = r; };
    im.src = u;
}
const lookOf = (k) => k ? { sheet: DOLL_BASE + k + '.webp' } : C.look;
async function loadLook() {
    const LS = win.LobbyStage || window.LobbyStage;
    try { C.look = (LS && LS.playerLook) ? await LS.playerLook() : null; } catch (e) { C.look = null; }
    C.own = false;
    try { const sk = LS && LS._b && LS._b.skins ? LS._b.skins()['player'] : null; C.cur = (sk && sk.preset && PRESETS.indexOf(sk.preset) >= 0) ? sk.preset : null; C.own = !!sk && !C.cur; } catch (e) { C.cur = null; }
    if (!root) return;
    C.pick = C.cur || (C.first && !C.own ? PRESETS[0] : null);   // 第一次來、還沒有造型的人先擺第一位，不拿剪影出發
    renderLooks();
}
// 一排可以挑的樣子：預設那兩位；自己配過別的造型的人，前面多一格現在的樣子（不然看一次開場就回不去）
function renderLooks() {
    const row = $('.ag-looks'); if (!row) return;
    row.textContent = '';
    const keys = (C.own ? [''] : []).concat(PRESETS);
    keys.forEach(k => {
        const b = doc.createElement('button');
        b.type = 'button'; b.className = 'ag-th' + ((C.pick || '') === k ? ' on' : ''); b.dataset.k = k;
        b.title = k ? '換成這個樣子' : '現在的樣子';
        b.onclick = () => { C.pick = k || null; row.querySelectorAll('.ag-th').forEach(x => x.classList.toggle('on', x === b)); paintLook($('.ag-mc'), lookOf(C.pick)); play('chime', 1.5); };
        paintLook(b, lookOf(k || null));
        row.appendChild(b);
    });
    paintLook($('.ag-mc'), lookOf(C.pick));
}
// 出發時：挑了跟現在不一樣的預設樣子＝存成主角的造型，大廳裡那個小人馬上換
function saveLook() {
    if (!C.pick || C.pick === C.cur) return;
    const LS = win.LobbyStage || window.LobbyStage, b = LS && LS._b;
    if (!b || !b.saveSkin) return;
    if (!b.saveSkin('player', presetSkin(C.pick))) return;
    try { const p = LS._S && LS._S.player; if (p && b.applySkin) b.applySkin(p, 'player'); } catch (e) { console.warn('[開場] 大廳小人沒換成', e); }
}
function renderTag() {
    const inp = $('.ag-name');
    if (C.host === 'tavern') {
        inp.value = C.name; inp.readOnly = true;
        $('.ag-src').textContent = '名字跟著酒館的「使用者角色」走，這裡只讀。';
    } else {
        inp.value = C.name; inp.readOnly = false;
        $('.ag-src').textContent = C.first ? '第一次來，先在吊牌寫名字。' : '上次寫的名字。要改直接點。';
    }
    $('.ag-brand2').textContent = C.first ? '托運中的行李' : '你的行李';
    $('.ag-hint').textContent = C.first ? '點行李箱打開' : '點行李箱，回奧瑞亞';
}
function renderPanel() {
    const n = C.name.trim();
    $('.ag-sname').textContent = n || '—';
    if (C.first) {
        $('.ag-ptitle').textContent = '箱子裡是你';
        $('.ag-psub').textContent = '上一次被打包，是從地球 ONLINE 寄過來。看看自己的樣子，再出發。';
    } else {
        $('.ag-ptitle').textContent = '歡迎回來，' + n;
        $('.ag-psub').textContent = '行李還是上次那樣。直接走，或先去換個樣子。';
    }
}
function startCase() {
    if (!root) return;
    phase = 'case';
    if (sea) { sea.destroy(); sea = null; }
    root.classList.add('ag-p2');
    $('.ag-white').classList.remove('show');
    const a = doc.createElement('div'); a.className = 'ag-arrive';
    $('.ag-case-page').appendChild(a); a.addEventListener('animationend', () => a.remove());
    // 背景的海：只當背景（不接點擊），浪小、幾乎不往前漂、不放空中座標和訊號；地平線放在箱子底下
    const VS = win.VoidSea || window.VoidSea;
    sea = VS ? VS.mount($('.ag-sea'), { horizon: .54, interactive: false, params: { space: 'white', sea: 'dots', amp: 30, speed: 10, ghost: true, air: false, sig: false } }) : null;
    const s = sfx(); if (s) { s.ambient(); s.play('arrive'); }
    C.first = !seen();
    C.host = isStandalone() ? 'pwa' : 'tavern';
    C.name = personaName();
    buildCase(); renderTag(); loadLook();
    const inp = $('.ag-name');
    $('.ag-scene').addEventListener('click', openCase);
    inp.addEventListener('click', () => { if (C.host === 'tavern') toast('要改名，到酒館的「使用者角色」改。這裡不另存一份。'); });
    inp.addEventListener('input', () => { if (C.host === 'pwa') C.name = inp.value; });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') openCase(); });
    $('.ag-go').onclick = depart;
    $('.ag-dress').onclick = () => {
        C.wantDress = !C.wantDress;
        const b = $('.ag-dress');
        b.classList.toggle('on', C.wantDress);
        b.textContent = C.wantDress ? '到了先開造型店 ✓' : '到了再去造型店細調';
    };
}
function burst() {
    const sc = $('.ag-scene');
    for (let i = 0; i < 16; i++) {
        const p = doc.createElement('span'); p.className = 'ag-pt';
        p.style.left = (120 + Math.random() * 120) + 'px'; p.style.top = (110 + Math.random() * 50) + 'px';
        p.style.animationDelay = (Math.random() * .6) + 's'; p.style.background = Math.random() < .5 ? '#8db8f2' : '#fff';
        sc.appendChild(p); setTimeout(() => p.remove(), 2400);
    }
}
function openCase() {
    if (phase !== 'case') return;
    if (!C.name.trim()) {
        const tag = $('.ag-tag');
        tag.classList.remove('shake'); void tag.offsetWidth; tag.classList.add('shake');
        toast(C.host === 'tavern' ? '酒館的使用者角色沒有名字。先去那邊取一個。' : '吊牌還空著。先寫名字，箱子才知道是誰的。');
        if (C.host === 'pwa') $('.ag-name').focus({ preventScroll: true });
        return;
    }
    phase = 'opening';
    $('.ag-name').blur();
    renderPanel();
    $('.ag-case').classList.add('ag-unlock'); play('latch');
    const wrap = $('.ag-wrap');
    later(() => {
        wrap.classList.add('ag-opened'); burst(); play('chime', .75);
        const f = $('.ag-flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
    }, 380);
    const items = [...root.querySelectorAll('.ag-it')];
    items.forEach((it, i) => later(() => { it.classList.add('show'); play('chime', CHIME_UP[Math.min(i, CHIME_UP.length - 1)]); }, 1300 + i * 260));
    later(() => { phase = 'open'; }, 1300 + items.length * 260);
}
function typeLine(txt) {
    const el = $('.ag-line'); el.textContent = ''; el.classList.add('show'); let i = 0;
    const iv = setInterval(() => {
        if (!root) { clearInterval(iv); return; }
        el.textContent = txt.slice(0, ++i);
        if (i >= txt.length) { clearInterval(iv); later(() => el.classList.remove('show'), 1500); }
    }, 90);
    ivs.push(iv);
}
function saveName() {
    if (C.host !== 'pwa') return;
    const n = C.name.trim();
    const P = win.OS_PERSONA || window.OS_PERSONA;
    if (n && P && P.setName && n !== personaName()) P.setName(n);
    const VT = win.VoidTerminal || window.VoidTerminal;
    if (n && VT && VT.setUserName) VT.setUserName(n);
}
function depart() {
    if (phase !== 'open') return;
    phase = 'leaving';
    const wasFirst = C.first;
    const showLine = Math.random() < .25;
    root.querySelectorAll('.ag-it').forEach(it => it.classList.remove('show'));
    $('.ag-mc').classList.add('jump'); play('jump');
    const wrap = $('.ag-wrap');
    later(() => { wrap.classList.add('ag-closing'); wrap.classList.remove('ag-opened'); }, 650);
    later(() => play('close'), 1180);   // 箱蓋 650 開始蓋、動畫 .55 秒，1200 落地；聲音檔開頭約 20ms 才到最大聲，提早一點放
    later(() => $('.ag-case').classList.remove('ag-unlock'), 1250);
    let t = 1500;
    if (showLine) { later(() => typeLine('上一次打包的人，帶走的是自己。'), t); t += 3300; }
    if (M.full) {
        const AR = win.AureliaRift || window.AureliaRift;
        if (M.land && C.pick) win.LobbyEmber?.prepare(C.pick);   // 穿梭期間準備選好的造型，落地不等載入
        if (AR) prep = AR.prepare({});   // 這一下是使用者點的，聲音現在建才出得了聲
        later(() => {
            saveName(); saveLook();
            const A = win.AUI || window.AUI;
            if (A && A.lsSet) A.lsSet(SEEN_KEY, String(Date.now()), '開場看過的紀錄');
            traverse();
        }, t);
        return;
    }
    later(() => {
        saveName(); saveLook();
        const A = win.AUI || window.AUI;
        if (A && A.lsSet) A.lsSet(SEEN_KEY, String(Date.now()), '開場看過的紀錄');
        $('.ag-dest .d1').textContent = wasFirst ? '第一次醒來' : '上線';
        $('.ag-dest .d2').textContent = '奧瑞亞';
        $('.ag-dest .d3').textContent = wasFirst ? '行李到了。要去哪個世界，進去再說。' : '歡迎回來，' + C.name.trim() + '。';
        $('.ag-dest').classList.add('show');
        if (sea) sea.dive(2.4);   // 抵達畫面淡進來的同時，背景的海往前衝出去
    }, t);
    later(() => {
        const wantDress = C.wantDress;
        finish({ name: C.name.trim(), host: C.host, firstRun: wasFirst });
        if (wantDress) setTimeout(openDress, 500);
    }, t + 2200);
}
/* ================= 完整版：穿梭 → 壞掉 → 撕開空間 → 掉進 404 ================= */
function traverse() {
    if (!root) return;
    phase = 'trav';
    const w = $('.ag-white'); w.classList.add('show');
    const s0 = sfx(); if (s0) s0.fade(900);   // 行李箱那頁的背景聲收掉，穿梭只留衝出去那一聲
    later(() => {
        if (!root) return;
        root.classList.remove('ag-p2'); root.classList.add('ag-trav');
        if (sea) { sea.destroy(); sea = null; }
        const VS = win.VoidSea || window.VoidSea;
        sea = VS ? VS.mount($('.ag-sea'), { horizon: HZ, interactive: false, params: { space: 'white', sea: 'dots', amp: 55, speed: 35, ghost: true, air: true, sig: false } }) : null;
        w.classList.remove('show');
        const reduce = !sea || sea.reduce;
        const AR = win.AureliaRift || window.AureliaRift;
        if (!reduce) {
            sea.dive(8); play('dive');
            TRAV_STEPS.forEach((s, i) => later(() => say(i ? s + '　' + VS.coord(12.4, 31) : s), i * 1300));
            later(() => sea && sea.signalAhead(), 1300);
        }
        later(() => {
            if (!root) return;
            $('.ag-status').classList.remove('show');
            if (!AR || !prep) { land(); return; }
            rift = prep.run(root, sea, {});
            rift.done.then(() => later(land, 600));
        }, reduce ? 600 : TRAV * 1000);
    }, 720);
}
function goto404() {
    const VT = win.VoidTerminal || window.VoidTerminal;
    if (!VT || !VT.enter404Room) return;
    try { VT.enter404Room({ intro: '' }); } catch (e) { console.warn('[開場] 沒進到 404 房', e); }
}
function land() {
    if (!root || phase === 'landing') return;
    phase = 'landing';
    root.classList.add('ag-landing');
    $('.ag-black').classList.add('show');
    if (prep) { const p = prep; prep = null; p.close(900); }
    later(() => { if (M.land) goto404(); }, 750);
    later(() => {
        const wantDress = C.wantDress && !M.land;   // 掉進 404 的那次等橋接劇本演完才開（finish 裡）
        finish({ name: C.name.trim(), host: C.host, firstRun: true, landed404: M.land });
        if (wantDress) setTimeout(openDress, 1400);
    }, 750 + 900);
}
function openDress() {
    const LD = win.LobbyDress || window.LobbyDress;
    const LS = win.LobbyStage || window.LobbyStage;
    const p = LS && LS._S && LS._S.player;
    const SS = win.LobbyStyleShop || window.LobbyStyleShop;
    // 造型店蓋在角色中心「你」的裝扮頁上開（拿不到衣櫥的地方店裡寫一句為什麼、回裝扮頁）；造型店沒載到就只開裝扮頁
    if (SS && SS.open) { SS.open({ actor: p || { key: 'player', name: '你' } }); return; }
    if (LD && LD.openRoom) { try { LD.openRoom(p || { key: 'player', name: '你' }); } catch (e) { console.warn('[開場] 裝扮頁沒開成', e); } }
}

/* ================= 對外 ================= */
// 真正第一次來的人：沒看過開場，也沒有自己講過話的大廳存檔（12-03 以前就在玩的人沒有 SEEN_KEY）。查不到、逾時＝當老玩家
async function isNewcomer() {
    if (seen()) return false;
    const DB = win.OS_DB || window.OS_DB;
    if (!DB || !DB.countLobbyHistory) return false;
    try {
        const n = await Promise.race([DB.countLobbyHistory(), new Promise(r => setTimeout(() => r(-1), 1500))]);
        return n === 0;
    } catch (e) { return false; }
}
// 播一次開場。回 Promise：走完（或略過）才 resolve。已經在播就回同一個
// opts.mode：'full'＝完整版、演完掉進 404；'replay'＝完整版、播完回原地（設置的重看開場）；沒給＝一般版
let _running = null;
function play_(opts) {
    if (_running) return _running;
    if (!doc.body) return Promise.resolve({ skipped: true });
    const mode = (opts && opts.mode) || 'replay';
    M.full = mode !== 'short'; M.land = mode === 'full';
    busy = true;
    _running = new Promise(res => {
        resolveDone = (r) => { busy = false; _running = null; res(r); };
        build();
        root.querySelector('.ag-skip').onclick = () => {
            if (M.land && phase !== 'landing') { phase = 'landing'; goto404(); }
            finish({ skipped: true, landed404: M.land });
        };
        if (M.full) { fitHz(); win.addEventListener('resize', fitHz); startCase(); }
        else startGate();
        requestAnimationFrame(() => requestAnimationFrame(() => root && root.classList.add('ag-in')));
    });
    return _running;
}
// 照規矩決定要不要播：只有第一次；設置打開「每次啟動都播開場」才每次。真正第一次來的人演完整版
async function auto() {
    try { return await auto_(); } finally { noticeLater(); }
}
async function auto_() {
    if (autoMode() === '0' || (seen() && !autoOn())) return { skipped: true };
    try { if (/[?&]nogate\b/.test(win.location.search)) return { skipped: true }; } catch (e) {}
    if (_running) return _running;
    // 酒館沒有開機層。保留面板尺寸供大廳初始化，入口開始淡出才顯示面板。
    const panel = !isStandalone() ? doc.getElementById('aurelia-embedded-root') : null;
    panel?.classList.add('ag-waiting');
    try {
        return await play_({ mode: (await isNewcomer()) ? 'full' : 'short' });
    } finally {
        panel?.classList.remove('ag-waiting');
    }
}
function setAuto(on) {
    const A = win.AUI || window.AUI;
    return A && A.lsSet ? A.lsSet(AUTO_KEY, on ? 'every' : '1', '每次啟動都播開場') : false;
}

/* ================= 使用聲明 =================
   開場（新玩家還有序章）收掉後跳一次的卡片：倒數完才能按掉。看過記 NOTICE_KEY；內容改了要所有人重看就換鍵名的版號。
   每 NOTICE_POLL 毫秒看一次「開場、開機層、序章都不在，奧瑞亞看得見」才出，出過就停；網址帶 ?nogate 不出。
   按鈕名字不帶 close：AUI 的 Esc 會去按帶 close 的鈕，倒數還沒完不能被它關掉。 */
const NOTICE_KEY = 'aurelia_notice_seen_v1';
const NOTICE_WAIT = 5, NOTICE_POLL = 1200;
const NOTICE_ROWS = [
    ['授權', '本作免費發佈，禁止販售、二傳與收費代裝。付費取得者請向賣家要求退款。'],
    ['製作', '由 Claude、ChatGPT 與 R 共同製作，內容全由 AI 撰寫。介意者請繞道。'],
];
let _introRun = false, _noticeIv = 0, _noticeEl = null;
function noticeSeen() { try { return !!localStorage.getItem(NOTICE_KEY); } catch (e) { return true; } }
function noticeClear() {
    if (busy || _introRun || doc.getElementById('aurelia-gate') || doc.getElementById('aurelia-boot')) return false;
    const LI = win.LobbyIntro || window.LobbyIntro;
    if (LI) {
        if (LI.busy) return false;
        try { if (localStorage.getItem(LI.STATE_KEY) && !LI.isDone()) return false; } catch (e) {}   // 序章演到一半重整，等它接回去演完
    }
    if (!isStandalone()) {
        const panel = doc.getElementById('aurelia-embedded-root');
        if (!panel || panel.classList.contains('ag-waiting') || !panel.getClientRects().length) return false;
    }
    return true;
}
function noticeLater() {
    if (_noticeIv || _noticeEl || noticeSeen()) return;
    try { if (/[?&]nogate\b/.test(win.location.search)) return; } catch (e) {}
    _noticeIv = setInterval(() => {
        if (noticeSeen()) { clearInterval(_noticeIv); _noticeIv = 0; return; }
        if (!noticeClear()) return;
        clearInterval(_noticeIv); _noticeIv = 0;
        noticeOpen();
    }, NOTICE_POLL);
}
function noticeOpen() {
    if (_noticeEl) return;
    const PX = win.PxBase || window.PxBase;
    const el = doc.createElement('div');
    el.id = 'aurelia-gate-notice';
    el.innerHTML =
        '<div class="agn-card pxb-win pxb-lobby" role="alertdialog" aria-modal="true" aria-label="使用聲明">' +
            '<div class="agn-head">' + (PX && PX.title ? PX.title('使用聲明', 'Notice') : '<b>使用聲明</b>') + '</div>' +
            '<div class="agn-body">' +
                NOTICE_ROWS.map(r => '<div class="agn-row"><small>' + esc(r[0]) + '</small><p>' + esc(r[1]) + '</p></div>').join('') +
            '</div>' +
            '<div class="agn-foot"><button class="pxb-btn is-main agn-ok" type="button" disabled>我知道了<i class="agn-n">' + NOTICE_WAIT + '</i></button></div>' +
            '<div class="agn-bar"><i></i></div>' +
        '</div>';
    el.style.setProperty('--agn-wait', NOTICE_WAIT + 's');
    doc.body.appendChild(el);
    _noticeEl = el;
    const card = el.querySelector('.agn-card'), ok = el.querySelector('.agn-ok'), num = el.querySelector('.agn-n');
    try { if (PX && PX.winFx) PX.winFx(card, 'in', { scrim: el }); } catch (e) {}
    let left = NOTICE_WAIT;
    const iv = setInterval(() => {
        if (!el.isConnected) { clearInterval(iv); return; }
        left--;
        if (left > 0) { num.textContent = left; return; }
        clearInterval(iv);
        num.remove(); ok.disabled = false; el.classList.add('agn-ready');
        try { ok.focus({ preventScroll: true }); } catch (e) {}
    }, 1000);
    ok.onclick = () => {
        if (ok.disabled) return;
        const A = win.AUI || window.AUI;
        if (A && A.lsSet) A.lsSet(NOTICE_KEY, String(Date.now()), '使用聲明看過了');
        el.classList.add('agn-leaving');
        const gone = () => { el.remove(); if (_noticeEl === el) _noticeEl = null; };
        let fx = null;
        try { fx = PX && PX.winFx ? PX.winFx(card, 'out', { scrim: el }) : null; } catch (e) {}
        if (fx && fx.then) fx.then(gone, gone); else gone();
    };
}

const API = { play: play_, auto, autoOn, setAuto, get busy() { return busy; }, NOTICE_KEY, _notice: noticeOpen };
win.AureliaGate = API; window.AureliaGate = API;
})();
