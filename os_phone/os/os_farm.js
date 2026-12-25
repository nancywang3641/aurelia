// ============================================================
// os_farm.js — 後院（農場＋牧場）的入口：手機殼「後院」app → 全螢幕打開
// ------------------------------------------------------------
// 09-29 從 參考資料/farm_lab 搬進奧瑞亞。這支只做入口該做的事：
//   ① 第一次打開才載入 os_phone/farm/ 那十幾支檔與 farm.css（兩份載入清單只登記這一支，奧瑞亞開機不變慢）
//   ② 存檔（localStorage aurelia_farm_v1；以前在測試頁玩過的 aurelia_farm_lab_v1 第一次會接過來）
//   ③ 後院、牧場兩個場景切換（走進小圍欄／走出牧場缺口）
//   ④ 關掉時把場景拆乾淨：走路那支在捕獲階段攔方向鍵，不拆的話關掉之後大廳和酒館都收不到方向鍵
//   ⑤ 照真的時間過日子（09-30）：打開時把沒來的那幾天補上，開著跨過台灣清晨 4 點也補（規則在 farm_ship_core 的 catchUp）
// 規則、畫面各在 os_phone/farm/ 自己那支，說明寫在各支開頭。
// 之後：存檔搬到 VPS（手機、電腦同一塊田）、住戶關電腦時也能顧田——見記憶 project_farm_walk_stage_2026_09_29。
// ============================================================
(function () {
    'use strict';

    var SCRIPT = (document.currentScript && document.currentScript.src) || '';
    // 這支在 os_phone/os/，農場那批在 os_phone/farm/；網址後面的版本號（?v=…）照抄，換版時一起換
    var BASE = SCRIPT ? SCRIPT.replace(/[?#].*$/, '').replace(/os\/os_farm\.js$/, 'farm/') : 'os_phone/farm/';
    var QS = SCRIPT.indexOf('?') >= 0 ? SCRIPT.slice(SCRIPT.indexOf('?')) : '';
    var FILES = [
        'farm_core.js', 'ranch_core.js', 'farm_walk_core.js', 'farm_ship_core.js',
        'farm_plot_draw.js', 'farm_item_draw.js', 'ranch_draw.js',
        'farm_walk_ui.js', 'farm_bag.js', 'farm_ship.js', 'farm_board.js', 'farm_cloud.js', 'farm_worker.js', 'farm_hire.js',
        'farm_yard.js', 'farm_ranch.js', 'farm_elf_parts.js', 'farm_elf_draw.js', 'farm_visit.js'
    ];
    // 打開後院看到的那張地圖（丹家、阿洛家同一張）：整張放在自己的 iframe 裡，外面只載雲端那支（拿資料、住戶、雲端兩個小窗）
    var YARD_HOST = ['farm_cloud.js'];
    var YARD_FILES = ['farm_core.js', 'ranch_core.js', 'farm_walk_core.js', 'farm_ship_core.js', 'farm_elf_parts.js', 'farm_elf_draw.js', 'ranch_draw.js']
        .concat(['crops', 'crop-check', 'crop-draw', 'clawd', 'outdoor', 'live', 'boxes', 'world', 'art', 'actors', 'paint', 'focus', 'ui'].map(function (f) { return 'yard/' + f + '.js'; }));
    // 素材圖放 sound-files 的 farm/（跟大廳舞台同一個圖庫，走 jsdelivr）
    var ASSET = 'https://cdn.jsdelivr.net/gh/nancywang3641/sound-files@main/farm/';
    var STORE_KEY = 'aurelia_farm_v1';
    var LAB_KEY = 'aurelia_farm_lab_v1';
    // 存這台：走 AUI.lsSet（不丟例外，空間滿了自己跳「後院的進度沒存下來」）。以前是空 catch，存不進去也不會知道
    function saveLocal(obj) {
        var A = (window.parent && window.parent.AUI) || window.AUI;
        return A.lsSet(STORE_KEY, JSON.stringify(obj), '後院的進度');
    }
    var OWNER = '我';                   // 這塊地是使用者的；阿洛和丹之後在 VPS 各有一塊，排行榜上比
    // 11-23 改成「收起來，只看他們」（花園照小斐整理的企劃：使用者不種田，只在書咖貼收購單）：
    //   打開後院＝丹家和阿洛家同一張地圖（os_phone/farm/yard/，資料是伺服器上他們真的田）；使用者原本的田（這台 aurelia_farm_v1、伺服器 rae.json）原封不動留著，
    //   不打開就不補天數，不會再枯死、動物不會再跑。要放回來：這裡改 false、VPS garden.js 的 RAE_FARM 改 true。
    var WATCH_ONLY = true;
    // 走的人是她自己＝大廳裡「你」那個小人：裝扮室換過就是那個樣子，沒換過是剪影（大廳沒載到也用剪影）
    var LOBBY_MC = 'https://cdn.jsdelivr.net/gh/nancywang3641/sound-files@main/lobby_mc_';
    function look() {
        var L = window.LobbyStage;
        if (L && L.playerLook) return L.playerLook();
        var m = false;
        try { m = localStorage.getItem('lobby_stage_mc') === 'm'; } catch (e) {}
        return Promise.resolve({ src: LOBBY_MC + (m ? 'm' : 'f') + '_silhouette.png' });
    }

    // ── 載入 ─────────────────────────────────────────
    var loading = null;
    function loadCss() {
        if (document.getElementById('aurelia-farm-css')) return Promise.resolve();
        // 跟 index.js 的 loadCSS 同一招：fetch 進來塞 <style>（有些酒館版本把 .css 回成 text/plain，<link> 會被擋）
        return fetch(BASE + 'farm.css' + QS).then(function (r) {
            if (!r.ok) throw new Error('farm.css ' + r.status);
            return r.text();
        }).then(function (t) {
            var st = document.createElement('style');
            st.id = 'aurelia-farm-css';
            st.textContent = t;
            document.head.appendChild(st);
        });
    }
    // 一支只插一次（重插一次會把畫圖那支的編號歸零，跟畫面上已經有的漸層撞名）；載不到的下次再試
    var got = {};
    function loadOne(f) {
        return got[f] || (got[f] = new Promise(function (resolve, reject) {
            var s = document.createElement('script');
            s.src = BASE + f + QS;
            s.async = false;
            s.onload = resolve;
            s.onerror = function () { got[f] = null; reject(new Error('載不到 ' + f)); };
            document.head.appendChild(s);
        }));
    }
    function loadScripts() {
        // 一次全部插進去、async=false：平行下載、照順序執行（有相依）
        return Promise.all((WATCH_ONLY ? YARD_HOST : FILES).map(loadOne));
    }
    // 只要作物和牧場產物的圖（書咖的食材簿）：載畫圖那兩支就好，不碰後院的規則、場景和存檔
    function art() {
        return Promise.all(['farm_item_draw.js', 'ranch_draw.js'].map(loadOne)).then(function () {
            return { crop: function (id) { return window.FarmItemDraw.svg({ kind: 'harvest', crop: id }); }, product: function (id) { return window.FarmAnimalDraw.productSvg(id, 'normal'); } };
        });
    }
    function ensureLoaded() {
        if (WATCH_ONLY ? window.FarmCloud : window.FarmYard && window.FarmRanch && window.FarmVisit) return Promise.resolve();
        if (!loading) loading = Promise.all([loadCss(), loadScripts()]).catch(function (e) { loading = null; throw e; });
        return loading;
    }

    // ── 存檔 ─────────────────────────────────────────
    function libs() {
        // night：夜裡動物在睡覺、餵不了（規則在 FarmWalkCore.act 擋；沒給就不擋，測試照舊）
        return { farm: window.AureliaFarmCore, ranch: window.RanchCore, walk: window.FarmWalkCore, ship: window.FarmShipCore, night: isNight };
    }
    function attachAll(L, st, raw) {
        L.ranch.attach(st, raw);
        L.ship.attach(st, raw);
        return L.walk.attach(st, raw);
    }
    function localRaw() {
        try {
            var raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
            // 以前在測試頁玩過：第一次打開就接著那塊田玩（只接一次，之後各存各的）
            if (!raw) raw = JSON.parse(localStorage.getItem(LAB_KEY) || 'null');
            return raw;
        } catch (e) { return null; }
    }
    // raw：這次要用的那份（雲端存檔開著時可能是伺服器上的；見 farm_cloud.js）
    function loadState(L, raw) {
        try { return attachAll(L, L.farm.normalizeState(raw), raw); }
        catch (e) { return attachAll(L, L.farm.createState(), null); }
    }

    // ── 酒館本體的兩條 :has([style…]) 規則：後院開著時先拿下來 ─────
    // 🚨 酒館 css/toggle-dependent.css 有 `…:has(> .del_checkbox[style*="display: block"])…`、
    //    `#adaptive_p_block:has([…][style*="display: none"])…`。:has() 裡面看 style 屬性＝頁面上「任何」元素的 style 一改，
    //    瀏覽器就把 body 的 :has() 全部重查、整頁掃一遍：實測的酒館（七萬多個元素）一次約 5ms。
    //    後院每一格都在改小人和鏡頭的位置 → 每格多 5ms 以上，鏡頭一動就一頓一頓；手機版沒有這兩條，所以不卡。
    //    在同一個酒館實測同一段走路：拿掉 0 格掉幀、放回去 26 格。
    //    那兩條管的是「文件模式刪訊息的勾選框」「取樣器設定頁」，後院開著時用不到；關掉後院原樣放回原位。
    var parked = [];
    function parkHasStyleRules() {
        if (parked.length) return;
        function walk(list) {
            for (var i = list.length - 1; i >= 0; i--) {
                var r = list[i];
                if (r.cssRules && !r.selectorText) walk(r.cssRules);
                else if (r.selectorText && r.selectorText.indexOf(':has(') >= 0 && r.selectorText.indexOf('[style') >= 0) {
                    var owner = r.parentRule || r.parentStyleSheet;
                    parked.push({ owner: owner, i: i, text: r.cssText });
                    owner.deleteRule(i);
                }
            }
        }
        Array.prototype.forEach.call(document.styleSheets, function (ss) {
            try { walk(ss.cssRules); } catch (e) { /* 跨網域的樣式表讀不到，本來就不是它 */ }
        });
    }
    function unparkHasStyleRules() {
        // 拿的時候是從後面往前拿，放回去從前面往後放，位置才會跟原本一樣
        parked.slice().reverse().forEach(function (x) {
            try { x.owner.insertRule(x.text, Math.min(x.i, x.owner.cssRules.length)); } catch (e) {}
        });
        parked = [];
    }

    // ── 一次打開＝一個 session ────────────────────────
    var session = null;
    // 補了幾天要跟使用者說一聲；結算單在右上那顆看
    function caughtText(n) {
        if (!n) return '';
        return (n === 1 ? '過了一天（每天清晨 4 點結算）' : '你不在的時候過了 ' + n + ' 天') + '。要看這段時間的結果，按右上角的「結算單」，看最新那一張。';
    }
    function restText(n) { return '中午休息過了，體力回了 ' + n + ' 點'; }
    function start(root, raw, note) {
        var L = libs();
        var state = loadState(L, raw);
        // 這次用哪一份已經決定好了（雲端那份也對過了）才補天數：另一台先補過的，拿到的那份就不會再補一次
        var caught = L.ship.catchUp(state, L, Date.now()).days;
        // 過了中午、今天還沒休息過：體力回 15（住戶 25，她走路不扣；規則在 farm_ship_core.noonCheck）
        var rested = L.ship.noonCheck(state, L, Date.now());
        var scene = null, sceneName = '', toastTimer = 0, watch = 0;
        var pullNote = '';   // 換成伺服器那份重開時要說的話（雇的人做完了、剛雇人扣了錢）
        var Cloud = window.FarmCloud;
        // 存在這台；雲端存檔開著的話順便送上去（停手一下才送）
        function save() {
            saveLocal(state);
            if (Cloud) Cloud.changed(state);
        }
        function toast(text) {
            var t = root.querySelector('[data-farm="toast"]');
            if (!t) return;
            t.textContent = text;
            t.classList.add('show');
            clearTimeout(toastTimer);
            toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2600);
        }
        var ctx = {
            root: root, libs: L, owner: OWNER, look: look, night: isNight,
            state: function () { return state; },
            save: save,
            act: function (a) { return L.walk.act(state, a, L); },
            toast: toast,
            asset: function (name) { return ASSET + name; },
            goScene: function (name, arg) { go(name, arg); },
            // 去別人家做客（看板排行榜上「去他家」）：slot＝他在伺服器上那塊地（dan／aluo）
            visit: function (slot, name) { go('visit', { slot: slot, name: name }); },
            visitRanch: function (arg) {
                if (scene) scene.destroy();
                sceneName = 'visit';
                scene = guestRanch(ctx, arg, function () { go('visit', { slot: arg.slot, name: arg.name }); });
            },
            exit: function () { end(); if (window.PhoneSystem && window.PhoneSystem.goHome) window.PhoneSystem.goHome(); },
            // 雲端存檔剛連上、按了立即同步：這一格重開一次，開的時候就會跟伺服器對一次
            //   這裡只存這台、不先送：送上去跟重開時的比對會撞在一起，讓重開那一次自己決定要送還是要拿
            resync: function () { var c = root.parentNode; end('local'); if (c) launch(c); },
            // 伺服器上這塊田被動過（剛雇人扣了錢、雇的人做完了）：手上沒送的先送，再換成伺服器上最新那份重開，跳 note 那句
            //   送的時候撞到（另一份比較新）會走 setOnNewer 那條重開，用的也是 note
            pull: function (note) {
                if (!Cloud || !Cloud.enabled()) return;
                pullNote = note || '';
                var mine = session;
                Cloud.flush().then(function () {
                    return session === mine ? Cloud.latest() : null;
                }).then(function (doc) {
                    if (!doc || !doc.state || session !== mine) return;
                    var c = root.parentNode;
                    saveLocal(doc.state);
                    end('drop');
                    if (c) launch(c, { raw: doc.state, note: pullNote });
                }).catch(function () { if (session === mine && pullNote) toast(pullNote); });
            }
        };
        function go(name, arg) {
            if (scene) scene.destroy();
            clearTimeout(toastTimer);
            sceneName = name;
            if (name === 'visit') scene = window.FarmVisit.mount(ctx, arg);
            else scene = (name === 'ranch' ? window.FarmRanch : window.FarmYard).mount(ctx);
        }
        function onHide() {
            save();
            // 切出去／關掉：手上還沒送的立刻送（keepalive，頁面關了也送得出去）
            if (Cloud && document.visibilityState === 'hidden') Cloud.flush(true);
        }
        // how：不給＝存這台＋送上去；'local'＝只存這台；'drop'＝什麼都不存（手上這份已經過時，換成伺服器上的）
        function end(how) {
            if (!session) return;
            clearInterval(watch);
            if (scene) scene.destroy();
            scene = null;
            if (how === 'local') { saveLocal(state); }
            else if (how !== 'drop') { save(); if (Cloud) Cloud.flush(); }
            window.removeEventListener('pagehide', onHide);
            document.removeEventListener('visibilitychange', onHide);
            unparkHasStyleRules();
            session = null;
        }
        parkHasStyleRules();
        window.addEventListener('pagehide', onHide);
        document.addEventListener('visibilitychange', onHide);
        // 開著跨過清晨 4 點：補上那一天，重開這個場景（田、動物照新的一天畫）；在別人家做客時先補、回家就看得到
        function rollover() {
            var n = L.ship.catchUp(state, L, Date.now()).days;
            if (!n) return;
            save();
            if (sceneName === 'yard' || sceneName === 'ranch') go(state.walk && state.walk.scene === 'ranch' ? 'ranch' : 'yard');
            toast(caughtText(n));
        }
        // 農場那一格被關掉（藏起來或換成別的 app）就拆掉：走路那支在攔方向鍵，不能留著
        root.classList.toggle('is-night', isNight());
        watch = setInterval(function () {
            if (!root.isConnected || root.offsetParent === null) { end(); return; }
            root.classList.toggle('is-night', isNight());
            if (state.ship && Date.now() >= state.ship.settledTo) rollover();
            // 開著跨過中午 12 點：休息一次
            var got = L.ship.noonCheck(state, L, Date.now());
            if (got) { save(); if (scene && scene.render) scene.render(); toast(restText(got)); }
        }, 800);
        session = { end: end, ctx: ctx, state: function () { return state; }, scene: function () { return scene; } };
        // 玩到一半另一台裝置存過了：這台手上這份不能再蓋上去，換成最新的重開
        if (Cloud) Cloud.setOnNewer(function (remote) {
            var c = root.parentNode;
            saveLocal(remote);
            end('drop');
            if (c) launch(c, { raw: remote, note: pullNote || '另一台裝置剛存過這塊田，換成最新的了' });
        });
        go(state.walk && state.walk.scene === 'ranch' ? 'ranch' : 'yard');
        if (caught || rested) save();
        var say = [note, caughtText(caught), rested ? restText(rested) : ''].filter(Boolean).join('；');
        if (say) toast(say);
        claimSteals();
        return session;
    }

    // 別人偷吃她的田：打開後院時去伺服器拿還沒看過的那幾筆，寫進她的日記、跳一句（伺服器同時記成看過了）
    var NAMES = { dan: '丹', aluo: '阿洛', rae: '我' };
    function claimSteals() {
        var C = window.FarmCloud;
        if (!C || !C.enabled() || !C.claimSteals) return;
        C.claimSteals().then(function (r) {
            var list = (r && r.list) || [], s = session;
            if (!list.length || !s) return;
            var L = libs(), st = s.state();
            // 舊的先寫：日記新的在上面
            list.slice().sort(function (a, b) { return a.at - b.at; }).forEach(function (x) { L.farm.bitten(st, NAMES[x.thief] || x.thief, x.crop, x.plot); });
            s.ctx.save();
            var one = list[0], crop = L.farm.CROPS[one.crop];
            s.ctx.toast(list.length === 1 ? (NAMES[one.thief] || one.thief) + '偷吃了你一口' + (crop ? crop.name : '作物') + '（寫在日記裡了）' : '有 ' + list.length + ' 口作物被偷吃了，寫在日記裡');
            var sc = s.scene();
            if (sc && sc.render) sc.render();
        }, function () {});
    }

    // 做客時進他的牧場（11-23 補，以前做客進不了牧場）：同一支 farm_ranch.js，ctx.guest＝只能看；
    //   存檔是做客那頁從伺服器拿的那份（不存、不送），「回後院」照 back 回他家後院
    function guestRanch(ctx, arg, back) {
        return window.FarmRanch.mount(Object.assign({}, ctx, {
            state: function () { return arg.state; },
            save: function () {},
            act: function () { return { ok: false, message: '這是' + arg.name + '的牧場，只能看。' }; },
            guest: { slot: arg.slot, name: arg.name },
            goScene: function () { back(); }
        }));
    }

    // ── 只看他們（WATCH_ONLY）：沒有玩家自己的存檔，整格就是 yard/ 那張地圖 ─────────
    // 放在 srcdoc 的 iframe：那邊用整頁的寫法（全域名字、整頁的手指和鍵盤），隔開才不會跟奧瑞亞互相影響；關掉就整個丟掉，記憶體跟著還。
    //   CDN 會把 .html／.css 當純文字給，所以外框寫在這裡、樣式先抓成字再塞進去；腳本照 BASE、QS 載，跟外面同一版。
    var yardCss = null;
    function yardPage(css, pad) {
        var body = '<div id="app"><canvas id="map" aria-label="兩座後院的地圖"></canvas><header id="top"><button id="exit" type="button" data-host="exit" aria-label="離開後院">' +
            '<svg class="i" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button><div id="clock"></div><div id="speed" role="group" aria-label="重看今天"></div></header>' +
            '<nav id="dock" aria-label="四個入口"></nav><nav id="side" aria-label="看哪一家"></nav><div id="notes" aria-live="polite"></div><aside id="card" aria-live="polite"></aside>' +
            '<div id="toast" role="status"></div><div id="wait"><div><i></i>正在走去後院</div></div></div>';
        return '<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>' + css.replace(/<\/style/gi, '') +
            '</style><style>:root{--host-b:' + pad + 'px}</style></head><body>' + body + '<script>window.YARD_HOST=parent.OS_FARM.host();<\/script>' +
            YARD_FILES.map(function (f) { return '<script src="' + new URL(BASE + f + QS, document.baseURI).href.replace(/"/g, '%22') + '"><\/script>'; }).join('') + '</body></html>';
    }
    // 底下那條安全區（iPhone 的橫條）：iframe 裡面讀不到，外面量好帶進去
    function safeBottom(root) {
        var d = document.createElement('div');
        d.className = 'farm-safe';
        root.appendChild(d);
        var h = d.offsetHeight;
        d.remove();
        return h;
    }
    var hostApi = null;
    function startWatch(root) {
        var frame = null, watch = 0, JP = (window.parent && window.parent.OS_JOINT_PLAN) || window.OS_JOINT_PLAN || null, C = window.FarmCloud;
        function relaunch() { var c = root.parentNode; end(); if (c) launch(c); }
        var cloudP = C.panel({ app: root, onConnected: relaunch }), people = C.residentsPanel({ app: root, openCloud: function () { cloudP.open(); } });
        // 給那張地圖用的：只能拿資料、開兩個小窗、離開；沒有任何會改到他們存檔的東西
        hostApi = {
            enabled: C.enabled, peek: C.peek, elves: C.elves, patch: C.patch,
            errText: function (e) { return C.errText ? C.errText(e) : String(e && e.message || e); },
            cloud: function () { cloudP.open(); }, residents: function () { people.open(); },
            exit: function () { end(); if (window.PhoneSystem && window.PhoneSystem.goHome) window.PhoneSystem.goHome(); },
            portrait: window.ClawdPortrait || null,
            // 共同行程：狗跟人出門那段時間不在牧場；離家出走是硬條件，回報後那段時間約好的事整組取消
            dogOut: function (who) { return !!(JP && JP.at(JP.petId(who, 'dog'))); },
            dogFact: function (who, away) { if (!JP) return; JP.setFact(JP.petId(who, 'dog'), { away: !!away }); if (away) JP.sweep(); }
        };
        function end() {
            if (!session) return;
            clearInterval(watch);
            if (frame) frame.remove();
            frame = null;
            hostApi = null;
            [cloudP, people].forEach(function (p) { if (p && p.destroy) p.destroy(); });
            session = null;
        }
        // 那一格被關掉（藏起來或換成別的 app）就拆掉
        watch = setInterval(function () { if (!root.isConnected || root.offsetParent === null) end(); }, 800);
        session = { end: end, state: function () { return null; }, scene: function () { return null; }, frame: function () { return frame; } };
        var mine = session;
        (yardCss ? Promise.resolve(yardCss) : fetch(BASE + 'yard/yard.css' + QS).then(function (r) { if (!r.ok) throw new Error('yard.css ' + r.status); return r.text(); })).then(function (css) {
            yardCss = css;
            if (session !== mine) return;
            frame = document.createElement('iframe');
            frame.className = 'farm-yard';
            frame.title = '後院';
            frame.addEventListener('load', function () {
                var load = root.querySelector('.farm-loading'), w = frame && frame.contentWindow;
                if (load && w && w.UI) load.remove();
                else if (w && !w.UI) broken(root, new Error('有檔案沒載到'));
                if (w) w.focus();
            });
            frame.srcdoc = yardPage(css, safeBottom(root));
            root.appendChild(frame);
        }).catch(function (e) { if (session === mine) broken(root, e); });
        return session;
    }

    // 夜裡＝台灣 20:00～06:00（跟結算同一個時區）：畫面暗一點，牧場動物趴下睡、貓狗回狗屋
    function isNight() { var h = new Date(Date.now() + 8 * 3600 * 1000).getUTCHours(); return h >= 20 || h < 6; }

    // given：{ raw, note } 已經決定好用哪份（另一台剛存過、換成最新的那種），就不再問伺服器
    function launch(container, given) {
        if (session) session.end();
        container.innerHTML = '';
        var root = document.createElement('div');
        root.className = 'aurelia-farm farm-app';
        root.innerHTML = '<div class="farm-loading"><i class="fa-solid fa-seedling"></i><span>正在走去後院…</span></div>';
        container.appendChild(root);
        ensureLoaded().then(function () {
            if (WATCH_ONLY) return { watch: true };
            if (given) return given;
            var mine = localRaw();
            return window.FarmCloud ? window.FarmCloud.openSync(mine) : { raw: mine };
        }).then(function (pick) {
            if (!root.isConnected) return;
            if (pick.watch) { startWatch(root); return; }
            if (pick.raw) saveLocal(pick.raw);
            start(root, pick.raw, pick.note);
        }).catch(function (e) { broken(root, e); });
    }
    function broken(root, e) {
        // 錯誤字可能是伺服器回的（FarmCloud 的 data.error）：當純文字放
        var container = root.parentNode;
        var why = String(e && e.message || e).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
        root.innerHTML = '<div class="farm-loading is-error"><i class="fa-solid fa-triangle-exclamation"></i><span>後院的檔案沒載到（' + why + '）。</span>' +
            '<button type="button" data-farm-retry>再試一次</button></div>';
        var b = root.querySelector('[data-farm-retry]');
        if (b) b.addEventListener('click', function () { if (container) launch(container); });
    }

    window.OS_FARM = {
        launch: launch,
        art: art,
        host: function () { return hostApi; },   // yard/ 那張地圖在 iframe 裡拿資料的口
        // 除錯用：看存檔、叫場景（DEBUG.js 或主控台）
        session: function () { return session; }
    };
})();
