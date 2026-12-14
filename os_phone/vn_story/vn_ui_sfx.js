/**
 * os_phone/vn_story/vn_ui_sfx.js — 劇情播放器的介面提示音
 *
 * 三顆：click（一般點擊）、confirm（定案、存好）、chime（拿到東西、新訊息）；msg＝劇情手機新訊息，
 *   沒自訂時就是 chime，設置→劇情→畫面與聲音可以換成上傳的檔或網址（檔存 app_data vn_ui_sfx/msg）。
 *   每間聊天室還能各自挑一個（劇情手機「···」的提示音頁、聊天 app 聊天設定的訊息音），見下面 playMsg；沒挑的跟上面那一個。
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

    // ===== 每間聊天室自己的訊息音（劇情手機和聊天 app 共用一份） =====
    // 誰：聊天 app 的聊天室 id＝'c:'+id；劇情手機的聊天室名字對得到聊天 app 聯絡人就用他那把（兩邊同一個聲音），
    //   對不到（群聊、路人）記在劇情這邊的接續 key 'r:'+key——跟泡泡主題同一套規矩（wx_bubble_settings.js 的 roomState）。
    // 存：選哪個記 localStorage 'aurelia_msg_sfx::'+誰（備份用前綴收）；上傳的檔太大，放 app_data vn_ui_sfx/'msg::'+誰。
    //   沒選過＝跟設置→劇情「訊息音」那一個。開關、音量照舊跟劇情的設定。
    const SF_UI = 'https://raw.githubusercontent.com/nancywang3641/sound-files/5d73c6f243346cbe721ace6b8332d0ad29029768/aseets/';
    const MSG_LIB = [
        { id: 'chime',   name: '暖玻璃',  src: FILES.chime },
        { id: 'message', name: '訊息',    src: SF_UI + 'ui_sfx/message.mp3' },
        { id: 'notify',  name: '通知',    src: SF_UI + 'ui_sfx/notify.mp3' },
        { id: 'notice',  name: '提醒',    src: SF_UI + 'sfx/ui-notification.mp3' },
        { id: 'popup',   name: '彈出',    src: SF_UI + 'ui_sfx/pop_up01.mp3' },
        { id: 'pop',     name: '啵',      src: SF_UI + 'ui_sfx/happy-pop-2.mp3' },
        { id: 'tap',     name: '輕點',    src: SF_UI + 'ui_sfx/pop-click.mp3' },
    ];
    const MSG_KEY = 'aurelia_msg_sfx::';
    const MSG_FILE_MAX = 1.5 * 1024 * 1024;
    function _contactIdByName(name) {
        try { const B = win.WX_BUBBLE_SETTINGS; return (B && B._contactIdByName && name) ? (B._contactIdByName(name) || '') : ''; } catch (e) { return ''; }
    }
    function msgTarget(roomName, roomKey) {
        const id = _contactIdByName(roomName);
        if (id) return { key: 'c:' + id, via: 'contact' };
        const k = roomKey || roomName;
        return k ? { key: 'r:' + k, via: 'room' } : null;
    }
    function msgTargetOfChat(chatId) { return chatId ? { key: 'c:' + chatId, via: 'contact' } : null; }
    function _tk(t) { return t && (typeof t === 'string' ? t : t.key) || ''; }
    function msgGet(t) {
        const k = _tk(t);
        if (!k) return null;
        try { return JSON.parse(localStorage.getItem(MSG_KEY + k) || 'null'); } catch (e) { return null; }
    }
    const _roomData = new Map();   // 誰 → 上傳那個檔的 dataURL（最近用過的幾間，讀一次留著）
    function _forgetRoom(k) { _roomData.delete(k); }
    // 回 false＝沒存到（lsSet 會自己跳提示）
    function msgSet(t, cfg) {
        const k = _tk(t);
        if (!k) return false;
        const A = win.AUI || window.AUI;
        _forgetRoom(k);
        const old = msgGet(k);
        let ok = true;
        if (!cfg) { try { localStorage.removeItem(MSG_KEY + k); } catch (e) {} }
        else {
            const s = JSON.stringify(cfg);
            if (A && A.lsSet) ok = A.lsSet(MSG_KEY + k, s, '聊天室提示音');
            else { try { localStorage.setItem(MSG_KEY + k, s); } catch (e) { ok = false; } }
        }
        // 換掉上傳的那個檔：檔一起刪，不留在資料庫佔空間
        if (ok && old && old.k === 'file' && !(cfg && cfg.k === 'file')) {
            try { win.OS_DB?.deleteAppData?.('vn_ui_sfx', 'msg::' + k)?.catch?.(() => {}); } catch (e) {}
        }
        return ok;
    }
    async function _roomSrc(k) {
        const c = msgGet(k);
        if (!c) return null;   // 沒選過：跟預設
        if (c.k === 'mute') return { mute: true };
        if (c.k === 'lib') { const it = MSG_LIB.find(x => x.id === c.id); return it ? { src: it.src, cors: true } : null; }
        if (c.k === 'url' && /^https?:\/\//i.test(c.url || '')) return { src: c.url, cors: false };
        if (c.k === 'file') {
            if (_roomData.has(k)) return { src: _roomData.get(k), cors: false };
            try {
                const rec = await win.OS_DB?.getAppData?.('vn_ui_sfx', 'msg::' + k);
                if (rec && rec.data) {
                    _roomData.set(k, rec.data);
                    if (_roomData.size > 4) _roomData.delete(_roomData.keys().next().value);
                    return { src: rec.data, cors: false };
                }
            } catch (e) {}
        }
        return null;
    }
    let _lastMsgAt = 0;
    // 這間有新訊息：一輪回覆只響一聲（同一則回覆順便傳到別間的不再疊一聲）
    function playMsg(t, opts) {
        if (!isOn()) return;
        const now = Date.now();
        if (now - _lastMsgAt < 1500) return;
        _lastMsgAt = now;
        const v = _vol() * GAIN.msg;
        if (v <= 0) return;
        const k = _tk(t);
        (k ? _roomSrc(k) : Promise.resolve(null))
            .then(s => s || _msgSrc())
            .then(s => { if (!s.mute) _fire('msg', s.src, s.cors, v); })
            .catch(() => {});
    }
    function previewMsg(t) {
        const v = Math.max(0.15, _vol()) * GAIN.msg;
        const k = _tk(t);
        (k ? _roomSrc(k) : Promise.resolve(null))
            .then(s => s || _msgSrc())
            .then(s => { if (!s.mute) _fire('msg', s.src, s.cors, v); })
            .catch(() => {});
    }
    // 兩邊畫選單用：[{ v, label, sub, on }]（sub＝列右邊的小字）；v＝'' 跟預設、'mute'、'lib:<id>'、'file'（已經上傳的那個）、'url'（已經貼的網址）
    function msgOptions(t) {
        const c = msgGet(t);
        const cur = !c ? '' : c.k === 'lib' ? 'lib:' + c.id : c.k;
        const out = [{ v: '', label: '預設', sub: '設置→劇情的訊息音' }, { v: 'mute', label: '不響' }]
            .concat(MSG_LIB.map(x => ({ v: 'lib:' + x.id, label: x.name })));
        if (c && c.k === 'file') out.push({ v: 'file', label: '上傳的：' + (c.name || '音檔') });
        if (c && c.k === 'url') out.push({ v: 'url', label: '網址：' + ((c.url || '').replace(/^https?:\/\//i, '').split(/[?#]/)[0].split('/').pop() || '音檔') });
        out.forEach(o => { o.on = o.v === cur; });
        return out;
    }
    // 選一個（'' / 'mute' / 'lib:<id>'），選完試聽；回 false＝沒存到
    function msgPick(t, v) {
        const k = _tk(t);
        if (!k) return false;
        if (v === 'file' || v === 'url') { previewMsg(k); return true; }   // 已經是它：只試聽
        let ok;
        if (!v) ok = msgSet(k, null);
        else if (v === 'mute') ok = msgSet(k, { k: 'mute' });
        else if (/^lib:/.test(v) && MSG_LIB.some(x => 'lib:' + x.id === v)) ok = msgSet(k, { k: 'lib', id: v.slice(4) });
        else return false;
        if (ok) previewMsg(k);
        return ok;
    }
    // 貼網址（AUI.prompt）；回 true＝換好了
    async function msgAskUrl(t) {
        const k = _tk(t), A = win.AUI || window.AUI;
        if (!k || !A || !A.prompt) return false;
        const c = msgGet(k);
        const v = await A.prompt('提示音的網址（mp3、m4a、wav）', c && c.k === 'url' ? c.url : '');
        if (v == null) return false;
        const url = String(v).trim();
        if (!url) return false;
        if (!/^https?:\/\//i.test(url)) { A.alert && A.alert('網址要以 http:// 或 https:// 開頭。'); return false; }
        if (!msgSet(k, { k: 'url', url })) return false;
        previewMsg(k);
        return true;
    }
    // 上傳一個檔（file 是 <input type=file> 拿到的）；回 true＝換好了
    function msgSaveFile(t, f) {
        const k = _tk(t), A = win.AUI || window.AUI;
        return new Promise(resolve => {
            if (!k || !f) return resolve(false);
            if (f.size > MSG_FILE_MAX) { A && A.alert && A.alert('這個檔太大了，提示音請用 1.5MB 以內的短音檔。'); return resolve(false); }
            const rd = new FileReader();
            rd.onload = async () => {
                const DB = win.OS_DB || window.OS_DB;
                try {
                    if (!DB || !DB.saveAppData) throw new Error('no db');
                    await DB.saveAppData('vn_ui_sfx', 'msg::' + k, { name: f.name, data: rd.result });
                } catch (e) { A && A.alert && A.alert('沒存到，請再試一次。'); return resolve(false); }
                if (!msgSet(k, { k: 'file', name: f.name })) return resolve(false);
                previewMsg(k);
                resolve(true);
            };
            rd.onerror = () => { A && A.alert && A.alert('讀不到這個檔。'); resolve(false); };
            rd.readAsDataURL(f);
        });
    }

    const API = { play, preview, story, isOn, storyShown, forgetMsg, FILES,
        MSG_LIB, msgTarget, msgTargetOfChat, msgGet, msgSet, msgOptions, msgPick, msgAskUrl, msgSaveFile, playMsg, previewMsg };
    win.VN_UiSfx = API;
    if (win !== window) window.VN_UiSfx = API;
})();
