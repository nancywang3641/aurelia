/**
 * os_phone/vn_story/vn_ui_sfx.js — 劇情播放器的介面提示音
 *
 * 三顆：click（一般點擊）、confirm（定案、存好）、chime（拿到東西、新訊息）；msg＝劇情手機新訊息，
 *   沒自訂時就是 chime，設置→劇情→畫面與聲音可以換成上傳的檔或網址（檔存 app_data vn_ui_sfx/msg）。
 * 規矩：有結果才出聲；進出、返回、換分頁、翻下一句一律不出聲。所以不在 document 掛全頁點擊監聽，
 *   由各個有結果的那段程式自己叫 VN_UiSfx.play(kind, 倍率)。
 * 開關／音量：跟劇情的設定走（VN_Settings.data.uiSfx 預設開、sfxVolume 滑桿）；iPhone 改不了 .volume，走 VN_AudioGain。
 * story(kind)：章末線索、片尾、日誌那幾顆原本是大廳那套的音檔。劇情畫面開著時照同一個檔放、開關音量改跟劇情；
 *   在大廳打開時照舊交給 VoidUiSfx。
 * 音檔第一次用到才建，之後共用；沒有計時器、不在背景跑。
 */
(function () {
    'use strict';
    const win = window.parent || window;

    const V2 = 'https://raw.githubusercontent.com/nancywang3641/sound-files/f526723b4f3574142721d7afa8ffd97fe80bcb92/aseets/sfx/';
    const LOBBY_BASE = 'https://raw.githubusercontent.com/nancywang3641/sound-files/main/aseets/sfx/';
    const FILES = {
        click:   V2 + 'ui-click_v2.mp3',
        confirm: V2 + 'ui-confirm_v2.mp3',
        chime:   V2 + 'ui-chime_v2.mp3',
    };
    const GAIN = { click: 0.75, confirm: 1, chime: 1, msg: 1 };
    // 大廳那套的檔名和倍率（拿不到 VoidUiSfx.IDS 時的備用；倍率照 ui_sfx.js 的 GAIN）
    const LOBBY_FILES = {
        thread_new: 'ui-thread_new', thread_slot: 'ui-thread_slot', unlock: 'ui-unlock', book_stamp: 'ui-stamp',
        book_open: 'ui-book_open', book_close: 'ui-book_close', page_turn: 'Flip_paper', book_riffle: 'ui-book_riffle',
        paper_slide: 'ui-paper_slide', card_pick: 'ui-card_pick', pen_write: 'ui-pen_write', paper_tear: 'ui-paper_tear',
    };
    const LOBBY_GAIN = {
        thread_new: 0.8, thread_slot: 1, unlock: 1, book_stamp: 0.9, book_open: 1, book_close: 1, page_turn: 0.9,
        book_riffle: 0.9, paper_slide: 0.55, card_pick: 0.6, pen_write: 1, paper_tear: 0.9,
    };
    const UI_LEVEL = 0.7;   // 介面音比劇本裡的音效輕：滑桿預設 50 時≈大廳介面音的預設音量

    function _S() { const S = win.VN_Settings || window.VN_Settings; if (S && S.ensure) { try { S.ensure(); } catch (e) {} } return S; }
    function isOn() { const S = _S(); return !(S && S.data && S.data.uiSfx === false); }
    function _vol() {
        const S = _S();
        const v = S && S.data && S.data.sfxVolume != null ? parseInt(S.data.sfxVolume, 10) : 50;
        return Math.max(0, Math.min(1, (isNaN(v) ? 50 : v) / 100)) * UI_LEVEL;
    }

    // 劇情畫面開著沒（跟設置窗挑黑金那款同一個判斷）
    function _shown(el) { return !!(el && el.getClientRects().length && el.clientWidth > 0 && el.clientHeight > 0); }
    function storyShown() {
        const d = win.document || document;
        return _shown(d.getElementById('aurelia-vn-panel')) || _shown(d.getElementById('page-game'));
    }

    // ===== 自訂訊息音 =====
    let _msgData = null, _msgDataKey = '';   // 上傳那個檔讀出來的 dataURL（讀一次就留著）
    function _msgCfg() { const S = _S(); const d = (S && S.data) || {}; return { kind: d.msgSfx || '', url: d.msgSfxUrl || '', name: d.msgSfxName || '' }; }
    async function _msgSrc() {
        const c = _msgCfg();
        if (c.kind === 'url' && /^https?:\/\//i.test(c.url)) return { src: c.url, cors: false };
        if (c.kind === 'file') {
            if (_msgData && _msgDataKey === c.name) return { src: _msgData, cors: false };
            try {
                const rec = await win.OS_DB?.getAppData?.('vn_ui_sfx', 'msg');
                if (rec && rec.data) { _msgData = rec.data; _msgDataKey = c.name; return { src: rec.data, cors: false }; }
            } catch (e) {}
        }
        return { src: FILES.chime, cors: true };
    }
    function forgetMsg() { _msgData = null; _msgDataKey = ''; delete _pool.msg; }

    // ===== 播放 =====
    const _pool = {};
    function _make(src, cors) {
        const a = new Audio();
        if (cors) a.crossOrigin = 'anonymous';   // iPhone 要接 GainNode 才調得了音量，跨網域的檔沒開 CORS 會變無聲
        a.preload = 'auto';
        a.src = src;
        a._src = src;
        return a;
    }
    function _fire(key, src, cors, v) {
        let a = _pool[key];
        if (!a || a._src !== src) a = _pool[key] = _make(src, cors);
        if (!a.paused && a.currentTime > 0.02) a = _make(src, cors);   // 上一聲還在響就另開一條疊上去，連按不被截斷
        v = Math.max(0, Math.min(1, v));
        const G = win.VN_AudioGain || window.VN_AudioGain;
        if (G && G.set && (cors || !G.isIOS || !G.isIOS() || /^(data|blob):/.test(src))) G.set(a, v);
        else { try { a.volume = v; } catch (e) {} }
        try { a.currentTime = 0; } catch (e) {}
        const p = a.play();
        if (p && p.catch) p.catch(() => {});
    }
    // kind：click／confirm／chime／msg；mul：這一處再乘的倍率（支線小卡輕一點之類）
    function play(kind, mul) {
        if (!isOn()) return;
        const v = _vol() * (GAIN[kind] || 1) * (mul == null ? 1 : mul);
        if (v <= 0) return;
        if (kind === 'msg') { _msgSrc().then(s => _fire('msg', s.src, s.cors, v)).catch(() => {}); return; }
        if (!FILES[kind]) return;
        _fire(kind, FILES[kind], true, v);
    }
    // 試聽：開關關著也響一聲（在設置裡按的）
    function preview(kind) {
        const v = Math.max(0.15, _vol()) * (GAIN[kind] || 1);
        if (kind === 'msg') { _msgSrc().then(s => _fire('msg', s.src, s.cors, v)).catch(() => {}); return; }
        if (FILES[kind]) _fire(kind, FILES[kind], true, v);
    }
    // 章末線索、片尾、日誌：劇情畫面開著＝照同一個檔放、跟劇情的開關音量；不然交給大廳那套
    function story(kind) {
        const L = win.VoidUiSfx || window.VoidUiSfx;
        if (!storyShown()) { try { L && L.play && L.play(kind); } catch (e) {} return; }
        if (!isOn()) return;
        const ids = (L && L.IDS) || {};
        const f = ids[kind] || LOBBY_FILES[kind];
        if (!f) return;
        const src = /^https?:/.test(f) ? f : LOBBY_BASE + f + '.mp3';
        _fire('lobby:' + kind, src, true, _vol() * (LOBBY_GAIN[kind] || 1));
    }

    const API = { play, preview, story, isOn, storyShown, forgetMsg, FILES };
    win.VN_UiSfx = API;
    if (win !== window) window.VN_UiSfx = API;
})();
