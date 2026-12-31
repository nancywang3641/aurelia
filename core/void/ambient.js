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
        if (on) { _locks.set(key, typeof alive === 'function' ? alive : null); pauseLobbyBgm(); }
        else _locks.delete(key);
        return _locks.size;
    }
    document.addEventListener('play', (e) => {   // play 不冒泡，掛 capture
        if (!e.target || e.target.id !== 'lobby-bgm-player') return;
        if (locked()) { try { e.target.pause(); } catch (err) {} }
    }, true);

    // iOS 只在手勢裡開一次輸出。換曲不再依賴媒體元素換 src 後的播放權限。
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
        (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    const useContext = ios && !!window.AudioContext;
    let ctx, gain, source, buffer, loading;
    let offset = 0, started = 0;
    let wanted = '', retryOnTap = false, paused = false;
    const _pos = {};   // 每首播到哪：換回來時接著放，不從頭
    let _fade = null;

    function canPlay() {
        const br = _bridge();
        return wanted && !paused && bgmEnabled && !document.hidden && br?.isPanelOpen() && !locked() && !br.isActivitySuspended();
    }

    function stopSource() {
        if (!source) return;
        offset = (offset + ctx.currentTime - started) % buffer.duration;
        source.stop();
        source.disconnect();
        source = null;
    }

    function pauseLobbyBgm() {
        clearInterval(_fade);
        _fade = null;
        clearTimeout(_bgmRetryTimer);
        _bgmRetryTimer = null;
        loading?.abort();
        stopSource();
        getLobbyBgmEl()?.pause();
    }

    function retryLater(url) {
        if (url !== wanted || !canPlay() || _bgmRetryCount >= BGM_MAX_RETRY) return;
        _bgmRetryCount++;
        clearTimeout(_bgmRetryTimer);
        _bgmRetryTimer = setTimeout(() => {
            _bgmRetryTimer = null;
            if (url !== wanted || !canPlay()) return;
            if (!useContext) getLobbyBgmEl()?.load();
            playLobbyBgm(url);
        }, BGM_RETRY_DELAY);
    }

    // decodeAudioData 不能中斷。舊解碼結束再取最新目標，避免連續換場同時解碼多首。
    async function loadTrack(url) {
        const job = loading = new AbortController();
        try {
            const res = await fetch(url, { signal: job.signal });
            if (!res.ok) throw new Error('BGM HTTP ' + res.status);
            const data = await res.arrayBuffer();
            if (job.signal.aborted) return;
            const decoded = await ctx.decodeAudioData(data);
            if (job.signal.aborted) return;
            buffer = decoded;
            playBuffer();
        } catch (err) {
            if (!job.signal.aborted) retryLater(url);
        } finally {
            loading = null;
            if (job.signal.aborted && canPlay()) playBuffer();
        }
    }

    function playBuffer() {
        if (!canPlay() || !ctx || ctx.state !== 'running' || source) return;
        if (!buffer) {
            if (!loading && !_bgmRetryTimer) loadTrack(wanted);
            return;
        }
        window.OS_RAW_BGM?.stop();
        source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.connect(gain);
        started = ctx.currentTime;
        source.start(0, offset);
        _bgmRetryCount = 0;
    }

    function wakeContext() {
        if (!ctx) {
            // Web Audio 預設跟著響鈴靜音鍵；改成 playback 才跟原本的 <audio> 一樣，靜音模式照樣放（iOS 17 起有）。
            try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
            ctx = new AudioContext();
            gain = ctx.createGain();
            gain.gain.value = BGM_VOLUME;
            gain.connect(ctx.destination);
            ctx.addEventListener('statechange', playBuffer);
        }
        if (ctx.state === 'running') playBuffer();
        else ctx.resume().then(playBuffer, () => { retryOnTap = true; });
    }

    function onGesture(e) {
        if (!e.isTrusted || !bgmEnabled || document.hidden || e.target.closest?.('#lobby-bgm-toggle')) return;
        if (useContext) {
            // 網頁版登入可能早於 onShow；先解鎖輸出，面板開啟且沒有鎖才載入。
            if ((!ctx || ctx.state !== 'running' || retryOnTap) &&
                (canPlay() || document.getElementById('aurelia-standalone-root'))) {
                retryOnTap = false;
                wakeContext();
            }
        } else if (retryOnTap && canPlay()) playLobbyBgm(wanted);
    }
    for (const type of ['touchend', 'pointerup', 'click', 'keydown']) {
        window.addEventListener(type, onGesture, { capture: true, passive: true });
    }

    function selectTrack(url) {
        if (wanted === url) return;
        clearTimeout(_bgmRetryTimer);
        _bgmRetryTimer = null;
        _bgmRetryCount = 0;
        loading?.abort();
        stopSource();
        buffer = null;
        offset = 0;
        wanted = url;
    }

    function playLobbyBgm(url) {
        selectTrack(url);
        clearInterval(_fade);
        _fade = null;
        if (!canPlay()) return;
        if (useContext) {
            if (ctx) wakeContext();
            return;
        }
        const audio = getLobbyBgmEl();
        if (!audio) return;
        audio.volume = BGM_VOLUME;
        if (audio.src !== url) {
            if (audio.src) _pos[audio.src] = audio.currentTime;
            audio.src = url;
            if (_pos[url]) audio.addEventListener('loadedmetadata', () => { if (audio.src === url) audio.currentTime = _pos[url]; }, { once: true });
            audio.onerror = () => retryLater(url);
            audio.load();
        }
        retryOnTap = false;
        audio.play().catch(err => {
            if (url !== wanted || err.name !== 'NotAllowedError') return;
            retryOnTap = true;
        });
    }

    // slow＝慢慢換（浮島：人走過去才換歌）：舊的兩秒多淡掉，新的再淡進來
    let _rise = null;
    function switchLobbyBgm(url, slow) {
        if (wanted === url && _fade) return;
        selectTrack(url);
        if (!canPlay()) return;
        const audio = getLobbyBgmEl();
        if (useContext || !audio || audio.paused) {
            playLobbyBgm(url);
            return;
        }
        if (!_fade && audio.src === url) return;
        clearInterval(_fade);
        clearInterval(_rise);
        const step = slow ? 0.006 : 0.05;
        _fade = setInterval(() => {
            const before = audio.volume;
            if (before > step) {
                audio.volume = before - step;
                // iOS 可能忽略音量設定，只有確實降低時才繼續淡出。
                if (audio.volume < before) return;
            }
            audio.pause();
            playLobbyBgm(url);
            if (slow && !audio.paused) {
                audio.volume = 0.01;
                _rise = setInterval(() => { if (_fade || audio.volume >= BGM_VOLUME - 0.006) { if (!_fade) audio.volume = BGM_VOLUME; clearInterval(_rise); return; } audio.volume += 0.006; }, 40);
            }
        }, 40);
    }

    function toggleLobbyBgm() {
        bgmEnabled = !bgmEnabled;
        AUI.lsSet('aurelia_bgm_enabled', String(bgmEnabled), '大廳音樂的開關');
        const btn = document.getElementById('lobby-bgm-toggle');
        if (btn) btn.innerHTML = bgmEnabled ? '<i class="fa-solid fa-volume-high"></i>' : '<i class="fa-solid fa-volume-xmark"></i>';
        if (!bgmEnabled) {
            pauseLobbyBgm();
            return;
        }
        _bgmRetryCount = 0;
        const url = _urlOf(_bridge()?.is404() ? '404' : 'lobby');
        if (useContext && !ctx) wakeContext();
        playLobbyBgm(url);
    }

    VoidAmbient.getBgmEl     = getLobbyBgmEl;
    VoidAmbient.playBgm      = (scene) => { paused = false; playLobbyBgm(_urlOf(scene)); };
    VoidAmbient.switchBgm    = (scene) => switchLobbyBgm(_urlOf(scene));
    VoidAmbient.setScene     = (scene, slow) => {
        scene = scene || '';
        if (scene === _scene) return;
        _scene = scene;
        switchLobbyBgm(_urlOf('lobby'), slow || window.LobbyIsle?.on);
    };
    VoidAmbient.pauseBgm     = () => { paused = true; pauseLobbyBgm(); };

    VoidAmbient.lock         = lock;
    VoidAmbient.locked       = locked;
    VoidAmbient.locks        = () => { _prune(); return [..._locks.keys()]; };
    VoidAmbient.toggleBgm    = toggleLobbyBgm;
    VoidAmbient.isEnabled    = () => bgmEnabled;
    VoidAmbient.currentBgUrl = () => '';   // 見最上面：舊大廳時段底圖從來不存在

    console.log('✅ VoidAmbient（BGM + 背景時段）模組就緒');
})(window.VoidAmbient = window.VoidAmbient || {});
