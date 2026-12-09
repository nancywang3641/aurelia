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

    function playLobbyBgm(url) {
        const br = _bridge();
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
        const audio = getLobbyBgmEl();
        if (!audio) return;
        // 換場景和 404 進出常常前後各叫一次：已經在放這首、或正在淡出換成這首，就別再來一遍；
        //   換成別首就把上一個淡出停掉，同一時間只留一個（兩個疊著跑，最後放哪首看誰先跑完）
        if (!_fade && audio.src === url && !audio.paused) return;
        if (_fade && _fadeTo === url) return;
        if (_fade) clearInterval(_fade);
        _fadeTo = url;
        _fade = setInterval(() => {
            if (audio.volume > 0.05) { audio.volume = Math.max(0, audio.volume - 0.05); }
            else {
                clearInterval(_fade); _fade = null; _fadeTo = '';
                audio.pause();
                audio.volume = BGM_VOLUME;
                playLobbyBgm(url);
            }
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
    VoidAmbient.toggleBgm    = toggleLobbyBgm;
    VoidAmbient.isEnabled    = () => bgmEnabled;
    VoidAmbient.currentBgUrl = () => '';   // 見最上面：舊大廳時段底圖從來不存在

    console.log('✅ VoidAmbient（BGM + 背景時段）模組就緒');
})(window.VoidAmbient = window.VoidAmbient || {});
