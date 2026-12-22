// ----------------------------------------------------------------
// [檔案] os_landlord_room.js
// 路徑：os_phone/os/os_landlord_room.js
// 職責：房間＝舞台上的一個場景，不是面板裡的一張圖。
//   進房間 → 小人真的走進去(房間圖當底圖、房間地板當可走區)；
//   布置 → 站在房裡把包裹丟到想要的位置 → 按配送 → 整間房當場變樣。
//   生成邏輯全在 os_room_gen.js，這裡只管「走進去」與「站在裡面擺」。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const d = win.document;

    const MAX_ITEMS = 10;      // 一間房最多幾件（再多會擠成一團，生圖也顧不來）
    const DRAG_SLOP = 6;       // 位移小於這個算「點一下」不算拖曳
    // 🧍 小人多高不在這裡調：房間圖已經照「一個人＝固定像素高」縮放好了（os_room_gen 的 PERSON_PX），
    //   這裡照著用就好，小人才會在每一間房都是同一個大小。

    function _LL() { return win.OS_LANDLORD || window.OS_LANDLORD || null; }
    function _GEN() { return win.OS_ROOM_GEN || window.OS_ROOM_GEN || null; }
    function _SVG() { return win.OS_ROOM_SVG || window.OS_ROOM_SVG || null; }
    function _STAGE() { return win.LobbyStage || window.LobbyStage || null; }

    // 目前站在哪間房：進門時填，走出去就作廢
    let _ctx = null;   // { unitId, unitName, room, viewBox, floor, fit, items, deco }

    function _injectStyle() {
        if (d.getElementById('llr-style')) return;
        const s = d.createElement('style'); s.id = 'llr-style';
        s.textContent = [
            // 房間右下角的浮鈕組：跟舞台既有的聊天浮鈕同一種語言，位置錯開，由下往上疊
            // 左上、地點名牌底下（右下會被電腦寬右邊那條 dock、手機的聊天鈕蓋住）
            // 我的家・布置：底下一矮條（上排分類＋完成、中間家具橫著捲、最下面一行提示），整條固定高、只有家具那排自己捲；
            //   選中的家具＝房間裡一個金框＋旁邊浮一排按鈕（轉向、再一件、收起），不用回布置欄找
            '.llr-side{position:absolute;left:150px;right:108px;bottom:10px;z-index:65;display:flex;flex-direction:column;background:rgba(23,26,33,.96);border:1px solid #2c3140;border-radius:12px;color:#e7eaf1;overflow:hidden;font-size:13px}',
            '.llr-side-top{display:flex;align-items:center;gap:8px;padding:0 8px;border-bottom:1px solid #2c3140}',
            '.llr-side-chips{flex:1;min-width:0;display:flex;overflow-x:auto;overflow-y:hidden;scrollbar-width:none}',
            '.llr-side-chips::-webkit-scrollbar{display:none}',
            '.llr-side-tab{flex:0 0 auto;padding:10px 12px;background:none;border:0;color:#9aa1b0;font:inherit;cursor:pointer;white-space:nowrap}',
            '.llr-side-tab.is-on{color:#f0e2c6;box-shadow:inset 0 -2px #d9b06a}',
            '.llr-side-tab small{margin-left:4px;color:#d9b06a;font-size:11px}',
            '.llr-side-foot{flex:none;display:flex;gap:6px}',
            '.llr-side-foot .llr-btn{padding:6px 12px;white-space:nowrap}',
            '.llr-side-list{min-height:0;overflow-x:auto;overflow-y:hidden;padding:8px;display:flex;flex-direction:row;gap:8px;align-items:stretch;scrollbar-width:thin;scrollbar-color:#3a4052 transparent}',
            '.llr-side-item{position:relative;flex:0 0 92px;display:flex;flex-direction:column;align-items:center;gap:4px;padding:6px 4px;border:1px solid #2c3140;border-radius:10px;background:#1d2029;color:inherit;font:inherit;text-align:center;cursor:pointer;touch-action:pan-x}',
            '.llr-side-item:hover{border-color:#d9b06a}',
            '.llr-side-item.is-on{border-color:#d9b06a;background:#262a36}',
            '.llr-side-item:disabled{opacity:.45;cursor:default}',
            '.llr-side-pic{flex:none;width:60px;height:60px;border-radius:8px;background:#e9e3d6;display:flex;align-items:center;justify-content:center;overflow:hidden;color:#5b4a35}',
            '.llr-side-pic svg,.llr-side-pic img{width:100%;height:100%;object-fit:contain}',
            '.llr-side-tx{min-width:0;max-width:100%;font-size:12px;line-height:1.3}',
            '.llr-side-tx b{display:block;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
            '.llr-side-tx small{display:block;color:#9aa1b0;font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
            '.llr-side-n{position:absolute;right:4px;top:4px;min-width:18px;box-sizing:border-box;padding:0 5px;border-radius:9px;background:#d9b06a;color:#1b1d24;font-size:11px;font-weight:700;line-height:18px}',
            '.llr-side-empty{color:#9aa1b0;padding:12px 6px;line-height:1.6}',
            '.llr-side-tip{padding:0 12px 8px;color:#d9b06a;font-size:12px;line-height:1.4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
            '.llr-side-sep{flex:0 0 auto;align-self:stretch;display:flex;align-items:center;justify-content:center;writing-mode:vertical-rl;padding:0 3px 0 9px;border-left:1px solid #2c3140;color:#d9b06a;font-size:12px;letter-spacing:3px}',
            '.llr-side-sep:first-child{border-left:0;padding-left:2px}',
            '.llr-arr-meas{position:absolute;left:-9999px;top:0;width:10px;height:10px;visibility:hidden;pointer-events:none}',
            '.llr-arranging .llr-mine{cursor:grab}',
            '.llr-arr-box{position:absolute;left:0;top:0;z-index:63;pointer-events:none;box-sizing:border-box;border:2px solid #f4c06a;border-radius:12px;box-shadow:0 0 0 3px rgba(244,192,106,.22),0 0 14px rgba(244,192,106,.45)}',
            '.llr-arr-box.is-bad{border-color:#ff6b6b;box-shadow:0 0 0 3px rgba(255,107,107,.25),0 0 14px rgba(255,107,107,.5)}',
            '.llr-arr-box.is-new{animation:llr-arr-pulse .5s ease-in-out 4 alternate}',
            '@keyframes llr-arr-pulse{from{box-shadow:0 0 0 3px rgba(244,192,106,.22),0 0 14px rgba(244,192,106,.45)}to{box-shadow:0 0 0 7px rgba(244,192,106,.4),0 0 22px rgba(244,192,106,.8)}}',
            '.llr-arr-bar{position:absolute;left:0;top:0;z-index:66;display:flex;align-items:center;gap:4px;padding:5px;border-radius:12px;background:rgba(23,26,33,.96);border:1px solid rgba(217,176,106,.55);box-shadow:0 6px 18px rgba(0,0,0,.45);color:#e7eaf1;font-size:12px;white-space:nowrap}',
            '.llr-arr-box[hidden],.llr-arr-bar[hidden]{display:none}',
            '.llr-arr-bar b{padding:0 6px 0 4px;color:#f0e2c6;max-width:110px;overflow:hidden;text-overflow:ellipsis}',
            '.llr-arr-bar button{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;min-width:46px;padding:6px 8px;border:0;border-radius:9px;background:#262a36;color:inherit;font:inherit;font-size:11px;cursor:pointer}',
            '.llr-arr-bar button:hover{background:#343a4a}',
            '.llr-arr-bar button i{font-size:14px;color:#f4c06a}',
            '.llr-arr-bar button.is-del i{color:#ff9d9d}',
            '@media (prefers-reduced-motion:reduce){.llr-arr-box.is-new{animation:none}}',
            // 手機：貼在底下導覽列上面，卡片小一號、「回到預設擺法」只留圖示；布置時左上的鈕、搖桿收起（按住空地拖＝移畫面）
            '@media (max-width:760px){.llr-side{left:6px;right:6px;bottom:92px}',
            '  .llr-side-tab{padding:11px 10px}',
            '  .llr-side-list{padding:6px}',
            '  .llr-side-item{flex:0 0 78px;padding:5px 3px}',
            '  .llr-side-pic{width:46px;height:46px}',
            '  .llr-side-reset span{display:none}',
            '  .llr-side-foot .llr-btn{padding:8px 11px}',
            '  .llr-arr-bar button{min-width:44px;min-height:44px}}',
            '.llr-arranging .llr-fabs,.llr-arranging .lstage-joy{display:none!important}',
            '.llr-fabs{position:absolute;left:18px;top:112px;z-index:60;display:flex;flex-direction:column;gap:8px;align-items:flex-start}',
            '.llr-fab{display:flex;align-items:center;gap:7px;',
            '  padding:10px 14px;border-radius:22px;border:1px solid rgba(217,176,106,.55);background:rgba(14,16,21,.86);',
            '  color:#f0e2c6;font-size:13px;font-family:inherit;cursor:pointer}',
            '.llr-pick,.llr-near{position:absolute;box-sizing:border-box;background:#1f3a68;color:white;z-index:66;font-family:inherit;',
            '  border-radius:20px;padding:0 7px 7px;box-shadow:0 10px 26px #07173066,inset 0 0 0 1px #a6c9ff8a;pointer-events:auto}',
            '.llr-near{pointer-events:none;padding:5px 12px;font-size:13px;z-index:58;box-shadow:0 0 15px #ffdda5aa;white-space:nowrap}',
            '.llr-pick header{display:flex;align-items:center;justify-content:space-between;padding-left:10px;color:white;font-size:15px;height:40px}',
            '.llr-pick header strong:before{content:"";display:inline-block;width:6px;height:6px;border-radius:50%;background:#f4c06a;margin:0 8px 3px 0}',
            '.llr-pick header button{background:none;border:0;width:40px;height:40px;color:#dae8ff;font-size:17px;cursor:pointer}',
            '.llr-pick .llr-options{display:grid;grid-template-columns:repeat(var(--cols),minmax(0,1fr));gap:6px;overflow:auto;max-height:48vh}',
            '.llr-pick .llr-btn{flex-direction:column;background:linear-gradient(#fff,#edf3ff);border:0;color:#1f3a68;border-radius:13px;gap:8px;',
            '  padding:11px 3px 9px;font-size:14px;font-weight:600;line-height:1.3;white-space:normal;justify-content:center}',
            '.llr-pick .llr-btn i{color:#315788;font-size:21px}.llr-pick .llr-btn:is(:hover,:focus-visible){background:#ffedc6}',
            '.llr-pick:after{content:"";position:absolute;left:var(--tip);width:14px;height:14px;background:#1f3a68;transform:rotate(45deg);bottom:-6px}',
            '.llr-pick.below:after{top:-6px;bottom:auto}',
            '@media(max-width:600px){.llr-fabs.llr-tools{left:10px;right:10px;top:56px;flex-direction:row;justify-content:center;gap:5px;pointer-events:none}',
            '.llr-tools .llr-fab{pointer-events:auto;flex:1 1 0;max-width:58px;min-width:0;height:48px;padding:4px 0;gap:0;font-size:0;flex-direction:column;justify-content:center;border-radius:13px}',
            '.llr-tools .llr-fab i{font-size:15px}.llr-tools .llr-fab:after{content:attr(data-short);font-size:12px;line-height:1.2;margin-top:4px}}',
            '.llr-fab:hover{border-color:#d98fb0}',
            '.llr-fab:disabled{opacity:.5;cursor:default}',
            // 布置模式的工具列：螢幕座標，不跟著舞台縮放。手機放不下一排就換行（字不准被擠成直的一個字一行）
            '.llr-bar{position:absolute;left:0;right:0;bottom:0;z-index:62;display:flex;flex-wrap:wrap;gap:8px;justify-content:center;',
            '  padding:12px 14px;background:linear-gradient(180deg,rgba(14,16,21,0) 0%,rgba(14,16,21,.9) 45%)}',
            '.llr-bar .llr-btn{white-space:nowrap}',
            '.llr-btn{display:flex;align-items:center;gap:6px;padding:9px 14px;border-radius:10px;',
            '  border:1px solid #2c3140;background:#20242e;color:#e7eaf1;font-size:13px;font-family:inherit;cursor:pointer}',
            '.llr-btn:hover{border-color:#d98fb0}',
            '.llr-btn:disabled{opacity:.5;cursor:default}',
            '.llr-btn.is-go{border-color:rgba(217,176,106,.6);color:#f0e2c6}',
            '.llr-tip{position:absolute;left:0;right:0;top:0;z-index:62;padding:12px 16px;text-align:center;',
            '  color:#e7eaf1;font-size:13px;line-height:1.6;background:linear-gradient(180deg,rgba(14,16,21,.9) 0%,rgba(14,16,21,0) 100%);pointer-events:none}',
            // 包裹層：鋪滿舞台世界層，讓包裹的座標跟舞台同一套
            '.llr-layer{position:absolute;left:0;top:0;width:1536px;height:1024px}',
            // 包裹：掛在舞台世界層，吃同一個縮放，所以字級用世界座標放大
            '.llr-pkg{position:absolute;z-index:5000;transform:translate(-50%,-50%);display:flex;flex-direction:column;',
            '  align-items:center;gap:4px;padding:10px 14px;border-radius:14px;border:2px solid #d9b06a;',
            '  background:rgba(20,23,30,.88);color:#f0e2c6;font-size:26px;font-family:inherit;cursor:grab;',
            '  touch-action:none;white-space:nowrap}',
            '.llr-pkg.is-drag{cursor:grabbing;border-color:#d98fb0}',
            '.llr-pkg-unnamed{color:#9aa1b0}',
            // 包裹小窗與忙碌遮罩：蓋整個舞台
            '.llr-sheet{position:absolute;left:0;top:0;right:0;bottom:0;z-index:70;background:rgba(8,10,14,.72);',
            '  display:flex;align-items:center;justify-content:center;padding:18px}',
            '.llr-card{width:100%;max-width:320px;border:1px solid #2c3140;border-radius:12px;background:#171a21;padding:14px}',
            '.llr-card-title{font-size:13px;font-weight:700;color:#e7eaf1;margin-bottom:10px}',
            '.llr-field{display:block;font-size:11px;color:#9aa1b0;margin:8px 0 4px}',
            '.llr-input,.llr-area{width:100%;box-sizing:border-box;border:1px solid #2c3140;border-radius:8px;',
            '  background:#0e1015;color:#e7eaf1;font-family:inherit;font-size:12px;padding:8px}',
            '.llr-area{min-height:64px;resize:vertical}',
            '.llr-card-bar{display:flex;gap:8px;margin-top:12px}',
            '.llr-card-bar .llr-btn{flex:1;justify-content:center}',
            '.llr-fill{display:flex;align-items:center;gap:2px}',
            '.llr-fill .aui-help{background:none;border:0;color:#cdbf9f;padding:4px;font-size:15px;cursor:pointer}',
            '.llr-danger{border-color:#5a3038;color:#e0a0a8}',
            // 樓層清單：一層一顆，會換行
            '.llr-floors{display:flex;flex-wrap:wrap;gap:8px;margin-top:4px}',
            '.llr-floors .llr-btn{flex:0 0 auto}',
            '.llr-btn.is-now{border-color:rgba(217,176,106,.6);color:#f0e2c6}',
            '.llr-rent{margin:6px 0 8px;font-size:20px;font-weight:700;color:#f0e2c6}',
            '.llr-msg{margin-top:10px;font-size:12px;line-height:1.7;color:#9aa1b0}',
            '.llr-msg.is-bad{color:#e0a0a8}',
            // 擋路範圍：畫在舞台世界層的那張（跟著縮放）＋蓋滿舞台接點擊的透明層（不讓舞台把點擊當成走路）
            '.llr-pencv{position:absolute;left:0;top:0;width:1536px;height:1024px;z-index:4990;pointer-events:none}',
            '.llr-cap{position:absolute;left:0;top:0;right:0;bottom:0;z-index:61;cursor:crosshair;touch-action:none}',
            '.llr-bar-wrap{flex-wrap:wrap}',
            '.llr-btn.is-on{border-color:rgba(217,176,106,.8);color:#f0e2c6;background:#2d2a24}',
            // 紀念品小窗：一件一列，多了在小窗裡捲
            '.llr-souv-list{display:flex;flex-direction:column;gap:6px;max-height:min(52vh,360px);overflow-y:auto;overscroll-behavior:contain}',
            '.llr-souv{display:flex;align-items:center;gap:10px;width:100%;padding:6px 8px;border:1px solid #2c3140;border-radius:10px;',
            '  background:#20242e;color:#e7eaf1;font-family:inherit;text-align:left;cursor:pointer}',
            '.llr-souv:hover{border-color:#d98fb0}',
            '.llr-souv.is-placed{opacity:.6}',
            '.llr-souv-pic{flex:none;width:40px;height:40px;border-radius:8px;background:#0e1015;display:flex;align-items:center;justify-content:center;color:#cdbf9f;overflow:hidden}',
            '.llr-souv-pic img{width:100%;height:100%;object-fit:contain}',
            '.llr-souv-tx{min-width:0;display:flex;flex-direction:column;gap:2px}',
            '.llr-souv-tx b{font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
            '.llr-souv-tx small{font-size:11px;color:#9aa1b0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
            '.llr-busy{position:absolute;left:0;top:0;right:0;bottom:0;z-index:75;background:rgba(8,10,14,.8);',
            '  display:flex;align-items:center;justify-content:center;padding:18px;text-align:center;',
            '  color:#e7eaf1;font-size:14px;line-height:1.8}',
        ].join('\n');
        (d.head || d.documentElement).appendChild(s);
    }

    function _btn(iconClass, text, extraClass) {
        const b = d.createElement('button');
        b.type = 'button';
        b.className = 'llr-btn' + (extraClass ? ' ' + extraClass : '');
        b.innerHTML = '<i class="' + iconClass + '"></i> ' + text;
        return b;
    }
    function _esc(s) {
        return String(s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    const HOME_ID = 'home';          // 你自己那間（城市裡自己那棟房子走進去的）
    const HOME_TYPE = 'standard';    // 自家預設房型；之後升級公寓再讓它可換
    const HOME_FLOOR = 1;            // 🚨 自己住一樓,而且只有一樓——加蓋是往上長,自宅不會跟著複製上去

    function _specOfKey(key) {
        const RT = (_SVG() && _SVG().ROOM_TYPES) || {};
        const t = RT[key] || RT.standard || { w: 4.2, d: 4.0, wallH: 1.0, floor: 'oak' };
        return { w: t.w, d: t.d, wallH: t.wallH, floor: t.floor, window: true, label: t.label || '', typeKey: key };
    }
    // 那一戶的房間：寬深照房產手帳拉桿調過的（OS_ROOM_SVG.specFor），沒調過＝房型的
    function _specOf(unit) {
        const S = _SVG();
        return (S && S.specFor) ? S.specFor(unit && unit.roomTypeKey, unit) : _specOfKey(unit && unit.roomTypeKey);
    }

    // ── 走進一間房（房客的房 / 你自己家共用這條）──
    // 有成品圖就用成品圖，還沒布置過就用空房母圖——兩種都走得進去。
    async function _enter(container, info) {
        _injectStyle();
        const stage = _STAGE();
        if (!stage || typeof stage.enterRoom !== 'function') { _sorry(container, '這個版本的大廳還進不了房間。'); return; }
        if (typeof stage.isOn === 'function' && !stage.isOn()) { _sorry(container, '舞台目前是關的，先按大廳右上的手把圖示把它打開就能走進房間。'); return; }

        const LL = _LL(), GEN = _GEN();
        if (!LL || !GEN) { _sorry(container, '房間功能還沒載入完，稍等一下再試。'); return; }

        let room;
        try {
            room = await LL.getRoom(info.id);
            if (!room || !room.image) {
                // 還沒布置過：空房母圖當底，地板一樣走得
                // 🚨 personH 一定要帶上：少了它 stageLayers 會退回「拉滿舞台」，空房就跟布置過的房不同尺度
                const base = await GEN.buildBase(info.spec);
                room = { image: base.baseData, floor: base.room.floor, inner4: base.room.inner4, viewBox: base.room.viewBox, personH: base.room.personH, order: [] };
            // 缺幾何要重算。最後那條是相容用的：玄關上線後、inner4 上線前存的房間會是
            // 「8 點 floor 但沒有 inner4」，那種要重算才拿得到房內四角（玄關之前存的 4 點 floor 本身就等於房內四角，不用動）。
            } else if (!room.floor || !room.viewBox || !room.personH || (room.floor.length > 4 && !room.inner4)) {
                // 舊存檔缺幾何 → 用同一份房規格重算一次（同 spec 出的幾何完全一樣，對得上那張圖）
                const base = await GEN.buildBase(info.spec);
                room = Object.assign({}, room, { floor: base.room.floor, inner4: base.room.inner4, viewBox: base.room.viewBox, personH: base.room.personH });
            }
        } catch (e) {
            console.warn('[LandlordRoom] 開房失敗', e);
            _sorry(container, (e && e.message) || '房間暫時打不開。');
            return;
        }

        let layers;
        try {
            layers = await GEN.stageLayers(room, 1536, 1024);
        } catch (e) {
            console.warn('[LandlordRoom] 房間圖層失敗', e);
            _sorry(container, '房間的圖讀不進來，再試一次。');
            return;
        }

        _ctx = {
            unitId: info.id,
            unitName: info.name,
            spec: info.spec,
            room: room,
            viewBox: layers.viewBox,
            fit: layers.fit,
            floor: room.floor,
            exit: info.exit,
            items: null,
            deco: null,
        };

        // 🕹 自己家裡也立一根控制柱：還沒加蓋公寓的人是走進自宅的，
        //    柱子只放走廊的話，他就永遠找不到加蓋的地方（雞生蛋）。
        let base = layers.base, extraDoors = null;
        if (info.lift) {
            const bea = await _placeBeacon(layers.base, layers.innerStage || layers.floorStage, layers.figurePx, info.liftFloor || 1);
            base = bea.base;
            if (bea.door) extraDoors = [bea.door];
        }

        stage.enterRoom({
            base: base,
            mask: layers.mask,
            floorStage: layers.floorStage,
            header: {
                name: info.name,
                badge: info.badge || (info.name + '的房間'),
                ph: info.lift ? '在房裡走走、按右下角布置，走到那根柱子可以加蓋樓層…' : '在房裡走走，或按右下角布置這間房…',
            },
            exit: info.exit,
            doors: extraDoors,
            actorPx: layers.figurePx,
            spawn: layers.spawn || null,
        });

        // 面板讓開，讓舞台變成主角
        try { if (win.PhoneSystem && typeof win.PhoneSystem.goHome === 'function') win.PhoneSystem.goHome(); } catch (e) {}
    }

    // 從房產面板點某一戶「進房間」
    async function open(container, unitId) {
        const LL = _LL();
        if (!LL) { _sorry(container, '房產還沒載入完，稍等一下再試。'); return; }
        let unit;
        try {
            const state = await LL.getState();
            unit = state.units.find(function (u) { return u.id === unitId; });
            if (!unit) throw new Error('找不到這一戶。');
        } catch (e) {
            console.warn('[LandlordRoom] 讀這一戶失敗', e);
            _sorry(container, (e && e.message) || '房間暫時打不開。');
            return;
        }
        // 空房也進得去（空房就是拿來布置的），標題別假裝有房客
        // 走出這一戶＝回到這棟、站那層那扇門前（公寓戶一定是從樓裡進來的）
        const at = unit.floor ? (_bldg(unit.floor) + '樓 · ') : '';
        return _enter(container, {
            id: unitId,
            name: unit.tenantName || '空房',
            badge: at + (unit.tenantName ? (unit.tenantName + '的房間') : '還沒有房客'),
            spec: _specOf(unit),
            exit: unit.floor ? { panel: 'apartment-back', floor: unit.floor, unitId: unitId } : { to: 'city', spawn: CITY_SPAWN },
        });
    }

    // 🏠 從城市走進自己那棟房子
    async function openHome() {
        const LL = _LL();
        let saved = null, floors = 0;
        try { if (LL) saved = await LL.getRoom(HOME_ID); } catch (e) {}
        try { if (LL) floors = ((await LL.getState()).floors) || 0; } catch (e) {}
        const info = {
            id: HOME_ID,
            name: '你的家',
            badge: floors > 0 ? (_bldg(HOME_FLOOR) + '樓 · 你的家') : '你的家',   // 蓋了公寓才有樓層可言
            spec: _specOfKey((saved && saved.roomTypeKey) || HOME_TYPE),
            // 蓋了公寓＝自己那戶在 2 樓,走出來回到樓裡那扇門前;還沒蓋才是直接走回城市
            exit: floors > 0 ? { panel: 'apartment-back', floor: HOME_FLOOR, unitId: HOME_ID } : { to: 'city', spawn: CITY_SPAWN },
            lift: true, liftFloor: Math.max(1, floors),   // 自己家裡看得到那根柱子
        };
        // 🛋 自己家＝預設房（積木房，12-13 起取代生圖那間）；預設房的程式沒載到（載入失敗）才退回生圖那條
        if (await _enterPreset(info)) return;
        return _enter(null, info);
    }
    // 🏘 有沒有自己的家＝跟交易所白兔買過房（OS_PT 的 player 地塊）。
    //   沒買：根節點掛 aur-no-home（大廳右邊那排的「房產」靠它藏，lobby.css）、手環的房產卡不出（lobby_wrist.js 問 homeBuilt）；
    //   null＝還沒讀到，當作有（老玩家不會一開場閃一下少一顆）
    let _homeBuilt = null;
    function homeBuilt() { return _homeBuilt; }
    async function _syncHome() {
        const PT = win.OS_PT || window.OS_PT;
        if (!PT || typeof PT.getPlotBuilt !== 'function') return _homeBuilt;
        let b;
        try { b = !!(await PT.getPlotBuilt('player')); } catch (e) { return _homeBuilt; }
        if (b !== _homeBuilt) {
            _homeBuilt = b;
            [win.document, document].forEach(function (d) { try { d.documentElement.classList.toggle('aur-no-home', !b); } catch (e) {} });
            try { win.dispatchEvent(new CustomEvent('aurelia-home-sync', { detail: { built: b } })); } catch (e) {}
        }
        return b;
    }
    const _onPlot = function (e) { if (!e || !e.detail || String(e.detail.plotId || 'player') === 'player') _syncHome(); };
    win.addEventListener('os-pt-plot-changed', _onPlot);
    if (window !== win) window.addEventListener('os-pt-plot-changed', _onPlot);   // 交易所發在它自己那個 window
    win.addEventListener('lstage-mounted', function () { _syncHome(); });
    setTimeout(_syncHome, 1500);
    // 沒家時的「我的家」：走到城市那塊空地（自家門口外），提示去哪買
    function _toEmptyLot() {
        const stage = _STAGE(), go = stage && stage._b && stage._b.goScene;
        if (typeof go === 'function' && (typeof stage.isOn !== 'function' || stage.isOn())) go('city', CITY_SPAWN);
        try { AUI.toastr && AUI.toastr.info('這塊地還空著：到交易所跟白兔買房，才會蓋起你的家。'); } catch (e) {}
    }
    // 兩條路發這個事件：
    //   ① 城市裡走進自己那棟的門（lobby_stage 的 panel 型門，detail 帶 door）：蓋了公寓就先進這棟（剖面三層，人站在 1 樓大門內），還沒蓋＝那棟就是自己家
    //   ② 地點「我的家」、手環的捷徑（沒帶 door）：直接進自己家，不經過一樓（要去樓裡逛從家門走出去就是那層走廊）
    //   還沒跟白兔買房＝沒有家：一律帶到城市那塊空地（自家門口外），不給進預設房
    win.addEventListener('lstage-open-myhome', function (e) {
        const viaDoor = !!(e && e.detail && e.detail.door);
        (async function () {
            if ((await _syncHome()) === false) { _toEmptyLot(); return; }
            let floors = 0;
            if (viaDoor) {
                try { const LL = _LL(); if (LL) floors = ((await LL.getState()).floors) || 0; }
                catch (err) { console.warn('[LandlordRoom] 讀樓層失敗,當作還沒蓋公寓', err); }
            }
            if (floors > 0) await openStack(0);
            else await openHome();
        })().catch(function (e) { console.warn('[LandlordRoom] 進自己那棟失敗', e); });
    });

    // ── 🏢 公寓大樓：剖面三層疊在同一張畫面（12-15 起，場景在 lobby_stage.js 的 aptstack；取代一樓大廳＋每層一條走廊）──
    //   房東這邊的「第 1 層」＝這棟的 2 樓（一樓是大廳）：畫面上寫樓層一律走 _bldg。
    //   畫面最多畫到 3 樓（房東第 1、2 層）；蓋到 4 樓以上的資料照留，那幾層的房間從房產手帳進。
    //   每層三扇門：自住那層最左是自家木門、其他樓換鄰居門；有人住的門亮、空房的門暗。
    const CITY_SPAWN = { x: 364, y: 892 };   // 從樓裡出來站的位置＝自家門口外
    // 🕹 走廊裡那根控制錨點：加蓋樓層／換樓層都走它（先借城市的信標素材頂著）
    const CDN = 'https://cdn.jsdelivr.net/gh/nancywang3641/sound-files@main/';
    const BEACON = { file: 'city/obj/beacon_short_01_day.png', w: 130, h: 204 };

    function _loadImg(src) {
        return new Promise(function (resolve, reject) {
            const im = new win.Image();
            if (!String(src).startsWith('data:')) im.crossOrigin = 'anonymous';
            im.onload = function () { resolve(im); };
            im.onerror = function () { reject(new Error('圖讀不到：' + src)); };
            im.src = src;
        });
    }
    // 把控制錨點立在地板前緣靠邊（那一帶通常是空的，不會壓到家具，也不擋走廊盡頭的門）。
    // 🚨 圖畫不上去也要留下觸發區——不然沒公寓的人就永遠找不到加蓋的地方。
    // 🚨 floorStage 這裡要傳 innerStage（房內四角）：floor 含玄關，[0]/[1] 會變成門口那塊的角
    async function _placeBeacon(baseUrl, floorStage, figurePx, floor) {
        const fFL = (floorStage || [])[0], fFR = (floorStage || [])[1];
        if (!fFL || !fFR) return { base: baseUrl, door: null };
        const bh = Math.max(60, (figurePx || 120) * 0.92), bw = bh * BEACON.w / BEACON.h;
        const bx = fFL[0] + (fFR[0] - fFL[0]) * 0.12, by = fFL[1] + (fFR[1] - fFL[1]) * 0.12;
        // 🚨 觸發區要往地板「內側」鋪，不能跨到地板外緣：
        //    柱子立在地板前緣，往外那半塊根本走不到，可走的只剩十幾像素＝走過去常常踩不到。
        const door = { x: bx - bw / 2, y: by - 62, w: Math.max(80, bw), h: 62, panel: 'apartment-lift', floor: floor || 1 };
        let base = baseUrl, img = null;
        try {
            const imgs = await Promise.all([_loadImg(CDN + BEACON.file), _loadImg(baseUrl)]);
            img = imgs[0];
            const cv = d.createElement('canvas'); cv.width = 1536; cv.height = 1024;
            const cx = cv.getContext('2d');
            cx.drawImage(imgs[1], 0, 0);
            cx.drawImage(imgs[0], bx - bw / 2, by - bh, bw, bh);   // 底部中心對齊地板上那一點
            base = cv.toDataURL('image/png');
        } catch (e) { console.warn('[LandlordRoom] 控制錨點的圖畫不上去，觸發區還在', e); }
        // img／rect：預設房的房間是每格現畫的一張 canvas（蓋在底圖上），柱子要每格再畫上去
        return { base: base, door: door, img: img, rect: { x: bx - bw / 2, y: by - bh, w: bw, h: bh } };
    }

    function _bldg(floor) { return (floor || 0) + 1; }   // 房東的第幾層 → 這棟的幾樓
    function _stageReady() {
        const stage = _STAGE();
        if (!stage || typeof stage.enterApt !== 'function') { _sorry(null, '這個版本的大廳還進不了公寓。'); return null; }
        if (typeof stage.isOn === 'function' && !stage.isOn()) { _sorry(null, '舞台目前是關的，先按大廳右上的手把圖示把它打開就能走進公寓。'); return null; }
        return stage;
    }
    const STACK_MAX = 2;   // 剖面最多畫房東的前兩層（＝2、3 樓）
    // 某一層的三扇門：門通到哪一戶、門牌、用哪張門（floor＝房東的第幾層）
    function _floorSlots(floor, units) {
        const F = _bldg(floor);
        // 門牌＝樓層＋戶別（2 樓的 a 戶 → 2A）；名字太長會擠爆，截短
        const slotOf = function (u) {
            return u ? { panel: 'apartment', unitId: u.id, plate: F + String.fromCharCode(65 + (u.slot || 0)), sub: u.tenantName ? String(u.tenantName).slice(0, 6) : '空房',
                         art: u.tenantName ? 'neighbor-occupied' : 'neighbor-empty' }
                : { panel: 'apartment-locked', plate: '', sub: '', art: 'neighbor-empty' };
        };
        const bySlot = function (k) { return units.find(function (u) { return (u.slot || 0) === k; }) || null; };
        // 三扇門（左、中、右）：自住那層＝自家（木門）＋A、B；其他樓三扇都是鄰居門＝A、B、C
        const mine = floor === HOME_FLOOR;
        const doorSlot = mine ? { a: 0, b: 1 } : { home: 0, a: 1, b: 2 };   // 那扇門＝第幾戶
        return {
            doorSlot: doorSlot,
            slots: {
                home: mine ? { panel: 'apartment', unitId: HOME_ID, plate: '我家', sub: '', art: 'home-occupied' } : slotOf(bySlot(0)),
                a: slotOf(bySlot(doorSlot.a)),
                b: slotOf(bySlot(doorSlot.b)),
            },
        };
    }
    // 走進這棟（floor＝人在房東的第幾層，0＝1 樓大廳）：
    //   opts.fromUnit＝從哪一戶走出來，就站那扇門前；opts.fromLift＝搭電梯過來，站那層電梯前；都沒有＝從大門走進來
    //   畫不出來的樓層（4 樓以上）一律落在 1 樓電梯前。
    async function openStack(floor, opts) {
        opts = opts || {};
        const LL = _LL();
        if (!LL) { _sorry(null, '房間功能還沒載入完，稍等一下再試。'); return; }
        const stage = _stageReady();
        if (!stage) return;
        let state;
        try { state = await LL.getState(); }
        catch (e) { console.warn('[LandlordRoom] 讀樓層失敗', e); _sorry(null, '這棟樓的資料暫時讀不到，再走過來一次。'); return; }
        const shown = Math.min(state.floors || 0, STACK_MAX);
        const all = state.units || [];
        const levels = [];
        let spawnSlot = null;
        for (let f = 1; f <= shown; f++) {
            const units = all.filter(function (u) { return (u.floor || 1) === f; });
            const fs = _floorSlots(f, units);
            levels.push({ slots: fs.slots });
            if (f === floor && opts.fromUnit) {
                if (opts.fromUnit === HOME_ID && f === HOME_FLOOR) spawnSlot = 'home';
                else {
                    const u = units.find(function (x) { return x.id === opts.fromUnit; });
                    if (u) spawnSlot = Object.keys(fs.doorSlot).find(function (k) { return fs.doorSlot[k] === (u.slot || 0); }) || null;
                }
            }
        }
        let at = floor || 0, fromLift = !!opts.fromLift;
        if (at > shown) { at = 0; fromLift = true; }   // 4 樓以上那幾戶走出來：回 1 樓電梯前
        if (opts.fromUnit && !spawnSlot) fromLift = true;
        _ctx = null;   // 樓裡不是「站在某一間房裡」，布置那套不能作用
        stage.enterApt('aptstack', { levels: levels, at: at, spawnSlot: spawnSlot, fromLift: fromLift });
        try { if (win.PhoneSystem && typeof win.PhoneSystem.goHome === 'function') win.PhoneSystem.goHome(); } catch (e) {}
    }
    // 「房產」那顆（大廳停靠列、手環）：蓋了公寓＝傳到 1 樓大廳、到了順手打開房產手帳（關掉手帳人就站在大廳）；
    //   還沒蓋公寓、舞台關著（只有立繪的模式）、讀不到資料＝照舊只開手帳，在哪裡都能管
    async function goEstate() {
        const BOOK = win.OS_LANDLORD_BOOK, openBook = function () { try { if (BOOK && BOOK.open) BOOK.open(); } catch (e) { console.warn('[LandlordRoom] 房產手帳開不了', e); } };
        if ((await _syncHome()) === false) { _toEmptyLot(); return; }   // 還沒買房：沒有房產可管（按鈕平常已經藏起來，這裡是保險）
        const LL = _LL(), stage = _STAGE();
        let floors = 0;
        try { if (LL) floors = ((await LL.getState()).floors) || 0; } catch (e) {}
        if (!floors || !stage || typeof stage.enterApt !== 'function' || (typeof stage.isOn === 'function' && !stage.isOn())) { openBook(); return; }
        const S = stage._S;
        if (!(S && S.scene === 'aptstack' && !S.aptFloor)) {
            await openStack(0);
            const t0 = Date.now();
            while (Date.now() - t0 < 6000 && !(S && S.scene === 'aptstack' && !S.transitioning)) await new Promise(function (r) { setTimeout(r, 120); });
        }
        openBook();
    }
    // 舊名字照樣能叫（別的地方、舊測試）
    function openLobby(fromLift) { return openStack(0, { fromLift: !!fromLift }); }
    function openCorridor(floor, fromUnit) { return openStack(floor || 1, fromUnit ? { fromUnit: fromUnit } : { fromLift: true }); }
    // 換到某一層：已經在樓裡就直接搭過去（不重掛、大廳的人不重刷）；從自己家那根柱子來的才整棟重進
    function _goFloor(i) {
        const stage = _STAGE();
        const S = stage && stage._S;
        if (S && S.scene === 'aptstack' && typeof stage.aptGoFloor === 'function' && stage.aptGoFloor(i)) return Promise.resolve();
        return openStack(i, { fromLift: true });
    }

    // 🕹 搭電梯（每層都有）／自己家裡那根控制柱：加蓋一層、換到其他樓層
    async function _openLift(floor) {
        // 🚨 樣式一定要在這裡補注入：走「城市→走廊→柱子」一路過來的人從沒進過任何房間，
        //   _injectStyle 只掛在進房那條路上＝.llr-sheet 沒有樣式，面板掛了也是透明的一片
        //   ——這才是「第一次踩柱子沒反應、進出一次房間就好」的真兇（DB 冷熱只是剛好同路）。
        _injectStyle();
        const LL = _LL(), stage = _STAGE();
        // 🚨 S.root 可能還指著上一個場景那顆已經被 remove 的節點：掛上去＝面板開了但看不見
        //   （症狀就是「第一次走過去沒反應，進出一趟房間就好了」）。掛之前先確認它還在畫面上。
        let root = stage && stage._S && stage._S.root;
        if (root && !root.isConnected) root = null;
        if (!root) root = d.querySelector('.lobby-left') || d.body;
        if (!LL || !root) return;
        if (root.querySelector('.llr-sheet')) return;   // 已經開著就不疊第二層

        // 🚨 先把面板掛上去、再去讀資料：反過來的話，DB 冷啟動那幾百毫秒裡玩家已經走開了，
        //   等資料回來面板才「突然跳出」，接著換場把整個舞台容器移除，面板又跟著消失
        //   ——症狀就是「走到柱子沒反應，碰到房間門才閃一下」。
        const sheet = d.createElement('div'); sheet.className = 'llr-sheet';
        const card = d.createElement('div'); card.className = 'llr-card';
        const title = d.createElement('div'); title.className = 'llr-card-title'; title.textContent = '這棟樓';
        card.appendChild(title);
        const list = d.createElement('div'); list.className = 'llr-floors';
        card.appendChild(list);
        const msg = d.createElement('div'); msg.className = 'llr-msg';
        msg.textContent = '正在看這棟樓…';
        card.appendChild(msg);
        const bar = d.createElement('div'); bar.className = 'llr-card-bar';
        const closeBtn = _btn('fa-solid fa-xmark', '關上');
        bar.appendChild(closeBtn);
        card.appendChild(bar);
        sheet.appendChild(card); root.appendChild(sheet);

        function close() { try { sheet.remove(); } catch (e) {} }
        closeBtn.onclick = close;

        let state;
        try { state = await LL.getState(); }
        catch (e) {
            console.warn('[LandlordRoom] 讀樓層失敗', e);
            msg.className = 'llr-msg is-bad'; msg.textContent = '這棟樓的資料暫時讀不到，關上再走過來一次。';
            return;
        }
        if (!sheet.isConnected) return;   // 讀的時候玩家已經換場了，別再往一個被丟掉的面板填東西

        const cfg = LL._cfg || {};
        const maxFloors = Math.min(cfg.maxFloors || 4, STACK_MAX), perFloor = (cfg.unitsPerFloor || 2) + 1, price = cfg.floorPrice || 600;   // 加蓋的都不是自住那層：一層 3 間；畫面最多畫到 3 樓
        const floors = state.floors || 0;
        // 在自己家裡那根柱子打開的：人不在這棟的哪一層，沒有「現在這層」
        const inStack = !!(stage && stage._S && stage._S.scene === 'aptstack');
        const now = inStack ? floor : -1;
        const go = function (i) { close(); _goFloor(i).catch(function (err) { console.warn('[LandlordRoom] 換樓層失敗', err); }); };

        // 一樓大廳（floor 0＝人就在大廳）
        const lob = _btn('fa-solid fa-door-open', '1樓 大廳', now === 0 ? 'is-now' : '');
        if (now === 0) lob.disabled = true;
        else lob.onclick = function () { go(0); };
        list.appendChild(lob);
        for (let i = 1; i <= Math.min(floors, STACK_MAX); i++) {
            const b = _btn('fa-solid fa-building', _bldg(i) + '樓' + (i === HOME_FLOOR ? '（你家）' : ''), i === now ? 'is-now' : '');
            if (i === now) b.disabled = true;
            else b.onclick = (function (k) { return function () { go(k); }; })(i);
            list.appendChild(b);
        }
        msg.textContent = floors > STACK_MAX ? (_bldg(STACK_MAX + 1) + ' 樓以上的房間在房產手帳裡管理。')
            : floors >= maxFloors ? ('已經蓋到 ' + _bldg(floors) + ' 樓，不能再往上了。')
            : ('再加一層，就多 ' + perFloor + ' 間可以出租。');

        const add = floors < maxFloors ? _btn('fa-solid fa-layer-group', '加蓋一層（' + price + '）', 'is-go') : null;
        if (add) bar.appendChild(add);
        if (add) add.onclick = async function () {
            add.disabled = true;
            let r;
            try { r = await LL.addFloor(); }
            catch (e) { console.warn('[LandlordRoom] 加蓋失敗', e); r = { ok: false, reason: 'save' }; }
            if (r && r.ok) { close(); await openStack(r.floors, { fromLift: true }); return; }   // 蓋好就整棟重畫、直接站到新那層的電梯前
            msg.className = 'llr-msg is-bad';
            msg.textContent = r && r.reason === 'poor' ? ('還差 ' + r.short + ' 才蓋得起這一層。')
                : r && r.reason === 'nohouse' ? '要先在城市裡有自己的房子。'
                : r && r.reason === 'max' ? '已經蓋到頂了。'
                : '這次沒蓋成，錢沒有扣掉，再試一次就好。';
            add.disabled = false;
        };
    }
    win.addEventListener('lstage-open-apartment-lift', function (e) {
        const door = (e && e.detail && e.detail.door) || null;
        // 🚨 0＝人在一樓大廳（電梯）——別寫成 floor || 1，會把大廳當成 2 樓
        const f = door && door.floor != null ? Number(door.floor) : 1;
        _openLift(isFinite(f) ? f : 1).catch(function (err) { console.warn('[LandlordRoom] 開控制錨點失敗', err); });
    });

    // 從某一戶走出來＝回到這棟、站在那層那扇門前（不是一路彈回城市）
    win.addEventListener('lstage-open-apartment-back', function (e) {
        const door = (e && e.detail && e.detail.door) || null;
        openStack((door && door.floor) || 1, { fromUnit: door && door.unitId }).catch(function (err) { console.warn('[LandlordRoom] 回這棟失敗', err); });
    });
    // 3 樓以上最左那扇木門：你家只在 2 樓
    win.addEventListener('lstage-open-apartment-locked', function () {
        _sorry(null, '這扇門鎖著。你家在 ' + _bldg(HOME_FLOOR) + ' 樓。');
    });

    // 樓裡各戶的門：自己那戶走自宅那條，其他走出租戶那條
    win.addEventListener('lstage-open-apartment', function (e) {
        const door = (e && e.detail && e.detail.door) || null;
        if (!door || !door.unitId) return;
        const id = door.unitId;
        (id === HOME_ID ? openHome() : open(null, id))
            .catch(function (err) { console.warn('[LandlordRoom] 進這一戶失敗', err); });
    });

    // 進不了房間就講一聲（現在所有入口都是舞台/手帳來的,一律 toast,不再畫回手機面板）
    function _sorry(container, msg) {
        try { AUI.toastr && AUI.toastr.info(msg); } catch (e) {}
    }

    // ── 房間掛好了 → 在場景右下角放「布置這間房」 ──
    win.addEventListener('lstage-mounted', async function (e) {
        try {
            if (!_ctx || !e.detail || e.detail.scene !== 'room') return;
            // 房間建好到舞台掛好之間，衣櫥的共用面板可能剛好睡著（沒人在畫就會睡）：進門那一步要用到主角的角色包，睡著時會丟錯，
            //   結果畫布留著、迴圈沒跑、按鈕也沒掛，房間看得到但點什麼都沒反應。先叫醒再掛；醒著時不等，照舊同一刻掛好
            const pv = _ctx.preset, E = win.LobbyEmber || window.LobbyEmber, waking = pv && pv.c && E && E.wakeForDraw ? E.wakeForDraw() : null;
            if (waking) { await waking; if (!_ctx || _ctx.preset !== pv || pv.leaving) return; }
            const stage = _STAGE();
            const root = stage && stage._S && stage._S.root;
            if (!root || stage._S.scene !== 'room') return;
            _injectStyle();
            if (_ctx.preset) _presetMount(_ctx.preset);
            _mountFabs(root);
            if (_arrResume && _ctx.preset) { const r = _arrResume; _arrResume = null; _arrOpen(root, _ctx.preset, r); }   // 換地板、回到預設擺法重進來的：布置欄接著開
        } catch (err) { console.warn('[LandlordRoom] 房間工具掛載失敗', err); }
    });

    // 房間裡的浮鈕組：一定有「布置」；布置過的房才多一顆「重新生成」
    function _mountFabs(root) {
        const old = root.querySelector('.llr-fabs');
        if (old) old.remove();
        const box = d.createElement('div'); box.className = 'llr-fabs';
        // 🛋 自己家（預設房）：只有「布置」一顆（積木家具擺放，見 _arrOpen；換地板、地毯、餐桌、茶几、沙發的樣式也在布置欄「樣式」那頁。包裹配送、擋路、重新生成是生圖那條的，出租戶才有）
        if (_ctx && _ctx.preset) {
            const ar = d.createElement('button');
            ar.type = 'button'; ar.className = 'llr-fab';
            ar.innerHTML = '<i class="fa-solid fa-box-open"></i> 布置';
            ar.onclick = function () { _arrOpen(root, _ctx && _ctx.preset); };
            box.appendChild(ar);
            // 窄螢幕左欄會蓋住靠左牆的電視與書櫃，工具列移到標題下方。
            box.classList.add('llr-tools');
            for (const b of box.children) {
                const name = b.textContent.trim();
                b.setAttribute('aria-label', name); b.dataset.short = name.replace('樣式', '');
            }
            root.appendChild(box);
            return;
        }
        const deco = d.createElement('button');
        deco.type = 'button'; deco.className = 'llr-fab';
        deco.innerHTML = '<i class="fa-solid fa-box-open"></i> 布置這間房';
        deco.onclick = function () { _startDeco(root); };
        box.appendChild(deco);
        const block = d.createElement('button');
        block.type = 'button'; block.className = 'llr-fab';
        block.innerHTML = '<i class="fa-solid fa-draw-polygon"></i> 擋路範圍';
        block.onclick = function () { _startBlock(root); };
        box.appendChild(block);
        if (_ctx && _ctx.room && Array.isArray(_ctx.room.order) && _ctx.room.order.length) {
            const again = d.createElement('button');
            again.type = 'button'; again.className = 'llr-fab';
            again.innerHTML = '<i class="fa-solid fa-rotate"></i> 重新生成';
            again.onclick = function () { _regen(root, [deco, again]); };
            box.appendChild(again);
        }
        // 💰 出租設定：只有出租戶有（自己家不用標租金）
        if (_ctx && _ctx.unitId && _ctx.unitId !== HOME_ID) {
            const price = d.createElement('button');
            price.type = 'button'; price.className = 'llr-fab';
            price.innerHTML = '<i class="fa-solid fa-tag"></i> 出租設定';
            price.onclick = function () { _openPricing(root); };
            box.appendChild(price);
        }
        root.appendChild(box);
    }

    // ── 💰 出租設定：站在這間房裡標租金、掛招租 ──
    //   定價放在房裡而不是手機，是因為你要看著自己布置的成果決定收多少；
    //   手機那頁只負責顯示帳。
    function _openPricing(root) {
        _injectStyle();   // 冪等；沒樣式的話這個窗會是一塊看不見的裸 div
        const LL = _LL();
        if (!root || !LL || !_ctx || !_ctx.unitId) return;
        if (root.querySelector('.llr-sheet')) return;

        // 🚨 先掛窗再讀 DB：反過來的話冷啟動那幾百毫秒會像是按了沒反應
        const sheet = d.createElement('div'); sheet.className = 'llr-sheet';
        const card = d.createElement('div'); card.className = 'llr-card';
        const title = d.createElement('div'); title.className = 'llr-card-title'; title.textContent = '出租設定';
        const rentLine = d.createElement('div'); rentLine.className = 'llr-rent';
        const row = d.createElement('div'); row.className = 'llr-floors';
        const msg = d.createElement('div'); msg.className = 'llr-msg'; msg.textContent = '正在看這間房…';
        const bar = d.createElement('div'); bar.className = 'llr-card-bar';
        const closeBtn = _btn('fa-solid fa-xmark', '關上');
        bar.appendChild(closeBtn);
        card.appendChild(title); card.appendChild(rentLine); card.appendChild(row);
        card.appendChild(msg); card.appendChild(bar);
        sheet.appendChild(card); root.appendChild(sheet);
        const close = function () { try { sheet.remove(); } catch (e) {} };
        closeBtn.onclick = close;

        LL.getPricing(_ctx.unitId).then(function (p) {
            if (!sheet.isConnected) return;
            if (p.unit.tenantKey) {
                rentLine.textContent = '每日租金 ' + (p.unit.rent || 0);
                msg.textContent = (p.unit.tenantName || '房客') + ' 正住在這裡，租約期間不能改價。';
                return;
            }

            let rent = p.rent;
            function paint() {
                rentLine.textContent = '每日租金 ' + rent;
                const bonus = Math.round(Math.min(14, p.orderCount * 1.6));
                msg.className = 'llr-msg';
                msg.textContent = '建議收 ' + p.suggest
                    + (p.orderCount ? '（房裡的 ' + p.orderCount + ' 件家具幫它加了 ' + bonus + '）' : '（空房，擺點家具能開更高）')
                    + '。可以標 ' + p.min + ' 到 ' + p.max + '。'
                    + (rent > p.suggest ? '　開得比建議高，會比較難租出去。' : (rent < p.suggest ? '　開得比建議低，很快會有人要。' : ''));
            }
            function step(v) { rent = Math.max(p.min, Math.min(p.max, rent + v)); paint(); }
            // 圖標已經是加減號了，文字只寫數字，不然會變成「－ －5」
            const minus = _btn('fa-solid fa-minus', '5'); minus.onclick = function () { step(-5); };
            const minus1 = _btn('fa-solid fa-minus', '1'); minus1.onclick = function () { step(-1); };
            const plus1 = _btn('fa-solid fa-plus', '1'); plus1.onclick = function () { step(1); };
            const plus = _btn('fa-solid fa-plus', '5'); plus.onclick = function () { step(5); };
            const fair = _btn('fa-solid fa-scale-balanced', '照建議'); fair.onclick = function () { rent = p.suggest; paint(); };
            [minus, minus1, plus1, plus, fair].forEach(function (b) { row.appendChild(b); });

            const go = _btn('fa-solid fa-sign-hanging', p.listed ? '改成這個價' : '掛上招租', 'is-go');
            const off = p.listed ? _btn('fa-solid fa-ban', '撤下招租', 'llr-danger') : null;
            go.onclick = async function () {
                go.disabled = true; if (off) off.disabled = true;
                const r = await LL.setListing(_ctx.unitId, rent, true).catch(function (e) {
                    console.warn('[LandlordRoom] 掛招租失敗', e); return { ok: false, reason: 'save' };
                });
                if (r && r.ok) { close(); try { AUI.toastr && AUI.toastr.info('已經掛上招租，每日 ' + r.rent + '。'); } catch (e) {} return; }
                msg.className = 'llr-msg is-bad';
                msg.textContent = r && r.reason === 'occupied' ? '這間已經有房客了。' : '這次沒存起來，再按一次就好。';
                go.disabled = false; if (off) off.disabled = false;
            };
            if (off) off.onclick = async function () {
                go.disabled = true; off.disabled = true;
                const r = await LL.setListing(_ctx.unitId, rent, false).catch(function () { return { ok: false }; });
                if (r && r.ok) { close(); try { AUI.toastr && AUI.toastr.info('招租撤下來了。'); } catch (e) {} return; }
                msg.className = 'llr-msg is-bad'; msg.textContent = '這次沒存起來，再按一次就好。';
                go.disabled = false; off.disabled = false;
            };
            bar.insertBefore(go, closeBtn);
            if (off) bar.appendChild(off);
            paint();
        }).catch(function (e) {
            console.warn('[LandlordRoom] 讀定價失敗', e);
            if (sheet.isConnected) { msg.className = 'llr-msg is-bad'; msg.textContent = '這間房的資料暫時讀不到，關上再試一次。'; }
        });
    }

    // 重新生成：東西與位置都不動，直接沿用上次翻好的那份清單再畫一張。
    //   不重翻訂單＝少燒一次副模型，也讓「只有種子/參數在變」成立。
    async function _regen(root, btns) {
        if (!_ctx || !_ctx.room || !Array.isArray(_ctx.room.order) || !_ctx.room.order.length) return;
        btns.forEach(function (b) { b.disabled = true; });
        try {
            await _runDeliver(_ctx.room.order, root, { layout: _ctx.room.layout });
        } catch (e) {
            btns.forEach(function (b) { b.disabled = false; });
            try { AUI.toastr && AUI.toastr.info((e && e.message) || '這次沒生成，再按一次就好。'); } catch (_) {}
        }
    }

    // ── 座標換算：包裹存房間座標(0~100)，畫在舞台上要換成舞台座標 ──
    function _toStage(x, y) {
        const f = _ctx.fit, vb = _ctx.viewBox;
        return [(x / 100 * vb[0]) * f.s + f.ox, (y / 100 * vb[1]) * f.s + f.oy];
    }
    function _toRoom(sx, sy) {
        const f = _ctx.fit, vb = _ctx.viewBox;
        return [((sx - f.ox) / f.s) / vb[0] * 100, ((sy - f.oy) / f.s) / vb[1] * 100];
    }
    function _onFloor(x, y) {
        const S = _SVG();
        if (!S || !_ctx.floor) return true;
        return S.pointInPolygon([x / 100 * _ctx.viewBox[0], y / 100 * _ctx.viewBox[1]], _ctx.floor);
    }
    // 新包裹落點：房間中央往外找一個在地板上、又沒被占住的位置
    function _freeSpot() {
        const cands = [[50, 52], [35, 46], [65, 46], [50, 68], [35, 68], [65, 68], [50, 36], [30, 57], [70, 57], [42, 60], [58, 60]];
        for (let i = 0; i < cands.length; i++) {
            const x = cands[i][0], y = cands[i][1];
            if (!_onFloor(x, y)) continue;
            if (_ctx.items.some(function (it) { return Math.abs(it.x - x) < 9 && Math.abs(it.y - y) < 9; })) continue;
            return { x: x, y: y };
        }
        return { x: 50, y: 55 };
    }

    // ── 布置模式：站在房裡擺包裹 ──
    function _startDeco(root) {
        if (!_ctx || _ctx.deco || _ctx.block) return;
        const stage = _STAGE();
        const world = stage && stage._S && stage._S.world;
        if (!world) return;

        _ctx.items = ((_ctx.room && _ctx.room.order) || []).slice(0, MAX_ITEMS).map(function (it, i) {
            return { id: 'p' + i + '_' + Math.random().toString(36).slice(2, 6), name: String(it.name || ''), content: String(it.content || ''), x: Number(it.x) || 50, y: Number(it.y) || 50, tags: (it.tags || []).slice() };
        });

        const fabs = root.querySelector('.llr-fabs');
        if (fabs) fabs.remove();

        const layer = d.createElement('div');
        layer.className = 'llr-layer';
        world.appendChild(layer);

        const tip = d.createElement('div');
        tip.className = 'llr-tip';
        root.appendChild(tip);

        const bar = d.createElement('div'); bar.className = 'llr-bar';
        const cancel = _btn('fa-solid fa-xmark', '取消');
        const add = _btn('fa-solid fa-plus', '添加包裹');
        const ship = _btn('fa-solid fa-truck-fast', '配送', 'is-go');
        // ✨ 幫我補齊：使用者只放在意的幾件，其他過日子要的東西交給 AI 補（09-22 加）；記在這間房，下次打開還是同一個樣子
        _ctx.fill = !!(_ctx.room && _ctx.room.fill);
        const fill = _btn('fa-solid fa-wand-magic-sparkles', '幫我補齊');
        fill.classList.toggle('is-on', _ctx.fill);
        fill.setAttribute('aria-pressed', _ctx.fill ? 'true' : 'false');
        fill.onclick = function () {
            _ctx.fill = !_ctx.fill;
            fill.classList.toggle('is-on', _ctx.fill);
            fill.setAttribute('aria-pressed', _ctx.fill ? 'true' : 'false');
        };
        const fillWrap = d.createElement('span'); fillWrap.className = 'llr-fill';
        fillWrap.appendChild(fill);
        try {
            if (win.AUI && win.AUI.registerHelp) {
                win.AUI.registerHelp({ llr_fill: { title: '幫我補齊', body: '打開以後，房間裡除了你放的包裹，還會多出過日子用得到的東西。\n\n你放的包裹一件都不會少，位置也照你擺的。AI 會看你放了什麼，猜這是什麼樣的房間，把缺的家具和用品補在空著的地方，中間會留路給你走。\n\n關著的時候只畫你放的包裹。\n\n按「配送」才會照這個開關畫；「重新生成」會用上一次的清單，不會重新補。' } });
                fillWrap.insertAdjacentHTML('beforeend', win.AUI.helpBtn('llr_fill'));
            }
        } catch (e) {}
        bar.appendChild(cancel); bar.appendChild(add); bar.appendChild(fillWrap);
        // 已經布置過才給「清空」：把房間退回空屋(不燒生圖)。沒布置過的房本來就是空的,不用這顆。
        const wipe = (_ctx.room && _ctx.room.order && _ctx.room.order.length) ? _btn('fa-solid fa-broom', '清空', 'llr-danger') : null;
        if (wipe) bar.appendChild(wipe);
        bar.appendChild(ship);
        root.appendChild(bar);

        _ctx.deco = { root: root, world: world, layer: layer, tip: tip, bar: bar, btns: [cancel, add, fill, ship].concat(wipe ? [wipe] : []) };

        function say(msg) {
            tip.textContent = msg || (_ctx.items.length
                ? ('房裡有 ' + _ctx.items.length + ' 個包裹。點包裹可以改名稱或拿走。')
                : '按「添加包裹」把想放的東西丟進來，拖到你要的位置。');
        }
        function redraw() {
            layer.innerHTML = '';
            _ctx.items.forEach(function (it) { layer.appendChild(_makePkg(it, redraw, say)); });
            say();
        }

        // 🧳 自己家才有：視差撤離時選了「留紀念」的東西（os_wg_pack.js），點一件就變成一個包裹，名稱和樣子先填好。
        //   一件都沒有就不出這顆（清單是非同步撈的，撈到了才插在「添加包裹」旁邊）
        const PK = win.OS_WG_PACK || window.OS_WG_PACK;
        if (_ctx.unitId === HOME_ID && PK && PK.souvenirs) {
            PK.souvenirs().then(function (list) {
                if (!list.length || !_ctx || !_ctx.deco || _ctx.deco.bar !== bar) return;
                const souv = _btn('fa-solid fa-gem', '放紀念品');
                souv.onclick = function () { _openSouvenirs(list, redraw, say); };
                bar.insertBefore(souv, add.nextSibling);
                _ctx.deco.btns.push(souv);
            }).catch(function () {});
        }

        cancel.onclick = function () { _endDeco(); };
        add.onclick = function () {
            if (_ctx.items.length >= MAX_ITEMS) { say('一間房最多放 ' + MAX_ITEMS + ' 個包裹，先拿走一個再放。'); return; }
            const spot = _freeSpot();
            const it = { id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: '', content: '', x: spot.x, y: spot.y };
            _ctx.items.push(it);
            redraw();
            _openEditor(it, redraw, say);
        };
        ship.onclick = function () { _deliver(say); };
        // 清空＝退回空屋。要按兩次（Tauri 會擋 confirm，所以用「再按一次」代替跳窗）
        if (wipe) {
            let armed = false, armT = null;
            wipe.onclick = async function () {
                if (!armed) {
                    armed = true;
                    wipe.innerHTML = '<i class="fa-solid fa-broom"></i> 再按一次清空';
                    say('清空會把這間房退回空屋，裡面的東西全部沒有。要的話再按一次。');
                    armT = win.setTimeout(function () {
                        armed = false;
                        wipe.innerHTML = '<i class="fa-solid fa-broom"></i> 清空';
                        say();
                    }, 4000);
                    return;
                }
                win.clearTimeout(armT);
                const id = _ctx.unitId, isHome = (id === HOME_ID);
                try {
                    await _LL().saveRoom(id, null);
                    _endDeco();
                    if (isHome) await openHome(); else await open(null, id);
                } catch (e) {
                    console.warn('[LandlordRoom] 清空失敗', e);
                    armed = false;
                    wipe.innerHTML = '<i class="fa-solid fa-broom"></i> 清空';
                    say('這次沒清成，再試一次。');
                }
            };
        }

        redraw();
    }

    function _endDeco() {
        if (!_ctx || !_ctx.deco) return;
        const dc = _ctx.deco;
        [dc.layer, dc.tip, dc.bar].forEach(function (el) { try { el.remove(); } catch (e) {} });
        _ctx.deco = null;
        try { _mountFabs(dc.root); } catch (e) {}   // 浮鈕組放回去
    }


    // ── ✏️ 擋路範圍：站在房裡用鋼筆圈出走不過去的地方（2026-09-22 加：像 PS 那種鋼筆直線錨點）──
    //   改的是房間那張家具圖（黑＝擋路、白＝能走，跟自訂接口量出來的是同一張），任何房間都能用：
    //   ComfyUI 畫的、自訂接口一次畫的本來沒有這張 → 從全白開始；兩次畫的 → 從它量的開始修。
    //   牆和地板外面本來就走不過去（程式的地板管），這裡只圈家具。
    //   手機上一下一下點比手指拖著畫準，所以只做錨點，不做筆刷。
    function _startBlock(root) {
        if (!_ctx || _ctx.deco || _ctx.block) return;
        const stage = _STAGE();
        const S = stage && stage._S;
        const world = S && S.world;
        const room = _ctx.room;
        if (!world || !room || !room.image) return;
        _injectStyle();

        const fabs = root.querySelector('.llr-fabs');
        if (fabs) fabs.remove();

        const MAPW = 1536, MAPH = 1024;
        const f = _ctx.fit, vb = _ctx.viewBox;
        const floor = (_ctx.floor || []).map(function (p) { return [p[0] * f.s + f.ox, p[1] * f.s + f.oy]; });

        const over = d.createElement('canvas');
        over.className = 'llr-pencv'; over.width = MAPW; over.height = MAPH;
        world.appendChild(over);
        const cap = d.createElement('div'); cap.className = 'llr-cap';
        root.appendChild(cap);
        const tip = d.createElement('div'); tip.className = 'llr-tip';
        root.appendChild(tip);
        const bar = d.createElement('div'); bar.className = 'llr-bar llr-bar-wrap';
        const bAdd = _btn('fa-solid fa-ban', '加擋路');
        const bErase = _btn('fa-solid fa-eraser', '擦掉');
        const bUndo = _btn('fa-solid fa-rotate-left', '退一步');
        const bClose = _btn('fa-solid fa-draw-polygon', '封起來');
        const bReset = _btn('fa-solid fa-arrows-rotate', '重來');
        const bCancel = _btn('fa-solid fa-xmark', '取消');
        const bSave = _btn('fa-solid fa-check', '存好了', 'is-go');
        [bAdd, bErase, bUndo, bClose, bReset, bCancel, bSave].forEach(function (b) { bar.appendChild(b); });
        root.appendChild(bar);

        const st = { mode: 'add', pts: [], undo: [], img: null, iw: 0, ih: 0, edit: null, orig: null, dirty: false, busy: false };
        const blk = { root: root, over: over, cap: cap, tip: tip, bar: bar };
        _ctx.block = blk;

        // 圖片像素 ↔ 舞台座標：房間圖在舞台上鋪在 (ox, oy, vb寬*s, vb高*s) 那一塊
        function toImg(p) { return [(p[0] - f.ox) / (vb[0] * f.s) * st.iw, (p[1] - f.oy) / (vb[1] * f.s) * st.ih]; }

        function say() {
            if (st.pts.length) {
                tip.textContent = '放了 ' + st.pts.length + ' 個點。點回第一個點、或按「封起來」，這一塊就' + (st.mode === 'add' ? '擋住' : '變回能走') + '。';
                return;
            }
            tip.textContent = st.mode === 'add'
                ? '在家具四周一下一下點，圈起來的地方走不過去。紅色＝現在走不過去的地方。'
                : '在要放行的地方一下一下點，圈起來的地方變回能走。';
        }
        function paintButtons() {
            bAdd.classList.toggle('is-on', st.mode === 'add');
            bErase.classList.toggle('is-on', st.mode === 'erase');
            bClose.disabled = st.pts.length < 3;
            bUndo.disabled = !st.pts.length && !st.undo.length;
            bReset.disabled = !st.dirty;
        }
        function paint() {
            const g = over.getContext('2d');
            g.clearRect(0, 0, MAPW, MAPH);
            // 地板外面壓暗：那裡本來就走不過去，不用圈
            g.fillStyle = 'rgba(8,10,14,.45)'; g.fillRect(0, 0, MAPW, MAPH);
            if (st.floorA) {
                // GPT 自己標的地板（跟空房算的不一定一樣大）
                g.save(); g.globalCompositeOperation = 'destination-out';
                g.drawImage(st.floorA, f.ox, f.oy, vb[0] * f.s, vb[1] * f.s);
                g.restore();
            } else if (floor.length >= 3) {
                g.save(); g.globalCompositeOperation = 'destination-out';
                g.beginPath(); floor.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.closePath(); g.fill();
                g.restore();
            }
            // 家具圖黑的地方塗紅（只畫在地板裡）
            if (st.edit) {
                const t = d.createElement('canvas'); t.width = st.iw; t.height = st.ih;
                const tg = t.getContext('2d'); tg.drawImage(st.edit, 0, 0);
                const id = tg.getImageData(0, 0, st.iw, st.ih); const px = id.data;
                for (let i = 0; i < px.length; i += 4) {
                    const blocked = px[i] < 128;
                    px[i] = 230; px[i + 1] = 60; px[i + 2] = 60; px[i + 3] = blocked ? 120 : 0;
                }
                tg.putImageData(id, 0, 0);
                if (st.floorA) { tg.globalCompositeOperation = 'destination-in'; tg.drawImage(st.floorA, 0, 0, st.iw, st.ih); }
                g.save();
                if (!st.floorA && floor.length >= 3) { g.beginPath(); floor.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.closePath(); g.clip(); }
                g.drawImage(t, f.ox, f.oy, vb[0] * f.s, vb[1] * f.s);
                g.restore();
            }
            // 正在畫的這一筆：線＋錨點（錨點照螢幕大小畫，不跟著舞台縮小）
            if (st.pts.length) {
                const k = 1 / ((S && S.scale) || 1);
                g.strokeStyle = st.mode === 'add' ? '#ffd27a' : '#8fe3ff'; g.lineWidth = 3 * k;
                g.beginPath(); st.pts.forEach(function (p, i) { if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }); g.stroke();
                st.pts.forEach(function (p, i) {
                    g.beginPath(); g.arc(p[0], p[1], (i === 0 ? 9 : 6) * k, 0, Math.PI * 2);
                    g.fillStyle = i === 0 ? '#ffffff' : g.strokeStyle; g.fill();
                    g.lineWidth = 2 * k; g.strokeStyle = '#14161c'; g.stroke();
                    g.strokeStyle = st.mode === 'add' ? '#ffd27a' : '#8fe3ff';
                });
            }
            paintButtons();
            say();
        }
        function snapshot() {
            const c = d.createElement('canvas'); c.width = st.iw; c.height = st.ih;
            c.getContext('2d').drawImage(st.edit, 0, 0); return c;
        }
        function closeShape() {
            if (st.pts.length < 3) return;
            st.undo.push(snapshot());
            const g = st.edit.getContext('2d');
            g.fillStyle = st.mode === 'add' ? '#000' : '#fff';
            g.beginPath(); st.pts.forEach(function (p, i) { const q = toImg(p); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.closePath(); g.fill();
            st.pts = []; st.dirty = true;
            paint();
        }
        function undo() {
            if (st.pts.length) { st.pts.pop(); paint(); return; }
            const prev = st.undo.pop(); if (!prev) return;
            st.edit.getContext('2d').drawImage(prev, 0, 0);
            st.dirty = true; paint();
        }
        function end() {
            win.removeEventListener('keydown', onKey, true);
            [over, cap, tip, bar].forEach(function (el) { try { el.remove(); } catch (e) {} });
            _ctx.block = null;
            try { _mountFabs(root); } catch (e) {}
        }
        function onKey(ev) {
            // 沒按「存好了／取消」就離開（換房、回走廊、關掉 app）的話 end() 不會跑：
            //   圈擋路的畫面已經不在了就自己拆掉，不再吃掉別處的 Enter 和退格
            if (!cap.isConnected || !_ctx || _ctx.block !== blk) { win.removeEventListener('keydown', onKey, true); return; }
            const t = ev.target && ev.target.tagName;
            if (t === 'INPUT' || t === 'TEXTAREA' || (ev.target && ev.target.isContentEditable)) return;
            if (ev.key === 'Enter') { ev.preventDefault(); closeShape(); }
            else if (ev.key === 'Escape') { ev.preventDefault(); if (st.pts.length) { st.pts = []; paint(); } }
            else if (ev.key === 'Backspace') { ev.preventDefault(); undo(); }
        }
        win.addEventListener('keydown', onKey, true);

        cap.addEventListener('pointerdown', function (ev) {
            ev.preventDefault(); ev.stopPropagation();   // 別讓舞台把這一下當成「走過去」
            if (!st.edit || !S || !S.scale) return;
            const r = world.getBoundingClientRect();
            const p = [(ev.clientX - r.left) / S.scale, (ev.clientY - r.top) / S.scale];
            // 點回第一個點（螢幕上 22 像素內）＝封起來
            if (st.pts.length >= 3) {
                const a = st.pts[0];
                if (Math.hypot((p[0] - a[0]) * S.scale, (p[1] - a[1]) * S.scale) < 22) { closeShape(); return; }
            }
            st.pts.push(p); paint();
        });
        bAdd.onclick = function () { st.mode = 'add'; paint(); };
        bErase.onclick = function () { st.mode = 'erase'; paint(); };
        bUndo.onclick = undo;
        bClose.onclick = closeShape;
        bReset.onclick = function () {
            st.edit.getContext('2d').drawImage(st.orig, 0, 0);
            st.pts = []; st.undo = []; st.dirty = false; paint();
        };
        bCancel.onclick = end;
        bSave.onclick = async function () {
            if (st.busy) return;
            if (st.pts.length >= 3) closeShape();
            st.busy = true; bSave.disabled = true; tip.textContent = '正在存…';
            try {
                // 整張都是白的＝沒有東西擋路 → 不存那張圖（省空間，也跟沒量過家具的房間一樣）
                const px = st.edit.getContext('2d').getImageData(0, 0, st.iw, st.ih).data;
                let any = false; for (let i = 0; i < px.length; i += 4) { if (px[i] < 128) { any = true; break; } }
                const next = Object.assign({}, room, { furnMask: any ? st.edit.toDataURL('image/png') : null });
                const id = _ctx.unitId, isHome = (id === HOME_ID);
                await _LL().saveRoom(id, next);
                end();
                // 就地重進這間房＝新的擋路範圍立刻生效
                if (isHome) await openHome(); else await open(null, id);
            } catch (e) {
                console.warn('[LandlordRoom] 擋路範圍沒存成', e);
                st.busy = false; bSave.disabled = false; tip.textContent = '這次沒存起來，再按一次「存好了」。';
            }
        };

        // 讀房間圖的大小，家具圖照同一個大小（沒有就從全白開始）
        tip.textContent = '正在準備…';
        paintButtons();
        _loadImgEl(room.image).then(async function (im) {
            st.iw = im.naturalWidth || im.width; st.ih = im.naturalHeight || im.height;
            st.edit = d.createElement('canvas'); st.edit.width = st.iw; st.edit.height = st.ih;
            const g = st.edit.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, st.iw, st.ih);
            if (room.furnMask) { try { g.drawImage(await _loadImgEl(room.furnMask), 0, 0, st.iw, st.ih); } catch (e) {} }
            // GPT 標的地板：黑白圖轉成「白＝不透明」，拿來挖壓暗那層、裁紅色那層
            if (room.floorMask) {
                try {
                    const fm = await _loadImgEl(room.floorMask);
                    const a = d.createElement('canvas'); a.width = st.iw; a.height = st.ih;
                    const ag = a.getContext('2d'); ag.drawImage(fm, 0, 0, st.iw, st.ih);
                    const ad = ag.getImageData(0, 0, st.iw, st.ih);
                    for (let i = 0; i < ad.data.length; i += 4) { ad.data[i + 3] = ad.data[i] >= 128 ? 255 : 0; }
                    ag.putImageData(ad, 0, 0);
                    st.floorA = a;
                } catch (e) {}
            }
            st.orig = snapshot();
            paint();
        }).catch(function () { tip.textContent = '房間的圖讀不進來，按取消再試一次。'; });
    }
    function _loadImgEl(src) {
        return new Promise(function (res, rej) { const im = new win.Image(); im.onload = function () { res(im); }; im.onerror = rej; im.src = src; });
    }

    function _makePkg(it, redraw, say) {
        const el = d.createElement('button');
        el.type = 'button';
        el.className = 'llr-pkg';
        el.innerHTML = '<i class="fa-solid fa-box"></i><span class="llr-pkg-name' + (it.name ? '' : ' llr-pkg-unnamed') + '">'
            + (it.name ? _esc(it.name) : '未命名') + '</span>';
        const p = _toStage(it.x, it.y);
        el.style.left = p[0] + 'px';
        el.style.top = p[1] + 'px';

        let moved = 0, startX = 0, startY = 0, lastX = it.x, lastY = it.y;
        const stage = _STAGE();

        // 🚨 拖曳的 move/up 一律掛在 window：滑鼠一定會跑出這顆小方塊，
        //    掛在元素上(就算有 setPointerCapture)只要捕獲沒成立就整個拖不動。
        function onMove(ev) {
            moved = Math.max(moved, Math.hypot(ev.clientX - startX, ev.clientY - startY));
            // 🚨 世界層的孩子全是絕對定位 → 它自己的框是 0×0，r.width/r.height 不能用(拿來當分母就整個拖不動)。
            //    只有 r.left/r.top(＝縮放後的原點)跟 S.scale 是可信的——舞台自己的點擊移動也是這樣換算。
            const st = stage && stage._S;
            if (!st || !st.world || !st.scale) return;
            const r = st.world.getBoundingClientRect();
            const rm = _toRoom((ev.clientX - r.left) / st.scale, (ev.clientY - r.top) / st.scale);
            it.x = Math.max(1, Math.min(99, rm[0]));
            it.y = Math.max(1, Math.min(99, rm[1]));
            const q = _toStage(it.x, it.y);
            el.style.left = q[0] + 'px';
            el.style.top = q[1] + 'px';
            ev.preventDefault();
        }
        function onUp() {
            win.removeEventListener('pointermove', onMove, true);
            win.removeEventListener('pointerup', onUp, true);
            win.removeEventListener('pointercancel', onUp, true);
            el.classList.remove('is-drag');
            if (moved < DRAG_SLOP) { _snap(el, it, lastX, lastY); _openEditor(it, redraw, say); return; }
            // 掉到房間外面 → 退回原位，包裹只能放在房裡的地板上
            if (!_onFloor(it.x, it.y)) { _snap(el, it, lastX, lastY); say('那裡不在房間裡，包裹放回原本的位置了。'); }
            else say();
        }
        el.addEventListener('pointerdown', function (ev) {
            moved = 0;
            startX = ev.clientX; startY = ev.clientY;
            lastX = it.x; lastY = it.y;
            el.classList.add('is-drag');
            ev.preventDefault();
            ev.stopPropagation();   // 別讓舞台把這下當成「點地板走過去」
            win.addEventListener('pointermove', onMove, true);
            win.addEventListener('pointerup', onUp, true);
            win.addEventListener('pointercancel', onUp, true);
        });
        return el;
    }
    function _snap(el, it, x, y) {
        it.x = x; it.y = y;
        const p = _toStage(x, y);
        el.style.left = p[0] + 'px';
        el.style.top = p[1] + 'px';
    }

    // 包裹小窗：名稱＋內容，或直接拿走
    function _openEditor(it, redraw, say) {
        const root = _ctx.deco && _ctx.deco.root;
        if (!root) return;
        const sheet = d.createElement('div'); sheet.className = 'llr-sheet';
        const card = d.createElement('div'); card.className = 'llr-card';
        const title = d.createElement('div'); title.className = 'llr-card-title'; title.textContent = '這個包裹裡是什麼？';
        const l1 = d.createElement('label'); l1.className = 'llr-field'; l1.textContent = '名稱';
        const name = d.createElement('input'); name.className = 'llr-input'; name.type = 'text'; name.value = it.name || ''; name.maxLength = 20;
        const l2 = d.createElement('label'); l2.className = 'llr-field'; l2.textContent = '想要什麼樣子（可以留白）';
        const content = d.createElement('textarea'); content.className = 'llr-area'; content.value = it.content || ''; content.maxLength = 120;
        const bar = d.createElement('div'); bar.className = 'llr-card-bar';
        const drop = _btn('fa-solid fa-trash', '拿走', 'llr-danger');
        const ok = _btn('fa-solid fa-check', '好了');
        bar.appendChild(drop); bar.appendChild(ok);
        card.appendChild(title); card.appendChild(l1); card.appendChild(name);
        card.appendChild(l2); card.appendChild(content); card.appendChild(bar);
        sheet.appendChild(card);
        root.appendChild(sheet);
        try { name.focus({ preventScroll: true }); } catch (e) {}   // 小窗一開就 focus：別把後面的舞台一起捲歪

        const close = function () { try { sheet.remove(); } catch (e) {} };
        drop.onclick = function () {
            _ctx.items = _ctx.items.filter(function (x) { return x.id !== it.id; });
            close(); redraw();
        };
        ok.onclick = function () {
            it.name = String(name.value || '').trim();
            it.content = String(content.value || '').trim();
            close(); redraw();
        };
    }

    // 紀念品小窗：一件一列（縮圖＋名字＋哪個世界帶回來的），點了就放一個包裹；房裡已經有同名包裹的那件標「已擺」
    function _openSouvenirs(list, redraw, say) {
        const root = _ctx.deco && _ctx.deco.root;
        if (!root) return;
        const sheet = d.createElement('div'); sheet.className = 'llr-sheet';
        const card = d.createElement('div'); card.className = 'llr-card';
        const title = d.createElement('div'); title.className = 'llr-card-title'; title.textContent = '放哪一件紀念品？';
        const box = d.createElement('div'); box.className = 'llr-souv-list';
        const close = function () { box.querySelectorAll('img').forEach(function (im) { im.src = 'data:image/gif;base64,R0lGODlhAQABAAAAACw='; }); try { sheet.remove(); } catch (e) {} };
        list.slice().reverse().forEach(function (s) {   // 最近帶回來的排上面
            const name = String(s.name || '').slice(0, 20);
            const placed = _ctx.items.some(function (it) { return it.name === name; });
            const b = d.createElement('button'); b.type = 'button'; b.className = 'llr-souv' + (placed ? ' is-placed' : '');
            b.innerHTML = '<span class="llr-souv-pic">' + (s.thumb ? '<img alt="" src="' + _esc(s.thumb) + '">' : '<i class="fa-solid fa-gem"></i>') + '</span>' +
                '<span class="llr-souv-tx"><b>' + _esc(name) + '</b><small>' + _esc(s.world || '') + (placed ? '・已擺' : '') + '</small></span>';
            b.onclick = function () {
                if (_ctx.items.length >= MAX_ITEMS) { close(); say('一間房最多放 ' + MAX_ITEMS + ' 個包裹，先拿走一個再放。'); return; }
                const spot = _freeSpot();
                _ctx.items.push({ id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: name,
                    content: String(s.look || s.desc || '').slice(0, 120), x: spot.x, y: spot.y });
                close(); redraw();
                say('「' + name + '」放進來了，拖到你要的位置，再按配送。');
            };
            box.appendChild(b);
        });
        const bar = d.createElement('div'); bar.className = 'llr-card-bar';
        const cancel = _btn('fa-solid fa-xmark', '取消');
        cancel.onclick = close;
        bar.appendChild(cancel);
        card.appendChild(title); card.appendChild(box); card.appendChild(bar);
        sheet.appendChild(card);
        root.appendChild(sheet);
    }

    // ── 生圖那一段：訂單 → 整房一次生圖 → 存起來 → 就地換成新的房間 ──
    //   「配送」與「重新生成」共用這條；差別只在 opts.layout 給不給(給了就不重翻訂單)。
    async function _runDeliver(order, root, opts) {
        const busy = d.createElement('div'); busy.className = 'llr-busy';
        busy.textContent = '正在準備…';
        root.appendChild(busy);
        const unitId = _ctx.unitId, spec = _ctx.spec, isHome = (unitId === HOME_ID);
        try {
            const LL = _LL();
            const result = await _GEN().deliver(spec, order, function (msg) { busy.textContent = msg; }, opts);
            busy.textContent = '正在收好房間…';
            await LL.saveRoom(unitId, {
                image: result.image, layout: result.layout, order: order,
                roomTypeKey: spec.typeKey,   // 房型跟著房間走,下次進來要用同一間
                // 🚨 幾何三件套一定要一起存：地板＝可走區(沒有就整片不能動)、personH＝尺度(沒有就退回拉滿舞台)
                floor: result.floor, inner4: result.inner4, viewBox: result.viewBox, personH: result.personH,
                // 🛋 家具擋路那張：只有自訂接口畫的房間有；ComfyUI 畫的一定要寫 null，不然留著上一版的家具位置
                furnMask: result.furnMask || null,
                floorMask: result.floorMask || null,   // GPT 標的地板；沒有就用空房算的，舊的一定要清掉
                // 「幫我補齊」開著沒：重新生成沿用上次清單不帶這個，就照這間房原本記的
                fill: (opts && opts.fill != null) ? !!opts.fill : !!(_ctx.room && _ctx.room.fill),
                styleName: result.styleName, at: result.at,
            });
            _endDeco();
            try { busy.remove(); } catch (e) {}
            // 就地重進這間房＝看到剛剛生出來的樣子
            if (isHome) await openHome(); else await open(null, unitId);
        } catch (e) {
            console.warn('[LandlordRoom] 生成失敗', e);
            try { busy.remove(); } catch (_) {}
            throw e;
        }
    }

    // 配送：把布置模式現在擺的這批包裹送出去（要重翻訂單）
    async function _deliver(say) {
        const dc = _ctx.deco;
        if (!dc) return;
        const items = _ctx.items;
        if (!items.length) { say('房間還是空的，先添加一個包裹。'); return; }
        if (items.some(function (it) { return !String(it.name || '').trim(); })) { say('有包裹還沒寫名稱，點開它填一下再配送。'); return; }

        dc.btns.forEach(function (b) { b.disabled = true; });
        const order = items.map(function (it) { return { name: it.name, content: it.content, x: it.x, y: it.y, tags: (it.tags || []).slice() }; });
        try {
            await _runDeliver(order, dc.root, { fill: !!_ctx.fill });
        } catch (e) {
            dc.btns.forEach(function (b) { b.disabled = false; });
            say((e && e.message) || '這次沒送成，再按一次配送就好。');
        }
    }

    // ── 🛋 你的家・預設房（12-13）：房間工作台的積木房（os_room_homes.js 的 MY_HOME，原檔 tmp/房產空房間/dorm-blocks.js），
    //   家具、坐沙發坐餐椅、站起來照工作台那套（os_room_acts.js 正式碼）。自己家一律開這間（取代生圖那間；出租戶照舊走生圖）；
    //   地板、地毯、餐桌、茶几、沙發選哪款存在 aurelia_myhome_preset＝{ floor, rug, table, coffee, sofa }。
    //   畫法同素顏企劃房間（os_raw_rooms.js）：OS_ROOM_ACTS.home 每格算＋OS_ROOM_LIVE.scene 畫到 canvas，canvas 鋪在舞台世界層、地圖上面。
    //   主角在這間由房間那套畫（家具前後、坐姿才對）：大廳的主角藏起來、每格移到房間裡那個人腳下（鏡頭、柱子的觸發區照舊是舞台的）。
    //   出口：舞台的出口條往前推到地板外面（平常走到前緣不會誤出門），點門口地墊＝走出去，走完才把主角放進出口條。
    //   衣櫥做不出主角（自己上傳的圖、網頁版拿不到衣櫥）：房間照畫、主角照舊用大廳那張走，只是不能坐。
    const PRESET_KEY = 'aurelia_myhome_preset';
    const SIT_KINDS = { sit: 1 };
    function _presetCfg() {
        let c = null;
        try { c = JSON.parse(localStorage.getItem(PRESET_KEY) || 'null'); } catch (e) {}
        return Object.assign({ floor: 'wood', rug: 'plain', table: 'round', coffee: 'round', sofa: 'classic' }, c || {});
    }
    function _presetSave(c) {
        const A = win.AUI || window.AUI, s = JSON.stringify(c);
        if (A && typeof A.lsSet === 'function') return A.lsSet(PRESET_KEY, s, '我的家的預設房');
        try { localStorage.setItem(PRESET_KEY, s); return true; } catch (e) { return false; }
    }
    // 主角的衣櫥角色：開場行李箱挑的（skin.preset）或造型店配的（skin.recipe），跟大廳站著呼吸那層同一個
    async function _presetChar() {
        const stage = _STAGE(), E = win.LobbyEmber || window.LobbyEmber;
        let sk = null;
        try { sk = stage && stage._b && stage._b.skins ? (stage._b.skins() || {}).player : null; } catch (e) {}
        const id = sk && (sk.preset || (sk.recipe && E && E.recipeId ? E.recipeId(sk.recipe) : ''));
        if (!id || !E || typeof E.look !== 'function') return null;
        try { const v = await E.look(id); return (v && v.c) || null; } catch (e) { console.warn('[LandlordRoom] 主角的衣櫥小人沒做成', e); return null; }
    }
    // 兩個衣櫥角色之間換證只換房裡那個人，坐姿、位置和布置都保留。
    // 單張圖和走路圖由舞台畫。只有繪製方式改變時才沿用換地板的重新進房流程。
    win.addEventListener('lstage-player-skin', async () => {
        const pv = _ctx?.preset;
        if (!pv?.alive || pv.leaving) return;
        const ticket = pv.lookTicket = (pv.lookTicket || 0) + 1;
        const c = await _presetChar();
        if (_ctx?.preset !== pv || !pv.alive || pv.leaving || ticket !== pv.lookTicket) return;
        if (!!pv.c !== !!c) return openHome();
        if (c) pv.H.chars.me = pv.c = c;
    });
    const PRESET_SPEED = 1.0;   // 自己家裡走路每秒幾公尺（房間那套預設 0.55 是 NPC 散步）；方向鍵補步伐那段也照這個算
    function _presetImg(cv) { return cv.toDataURL('image/png'); }
    async function _enterPreset(info) {
        const A = win.OS_ROOM_ACTS, LIVE = win.OS_ROOM_LIVE, MH = win.MY_HOME, stage = _STAGE();
        if (!A || !LIVE || !MH || !stage || typeof stage.enterRoom !== 'function') return false;
        if (typeof stage.isOn === 'function' && !stage.isOn()) { _sorry(null, '舞台目前是關的，先按大廳右上的手把圖示把它打開就能走進房間。'); return true; }
        _injectStyle();
        const cfg = _presetCfg();
        MH.setFloor(cfg.floor); if (MH.setRug) MH.setRug(cfg.rug); if (MH.setTable) MH.setTable(cfg.table); if (MH.setCoffee) MH.setCoffee(cfg.coffee); if (MH.setSofa) MH.setSofa(cfg.sofa);
        try {
            const c = await _presetChar();
            const T0 = performance.now(), now = () => (performance.now() - T0) / 1000;
            const prev=_ctx && _ctx.preset;
            const pv = { c, now, info, standing: false, pending: null };
            // 換家具樣式會重建同一間房，保留門邊鞋位，略過重複入場。
            if (prev && prev.alive && !prev.leaving && prev.info.id===info.id) {
                const actor=prev.H.state.people[0];
                pv.indoorPair=prev.H.state.shoePairs?.me || actor?.threshold?.pair;
            }
            // speed：房間的人預設每秒 0.55 公尺（NPC 散步），玩家自己走會覺得一進房突然變慢（大廳約每秒 320 舞台像素、這裡只剩 120）；1.0＝約 220、步伐照倍率跟著快
            // 布置過＝照存的擺法（位置照存的、樣式照樣式鈕）；沒布置過＝MY_HOME 的預設擺法
            const saved = Array.isArray(cfg.items) && cfg.items.length && MH.restyle ? { type: 'myLiving', nid: Math.max(+cfg.nid || 0, 20, ...cfg.items.map(i => (+i.id || 0) + 1)), parcels: [], items: MH.restyle(cfg.items), people: [] } : null;
            const H = A.home({ dorm: MH, chars: c ? { me: c } : {}, now, speed: PRESET_SPEED, onHint: code => _pickHint(pv, code), travel: () => _presetExitNow(pv), state: saved || undefined });
            pv.H = H;
            const R = H.room(), D = R.dims;
            // 加蓋樓層的柱子＝房間裡的一件積木家具（MY_HOME 的 liftBeacon）：公寓有電梯才擺，沒有就拿掉
            const hasB = H.state.items.some(i => i.type === 'liftBeacon');
            if (info.lift && !hasB && H.catOf('liftBeacon')) H.state.items.push({ id: H.state.nid++, type: 'liftBeacon', opt: {} });
            if (!info.lift && hasB) H.state.items = H.state.items.filter(i => i.type !== 'liftBeacon');
            if (c) H.state.people.push({ id: 1, who: 'me', x: (D.iL + D.iR) / 2 + 0.35, z: D.iF + 0.75, act: null });
            const fr = H.frame();
            const vb0 = (/viewBox="([^"]+)"/.exec(fr.R.svg) || [0, '0 0 100 100'])[1].split(/\s+/).map(Number);
            const vb = fr.up > 0 ? [vb0[0], vb0[1] - fr.up, vb0[2], vb0[3] + fr.up] : vb0;
            const scn = LIVE.scene(fr.R, { light: fr.light, viewBox: vb, scale: Math.min(2, Math.max(1, 1600 / vb[2])) });
            await scn.enter(fr.statics || H.statics());
            // 底圖＝沒有人的那一格（進場淡入、canvas 還沒掛上那一下看到的）
            const one = d.createElement('canvas'); one.width = scn.width; one.height = scn.height;
            await scn.paint(one.getContext('2d'), scn.frame(fr.dyn, []));
            const MW = 1536, MHH = 1024, s = Math.min(MW / vb[2], MHH / vb[3]), ox = (MW - vb[2] * s) / 2, oy = (MHH - vb[3] * s) / 2;
            const toStage = (x, y) => [ox + (x - vb[0]) * s, oy + (y - vb[1]) * s];
            const big = d.createElement('canvas'); big.width = MW; big.height = MHH;
            const bg = big.getContext('2d'); bg.fillStyle = '#14161c'; bg.fillRect(0, 0, MW, MHH);
            bg.drawImage(one, ox, oy, vb[2] * s, vb[3] * s);
            let base = _presetImg(big);
            const P = (x, z) => { const q = R.project(x, 0, z); return toStage(q[0], q[1]); };
            const inner = [P(D.iL, D.iF), P(D.iR, D.iF), P(D.iR, D.iB), P(D.iL, D.iB)];
            // 舞台的出口條貼著地板多邊形最下緣：前兩角往門外推 0.6 公尺，出口條就落在門外（走出門口才踩得到）
            const floorStage = [P(D.iL, D.iF - 0.6), P(D.iR, D.iF - 0.6), inner[2], inner[3]];
            const mk = d.createElement('canvas'); mk.width = MW; mk.height = MHH;
            const mg = mk.getContext('2d'); mg.fillStyle = '#000'; mg.fillRect(0, 0, MW, MHH); mg.fillStyle = '#fff';
            // 拿不到衣櫥小人（網頁版沒有衣櫥）＝大廳那個主角自己在房裡走：能走的範圍要連到門外那條出口，不然走不出去
            mg.beginPath(); (c ? inner : floorStage).forEach((q, i) => (i ? mg.lineTo(q[0], q[1]) : mg.moveTo(q[0], q[1]))); mg.closePath(); mg.fill();
            const personPx = (R.personH || 120) * s;
            // 大廳主角是一般人身比例（衣櫥小人頭大身短），同一個「一個人多高」放進來看起來大一截：縮到跟衣櫥小人差不多高
            const actorPx = c ? personPx : personPx * 0.7;
            const me = H.state.people[0], sp = me ? P(me.x, me.z) : P((D.iL + D.iR) / 2, D.iF + 0.75);
            let doors = null;
            const bi = info.lift && H.state.items.find(i => i.type === 'liftBeacon');
            if (bi) {   // 觸發區照柱子現在擺的位置：圍著柱子一圈（柱子本身走不進去，人走到旁邊就踩得到）
                const at = bi.opt.at || { x: D.iL + 0.35, z: D.iF + 0.45 }, q = P(at.x, at.z), q1 = P(at.x + 1, at.z), r = 0.5 * Math.hypot(q1[0] - q[0], q1[1] - q[1]);   // 半徑約 0.5 公尺
                doors = [{ x: q[0] - r, y: q[1] - r * 0.8, w: r * 2, h: r * 1.3, panel: 'apartment-lift', floor: info.liftFloor || 1 }];
                pv.beaconAt = JSON.stringify(bi.opt.at || null);
            } else if (info.lift) {
                const cn = P(D.iL + 0.25, D.iF + 0.22);   // 左前角（沙發在右邊、餐桌椅離牆角還有一段）：兩點給同一個＝柱子正好立在那一點
                const bea = await _placeBeacon(base, [cn, cn], personPx, info.liftFloor || 1);
                base = bea.base; if (bea.door) doors = [bea.door];
                pv.beacon = bea.img ? bea : null;
            }
            Object.assign(pv, { vb, s, ox, oy, scn, R, toStage, P, fr });
            _ctx = { unitId: info.id, unitName: info.name, spec: null, room: null, viewBox: null, fit: null, floor: null, exit: info.exit, items: null, deco: null, preset: pv };
            stage.enterRoom({
                base: base, mask: mk.toDataURL('image/png'), floorStage: floorStage,
                header: { name: info.name, badge: info.badge || (info.name + '的房間'), ph: c ? '點地板走過去，靠近家具會亮起，點一下選動作；點門口地墊出門…' : '在房裡走走；用造型店配的小人才能坐沙發、坐椅子…' },
                exit: info.exit, doors: doors, actorPx: actorPx, spawn: { x: sp[0], y: sp[1] },
            });
            try { if (win.PhoneSystem && typeof win.PhoneSystem.goHome === 'function') win.PhoneSystem.goHome(); } catch (e) {}
            return true;
        } catch (e) {
            console.warn('[LandlordRoom] 預設房開不起來，照舊進原本那間', e);
            return false;
        }
    }
    // 舞台掛好了：房間那張 canvas 鋪上世界層、主角交給房間畫、開始每格畫
    function _presetMount(pv) {
        const stage = _STAGE(), S = stage && stage._S, world = S && S.world;
        if (!world || pv.leaving) return;
        // 人還在房間裡、舞台整個拆掉重掛（改大廳設定、舞台重開）：畫布跟著舊舞台不見了，要接到新的這一個，
        //   不然迴圈停在舊畫布，小人站在門口、方向鍵和出門都沒反應。房間裡的人和進門那段照原本的狀態接著走
        const again = !!pv.cv;
        if (again) {
            if (pv.cv.isConnected) return;
            _presetStop(pv);
            pv.cv = pv.g = pv.near = pv.notice = pv.onTap = pv.tapRoot = null; pv.warn = false;
        }
        const cv = d.createElement('canvas');
        cv.className = 'llr-mine'; cv.width = pv.scn.width; cv.height = pv.scn.height;
        Object.assign(cv.style, { position: 'absolute', left: pv.ox + 'px', top: pv.oy + 'px', width: (pv.vb[2] * pv.s) + 'px', height: (pv.vb[3] * pv.s) + 'px', zIndex: '1', touchAction: 'none' });
        if (!pv.c) cv.style.pointerEvents = 'none';   // 沒有房間裡的主角：點地板照舊交給舞台走
        world.appendChild(cv);
        // 沒有衣櫥小人（網頁版拿不到衣櫥）：點門口地墊照樣馬上出門。舞台那層在上面，搶在它的 click 前面看點到的是不是地墊
        if (!pv.c && S.root) {
            pv.onTap = (e) => {
                if (!pv.alive || pv.leaving || pv.arr || !pv.fr) return;
                const r = cv.getBoundingClientRect();
                if (!r.width || !r.height) return;
                const hit = _presetHit(pv, [pv.vb[0] + (e.clientX - r.left) / r.width * pv.vb[2], pv.vb[1] + (e.clientY - r.top) / r.height * pv.vb[3]]);
                if (hit && hit.kind === 'exit') { e.preventDefault(); e.stopPropagation(); _presetExitNow(pv); }
            };
            S.root.addEventListener('click', pv.onTap, true);
            pv.tapRoot = S.root;
        }
        pv.cv = cv; pv.g = cv.getContext('2d'); pv.alive = true; pv.hid = [];
        _presetHide(pv, S);
        if (pv.c && !again) {
            const H=pv.H, p=H.state.people[0], mat=H.state.items.find(i=>i.type==='dormExit');
            if (mat) {
                // 舊布置只記地墊，沒有房間目的地。玩家的地墊固定通往戶外。
                if (!mat.opt.to) mat.opt.to='outside';
                p.inside={x:p.x,z:p.z};
                if (pv.indoorPair) {
                    H.state.shoePairs={me:pv.indoorPair};
                    p.shoes='slide';
                } else H.doAct(p,mat,'returnHome');
            }
        }
        cv.addEventListener('pointerdown', (e) => _presetClick(pv, e));
        pv.onEsc = e => {
            if (e.key !== 'Escape' || !pv.pick) return;
            e.preventDefault(); e.stopImmediatePropagation(); _pickClose(pv);
        };
        pv.onOutside = e => {
            if (pv.pick && !pv.pick.el.contains(e.target) && e.target !== cv) _pickClose(pv);
        };
        win.addEventListener('keydown', pv.onEsc, true);
        d.addEventListener('pointerdown', pv.onOutside, true);
        const onScene = (e) => { if (!e.detail || e.detail.scene !== 'room' || !_ctx || _ctx.preset !== pv) _presetStop(pv); };
        pv.onScene = onScene; win.addEventListener('lstage-scene', onScene);
        let last = 0, busy = false;
        const loop = async (t) => {
            if (!pv.alive) return;
            if (!cv.isConnected || !_ctx || _ctx.preset !== pv) { _presetStop(pv); return; }
            pv.raf = requestAnimationFrame(loop);
            // 藏著的大廳主角由這間房帶著走：每格跟舞台講一次，舞台就不照方向鍵、搖桿自己推他（兩邊各推各的鏡頭會前後抖）
            if ((pv.c || pv.arr) && !pv.leaving && stage._b && stage._b.leadPlayer) stage._b.leadPlayer();   // 布置中沒有房間裡的主角也一樣：大廳主角收起來、停在原地
            // 一秒最多 10 格（同素顏企劃房間）；玩家自己在走（按著方向鍵、搖桿、點了地板在走）就拉到 30 格：
            //   10 格是給自己過日子的 NPC 看的，玩家操作的小人只畫 10 格，按鍵到看見動、放開到停下都慢半拍
            const me0 = pv.H && pv.H.state.people[0], K = S.keys || {};
            const driving = !!(me0 && me0.walk) || !!(S.joy && (S.joy.x || S.joy.y)) || K['arrowleft'] || K['arrowright'] || K['arrowup'] || K['arrowdown'] || K['a'] || K['d'] || K['w'] || K['s'] || !!(pv.arr && (pv.arr.drag || pv.arr.pan));   // 布置中拖家具、拖畫面也算（一秒 10 格拖起來不跟手）
            if (busy || t - last < (driving ? 30 : 90)) return;
            if (stage._b && stage._b.stageHidden && stage._b.stageHidden()) return;   // 舞台被蓋住（劇情、app）：不畫（同大廳的 tick）
            last = t; busy = true;
            try { await _presetDraw(pv, S); } catch (e) { if (!pv.warn) { pv.warn = true; console.warn('[LandlordRoom] 預設房這一格沒畫成', e); } }
            busy = false;
        };
        pv.raf = requestAnimationFrame(loop);
    }
    function _presetStop(pv) {
        if (!pv || !pv.alive) return;
        pv.alive = false;
        _pickClose(pv);
        pv.near?.remove(); pv.notice?.remove(); clearTimeout(pv.noticeTimer);
        win.removeEventListener('keydown', pv.onEsc, true);
        d.removeEventListener('pointerdown', pv.onOutside, true);
        if (pv.arr) _arrClose(pv);
        if (pv.raf) cancelAnimationFrame(pv.raf);
        if (pv.onScene) win.removeEventListener('lstage-scene', pv.onScene);
        if (pv.onTap && pv.tapRoot) pv.tapRoot.removeEventListener('click', pv.onTap, true);
        (pv.hid || []).forEach((el) => { el.style.visibility = ''; }); pv.hid = [];
        try { if (pv.cv) pv.cv.remove(); } catch (e) {}
    }
    // 大廳的主角藏起來：換造型（_swapActorSrc）會換一個新的元素、站著呼吸那層（LobbyEmber）另外一層，每格都看一次
    function _presetHide(pv, S) {
        const P0 = S && S.player;
        if (!pv.c || !P0) return;
        [P0.el, P0._ember && P0._ember.el].forEach((el) => {
            if (!el || el.style.visibility === 'hidden') return;
            el.style.visibility = 'hidden'; pv.hid.push(el);
        });
    }
    // 取消下一格不會中止正在等衣櫥或畫布的這一格。切場會沿用 S、換掉 S.player。
    function _presetCurrent(pv, S) {
        return pv.alive && !pv.leaving && _ctx?.preset === pv && S.scene === 'room' && pv.cv.isConnected;
    }
    async function _presetDraw(pv, S) {
        const E = win.LobbyEmber || window.LobbyEmber;
        if (pv.c && E && E.runtime) {   // 衣櫥的共用面板沒人畫時會睡：睡著時畫人會丟錯，先叫醒（同 os_raw_rooms.js）
            const rt = await E.runtime().catch(() => null);
            if (!_presetCurrent(pv, S)) return;
            if (rt && rt.asleep && rt.wake) { await rt.wake().catch(() => {}); return; }
        }
        _presetHide(pv, S);
        const H = pv.H, fr = H.frame();
        if (fr.changed) pv.scn.update(fr.changed);
        pv.fr = fr;
        await pv.scn.paint(pv.g, pv.scn.frame(fr.dyn, pv.arr ? [] : fr.people));   // 布置中不畫人（主角收起來，擺完才回來）
        if (!_presetCurrent(pv, S)) return;
        if (pv.arr) { _arrKeys(pv, S); _arrSelUi(pv); }
        if (pv.beacon) {   // 加蓋樓層的柱子（舞台座標 → 這張 canvas 的座標）
            const k = pv.cv.width / (pv.vb[2] * pv.s), r = pv.beacon.rect;
            pv.g.drawImage(pv.beacon.img, (r.x - pv.ox) * k, (r.y - pv.oy) * k, r.w * k, r.h * k);
        }
        // 大廳的主角（藏著）跟著房間裡那個人：鏡頭跟著走、走到柱子那格照舊會觸發
        const who = fr.people && fr.people[0], P0 = S.player;
        if (who && P0 && pv.c && isFinite(who.x) && isFinite(who.z)) {
            const q = pv.P(who.x, who.z);
            const lead = _STAGE()?._b?.leadPlayer;
            if (lead) lead(q[0], q[1]);   // 位置和鏡頭同一格換（人剛畫到新位置，鏡頭晚一格才跟會先跳一下）
            else { P0.x = q[0]; P0.y = q[1]; P0.dest = null; }
        }
        // 搖桿（手機）、方向鍵：舞台那邊推的是藏著的主角，這裡改成叫房間裡的人往那個方向走一小段（每 0.25 秒換一次目標）；坐著＝先站起來
        const player=H.state.people[0];
        if (pv.c) _pickUpdate(pv, who, player);
        if (player && !player.threshold && !pv.departing && pv.entryTap) {
            const tap=pv.entryTap; pv.entryTap=null;
            _presetGo(pv,player,tap.hit,tap.q);
        }
        if (pv.c && !pv.arr && !pv.departing && !player.threshold && who && !pv.standing) {
            const K = S.keys || {}, p = H.state.people[0];
            let jx = 0, jy = 0;
            if (K['arrowleft'] || K['a']) jx -= 1; if (K['arrowright'] || K['d']) jx += 1;
            if (K['arrowup'] || K['w']) jy -= 1; if (K['arrowdown'] || K['s']) jy += 1;
            if (S.joy && (S.joy.x || S.joy.y)) { jx = S.joy.x; jy = S.joy.y; }
            // 掛架在門框外側。持續往下推時先走回門前，避免在架旁接管路徑、直走抵牆。
            if (p.walk?.fromRack && jy > Math.abs(jx)) return;
            const t = pv.now();
            const out = p && ((p.act && p.act.kind === 'doorOut') || (p.walk && p.walk.then && p.walk.then.kind === 'doorOut'));   // 正在走出門：還按著方向鍵也別把這段蓋掉
            if (p && (jx || jy) && !out) {
                _pickClose(pv);
                if (p.act && SIT_KINDS[p.act.kind] && !p.walk) _presetStand(pv, p, null);
                else if (!pv.joyT || t - pv.joyT > 0.08) {
                    // 玩家自己按方向鍵＝直接操作：每 0.08 秒往按的方向看 0.35 公尺、照房間的找路走（家具照樣擋），
                    //   走路動畫的步伐從按下那一刻接著算（路徑前面補一段「已經走過」的，t0 不重設），不會一卡一卡重起步。
                    //   房間那套走到點再停、0.25 秒換一次目標是給自己過日子的 NPC 用的，套在玩家身上鍵盤會慢半拍。
                    pv.joyT = t;
                    const D = pv.R.dims, n = Math.hypot(jx, jy) || 1, cl = (v, a, b) => Math.max(a, Math.min(b, v));
                    // 走路的目標點夾在地板裡，人永遠踩不到門外：已經走到門前、還往門口（畫面下方）推＝出門
                    if (jy / n > 0.5 && _presetAtDoor(pv, who.x, who.z - 0.35)) { _presetDepart(pv); return; }
                    if (pv.kt0 == null) pv.kt0 = t;
                    H.walk(p, { x: cl(who.x + jx / n * 0.35, D.iL + 0.15, D.iR - 0.15), z: cl(who.z - jy / n * 0.35, Math.min(D.iF, D.iB) + 0.15, Math.max(D.iF, D.iB) - 0.15) });   // 畫面往上＝往後牆（z 變大）
                    const w = p.walk;
                    if (w && w.path && w.path.length > 1) {
                        const a = w.path[0], b2 = w.path[1], L = Math.hypot(b2.x - a.x, b2.z - a.z) || 1, d0 = (t - pv.kt0) * PRESET_SPEED;
                        w.path = [{ x: a.x - (b2.x - a.x) / L * d0, z: a.z - (b2.z - a.z) / L * d0 }].concat(w.path);
                        w.len += d0; w.t0 = pv.kt0;
                    }
                }
            } else if (p && !(jx || jy) && pv.kt0 != null) {
                pv.kt0 = null;   // 放開方向鍵＝馬上停（點地板走過去的那種不歸這裡管）
                if (p.walk && !p.walk.then) H.stop(p);
            }
        }
    }
    // 走出去：門口地墊那段走完（opts.travel）→ 把主角放進出口條，舞台照平常出門（回走廊或城市）
    // 換鞋和穿過地墊只播一次。沿用原本直接切場的出口，避免等待舞台門檻判定。
    function _presetDepart(pv) {
        if (pv.departing || pv.leaving) return;
        const H=pv.H, p=H.state.people[0], mat=H.state.items.find(i=>i.type==='dormExit');
        if (!p || !mat) return _presetExitNow(pv);
        pv.departing=true;
        H.doAct(p,mat,'goOutside');
    }
    function _presetExitNow(pv) {
        if (!pv || pv.leaving || !_ctx || _ctx.preset !== pv) return;
        pv.leaving = true;
        const ex = (pv.info && pv.info.exit) || { to: 'city', spawn: CITY_SPAWN }, stage = _STAGE();
        if (ex.panel) { win.dispatchEvent(new CustomEvent('lstage-open-' + ex.panel, { detail: { door: ex } })); return; }
        const go = stage && stage._b && stage._b.goScene;
        if (typeof go === 'function') go(ex.to || 'city', ex.spawn || CITY_SPAWN);
        else _presetLeave(pv);
    }
    function _presetLeave(pv) {
        const stage = _STAGE(), S = stage && stage._S, B = stage && stage._b;
        const door = B && B.SCENES && B.SCENES.room && B.SCENES.room.doors && B.SCENES.room.doors[0];
        if (!S || !S.player || !door || !_ctx || _ctx.preset !== pv) return;
        pv.leaving = true;
        S.player.x = door.x + door.w / 2; S.player.y = door.y + door.h / 2; S.player.dest = null;
    }
    // 點一下：坐著＝先站起來（再去做點的那件）；沙發、餐椅＝走過去坐；門口地墊＝出門；地板＝走過去
    const PICK_ICONS = {
        sit:'couch', stand:'person', nap:'moon', phone:'mobile-screen', tv:'tv', read:'book-open',
        chop:'utensils', chopLap:'bowl-food', washDish:'soap', brew:'mug-saucer', brewLazy:'mug-hot',
        waterCup:'glass-water', bottleSip:'bottle-water', game:'gamepad', write:'pen', lamp:'lightbulb',
        bedtime:'bed', bedClothed:'moon', wakeBed:'sun', wakeLazy:'clock', bedPhone:'mobile-screen',
        dress:'shirt', shoes:'shoe-prints', trash:'trash', shower:'shower', soak:'bath', laundry:'soap'
    };
    const PICK_LABEL = { nap:'小睡', read:'看書', stand:'站起來', chop:'做飯吃', chopLap:'端去沙發', brew:'泡咖啡', brewLazy:'喝完留杯', washDish:'洗碗', wakeLazy:'賴床', bedClothed:'直接睡', bedtime:'換衣就寢' };
    function _pickName(pv, it) {
        return ({sofa:'沙發',tvStand:'電視',bigBookcase:'書櫃'})[it.type] || pv.H.catOf(it.type).name;
    }
    function _pickClose(pv) { pv.pick?.el.remove(); pv.pick = null; }
    function _pickHint(pv, code) {
        const msg = {noSofa:'沙發沒有空位',noSeat:'這裡沒有足夠的空間',noRemote:'茶几上沒有遙控器',bookTaken:'書已經有人在看',noRobe:'架上沒有浴袍',robeTaken:'浴袍已經有人在用'}[code];
        if (!msg || !pv.alive) return;
        pv.notice?.remove(); clearTimeout(pv.noticeTimer);
        const el = pv.notice = d.createElement('div');
        el.className = 'llr-near'; el.textContent = msg;
        Object.assign(el.style, {left:'50%',bottom:'16%',transform:'translateX(-50%)'});
        _STAGE()._S.root.appendChild(el);
        pv.noticeTimer = setTimeout(() => el.remove(), 2000);
    }
    function _pickOptions(pv, it, p) {
        const H = pv.H, a = p.act;
        let list = H.actsOf(H.catOf(it.type));
        if (it.type === 'kitchenCounter' || it.type === 'fridge') {
            const kitchen = H.kitchenActs(it);
            list = list.filter(([k]) => ['fridge','snack'].includes(k) || (k === 'cook' && pv.fr.objs[it.id]?.spots?.cook) || kitchen.some(x => x[0] === k));
        }
        if (list.some(x => x[0] === 'bedtime')) {
            const asleep = a?.kind === 'lie' && a.fid === it.id;
            list = list.filter(([k]) => asleep ? k.startsWith('wake') :
                !k.startsWith('wake') && k !== 'lie' && (k !== 'bedtime' || H.state.items.some(i => i.type === 'wardrobe')));
        }
        if (it.type === 'deskPC' && !H.state.items.some(i => i.parent === it.parent && ['deskChair','gamingChair'].includes(i.type))) return [];
        if (a && (a.seat ?? a.fid) === it.id && ['sit','phone','tv','read','nap','write','game'].includes(a.kind) && list.some(x => x[0] === 'sit'))
            list = [['stand','站起來'], ...list.filter(([k]) => k !== 'sit' && k !== a.kind)];
        return list;
    }
    function _pickPlace(pv, el, box) {
        const root = el.parentElement, rr = root.getBoundingClientRect(), r = pv.cv.getBoundingClientRect();
        const sx = root.clientWidth / rr.width, sy = root.clientHeight / rr.height;
        const x = (r.left - rr.left + ((box.x0 + box.x1)/2 - pv.vb[0]) * r.width / pv.vb[2]) * sx;
        const y = v => (r.top - rr.top + (v - pv.vb[1]) * r.height / pv.vb[3]) * sy;
        const w = el.offsetWidth, h = el.offsetHeight;
        const left = Math.max(8, Math.min(root.clientWidth - w - 8, x - w/2)), above = y(box.y0) - h - 12;
        const below = above < 52 && y(box.y1) + 12 + h < root.clientHeight - 8;
        el.classList.toggle('below', below);
        el.style.setProperty('--tip', Math.max(15, Math.min(w-28,x-left-7)) + 'px');
        el.style.left = left + 'px';
        el.style.top = Math.max(8, Math.min(root.clientHeight - h - 8, below ? y(box.y1) + 12 : above)) + 'px';
    }
    function _pickUpdate(pv, who, p) {
        if (pv.pick) { _pickPlace(pv, pv.pick.el, pv.pick.hit); return; }
        let best = null, dist = .43;
        if (who && !pv.arr && !pv.departing && !p.threshold && !p.act && !pv.standing) {
            for (const it of pv.H.state.items) {
                const ob = pv.fr.objs[it.id];
                if (!ob?._foot?.length || it.type === 'dormExit' || !_pickOptions(pv,it,p).length) continue;
                const q = win.OS_ROOM_LIVE.nearOn(ob._foot, who), gap = Math.hypot(who.x-q.x, who.z-q.z);
                if (gap < dist) { dist = gap; best = it; }
            }
        }
        if (!best) { pv.near?.remove(); pv.near = null; return; }
        const box = _presetHit(pv, null, best.id);
        if (!box) return;
        if (!pv.near) {
            pv.near = d.createElement('div'); pv.near.className = 'llr-near';
            _STAGE()._S.root.appendChild(pv.near);
        }
        const name = _pickName(pv,best);
        if (pv.near.textContent !== name) pv.near.textContent = name;
        _pickPlace(pv, pv.near, box);
        const g = pv.g, fp = pv.fr.objs[best.id].footprint;
        g.save(); g.beginPath();
        for (const v of fp) g.lineTo((v[0]-pv.vb[0])*pv.cv.width/pv.vb[2], (v[1]-pv.vb[1])*pv.cv.height/pv.vb[3]);
        g.closePath(); g.strokeStyle = '#ffdd99bb'; g.lineWidth = 2; g.shadowBlur = 9; g.shadowColor = '#ffcb65'; g.stroke(); g.restore();
    }
    function _pickOpen(pv, p, hit, q) {
        const { it } = hit, options = _pickOptions(pv,it,p);
        if (!options.length) return;
        pv.near?.remove(); pv.near = null;
        const el = d.createElement('div'), top = d.createElement('header'), title = d.createElement('strong');
        const close = d.createElement('button'), row = d.createElement('div');
        el.className = 'llr-pick'; row.className = 'llr-options'; title.textContent = _pickName(pv,it);
        close.type = 'button'; close.setAttribute('aria-label','關閉'); close.innerHTML = '<i class="fa-solid fa-xmark"></i>';
        close.onclick = () => _pickClose(pv);
        top.append(title,close); el.append(top,row);
        const cols = Math.min(3,options.length);
        el.style.setProperty('--cols',cols);
        el.style.width = 'min(' + Math.max(146,cols*86+8) + 'px,calc(100% - 16px))';
        for (const [kind,label] of options) {
            const b = _btn('fa-solid fa-' + (PICK_ICONS[kind] || 'hand-pointer'), PICK_LABEL[kind] || label);
            b.dataset.action = kind; b.title = label;
            b.onclick = () => {
                _pickClose(pv);
                if (!pv.alive || pv.departing || pv.arr || !_pickOptions(pv,it,p).some(x => x[0] === kind)) return;
                const next = {hit:{it,kind:'action',action:kind},q};
                if (p.threshold) { pv.entryTap = next; return; }
                if (pv.standing) { pv.pending = next; return; }
                if (p.act?.kind === 'sit' && !p.walk) _presetStand(pv,p,kind === 'stand' ? null : next);
                else if (kind === 'stand') pv.H.stop(p);
                else _presetGo(pv,p,next.hit,q);
            };
            row.appendChild(b);
        }
        for (const ev of ['pointerdown','click','touchstart']) el.addEventListener(ev, e => e.stopPropagation());
        pv.pick = {el,hit}; _STAGE()._S.root.appendChild(el); _pickPlace(pv,el,hit);
        el.animate([{opacity:0,transform:'scale(.82)'},{opacity:1,transform:'scale(1)'}],
            {duration:win.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 145,easing:'ease-out'});
    }
    function _presetClick(pv, e) {
        if (pv.arr) { _arrDown(pv, e); return; }   // 布置中：點＝選／放、按住＝拖
        e.preventDefault(); e.stopPropagation();
        if (!pv.fr || pv.leaving) return;
        const r = pv.cv.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const q = [pv.vb[0] + (e.clientX - r.left) / r.width * pv.vb[2], pv.vb[1] + (e.clientY - r.top) / r.height * pv.vb[3]];
        const hit = _presetHit(pv, q), H = pv.H, p = H.state.people[0];
        if (!p) return;
        if (pv.departing) return;
        if (pv.pick) {
            const same = pv.pick.hit.it.id === hit?.it.id;
            _pickClose(pv);
            if (same || !hit || hit.kind === 'exit') return;
        }
        if (hit?.kind === 'pick') { _pickOpen(pv,p,hit,q); return; }
        if (p.threshold) {
            pv.entryTap={hit,q}; return;
        }
        if (pv.standing) { pv.pending = { hit, q }; return; }
        const a = p.act;
        if (a && SIT_KINDS[a.kind] && !p.walk) {
            const same = hit && hit.kind === 'sit' && String(hit.it.id) === String(a.fid);
            _presetStand(pv, p, same ? null : { hit, q });
            return;
        }
        _presetGo(pv, p, hit, q);
    }
    function _presetGo(pv, p, hit, q) {
        const H = pv.H, D = pv.R.dims;
        if (hit?.kind === 'action') { H.doAct(p, hit.it, hit.action); return; }
        if (hit && hit.kind === 'exit') { _presetDepart(pv); return; }
        const pt = H.floorAt(q[0], q[1]);
        if (pt && _presetAtDoor(pv, pt.x, pt.z)) { _presetDepart(pv); return; }   // 點在門外（門口地墊再往外）＝出門
        if (!pt || pt.x < D.iL || pt.x > D.iR || pt.z < Math.min(D.iF, D.iB) || pt.z > Math.max(D.iF, D.iB)) return;
        H.walk(p, pt);
    }
    // 這一點在不在門外：前牆再往外、左右落在門口地墊那段（地墊寬 ± 一點）
    function _presetAtDoor(pv, x, z) {
        const D = pv.R.dims, ob = pv.fr && pv.fr.objs && Object.values(pv.fr.objs).find(o => o && o.trip), mat = pv.H.state.items.find(i => i.type === 'dormExit');
        const u = mat && pv.fr && pv.fr.objs[mat.id] && pv.fr.objs[mat.id].spots && pv.fr.objs[mat.id].spots.use;
        const cx = u ? u.x : (D.iL + D.iR) / 2, half = ((ob && ob.size && ob.size.w) || 0.9) / 2 + 0.1;
        return z < Math.min(D.iF, D.iB) && Math.abs(x - cx) <= half;
    }
    // 站起來：坐姿那段（sitChair）的收尾就是站起來（工作台坐下那支的 0→1 坐下、1→0 站起來）。從「坐著呼吸」那段的尾巴接著播收尾，
    //   播完放開、站在位子前面；有排著要做的就接著做
    function _presetStand(pv, p, then) {
        const RF = win.ROOM_FURNITURE || window.ROOM_FURNITURE, A = RF && RF.ACTIONS && RF.ACTIONS.sitChair, a = p.act;
        const L = (A && A.len) || 7, B = 0.72 * L, t = pv.now();
        a.t0 = t - B; a.endAt = t + (L - B);
        pv.standing = true; pv.pending = then;
        setTimeout(() => {
            pv.standing = false;
            if (!pv.alive || p.act !== a) return;
            pv.H.stop(p);
            const nx = pv.pending; pv.pending = null;
            if (nx) _presetGo(pv, p, nx.hit, nx.q);
        }, (L - B) * 1000 + 80);
    }
    // 以同一個投影範圍判定點擊與浮層錨點。
    function _presetHit(pv, q, id) {
        const H = pv.H, objs = (pv.fr && pv.fr.objs) || {}, R = pv.R;
        let best = null;
        H.state.items.forEach((it) => {
            if (id != null && id !== it.id) return;
            const ob = objs[it.id], kind = it.type === 'dormExit' ? 'exit' : 'pick';
            if (!ob || (kind === 'pick' && (!pv.c || !_pickOptions(pv,it,H.state.people[0]).length))) return;
            let x0, x1, y0, y1;
            const fp = ob.footprint && ob.footprint.length ? ob.footprint : null;
            if (fp) {
                const xs = fp.map(v => v[0]), ys = fp.map(v => v[1]);
                x0 = Math.min.apply(null, xs); x1 = Math.max.apply(null, xs); y1 = Math.max.apply(null, ys);
                const c = ob.spots && ob.spots.use, hh = ob.size && ob.size.h ? ob.size.h : 0.5;
                const g0 = R.project(c ? c.x : 0, 0, c ? c.z : 0), g1 = R.project(c ? c.x : 0, hh, c ? c.z : 0);
                y0 = Math.min.apply(null, ys) - Math.abs(g0[1] - g1[1]);
            } else if (ob.spots && ob.spots.use) {
                const u = R.project(ob.spots.use.x, 0, ob.spots.use.z); x0 = u[0] - 40; x1 = u[0] + 40; y0 = u[1] - 30; y1 = u[1] + 16;
            } else return;
            if (q && (q[0] < x0 || q[0] > x1 || q[1] < y0 || q[1] > y1)) return;
            if (!best || y1 > best.y1) best = { it, kind, x0, x1, y0, y1 };   // 疊在一起：離鏡頭近的那件
        });
        return best;
    }
    // ── 🛋 我的家・布置（12-13）：擺放規則全在 os_room_acts.js（工作台原檔「擺放規則」那段：optAt／addItem／tryPlace／turnOpt，疊到別件放不下）。
    //   這裡只管畫面：右邊一欄（家具／房內物件／紀念品）、點房間放下、按住拖曳、選中那件的按鈕；
    //   擺法存在 aurelia_myhome_preset.items（只存位置欄位，樣式照樣式鈕；沒擺過＝MY_HOME 的預設擺法）。
    //   紀念品＝掛畫（wallArt）用紀念品的縮圖（opt.img），跟掛畫同一套擺法；opt.souv 記是哪一件。
    const ARR_SKIP = { dormExit: 1, roomDoor: 1 };   // 門口地墊、房門：位置固定，不列也不給搬
    const ARR_THUMBS = {};
    const ARR_SNAP = 0.14;     // 靠牆那類家具離牆不到這麼多（公尺）＝貼回牆邊
    const ARR_DBL = 450;       // 同一排卡片這麼多毫秒內連點算一次
    const ARR_POS = ['place', 'along', 'gap', 'at', 'rot', 'side', 'souv', 'img'];   // 「再一件」不照抄的欄位（位置、紀念品）
    const ARR_GROUPS = [
        ['living', '客廳', ['sofa', 'tvStand', 'coffeeTable', 'livingRug', 'floorLamp', 'pottedPlant']],
        ['bed', '臥室', ['singleBed', 'doubleBed', 'nightstand', 'wardrobe']],
        ['study', '書房', ['desk', 'deskChair', 'gamingChair', 'bookshelf', 'deskPC', 'bigBookcase']],
        ['kitchen', '餐廚', ['diningTable', 'diningChair', 'kitchenCounter', 'fridge', 'islandCart', 'trashBin']],
        ['bath', '衛浴洗衣', ['bathSink', 'towelRack', 'robeHook', 'toilet', 'bathtub', 'bathMat', 'washer', 'dryingRack', 'laundryBasket']],
        ['wall', '玄關牆面', ['shoeCabinet', 'coatRack', 'wallArt', 'wallPoster', 'wallShelf']],
    ];
    // 樣式（布置欄「樣式」那頁；以前是左上五顆鈕）：[存檔那一格, 給人看的名字, MY_HOME 的哪張表, 房間裡要有哪種家具才換得到, MY_HOME 的設定函式]
    const ARR_STYLES = [
        ['floor', '地板', 'FLOORS', null, 'setFloor'],
        ['rug', '地毯', 'RUGS', ['livingRug'], 'setRug'],
        ['table', '餐桌', 'TABLES', ['diningTable'], 'setTable'],
        ['coffee', '茶几', 'COFFEES', ['coffeeTable'], 'setCoffee'],
        ['sofa', '沙發', 'SOFAS', ['sofa'], 'setSofa'],
    ];
    function _arrStyleOf(type) { const t = type === 'diningChair' ? 'diningTable' : type; return ARR_STYLES.find(x => x[3] && x[3].indexOf(t) >= 0) || null; }
    let _arrResume = null;   // 換地板、回到預設擺法要重進房間：重進完布置欄接著開（哪一頁、鏡頭在哪）
    function _arrSave(pv) {
        const MH = win.MY_HOME, c = _presetCfg(), items = pv.H.state.items.map(it => { const o = Object.assign({}, it); delete o.bad; return o; });
        c.items = MH && MH.slim ? MH.slim(items) : items; c.nid = pv.H.state.nid;
        if (!_presetSave(c)) _arrTip(pv, '這次沒存起來（瀏覽器空間滿了），再動一下試試。');
    }
    function _arrName(pv, it) { const c = pv.H.catOf(it.type); return it.opt && it.opt.souv ? it.opt.souv : (c ? c.name.replace(/^積木・/, '') : it.type) + (it.type === 'diningChair' ? (it.opt.side === 'left' ? '（左）' : '（右）') : ''); }
    function _arrTip(pv, msg) { const a = pv.arr; if (a && a.tip) a.tip.textContent = msg || '點卡片放進房間；按住家具拖，按住空地移畫面。'; }
    // 一件家具在畫面上佔的框（房間圖的座標）＝它畫出來的樣子的外框（燈的光暈不算）。
    //   以前用「底面＋高度」估：落地燈、盆栽、書櫃、電視櫃估出來的框跟畫面差一截（落地燈只蓋到兩成），點在家具上卻算點到空地。
    //   量一次記著（a.boxes），樣子變了（搬動、轉向、換樣式）才重量；量不到（還沒有圖）退回估的框
    const SVG_NS = 'http://www.w3.org/2000/svg';
    function _arrMeasure(a, ob) {
        try {
            if (!a.meas) { a.meas = d.createElementNS(SVG_NS, 'svg'); a.meas.setAttribute('class', 'llr-arr-meas'); a.root.appendChild(a.meas); }
            const g = d.createElementNS(SVG_NS, 'g');
            g.innerHTML = ob.svg; a.meas.appendChild(g);
            g.querySelectorAll('.rf-glow').forEach(x => x.remove());
            const q = g.getBBox(); g.remove();
            return q.width > 1 && q.height > 1 ? { x0: q.x, x1: q.x + q.width, y0: q.y, y1: q.y + q.height, flat: !!ob.flat } : null;
        } catch (e) { return null; }
    }
    function _arrBox(pv, it) {
        const ob = it && pv.fr && pv.fr.objs && pv.fr.objs[it.id];
        if (!ob) return null;
        const a = pv.arr;
        if (a && a.boxes && ob.svg) {
            let m = a.boxes[it.id];
            if (!m || m.svg !== ob.svg) m = a.boxes[it.id] = { svg: ob.svg, box: _arrMeasure(a, ob) };
            if (m.box) return m.box;
        }
        const fp = ob.footprint && ob.footprint.length ? ob.footprint : null;
        if (!fp) return null;
        const xs = fp.map(v => v[0]), ys = fp.map(v => v[1]), hh = ob.size && ob.size.h ? ob.size.h : 0.4;
        const x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y1 = Math.max.apply(null, ys);
        const g = pv.H.floorAt((x0 + x1) / 2, y1), g0 = pv.R.project(g.x, 0, g.z), g1 = pv.R.project(g.x, hh, g.z);
        return { x0, x1, y0: Math.min.apply(null, ys) - Math.abs(g0[1] - g1[1]), y1, flat: !!ob.flat };
    }
    // 點到哪件（布置用：每一件都算）。家具擺得近時好幾個框會疊在一起：
    //   挑「點的位置最靠近它框中心」的那件（點在茶几正中間，就算落在旁邊那張床的框角裡也是選茶几）；差不多近才挑靠鏡頭的。地毯墊底。
    //   pad＝框往外多算幾格（房間圖的座標）：正好點在框裡的優先，都沒有才算擦邊的（手指點細細的落地燈）
    function _arrHit(pv, q, pad) {
        const pick = (m) => {
            let best = null;
            pv.H.state.items.forEach((it) => {
                if (ARR_SKIP[it.type]) return;
                const b = _arrBox(pv, it);
                if (!b || q[0] < b.x0 - m || q[0] > b.x1 + m || q[1] < b.y0 - m || q[1] > b.y1 + m) return;
                const off = Math.max(Math.abs(q[0] - (b.x0 + b.x1) / 2) / Math.max(1, (b.x1 - b.x0) / 2), Math.abs(q[1] - (b.y0 + b.y1) / 2) / Math.max(1, (b.y1 - b.y0) / 2));
                const cand = { it, y1: b.y1, flat: b.flat, off };
                if (!best || (best.flat && !b.flat)) { best = cand; return; }
                if (best.flat !== b.flat) return;
                if (off < best.off - 0.12 || (Math.abs(off - best.off) <= 0.12 && b.y1 > best.y1)) best = cand;
            });
            return best && best.it;
        };
        return pick(0) || (pad > 0 ? pick(pad) : null);
    }
    function _arrPt(pv, e) {
        const r = pv.cv.getBoundingClientRect();
        if (!r.width || !r.height) return null;
        return [pv.vb[0] + (e.clientX - r.left) / r.width * pv.vb[2], pv.vb[1] + (e.clientY - r.top) / r.height * pv.vb[3]];
    }
    function _arrInRoom(pv, f) { const D = pv.R.dims; return f && f.x >= D.iL && f.x <= D.iR && f.z >= Math.min(D.iF, D.iB) && f.z <= Math.max(D.iF, D.iB); }

    // ── 靠牆那類家具（沙發、床、書桌、櫃子…）也能放在房間中間 ──
    //   家具的畫法本來就收「沿牆多遠 along、離牆多遠 gap」兩個數，兩個都只是平移；房間的擺放規則（optAt）一律吸回牆邊，
    //   這裡在布置這層自己算 along／gap：同一個朝向量三次（基準、along 多 0.5、gap 多 0.5）就知道怎麼從「想放的位置」換回這兩個數。
    //   朝向（背靠哪面牆）不跟著位置變，要換按「轉向」。掛在牆上的（畫、海報、牆架）照舊只在牆上滑。
    function _arrFloorKind(pv, it) { const c = pv.H.catOf(it.type); return !!c && !it.parent && !c.hang && (c.kind === 'wall' || c.kind === 'corner'); }
    function _arrProbe(pv, type, opt) {   // 這個擺法的底面在地板上：中心、半寬、半深
        const RF = win.ROOM_FURNITURE, BF = win.BLOCK_FURNITURE, c = pv.H.catOf(type);
        let ob = null;
        try { ob = RF && RF[type] ? RF[type](pv.R, opt) : (c && c.block && BF ? BF.build(pv.R, c.block, opt) : null); } catch (e) { ob = null; }
        const fp = ob && ob.footprint && ob.footprint.length ? ob.footprint.map(q => pv.H.floorAt(q[0], q[1])) : null;
        if (!fp) return null;
        const xs = fp.map(q => q.x), zs = fp.map(q => q.z), x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), z0 = Math.min.apply(null, zs), z1 = Math.max.apply(null, zs);
        if (![x0, x1, z0, z1].every(isFinite)) return null;
        return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2 };
    }
    function _arrModel(pv, type, opt) {
        // 量的那三次固定用房間裡面的位置（along 0.3 起）：拿它現在的 along 去配別的朝向可能整件在牆外，量出來的底面是被裁過的
        const a0 = 0.3, at = (al, g) => _arrProbe(pv, type, Object.assign({}, opt, { along: al, gap: g }));
        const p0 = at(a0, 0.3), pa = p0 && at(a0 + 0.5, 0.3), pg = pa && at(a0, 0.8), pd = pg && at(a0, undefined);
        if (!pd) return null;
        const A = { x: (pa.x - p0.x) / 0.5, z: (pa.z - p0.z) / 0.5 }, G = { x: (pg.x - p0.x) / 0.5, z: (pg.z - p0.z) / 0.5 }, det = A.x * G.z - A.z * G.x;
        if (Math.abs(det) < 0.3) return null;   // 這件不吃 along 或 gap（掛勾、毛巾架這類釘在牆上的）
        const g0 = 0.3 + ((pd.x - p0.x) * G.x + (pd.z - p0.z) * G.z) / (G.x * G.x + G.z * G.z);   // 沒寫 gap 時它自己離牆多遠
        return { a0, p0, A, G, det, g0, hx: p0.hx, hz: p0.hz };
    }
    // 想讓底面中心在 T：算出 along／gap。整件夾在房間裡；離牆不到 ARR_SNAP 就貼回牆邊（不寫 gap＝家具自己的預設）
    function _arrSolve(pv, m, opt, T) {
        const D = pv.R.dims, zF = Math.min(D.iF, D.iB), zB = Math.max(D.iF, D.iB);
        const dx = Math.max(D.iL + m.hx, Math.min(D.iR - m.hx, T.x)) - m.p0.x, dz = Math.max(zF + m.hz, Math.min(zB - m.hz, T.z)) - m.p0.z;
        let gap = 0.3 + (m.A.x * dz - m.A.z * dx) / m.det;
        const wall = gap < m.g0 + ARR_SNAP;
        if (wall) gap = m.g0;
        const rx = dx - m.G.x * (gap - 0.3), rz = dz - m.G.z * (gap - 0.3), along = m.a0 + (rx * m.A.x + rz * m.A.z) / (m.A.x * m.A.x + m.A.z * m.A.z);
        const o = Object.assign({}, opt, { along: Math.round(along * 100) / 100 });
        if (wall) delete o.gap; else o.gap = Math.round(gap * 100) / 100;
        return o;
    }
    function _arrPlaces(pv, it) { const c = pv.H.catOf(it.type) || {}; return c.kind === 'corner' ? ['backLeft', 'leftWall', 'backRight', 'rightWall'] : (c.walls || ['back', 'leftWall', 'rightWall']); }
    function _arrCanTurn(pv, it) { return pv.H.canTurn(it) || (_arrFloorKind(pv, it) && _arrPlaces(pv, it).length > 1); }
    // 轉向：放地上的照房間規則轉 90 度；靠牆那類換「背靠哪面牆」，位置留在原地（轉過去會疊到別件就再試下一個方向）
    function _arrTurn(pv, it) {
        const H = pv.H;
        if (H.canTurn(it)) { const r = H.tryPlace(it, H.turnOpt(it)); if (!r.ok) _arrTip(pv, H.clashMsg(r.hit)); else { _arrSave(pv); _arrTip(pv); } return; }
        const places = _arrPlaces(pv, it), n = places.length, i = places.indexOf(it.opt.place), cur = _arrProbe(pv, it.type, it.opt);
        let hit = null;
        for (let k = 1; cur && k <= n; k++) {
            const place = places[((i < 0 ? -1 : i) + k) % n];
            if (place === it.opt.place) continue;
            const base = Object.assign({}, it.opt, { place }), m = _arrModel(pv, it.type, base);
            if (!m) continue;
            const r = H.tryPlace(it, _arrSolve(pv, m, base, cur));
            if (r.ok) { _arrSave(pv); _arrTip(pv); return; }
            hit = r.hit;
        }
        _arrTip(pv, hit != null ? '轉過去' + H.clashMsg(hit).replace(/^那裡/, '') + '，先拉開一點。' : '這件轉不了方向。');
    }
    function _arrDown(pv, e) {
        e.preventDefault(); e.stopPropagation();
        const a = pv.arr, q = _arrPt(pv, e); if (!q) return;
        const r = pv.cv.getBoundingClientRect();
        const it = _arrHit(pv, q, (e.pointerType === 'touch' ? 14 : 8) * pv.vb[2] / (r.width || 1));
        // 跟著主家具的那幾件（餐椅、書桌椅、桌上的電腦）：點到＝選到它自己（才換得了邊、收得起來）；按住拖＝整組一起搬（它的位置是跟著主家具算的）
        const mover = it && it.parent ? (pv.H.state.items.find(i => i.id === it.parent) || it) : it;
        const was = a.sel;
        a.sel = it ? it.id : null; a.fresh = null;
        if (a.sel !== was) _arrPaint(pv);
        if (!it) { _arrPan(pv, e); return; }   // 點空地＝取消選取；按住拖＝移畫面
        _arrDrag(pv, mover, e, false);
    }
    // ── 布置時的鏡頭：不跟人（主角收起來了），停在 a.cam（舞台座標），按住空地拖、方向鍵都是移它 ──
    //   鏡頭到房間邊會被夾住：每次設完把實際停的位置讀回來，下一次拖才不會有一段沒反應
    function _arrCamSet(pv, x, y, ms) {
        const a = pv.arr, st = _STAGE(), B = st && st._b, S = st && st._S;
        if (!a || !B || !B.camHold || !S || !isFinite(x) || !isFinite(y)) return;
        B.camHold({ x, y, arr: 1, padB: _arrHide(pv, S) }, ms || 0);
        const sc = S.scale, vw = S._vw, vh = S._vh;
        a.cam = (sc > 0 && vw && vh && S._camX != null) ? { x: (S._camX + vw / 2) / sc, y: (S._camY + vh / 2) / sc } : { x, y };
    }
    // 布置欄蓋掉畫面下面多高（舞台外框自己的像素）
    function _arrHide(pv, S) { const a = pv.arr; if (!a || !S.root) return 0; const rr = S.root.getBoundingClientRect(), sr = a.side.getBoundingClientRect(); return Math.round(Math.max(0, rr.bottom - sr.top) * (S.root.clientHeight / (rr.height || 1))); }
    // 螢幕上移一個像素＝舞台座標移多少（舞台外框可能被縮放過）
    function _arrCamK(S) { const rr = S.root.getBoundingClientRect(); return (S.root.clientWidth / (rr.width || 1)) / (S.scale || 1); }
    function _arrPan(pv, e0) {
        const a = pv.arr, st = _STAGE(), S = st && st._S;
        if (!a || !a.cam || !S || !S.root) return;
        let px = e0.clientX, py = e0.clientY, on = false, last = null, raf = 0;
        const step = () => {
            raf = 0;
            if (!pv.arr || !last || !pv.arr.cam) return;
            const k = _arrCamK(S), c = pv.arr.cam;
            _arrCamSet(pv, c.x - (last.clientX - px) * k, c.y - (last.clientY - py) * k, 0);
            px = last.clientX; py = last.clientY;
            _arrSelUi(pv);
        };
        const move = (ev) => {
            if (!on) { if (Math.hypot(ev.clientX - px, ev.clientY - py) < DRAG_SLOP) return; on = true; if (pv.arr) pv.arr.pan = true; }
            last = ev; if (!raf) raf = requestAnimationFrame(step);
        };
        const up = () => {
            win.removeEventListener('pointermove', move); win.removeEventListener('pointerup', up); win.removeEventListener('pointercancel', up);
            if (raf) { cancelAnimationFrame(raf); step(); }
            if (pv.arr) pv.arr.pan = false;
        };
        win.addEventListener('pointermove', move); win.addEventListener('pointerup', up); win.addEventListener('pointercancel', up);
    }
    // 方向鍵、WASD：移畫面（每畫一格看一次）
    function _arrKeys(pv, S) {
        const a = pv.arr, K = S.keys || {};
        if (!a || !a.cam || a.drag || a.pan) return;
        let jx = 0, jy = 0;
        if (K['arrowleft'] || K['a']) jx -= 1; if (K['arrowright'] || K['d']) jx += 1;
        if (K['arrowup'] || K['w']) jy -= 1; if (K['arrowdown'] || K['s']) jy += 1;
        if (jx || jy) _arrCamSet(pv, a.cam.x + jx * 28, a.cam.y + jy * 28, 0);
    }
    // 把房間裡一點（房間圖的座標）帶到布置欄上面那塊的正中間
    function _arrLook(pv, q, ms) {
        const a = pv.arr, st = _STAGE(), S = st && st._S;
        if (!a || !S || !S.root || !q) return;
        const t = pv.toStage(q[0], q[1]);
        _arrCamSet(pv, t[0], t[1] + _arrHide(pv, S) / 2 / (S.scale || 1), ms == null ? 260 : ms);
    }
    // 布置完主角回來：站的地方被家具佔了就挪到最近的空地
    function _arrUnstick(pv) {
        const p = pv.c && pv.H.state.people[0], objs = pv.fr && pv.fr.objs;
        if (!p || !objs || p.walk || p.act || p.threshold) return;
        const D = pv.R.dims, zF = Math.min(D.iF, D.iB), zB = Math.max(D.iF, D.iB), boxes = [], M = 0.2;
        pv.H.state.items.forEach((it) => {
            const ob = objs[it.id], c = pv.H.catOf(it.type) || {};
            if (!ob || ob.flat || c.hang || !ob._foot || !ob._foot.length) return;
            const xs = ob._foot.map(v => v.x), zs = ob._foot.map(v => v.z);
            boxes.push([Math.min.apply(null, xs) - M, Math.max.apply(null, xs) + M, Math.min.apply(null, zs) - M, Math.max.apply(null, zs) + M]);
        });
        const free = (x, z) => !boxes.some(b => x > b[0] && x < b[1] && z > b[2] && z < b[3]);
        if (free(p.x, p.z)) return;
        let best = null;
        for (let x = D.iL + 0.25; x <= D.iR - 0.25; x += 0.15) for (let z = zF + 0.25; z <= zB - 0.25; z += 0.15) {
            if (!free(x, z)) continue;
            const dd = Math.hypot(x - p.x, z - p.z);
            if (!best || dd < best.d) best = { x, z, d: dd };
        }
        if (best) { p.x = best.x; p.z = best.z; }
    }
    // 按住拖曳一件家具。live＝一開始就算在拖（從下面那排拖進房間的新家具，中心跟著手指）；
    //   房間裡原本那件照「按下去那一點」跟著移，不會一拖就跳到手指底下。一格只算一次（指標事件比畫面密）
    function _arrDrag(pv, it, e0, live) {
        const H = pv.H, c = H.catOf(it.type) || {}, orig = it.opt, x0 = e0.clientX, y0 = e0.clientY;
        const q0 = _arrPt(pv, e0), f0 = q0 && H.floorAt(q0[0], q0[1]);
        let on = false, bad = false, hit = null, m = null, c0 = null, last = null, raf = 0;
        const start = () => {
            on = true; if (pv.arr) pv.arr.drag = true;
            if (_arrFloorKind(pv, it)) { m = _arrModel(pv, it.type, orig); const b = m && _arrProbe(pv, it.type, orig); if (b) c0 = { x: b.x, z: b.z }; else m = null; }
            _arrSelUi(pv);
        };
        const step = () => {
            raf = 0;
            const ev = last, p = ev && pv.arr && _arrPt(pv, ev), f = p && H.floorAt(p[0], p[1]);
            if (!f || !isFinite(f.x) || !isFinite(f.z)) return;
            const D = pv.R.dims, held = !live && f0;
            let o;
            if (m) o = _arrSolve(pv, m, orig, held ? { x: c0.x + f.x - f0.x, z: c0.z + f.z - f0.z } : f);
            else if (c.kind === 'free' && orig.at && held) o = Object.assign({}, orig, { at: { x: Math.max(D.iL, Math.min(D.iR, orig.at.x + f.x - f0.x)), z: Math.max(Math.min(D.iF, D.iB), Math.min(Math.max(D.iF, D.iB), orig.at.z + f.z - f0.z)) } });
            else { if (!_arrInRoom(pv, f)) return; o = Object.assign({}, orig, H.optAt(it.type, f, orig)); }
            hit = H.clashOf(it, o); bad = hit != null; it.opt = o;
            if (bad) it.bad = true; else delete it.bad;
        };
        const move = (ev) => {
            if (!on) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < DRAG_SLOP) return; start(); }
            last = ev; if (!raf) raf = requestAnimationFrame(step);
        };
        const up = () => {
            win.removeEventListener('pointermove', move); win.removeEventListener('pointerup', up); win.removeEventListener('pointercancel', up);
            if (raf) { cancelAnimationFrame(raf); step(); }
            delete it.bad;
            if (pv.arr) pv.arr.drag = false;
            if (!on) return;
            if (bad) { it.opt = orig; _arrTip(pv, H.clashMsg(hit) + '，放回原位了。'); } else { _arrSave(pv); _arrTip(pv); }
            _arrPaint(pv);
        };
        if (live) { start(); last = e0; step(); }
        win.addEventListener('pointermove', move); win.addEventListener('pointerup', up); win.addEventListener('pointercancel', up);
    }
    // 新家具放哪：畫面上看得到的那塊房間正中間（near＝指定的點）；那裡放不下就往外找最近的空位
    function _arrSpots(pv, near) {
        const D = pv.R.dims, x0 = D.iL, x1 = D.iR, z0 = Math.min(D.iF, D.iB), z1 = Math.max(D.iF, D.iB);
        let c = near || null;
        if (!c) {
            try {
                const r = pv.cv.getBoundingClientRect(), s = pv.arr.side.getBoundingClientRect();
                const L = Math.max(r.left, 0), T = Math.max(r.top, 0), Rt = Math.min(r.right, win.innerWidth || r.right);
                let B = Math.min(r.bottom, win.innerHeight || r.bottom);
                if (s.top > T && s.top < B) B = s.top;   // 布置欄蓋住的那段不算
                const q = _arrPt(pv, { clientX: (L + Rt) / 2, clientY: (T + B) / 2 });
                c = q && pv.H.floorAt(q[0], q[1]);
            } catch (e) { c = null; }
        }
        if (!c || !isFinite(c.x) || !isFinite(c.z)) c = { x: (x0 + x1) / 2, z: (z0 + z1) / 2 };
        c = { x: Math.max(x0 + 0.2, Math.min(x1 - 0.2, c.x)), z: Math.max(z0 + 0.2, Math.min(z1 - 0.2, c.z)) };
        const pts = [], step = Math.max(0.2, Math.max(x1 - x0, z1 - z0) / 18);
        for (let x = x0 + 0.2; x <= x1 - 0.2; x += step) for (let z = z0 + 0.2; z <= z1 - 0.2; z += step) pts.push({ x, z, d: Math.hypot(x - c.x, z - c.z) });
        pts.sort((a, b) => a.d - b.d);
        return [c].concat(pts);
    }
    function _arrAdd(pv, make, near) {
        const pts = _arrSpots(pv, near);
        let last = null;
        for (let i = 0; i < pts.length; i++) { const r = make(pts[i]); if (r && r.ok) return r; last = r; }
        return last || { ok: false };
    }
    // 加一件到某一點。靠牆那類（沙發、床、櫃子…）直接放在那一點：房間規則的 addItem 只會試牆邊、牆角，
    //   牆邊滿了就回「放不下」，明明地板中間還空著。這裡照 addItem 的做法自己組一件（編號、預設開關），位置改用這層算的；
    //   那一點會疊到別件才退回 addItem 試牆邊。其他種類（放地上的、掛牆的、跟著主家具的）照舊走 addItem。
    function _arrMake(pv, c, after) {
        const H = pv.H, models = {};
        return (pt) => {
            if (pt && c.kind !== 'child' && !c.hang && (c.kind === 'wall' || c.kind === 'corner')) {
                const st = H.state, it = { id: st.nid, type: c.type, opt: Object.assign({}, ...(c.opts || []).map(o => ({ [o[0]]: o[2] })), H.optAt(c.type, pt)) };
                if (after) after(it);
                const key = String(it.opt.place), m = key in models ? models[key] : (models[key] = _arrModel(pv, c.type, it.opt));
                if (m) {
                    const o = _arrSolve(pv, m, it.opt, pt);
                    if (H.clashOf(it, o) == null) { it.opt = o; st.nid++; st.items.push(it); return { ok: true, it }; }
                }
            }
            const r = H.addItem(c, pt);
            if (r && r.ok && after) after(r.it);
            return r;
        };
    }
    // 放好一件新的：選中它、存起來、框閃幾下
    function _arrPlaced(pv, r, label, quiet) {
        const a = pv.arr;
        if (!r || !r.ok) { _arrTip(pv, (r && r.msg) || '房間裡放不下「' + label + '」了，先收起一件再放。'); _arrPaint(pv); return false; }
        a.sel = r.it.id; a.fresh = { id: r.it.id, until: Date.now() + 2200 };
        _arrSave(pv);
        const par = r.it.parent && pv.H.state.items.find(i => i.id === r.it.parent);
        _arrTip(pv, par ? '「' + label + '」放好了，它跟著「' + _arrName(pv, par) + '」一起移動。' : '「' + label + '」放好了，按住它拖到想要的位置。');
        if (!quiet) _arrPaint(pv);
        return true;
    }
    // 下面那排的卡片：點一下＝放一件到看得到的那塊房間中間（要幾件點幾次；ARR_DBL 內連點算一次，免得手滑多一件）；
    //   按住往房間拖＝一件新的跟著手指
    function _arrCard(pv, b, label, make) {
        b.onclick = () => {
            const a = pv.arr, now = Date.now();
            if (!a || now - (a.lastAdd || 0) < ARR_DBL) return;
            a.lastAdd = now;
            _arrPlaced(pv, _arrAdd(pv, make), label);
        };
        b.addEventListener('pointerdown', (e0) => {
            if (b.disabled) return;
            const x0 = e0.clientX, y0 = e0.clientY;
            const off = () => { win.removeEventListener('pointermove', mv); win.removeEventListener('pointerup', off); win.removeEventListener('pointercancel', off); };
            const mv = (ev) => {
                if (!pv.arr || Math.hypot(ev.clientX - x0, ev.clientY - y0) < DRAG_SLOP * 2) return;
                const s = pv.arr.side.getBoundingClientRect();
                if (ev.clientX >= s.left && ev.clientX <= s.right && ev.clientY >= s.top && ev.clientY <= s.bottom) return;   // 還在布置欄裡
                off();
                pv.arr.lastAdd = Date.now();
                const q = _arrPt(pv, ev), f = q && pv.H.floorAt(q[0], q[1]);
                const r = _arrAdd(pv, make, _arrInRoom(pv, f) ? f : null);
                if (_arrPlaced(pv, r, label, true)) _arrDrag(pv, r.it, ev, true);   // 清單等放開才重畫（拖到一半拆掉按住的那顆，手指的事件會斷）
            };
            win.addEventListener('pointermove', mv); win.addEventListener('pointerup', off); win.addEventListener('pointercancel', off);
        });
    }
    // 再一件：同一款、同樣子（顏色、開關照抄），放在它旁邊最近的空位
    function _arrMore(pv, it) {
        const H = pv.H, c = H.catOf(it.type); if (!c) return;
        if (c.kind === 'child') { _arrPlaced(pv, H.addItem(c), _arrName(pv, it)); return; }
        const b = _arrProbe(pv, it.type, it.opt), keep = {};
        Object.keys(it.opt || {}).forEach((k) => { if (ARR_POS.indexOf(k) < 0) keep[k] = it.opt[k]; });
        _arrPlaced(pv, _arrAdd(pv, _arrMake(pv, c, (n) => { n.opt = Object.assign({}, n.opt, keep); }), b ? { x: b.x, z: b.z } : null), _arrName(pv, it));
    }
    // 從清單選到一件、它被布置欄蓋住或在畫面外：鏡頭移過去
    function _arrReveal(pv, it) {
        const a = pv.arr, b = _arrBox(pv, it);
        if (!a || !b) return;
        const r = pv.cv.getBoundingClientRect(), rr = a.root.getBoundingClientRect(), sr = a.side.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const cx = r.left + ((b.x0 + b.x1) / 2 - pv.vb[0]) / pv.vb[2] * r.width, cy = r.top + ((b.y0 + b.y1) / 2 - pv.vb[1]) / pv.vb[3] * r.height;
        if (cx > rr.left + 24 && cx < rr.right - 24 && cy > rr.top + 24 && cy < sr.top - 24) return;
        _arrLook(pv, [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]);
    }
    // 選中那件：房間裡框起來、按鈕浮在它上面（放不下就放下面；不蓋到布置欄、不出畫面）。每畫一格對一次位置
    function _arrSelUi(pv) {
        const a = pv.arr; if (!a) return;
        const it = a.sel != null && pv.H.state.items.find(i => i.id === a.sel), b = it && _arrBox(pv, it);
        const r = b && pv.cv.getBoundingClientRect();
        if (!b || !r.width || !r.height) { if (a.box) a.box.hidden = true; if (a.bar) a.bar.hidden = true; return; }
        if (!a.box) { a.box = d.createElement('div'); a.box.className = 'llr-arr-box'; a.root.appendChild(a.box); }
        const rr = a.root.getBoundingClientRect(), kx = r.width / pv.vb[2], ky = r.height / pv.vb[3], P = 6;
        const L = Math.round(r.left - rr.left + (b.x0 - pv.vb[0]) * kx) - P, T = Math.round(r.top - rr.top + (b.y0 - pv.vb[1]) * ky) - P;
        const W = Math.round((b.x1 - b.x0) * kx) + P * 2, Hh = Math.round((b.y1 - b.y0) * ky) + P * 2;
        const key = L + ',' + T + ',' + W + ',' + Hh;
        if (a.boxAt !== key) { a.boxAt = key; a.box.style.transform = 'translate(' + L + 'px,' + T + 'px)'; a.box.style.width = W + 'px'; a.box.style.height = Hh + 'px'; }
        a.box.hidden = false;
        a.box.classList.toggle('is-bad', !!it.bad || (it.parent != null && pv.H.state.items.some(i => i.id === it.parent && i.bad)));   // 選的是餐椅、拖的是整張桌：桌子疊到別件，椅子的框也變紅
        a.box.classList.toggle('is-new', !!(a.fresh && a.fresh.id === it.id && Date.now() < a.fresh.until));
        if (!a.bar) return;
        const show = !a.drag && a.barFor === it.id;
        a.bar.hidden = !show;
        if (!show) return;
        const bw = a.bar.offsetWidth, bh = a.bar.offsetHeight, sr = a.side.getBoundingClientRect();
        let x = Math.round(L + W / 2 - bw / 2), y = T - bh - 8;
        if (y < 6) y = T + Hh + 8;
        x = Math.max(6, Math.min(Math.round(sr.right - rr.left) - bw, x));
        y = Math.max(6, Math.min(Math.round(sr.top - rr.top) - bh - 6, y));
        const k2 = x + ',' + y;
        if (a.barAt !== k2) { a.barAt = k2; a.bar.style.transform = 'translate(' + x + 'px,' + y + 'px)'; }
    }
    // 家具縮圖：單獨擺在標準房間裡、裁到那幾件（同工作台 makeThumbs）；第一次打開那一頁才做，做一次留著
    function _arrThumbSvg(pv, key, build) {
        if (ARR_THUMBS[key] != null) return ARR_THUMBS[key];
        const S = _SVG(), RF = win.ROOM_FURNITURE, BF = win.BLOCK_FURNITURE;
        let out = '';
        try {
            const R0 = S.makeRoom(S.specFor('standard'));
            const mk = (t, par, o) => { const cc = pv.H.catOf(t); if (RF && RF[t]) return par ? RF[t](R0, par, o || {}) : RF[t](R0, o || {}); if (cc && cc.block && BF) return BF.build(R0, cc.block, { place: 'back' }); return null; };
            const obs = (build(mk) || []).filter(Boolean);
            if (obs.length && RF) {
                const tmp = d.createElement('div'); tmp.style.cssText = 'position:absolute;left:-9999px;top:0;width:400px';
                d.body.appendChild(tmp);
                try {
                    tmp.innerHTML = RF.compose(R0, obs);
                    const s = tmp.querySelector('svg'), gs = s ? [].slice.call(s.querySelectorAll('[data-furniture],.rf-block')).slice(0, obs.length > 1 ? 99 : 1) : [];
                    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
                    gs.forEach((g) => { const b = g.getBBox(); if (!b.width) return; x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.width); y1 = Math.max(y1, b.y + b.height); });
                    if (x1 > x0) {
                        const bw = x1 - x0, bh = y1 - y0, m = Math.max(bw, bh) * 0.06, w = Math.max(bw, bh) + m * 2, i = s.innerHTML.indexOf('<g class="rf-');
                        out = '<svg viewBox="' + (x0 + bw / 2 - w / 2) + ' ' + (y0 + bh / 2 - w / 2) + ' ' + w + ' ' + w + '">' + (i >= 0 ? s.innerHTML.slice(i) : s.innerHTML) + '</svg>';
                    }
                } finally { tmp.remove(); }
            }
        } catch (e) { out = ''; }
        ARR_THUMBS[key] = out;
        return out;
    }
    function _arrThumb(pv, c) { return _arrThumbSvg(pv, c.type, mk => [c.kind === 'child' ? mk(c.type, mk(c.parent)) : mk(c.type)]); }
    // 樣式的縮圖：地毯、茶几、沙發＝那一款單獨一件；餐桌＝桌子＋兩張椅子（桌形、椅墊都看得到）；地板＝一小塊花樣
    function _arrStyleThumb(pv, kind, k) {
        const MH = win.MY_HOME, row = ARR_STYLES.find(x => x[0] === kind), st = MH && row && MH[row[2]] && MH[row[2]][k];
        if (!st) return '';
        if (kind === 'floor') return _arrFloorSwatch(st);
        const bare = (o) => { const q = Object.assign({}, o || {}); delete q.at; return q; };
        return _arrThumbSvg(pv, 'style:' + kind + ':' + k, (mk) => {
            if (kind === 'table') { const t = mk('diningTable', null, bare(st.table)); return [t, mk('diningChair', t, Object.assign({ side: 'left' }, st.chair)), mk('diningChair', t, Object.assign({ side: 'right' }, st.chair))]; }
            return [mk(row[3][0], null, bare(st.opt))];
        });
    }
    function _arrFloorSwatch(F) {
        const f = F.floor || {}, pat = f.pattern || 'wood', P = [];
        const R = (x, y, w, h, c, o) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + c + '"' + (o ? ' opacity="' + o + '"' : '') + '/>';
        const L = (x0, y0, x1, y1, c, w) => '<path d="M' + x0 + ' ' + y0 + 'L' + x1 + ' ' + y1 + '" stroke="' + c + '" stroke-width="' + (w || 1) + '" fill="none"/>';
        if (pat === 'tile') { P.push(R(0, 0, 64, 64, f.base)); for (let i = 0; i <= 64; i += 16) P.push(L(i, 0, i, 64, f.grout, 1.5), L(0, i, 64, i, f.grout, 1.5)); }
        else if (pat === 'checker') { P.push(R(0, 0, 64, 64, f.base)); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) P.push(R(i * 16, j * 16, 16, 16, f.alt)); }
        else if (pat === 'chevron') {
            P.push(R(0, 0, 64, 64, f.mid || f.base));
            for (let c = 0; c < 4; c++) for (let y = -16; y < 80; y += 8) {
                const x = c * 16, up = c % 2 === 0;
                P.push('<path d="M' + x + ' ' + (up ? y + 16 : y) + 'L' + (x + 16) + ' ' + (up ? y : y + 16) + 'L' + (x + 16) + ' ' + (up ? y + 8 : y + 24) + 'L' + x + ' ' + (up ? y + 24 : y + 8) + 'Z" fill="' + ((y / 8 + c) % 2 ? f.light : f.dark) + '" stroke="' + f.seam + '" stroke-width=".6" opacity=".9"/>');
            }
        } else if (pat === 'terrazzo') {
            P.push(R(0, 0, 64, 64, f.base));
            const cs = ['#c98f7a', '#8fa3a8', '#d9b77c', '#6f6a66', '#b9c7b0'];
            for (let i = 0; i < 46; i++) { const x = (i * 37) % 61 + 2, y = (i * 53) % 59 + 2; P.push('<ellipse cx="' + x + '" cy="' + y + '" rx="' + (2 + (i % 3) * 0.7) + '" ry="' + (1.5 + (i % 2) * 0.6) + '" fill="' + cs[i % 5] + '" transform="rotate(' + (i * 29 % 180) + ' ' + x + ' ' + y + ')"/>'); }
        } else {
            const cs = F.floorCol || ['#c6935f', '#d6a874', '#ad7c4c'];
            for (let r = 0; r < 4; r++) { P.push(R(0, r * 16, 64, 16, cs[r % cs.length])); P.push(L(0, r * 16, 64, r * 16, '#7a5330', 1)); P.push(L((r * 23) % 48 + 8, r * 16, (r * 23) % 48 + 8, r * 16 + 16, '#7a5330', 1)); }
        }
        return '<svg viewBox="0 0 64 64">' + P.join('') + '</svg>';
    }
    // 換樣式。地毯、餐桌、茶几、沙發：同一種家具整批換（位置不動），當場看得到；地板是房間本身，要重進一次（布置欄接著開在同一頁）
    async function _arrStyle(pv, kind, k) {
        const a = pv.arr, MH = win.MY_HOME, row = ARR_STYLES.find(x => x[0] === kind), c = _presetCfg();
        if (!a || a.busy || !MH || !row || !MH[row[2]] || !MH[row[2]][k] || c[kind] === k) return;
        c[kind] = k;
        if (!_presetSave(c)) { _arrTip(pv, '這次沒存起來（瀏覽器空間滿了），再按一次。'); return; }
        const label = MH[row[2]][k].label;
        if (kind === 'floor') {
            a.busy = true;
            _arrResume = { cat: 'style', cam: a.cam, scroll: a.list.scrollLeft, tip: '地板換成「' + label + '」了。' };
            setTimeout(() => { _arrResume = null; }, 15000);
            await openHome();
            return;
        }
        if (MH[row[4]]) MH[row[4]](k);
        pv.H.state.items = MH.restyle(pv.H.state.items);
        _arrSave(pv);
        _arrTip(pv, row[1] + '換成「' + label + '」了。');
        _arrPaint(pv);
    }
    // 這一款歸哪一類（清單沒列到的新家具：照名字猜，猜不到放「其他」）
    function _arrGroupOf(c) {
        for (let i = 0; i < ARR_GROUPS.length; i++) if (ARR_GROUPS[i][2].indexOf(c.type) >= 0) return ARR_GROUPS[i][0];
        const n = c.name || '';
        if (/沙發|懶骨頭|燈|茶几|地毯/.test(n)) return 'living';
        if (/床|衣櫃/.test(n)) return 'bed';
        if (/書|桌|椅/.test(n)) return 'study';
        if (/櫥|櫃|冰箱|餐/.test(n)) return 'kitchen';
        return 'other';
    }
    function _arrPaint(pv) {
        const a = pv.arr; if (!a) return;
        const H = pv.H, items = H.state.items;
        const cats = H.CAT.filter(c => !ARR_SKIP[c.type] && c.type !== 'liftBeacon');
        const placed = items.filter(it => !ARR_SKIP[it.type]);
        Object.keys(a.boxes).forEach((id) => { if (!items.some(i => String(i.id) === id)) delete a.boxes[id]; });
        // 上排分類（空的類不列）
        const groups = ARR_GROUPS.map(g => [g[0], g[1]]).concat([['other', '其他']]).filter(g => cats.some(c => _arrGroupOf(c) === g[0]));
        const chips = groups.concat([['style', '樣式'], ['souv', '紀念品'], ['room', '已擺的']]);
        if (!chips.some(g => g[0] === a.cat)) a.cat = chips[0][0];
        const sig = chips.map(g => g[0]).join();
        if (a.chipSig !== sig) {
            a.chipSig = sig; a.chips.innerHTML = '';
            a.chipEls = chips.map(([k, n]) => { const b = d.createElement('button'); b.type = 'button'; b.className = 'llr-side-tab'; b.dataset.tab = k; b.textContent = n; b.onclick = () => { if (a.cat === k) return; a.cat = k; a.list.scrollLeft = 0; _arrPaint(pv); }; a.chips.appendChild(b); return b; });
        }
        a.chipEls.forEach((b) => {
            b.classList.toggle('is-on', b.dataset.tab === a.cat);
            if (b.dataset.tab === 'room') b.innerHTML = '已擺的<small>' + placed.length + '</small>';
        });
        // 現在這一頁的分類鈕捲進看得到的地方（手機上那排比畫面寬；從家具旁的「樣式」鈕跳過來時它在右邊外面）
        const onChip = a.chipEls.find(b => b.dataset.tab === a.cat);
        if (onChip) { const cr = a.chips.getBoundingClientRect(), br = onChip.getBoundingClientRect(); if (br.left < cr.left || br.right > cr.right) a.chips.scrollLeft += br.left < cr.left ? br.left - cr.left - 16 : br.right - cr.right + 16; }
        // 中間那排（重畫後留在原本捲到的位置）
        const keep = a.listCat === a.cat ? a.list.scrollLeft : 0;
        a.listCat = a.cat; a.list.innerHTML = '';
        const selIt = a.sel != null && items.find(i => i.id === a.sel);
        const row = (pic, name, sub, on, count) => {
            const b = d.createElement('button'); b.type = 'button'; b.className = 'llr-side-item' + (on ? ' is-on' : '');
            b.innerHTML = '<span class="llr-side-pic">' + (pic || '<i class="fa-solid fa-couch"></i>') + '</span><span class="llr-side-tx"><b>' + _esc(name) + '</b>' + (sub ? '<small>' + _esc(sub) + '</small>' : '') + '</span>' + (count ? '<span class="llr-side-n">' + count + '</span>' : '');
            a.list.appendChild(b); return b;
        };
        const empty = (txt) => { const p = d.createElement('div'); p.className = 'llr-side-empty'; p.textContent = txt; a.list.appendChild(p); };
        if (a.cat === 'room') {
            if (!placed.length) empty('房間裡還沒有家具，從旁邊的分類挑一件放進來。');
            placed.forEach((it) => {
                const par = it.parent && items.find(i => i.id === it.parent);
                const b = row(it.opt && it.opt.img ? '<img alt="" src="' + _esc(it.opt.img) + '">' : _arrThumb(pv, H.catOf(it.type) || { type: it.type }), _arrName(pv, it), par ? '跟著' + _arrName(pv, par) : '', it.id === a.sel);
                b.onclick = () => { a.sel = it.id; a.fresh = { id: it.id, until: Date.now() + 2200 }; _arrPaint(pv); _arrReveal(pv, it); };
            });
        } else if (a.cat === 'style') {
            const MH = win.MY_HOME, cfg = _presetCfg();
            let focus = null;
            ARR_STYLES.forEach(([kind, name, key, types]) => {
                const list = MH && MH[key]; if (!list) return;
                const sep = d.createElement('div'); sep.className = 'llr-side-sep'; sep.textContent = name; a.list.appendChild(sep);
                if (a.styleFocus === kind) focus = sep;
                const has = !types || items.some(i => types.indexOf(i.type) >= 0);
                Object.keys(list).forEach((k) => {
                    const b = row(_arrStyleThumb(pv, kind, k), list[k].label, has ? '' : '先擺' + name, cfg[kind] === k);
                    b.title = list[k].label; b.dataset.style = kind + ':' + k; b.disabled = !has;
                    b.onclick = () => _arrStyle(pv, kind, k);
                });
            });
            if (focus) { a.styleFocus = null; setTimeout(() => { if (focus.isConnected) a.list.scrollLeft = Math.max(0, focus.offsetLeft - a.list.offsetLeft - 4); }, 0); }
        } else if (a.cat === 'souv') {
            const PK = win.OS_WG_PACK || window.OS_WG_PACK;
            if (!a.souv) {
                a.souv = [];
                if (PK && PK.souvenirs) PK.souvenirs().then(list => { a.souv = list || []; if (pv.arr === a && a.cat === 'souv') _arrPaint(pv); }).catch(() => {});
            }
            if (!a.souv.length) empty('還沒有帶回來的紀念品（世界門撤離時選「留紀念」的東西會出現在這裡）。');
            a.souv.slice().reverse().forEach((s) => {
                const name = String(s.name || '').slice(0, 20), n = items.filter(it => it.opt && it.opt.souv === name).length;
                const b = row(s.thumb ? '<img alt="" src="' + _esc(s.thumb) + '">' : '<i class="fa-solid fa-gem"></i>', name, s.world || '', false, n);
                _arrCard(pv, b, name, f => { const r = H.addItem('wallArt', f); if (r.ok) { r.it.opt.img = s.thumb || ''; r.it.opt.souv = name; } return r; });
            });
        } else {
            cats.filter(c => _arrGroupOf(c) === a.cat).forEach((c) => {
                const needPar = c.kind === 'child' && !items.some(i => i.type === c.parent), parName = c.kind === 'child' ? (H.catOf(c.parent) || {}).name || '' : '';
                const n = items.filter(i => i.type === c.type && !(i.opt && i.opt.souv)).length;
                const b = row(_arrThumb(pv, c), c.name.replace(/^積木・/, ''), needPar ? '先擺' + parName : c.kind === 'child' ? '跟著' + parName : '', !!selIt && selIt.type === c.type, n);
                b.disabled = !!needPar;
                if (c.kind === 'child') b.onclick = () => { const now = Date.now(); if (now - (a.lastAdd || 0) < ARR_DBL) return; a.lastAdd = now; _arrPlaced(pv, H.addItem(c), c.name); };
                else _arrCard(pv, b, c.name.replace(/^積木・/, ''), _arrMake(pv, c));
            });
        }
        a.list.scrollLeft = keep;
        // 選中那件旁邊的按鈕
        if (a.bar) { try { a.bar.remove(); } catch (e) {} a.bar = null; }
        if (selIt) {
            const it = selIt, c = H.catOf(it.type) || {};
            const bar = d.createElement('div'); bar.className = 'llr-arr-bar'; bar.hidden = true;
            bar.addEventListener('pointerdown', e => e.stopPropagation());
            const nm = d.createElement('b'); nm.textContent = _arrName(pv, it); bar.appendChild(nm);
            const add = (icon, txt, fn, cls) => { const b = d.createElement('button'); b.type = 'button'; if (cls) b.className = cls; b.innerHTML = '<i class="' + icon + '"></i><span>' + _esc(txt) + '</span>'; b.onclick = () => { fn(); _arrPaint(pv); }; bar.appendChild(b); };
            if (_arrCanTurn(pv, it)) add('fa-solid fa-rotate-right', '轉向', () => _arrTurn(pv, it));
            const sty = _arrStyleOf(it.type);
            if (sty) add('fa-solid fa-palette', '樣式', () => { a.cat = 'style'; a.styleFocus = sty[0]; });
            if (it.type === 'diningChair') add('fa-solid fa-right-left', '換邊', () => { it.opt = Object.assign({}, it.opt, { side: it.opt.side === 'left' ? 'right' : 'left' }); _arrSave(pv); });
            (c.opts || []).forEach(([k, n, dflt]) => {
                const on = it.opt[k] != null ? !!it.opt[k] : dflt;
                add(on ? 'fa-solid fa-square-check' : 'fa-regular fa-square', n, () => { it.opt = Object.assign({}, it.opt, { [k]: !on }); _arrSave(pv); });
            });
            // 再一件：紀念品一樣只有一件、柱子只有一根；跟著主家具又只有一個位子的（電腦、桌上書架）加了只是換掉自己
            if (it.type !== 'liftBeacon' && !(it.opt && it.opt.souv) && !(c.kind === 'child' && (c.slot || !(c.max > 1)))) add('fa-solid fa-clone', '再一件', () => _arrMore(pv, it));
            if (it.type !== 'liftBeacon') add('fa-solid fa-box-archive', '收起', () => { H.remove(it.id); a.sel = null; _arrSave(pv); _arrTip(pv, '「' + _arrName(pv, it) + '」收起來了，要用再從下面放。'); }, 'is-del');
            a.root.appendChild(bar); a.bar = bar; a.barFor = it.id; a.barAt = null;
        }
        _arrSelUi(pv);
    }
    // 打開布置：主角收起來、停在原地（不畫、不走）——人在房間裡走，點歪一下他就走過去、鏡頭跟著跑，家具更難點。
    //   鏡頭改成停在原地由玩家自己拖（_arrPan）；擺完（_arrClose）主角回到原位，鏡頭放回跟著他
    function _arrOpen(root, pv, resume) {
        if (pv) _pickClose(pv);
        if (!pv || pv.arr || pv.leaving || pv.departing || root.querySelector('.llr-side')) return;
        const side = d.createElement('div'); side.className = 'llr-side';
        side.addEventListener('pointerdown', e => e.stopPropagation());
        const top = d.createElement('div'); top.className = 'llr-side-top';
        const chips = d.createElement('div'); chips.className = 'llr-side-chips';
        const foot = d.createElement('div'); foot.className = 'llr-side-foot';
        const list = d.createElement('div'); list.className = 'llr-side-list';
        const tip = d.createElement('div'); tip.className = 'llr-side-tip';
        const reset = d.createElement('button'); reset.type = 'button'; reset.className = 'llr-btn llr-side-reset'; reset.title = '回到預設擺法'; reset.setAttribute('aria-label', '回到預設擺法');
        reset.innerHTML = '<i class="fa-solid fa-arrow-rotate-left"></i><span> 回到預設擺法</span>';
        const done = _btn('fa-solid fa-check', '完成', 'is-go');
        let armed = false;
        reset.onclick = async () => {   // 按兩次才算（Tauri 擋 confirm）
            const a = pv.arr; if (!a || a.busy) return;
            if (!armed) { armed = true; _arrTip(pv, '再按一次，整間回到預設擺法（現在擺的會不見）。'); setTimeout(() => { if (armed) { armed = false; if (pv.arr) _arrTip(pv); } }, 2500); return; }
            armed = false;
            const c = _presetCfg(); delete c.items; delete c.nid;
            if (!_presetSave(c)) { _arrTip(pv, '這次沒存起來，再按一次。'); return; }
            a.busy = true;
            _arrResume = { cat: a.cat, cam: a.cam, scroll: 0, tip: '整間回到預設擺法了。' };
            setTimeout(() => { _arrResume = null; }, 15000);
            await openHome();
        };
        done.onclick = () => _arrClose(pv);
        // 滑鼠滾輪直著滾＝家具那排橫著捲
        list.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { list.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
        foot.appendChild(reset); foot.appendChild(done);
        top.appendChild(chips); top.appendChild(foot);
        side.appendChild(top); side.appendChild(list); side.appendChild(tip);
        root.appendChild(side);
        const a = pv.arr = { side, root, chips, chipEls: [], chipSig: '', list, listCat: '', tip, cat: (resume && resume.cat) || 'living', sel: null, souv: null, box: null, bar: null, barFor: null, fresh: null, drag: false, pan: false, lastAdd: 0, boxes: {}, meas: null, cam: null, hid: [], busy: false, styleFocus: null };
        a.look = (q, ms) => _arrLook(pv, q, ms);   // 把房間圖上一點帶到看得到的地方（清單選到看不見的那件；測試也用它）
        d.body.classList.add('llr-arranging');
        if (pv.cv) pv.cv.style.pointerEvents = 'auto';   // 沒有房間裡的主角時平常不接點擊，布置時要接
        // 主角收起來：房間裡那位停下手上的事站在原地（畫的時候不畫人，見 _presetDraw）；沒有房間裡的主角＝把大廳那位藏起來
        const st = _STAGE(), S = st && st._S, P0 = S && S.player, me = pv.H.state.people[0];
        pv.pending = null; pv.entryTap = null;
        if (pv.c && me && !me.threshold && !pv.standing) { try { pv.H.stop(me); } catch (e) {} }
        if (pv.near) { try { pv.near.remove(); } catch (e) {} pv.near = null; }
        if (!pv.c && P0) {
            P0.dest = null;
            [P0.el, P0._ember && P0._ember.el].forEach((el) => { if (el && el.style.visibility !== 'hidden') { el.style.visibility = 'hidden'; a.hid.push(el); } });
        }
        // 鏡頭停在現在這個位置（重進房間接著開的＝回到剛才拖到的地方）
        if (S && S.scale > 0 && S._vw && S._vh && S._camX != null) {
            const c0 = (resume && resume.cam) || { x: (S._camX + S._vw / 2) / S.scale, y: (S._camY + S._vh / 2) / S.scale };
            _arrCamSet(pv, c0.x, c0.y, 0);
        }
        _arrTip(pv, resume && resume.tip); _arrPaint(pv);
        if (resume && resume.scroll) a.list.scrollLeft = resume.scroll;
    }
    function _arrClose(pv) {
        const a = pv && pv.arr; if (!a) return;
        pv.H.state.items.forEach(it => { delete it.bad; });
        [a.side, a.box, a.bar, a.meas].forEach((el) => { try { if (el) el.remove(); } catch (e) {} });
        a.hid.forEach((el) => { el.style.visibility = ''; });
        d.body.classList.remove('llr-arranging');
        pv.arr = null;
        if (pv.cv && !pv.c) pv.cv.style.pointerEvents = 'none';
        const st = _STAGE(), S = st && st._S, B = st && st._b;
        if (S && B && B.camHold && S.camHold && S.camHold.arr) B.camHold(null, pv.alive ? 240 : 0);   // 鏡頭放回跟著主角
        if (pv.alive) _arrUnstick(pv);
        const b = pv.H.state.items.find(i => i.type === 'liftBeacon');
        if (b && pv.beaconAt != null && JSON.stringify(b.opt.at || null) !== pv.beaconAt && pv.alive) openHome();   // 柱子搬過：重進一次，加蓋樓層的觸發區跟著過去
    }

    // 重進「現在這一間」：調完數值要立刻看效果時用（測試面板按鈕接這個）
    async function reenter() {
        if (!_ctx) return false;
        const id = _ctx.unitId;
        if (id === HOME_ID) await openHome(); else await open(null, id);
        return true;
    }

    win.OS_LANDLORD_ROOM = { open, openHome, openStack, openLobby, openCorridor, reenter, goEstate, homeBuilt, syncHome: _syncHome, _preset: () => (_ctx && _ctx.preset) || null };   // _preset：測試看預設房那一份
    if (win !== window) { try { window.OS_LANDLORD_ROOM = win.OS_LANDLORD_ROOM; } catch (e) {} }
    console.log('[LandlordRoom] 房間（舞台版）已載入');
})();
