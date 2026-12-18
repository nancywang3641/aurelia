/**
 * core/void/ambient.js — 大廳 BGM 系統（照腳下場景挑歌：SCENE_BGM；背景時段切換 10-20 拿掉：那幾張底圖從來不存在）
 * 從 void_terminal.js 抽出。橋：VoidTerminal._bridge.isActivitySuspended()。
 */
(function (VoidAmbient) {
    'use strict';

    function _bridge() { return window.VoidTerminal && window.VoidTerminal._bridge; }

    const BGM_BASE = 'https://raw.githubusercontent.com/nancywang3641/sound-files/main/aseets/bgm/';
    const BGM_URLS = {
        lobby: BGM_BASE + 'home_parallax_depths.mp3',   // 沒列在 SCENE_BGM 的地方都放這首（大廳、廣場、紫薇的店、公寓、房間）
        '404': BGM_BASE + 'home_room404_v2.mp3',
        cafe: BGM_BASE + 'home_book_cafe.mp3',
        exchange: BGM_BASE + 'home_exchange.mp3',
        workshop: BGM_BASE + 'home_workshop.mp3',
    };
    // 「大廳」那首照腳下的場景挑：舞台換場景（lobby_stage.js 的 _emitScene）、立繪模式換地點（lobby_places.js 的 paint）
    //   都會叫 setScene。404 模式由 void_terminal 直接叫 '404'，跟這張表不衝突（站在 room404 本來就放同一首）。
    const SCENE_BGM = { cafe: 'cafe', exchange: 'exchange', workshop: 'workshop', room404: '404' };
    let _scene = '';
    const _urlOf = (key) => BGM_URLS[(key === 'lobby' && SCENE_BGM[_scene]) || key] || BGM_URLS.lobby;
    // 10-20：舊大廳的時段底圖（aseets/home-page/YingyingCafe_day／evening／night.png）sound-files 從來沒有
    //   （5 月從舊網站搬素材時漏搬），每次開大廳、每到時段邊界都 404，畫面一直是 .void-bg 的底色。
    //   大廳現在是舞台／左欄立繪，這張用不到：不再去抓、也不排時段計時器；呼叫端拿到空字串就不設 --void-bg-url

    // ===== BGM 系統 =====
    let bgmEnabled = true;
    (function initBgmState() {
        const saved = localStorage.getItem('aurelia_bgm_enabled');
        if (saved !== null) bgmEnabled = saved !== 'false';
    })();

    function getLobbyBgmEl() { return document.getElementById('lobby-bgm-player'); }

    const BGM_VOLUME = 0.3;
    let _bgmRetryTimer = null;
    let _bgmRetryCount = 0;
    const BGM_MAX_RETRY = 5;
    const BGM_RETRY_DELAY = 8000;

    // ===== 鎖（12-12）：誰開著、大廳那首就不准響 =====
    //   以前只有一個「暫停中」開關：任何一個窗關掉叫 resume 就整個打開，劇情、遊戲、紫薇那些自己有聲音的還開著，大廳那首也冒出來。
    //   現在每個要大廳安靜的地方各掛一把鎖（key），全部解開才放；誰掛的誰解，不會互相解掉別人的。
    //   alive（可選）＝問「你還開著嗎」：窗被別的路關掉、沒來解鎖的，下次要放之前問一下，答 false 就當解開（不會一直卡住沒聲音）。
    //   最後一道：大廳那個 <audio> 不管被誰叫了 play，只要還有鎖就馬上停（舊程式直接 play 的也擋得住）。
    //   新的窗要大廳安靜：開的時候 VoidAmbient.lock('名字', true, 還開著嗎)、關的時候 lock('名字', false)；
    //   或叫 VoidTerminal.suspendLobbyActivity('名字')／resumeLobbyActivity('名字')（同一套鎖，順便停大廳的閒聊語音）。
    const _locks = new Map();   // key → alive 函式或 null
    function _prune() {
        for (const [k, alive] of [..._locks]) {
            if (typeof alive !== 'function') continue;
            let on = true; try { on = !!alive(); } catch (e) { on = false; }
            if (!on) _locks.delete(k);
        }
    }
    function locked() { _prune(); return _locks.size > 0; }
    function lock(key, on, alive) {
        key = String(key || 'misc');
        if (on) { _locks.set(key, typeof alive === 'function' ? alive : null); const a = getLobbyBgmEl(); if (a && !a.paused) a.pause(); }
        else _locks.delete(key);
        return _locks.size;
    }
    document.addEventListener('play', (e) => {   // play 不冒泡，掛 capture
        if (!e.target || e.target.id !== 'lobby-bgm-player') return;
        if (locked()) { try { e.target.pause(); } catch (err) {} }
    }, true);

    function playLobbyBgm(url) {
        const br = _bridge();
        if (locked()) return;
        if (br && br.isActivitySuspended()) return; // 如果被暫停，就不播放
        if (br && br.isPanelOpen && !br.isPanelOpen()) return; // 奧瑞亞面板沒打開 → 不播
        const audio = getLobbyBgmEl();
        if (!audio) return;
        audio.volume = BGM_VOLUME;

        if (audio.src !== url) {
            audio.src = url;
            audio.load();
            _bgmRetryCount = 0;

            audio.onerror = () => {
                if (!bgmEnabled) return;
                if (_bgmRetryCount >= BGM_MAX_RETRY) return;
                _bgmRetryCount++;
                clearTimeout(_bgmRetryTimer);
                _bgmRetryTimer = setTimeout(() => {
                    audio.load();
                    audio.play().catch(() => {});
                }, BGM_RETRY_DELAY);
            };
        }

        if (bgmEnabled) audio.play().catch(() => {});
    }

    let _fade = null, _fadeTo = '';
    function switchLobbyBgm(url) {
        const br = _bridge();
        if (br && br.isPanelOpen && !br.isPanelOpen()) return; // 面板沒打開直接不切換（也不播）
        if (locked()) return;   // 有鎖：不切也不播（換場景只記著，解鎖後 playBgm 照腳下挑）
        const audio = getLobbyBgmEl();
        if (!audio) return;
        // 換場景和 404 進出常常前後各叫一次：已經在放這首、或正在淡出換成這首，就別再來一遍；
        //   換成別首就把上一個淡出停掉，同一時間只留一個（兩個疊著跑，最後放哪首看誰先跑完）
        if (!_fade && audio.src === url && !audio.paused) return;
        if (_fade && _fadeTo === url) return;
        if (_fade) clearInterval(_fade);
        _fadeTo = url;
        _fade = setInterval(() => {
            const before = audio.volume;
            if (before > 0.05) {
                audio.volume = before - 0.05;
                // iOS 可能忽略音量設定，只有確實降低時才繼續淡出。
                if (audio.volume < before) return;
            }
            clearInterval(_fade); _fade = null; _fadeTo = '';
            audio.pause();
            audio.volume = BGM_VOLUME;
            playLobbyBgm(url);
        }, 40);
    }

    function toggleLobbyBgm() {
        bgmEnabled = !bgmEnabled;
        AUI.lsSet('aurelia_bgm_enabled', String(bgmEnabled), '大廳音樂的開關');
        const audio = getLobbyBgmEl();
        const btn = document.getElementById('lobby-bgm-toggle');
        if (!audio || !btn) return;
        if (bgmEnabled) {
            btn.innerHTML = '<i class="fa-solid fa-volume-high"></i>';
            _bgmRetryCount = 0;
            // 關著的時候可能換過場景（setScene 只記不換）：照現在腳下重挑一次
            const want = _urlOf('lobby');
            if (audio.src !== want) audio.src = want;
            audio.load();
            if (!(_bridge() && _bridge().isActivitySuspended())) audio.play().catch(() => {});
        } else {
            btn.innerHTML = '<i class="fa-solid fa-volume-xmark"></i>';
            clearTimeout(_bgmRetryTimer);
            audio.pause();
        }
    }

    VoidAmbient.getBgmEl     = getLobbyBgmEl;
    VoidAmbient.playBgm      = (scene) => playLobbyBgm(_urlOf(scene));
    VoidAmbient.switchBgm    = (scene) => switchLobbyBgm(_urlOf(scene));
    // 腳下換了場景：正在放的話換成那裡的歌；沒在放（音樂關著、奧瑞亞收起來）只記著，下次 playBgm 自然挑對
    VoidAmbient.setScene     = (scene) => {
        scene = scene || '';
        if (scene === _scene) return;
        _scene = scene;
        const a = getLobbyBgmEl();
        if (!a || a.paused || !bgmEnabled) return;
        const url = _urlOf(scene === 'room404' ? '404' : 'lobby');
        if (a.src !== url) switchLobbyBgm(url);
    };
    VoidAmbient.pauseBgm     = () => { const a = getLobbyBgmEl(); if (a) a.pause(); };
    VoidAmbient.lock         = lock;
    VoidAmbient.locked       = locked;
    VoidAmbient.locks        = () => { _prune(); return [..._locks.keys()]; };
    VoidAmbient.toggleBgm    = toggleLobbyBgm;
    VoidAmbient.isEnabled    = () => bgmEnabled;
    VoidAmbient.currentBgUrl = () => '';   // 見最上面：舊大廳時段底圖從來不存在

    console.log('✅ VoidAmbient（BGM + 背景時段）模組就緒');
})(window.VoidAmbient = window.VoidAmbient || {});
