// os_phone/os/os_raw_bgm.js — 素顏企劃自己的背景音樂（OS_RAW_BGM）
//   開遊戲時 launchGameApp 會叫 suspendLobbyActivity 停掉大廳那首，這裡另放一首；關遊戲跟著停。
//   關遊戲那一格只是藏起來（畫面那支的 stop 不一定會跑），所以另外兩道：大廳那首一開始放就停（同一時間只放一首），
//   再加每秒看一次遊戲那格還看不看得到（大廳音樂關著時靠這道）。
//   錄音室打開時要放歌、MV、編舞，那邊叫 hold('studio', true) 先停，關掉再 hold('studio', false) 接著放。
//   開關跟大廳音樂同一個（VoidAmbient.isEnabled，大廳那顆喇叭）；切走分頁先停，回來再放。
//   音檔是 Suno 做的（訂閱期間做的可商用），鎖在 sound-files 那一版，音量照大廳 BGM 的 0.3。
(function () {
    'use strict';
    const win = window.parent || window;
    const SRC = 'https://raw.githubusercontent.com/nancywang3641/sound-files/6a0e7a0be5f0f4654b08676f52fcd34278f77b96/aseets/bgm/raw_agency_v1.mp3';
    const VOLUME = 0.3;
    let audio = null, on = false, host = null, watch = 0;
    const holds = new Set();

    const enabled = () => { const A = win.VoidAmbient || window.VoidAmbient; return !(A && A.isEnabled && A.isEnabled() === false); };
    function sync() {
        if (!audio) return;
        if (on && !holds.size && enabled() && !document.hidden) { if (audio.paused) audio.play().catch(() => {}); }
        else if (!audio.paused) audio.pause();
    }
    function start(el) {
        if (!audio) { audio = new Audio(SRC); audio.loop = true; audio.preload = 'auto'; audio.volume = VOLUME; }
        on = true; holds.clear(); host = el || null;
        clearInterval(watch);
        if (host) watch = setInterval(() => { if (!host.isConnected || !host.getClientRects().length) stop(); }, 1000);
        sync();
    }
    function stop() {
        on = false; holds.clear(); host = null;
        clearInterval(watch); watch = 0;
        if (audio) { audio.pause(); try { audio.currentTime = 0; } catch (e) {} }
    }
    function hold(key, yes) {
        if (yes) holds.add(key); else holds.delete(key);
        sync();
    }
    document.addEventListener('visibilitychange', sync);
    // play 不冒泡，掛在 capture 才收得到
    document.addEventListener('play', (e) => { if (on && e.target && e.target.id === 'lobby-bgm-player') stop(); }, true);

    win.OS_RAW_BGM = { start, stop, hold, playing: () => !!(audio && !audio.paused), src: SRC };
    window.OS_RAW_BGM = win.OS_RAW_BGM;
})();
