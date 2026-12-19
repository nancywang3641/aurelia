// ----------------------------------------------------------------
// [檔案] os_room_acts.js（房間裡的人：動作、串法、跟家具排前後）
//   房產預設家具（os_room_kit*.js、os_room_blocks.js）上面「人怎麼做事」那一層。
//   純邏輯、不碰 DOM：給一個家（房間＋家具擺法＋住在裡面的人），每一格算出
//     人的 svg（含站位、面向、前後提示 after／before）、這一格長得跟平常不一樣的家具（dyn）、
//   畫面交給 os_room_live.js 的 scene().frame(dyn, people) 排前後、快取、上 canvas。
//
// 入口：
//   const H = OS_ROOM_ACTS.home({ state, chars, now, dorm, special, onChange, onRoom, onHint, need, nameOf, pickRoom, fast });
//     state ：這個家的資料（呼叫端存檔；本檔會直接改它）
//             { type:房型, nid:下一個 id, items:[{id,type,parent?,opt}], people:[{id,who,x,z,act,walk,…}], <layoutKey>:別間的擺法 }
//     chars ：who → 衣櫥角色物件（呼叫端載好放進來；還沒載好的人不畫、不算在做事）
//     now   ：() => 秒（所有動作時間都從這個鐘算；預設 performance.now()）
//     dorm  ：DORM_HOME（宿舍那組房型＋門口地墊）；office：1／2／3／'rehearsal'（辦公室三級＋練習室那組房型）；都沒給＝工作台的臥室、浴室、客廳、陽台、玄關
//     onChange(why)：資料改了（存檔、更新清單）；onRoom(type)：人走過房門、現在看的房間換了（要重新 enter）
//     onHint(code) ：做不到時的原因（'noRobe'／'robeTaken'／'noSofa'）；need(who)：換房後需要載的角色
//     pickRoom(p, it, rooms, go)：宿舍客廳那扇門要選去哪間寢室（沒給＝p.dest，沒有就第一間）
//   H.frame() → { t, R, objs, people, dyn, changed, reenter, statics, light, up }：每格叫一次（會推進走路、接下一段）
//     reenter 時 scene = OS_ROOM_LIVE.scene(fr.R, { light: fr.light }) 再 enter(fr.statics)；changed 有東西時 scene.update(fr.changed)；
//     每格 scene.frame(fr.dyn, fr.people)。up＝畫面上緣要多留多少（房門、電視比牆高）。
//   H.compose(fr) → 整張 svg 字串（跟房間工作台同一格逐字一樣，對答案用）
//   H.doAct(人, 家具, kind, { since })、H.stop(人)、H.walk(人, {x,z})、H.sitFloor(人, {x,z}, { since })（練習室靠牆坐地上）、H.CAT（家具目錄）
//     since：這件事 since 秒前就開始了（例如切過來看時他早就在做）＝不走過去、直接落在家具的位置，act.t0＝now()－since，
//       開場那段（坐下、躺下）照秒數算；會串下一段的（tv 拿遙控器、soak／shower 接浴袍、chop→toPot→cook→plate→eat、wash→dry、門進出）
//       照秒數一段段接到現在該在的那段，中間的路當作走完；長凳、坐地上（bench、sitFloor）一樣。沒帶 since＝照舊走過去。
//     doAct 在第一格 frame() 之前叫也可以（家具還沒生就先生一次，不然站位找不到）。
//   opts.travel(人, 門)：有給＝人從門出去（doorOut）走完不換房（不 goThrough）、記成 p.out 交給呼叫端（一間一個畫面、自己管切哪間的用）；
//     沒給＝照舊：門有接「通往」就換到那間、從那扇門走進來，沒接就留在門外。
// ----------------------------------------------------------------
(function () {
  const S = window.OS_ROOM_SVG, RF = window.ROOM_FURNITURE, LIVE = window.OS_ROOM_LIVE;

  // ── 辦公室三級、練習室（os_room_homes.js 的 OFFICE_LV）：做成一組房型，跟宿舍 DORM_HOME 同一個接法（special／install／initial）
  //   房間：makeRoom → OFFICE_WALLS.dress（牆皮、地板）→ 家具影子畫進地板（look.finish.cast）；打光 OFFICE_WALLS.light 疊最上面。
  //   家具：LV.rf（現成家具，例：第 1 級沙發，type 照舊＝工作台那套坐法直接用）＋ LV.blocks（積木，type 'office:<房>:<id>'）。
  //   積木畫法同辦公室小樣：stack 的薄板每片一層再併回本體、放在別件上的（on）排在那件前面、掛牆的最先畫、平鋪的不擋路。
  function officeHome() {
    const BF = window.BLOCK_FURNITURE, OW = window.OFFICE_WALLS, LVS = window.OFFICE_LV || {};
    const keyOf = lv => lv === 'rehearsal' ? 'rehearsal' : 'office' + lv;
    const special = {}, cat = [], blk = {};
    Object.keys(LVS).forEach(lv => {
      const LV = LVS[lv], k = keyOf(lv);
      const ROOM_SPEC = Object.assign({ w: 4.2, d: 3.0, wallH: 0.68, floor: 'walnut', window: false }, LV.room);
      const CAST = LV.look && LV.look.finish && LV.look.finish.cast;
      const buildBlock = (R, spec, open) => {
        const sp = spec.stack ? Object.assign({}, spec, { parts: spec.parts.map((p, i) => Object.assign({}, p, { layer: 'p' + i })) }) : spec;
        const ob = BF.build(R, Object.assign({}, sp, { noShadow: spec.noShadow || !!spec.on || !!CAST }, LV.edgeK ? { edgeK: LV.edgeK } : {}), Object.assign({}, spec.at, { open }, spec.stack ? { splitDoors: true } : {}));
        if (spec.stack) { ob.svg = ob.svg.replace(/<\/g>$/, (ob.partLayers || []).map(l => l.svg).join('') + '</g>'); delete ob.partLayers; }   // 併回本體：不再另成一層排前後
        ob.spec = spec;
        if (spec.id === 'water' && lv !== 'rehearsal') {
          const q = ob.frame.at(spec.w/2-.39, spec.d+.2, 0);
          ob.spots = { dispenser: { x:q[0],z:q[2],view:'back',hand:1 } };
        }
        if (spec.wall) ob.footprint = [];
        if (spec.decals) ob.svg = ob.svg.replace(/<\/g>$/, OW.decals(R, ob.frame, spec.decals, ob.open) + '</g>');
        return ob;
      };
      const tp = id => 'office:' + k + ':' + id;
      LV.blocks.forEach(spec => {
        const fix = ob => { if (spec.wall) ob.depth = 1e3; if (spec.flat) { ob.depth = 999; ob.footprint = []; } return ob; };
        blk[tp(spec.id)] = spec.on
          ? (R, par, o) => { const ob = buildBlock(R, spec, (o && o.open) || 0); ob.depth = par.depth - 0.001; return fix(ob); }
          : (R, o) => fix(buildBlock(R, spec, (o && o.open) || 0));
        cat.push(Object.assign({ type: tp(spec.id), name: spec.label || spec.name || spec.id, kind: spec.on ? 'child' : 'wall', block: spec, acts: spec.id === 'water' && lv !== 'rehearsal' ? [['dispenser', '接水喝']] : spec.seats || spec.seat ? [['bench', '坐下'], ['benchPhone', '滑手機']] : [] }, spec.on ? { parent: tp(spec.on), max: 1 } : {}));
      });
      LV.rf.forEach(d => { if (d.make) { blk[tp(d.id)] = (R, o) => d.make(R, o); cat.push({ type: tp(d.id), name: d.id, kind: 'free' }); } });
      special[k] = {
        make: () => {
          let R = S.makeRoom(ROOM_SPEC);
          R = OW.dress(R, LV.look);
          if (CAST) R = OW.toFloor(R, OW.castShadows(R, LV.blocks.map(sp => buildBlock(R, sp, 0)), LV.look.finish));   // 影子只跟擺法有關：進房間算一次
          return R;
        },
        def: () => LV.rf.map(d => Object.assign({ id: d.id, type: d.make ? tp(d.id) : d.type, opt: JSON.parse(JSON.stringify(d.opt || {})) }, d.decals ? { decals: d.decals } : {}))
          .concat(LV.blocks.map(spec => Object.assign({ id: spec.id, type: tp(spec.id), opt: {} }, spec.on ? { parent: spec.on } : {}))),
        key: k + 'Layout', label: LV.tip || k, light: R => OW.light(R, LV.look), bg: LV.bg, lv: LV
      };
    });
    return {
      special,
      install: W => { cat.forEach(c => { if (!W.CAT.some(x => x.type === c.type)) W.CAT.push(c); }); Object.assign(W.BLK, blk); },
      initial: lv => { const k = keyOf(lv || 1); return { type: k, nid: 100, parcels: [], items: special[k].def(), people: [] }; }
    };
  }

  function home(opts) {
    opts = opts || {};
    const FAST = !!opts.fast;   // 積木同一個樣子第二次起貼點陣圖（要 DOM）；配 os_room_live 時不用，那邊自己快取
    const T0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const nowS = opts.now || (() => ((typeof performance !== 'undefined' ? performance.now() : Date.now()) - T0) / 1000);
    // 動作做完要接下一段的那幾件事：等這一格畫完才做（畫到一半改資料，同一格前後會對不上）
    let queue = [];
    const later = fn => { queue.push(fn); };
    const flush = () => { while (queue.length) { const q = queue; queue = []; q.forEach(fn => fn()); } };
    const changed = why => { if (opts.onChange) opts.onChange(why); };
    // settleAct 要當場接完下一段（工作台那份是收起 setTimeout，這裡是 chain＋flush）；門出去走完交給呼叫端（opts.travel）
    const chainNow = tt => { chain(tt); flush(); };
    const travel = typeof opts.travel === 'function' ? opts.travel : null;
    const listOnly = () => { };
    const save = () => changed('save');
    const render = () => changed('render');
    const hint = code => { if (opts.onHint) opts.onHint(code); };
    const need = who => { if (opts.need) opts.need(who); };
    const whoName = id => opts.nameOf ? opts.nameOf(id) : id;
    let sel = null, pending = null;

    // ── 家具目錄：每種家具能擺哪（kind：corner 靠角／wall 靠牆／free 地上任一點／child 跟著 parent）、能做的事（acts）、選項（opts）
    const CAT = [
      { type: 'singleBed', name: '單人床', kind: 'corner', acts: [['lie', '躺床'], ['bedtime', '換睡衣就寢'], ['bedClothed', '直接睡'], ['wakeBed', '起床摺被'], ['wakeLazy', '賴床不摺被'], ['bedPhone', '床上滑手機']] },
      { type: 'doubleBed', name: '雙人床', kind: 'corner', acts: [['lie', '躺床'], ['bedtime', '換睡衣就寢'], ['bedClothed', '直接睡'], ['wakeBed', '起床摺被'], ['wakeLazy', '賴床不摺被']] },
      { type: 'nightstand', name: '床頭矮櫃＋檯燈', kind: 'child', parent: 'singleBed', max: 1 },
      { type: 'desk', name: '書桌', kind: 'corner' },
      { type: 'deskChair', name: '書桌椅子', kind: 'child', parent: 'desk', max: 1, slot: 'chair', acts: [['write', '寫手帳'], ['phone', '滑手機']] },
      { type: 'gamingChair', name: '電競椅', kind: 'child', parent: 'desk', max: 1, slot: 'chair', acts: [['sit', '坐下']] },
      { type: 'bookshelf', name: '桌上書架', kind: 'child', parent: 'desk', max: 1 },
      { type: 'deskPC', name: '電腦組（螢幕＋主機）', kind: 'child', parent: 'desk', max: 1, opts: [['on', '開機', false]], acts: [['game', '打電動']] },
      { type: 'wardrobe', name: '衣櫃', kind: 'wall', acts: [['dress', '換衣服']] },
      { type: 'bigBookcase', name: '落地大書櫃', kind: 'wall', acts: [['read', '抽書來看']] },
      { type: 'kitchenCounter', name: '廚房檯面', kind: 'wall', acts: [['cook', '煮東西'], ['chop', '做飯吃（切菜→下鍋→煮→盛盤）'], ['chopLap', '做飯端去沙發吃（習慣差）'], ['waterCup', '倒水喝'], ['brew', '泡咖啡坐著喝'], ['brewLazy', '喝完咖啡留杯子'], ['washDish', '洗碗收拾']], opts: [['oven', '爐台下放烤箱', false], ['upper', '吊櫃＋抽油煙機', true], ['appliances', '小家電', true], ['mug', '馬克杯', true]] },
      { type: 'fridge', name: '冰箱', kind: 'wall', acts: [['fridge', '開冰箱'], ['bottleSip', '拿瓶子喝水'], ['snack', '偷吃點心']] },
      { type: 'diningTable', name: '小圓餐桌', kind: 'free' },
      { type: 'diningChair', name: '餐椅', kind: 'child', parent: 'diningTable', max: 2, acts: [['sit', '坐下'], ['phone', '滑手機']] },
      { type: 'trashBin', name: '垃圾桶', kind: 'wall', acts: [['trash', '倒垃圾'], ['sweep', '掃地'], ['mop', '拖地']] },
      { type: 'islandCart', name: '中島推車', kind: 'wall' },
      { type: 'bathSink', name: '洗手台＋鏡櫃', kind: 'wall', acts: [['brush', '刷牙'], ['wash', '洗手'], ['face', '洗臉']] },
      { type: 'towelRack', name: '毛巾架', kind: 'wall', walls: ['leftWall', 'rightWall'], act: 'dry', actName: '擦手' },
      { type: 'robeHook', name: '浴袍掛勾', kind: 'wall', walls: ['back', 'leftWall', 'rightWall'], opts: [['robe', '掛著浴袍', true]], acts: [['robe', '穿／脫浴袍']] },
      { type: 'toilet', name: '馬桶', kind: 'wall', walls: ['leftWall', 'rightWall'], acts: [['toilet', '上廁所'], ['toiletLazy', '上廁所不沖水（習慣差）']] },
      { type: 'bathtub', name: '浴缸（兼淋浴）', kind: 'wall', walls: ['back'], acts: [['soak', '泡澡'], ['shower', '淋浴（完擦頭髮）'], ['showerBlow', '淋浴完吹頭髮'], ['showerLazy', '淋浴完頭髮濕著就走（習慣差）']] },
      { type: 'bathMat', name: '踏墊', kind: 'child', parent: 'bathtub', max: 1 },
      { type: 'sofa', name: '雙人沙發', kind: 'wall', walls: ['leftWall', 'rightWall'], acts: [['sit', '坐下'], ['nap', '沙發小睡'], ['phone', '滑手機']] },
      { type: 'tvStand', name: '電視櫃＋電視', kind: 'wall', acts: [['tv', '看電視']] },
      { type: 'coffeeTable', name: '茶几', kind: 'free', turn: 90 },
      { type: 'livingRug', name: '地毯', kind: 'free', turn: 0 },
      { type: 'shoeCabinet', name: '鞋櫃', kind: 'wall', opts: [['open', '櫃門打開', false]], acts: [['shoes', '換鞋']] },
      { type: 'coatRack', name: '玄關掛架', kind: 'free' },
      { type: 'floorLamp', name: '落地燈', kind: 'free', opts: [['on', '開燈', false]], acts: [['lamp', '開關燈']] },
      { type: 'pottedPlant', name: '盆栽', kind: 'free' },
      { type: 'dryingRack', name: '晾衣架', kind: 'free', turn: 25, opts: [['clothes', '掛著衣服', true]], acts: [['hang', '晾衣服']] },
      { type: 'laundryBasket', name: '洗衣籃', kind: 'free', turn: 0, opts: [['clothes', '裝著衣服', true]] },
      { type: 'wallArt', name: '掛畫', kind: 'wall', hang: true, walls: ['back', 'leftWall', 'rightWall'] },
      { type: 'wallPoster', name: '海報', kind: 'wall', hang: true, walls: ['back', 'leftWall', 'rightWall'] },
      { type: 'wallShelf', name: '牆架', kind: 'wall', hang: true, walls: ['back', 'leftWall', 'rightWall'] }
    ];
    // ── 積木家具（os_room_blocks.js）：有門的多一個「開門」；站位＝離鏡頭近的那扇門把手前面、往門的活動邊讓開（門往門軸那邊轉開，掃不到人）
    //   reach：開房門用哪隻手（人面向牆時門軸在右＝右手）；拉門、抽屜不指定，照舊挑離把手近的拳頭
    const BF = window.BLOCK_FURNITURE, BLK = {};
    const BLOCK_DOOR = { open: 0.45, close: 2.75, len: 4.2 };
    function blockItem(room, spec, opt) {
      const it = BF.build(room, spec, Object.assign({}, opt, { fast: FAST, splitDoors: true }));
      it.size = { w: +spec.w, l: +spec.d, h: +spec.h };
      const H0 = BF.handlesAt(room, spec, Object.assign({}, opt, { open: 0 })), names = Object.keys(H0);
      if (names.length) {
        const F = it.frame, o0 = F.at(0, 0, 0), a1 = F.at(1, 0, 0), n1 = F.at(0, 1, 0);
        const A = [a1[0] - o0[0], a1[2] - o0[2]], N = [n1[0] - o0[0], n1[2] - o0[2]], AA = A[0] * A[0] + A[1] * A[1];
        const slide = nm => !!(spec.doors[nm] && spec.doors[nm].slide);
        const nm = names.slice().sort((x, y) => (slide(x) - slide(y)) || (room.project(H0[y][0], H0[y][1], H0[y][2])[1] - room.project(H0[x][0], H0[x][1], H0[x][2])[1]))[0];
        const uOf = w => ((w[0] - o0[0]) * A[0] + (w[2] - o0[2]) * A[1]) / AA, h = H0[nm], hu = uOf(h);
        const H1 = BF.handlesAt(room, spec, Object.assign({}, opt, { open: { [nm]: 0.3 } })), du = uOf(H1[nm]) - hu;
        const side = Math.abs(du) > 1e-3 ? (du < 0 ? 1 : -1) : (hu > +spec.w / 2 ? 1 : -1);
        const sp = F.at(hu + side * 0.14, +spec.d + 0.2, 0), qs = room.project(sp[0], 0, sp[2]), qh = room.project(h[0], h[1], h[2]);
        it.spots = { use: { x: sp[0], z: sp[2], view: 'side', mirror: qh[0] > qs[0], door: nm } };
        if (Math.abs(du) > 1e-3) it.spots.use.reach = Math.sign(du) * (A[0] * -N[1] + A[1] * N[0]) > 0 ? 'right' : 'left';
      }
      return it;
    }
    const blockDoorAt = (a, at, spec) => BF.doorSeg([{ t: BLOCK_DOOR.open, door: a.door || '', to: 1 }, { t: BLOCK_DOOR.close, door: a.door || '', to: 0 }], at, BF.doorNames(spec));
    (window.BLOCK_SAMPLES || []).forEach(spec => {
      const type = 'block:' + spec.name;
      BLK[type] = (room, opt) => blockItem(room, spec, opt || {});
      CAT.push({ type, name: '積木・' + spec.name, kind: 'wall', block: spec, acts: BF.doorNames(spec).length ? [['blockDoor', '開門']] : [] });
    });
    const doorSpec = (room, opt) => BF.roomDoorSpec(room, Object.assign({}, opt || {}, { main: !!(opt && opt.to === 'outside'), glass: !!((opt && opt.to === 'balcony') || (room && room.balcony)) }));
    BLK.roomDoor = (room, opt) => {
      const spec = doorSpec(room, opt), it = blockItem(room, spec, opt || {}), u = it.spots && it.spots.use;
      if (spec.passU != null && u) {
        const sp = it.frame.at(spec.passU, +spec.d + 0.2, 0), h1 = BF.handlesAt(room, spec, Object.assign({}, opt || {}, { open: 1 }))[u.door];
        const qs = room.project(sp[0], 0, sp[2]), qh = h1 && room.project(h1[0], h1[1], h1[2]);
        Object.assign(u, { x: sp[0], z: sp[2] }); if (qh) u.mirror = qh[0] > qs[0];
      }
      return it;
    };
    CAT.push({ type: 'roomDoor', name: '房門', kind: 'wall', walls: ['back', 'leftWall', 'rightWall'], block: BF.roomDoorSpec(null, {}), opts: [['open', '門開著', false]], acts: [['blockDoor', '開門'], ['doorOut', '從這扇門出去'], ['doorIn', '從這扇門進來']] });
    BLK.washer = (room, opt) => {
      const it = blockItem(room, RF.washerSpec(opt || {}), opt || {}), u = it.spots && it.spots.use;
      if (u) { const F = it.frame, D = room.dims, o0 = F.at(0, 0, 0), a1 = F.at(1, 0, 0), n1 = F.at(0, 1, 0), A = [a1[0] - o0[0], a1[2] - o0[2]], N = [n1[0] - o0[0], n1[2] - o0[2]];
        const side = Math.sign((u.x - o0[0]) * A[0] + (u.z - o0[2]) * A[1] - 0.22) || 1, m = 0.12;
        const at = k => ({ x: u.x + A[0] * k * side - N[0] * 0.06, z: u.z + A[1] * k * side - N[1] * 0.06 }), ok = q => q.x > D.iL + m && q.x < D.iR - m && q.z > D.iF + m && q.z < D.iB - m;
        it.spots.load = Object.assign({}, u, [0.1, 0.05].map(at).find(ok) || at(0)); }
      return it;
    };
    CAT.push({ type: 'washer', name: '洗衣機', kind: 'wall', walls: ['back', 'leftWall', 'rightWall'], block: RF.washerSpec({}), opts: [['open', '門開著', false], ['clothes', '裡面有衣服', true], ['running', '洗衣中', false]], acts: [['blockDoor', '開門'], ['laundry', '洗衣服']] });
    // ── 進出房門：出去＝走到把手旁拉開門 → 走到門口正中 → 穿過門洞走到牆外、淡掉 → 門自己關上（人記成 p.out）
    //   進來＝門先被推開 → 從牆外走進來 → 走到把手旁把門推回去。門口地墊（ob.trip）沒有門板，照前牆那條線走、不開關門。
    const TRIP = { in: 0.32, out: 0.05, fade: 0.24 };
    function doorPlan(it, kind) {
      const ob = OBJS[it.id], S = ob && ob.spots && ob.spots.use; if (!S || !ob.frame) return null;
      const spec = ob.trip ? { w: ob.tripW, h: 1.2 } : doorSpec(R, it.opt), F = ob.tripFrame || ob.frame, W = +spec.w, PU = spec.passU != null ? +spec.passU : W / 2, TR = ob.trip || TRIP;
      const pt = (u, v) => { const w = F.at(u, v, 0); return { x: w[0], z: w[2] }; };
      const I = pt(PU, TR.in), O = pt(PU, -TR.out), s = { x: S.x, z: S.z }, d = (a, b) => Math.hypot(b.x - a.x, b.z - a.z) / SPEED;
      let legs, evs, len;
      if (kind === 'doorOut') { const t1 = ob.trip ? 0.05 : 1.25, tI = t1 + d(s, I), tO = tI + d(I, O); legs = [{ a: s, b: I, t0: t1, t1: tI }, { a: I, b: O, t0: tI, t1: tO }]; evs = [{ t: 0.45, door: S.door, to: 1 }, { t: tO + 0.35, door: S.door, to: 0 }]; len = tO + 1.4; }
      else { const t1 = ob.trip ? 0.05 : 0.75, tI = t1 + d(O, I), tS = tI + d(I, s); legs = [{ a: O, b: I, t0: t1, t1: tI }, { a: I, b: s, t0: tI, t1: tS }]; evs = [{ t: 0.1, door: S.door, to: 1 }, { t: tS + 0.6, door: S.door, to: 0 }]; len = tS + 1.8; }
      if (ob.trip) { evs = []; len = legs[1].t1 + 0.3; }
      return { S: s, I, O, legs, evs, len, door: S.door, mirror: S.mirror, hand: kind === 'doorOut' ? 1 : 0, W, H: +spec.h - 0.06 };
    }
    function doorTripAt(a, at, spec) {
      const P = a.plan, sg = BF.doorSeg(P.evs, at, BF.doorNames(spec));
      let pos = P.legs[0].a, dir = null;
      for (const L of P.legs) if (at >= L.t0) { const u = Math.min(1, (at - L.t0) / Math.max(1e-6, L.t1 - L.t0)); pos = { x: L.a.x + (L.b.x - L.a.x) * u, z: L.a.z + (L.b.z - L.a.z) * u }; if (u < 1) dir = { dx: L.b.x - L.a.x, dz: L.b.z - L.a.z }; }
      return { open: sg.open, hand: sg.hand && sg.hand.to === P.hand ? sg.hand : null, pos, dir };
    }
    const DOOR_TO = [['', '還沒接'], ['bathroom', '浴室'], ['living', '客廳'], ['standard', '臥室'], ['balcony', '陽台'], ['entry', '玄關'], ['outside', '外面（大門）']];
    function coatSpot(R,objs,door,pair) {
      const sofa=pair.coat.sofa && st.items.find(i=>i.type==='sofa');
      const slot=pair.slot || 0;
      if (sofa) {
        const ob=objs[sofa.id], seats=ob.spots.seats, s=seats[slot%seats.length];
        const [x,y,z]=s.seat, side=Math.sign(s.stand.x-x);
        return {fid:sofa.id,x:x+side*.015,z:z+.035*(Math.floor(slot/2)%3),y:y+.185,
          stand:{x:s.stand.x+side*.1,z:s.stand.z},sofa:true,angle:side*32,flat:.68};
      }
      const rack=st.items.find(i=>i.type==='coatRack'), u=objs[door].spots.use, D=R.dims;
      const side=slot%2?1:-1;
      const hook=rack?objs[rack.id].spots.hook:{x:u.x+side*Math.min(.94,(D.iR-D.iL)/2-.17),z:objs[door].trip?D.iF+.21:u.z-.12};
      const sign=hook.x>0?-1:1, offset=[0,-.134,.134][(rack?slot:Math.floor(slot/2))%3];
      return {fid:rack?rack.id:door,x:hook.x+offset,y:.58,z:hook.z-.02,stand:{x:hook.x+offset+sign*.346,z:hook.z},
        post:rack?null:hook,angle:0,flat:1};
    }
    function coatWalk(p) {
      const e=p.threshold, spot=coatSpot(R,OBJS,e.fid,e.pair);
      const kind=spot.sofa?(e.out?'fetchCoat':'tossCoat'):(e.out?'wearCoat':'hangCoat');
      e.coatStop=spot;
      walkTo(p,spot.stand,{fid:spot.fid,kind},true);
    }
    function coatOff(p,t) {
      const e=p.threshold;
      if (!e) return !!(st.shoePairs?.[p.who]?.coat || p.coatOff);
      if (!e.coatStop) return false;
      return p.act?RF.coatPose(p.act.kind,actT(p,t)).off:e.out;
    }
    function indoorFrame(p,c,opts) {
      return RF.coatLayer(c,!!st.shoePairs?.[p.who]?.coat,()=>c.frame(opts));
    }
    function coatTarget(R,s) {
      const [x,y]=R.project(s.x,s.y,s.z);
      return {x,y,scale:(R.project(s.x,0,s.z)[1]-R.project(s.x,1.1475,s.z)[1])/385,angle:s.angle,flat:s.flat};
    }
    function coatFloor(R,objs,t) {
      const pairs=st.shoePairs;
      if (!pairs) return;
      const door=st.items.find(i=>i.opt.to==='outside' && (i.type==='dormExit'||i.type==='roomDoor'));
      if (!door) return;
      const moving=new Set();
      function place(who,pair,s,parked) {
        if (s.post) {
          const key='entry:hook'+(s.post.x>0?'R':'L');
          if (!objs[key]) objs[key]={...RF.coatRack(R,{at:s.post}),key:key+'|'+st.type+'|'+R.personH+'|'+s.post.x+'|'+s.post.z};
        }
        if (!parked || !chars[who]) return;
        const g=coatTarget(R,s), art=RF.coatArt(chars[who],pair.coat);
        const key=['coat',st.type,pair.coat.id,pair.coat.color,g.x,g.y,g.scale,g.angle].join('|');
        objs['entry:coat:'+who]={key,svg:RF.coatPiece(art,g.x,g.y,g.scale,g.angle,g.flat),
          depth:(s.sofa?objs[s.fid].depth:camD(R,s.x,s.z))-.02,footprint:[]};
      }
      for (const p of st.people) {
        const e=p.threshold;
        if (!e?.pair.coat) continue;
        moving.add(String(p.who));
        if (e.coatStop) place(p.who,e.pair,e.coatStop,p.act?RF.coatPose(p.act.kind,actT(p,t)).parked:e.out);
      }
      for (const [who,pair] of Object.entries(pairs)) {
        if (!pair.coat || moving.has(who)) continue;
        place(who,pair,coatSpot(R,objs,door.id,pair),true);
      }
    }
    function coatPerson(R,p,c,at) {
      const e=p.threshold,s=e.coatStop,g=coatTarget(R,s), a=p.act;
      const foot=R.project(p.x,0,p.z), mirror=g.x>foot[0], view='side';
      const box=c.box({motion:'idle',view}), k=(foot[1]-R.project(p.x,1.1475,p.z)[1])/(box.h-16);
      const goal={x:box.x+box.w/2+(g.x-foot[0])/(mirror?-k:k),y:box.y+box.h-8+(g.y-foot[1])/k,
        scale:g.scale/k,angle:mirror?-g.angle:g.angle,flat:g.flat,toss:a.kind==='tossCoat'};
      const motion=RF.installAction(c,a.kind,{}), pose=RF.coatPose(a.kind,at);
      const inner=RF.coatHand(strip(c.frame({motion,view,t:at})),RF.coatArt(c,e.pair.coat),pose,goal);
      return RF.personStanding(R,p.x,p.z,{inner,box,mirror});
    }
    const entryActs = [['returnHome','回家排鞋'],['kickHome','回家踢鞋'],['goOutside','穿鞋出門']];
    function entryStart(p,it,kind) {
      if (!entryActs.some(v=>v[0]===kind)) return false;
      if (it.opt.to!=='outside' || p.threshold) return true;
      const pairs=st.shoePairs || (st.shoePairs={}), out=kind==='goOutside';
      const old=p.departPair || pairs[p.who], cab=st.items.find(i=>i.type==='shoeCabinet');
      delete p.departPair;
      const pair=old || {slot:0, loose:kind==='kickHome', color:shoeCols(chars[p.who]).own || ["#8a6a52","#d8c3a0"]};
      if (!old) {
        const used=Object.values(pairs).map(s=>s.slot);
        while (used.includes(pair.slot)) pair.slot++;
      }
      if (!out && !p.outfit && !pair.coat) {
        const coat=RF.coatOf(chars[p.who],pair.loose && st.items.some(i=>i.type==='sofa'));
        if (coat) pair.coat=coat;
      }
      const useCab=cab && !pair.loose && (!out || !old || old.stored);
      p.threshold={fid:it.id, out, pair, cabinet:useCab && cab.id};
      p.shoes=out?'slide':null;
      if (out && pair.coat && RF.coatOf(chars[p.who])) coatWalk(p);
      else if (out) entryChange(p);
      else doAct(p,it,'doorIn');
      return true;
    }
    function entryChange(p, next) {
      const e=p.threshold, cab=st.items.find(i=>i.id===e.cabinet);
      if (cab) { doAct(p,cab,'shoes'); return; }
      const kind=next || (e.out ? e.pair.loose?'findShoes':'wearShoes' : e.pair.loose?'kickShoes':'lineShoes');
      const pos=entryPosition(OBJS[e.fid],e.pair.slot);
      walkTo(p,pos,{fid:e.fid,kind,dir:e.out?'out':'in',mirror:pos.side>0});
    }
    function entryNext(p,a) {
      const e=p.threshold;
      if (!e || a.kind==='doorOut') return false;
      const coat=RF.ACTIONS[a.kind]?.coat;
      if (!coat && !['doorIn','shoes','findShoes','wearShoes','kickShoes','lineShoes'].includes(a.kind)) return false;
      a.chained=true;
      later(()=>{
        if (p.act!==a) return;
        stopPerson(p);
        if (coat && e.out) { delete e.coatStop; entryChange(p); }
        else if (a.kind==='doorIn') entryChange(p);
        else if (a.kind==='findShoes') { e.pair.loose=false; entryChange(p,'wearShoes'); }
        else {
          if (!coat && !e.out && e.pair.coat) { p.shoes='slide'; coatWalk(p); listOnly(); save(); return; }
          delete p.threshold;
          p.shoes=e.out?null:'slide';
          if (e.out) {
            delete st.shoePairs[p.who];
            doAct(p,st.items.find(i=>i.id===e.fid),'doorOut');
          } else {
            e.pair.stored=!!e.cabinet;
            st.shoePairs[p.who]=e.pair;
            if (st.type==='entry') homeNext(p,'door');
            else if (p.inside) { walkTo(p,p.inside,null); if (coat && p.walk) p.walk.fromRack=true; }
          }
        }
        listOnly(); save();
      },0);
      return true;
    }
    function entryPosition(ob,slot) {
      const u=ob.spots.use, side=slot%2?1:-1;
      return {x:u.x+side*(.15+.22*Math.floor(slot/2)),z:u.z,side};
    }
    let parkedShoes;
    function entryFloor(R,objs,t) {
      if (!st.shoePairs) return;
      const it=st.items.find(i=>i.opt.to==='outside' && (i.type==='dormExit'||i.type==='roomDoor'));
      const ob=it && objs[it.id]; if (!ob) return;
      const moving=st.people.filter(p=>p.threshold);
      if (!moving.length && !Object.keys(st.shoePairs).length) return;
      const key=moving.length ? null : 'shoes|'+st.type+'|'+JSON.stringify([ob.spots.use,st.shoePairs]);
      if (key && parkedShoes && parkedShoes.R===R && parkedShoes.key===key) {
        objs['entry:pairs']={...parkedShoes.ob}; return;
      }
      let g='';
      const draw=(pair,u,kind)=>{
        if (pair.stored || (kind==='lineShoes' && u<RF.ACTIONS.lineShoes.carry[0][1]) || (kind==='wearShoes' && u>=RF.ACTIONS.wearShoes.carry[1][0])) return;
        const pos=entryPosition(ob,pair.slot);
        for (const i of [0,1]) {
          const k=kind==='kickShoes'?Math.min(1,(u-(i ? .64 : .33))/.26):1;
          if (k<0) continue;
          const scatter=pair.loose?(kind==='findShoes'?Math.min(1,Math.max(0,(.93-u)/.26)):1):0;
          const dx=.2+(i?1:-1)*(.05+.053*scatter), dz=-.14+(i ? .13 : -.045)*scatter;
          const x=pos.x+pos.side*dx*k,z=pos.z+dz*k;
          g+=RF.entryShoe(R,x,z,.022+.1*Math.sin(Math.PI*k),-Math.PI/2+scatter*(i?1.12:-.68),pair.color);
        }
      };
      const busy=new Set();
      for (const p of moving) {
        const e=p.threshold;
        busy.add(String(p.who));
        const a=p.act;
        if (e.cabinet || !e.out && (!a || a.kind==='doorIn')) continue;
        draw(e.pair,a?actT(p,t)/actLen(a.kind,a):0,a && a.kind);
      }
      for (const [id,pair] of Object.entries(st.shoePairs)) if (!busy.has(id)) draw(pair,1,'');
      if (!g) return;
      objs['entry:pairs']={key,svg:'<g class="rf-entry-pairs">'+g+'</g>',flat:true,depth:998,footprint:[]};
      if (key) parkedShoes={R,key,ob:objs['entry:pairs']};
    }
    // 從大門進來＝回家：還沒換拖鞋就先換鞋，再從通往客廳那扇門走過去；每段都是現成動作，做完自己接下一段（act.home）
    function homeNext(p, step) {
      const cab = st.items.find(i => i.type === 'shoeCabinet'), toLiving = st.items.find(i => i.type === 'roomDoor' && i.opt.to === 'living');
      if (step === 'shoes' && cab && !p.shoes) doAct(p, cab, 'shoes');
      else if (toLiving) doAct(p, toLiving, 'doorOut');
      else return;
      const th = (p.walk && p.walk.then) || p.act; if (th) th.home = true;
    }
    // ── 多房間：從接了「通往」的門出去 → 換到那間 → 從那間通回來的門走進來（沒有就接一扇沒接的、再沒有就找空牆自動擺一扇）
    //   人只活在一間：走過去＝從這間的人拿掉、放進那間。
    const roomKind = t => SPECIAL[t] ? t : 'standard';
    const typeOfKind = k => SPECIAL[k] ? k : (layoutKey(st.type) === 'roomLayout' ? st.type : (st.roomLayout && st.roomLayout.type) || 'standard');
    const goesElsewhere = it => !!(it.opt.to && it.opt.to !== 'outside' && layoutKey(typeOfKind(it.opt.to)) !== layoutKey(st.type));
    function goThrough(p, door) {
      const fromKind = roomKind(st.type), to = door.opt.to === 'dormPick' ? (p.dest || 'dormRoom1') : typeOfKind(door.opt.to);
      st.people = st.people.filter(q => q !== p); p.act = null; p.walk = null; p.out = null;
      switchTo(to); drawRoom();
      const isDoor = i => i.type === 'roomDoor' || i.type === 'dormExit', backTo = i => i.opt.to === fromKind || (i.opt.to === 'dormPick' && /^dormRoom/.test(fromKind));
      let back = st.items.find(i => isDoor(i) && backTo(i)) || st.items.find(i => i.type === 'roomDoor' && !i.opt.to);
      if (back) { if (!backTo(back)) back.opt.to = fromKind; }
      else { back = { id: st.nid++, type: 'roomDoor', opt: Object.assign(freeDoorSpot(fromKind), { to: fromKind }) }; st.items.push(back); }
      if (st.items.some(i => i.id === p.id) || st.people.some(q => q.id === p.id)) p.id = st.nid++;
      p.out = { fid: back.id }; st.people.push(p);
      render(); doAct(p, back, 'doorIn');
    }
    function freeDoorSpot(to) {
      const D = R.dims, W = +doorSpec(R, { to }).w, CLR = 0.8, PAD = 0.05;
      const boxes = Object.values(OBJS).filter(o => !o.flat && o._foot && o._foot.length).map(o => { const xs = o._foot.map(q => q.x), zs = o._foot.map(q => q.z); return [Math.min(...xs) - PAD, Math.max(...xs) + PAD, Math.min(...zs) - PAD, Math.max(...zs) + PAD]; });
      const free = (x0, x1, z0, z1) => !boxes.some(b => b[0] < x1 && b[1] > x0 && b[2] < z1 && b[3] > z0);
      const walls = R.balcony ? ['leftWall', 'rightWall'] : ['back', 'leftWall', 'rightWall'];
      for (const place of walls) {
        const len = place === 'back' ? D.iR - D.iL : D.iB - D.iF, dflt = +doorSpec(R, { place, to }).along;
        const ok = [];
        for (let a = 0.02; a <= len - W - 0.02 + 1e-6; a += 0.05) {
          const r = place === 'back' ? [D.iL + a, D.iL + a + W, D.iB - CLR, D.iB] : place === 'leftWall' ? [D.iL, D.iL + CLR, D.iB - a - W, D.iB - a] : [D.iR - CLR, D.iR, D.iB - a - W, D.iB - a];
          if (free(...r)) ok.push(+a.toFixed(2));
        }
        if (ok.length) { ok.sort((x, y) => Math.abs(x - dflt) - Math.abs(y - dflt)); return { place, along: ok[0] }; }
      }
      return { place: walls[0] };
    }
    const rf = type => RF[type] || BLK[type];
    let handDoors = [];
    const reachFist = (u, mirror) => u && u.reach ? ((u.reach === 'left') !== !!mirror ? 'fist-left' : 'fist-right') : null;
    const catOf = t => CAT.find(c => c.type === t);
    const actsOf = c => c.acts || (c.act ? [[c.act, c.actName]] : []);
    const AIDS = { hangCoat:'hangCoat', wearCoat:'wearCoat', tossCoat:'tossCoat', fetchCoat:'fetchCoat', lineShoes:'lineShoes', kickShoes:'kickShoes', findShoes:'findShoes', wearShoes:'wearShoes', alarmOff:'alarmOff', foldQuilt:'foldQuilt', remoteGet: 'remoteGet', remoteBack: 'remoteBack', blockDoor: 'blockDoor', doorOut: 'doorOut', doorIn: 'doorIn', fridge: 'openFridge', snack: 'eatSnack', cook: 'cookStir', chop: 'chopVeg', toPot: 'toPot', plate: 'plateUp', eat: 'eatMeal', eatLap: 'eatMeal', waterCup: 'pourWater', dispenser: 'fillCup', bottleSip: 'fridgeSip', brew: 'takeCoffee', brewLazy: 'takeCoffee', coffeeSeat: 'sipCoffee', dishDrop: 'dropDish', cupWash: 'rinseCup', getCups: 'dropDish', mealUp: 'sitChair', washDish: 'washDishes', sit: 'sitChair', brush: 'brushTeeth', wash: 'washHands', face: 'washFace', dry: 'dryHands', dryHair: 'dryHair', blow: 'blowDry', showerBlow: 'takeShower', showerLazy: 'takeShower', tv: 'watchTV', nap: 'napSofa', lamp: 'toggleLamp', read: 'readBook', game: 'playGame', write: 'writeDesk', phone: 'phoneDesk', bedPhone: 'bedPhone', dress: 'changeClothes', trash: 'trashOut', sweep: 'sweepFloor', mop: 'mopFloor', shoes: 'changeShoes', toilet: 'useToilet', toiletLazy: 'useToiletLazy', soak: 'soakBath', shower: 'takeShower', robe: 'robeOn', hang: 'hangClothes', laundry: 'loadWasher' };
    const BATH_DEFAULT = () => [{ id: 1, type: 'bathSink', opt: {} }, { id: 2, type: 'towelRack', opt: {} }, { id: 3, type: 'toilet', opt: {} }, { id: 4, type: 'bathtub', opt: {} }, { id: 5, type: 'bathMat', parent: 4, opt: {} }, { id: 6, type: 'trashBin', opt: { place: 'rightWall', along: 1.3 } }, { id: 7, type: 'robeHook', opt: {} }];
    const bathRoom = () => RF.dressBathroom(S.makeRoom({ w: 2.8, d: 2.7, wallH: 0.68, floor: 'tile', window: false, closedFront: true }));
    const LIVING_DEFAULT = () => { const D = livingRoom().dims; return [{ id: 1, type: 'livingRug', opt: {} }, { id: 2, type: 'sofa', opt: {} }, { id: 3, type: 'tvStand', opt: {} }, { id: 4, type: 'coffeeTable', opt: {} }, { id: 5, type: 'roomDoor', opt: { place: 'rightWall', along: +(D.iB - D.iF - 0.7 - 0.1).toFixed(2), to: 'entry' } }, { id: 6, type: 'floorLamp', opt: {} }, { id: 7, type: 'pottedPlant', opt: {} }]; };
    const livingRoom = () => S.makeRoom({ w: 3.0, d: 2.8, wallH: 0.68, closedFront: true });
    const entryRoom = () => S.makeRoom({ w: 1.8, d: 1.6, wallH: 0.68, floor: 'tile', window: false, closedFront: true });
    const ENTRY_DEFAULT = () => { const D = entryRoom().dims; return [{ id: 1, type: 'roomDoor', opt: { place: 'back', along: +((D.iR - D.iL - 0.7) / 2).toFixed(2), to: 'outside' } }, { id: 2, type: 'shoeCabinet', opt: { place: 'rightWall' } }, { id: 3, type: 'roomDoor', opt: { place: 'leftWall', to: 'living' } }]; };
    const BALCONY_DOOR = () => ({ type: 'roomDoor', opt: { place: 'leftWall', along: 0.12, to: 'living' } });
    const BALCONY_DEFAULT = () => [{ id: 1, type: 'pottedPlant', opt: { at: { x: -0.6, z: 1.08 } } }, { id: 2, type: 'dryingRack', opt: {} }, { id: 3, type: 'washer', opt: { place: 'back', along: 2.38 } }, Object.assign({ id: 4 }, BALCONY_DOOR()), { id: 5, type: 'laundryBasket', opt: {} }];
    const balconyRoom = () => RF.dressBalcony(S.makeRoom({ w: 3.2, d: 1.4, wallH: 0.68, window: false, closedFront: true }), { glass: false });
    const SPECIAL = { bathroom: { make: bathRoom, def: BATH_DEFAULT, key: 'bathLayout', label: '浴室（2.8×2.7 磁磚）', top: 0.18 }, living: { make: livingRoom, def: LIVING_DEFAULT, key: 'livingLayout', label: '客廳（3.0×2.8）', top: 0.16 }, balcony: { make: balconyRoom, def: BALCONY_DEFAULT, key: 'balconyLayout', label: '陽台（3.2×1.4 欄杆）' }, entry: { make: entryRoom, def: ENTRY_DEFAULT, key: 'entryLayout', label: '玄關（1.8×1.6 大門）' } };
    const layoutKey = t => SPECIAL[t] ? SPECIAL[t].key : 'roomLayout';
    AIDS.bench = 'sitBench';   // 長凳、坐地上（辦公室小樣那套正面坐）
    // 宿舍：房型整組換成 DORM_HOME 那幾間（擺法各自存一份）
    const DORM = opts.dorm || null;
    if (DORM) { Object.keys(SPECIAL).forEach(k => delete SPECIAL[k]); Object.assign(SPECIAL, DORM.special); DORM.install({ CAT, BLK, DOOR_TO }); }
    // 辦公室三級、練習室：房型整組換成辦公室那幾間（opts.office＝1／2／3／'rehearsal'＝先看哪間）
    const OFFICE = opts.office ? officeHome() : null;
    if (OFFICE) { Object.keys(SPECIAL).forEach(k => delete SPECIAL[k]); Object.assign(SPECIAL, OFFICE.special); OFFICE.install({ CAT, BLK }); }
    // 宿舍客廳通寢室那扇門：先決定去哪間（p.dest）再走
    function dormPick(p, it) {
      const rooms = DORM.roomList(st, whoName), go = key => { p.dest = key; p._picked = true; doAct(p, it, 'doorOut'); p._picked = false; };
      if (opts.pickRoom) return opts.pickRoom(p, it, rooms, go);
      const k = p.dest || (rooms[0] && rooms[0].key); if (k) go(k);
    }
    const defaultState = () => (OFFICE && OFFICE.initial(opts.office)) || (DORM && DORM.initial()) || {
      type: 'standard', nid: 6, parcels: [],
      items: [{ id: 1, type: 'singleBed', opt: { place: 'backLeft' } }, { id: 2, type: 'nightstand', parent: 1, opt: {} }, { id: 3, type: 'desk', opt: { place: 'backRight' } }, { id: 4, type: 'deskChair', parent: 3, opt: {} }, { id: 5, type: 'wardrobe', opt: { place: 'rightWall' } }],
      people: []
    };
    let st = opts.state || defaultState();
    // 舊的陽台擺法沒有門（落地窗畫在底圖上）：補一扇在原本那個位置
    [st.type === 'balcony' ? st : null, st.balconyLayout].forEach(L => {
      if (!L || !L.items || L.items.some(i => i.type === 'roomDoor')) return;
      const id = Math.max(8, L.nid || 0, ...L.items.map(i => i.id + 1)); L.items.push(Object.assign({ id }, BALCONY_DOOR())); L.nid = id + 1;
    });
    // 存檔時正在走路的人：直接當作走到了、開始做那件事
    st.people.forEach(p => landWalk(p, 0));
    const chars = opts.chars || {}, seatYs = {};
    // 屁股高度：衣櫥側面坐姿那格的椅子圖 y（每個角色量一次）
    const strip = s => s.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
    function seatYOf(c) { const k = c.spec.id || 'x'; if (seatYs[k] == null) { const m = c.frame({ motion: 'sitSide', view: 'side', t: 2 }).match(/data-mochi="chair"><image[^>]*? y="([-\d.]+)"/); seatYs[k] = m ? +m[1] + 715 * 0.2 : null; } return seatYs[k]; }

    // ── 這一格每件家具長怎樣：家具照擺法生；有人在用的照動作那一刻改選項（開門、鍋裡的菜、電視開著、遙控器被拿走…）
    //   躺床、小睡、泡澡的人交給那件家具自己畫（夾在被子、浴缸的層裡）。
    function room() { return SPECIAL[st.type] ? SPECIAL[st.type].make() : S.makeRoom(Object.assign({}, S.specFor(st.type), { closedFront: true })); }
    function build(R, t, staticOnly) {
      const objs = {}, acting = {};
      st.people.forEach(p=>{
        const w=p.walk;
        if (w && w.then && w.then.night && w.then.kind==='lie' && (t-w.t0)*SPEED>=w.len) {
          landWalk(p,w.t0+w.len/SPEED);
          later(()=>{listOnly();save();},0);
        }
      });
      st.people.forEach(p => { if (p.act && chars[p.who]) acting[p.act.fid] = p; });
      const tvP = st.people.filter(p => p.act && p.act.kind === 'tv' && chars[p.who]).map(p => [p, RF.actionTV('watchTV', actT(p, t)).on || 0]).sort((x, y) => y[1] - x[1]).map(x => x[0])[0];
      const gameByDesk = {}, writeByDesk = {}, bedPhoneByBed = {}, platesByTable = {};
      st.people.forEach(p => { if (!p.act || p.act.kind !== 'eat' || !chars[p.who]) return; const ch = st.items.find(i => i.id === p.act.fid), e = ch && eatAt(chars[p.who], actT(p, t)); if (e && e.onTable) (platesByTable[ch.parent] = platesByTable[ch.parent] || []).push({ side: ch.opt.side === 'left' ? 'left' : 'right', fill: e.fill, t }); });
      st.people.forEach(p => { if (p.act && (p.act.kind === 'game' || p.act.kind === 'write') && chars[p.who]) { const ch = st.items.find(i => i.id === p.act.fid); if (ch && ch.parent) (p.act.kind === 'game' ? gameByDesk : writeByDesk)[ch.parent] = p; } if (p.act && p.act.kind === 'bedPhone' && chars[p.who]) bedPhoneByBed[p.act.fid] = p; });
      const liesByBed = {};
      st.people.forEach(p => { if (p.act && p.act.kind === 'lie' && chars[p.who]) (liesByBed[p.act.fid] = liesByBed[p.act.fid] || []).push(p); });
      for (const it of st.items) {
        const o = Object.assign({}, it.opt), ap = acting[it.id];
        if (it.type === 'bigBookcase' && st.people.some(q => q.walk?.then?.kind === 'read' && q.walk.then.seat && q.walk.then.fid === it.id)) o.taken = true;
        if (it.type==='singleBed' || it.type==='doubleBed') {
          const a=ap && ap.act;
          if (a && (a.kind==='alarmOff' || a.kind==='snooze')) {
            const c=chars[ap.who], sec=actT(ap,t), alarm=a.kind==='alarmOff';
            const rise=alarm ? Math.min(1,Math.max(0,(sec-.45)/.96),a.lazy?(3.2-sec)/.85:1) : Math.max(0,sec-6);
            const key=RF.installAction(c,'alarmOff',{});
            o.lying={inner:bedPerson(ap,RF.withOutfit(c,ap.outfit,()=>strip(indoorFrame(ap,c,{motion:key,view:'front',t:alarm?sec:3.19,blink:rise<.3?1:0})))),
              box:c.box({motion:'idle',view:'front'}),rise,alarm:alarm?sec:null,slot:a.slot};
          } else if (a && a.kind==='foldQuilt') {
            const u=actT(ap,t)/actLen('foldQuilt');
            if (u<.76) o.folding=u;
          } else if (!a && bedMess()[bedKey(it.id)]) o.rumpled=true;
        }
        if (it.type==='kitchenCounter' && st.drainAt===it.id) o.drain=true;
        if (ap) {
          const c = chars[ap.who], at = actT(ap, t);
          if (ap.act.kind === 'fridge' || ap.act.kind === 'snack') o.open = RF.actionDoor(AIDS[ap.act.kind], at);
          if (ap.act.kind === 'bottleSip') o.open = RF.actionDoor('fridgeSip', at);
          if (ap.act.kind === 'blockDoor') o.open = blockDoorAt(ap.act, at, catOf(it.type).block).open;
          if ((ap.act.kind === 'doorOut' || ap.act.kind === 'doorIn') && ap.act.plan) o.open = doorTripAt(ap.act, at, catOf(it.type).block).open;
          if (ap.act.kind === 'cook') o.cook = RF.actionCook('cookStir', at);
          if (ap.act.kind === 'chop') Object.assign(o, RF.actionChop('chopVeg', at));
          if (ap.act.meal) {
            if (ap.act.kind !== 'plate') o.chop = { cut: 1, knife: true, slices: false };
            if (ap.act.kind === 'cook') o.cook.veg = 1;
            if (ap.act.kind === 'toPot') Object.assign(o, RF.actionToPot('toPot', at));
            if (ap.act.kind === 'plate') Object.assign(o, RF.actionPlate('plateUp', at));
          }
          if (['brew','brewLazy','waterCup'].includes(ap.act.kind)) {
            const water = ap.act.kind === 'waterCup', u = at / RF.ACTIONS[AIDS[ap.act.kind]].len;
            o.noMug = u >= (water ? .4 : .945) && (!water || u < .87);
            if (!o.noMug && u >= (water ? .12 : .27)) o.brew = { mug:true, water, pour:u < (water ? .38 : .88), t:at };
          }
          if (ap.act.kind === 'washDish') Object.assign(o, RF.actionWash('washDishes', at));
          if (ap.act.kind === 'cupWash') Object.assign(o, RF.actionWash('rinseCup', at));
          if (ap.act.kind === 'washDish' && at > 5.55) o.drain = true;
          if (ap.act.kind === 'brush' || ap.act.kind === 'wash' || ap.act.kind === 'face') Object.assign(o, RF.actionSink(AIDS[ap.act.kind], at));
          if (ap.act.kind === 'dry' || ap.act.kind === 'dryHair') Object.assign(o, RF.actionTowel(AIDS[ap.act.kind], at));
          if (ap.act.kind === 'shoes') Object.assign(o, RF.actionShoeCab('changeShoes', at, ap.act.dir, shoeCols(c)));
          if (ap.act.kind === 'lamp') Object.assign(o, RF.actionLamp('toggleLamp', at, ap.act.dir));
          if (ap.act.kind === 'read') Object.assign(o, RF.actionBookcase('readBook', ap.act.seat ? actLen('read') * .4 : at));
          if (ap.act.kind === 'dress') Object.assign(o, RF.actionWardrobe('changeClothes', at));
          if (ap.act.kind === 'trash') Object.assign(o, RF.actionTrash('trashOut', at));
          if (ap.act.kind === 'toilet') { const tid = ap.act.lazy ? 'useToiletLazy' : 'useToilet', u = at / RF.ACTIONS[tid].len; Object.assign(o, RF.actionToilet(tid, at)); if (ap.act.lazy) { o.unflushed = u > .72; if (u > .72 && !it.opt.unflushed) { it.opt.unflushed = true; save(); } } else if (o.unflushed) { o.unflushed = u < .9; if (u < .9) o.lid = 1; else { delete it.opt.unflushed; save(); } } }
          if (ap.act.kind === 'soak' || ap.act.kind === 'shower') Object.assign(o, RF.actionBath(AIDS[ap.act.kind], at));
          if (ap.act.kind === 'lie') o.lying = { inner: sleepFrame(ap,c), box: c.box({ motion: 'idle', view: 'front' }) };
          if (ap.act.kind === 'bedPhone') { const key = RF.installAction(c, 'bedPhone', {}); o.lying = { inner: strip(indoorFrame(ap,c,{ motion: key, view: 'front', t: at, expr: RF.actionExpr('bedPhone', at) || undefined })), box: c.box({ motion: 'idle', view: 'front' }) }; }
          if (ap.act.kind === 'nap') { const key = RF.installAction(c, 'napSofa', {}), nt = (t - (ap.act.t0 || 0)) % RF.ACTIONS.napSofa.len; o.lying = { inner: strip(indoorFrame(ap,c,{ motion: key, view: 'front', t: nt, blink: 1 })), box: c.box({ motion: 'idle', view: 'front' }), t: t }; }
        }
        if (it.type === 'doubleBed' && liesByBed[it.id]) o.lying = liesByBed[it.id].map(q => { const c = chars[q.who]; return { slot: q.act.slot || 0, inner: sleepFrame(q,c), box: c.box({ motion: 'idle', view: 'front' }) }; });
        if (it.type === 'washer' && ap && ap.act.kind === 'laundry') { const s = RF.actionLaundry('loadWasher', actT(ap, t)); o.open = s.open; o.clothes = s.inDrum; }
        if (it.type === 'laundryBasket' && st.people.some(q => q.act && q.act.kind === 'laundry' && chars[q.who] && laundryBasketOf(q.act) === it.id && RF.actionLaundry('loadWasher', actT(q, t)).picked)) o.clothes = false;
        if (it.type === 'dryingRack' && ap && ap.act.kind === 'hang' && RF.actionHang('hangClothes', actT(ap, t)).hold) o.hold = true;
        if (it.type === 'robeHook') { if (ap && ap.act.kind === 'robe') { if (!RF.actionRobe(robeAid(ap.act), actT(ap, t)).onHook) o.robe = false; } else if (robeWornFrom(it.id)) o.robe = false; }
        if (tvP && it.type === 'tvStand') Object.assign(o, RF.actionTV('watchTV', actT(tvP, t)));
        if (it.type === 'coffeeTable') {
          const hp = st.people.find(q => q.act && q.act.kind === 'tv' && !q.act.carry && chars[q.who] && remoteOf(q).hold === 'reach' && remoteOf(q).table.id === it.id);
          if (hp) Object.assign(o, RF.actionCoffeeTable('watchTV', actT(hp, t)));
          if (st.people.some(q => chars[q.who] && remoteAway(q, t) === it.id)) o.remote = false;
        }
        if (gameByDesk[it.parent] && it.type === 'deskPC') Object.assign(o, RF.actionGame('playGame', actT(gameByDesk[it.parent], t)));
        if (writeByDesk[it.id] && it.type === 'desk') o.writing = true;
        if (platesByTable[it.id] && it.type === 'diningTable') o.plates = platesByTable[it.id];
        if (bedPhoneByBed[it.parent] && it.type === 'nightstand') o.on = 1;
        let ob = null;
        try {
          if (catOf(it.type).kind === 'child') { const par = objs[it.parent]; if (par) ob = rfM(it, R, par, o); }
          else ob = rfM(it, R, null, o);
        } catch (e) { console.warn(it.type, e); }
        if (ob && R.crispShadow) ob.svg = ob.svg.replace(/(fill="#2b1a0c" opacity="[\d.]+") filter="url\(#[^)"]+\)"/g, '$1');
        if (ob) { ob.svg = ob.svg.replace(/^<g /, '<g data-id="' + it.id + '" '); objs[it.id] = ob; }
        if (ob && st.kitchenMess) showKitchenMess(R, it, ob, st.kitchenMess);
        if (ob && it.bad) ob.svg = badSvg(ob.svg);
        if (ob && ob.partLayers) ob.partLayers.forEach(L => { objs[it.id + ':' + L.name] = { svg: L.svg.replace(/^<g /, '<g data-id="' + it.id + '" '), footprint: L.footprint || undefined, depth: L.depth, doorOf: it.id }; });
        if (ob && ob.partLayers) { const jl = objs[it.id + ':jambL'], jr = objs[it.id + ':jambR'], un = objs[it.id + ':under']; if (jl && jr) { const far = jl.depth > jr.depth ? jl : jr; far.depth = ob.depth + 0.002; } if (un) un.depth = ob.depth + 0.004; }
        if (ob && it.type === 'washer' && it.opt.running && !ap && !it.opt.open && ob.frame) {
          const run = RF.washerRun(R, ob.frame, t, it.id), tf = 'translate(' + run.shake[0].toFixed(2) + ' ' + run.shake[1].toFixed(2) + ')';
          ob.svg = '<g data-id="' + it.id + '" transform="' + tf + '">' + ob.svg + run.svg + '</g>';
          Object.keys(objs).forEach(k => { if (k.indexOf(it.id + ':') === 0) objs[k].svg = '<g transform="' + tf + '">' + objs[k].svg + '</g>'; });
        }
        if (ob && ob.doorLayers) ob.doorLayers.forEach(L => { objs[it.id + ':' + L.name] = { svg: L.svg.replace(/^<g /, '<g data-id="' + it.id + '" '), footprint: L.footprint, depth: L.depth, doorOf: it.id }; });
        if (ob && ap && (ap.act.kind === 'soak' || ap.act.kind === 'shower')) {
          const c = chars[ap.who], AID = AIDS[ap.act.kind], at = actT(ap, t), key = RF.installAction(c, AID, {}), pos = RF.actionTubPos(AID, at, ob.spots.bath);
          ob.svg = '<g data-id="' + it.id + '">' + RF.personBathing(R, ob, pos, { inner: RF.withOutfit(c, RF.actionBare && RF.actionBare(AID, at) ? 'bare' : outfitNow(ap, t), () => RF.decorateFrame(c, AID, at, strip(indoorFrame(ap,c,{ motion: key, view: 'front', t: at, expr: RF.actionExpr(AID, at) || undefined })), 'front')), box: c.box({ motion: 'idle', view: 'front' }) }) + '</g>';
        }
      }
      if (!staticOnly) { entryFloor(R,objs,t); coatFloor(R,objs,t); }
      return objs;
    }
    // 洗衣服從哪個洗衣籃拿：站位 1.2 公尺內、還有衣服、最近的那個（第一次問時記在動作上）
    function laundryBasketOf(a) {
      if (a.basket !== undefined) return a.basket;
      let best = 0, bd = 1.2;
      st.items.forEach(i => { const ob = OBJS[i.id]; if (i.type !== 'laundryBasket' || i.opt.clothes === false || !ob || !ob._frame || !a.at) return; const c = ob._frame.at(0.22, 0.17, 0), d = Math.hypot(c[0] - a.at.x, c[2] - a.at.z); if (d < bd) { bd = d; best = i.id; } });
      return (a.basket = best);
    }
    // 動作播放時間：STAY 'once'＝播一次停最後一格；[a,b]＝開頭播一次後只在 a～b 繞，有 endAt 才提早一圈收尾；沒列的整段繞。
    //   重開之前就在做的（t0 比現在晚）：當作已經坐好，從中間那段接著。
    const actLen = (k, a) => { if (a && a.len) return a.len; if (k === 'blockDoor') return BLOCK_DOOR.len; const A = RF.ACTIONS[AIDS[k]]; return A ? A.len : Infinity; };
    const STAY = { hangCoat:'once', wearCoat:'once', tossCoat:'once', fetchCoat:'once', lineShoes:'once', kickShoes:'once', findShoes:'once', wearShoes:'once', alarmOff:'once', foldQuilt:'once', remoteGet: 'once', remoteBack: 'once', watchTV: [.315, .795], sitChair: [.36, .72], useToilet: [.4, .68], useToiletLazy: [.4, .68], soakBath: [.3, .56], takeShower: [.3, .66], cookStir: [.2, .84], brewDrink: [.48, .78], washDishes: [.18, .72], brushTeeth: [.2, .66], readBook: [.23, .72], playGame: [.28, .78], writeDesk: [.28, .78], phoneDesk: [.28, .78], bedPhone: [0, 1], sweepFloor: [0, 1], mopFloor: [0, 1],
      pourWater: 'once', fillCup: 'once', fridgeSip: 'once', takeCoffee: 'once', sipCoffee: 'once', dropDish: 'once', rinseCup: 'once', blockDoor: 'once', doorOut: 'once', doorIn: 'once', openFridge: 'once', chopVeg: 'once', toPot: 'once', plateUp: 'once', eatMeal: 'once', eatSnack: 'once', washHands: 'once', washFace: 'once', dryHands: 'once', dryHair: 'once', blowDry: 'once', toggleLamp: 'once', changeShoes: 'once', changeShoesOut: 'once', changeClothes: 'once', trashOut: 'once', robeOn: 'once', robeOff: 'once', hangClothes: 'once', loadWasher: 'once' };
    function actT(p, t) {
      const a = p.act; if (a.kind === 'lie') return 0;
      if (a.pace) t=a.pace.at+(t-a.pace.at)*a.pace.rate;
      const id = a.kind === 'shoes' ? shoeAid(a) : AIDS[a.kind], L = actLen(a.kind, a), s = STAY[id];
      if (a.kind === 'mealUp' || a.kind === 'coffeeSeat' || (a.kind === 'washDish' && a.kitchen)) return Math.min(L - .001, Math.max(0,t - a.t0));
      if ((a.t0 || 0) > t) { a.t0 = t - (Array.isArray(s) ? s[0] * L : 0); delete a.endAt; }
      const e = t - (a.t0 || 0);
      if (!s) return e % (L + 0.8);
      if (s === 'once') return Math.min(e, L - 1e-3);
      const A = s[0] * L, B = s[1] * L, outro = L - B;
      if (e < A) return e;
      const wind = a.endAt != null ? a.endAt - outro - (B - A) : Infinity;
      if (t >= wind) { const eW = wind - (a.t0 || 0), k = eW > A ? Math.floor((eW - A) / (B - A)) : 0; return Math.min(L - 1e-3, A + (e - A) - k * (B - A)); }
      return A + ((e - A) % (B - A));
    }
    // 腳上的鞋、身上的衣服：換鞋／換衣服／穿浴袍中照動作那一刻，平常照 p.shoes／p.outfit
    const shoeCols = c => c._shoeCols || (c._shoeCols = { own: RF.shoeColorOf(c), slipper: RF.shoeColorOf(c, 'slide') });
    function shoesNow(p, t) {
      const a=p.act;
      if (a && RF.ACTIONS[a.kind]?.shoesAt) return RF.actionShoes(a.kind,actT(p,t),a.dir);
      return p.act && p.act.kind === 'shoes' ? RF.actionShoes('changeShoes', actT(p, t), p.act.dir) : (p.shoes || null); }
    function outfitNow(p, t) {
      const a = p.act;
      if (a && a.kind === 'dress') { const r = RF.actionOutfit('changeClothes', actT(p, t), a.dir); if (a.night) return r === 'home' ? 'pajamas' : a.night.own; return a.dir === 'out' && r === 'home' && isBath(p.outfit) ? robeLook(p.outfit) : r; }
      if (a && a.kind === 'robe') { const s = RF.actionRobe(robeAid(a), actT(p, t)); if (s.dressed) return robeLook(isBath(p.outfit) ? p.outfit : { kind: 'bath', hook: a.fid }); return a.dir === 'out' ? (p.outfit && p.outfit.prev || null) : (p.outfit || null); }
      return isBath(p.outfit) ? robeLook(p.outfit) : (p.outfit || null);
    }
    const isBath = o => !!o && (o === 'bath' || o.kind === 'bath');
    const robeAid = a => a.dir === 'out' ? 'robeOff' : 'robeOn';
    const robeWornFrom = id => st.people.some(q => isBath(q.outfit) && q.outfit.hook === id);
    const robeLook = o => { const hk = st.items.find(i => i.id === o.hook), col = hk && hk.opt.colors && hk.opt.colors.robe; return col ? Object.assign({}, o, { robe: col }) : o; };
    const robeFree = it => !!it && it.type === 'robeHook' && it.opt.robe !== false && !robeWornFrom(it.id) && !st.people.some(q => (q.act && q.act.kind === 'robe' && q.act.fid === it.id) || (q.walk && q.walk.then && q.walk.then.kind === 'robe' && q.walk.then.fid === it.id));
    const shoeAid = a => a.dir === 'out' ? 'changeShoesOut' : 'changeShoes';
    // 端去餐桌吃：端盤走到椅子前 → 站著把盤子放上桌 → 坐下 → 吃 EAT.bites 口 → 吃完坐著
    const EAT = { bites: 3, serve: 0.6, rest: 1.2, pick: 0.3 };
    function eatPlan(c) { const SC = RF.ACTIONS.sitChair.len, B = c.length({ motion: 'biteFork', view: 'side' }), mv = .14 * SC, sv = mv + EAT.serve, sat = sv + (.36 - .14) * SC; return { SC, B, mv, sv, sat, len: sat + EAT.bites * (B + EAT.rest) }; }
    function eatAt(c, at) {
      const P = eatPlan(c);
      if (at < P.mv) return { ph: 'walk', sc: at, fill: 1 };
      if (at < P.sv) return { ph: 'serve', sc: P.mv, fill: 1 };
      if (at < P.sat) return { ph: 'sit', sc: P.mv + (at - P.sv), fill: 1, onTable: true };
      if (at < P.len - 0.01) { const e = at - P.sat, i = Math.floor(e / (P.B + EAT.rest)), lt = e - i * (P.B + EAT.rest); return { ph: lt < P.B ? 'bite' : 'rest', sc: .36 * P.SC, lt, i, fill: 1 - (i + (lt > P.B * EAT.pick ? 1 : 0)) / EAT.bites, onTable: true }; }
      return { ph: 'done', sc: .36 * P.SC, fill: 0, onTable: true };
    }
    function lapAt(c, at) {
      const P = eatPlan(c), sat = P.mv + (.36 - .14) * P.SC, len = sat + EAT.bites * (P.B + EAT.rest);
      if (at < P.mv) return { ph: 'walk', sc: at, fill: 1 };
      if (at < sat) return { ph: 'sit', sc: at, fill: 1 };
      if (at < len - 0.01) { const e = at - sat, i = Math.floor(e / (P.B + EAT.rest)), lt = e - i * (P.B + EAT.rest); return { ph: lt < P.B ? 'bite' : 'rest', sc: .36 * P.SC, lt, i, fill: 1 - (i + (lt > P.B * EAT.pick ? 1 : 0)) / EAT.bites }; }
      return { ph: 'done', sc: .36 * P.SC, fill: 0 };
    }
    const lapLen = c => { const P = eatPlan(c); return P.mv + (.36 - .14) * P.SC + EAT.bites * (P.B + EAT.rest); };
    function freeSofaSeat(p) {
      let best = null, bd = Infinity;
      st.items.forEach(i => { if (i.type !== 'sofa') return; const sl = sofaSlot(i, p), sp = sl != null && seatSpot(OBJS[i.id], sl); if (!sp) return; const d = Math.hypot(sp.from.x - p.x, sp.from.z - p.z); if (d < bd) { bd = d; best = { it: i, slot: sl }; } });
      return best;
    }
    // 衣櫥「坐在桌前」那幾格自帶的桌子、椅子、盤子拿掉（用房間的）；坐著吃時遠手、頭、近手拆開，盤子夾在遠手和頭中間
    function gRange(s, head, from) {
      const k = s.indexOf(head, from || 0); if (k < 0) return null;
      let dep = 1, j = s.indexOf('>', k) + 1;
      while (dep > 0) { const o = s.indexOf('<g', j), cz = s.indexOf('</g>', j); if (cz < 0) { j = s.length; break; } if (o >= 0 && o < cz) { dep++; j = o + 2; } else { dep--; j = cz + 4; } }
      return [k, j];
    }
    function stripTableProps(s) {
      for (const n of ['chair', 'table-shadow', 'table', 'table-near', 'plate']) { let r; while ((r = gRange(s, '<g data-mochi="' + n + '"'))) s = s.slice(0, r[0]) + s.slice(r[1]); }
      return s;
    }
    function farHandBehindPlate(s, side) {
      const h = gRange(s, '<g class="rf-person-hand"'), pl = gRange(s, '<g class="rf-plate-table" data-side="' + side + '"');
      if (!h || !pl) return s;
      const grp = s.slice(h[0], h[1]), open = grp.slice(0, grp.indexOf('>') + 1), body = grp.slice(open.length, -4), cut = body.indexOf('<g data-mochi="head"');
      if (cut <= 0) return s;
      return s.slice(0, h[0]) + open + body.slice(0, cut) + '</g><g class="rf-person-hand">' + s.slice(pl[0], pl[1]) + '</g>' + open + body.slice(cut) + '</g>' + s.slice(h[1]);
    }
    // ── 動作分四段：走過去 → 坐下／躺下／站到檯前 → 本體 → 站起來。已經坐在新動作要的位子＝從「剛坐好」那格接著，不站起來再坐。
    //   沙發照長度切成幾格（spots.seats），一格一人，key＝「沙發id:格」；小睡佔整張；雙人床的躺位用同一套格子。
    //   遙控器只有一支：伸手拿得到就坐著拿、太遠先走去茶几拿再過去坐；兩人一起看只有點電視時沒人拿的那個拿（act.rm）。
    const SEATED = new Set(['sit', 'game', 'write', 'phone', 'tv', 'nap', 'toilet', 'eat', 'eatLap']);
    function seatOf(kind, it, p) {
      if (!SEATED.has(kind) || !it) return null;
      if (kind === 'game' && it.type === 'deskPC') { const ch = st.items.find(x => x.parent === it.parent && (x.type === 'gamingChair' || x.type === 'deskChair')); return ch ? ch.id : null; }
      if (kind === 'tv' && it.type === 'tvStand') { const so = tvSofa(p); return so ? seatKey(so.it.id, so.slot) : null; }
      return it.id;
    }
    const seatSpot = (ob, slot) => ob && ob.spots && ((ob.spots.seats && ob.spots.seats[slot || 0]) || ob.spots.sit);
    const seatKey = (id, slot) => id == null ? null : slot != null ? id + ':' + slot : id;
    function sofaTaken(sid, p) {
      const used = {}, by = {}; let nap = null;
      st.people.forEach(q => {
        if (q === p) return;
        [q.act, q.walk && q.walk.then, q.act && q.act.next, q.walk && q.walk.then && q.walk.then.next].forEach(a => {
          if (!a || (a.seat || a.fid) !== sid) return;
          if (a.kind === 'nap') nap = q; else if (a.kind === 'sit' || a.kind === 'tv' || a.kind === 'lie' || a.kind === 'phone' || a.kind === 'eatLap' || a.kind === 'eat' || (a.kind === 'read' && a.seat != null) || a.kind === 'coffeeSeat' || a.kind === 'mealUp') { used[a.slot || 0] = true; by[a.slot || 0] = q; }
        });
      });
      return { used, by, nap };
    }
    function sofaSlot(it, p) {
      const ob = OBJS[it.id]; if (!ob || !ob.spots || !(ob.spots.sit || ob.spots.lies)) return null;
      if (p) { const cur = String(seatedOn(p, nowS())), k = cur.split(':'); if (k.length === 2 && k[0] === String(it.id)) return +k[1]; }
      if (p && p.act && p.act.kind === 'lie' && p.act.fid === it.id && !p.walk) return p.act.slot || 0;
      const ss = ob.spots.seats || ob.spots.lies || [ob.spots.sit], tk = sofaTaken(it.id, p); if (tk.nap) return null;
      let best = null, bd = Infinity;
      ss.forEach((s, i) => { if (tk.used[i]) return; const d = p ? Math.hypot(s.from.x - p.x, s.from.z - p.z) : i; if (d < bd) { bd = d; best = i; } });
      return best;
    }
    function claimSlot(it, p) {
      let s = sofaSlot(it, p); if (s != null) return s;
      const tk = sofaTaken(it.id, p), kick = q => { if (!q) return; if (q.walk && q.walk.then) q.walk.then = null; else stopPerson(q); };
      if (tk.nap) { kick(tk.nap); return sofaSlot(it, p); }
      const ob = OBJS[it.id], ss = (ob && ob.spots && (ob.spots.seats || ob.spots.lies || [ob.spots.sit])) || [];
      let best = 0, bd = Infinity; ss.forEach((q, i) => { const d = Math.hypot(q.from.x - p.x, q.from.z - p.z); if (d < bd) { bd = d; best = i; } });
      kick(tk.by[best]); return best;
    }
    // 找位時連同走到座前、起身，以及側坐時手腳伸出的那一段一起試。
    function fitsSeat(it, sp, start, kind) {
      const seat = { x: sp.seat[0], z: sp.seat[2] };
      const reach = kind === 'tv' || kind === 'read' ? .34 : .30;
      const hand = { x: seat.x + (sp.mirror ? reach : -reach), z: seat.z };
      const points = [start, sp.stand, seat, hand], xs = points.map(q => q.x), zs = points.map(q => q.z);
      const ids = ground().nearby([Math.min(...xs)-PR, Math.max(...xs)+PR, Math.min(...zs)-PR, Math.max(...zs)+PR]);
      ids.delete(String(it.id));
      // 餐椅的手在自家桌面上，腿在桌下。其他桌子沒有這個接觸關係。
      if (it.type === 'diningChair') ids.delete(String(it.parent));
      for (let n = 1; n < points.length; n++) {
        const a = points[n-1], b = points[n], steps = Math.max(1, Math.ceil(Math.hypot(b.x-a.x, b.z-a.z) / .02));
        const radius = n === 3 ? .075 : PR;
        for (let i = 0; i <= steps; i++) {
          const q = { x: a.x + (b.x-a.x)*i/steps, z: a.z + (b.z-a.z)*i/steps };
          const D = R.dims;
          if (q.z < D.iF || Math.min(q.x-D.iL, D.iR-q.x, D.iB-q.z) < radius * .8) return false;
          for (const id of ids) {
            const v = nearOn(OBJS[id]._foot, q);
            if (Math.hypot(v.x-q.x, v.z-q.z) < radius - 1e-6) return false;
          }
        }
      }
      return true;
    }
    function pickSeat(p, kind, only) {
      const types = only ? [only.type] : kind === 'tv' ? ['sofa'] : kind === 'coffeeSeat' ? ['diningChair', 'sofa'] : ['sofa', 'diningChair'];
      const from = p.walk ? walkAt(p.walk, nowS()) : p.act?.at || p;
      for (const type of types) {
        let best = null;
        for (const it of st.items) {
          if (it.type !== type || (only && it.id !== only.id)) continue;
          const spots = OBJS[it.id]?.spots, taken = sofaTaken(it.id, p);
          if (!spots?.sit || taken.nap) continue;
          const seats = spots.seats || [spots.sit];
          for (let slot = 0; slot < seats.length; slot++) {
            if (taken.used[slot] || (kind === 'nap' && slot !== 0)) continue;
            const sp = seats[slot], path = findPath(R, OBJS, from, sp.from, false, true);
            if (!path) continue;
            const end = path[path.length-1];
            if (Math.hypot(end.x-sp.from.x,end.z-sp.from.z) > .40 || !fitsSeat(it, sp, end, kind)) continue;
            const len = LIVE.pathLen(path);
            if (!best || len < best.len) best = { it, slot, len, end };
          }
        }
        if (best) return best;
      }
      return null;
    }
    function tvSofa(p) { return pickSeat(p, 'tv'); }
    // 取物完成才決定目的地。書櫃、電視保留來源 id，咖啡保留水槽與清理方式。
    function takeToSeat(p, next) {
      const seat = pickSeat(p, next.kind);
      if (!seat) return false;
      const a = Object.assign({}, next, { slot: seat.slot });
      if (a.kind === 'coffeeSeat') a.fid = seat.it.id;
      else a.seat = seat.it.id;
      walkTo(p, seat.end, a);
      return true;
    }
    function checkArrival(p) {
      const a = p.act;
      if (!a || !['read','tv','coffeeSeat','sit','phone'].includes(a.kind)) return;
      const it = st.items.find(i => i.id === (a.seat ?? a.fid));
      if (it && !['sofa','diningChair'].includes(it.type)) return;
      const sp = it && seatSpot(OBJS[it.id], a.slot), taken = it && sofaTaken(it.id, p);
      if (sp && !taken.nap && !taken.used[a.slot || 0] && fitsSeat(it, sp, a.at, a.kind)) return;
      if (['read','tv','coffeeSeat'].includes(a.kind)) {
        const { t0, at, ...next } = a;
        if (takeToSeat(p, next)) return;
      }
      if (!putRemoteBack(p, null)) stopPerson(p);
      hint('noSeat');
    }
    const sitSpan = A => { const k = (A && A.sit) || []; const on = k.filter(q => q.v >= 1); return on.length ? [on[0].t, on[on.length - 1].t] : null; };
    function seatedOn(p, t) {
      const a = p.act; if (!a || p.walk || !SEATED.has(a.kind) || !chars[p.who]) return null;
      const it = st.items.find(i => i.id === (a.seat || a.fid)); if (!it) return null;
      const at = actT(p, t);
      if (a.kind === 'nap') return seatOf('nap', it);
      if (a.kind === 'eat') { const e = eatAt(chars[p.who], at), P = eatPlan(chars[p.who]); return e.ph === 'walk' || e.ph === 'serve' || (e.ph === 'sit' && e.sc < .25 * P.SC) ? null : seatOf('eat', it); }  if (a.kind === 'eatLap') { const e = lapAt(chars[p.who], at), P = eatPlan(chars[p.who]); return e.ph === 'walk' || (e.ph === 'sit' && e.sc < .25 * P.SC) ? null : seatKey(it.id, a.slot || 0); }
      const A = RF.ACTIONS[AIDS[a.kind]], sp = sitSpan(A); if (!sp) return null;
      const u = at / A.len; return u >= sp[0] && u <= sp[1] ? (it.type === 'sofa' ? seatKey(it.id, a.slot || 0) : seatOf(a.kind, it)) : null;
    }
    function remoteTableFor(seatId, slot) {
      const sp0 = seatSpot(OBJS[seatId], slot), se = sp0 && sp0.seat;
      let best = null, bd = Infinity;
      st.items.forEach(i => { const ob = OBJS[i.id]; if (i.type !== 'coffeeTable' || i.opt.remote === false || !ob || !ob._c) return; const d = se ? Math.hypot(ob._c.x - se[0], ob._c.z - se[2]) : 0; if (d < bd) { bd = d; best = i; } });
      return best ? { it: best } : null;
    }
    function remoteAway(p, t) {
      const a = p.act, w = p.walk;
      if (w && w.then) { if (w.then.carry) return w.then.carry; if (w.then.kind === 'remoteBack') return w.then.fid; }
      if (!a) return null;
      if (a.kind === 'tv' && a.carry) return a.carry;
      if (a.kind === 'remoteGet' || a.kind === 'remoteBack') { const A = RF.ACTIONS[a.kind], u = actT(p, t) / A.len; return (a.kind === 'remoteGet' ? u >= A.pick : u < A.pick) ? a.fid : null; }
      return null;
    }
    function remoteClaimed(p) {
      const t = nowS();
      return st.people.some(q => q !== p && (remoteAway(q, t) != null || [q.act, q.walk && q.walk.then, q.act && q.act.next, q.walk && q.walk.then && q.walk.then.next].some(a => a && ((a.kind === 'tv' && a.rm !== false) || a.kind === 'remoteGet'))));
    }
    function remoteOf(p) {
      const a = p.act; if (!a || a.kind !== 'tv') return { hold: 'none' };
      if (a.carry) return { hold: 'hand', table: st.items.find(i => i.id === a.carry) };
      const t = nowS();
      if (st.people.some(q => q !== p && remoteAway(q, t) != null)) return { hold: 'none' };
      if (a.rm === false) return { hold: 'none' };
      const first = st.people.filter(q => q.act && q.act.kind === 'tv' && q.act.rm !== false && chars[q.who]).sort((x, y) => (x.act.t0 || 0) - (y.act.t0 || 0) || x.id - y.id)[0];
      if (first && first !== p) return { hold: 'none' };
      const rt = remoteTableFor(a.seat || a.fid, a.slot);
      return rt ? { hold: 'reach', table: rt.it } : { hold: 'hand' };
    }
    function remoteSpot(tblId, toward) {
      const ob = OBJS[tblId]; if (!ob || !ob._c || !ob._remote) return null;
      const c = ob._c, o = ob._remote.frame.at(0, 0, 0), R0 = (ob.size && ob.size.d || 0.52) / 2;
      let dx = toward.x - c.x, dz = toward.z - c.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const x = c.x + dx * (R0 + 0.17), z = c.z + dz * (R0 + 0.17);
      return { x, z, mirror: o[0] > x };
    }
    function putRemoteBack(p, next) {
      const t = nowS(), tid = remoteAway(p, t); if (tid == null) return false;
      const at = p.walk ? walkAt(p.walk, t) : p.act && p.act.at ? p.act.at : { x: p.x, z: p.z };
      const sp = remoteSpot(tid, at); if (!sp) return false;
      stopPerson(p);
      walkTo(p, { x: sp.x, z: sp.z }, { fid: tid, kind: 'remoteBack', mirror: sp.mirror, next: next || null });
      return true;
    }
    function seatedStart(kind) { if (kind === 'nap') return 0; const A = RF.ACTIONS[AIDS[kind]], sp = sitSpan(A); return sp && A ? sp[0] * A.len : 0; }
    function freeDiningChair(p) {
      const used = new Set(st.people.filter(q => q !== p).map(q => (q.act && q.act.fid) || (q.walk && q.walk.then && q.walk.then.fid)));
      let best = null, bd = Infinity;
      st.items.forEach(i => { const ob = OBJS[i.id]; if (i.type !== 'diningChair' || used.has(i.id) || !ob || !ob.spots || !ob.spots.sit) return; const f = ob.spots.sit.from, d = Math.hypot(f.x - p.x, f.z - p.z); if (d < bd) { bd = d; best = i; } });
      return best;
    }
    // ── 人這一格怎麼畫：照在做的事挑站位、面向、衣櫥動作，回傳 { svg, x, z, after, before }
    function queueMotions() {
      const A=RF.ACTIONS;
      if (A.queueKnock) return;
      const pose=(t,x,y,r,dy=0)=>({t,head:{rot:r,dy},body:{rot:r*.4,dy},fists:[{dx:x,dy:y},{}]});
      const both=(t,x,y,r)=>({t,head:{rot:r},fists:[{dx:x,dy:y},{dx:-x,dy:y+9}]});
      const fold=[both(0,-67,-28,1),both(.48,-70,-31,-5),both(1,-67,-28,1)];
      A.queueFold={name:'抱胸等',len:2.2,backBoth:true,keysBack:fold,keys:fold.map(k=>({...k,fists:[{dx:-36,dy:k.fists[0].dy},{dx:-16,dy:k.fists[1].dy}]}))};
      A.queueTap={name:'抖腳等',len:1.36,feet:true,keys:[0,1,0,1,0,0,0,0,0].map((v,i)=>({
        t:i/8,head:{rot:i===4?5:-2},body:{rot:2,dy:-v},feet:[{dx:3*v,dy:-9*v},{}],fists:[{dy:-3*v},{}]
      }))};
      A.queuePhone={...A.phoneDesk,name:'站著看手機',sit:null,move:null,land:null};
      const taps=[0,.21,.31,.43,.53,.65,.75,1];
      const knock=side=>taps.map((t,i)=>{
        if (!i || i===7) return {t};
        const hit=i%2===0;
        return pose(t,side?(hit?-108:-52):(hit?10:-9),hit?-66:-43,hit?-6:1,hit?2:0);
      });
      A.queueKnock={name:'敲門',len:1.65,keys:knock(true),keysBack:knock(false)};
      const nag=side=>[{t:0},pose(.24,side?-45:-22,-32,-8),pose(.4,side?-83:27,-54,5),pose(.56,side?-39:-20,-28,-6),pose(.72,side?-79:24,-46,3),{t:1}];
      A.queueNag={name:'催一下',len:1.9,keys:nag(true),keysBack:nag(false)};
    }
    function queueFrame(c,id,view,t) {
      queueMotions();
      const motion=RF.installAction(c,id,{}), phone=id==='queuePhone';
      if (phone) t=2.6+t%4.2;
      const frame=c.frame({motion,view,t,expr:id==='queueNag'?'angry':RF.actionExpr(id,t)||undefined});
      const inner=phone?RF.decorateFrame(c,id,t,strip(frame),view==='front'?'side':view):strip(frame);
      return {inner,frame};
    }
    function waitBeside(p,it,rank,pose) {
      const ob=OBJS[it.id], s=ob.spots, door=it.type==='roomDoor';
      let to,face;
      if (s.bath) {
        const edge=Math.min(...ob._foot.map(v=>v.x));
        to={x:edge-.24-rank*.44,z:s.bath.in[2]}; face={x:edge,z:to.z};
      } else if (door) {
        face=s.use; to={x:face.x+.14+rank*.43,z:face.z+.05};
      } else if (s.sit) {
        const from=s.sit.from;
        face={x:s.sit.seat[0],z:s.sit.seat[2]};
        to=it.type==='sofa'?{x:from.x,z:from.z-.5-rank*.42}:{x:from.x+(s.sit.mirror?-1:1)*(.42+rank*.4),z:from.z};
      } else {
        face=s.wash; to={x:face.x+.48+rank*.43,z:face.z};
      }
      walkTo(p,to,{kind:'queueWait',face,pose},true);
    }
    function personSvg(R, p, objs, t) {
      const c = chars[p.who], wk = c && p.wet && RF.wetDrips && !(p.act && /^(lie|nap|soak|shower|bedPhone)$/.test(p.act.kind)) ? 1 - (Date.now() - p.wet) / 90000 : 0, f0 = wk > 0 ? c.frame : null; if (f0) c.frame = o => RF.wetDrips(f0.call(c, o), t, wk); let r; try { r = c ? RF.coatLayer(c,coatOff(p,t),()=>RF.withOutfit(c, outfitNow(p, t), () => RF.withShoes(c, shoesNow(p, t), () => personSvg0(R, p, objs, t)))) : personSvg0(R, p, objs, t); } finally { if (f0) c.frame = f0; }
      return typeof r === 'string' ? { svg: r, x: p.x, z: p.z, after: [] } : r;
    }
    function personSvg0(R, p, objs, t) {
      const c = chars[p.who]; if (!c || p.out) return ''; if (p.act && p.act.kind === 'bench') return benchSvg(R, p, objs, t, c);
      const wrap = (s, x, z, after) => x == null ? '<g data-pid="' + p.id + '">' + s + '</g>' : { svg: '<g data-pid="' + p.id + '">' + s + '</g>', x, z, after: after || [] };
      if (p.walk) {
        const w = walkAt(p.walk, t), q0 = R.project(w.x, 0, w.z), q1 = R.project(w.x + w.dx, 0, w.z + w.dz);
        const sx = q1[0] - q0[0], sy = q1[1] - q0[1], view = Math.abs(sx) > Math.abs(sy) * 1.1 ? 'side' : sy > 0 ? 'front' : 'back';
        const carry = p.walk.then && (p.walk.then.load || p.walk.then.kind === 'eat' || p.walk.then.kind === 'eatLap');
        let inner = strip(c.frame({ motion: carry ? (view === 'side' ? 'trayWalk' : 'tray') : 'walk', view, t: (t - p.walk.t0) * WALKK }));
        if (carry) { inner = RF.decorateFrame(c, p.walk.then.load || 'carryPlate', 0, inner, view); if (view !== 'side') inner = '<g transform="translate(0 ' + (-Math.abs(Math.sin((t - p.walk.t0) * Math.PI / 0.45)) * 6).toFixed(1) + ')">' + inner + '</g>'; }
        if (p.walk.then?.kind === 'read' && p.walk.then.seat && view === 'side')
          inner = RF.decorateFrame(c, 'readBook', actLen('read') * .24, inner, view);
        const rid = remoteAway(p, t);
        if (rid != null) inner = RF.remoteWalk(R, inner, { pos: { x: w.x, z: w.z, y: 0, sit: 0 }, box: c.box({ motion: 'idle', view }), mirror: view === 'side' && sx > 0, table: objs[rid], tv: objs[(st.items.find(i => i.type === 'tvStand') || {}).id] });
        return wrap(RF.personStanding(R, w.x, w.z, { inner, box: c.box({ motion: 'idle', view }), mirror: view === 'side' && sx > 0 }), w.x, w.z);
      }
      const a = p.act, ob = a && objs[a.fid];
      if (a && a.kind==='queueWait') {
        const u=R.project(p.x,0,p.z), v=R.project(a.face.x,0,a.face.z), dx=v[0]-u[0], dy=v[1]-u[1];
        const view=Math.abs(dx)>Math.abs(dy)?'side':dy<0?'back':'front';
        queueMotions();
        const cue=a.cue && t-a.cueAt<RF.ACTIONS[a.cue].len;
        const id=cue?a.cue:a.pose, dt=cue?t-a.cueAt:(t-a.t0)%RF.ACTIONS[id].len;
        const {inner}=queueFrame(c,id,view,dt);
        return wrap(RF.personStanding(R,p.x,p.z,{inner,box:c.box({motion:'idle',view}),mirror:view==='side' && dx>0}),p.x,p.z);
      }
      if (a && ob) {
        const at = actT(p, t);
        if (a.kind==='alarmOff' || a.kind==='snooze') return '';
        if (a.kind==='foldQuilt') {
          const mid=ob._frame.at(ob.size.w/2,ob.size.l*.45,0), at0=R.project(p.x,0,p.z), to=R.project(...mid);
          const dx=to[0]-at0[0],dy=to[1]-at0[1],view=Math.abs(dx)>Math.abs(dy)?'side':dy<0?'back':'front';
          const key=RF.installAction(c,'foldQuilt',{}), inner=strip(c.frame({motion:key,view,t:at,expr:RF.actionExpr('foldQuilt',at)||undefined}));
          return wrap(RF.personStanding(R,p.x,p.z,{inner,box:c.box({motion:'idle',view}),mirror:view==='side' && dx>0}),p.x,p.z,[a.fid]);
        }
        if ((a.kind === 'doorOut' || a.kind === 'doorIn') && a.plan && ob.frame) {
          const P = a.plan, itm = st.items.find(i => i.id === a.fid), tr = doorTripAt(a, at, catOf(itm.type).block), F = ob.tripFrame || ob.frame, o0 = F.at(0, 0, 0), TR = ob.trip || TRIP;
          const v = (tr.pos.x - o0[0]) * F.V[0] + (tr.pos.z - o0[2]) * F.V[1], alpha = Math.max(0, Math.min(1, (v + TR.out) / TR.fade));
          if (alpha <= 0.01) return '';
          if (tr.hand && tr.hand.w > 0 && !tr.dir) handDoors.push({ pid: p.id, fid: a.fid, door: a.door || P.door, w: tr.hand.w, fist: reachFist(ob.spots.use, P.mirror) });
          let view = 'side', mirror = P.mirror, motion = 'idle';
          if (tr.dir) { const q0 = R.project(tr.pos.x, 0, tr.pos.z), q1 = R.project(tr.pos.x + tr.dir.dx * .1, 0, tr.pos.z + tr.dir.dz * .1), sx = q1[0] - q0[0], sy = q1[1] - q0[1]; view = Math.abs(sx) > Math.abs(sy) * 1.1 ? 'side' : sy > 0 ? 'front' : 'back'; mirror = view === 'side' && sx > 0; motion = 'walk'; }
          let svg = RF.personStanding(R, tr.pos.x, tr.pos.z, { inner: strip(c.frame({ motion, view, t: at })), box: c.box({ motion: 'idle', view }), mirror });
          const inDoor = v < 0.12;
          if (alpha < 1) svg = '<g opacity="' + alpha.toFixed(2) + '">' + svg + '</g>';
          const jl = objs[a.fid + ':jambL'], jr = objs[a.fid + ':jambR'], nearJ = jl && jr && jl.depth < jr.depth ? 'jambL' : 'jambR', farJ = nearJ === 'jambL' ? 'jambR' : 'jambL';
          const r = wrap(svg, tr.pos.x, tr.pos.z, inDoor ? [a.fid + ':under', a.fid + ':' + farJ, a.fid] : []); if (inDoor) r.before = [a.fid + ':' + nearJ, a.fid + ':top']; return r;
        }
        if (a.kind === 'lie' || a.kind === 'nap' || a.kind === 'soak' || a.kind === 'shower') return '';
        if (a.kind === 'bedPhone') {
          if (!c._idleFront) c._idleFront = strip(c.frame({ motion: 'idle', view: 'front', t: 0 }));
          const ov = RF.personBedPhoneOver(R, ob, at, { inner: c._idleFront, box: c.box({ motion: 'idle', view: 'front' }) });
          return wrap(ov.svg, ov.x, ov.z, [a.fid]);
        }
        if (a.kind === 'brush' || a.kind === 'wash' || a.kind === 'face' || a.kind === 'dry' || a.kind === 'dryHair' || a.kind === 'blow') {
          const AID = AIDS[a.kind], u = ob.spots[a.kind === 'face' || a.kind === 'blow' ? 'wash' : a.kind === 'dryHair' ? 'dry' : a.kind], key = RF.installAction(c, AID, {}), inner = RF.decorateFrame(c, AID, at, strip(c.frame({ motion: key, view: u.view, t: at, expr: RF.actionExpr(AID, at) || undefined })), u.view);
          return wrap(RF.personStanding(R, u.x, u.z, { inner, box: c.box({ motion: 'idle', view: u.view === 'back' ? 'back' : 'side' }), mirror: u.mirror }), u.x, u.z);
        }
        if (RF.ACTIONS[a.kind]?.coat) return wrap(coatPerson(R,p,c,at),p.x,p.z,[a.fid]);
        if (['lineShoes','kickShoes','findShoes','wearShoes'].includes(a.kind)) {
          const motion=RF.installAction(c,a.kind,{}), view='side';
          const inner=RF.decorateFrame(c,a.kind,at,strip(c.frame({motion,view,t:at})),view,Object.assign({dir:a.dir},shoeCols(c)));
          return wrap(RF.personStanding(R,p.x,p.z,{inner,box:c.box({motion:'idle',view}),mirror:a.mirror}),p.x,p.z);
        }
        if (a.kind === 'shoes') {
          const AID = shoeAid(a), u = ob.spots.shoes || ob.spots.use, key = RF.installAction(c, AID, {}), inner = RF.decorateFrame(c, AID, at, strip(c.frame({ motion: key, view: 'side', t: at, expr: RF.actionExpr(AID, at) || undefined })), 'side', Object.assign({ dir: a.dir }, shoeCols(c)));
          return wrap(RF.personStanding(R, u.x, u.z, { inner, box: c.box({ motion: 'idle', view: 'side' }), mirror: u.mirror }), u.x, u.z);
        }
        if (a.kind === 'lamp') {
          const u = ob.spots.use, key = RF.installAction(c, 'toggleLamp', {}), inner = strip(c.frame({ motion: key, view: 'side', t: at, expr: RF.actionExpr('toggleLamp', at) || undefined }));
          return wrap(RF.personStanding(R, u.x, u.z, { inner, box: c.box({ motion: 'idle', view: 'side' }), mirror: u.mirror }), u.x, u.z);
        }
        if (a.kind === 'read' && a.seat && objs[a.seat]) {
          const chair = objs[a.seat], sp = seatSpot(chair, a.slot);
          const sc = Math.min(t - a.t0, RF.ACTIONS.sitChair.len * .36);
          const pos = RF.actionSeat('sitChair', sc, sp, a.at), key = RF.installAction(c, 'sitChair', {});
          const page = Math.max(.24 * actLen('read'), at);
          const inner = RF.decorateFrame(c, 'readBook', page, strip(c.frame({ motion: key, view: 'side', t: sc, expr: RF.actionExpr('readBook', page) })), 'side');
          const table = objs[st.items.find(i => i.id === a.seat)?.parent];
          return wrap(RF.personSeated(R, pos, { inner, box: c.box({ motion: 'idle', view: 'side' }), mirror: sp.mirror,
            seatY: seatYOf(c), front: (table || chair).layers?.front }), pos.x, pos.z, pos.sit > .05 ? [a.seat] : []);
        }
        if (a.kind === 'read' || a.kind === 'trash') {
          const AID = AIDS[a.kind], u = ob.spots.use, key = RF.installAction(c, AID, {}), inner = RF.decorateFrame(c, AID, at, strip(c.frame({ motion: key, view: u.view, t: at, expr: RF.actionExpr(AID, at) || undefined })), u.view);
          return wrap(RF.personStanding(R, u.x, u.z, { inner, box: c.box({ motion: 'idle', view: u.view === 'back' ? 'back' : 'side' }), mirror: u.mirror }), u.x, u.z);
        }
        if (a.kind === 'sweep' || a.kind === 'mop') {
          const u = ob.spots.use, D = R.dims, mot = a.kind === 'sweep' ? 'sweep' : 'mop';
          const sw = Math.sin(at * 1.05) * 0.24, dir = Math.cos(at * 1.05);
          const px = Math.max(D.iL + 0.24, Math.min(D.iR - 0.24, u.x + (u.view === 'back' ? sw : 0.14)));
          const pz = Math.max(D.iF + 0.24, Math.min(D.iB - 0.24, u.z + (u.view === 'back' ? 0.12 : sw)));
          const vw = Math.abs(dir) > 0.45 ? 'side' : 'front', mir = vw === 'side' ? (dir > 0) : false;
          const expr = (at % 6) > 4.0 ? 'happy' : undefined;
          const inner = strip(c.frame({ motion: mot, view: vw, t: at, expr }));
          return wrap(RF.personStanding(R, px, pz, { inner, box: c.box({ motion: 'idle', view: vw }), mirror: mir }), px, pz);
        }
        if (a.kind === 'hang') {
          const u = ob.spots.hang, key = RF.installAction(c, 'hangClothes', {}), mir = u.view === 'side' ? u.mirror : false;
          let inner = strip(c.frame({ motion: key, view: u.view, t: at, expr: RF.actionExpr('hangClothes', at) || undefined }));
          if (RF.actionHang('hangClothes', at).held) inner = RF.shirtInHands(inner);
          const r = wrap(RF.personStanding(R, u.x, u.z, { inner, box: c.box({ motion: 'idle', view: u.view }), mirror: mir }), u.x, u.z);
          if (u.view === 'front') r.before = [a.fid];
          return r;
        }
        if (a.kind === 'robe') {
          const u = ob.spots.take, id = robeAid(a), key = RF.installAction(c, id, {}), vw = RF.actionRobe(id, at).view || u.view;
          const mir = vw === 'side' ? u.mirror : false;
          const hk = st.items.find(i => i.id === a.fid), inner = RF.decorateFrame(c, id, at, strip(c.frame({ motion: key, view: vw, t: at, expr: RF.actionExpr(id, at) || undefined })), vw, { robe: hk && hk.opt.colors && hk.opt.colors.robe });
          return wrap(RF.personStanding(R, u.x, u.z, { inner, box: c.box({ motion: 'idle', view: vw }), mirror: mir }), u.x, u.z, [a.fid]);
        }
        if (a.kind === 'dress') {
          const u = ob.spots.use, L = RF.ACTIONS.changeClothes.len, pu = at / L, key = RF.installAction(c, 'changeClothes', {});
          const vw = pu >= 0.86 ? 'front' : (pu >= 0.38 && pu < 0.46) ? 'front' : (pu >= 0.46 && pu < 0.56) ? 'back' : (pu >= 0.56 && pu < 0.64) ? 'front' : u.view;
          const mir = vw === 'side' ? u.mirror : false;
          const inner = RF.decorateFrame(c, 'changeClothes', at, strip(c.frame({ motion: key, view: vw, t: at, expr: RF.actionExpr('changeClothes', at) || undefined })), vw);
          return wrap(RF.personStanding(R, u.x, u.z, { inner, box: c.box({ motion: 'idle', view: vw }), mirror: mir, front: !a.night && ob.layers && ob.layers.front }), u.x, u.z, [a.fid]);
        }
        if (a.kind === 'toilet') {
          const sp = ob.spots.sit, tid = a.lazy ? 'useToiletLazy' : 'useToilet', key = RF.installAction(c, tid, {}), pos = RF.actionSeat(tid, at, sp);
          const inner = RF.decorateFrame(c, tid, at, strip(c.frame({ motion: key, view: 'side', t: at, expr: RF.actionExpr(tid, at) || undefined })), 'side');
          return wrap(RF.personSeated(R, pos, { inner, box: c.box({ motion: 'idle', view: 'side' }), mirror: sp.mirror, seatY: seatYOf(c) }), pos.x, pos.z, pos.sit > 0.3 ? [a.fid] : []);
        }
        if (a.kind === 'laundry' && ob.spots && ob.spots.use && ob.frame) {
          const u = ob.spots.load || ob.spots.use, s = RF.actionLaundry('loadWasher', at), key = RF.installAction(c, 'loadWasher', {});
          laundryBasketOf(a);
          if (s.hand && s.hand.w > 0) handDoors.push({ pid: p.id, fid: a.fid, door: u.door, w: s.hand.w, fist: null });
          if (s.reach) { const bo = s.reach.to === 'basket' ? (laundryBasketOf(a) && objs[laundryBasketOf(a)]) : null, W = RF.WASHER_DRUM;
            const pt = s.reach.to === 'drum' ? ob.frame.at(W[0], W[1], W[2]) : bo && bo._frame ? bo._frame.at(0.22, 0.17, 0.2) : null;
            if (pt) handDoors.push({ pid: p.id, fid: a.fid, pt, w: s.reach.w, fist: 'fist-left', carry: '.rf-laundry-held' }); }
          let inner = strip(c.frame({ motion: key, view: 'side', t: at, expr: RF.actionExpr('loadWasher', at) || undefined }));
          if (s.held) inner = RF.laundryInHands(inner);
          return wrap(RF.personStanding(R, u.x, u.z, { inner, box: c.box({ motion: 'idle', view: 'side' }), mirror: u.mirror }), u.x, u.z);
        }
        if (a.kind === 'blockDoor' && ob.spots && ob.spots.use) {
          const u = ob.spots.use, itm = st.items.find(i => i.id === a.fid), sg = blockDoorAt(a, at, catOf(itm.type).block);
          if (sg.hand && sg.hand.w > 0) handDoors.push({ pid: p.id, fid: a.fid, door: a.door || u.door, w: sg.hand.w, fist: itm.type === 'roomDoor' ? reachFist(u, u.mirror) : null });
          const inner = strip(c.frame({ motion: 'idle', view: 'side', t: at }));
          return wrap(RF.personStanding(R, u.x, u.z, { inner, box: c.box({ motion: 'idle', view: 'side' }), mirror: u.mirror }), u.x, u.z);
        }
        if (a.kind === 'coffeeSeat' || a.kind === 'mealUp') {
          const sp = seatSpot(ob,a.slot), vw = sp.view || 'side', SC = RF.ACTIONS.sitChair.len, up = a.kind === 'mealUp';
          const sit = !up && at < SC*.36, sip = !up && !sit && at < SC*.36 + RF.ACTIONS.sipCoffee.len;
          const sc = sit ? at : sip ? SC*.36 : SC*.78 + at - (up ? 0 : SC*.36 + RF.ACTIONS.sipCoffee.len);
          const pos = RF.actionSeat('sitChair',sc, sp, a.at), id = sip ? 'sipCoffee' : 'sitChair', tt = sip ? at - SC*.36 : sc;
          let inner = strip(c.frame({motion: RF.kitchenMotion(c,id,vw,1),view:vw,t:tt,expr:RF.actionExpr(id,tt)}));
          const holding = up || sit || sip || !a.lazy;
          const it = st.items.find(i=>i.id===a.fid), tb = objs[it.parent], front = tb || ob;
          let s = RF.personSeated(R,pos,{inner,box:c.box({motion:'idle',view:vw}),mirror:sp.mirror,seatY:seatYOf(c),front:front.layers && front.layers.front});
          if (holding) {
            const split=Math.max(0,s.lastIndexOf('<g class="rf-person-hand"'));
            s=s.slice(0,split)+RF.decorateFrame(c,up?'dropDish':sip?id:'seatCup',up?0:tt,s.slice(split),vw);
          }
          if (tb) s=s.replace('<g class="rf-dtable-front"','<g class="rf-dtable-front" data-tbl="'+it.parent+'"').replace('<g class="rf-person-hand"','<g class="rf-person-hand" data-tbl="'+it.parent+'"');
          return wrap(s,pos.x,pos.z,pos.sit > .05 ? (tb ? [a.fid,it.parent] : [a.fid]) : []);
        }
        if (a.kind === 'getCups') {
          const sp = a.at, vw = 'side', inner = RF.decorateFrame(c,'seatCup',at,strip(c.frame({motion:RF.installAction(c,'dropDish',{}),view:vw,t:a.len-at})),vw);
          return wrap(RF.personStanding(R,sp.x,sp.z,{inner,box:c.box({motion:'idle',view:vw}),mirror:a.mirror}),sp.x,sp.z);
        }
        if (['waterCup','dispenser','bottleSip','brew','brewLazy','cupWash','dishDrop'].includes(a.kind)) {
          const id = AIDS[a.kind], u = kitchenSpot(ob,a.kind), f = at/RF.ACTIONS[id].len, bottle = a.kind === 'bottleSip';
          const pos = bottle ? RF.actionSpot(id,at,u) : u;
          const turn = bottle ? f > .35 && f < .76 : (a.kind === 'waterCup' || a.kind === 'dispenser') && f > .39 && f < .85;
          const vw = turn ? 'side' : u.view, mirror = turn && u.view === 'back' ? u.hand > 0 : u.mirror;
          const raw = strip(c.frame({motion:RF.kitchenMotion(c,id,vw,u.hand),view:vw,t:at,expr:RF.actionExpr(id,at)}));
          const inner = RF.decorateFrame(c,id,at,raw,vw,{hand:u.hand});
          return wrap(RF.personStanding(R,pos.x,pos.z,{inner,box:c.box({motion:'idle',view:vw}),mirror}),pos.x,pos.z);
        }
        if (a.kind === 'fridge' || a.kind === 'snack' || a.kind === 'cook' || a.kind === 'washDish' || a.kind === 'chop' || a.kind === 'toPot' || a.kind === 'plate') {
          const AID = AIDS[a.kind], u = (a.kind === 'fridge' || a.kind === 'snack') ? ob.spots.use : a.kind === 'washDish' ? ob.spots.wash : a.kind === 'chop' ? ob.spots.chop : a.kind === 'plate' ? (ob.spots.plate || ob.spots.cook) : ob.spots.cook;
          if (u) {
            const key = a.kind === 'washDish' ? RF.kitchenMotion(c,AID,u.view,u.hand) : RF.installAction(c, AID, { hand: u.hand }), pos = (a.kind === 'fridge' || a.kind === 'snack') ? RF.actionSpot(AID, at, u) : { x: u.x, z: u.z };
            const vw = (a.kind === 'snack' && at / RF.ACTIONS.eatSnack.len >= 0.45) ? 'side' : u.view;
            const mir = (a.kind === 'snack' && u.view === 'back' && vw === 'side') ? (u.hand > 0) : u.mirror;
            const raw = strip(c.frame({ motion: key, view: vw, t: at, expr: RF.actionExpr(AID, at) || undefined }));
            const inner = (a.kind === 'snack' || a.kind === 'washDish' || a.kind === 'chop' || a.kind === 'toPot' || a.kind === 'plate') ? RF.decorateFrame(c, AID, at, raw, vw, (a.kind === 'washDish' || a.kind === 'chop' || a.kind === 'toPot' || a.kind === 'plate') ? { hand: u.hand } : undefined) : raw;
            return wrap(RF.personStanding(R, pos.x, pos.z, { inner, box: c.box({ motion: 'idle', view: vw === 'back' ? 'back' : 'side' }), mirror: mir }), pos.x, pos.z);
          }
        }
        if (a.kind === 'remoteGet' || a.kind === 'remoteBack') {
          const key = RF.installAction(c, a.kind, {}), box = c.box({ motion: 'idle', view: 'side' }), pos = { x: a.at.x, z: a.at.z, y: 0, sit: 0 };
          const inner = RF.remoteFetch(R, strip(c.frame({ motion: key, view: 'side', t: at })), a.kind, at, { pos, box, mirror: a.mirror, table: ob, tv: objs[(st.items.find(i => i.type === 'tvStand') || {}).id] });
          return wrap(RF.personStanding(R, pos.x, pos.z, { inner, box, mirror: a.mirror }), pos.x, pos.z);
        }
        if (a.kind === 'tv') {
          const so = objs[a.seat] || ob, sid = a.seat || a.fid;
          if (so.spots && so.spots.sit) {
            const rm = remoteOf(p), tvIt = st.items.find(i => i.id === a.fid), AID = rm.hold === 'none' && RF.ACTIONS.watchTVBuddy ? 'watchTVBuddy' : 'watchTV';
            const sp = seatSpot(so, a.slot), key = RF.installAction(c, AID, {}), pos = RF.actionSeat('watchTV', at, sp, a.at), box = c.box({ motion: 'idle', view: 'side' }), seatY = seatYOf(c);
            let inner = RF.decorateFrame(c, AID, at, strip(c.frame({ motion: key, view: 'side', t: at, expr: RF.actionExpr(AID, at) || undefined })), 'side');
            inner = RF.tvRemote(R, inner, at, { pos, box, seatY, mirror: sp.mirror, table: rm.table && objs[rm.table.id], tv: tvIt && tvIt.type === 'tvStand' ? objs[tvIt.id] : objs[(st.items.find(i => i.type === 'tvStand') || {}).id], hold: rm.hold });
            return wrap(RF.personSeated(R, pos, { inner, box, mirror: sp.mirror, seatY, front: so.layers && so.layers.front }), pos.x, pos.z, pos.sit > 0.05 ? [sid] : []);
          }
        }
        if (a.kind === 'eat' && ob.spots && ob.spots.sit) {
          const sp = ob.spots.sit, it = st.items.find(i => i.id === a.fid), tb = objs[it && it.parent], e = eatAt(c, at), pos = RF.actionSeat('sitChair', e.sc, sp, a.at);
          if (e.ph === 'walk' || e.ph === 'serve') {
            const inner = RF.decorateFrame(c, 'carryPlate', 0, strip(c.frame({ motion: e.ph === 'walk' ? 'trayWalk' : 'tray', view: 'side', t: at })), 'side');
            return wrap(RF.personStanding(R, pos.x, pos.z, { inner, box: c.box({ motion: 'idle', view: 'side' }), mirror: sp.mirror }), pos.x, pos.z);
          }
          let inner;
          if (e.ph === 'sit') inner = strip(c.frame({ motion: RF.installAction(c, 'sitChair', {}), view: 'side', t: e.sc }));
          else if (e.ph === 'bite') inner = RF.decorateFrame(c, 'eatMeal', e.lt, stripTableProps(strip(c.frame({ motion: 'biteFork', view: 'side', t: e.lt, react: e.i === 0 ? '好吃' : undefined }))), 'side');
          else inner = stripTableProps(strip(c.frame({ motion: 'sitTable', view: 'side', t: e.ph === 'done' ? t - (a.t0 || 0) : e.lt })));
          let s = farHandBehindPlate(RF.personSeated(R, pos, { inner, box: c.box({ motion: 'idle', view: 'side' }), mirror: sp.mirror, seatY: seatYOf(c), front: tb && tb.layers && tb.layers.front }), it.opt.side === 'left' ? 'left' : 'right');
          if (tb && tb._c) s = s.replace('<g class="rf-dtable-front"', '<g class="rf-dtable-front" data-tbl="' + it.parent + '"').split('<g class="rf-person-hand"').join('<g class="rf-person-hand" data-tbl="' + it.parent + '"');
          return wrap(s, pos.x, pos.z, pos.sit > 0.05 ? [a.fid, it && it.parent] : []);
        }
        if (a.kind === 'eatLap' && ob.spots && ob.spots.sit) {
          const sp = seatSpot(ob, a.slot), vw = sp.view || 'side', e = lapAt(c, at), pos = RF.actionSeat('sitChair', e.sc, sp, a.at), box = c.box({ motion: 'idle', view: vw });
          if (e.ph === 'walk') {
            const inner = RF.decorateFrame(c, 'carryPlate', 0, strip(c.frame({ motion: vw === 'side' ? 'trayWalk' : 'tray', view: vw, t: at })), vw);
            return wrap(RF.personStanding(R, pos.x, pos.z, { inner, box, mirror: sp.mirror }), pos.x, pos.z);
          }
          let inner;
          if (e.ph === 'sit') inner = strip(c.frame({ motion: RF.installAction(c, 'sitChair', {}), view: vw, t: e.sc }));
          else if (e.ph === 'bite') inner = RF.decorateFrame(c, 'eatLap', e.lt, RF.decorateFrame(c, 'eatMeal', e.lt, strip(c.frame({ motion: 'biteFork', view: vw, t: e.lt, react: e.i === 0 ? '好吃' : undefined })), vw), vw, { fill: e.fill });
          else inner = RF.decorateFrame(c, 'eatLap', 0, strip(c.frame({ motion: 'sitTable', view: vw, t: e.ph === 'done' ? t - (a.t0 || 0) : e.lt })), vw, { fill: e.fill });
          return wrap(RF.personSeated(R, pos, { inner, box, mirror: sp.mirror, seatY: seatYOf(c), front: ob.layers && ob.layers.front }), pos.x, pos.z, pos.sit > 0.05 ? [a.fid] : []);
        }
        if (a.kind === 'sit') {
          const sp = seatSpot(ob, a.slot), it = st.items.find(i => i.id === a.fid), tb = objs[it && it.parent], vw = sp.view || 'side';
          const key = RF.installAction(c, 'sitChair', {}), pos = RF.actionSeat('sitChair', at, sp, a.at);
          const inner = strip(c.frame({ motion: key, view: vw, t: at, expr: RF.actionExpr('sitChair', at) || undefined }));
          const front = (tb && tb.layers && tb.layers.front) || (ob.layers && ob.layers.front);
          let s = RF.personSeated(R, pos, { inner, box: c.box({ motion: 'idle', view: vw }), mirror: sp.mirror, seatY: seatYOf(c), front, table: tb && tb._c ? tb : null, noHandFront: vw === 'back' });
          if (tb && tb._c) s = s.replace('<g class="rf-dtable-front"', '<g class="rf-dtable-front" data-tbl="' + it.parent + '"').replace('<g class="rf-person-hand"', '<g class="rf-person-hand" data-tbl="' + it.parent + '"');
          return wrap(s, pos.x, pos.z, pos.sit > 0.05 ? [a.fid, it && it.parent] : []);
        }
        if (a.kind === 'game' || a.kind === 'write' || a.kind === 'phone') {
          const AID = AIDS[a.kind], it = st.items.find(i => i.id === a.fid);
          const chair = it && it.type === 'deskPC' ? st.items.find(x => x.parent === it.parent && (x.type === 'gamingChair' || x.type === 'deskChair')) : null;
          const seatOb = (chair && objs[chair.id]) || ob, sp = seatSpot(seatOb, a.slot), side = it && (it.type === 'sofa' || it.type === 'diningChair');
          const key = RF.installAction(c, AID, {}), pos = RF.actionSeat(AID, at, sp, a.at), vw = sp.view || (side ? 'side' : 'back');
          const inner = RF.decorateFrame(c, AID, at, strip(c.frame({ motion: key, view: vw, t: at, expr: RF.actionExpr(AID, at) || undefined })), vw);
          const skip = [a.fid, it && it.parent, chair && chair.id].filter(Boolean);
          const phoneTable = it && it.type === 'diningChair' ? it.parent : null;
          return wrap(RF.personSeated(R, pos, { inner, box: c.box({ motion: 'idle', view: vw }), mirror: sp.mirror, seatY: seatYOf(c), phoneTable, front: seatOb.layers && seatOb.layers.front, noHandFront: vw === 'back' }), pos.x, pos.z, pos.sit > 0.05 ? skip : []);
        }
      }
      const inner = strip(c.frame({ motion: 'idle', view: 'front', t }));
      return wrap(RF.personStanding(R, p.x, p.z, { inner, box: c.box({ motion: 'idle', view: 'front' }) }));
    }
    var R = null, OBJS = {};
    // 開門、洗衣服時拳頭要伸到哪（personSvg0 記下來，人畫好後照門把座標挪）
    // ── 走路：找路、走到第幾段跟 os_room_live 同一套
    const SPEED = (+opts.speed > 0 ? +opts.speed : 0.55), WALKK = SPEED / 0.55, PR = 0.13, CELL = 0.06;
    function feet(R, objs) { Object.values(objs).forEach(o => { o._foot = (o.footprint || []).map(q => floorAt(q[0], q[1], R)); }); }
    const camD = (R, x, z) => { const c = R.cam; return Math.hypot(x - c[0], c[1], z - c[2]); };
    function segNear(p, a, b) { const dx = b.x - a.x, dz = b.z - a.z, L = dx * dx + dz * dz, u = L ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / L)) : 0; return { x: a.x + dx * u, z: a.z + dz * u }; }
    function inPoly(p, P) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i].z > p.z) !== (P[j].z > p.z) && p.x < (P[j].x - P[i].x) * (p.z - P[i].z) / (P[j].z - P[i].z) + P[i].x) c = !c; return c; }
    function nearOn(P, p) { if (inPoly(p, P)) return p; let best = null, bd = 1e9; for (let i = 0; i < P.length; i++) { const q = segNear(p, P[i], P[(i + 1) % P.length]), d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; best = q; } } return best; }
    const composeAll = (R, objs, people) => { const od = LIVE.order(R, objs, people); return od.base + od.seq.map(e => e.svg).join('') + '</svg>'; };
    let gridRoom, gridKey, grid;
    function ground() {
      const key = JSON.stringify(st.items.map(i => [i.id, OBJS[i.id]?.flat, OBJS[i.id]?._foot]));
      if (gridRoom !== R || gridKey !== key) {
        const solid = {};
        for (const i of st.items) if (OBJS[i.id] && !catOf(i.type).hang) solid[i.id] = OBJS[i.id];
        grid = LIVE.occupancy(R, solid, CELL, PR);
        gridRoom = R; gridKey = key;
      }
      return grid;
    }
    const findPath = (R, objs, from, to, nearestFree, strict) =>
      LIVE.findPath(R, objs, from, to, nearestFree, { grid: ground(), cell: CELL, pr: PR, strict });
    function walkTo(p, to, then, nearestFree) {
      stopPerson(p);
      const path = findPath(R, OBJS, { x: p.x, z: p.z }, to, nearestFree), end = path[path.length - 1];
      let len = 0; for (let k = 1; k < path.length; k++) len += Math.hypot(path[k].x - path[k - 1].x, path[k].z - path[k - 1].z);
      const now = nowS();
      if (len < 0.03) { p.x = end.x; p.z = end.z; if (then) p.act = Object.assign({ t0: now, at: { x: end.x, z: end.z } }, then); }
      else p.walk = { path, len, t0: now, then };
    }
    const walkAt = (w, t) => LIVE.walkAt(w.path, t - w.t0, SPEED);
    function arrive(t) {
      let ch = false;
      st.people.forEach(p => {
        if (!p.walk || (t - p.walk.t0) * SPEED < p.walk.len) return;
        const e = p.walk.path[p.walk.path.length - 1]; p.x = e.x; p.z = e.z;
        if (p.walk.then) p.act = Object.assign({ t0: p.walk.t0 + p.walk.len / SPEED, at: { x: e.x, z: e.z } }, p.walk.then);
        p.walk = null; checkArrival(p); ch = true;
      });
      if (ch) later(() => { listOnly(); save(); }, 0);
    }
    function landWalk(p, at0) {
      if (!p.walk) return;
      const e = p.walk.path[p.walk.path.length - 1]; p.x = e.x; p.z = e.z;
      if (p.walk.then) p.act = Object.assign({ t0: at0, at: { x: e.x, z: e.z } }, p.walk.then);
      p.walk = null; checkArrival(p);
    }
    function settleAct(p, since) {
      const now = nowS();
      let left = Math.max(0, +since || 0);
      for (let k = 0; k < 12; k++) {
        if (p.walk) landWalk(p, now - left);
        const a = p.act; if (!a) return;
        if (a.t0 == null || a.t0 > now - left) a.t0 = now - left;
        const L = a.kind === 'read' && !a.seat && !a.tried ? .21 * actLen('read') : actLen(a.kind, a);
        if (!(L <= left)) return;
        chainNow(now);
        if (p.act === a && !p.walk) return;
        left = Math.max(0, left - L);
      }
    }
    function kitchenSpot(ob,k) {
      const s=ob && ob.spots;
      return s && (k==='dispenser' ? s.dispenser : k==='bottleSip' ? s.use : ['cupWash','dishDrop','washDish'].includes(k) ? s.wash : s.brew);
    }
    function kitchenActs(it) {
      const s=OBJS[it.id] && OBJS[it.id].spots, acts=actsOf(catOf(it.type));
      if (!s) return [];
      const seat=st.items.some(i=>i.type==='diningChair' || i.type==='sofa');
      return acts.filter(([k])=>{
        if (k==='chop' || k==='chopLap') return (k==='chop' ? st.items.some(i=>i.type==='diningChair') : seat) && s.cook && s.wash;
        if (k==='brew' || k==='brewLazy') return seat && s.brew && (k==='brewLazy' || s.wash);
        return ['bottleSip','dispenser','waterCup','washDish'].includes(k) && kitchenSpot(OBJS[it.id],k);
      });
    }
    const bedKey=id=>st.type+'|'+id;
    function bedMess() {
      const m=st.bedMess || st;
      return m.beds || (m.beds={});
    }
    function bedPerson(p,inner) {
      return '<g data-pid="'+p.id+'">'+inner+'</g>';
    }
    function sleepFrame(p,c) {
      const inner=RF.withOutfit(c,p.outfit==='pajamas'?p.outfit:null,()=>strip(indoorFrame(p,c,{motion:'idle',view:'front',t:.4,blink:1})));
      return p.act.night ? bedPerson(p,inner) : inner;
    }
    function bedWalk(p,n,kind) {
      const spot=OBJS[n.bed].spots.fold;
      walkTo(p,spot,{fid:n.bed,kind,night:n,slot:n.slot},true);
    }
    function goChange(p,n) {
      if (kitchenBusy(p,n.fid)) { stopPerson(p); p.bedWait=n; return; }
      const u=OBJS[n.fid].spots.use;
      walkTo(p,{x:u.x,z:u.z},{fid:n.fid,kind:'dress',night:n,dir:n.wake?'out':'in'});
    }
    function bedStart(p,it,k) {
      if (!['bedtime','bedClothed','wakeBed','wakeLazy'].includes(k)) return false;
      const wake=k==='wakeBed'||k==='wakeLazy', closet=st.items.find(i=>i.type==='wardrobe');
      const n={bed:it.id,fid:closet && closet.id,wake,own:p.outfit==='pajamas'?p.dayLook:p.outfit,slot:wake && p.act && p.act.slot!=null?p.act.slot:OBJS[it.id].spots.fold.slot};
      if (wake) {
        const now=nowS();
        stopPerson(p);
        p.act={t0:now,kind:'alarmOff',fid:it.id,slot:n.slot,night:n,lazy:k==='wakeLazy',at:OBJS[it.id].spots.fold};
      } else if (k==='bedtime' && closet && p.outfit!=='pajamas') goChange(p,n);
      else {
        if (k==='bedClothed') p.outfit=null;
        bedWalk(p,n,'lie');
      }
      sel=p.id; render(); return true;
    }
    function bedNext(p,a) {
      const n=a.night;
      if (!n) return false;
      a.chained=true;
      later(()=>{
        if (p.act!==a) return;
        stopPerson(p);
        if (a.kind==='dress') {
          if (n.wake) { p.outfit=n.own || null; delete p.dayLook; }
          else { p.dayLook=n.own; p.outfit='pajamas'; bedWalk(p,n,'lie'); }
        } else if (a.kind==='alarmOff' && a.lazy) {
          p.act={kind:'snooze',fid:n.bed,slot:n.slot,at:a.at,night:n,t0:nowS(),len:7};
        } else {
          const beds=bedMess(), key=bedKey(n.bed);
          if (a.kind==='alarmOff') bedWalk(p,n,'foldQuilt');
          else {
            if (a.kind==='snooze') beds[key]={by:p.who}; else delete beds[key];
            if (p.outfit==='pajamas' && n.fid && OBJS[n.fid]) goChange(p,n);
            else if (p.outfit==='pajamas') { p.outfit=n.own || null; delete p.dayLook; }
          }
        }
        listOnly(); save();
      },0);
      return true;
    }
    function kitchenBusy(p,id) {
      return st.people.some(q=>{
        const a=q.act || (q.walk && q.walk.then);
        return p!==q && a && (a.fid===id || a.sink===id);
      });
    }
    function kitchenStart(p,it,k,lap) {
      if (!['chop','washDish','bottleSip','dispenser','waterCup','brew','brewLazy'].includes(k)) return false;
      const kind=lap?'chopLap':k;
      if (!kitchenActs(it).some(x=>x[0]===kind)) return true;
      delete p.kitchenResult;
      if (kitchenBusy(p,it.id)) { stopPerson(p); p.kitchenWait={fid:it.id,kind}; return true; }
      if (k==='chop') {
        if (freeDiningChair(p) || (lap && freeSofaSeat(p))) return false;
        stopPerson(p); p.kitchenWait={fid:it.id,kind}; return true;
      }
      const ms=st.kitchenMess;
      if (k==='washDish' && ms && ms.cups) {
        const table=st.items.find(i=>i.id===ms.cupTable) || st.items.find(i=>i.type==='diningTable');
        const c=table && OBJS[table.id] && OBJS[table.id]._c;
        if (c) {
          walkTo(p,{x:c.x,z:c.z-(OBJS[table.id]._R || .26)-.18},{fid:table.id,kind:'getCups',sink:it.id,len:1.7,mirror:p.x<c.x},true);
          return true;
        }
      }
      const u=kitchenSpot(OBJS[it.id],k);
      walkTo(p,{x:u.x,z:u.z},{fid:it.id,kind:k,kitchen:true,lazy:k==='brewLazy'});
      sel=p.id; render(); return true;
    }
    function showKitchenMess(R,it,ob,ms) {
      const cups=it.id===ms.cupTable ? ms.cups : 0;
      const dishes=!st.rawKitchen && it.type==='kitchenCounter' && ob.spots.wash ? ms.dishes : 0;
      if (!cups && !dishes) return;
      let g='';
      if (cups && !st.people.some(p=>p.walk && p.walk.then && p.walk.then.load==='carryCup' && p.walk.then.kind==='washDish' || p.act && p.act.kind==='washDish' && p.act.load==='carryCup')) {
        const seat=seatSpot(ob,0), centre=ob._c || (seat && seat.from);
        if (!centre) return;
        for(let i=0;i<Math.min(3,cups);i++) {
          const q=R.project(centre.x-.12+i*.1,ob._H || ob.size.h,centre.z+.04);
          g+='<g class="rf-left-cup" transform="translate('+q[0]+' '+q[1]+')"><path d="M5 -12q10 0 1 8" stroke="#ac6757" stroke-width="2" fill="none"/><rect x="-7" y="-15" width="14" height="16" rx="4" fill="#ed9984" stroke="#8c5047"/><ellipse cy="-14" rx="6" ry="2" fill="#fff3df"/></g>';
        }
      }
      if (dishes) {
        const q=ob.spots.wash.basin;
        for(let i=0;i<Math.min(4,dishes);i++) g+='<ellipse class="rf-left-dish" cx="'+q[0]+'" cy="'+(q[1]-4*i)+'" rx="13" ry="5" fill="#f2ede8" stroke="#958779"/>';
      }
      ob.svg=ob.svg.replace(/<\/g>$/,g+'</g>');
    }
    function kitchenNext(p,a) {
      const k=a.kind;
      if (!['eat','eatLap','mealUp','coffeeSeat','brew','brewLazy','dishDrop','cupWash','getCups','waterCup','dispenser','bottleSip','washDish'].includes(k)) return false;
      if ((k==='eat' || k==='eatLap') && !a.sink) return false;
      a.chained=true;
      later(()=>{
        if (p.act!==a) return;
        const sink=a.sink || a.fid, at=a.at, now=nowS();
        const done=(result,table)=>{
          stopPerson(p);
          p.kitchenResult={result,table};
          if (result==='clean') st.drainAt=sink;
          if (!st.rawKitchen) {
            const ms=st.kitchenMess || (st.kitchenMess={});
            if (result==='drop') ms.dishes=(ms.dishes || 0)+1;
            if (result==='clean' && a.load!=='carryEmpty') ms.dishes=ms.cups=0;
            if (table!=null) { ms.cups=(ms.cups || 0)+1; ms.cupTable=table; }
          }
        };
        const tableId=type=>{const t=st.items.find(i=>i.type===type);return t && t.id;};
        if (k==='eat' || k==='eatLap') {
          p.act={kind:'mealUp',fid:a.fid,slot:a.slot,sink,lazy:a.lazy,at,t0:now,len:RF.ACTIONS.sitChair.len*.22};
        } else if (k==='brew' || k==='brewLazy') {
          if (!takeToSeat(p, {kind:'coffeeSeat',sink,lazy:a.lazy,load:'carryCup',len:RF.ACTIONS.sitChair.len*.58+RF.ACTIONS.sipCoffee.len})) {
            const u = kitchenSpot(OBJS[sink], 'washDish');
            if (u) walkTo(p, u, {fid:sink,kind:'cupWash',kitchen:true,load:'carryCup'});
            else done('return');
            hint('noSeat');
          }
        } else if (k==='coffeeSeat' && a.lazy) {
          const chair=st.items.find(i=>i.id===a.fid);
          done('cup',chair.parent || tableId('coffeeTable') || a.fid);
        } else if (k==='mealUp' || k==='coffeeSeat' || k==='getCups') {
          const u=kitchenSpot(OBJS[sink],'washDish'), cup=k!=='mealUp';
          if (u) walkTo(p,{x:u.x,z:u.z},{fid:sink,kind:k==='coffeeSeat'?'cupWash':a.lazy?'dishDrop':'washDish',kitchen:true,load:cup?'carryCup':'carryEmpty'});
          else done('left',tableId('diningTable'));
        } else if (k==='dishDrop') {
          done('drop',tableId('diningTable'));
          const D=R.dims;
          walkTo(p,{x:(D.iL+D.iR)/2,z:(D.iF+D.iB)/2},null,true);
        }
        else {
          done(k==='washDish'?'clean':'return');
          if (k==='washDish') walkTo(p,{x:(R.dims.iL+R.dims.iR)/2,z:(R.dims.iF+R.dims.iB)/2},null,true);
        }
        listOnly(); save();
      },0);
      return true;
    }
    function chain(t) {
      st.people.forEach(p => {
        if (p.act && p.act.kind==='alarmOff' && t-p.act.t0<1.85) { const beat=Math.floor((t-p.act.t0)/.62); if (beat!==p.act.beat) { p.act.beat=beat; window.OS_RAW_SFX?.play('post'); } }
        if (p.bedWait && !kitchenBusy(p,p.bedWait.fid)) { const w=p.bedWait; delete p.bedWait; goChange(p,w); }
        if (p.kitchenWait && !kitchenBusy(p,p.kitchenWait.fid)) { const w=p.kitchenWait; delete p.kitchenWait; const it=st.items.find(i=>i.id===w.fid); if(it) doAct(p,it,w.kind); }
        if (p.act && p.act.meal && p.act.kind === 'cook' && p.act.endAt == null) p.act.endAt = (p.act.t0 || 0) + actLen('cook');
        if (p.act && p.act.kind === 'tv' && p.act.carry && !p.act.chained && p.act.endAt != null && actT(p, t) >= actLen('tv') - 0.02) { const a = p.act; a.chained = true; later(() => { if (p.act === a) { putRemoteBack(p, null); listOnly(); save(); } }, 0); }
        if (p.act && (p.act.kind === 'soak' || p.act.kind === 'shower') && !p.act.chained && p.act.robe == null) { const hk = st.items.find(robeFree); p.act.robe = hk ? hk.id : 0; if (hk && p.act.endAt == null) p.act.endAt = (p.act.t0 || 0) + actLen(p.act.kind); }   if (p.act && p.act.kind === 'shower' && !p.act.chained && p.act.hair == null) { const a = p.act, rk = st.items.some(i => i.type === 'towelRack'), sk = st.items.some(i => i.type === 'bathSink'); a.hair = a.lazy ? 'wet' : a.blow && sk ? 'blow' : rk ? 'towel' : sk ? 'blow' : 'wet'; if (a.endAt == null) a.endAt = (a.t0 || 0) + actLen('shower'); }
        if (p.act?.kind === 'read' && !p.act.seat && !p.act.tried && actT(p, t) >= .21 * actLen('read')) {
          p.act.tried = true;
          if (takeToSeat(p, { kind: 'read', fid: p.act.fid })) return;
        }
        const a = p.act; if (!a || a.chained || (a.pace?a.pace.at+(t-a.pace.at)*a.pace.rate:t) - (a.t0 || 0) < actLen(a.kind, a)) return;
        if (entryNext(p,a) || bedNext(p,a)) return;
        if (kitchenNext(p,a)) return;
        if ((a.kind === 'soak' || (a.kind === 'shower' && !a.hair)) && a.robe && actT(p, t) >= actLen(a.kind) - 0.02) { a.chained = true; later(() => { if (p.act !== a) return; const hk = st.items.find(i => i.id === a.robe); stopPerson(p); if (robeFree(hk)) doAct(p, hk, 'robe'); listOnly(); save(); }, 0); }   if (a.kind === 'shower' && a.hair && actT(p, t) >= actLen('shower') - 0.02) { a.chained = true; later(() => { if (p.act !== a) return; stopPerson(p); const it = a.hair === 'wet' ? null : st.items.find(i => i.type === (a.hair === 'blow' ? 'bathSink' : 'towelRack')); if (it) { doAct(p, it, a.hair === 'blow' ? 'blow' : 'dryHair'); const th = p.walk ? p.walk.then : p.act; if (th) th.robe = a.robe; } else { p.wet = Date.now(); const hk = a.robe && st.items.find(i => i.id === a.robe); if (robeFree(hk)) doAct(p, hk, 'robe'); } listOnly(); save(); }, 0); }
        if (a.kind === 'hang') { a.chained = true; later(() => { if (p.act !== a) return; const r = st.items.find(i => i.id === a.fid); if (r && r.opt.clothes === false) r.opt.one = true; stopPerson(p); const o = OBJS[a.fid] && OBJS[a.fid].spots.out; if (o) walkTo(p, { x: o.x, z: o.z }, null, true); listOnly(); save(); }, 0); }
        if (a.kind === 'laundry') { a.chained = true; later(() => { if (p.act !== a) return; const w = st.items.find(i => i.id === a.fid), b = a.basket && st.items.find(i => i.id === a.basket); if (w) { w.opt.clothes = true; w.opt.running = true; } if (b) b.opt.clothes = false; stopPerson(p); listOnly(); save(); }, 0); }
        if (a.kind === 'robe') { a.chained = true; later(() => { if (p.act === a) { p.outfit = a.dir === 'out' ? (isBath(p.outfit) && p.outfit.prev || null) : { kind: 'bath', hook: a.fid, prev: p.outfit || null }; stopPerson(p); listOnly(); save(); } }, 0); }
        if (a.kind === 'chop') { a.chained = true; later(() => { if (p.act !== a) return; const it = st.items.find(i => i.id === a.fid), ob = OBJS[a.fid]; if (!it || !ob || !ob.spots.cook) { stopPerson(p); return; } stopPerson(p); walkTo(p, { x: ob.spots.cook.x, z: ob.spots.cook.z }, { fid: it.id, kind: 'toPot', meal: true, lap: a.lap }); listOnly(); save(); }, 0); }
        const nextAt = (k) => { a.chained = true; later(() => { if (p.act !== a) return; p.act = { t0: nowS(), at: a.at, fid: a.fid, kind: k, meal: true, lap: a.lap }; listOnly(); save(); }, 0); };
        if (a.kind === 'toPot') nextAt('cook');
        if (a.kind === 'remoteGet') {
          a.chained = true;
          later(() => {
            if (p.act !== a) return;
            if (!takeToSeat(p, { ...a.next, carry: a.fid })) { putRemoteBack(p, null); hint('noSofa'); }
            listOnly(); save();
          });
        }
        if (a.kind === 'remoteBack') { a.chained = true; later(() => { if (p.act !== a) return; const nx = a.next, it = nx && st.items.find(i => i.id === nx.fid); stopPerson(p); if (it) doAct(p, it, nx.kind); listOnly(); save(); }, 0); }
        if (a.kind === 'cook' && a.meal) { a.chained = true; later(() => { if (p.act !== a) return; const ob = OBJS[a.fid], sp = ob && (ob.spots.plate || ob.spots.cook); stopPerson(p); walkTo(p, { x: sp.x, z: sp.z }, { fid: a.fid, kind: 'plate', meal: true, lap: a.lap }); listOnly(); save(); }, 0); }
        if (a.kind === 'plate') { a.chained = true; later(() => { if (p.act !== a) return; const so = a.lap ? freeSofaSeat(p) : null, ch = so ? null : freeDiningChair(p); stopPerson(p); if (so && chars[p.who]) walkTo(p, seatSpot(OBJS[so.it.id], so.slot).from, { fid: so.it.id, kind: 'eatLap', sink:a.fid, lazy:a.lap, slot: so.slot, meal: true, len: lapLen(chars[p.who]) }); else if (ch && chars[p.who]) walkTo(p, OBJS[ch.id].spots.sit.from, { fid: ch.id, kind: 'eat', sink:a.fid, lazy:a.lap, meal: true, len: eatPlan(chars[p.who]).len }); listOnly(); save(); }, 0); }
        if (a.kind === 'wash' || a.kind === 'face') { const tw = st.items.find(i => i.type === 'towelRack'); if (!tw) return; a.chained = true; later(() => { if (p.act === a) { doAct(p, tw, 'dry'); save(); } }, 0); }
        if (a.kind === 'shoes') { a.chained = true; later(() => { if (p.act === a) { p.shoes = a.dir === 'out' ? null : 'slide'; stopPerson(p); if (a.home && a.dir !== 'out') { homeNext(p, 'door'); render(); } listOnly(); save(); } }, 0); }
        if (a.kind === 'dress') { a.chained = true; later(() => { if (p.act === a) { p.outfit = a.dir === 'out' ? null : 'home'; stopPerson(p); listOnly(); save(); } }, 0); }
        if (a.kind === 'lamp') { a.chained = true; later(() => { if (p.act === a) { const it = st.items.find(i => i.id === a.fid); if (it) it.opt.on = a.dir === 'on'; stopPerson(p); listOnly(); save(); } }, 0); }
        if (a.kind === 'doorOut') { a.chained = true; later(() => { if (p.act !== a) return; const it = st.items.find(i => i.id === a.fid); if (it && goesElsewhere(it) && !travel) { goThrough(p, it); return; } p.out = { fid: a.fid }; p.act = null; p.x = a.plan.I.x; p.z = a.plan.I.z; if (travel) travel(p, it); listOnly(); save(); }, 0); }
        if (a.kind === 'doorIn') { a.chained = true; later(() => { if (p.act === a) { p.act = null; p.x = a.plan.S.x; p.z = a.plan.S.z; if (a.home) { homeNext(p, 'shoes'); render(); } listOnly(); save(); } }, 0); }
        if (a.kind === 'dry') { a.chained = true; later(() => { if (p.act === a) { stopPerson(p); listOnly(); save(); } }, 0); }   if (a.kind === 'dryHair' || a.kind === 'blow') { a.chained = true; later(() => { if (p.act !== a) return; p.wet = null; const hk = a.robe && st.items.find(i => i.id === a.robe); stopPerson(p); if (robeFree(hk)) doAct(p, hk, 'robe'); listOnly(); save(); }, 0); }
      });
    }
    function stopPerson(p) {
      delete p.bedWait;
      delete p.kitchenWait;
      const t = nowS();
      if (p.walk) { const w = walkAt(p.walk, t); p.x = w.x; p.z = w.z; p.walk = null; }
      if (p.act) { if (p.act.at) { p.x = p.act.at.x; p.z = p.act.at.z; } p.act = null; }
    }
    function floorAt(sx, sy, RR) {
      const R = RR, D = R.dims; let x = (D.iL + D.iR) / 2, z = (D.iF + D.iB) / 2;
      for (let i = 0; i < 30; i++) {
        const p = R.project(x, 0, z), px = R.project(x + .01, 0, z), pz = R.project(x, 0, z + .01);
        const a = (px[0] - p[0]) / .01, b = (pz[0] - p[0]) / .01, c = (px[1] - p[1]) / .01, d = (pz[1] - p[1]) / .01, det = a * d - b * c;
        if (!det) break; const ex = sx - p[0], ey = sy - p[1]; x += (d * ex - b * ey) / det; z += (-c * ex + a * ey) / det;
      }
      return { x: Math.max(D.iL, Math.min(D.iR, x)), z: Math.max(D.iF, Math.min(D.iB, z)) };
    }
    function removeItem(id) {
      const kids = st.items.filter(i => i.parent === id).map(i => i.id);
      st.items = st.items.filter(i => i.id !== id && !kids.includes(i.id));
      st.people.forEach(p => { if (p.act && (p.act.fid === id || kids.includes(p.act.fid))) p.act = null; });
      sel = null; render();
    }
    function doAct(p, it, kind) { let lap = false, lazy = false; if (kind === 'chopLap') { kind = 'chop'; lap = true; } if (kind === 'toiletLazy') { kind = 'toilet'; lazy = true; } let blow = false; if (kind === 'showerLazy') { kind = 'shower'; lazy = true; } if (kind === 'showerBlow') { kind = 'shower'; blow = true; }
      if (kind === 'tv' && p.act?.kind === 'tv' && p.act.fid === it.id) return;
      if (kind !== 'remoteBack' && putRemoteBack(p, { fid: it.id, kind: lap ? 'chopLap' : kind })) return;
      if (entryStart(p,it,kind)) return;
      if (kitchenStart(p,it,kind,lap)) return;
      if (bedStart(p,it,kind)) return;
      if (kind === 'robe' && !isBath(p.outfit) && !robeFree(it)) { hint(it.opt.robe === false ? 'noRobe' : 'robeTaken'); return; }
      if ((kind === 'soak' || kind === 'shower') && isBath(p.outfit)) p.outfit = p.outfit.prev || null; if (kind === 'soak' || kind === 'shower') p.wet = null;
      const direct = (kind === 'sit' || kind === 'phone' || kind === 'nap') && ['sofa','diningChair'].includes(it.type);
      const chosen = direct && pickSeat(p, kind, it);
      if (direct && (!chosen || (kind === 'nap' && (chosen.slot !== 0 || Object.keys(sofaTaken(it.id,p).used).length)))) { hint('noSeat'); return; }
      const bySeat = (it.type === 'sofa' && (kind === 'sit' || kind === 'nap' || kind === 'phone')) || (kind === 'tv' && it.type === 'tvStand') || (kind === 'lie' && it.type === 'doubleBed');
      if (kind === 'read' && st.people.some(q => q !== p && (q.act?.fid === it.id || q.walk?.then?.fid === it.id))) { hint('bookTaken'); return; }
      if (!direct && !bySeat && !p.threshold && !(kind==='doorOut' && it.opt.to==='outside')) st.people.forEach(q => { if (q !== p && q.act && q.act.fid === it.id) stopPerson(q); if (q !== p && q.walk && q.walk.then && q.walk.then.fid === it.id) q.walk.then = null; });
      if (kind === 'doorOut' || kind === 'doorIn') {
        if (kind === 'doorOut' && p.out) return;
        if (kind === 'doorOut' && DORM && it.opt.to === 'dormPick' && !p._picked) return dormPick(p, it);
        const P = doorPlan(it, kind); if (!P) return;
        const then = { fid: it.id, kind, door: P.door, plan: P, len: P.len };
        if (kind === 'doorIn' && it.opt.to === 'outside') then.home = true;
        if (kind === 'doorOut') walkTo(p, P.S, then);
        else { stopPerson(p); p.out = null; p.x = P.S.x; p.z = P.S.z; p.act = Object.assign({ t0: nowS(), at: P.S }, then); }
        sel = p.id; render(); return;
      }
      let ch = kind === 'game' && it.type === 'deskPC' ? st.items.find(x => x.parent === it.parent && (x.type === 'gamingChair' || x.type === 'deskChair')) : null, slot = null;
      if (direct && it.type === 'sofa' && kind !== 'nap') slot = chosen.slot;
      if (kind === 'lie' && it.type === 'doubleBed') slot = claimSlot(it, p);
      if (kind === 'tv' && it.type === 'tvStand') {
        const so = tvSofa(p);
        if (!so) { hint('noSofa'); return; }
        ch = so.it; slot = so.slot;
      }
      const ob = (ch && OBJS[ch.id]) || OBJS[it.id]; let goal = null;
      if (ob && ob.spots) goal = kind === 'shoes' ? (ob.spots.shoes || ob.spots.use) : kind === 'blockDoor' || kind === 'fridge' || kind === 'snack' || kind === 'lamp' || kind === 'read' || kind === 'dress' || kind === 'trash' || kind === 'sweep' || kind === 'mop' ? ob.spots.use : kind === 'robe' ? ob.spots.take : kind === 'hang' ? ob.spots.hang : kind === 'laundry' ? (ob.spots.load || ob.spots.use) : kind === 'cook' ? ob.spots.cook : kind === 'chop' ? ob.spots.chop : kind === 'washDish' ? ob.spots.wash : kind === 'nap' ? ob.spots.nap.from : kind === 'sit' || kind === 'toilet' || kind === 'tv' || kind === 'game' || kind === 'write' || kind === 'phone' ? seatSpot(ob, slot).from : kind === 'brush' || kind === 'wash' || kind === 'dry' ? ob.spots[kind] : kind === 'face' || kind === 'blow' ? ob.spots.wash : kind === 'dryHair' ? ob.spots.dry : kind === 'soak' || kind === 'shower' ? ob.spots.bath.stand : null;
      const now = nowS(), tvSeat = kind === 'tv' && it.type === 'tvStand' ? ch.id : null, seatNew = tvSeat != null ? seatKey(tvSeat, slot) : slot != null ? seatKey(it.id, slot) : seatOf(kind, it);
      const rmMine = tvSeat != null && !remoteClaimed(p);
      const withSlot = o => { if (slot != null) o.slot = slot; if (tvSeat != null) o.rm = rmMine; return o; };
      const rt = rmMine && remoteTableFor(tvSeat, slot);
      if (rmMine && !rt) { hint('noRemote'); return; }
      if (goal && seatNew != null && seatedOn(p, now) === seatNew && !rmMine) {
        p.act = withSlot(Object.assign({ t0: now - seatedStart(kind), at: p.act.at || goal, fid: it.id, kind }, tvSeat != null ? { seat: tvSeat } : {}));
        sel = p.id; render(); return;
      }
      if (tvSeat != null) {
        const sp = rt && remoteSpot(rt.it.id, p.walk ? walkAt(p.walk, now) : p.act?.at || p);
        if (rmMine && !sp) { hint('noRemote'); return; }
        if (sp) { stopPerson(p); walkTo(p, { x: sp.x, z: sp.z }, { fid: rt.it.id, kind: 'remoteGet', mirror: sp.mirror, next: withSlot({ fid: it.id, kind, seat: tvSeat }) }); sel = p.id; render(); return; }
        takeToSeat(p, withSlot({ fid: it.id, kind, seat: tvSeat })); sel = p.id; render(); return;
      }
      if (chosen) goal = chosen.end;
      if (kind === 'lie' && slot != null && ob && ob.spots && ob.spots.lies) goal = Object.assign({ free: true }, ob.spots.lies[slot].from);
      if (!goal && ob && ob._foot && ob._foot.length) goal = { x: ob._foot.reduce((a, q) => a + q.x, 0) / ob._foot.length, z: ob._foot.reduce((a, q) => a + q.z, 0) / ob._foot.length, free: true };
      walkTo(p, goal ? { x: goal.x, z: goal.z } : { x: p.x, z: p.z }, kind === 'blockDoor' ? { fid: it.id, kind, door: goal && goal.door || '' } : kind === 'shoes' ? { fid: it.id, kind, dir: p.shoes ? 'out' : 'in' } : kind === 'dress' ? { fid: it.id, kind, dir: p.outfit ? 'out' : 'in' } : kind === 'robe' ? { fid: it.id, kind, dir: isBath(p.outfit) ? 'out' : 'in' } : kind === 'lamp' ? { fid: it.id, kind, dir: it.opt.on ? 'off' : 'on' } : withSlot({ fid: it.id, kind }), goal && goal.free);
      if (lap) { const th = p.walk ? p.walk.then : p.act; if (th) th.lap = true; }  if (lazy) { const th = p.walk ? p.walk.then : p.act; if (th) th.lazy = true; }  if (blow) { const th = p.walk ? p.walk.then : p.act; if (th) th.blow = true; }
      sel = p.id; render();
    }
    function switchTo(to) {
      const from = st.type;
      if (layoutKey(to) !== layoutKey(from)) {
        st.people.forEach(p => { if (p.walk || (p.act && (p.act.kind === 'doorOut' || p.act.kind === 'doorIn'))) stopPerson(p); });
        st[layoutKey(from)] = { items: st.items, nid: st.nid, people: st.people, type: from };
        const other = st[layoutKey(to)];
        st.items = other ? other.items : (SPECIAL[to] ? SPECIAL[to].def() : []); st.nid = Math.max(st.nid, other ? other.nid : 8, 8);
        st.people = (other && other.people) || [];
        st.people.forEach(p => { if (!chars[p.who]) need(p.who); });
      }
      st.type = to; sel = null; pending = null;
    }
    // 點到的地方 → 擺法（工作台 optAt）；擺放規則：拖曳、轉 90 度、疊到別件放不下（12-13）
    function optAt(type, f, opt) {
      const D = R.dims, c = catOf(type), k = c.kind, ok = c.walls || ['back', 'leftWall', 'rightWall'];
      const dist = { back: D.iB - f.z, leftWall: f.x - D.iL, rightWall: D.iR - f.x }, wall = ok.slice().sort((a, b) => dist[a] - dist[b])[0];
      if (type === 'desk') {
        const place = wall === 'back' ? (f.x < (D.iL + D.iR) / 2 ? 'backLeft' : 'backRight') : wall;
        const w = rf(type)(R, Object.assign({}, opt, { place, along: 0 })).size.w;
        const gap = opt?.gap ?? .04, span = wall === 'back' ? D.iR - D.iL : D.iB - D.iF;
        const at = wall !== 'back' ? D.iB - f.z : place === 'backLeft' ? f.x - D.iL : D.iR - f.x;
        return { place, along: Math.max(0, Math.min(span - 2 * gap - w, Math.round((at - gap - w / 2) * 100) / 100)) };
      }
      if (k === 'corner') return { place: wall === 'back' ? (f.x < (D.iL + D.iR) / 2 ? 'backLeft' : 'backRight') : wall };
      if (k === 'free') return { at: { x: f.x, z: f.z } };
      let W = 0.5; try { const o = rf(type)(R, { place: wall, along: 0 }); W = +(o.size && o.size.w) || 0.5; } catch (e) { }
      const along = wall === 'back' ? f.x - D.iL - W / 2 : D.iB - f.z - W / 2;
      return { place: wall, along: Math.max(0, Math.round(along * 100) / 100) };
    }
    const CLASH_PAD = 0.02;
    function defaultOptsOf(c) { return Object.fromEntries((c.opts || []).map(o => [o[0], o[2]])); }
    function footBox(ob) {
      if (!ob || ob.flat || !ob.footprint || !ob.footprint.length) return null;
      const f = ob.footprint.map(q => floorAt(q[0], q[1], R)), xs = f.map(q => q.x), zs = f.map(q => q.z);
      return [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    }
    function hangSpan(ob, opt) { const a = +(opt && opt.along) || 0; return { place: opt && opt.place, a0: a, a1: a + (+(ob && ob.size && ob.size.w) || 0.5) }; }
    function winSpans() { const s = SPECIAL[st.type]; return (s && s.wins) || []; }
    function probeOf(it, opt) {
      const out = []; let ob = null;
      try { ob = rf(it.type)(R, opt); } catch (e) { return out; }
      if (!ob) return out;
      out.push({ id: it.id, type: it.type, ob, opt });
      st.items.forEach(k => { if (k.parent !== it.id) return; try { const kb = rf(k.type)(R, ob, k.opt); if (kb) out.push({ id: k.id, type: k.type, ob: kb, opt: k.opt }); } catch (e) { } });
      return out;
    }
    // 凸底面沿雙方每一條邊的法線投影，保留原本容許的接縫。
    function overlaps(a, b) {
      for (const poly of [a, b]) for (let i = 0; i < poly.length; i++) {
        const p = poly[i], q = poly[(i + 1) % poly.length], dx = q.x - p.x, dz = q.z - p.z;
        const pad = CLASH_PAD * Math.hypot(dx, dz);
        if (!pad) continue;
        const project = v => v.x * dz - v.z * dx, u = a.map(project), v = b.map(project);
        if (Math.max(...u) <= Math.min(...v) + pad || Math.max(...v) <= Math.min(...u) + pad) return false;
      }
      return true;
    }
    function clashOf(it, opt) {
      const mine = probeOf(it, opt), ids = new Set(mine.map(m => m.id));
      for (const m of mine) {
        const hang = !!catOf(m.type).hang, mb = hang ? null : footBox(m.ob), ms = hang ? hangSpan(m.ob, m.opt) : null;
        if (!mb && !ms) continue;
        if (hang) for (const w of winSpans()) if (w.place === ms.place && w.a0 < ms.a1 - CLASH_PAD && w.a1 > ms.a0 + CLASH_PAD) return 'window';
        const local = mb && ground().nearby(mb);
        const poly = mb && m.ob.footprint.map(q => floorAt(q[0], q[1], R));
        for (const o of st.items) {
          if (local && !local.has(String(o.id))) continue;
          if (ids.has(o.id) || !OBJS[o.id] || !!catOf(o.type).hang !== hang) continue;
          if (hang) { const os = hangSpan(OBJS[o.id], o.opt); if (os.place === ms.place && os.a0 < ms.a1 - CLASH_PAD && os.a1 > ms.a0 + CLASH_PAD) return o.id; continue; }
          if (overlaps(poly, OBJS[o.id]._foot)) return o.id;
        }
      }
      return null;
    }
    function clashMsg(id) { if (id === 'window') return '那裡是窗戶，掛不了'; const o = st.items.find(i => i.id === id); return '那裡會疊到「' + (o ? catOf(o.type).name : '別的家具') + '」，放不下'; }
    function tryPlace(it, opt) { const hit = clashOf(it, opt); if (hit != null) return { ok: false, hit }; it.opt = opt; return { ok: true }; }
    function canTurn(it) { const c = catOf(it.type); return !it.parent && c.kind === 'free' && c.turn != null; }
    function turnOpt(it) { const c = catOf(it.type), r = it.opt.rot == null ? c.turn : +it.opt.rot; return Object.assign({}, it.opt, { rot: (((Math.round(r / 90) + 1) * 90) % 360 + 360) % 360 }); }
    function addItem(c, f) {
      if (c.kind === 'child') {
        const pars = st.items.filter(i => i.type === c.parent);
        if (!pars.length) return { ok: false, msg: '先擺一件「' + catOf(c.parent).name + '」' };
        const par = pars.find(p => st.items.filter(i => i.parent === p.id && (c.slot ? catOf(i.type).slot === c.slot : i.type === c.type)).length < c.max) || pars[pars.length - 1];
        if (c.slot) st.items = st.items.filter(i => !(i.parent === par.id && catOf(i.type).slot === c.slot));
        const same = st.items.filter(i => i.parent === par.id && i.type === c.type);
        if (same.length >= c.max) { if (c.max === 1) st.items = st.items.filter(i => !same.includes(i)); else return { ok: false, msg: '這張' + catOf(c.parent).name + '已經有 ' + c.max + ' 張' + c.name + '了。' }; }
        const it = { id: st.nid++, type: c.type, parent: par.id, opt: c.type === 'diningChair' ? { side: same.some(i => i.opt.side === 'right') ? 'left' : 'right' } : {} };
        st.items.splice(st.items.indexOf(par) + 1, 0, it); return { ok: true, it };
      }
      const it = { id: st.nid, type: c.type, opt: Object.assign(defaultOptsOf(c), optAt(c.type, f)) };
      const hit = clashOf(it, it.opt); if (hit != null) return { ok: false, hit };
      st.nid++; st.items.push(it); return { ok: true, it };
    }
    function badSvg(svg) { return '<g filter="url(#rbBad)"><defs><filter id="rbBad" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0.55 0.55 0.2 0 0.25  0.1 0.12 0.06 0 0.02  0.1 0.12 0.06 0 0.02  0 0 0 1 0"/></filter></defs>' + svg + '</g>'; }

    // ── 長凳（積木 spec.seats）、坐地上：正面坐（RF.ACTIONS.sitBench），同辦公室小樣那套。
    //   站位＝坐墊靠鏡頭那邊外面 0.2；屁股＝坐墊前緣再往外 fwd、再抬高 lift（坐太裡面鞋會壓在坐墊上、腳沒垂下來）。
    //   坐好後在 stay 那段繞；要站起來＝記 upAt，從坐好那段的尾巴播到底才放開（站好前叫他做別的，排在 next，站好再做）。
    const camDist = RF._kit.camDist;
    // 辦公椅（積木 spec.seat，單一坐位）：椅子在桌子和後牆中間，椅前到桌後放不下站位，站位改在椅子左右兩邊外 0.2
    //   （挑不在別件家具底下、離人近的那邊），屁股點照長凳同一套 fwd／lift，坐墊高＝seat.y、前緣＝椅深。
    function chairSeat(ob, from) {
      const sp = ob.spec, s = sp.seat, F = ob.frame, cd = q => camDist(R, q);
      const near = cd(F.at(sp.w / 2, sp.d + 0.3, 0)) < cd(F.at(sp.w / 2, -0.3, 0));
      const fwd = s.fwd != null ? s.fwd : 0.08, lift = s.lift != null ? s.lift : 0.12;
      const seat = F.at(s.x, near ? sp.d + fwd : -fwd, s.y + lift);
      const free = q => !Object.values(OBJS).some(o => o !== ob && !o.flat && o._foot && o._foot.length > 2 && inPoly(q, o._foot));
      const cands = [-0.2, sp.w + 0.2].map(x => { const a = F.at(x, s.z, 0); return { x: a[0], z: a[2] }; }).filter(free);
      if (!cands.length) return [];
      const f = from || cands[0], stand = cands.reduce((b, q) => Math.hypot(q.x - f.x, q.z - f.z) < Math.hypot(b.x - f.x, b.z - f.z) ? q : b);
      // 屁股點貼著桌子後緣、垂下的腳伸進桌子底下：排前後時人的點落在桌子占的地上，會被當成在桌子前面。
      //   往鏡頭那邊 0.15 那一點底下的家具（桌子；桌上的東西跟著桌子排）一律畫在人前面。
      const pr = F.at(s.x, near ? sp.d + fwd + 0.15 : -fwd - 0.15, 0), pq = { x: pr[0], z: pr[2] };
      const before = Object.keys(OBJS).filter(k => OBJS[k] !== ob && !OBJS[k].flat && OBJS[k]._foot && OBJS[k]._foot.length > 2 && inPoly(pq, OBJS[k]._foot));
      return [{ from: stand, stand, seat, view: 'front', before }];
    }
    function seatsOf(ob, from) {
      const sp = ob.spec, F = ob.frame, cd = q => camDist(R, q);
      if (!sp.seats) return chairSeat(ob, from);
      const near = cd(F.at(sp.w / 2, sp.d + 0.3, 0)) < cd(F.at(sp.w / 2, -0.3, 0));
      return sp.seats.map(s => {
        const fwd = s.fwd != null ? s.fwd : 0.08;
        const lift = s.lift != null ? s.lift : 0.12;
        const st = F.at(s.x, near ? sp.d + 0.2 : -0.2, 0), seat = F.at(s.x, near ? sp.d + fwd : -fwd, sp.h + lift);
        return { from: { x: st[0], z: st[2] }, stand: { x: st[0], z: st[2] }, seat, view: 'front' };
      });
    }
    const benchBusy = (p, a, t, next) => { if (a.upAt == null) a.upAt = t; if (next) a.next = next; };
    // 點有坐位的那件：沒坐＝走到最近的空位坐下；已經坐在這件＝站起來
    //   phone＝坐下後滑手機（benchPhone：坐法同長凳，畫的時候換 ACTIONS.benchPhone、兩拳中間畫手機）
    function goSit(p, fid, phone) {
      const t = nowS(), ob = OBJS[fid]; if (!ob || !ob.spec || !(ob.spec.seats || ob.spec.seat)) return;
      if (p.act && p.act.kind === 'bench') { if (p.act.fid === fid) { if (p.act.upAt == null) p.act.upAt = t; } else benchBusy(p, p.act, t, [fid, phone ? 'benchPhone' : 'bench']); return; }
      const taken = new Set(st.people.filter(q => q !== p).map(q => { const a = q.act || (q.walk && q.walk.then); return a ? a.fid + '/' + a.slot : ''; }));
      const from = p.walk ? walkAt(p.walk, t) : { x: p.x, z: p.z }, spots = seatsOf(ob, from);
      let best = -1, bd = Infinity;
      spots.forEach((s, i) => { if (taken.has(fid + '/' + i)) return; const d = Math.hypot(s.stand.x - from.x, s.stand.z - from.z); if (d < bd) { bd = d; best = i; } });
      if (best < 0) return;
      const sp = spots[best];
      walkTo(p, sp.stand, Object.assign({ kind: 'bench', fid, slot: best, spot: sp }, phone ? { phone: true } : {}));
    }
    // 點地板：坐著＝站起來；LV.floorSit 那條靠牆的地板＝走過去、背靠牆坐地上（後牆臉朝鏡頭；左右牆側面、臉朝房間中間）；其他＝走過去
    function floorClick(p, pt) {
      const t = nowS();
      if (p.act && p.act.kind === 'bench') { benchBusy(p, p.act, t, null); return; }
      const LV = SPECIAL[st.type] && SPECIAL[st.type].lv, Dm = R.dims, fs = LV && LV.floorSit, fw = Math.sign(Dm.iF - Dm.iB);
      if (fs && Math.abs(pt.z - Dm.iB) < 0.5 && pt.x >= fs.x0 && pt.x <= fs.x1) {
        const z = Dm.iB + fw * fs.gap, s = { x: pt.x, z: z + fw * 0.3 };
        return walkTo(p, s, { kind: 'bench', fid: null, slot: 'floor', spot: { from: s, stand: s, seat: [pt.x, fs.lift, z], view: 'front', lab: 'front' } });
      }
      const sd = fs && fs.sides;
      if (sd) for (const [k, wx] of [['left', Dm.iL], ['right', Dm.iR]]) {
        const rg = sd[k], inn = Math.sign((Dm.iL + Dm.iR) / 2 - wx);
        if (!rg || Math.abs(pt.x - wx) >= 0.5 || pt.z < rg[0] || pt.z > rg[1]) continue;
        const x = wx + inn * sd.gap, s = { x: x + inn * 0.3, z: pt.z };
        const a0 = R.project(x, 0, pt.z), a1 = R.project(x + inn * 0.3, 0, pt.z);
        return walkTo(p, s, { kind: 'bench', fid: null, slot: 'floor', spot: { from: s, stand: s, seat: [x, sd.lift, pt.z], view: 'side', mirror: a1[0] > a0[0], lab: 'side', floor: { x, z: pt.z } } });
      }
      walkTo(p, pt, null);
    }
    const benchAt = (a, t) => { const A = RF.ACTIONS.sitBench, L = A.len, s0 = A.stay[0] * L, s1 = A.stay[1] * L, e = t - a.t0; return a.upAt != null ? s1 + (t - a.upAt) : e < s0 ? e : s0 + ((e - s0) % (s1 - s0)); };
    // 站起來播完：放開、站在站位上；有排著的事就接著做
    function benchTick(t) {
      st.people.forEach(p => {
        const a = p.act; if (!a || a.kind !== 'bench' || a.upAt == null || (a.spot.lab ? labFloorAt(a, t) > 0 : benchAt(a, t) < RF.ACTIONS.sitBench.len)) return;
        p.act = null; p.x = a.spot.stand.x; p.z = a.spot.stand.z;
        if (a.next) { const it = st.items.find(i => String(i.id) === String(a.next[0])); if (it) act(p, it, a.next[1]); }
      });
    }
    function benchSvg(R, p, objs, t, c) {
      if (p.act.spot.lab) return floorSvg(R, p, t, c);
      const a = p.act, at = benchAt(a, t), AID = a.phone && RF.ACTIONS.benchPhone ? 'benchPhone' : 'sitBench';
      const key = RF.installAction(c, AID, {}), pos = RF.actionSeat('sitBench', at, a.spot);
      const vw = a.spot.view || 'front', inner = phoneFront(strip(c.frame({ motion: key, view: vw, t: at, expr: a.phone ? RF.actionExpr(AID, at) || undefined : undefined })), AID, at);
      // 坐地上：衣櫥地上影子坐下時會拿掉（坐椅子時影子在椅子下），屁股那點補一塊地上影子，不然看起來浮著
      let sh = '';
      if (a.slot === 'floor') { const cc = R.project(pos.x, 0, pos.z), l = R.project(pos.x - 0.16, 0, pos.z), r = R.project(pos.x + 0.16, 0, pos.z), rx = Math.abs(r[0] - l[0]) / 2;
        sh = '<ellipse cx="' + cc[0].toFixed(1) + '" cy="' + (cc[1] + rx * 0.12).toFixed(1) + '" rx="' + rx.toFixed(1) + '" ry="' + (rx * 0.32).toFixed(1) + '" fill="#3a2018" opacity="' + (0.22 * pos.sit).toFixed(3) + '"/>'; }
      return { svg: '<g data-pid="' + p.id + '">' + sh + RF.personSeated(R, pos, { inner, box: c.box({ motion: 'idle', view: vw }), mirror: !!a.spot.mirror, seatY: seatYOf(c) }) + '</g>', x: pos.x, z: pos.z, after: a.fid != null ? [a.fid] : [], ...(a.spot.before && a.spot.before.length ? { before: a.spot.before } : {}) };
    }
    // 📱 兩拳中間畫手機（benchPhone 的 phone 那段）：粉紅手機背面朝鏡頭（同床上滑手機那支；螢幕往上的冷光正面坐時會變成臉上一條，不畫），夾在身體和兩隻拳頭中間（拳頭捧在兩側）
    function phoneFront(inner, AID, at) {
      const A = RF.ACTIONS[AID]; if (!A || !A.phone) return inner;
      const u = at / A.len; if (u < A.phone[0] || u > A.phone[1]) return inner;
      const pos = n => { const m = inner.match(new RegExp('<g data-mochi="' + n + '" transform="translate\\(([-\\d.]+) ([-\\d.]+)\\)')); return m ? { x: +m[1], y: +m[2] } : null; };
      const fl = pos('fist-left'), fr = pos('fist-right'), k = inner.indexOf('<g data-mochi="fist-');
      if (!fl || !fr || k < 0) return inner;
      const cx = (fl.x + fr.x) / 2, cy = Math.min(fl.y, fr.y) - 8;   // 1.6 倍大（小了像 BB 機），下緣還是夾在兩拳中間、上緣不蓋到鼻子
      const ph = '<g class="rf-phone-front" transform="translate(' + cx.toFixed(1) + ' ' + cy.toFixed(1) + ') rotate(-3) scale(1.6)">' +
        '<rect x="-13" y="-20" width="26" height="38" rx="6" fill="#f2a7b8" stroke="#a8606f" stroke-width="2.2"/>' +
        '<path d="M -8 -19.5 L 8 -19.5" stroke="#dff5ff" stroke-width="2.4" stroke-linecap="round" opacity="0.9"/>' +
        '<rect x="-10" y="-16.5" width="20" height="31" rx="4" fill="#f7bac8" opacity="0.45"/>' +
        '<rect x="-9.6" y="-16" width="10.8" height="12.2" rx="3" fill="#df899d" stroke="#a8606f" stroke-width="1.2"/>' +
        '<circle cx="-6.6" cy="-12.8" r="2.1" fill="#4f323c"/><circle cx="-6.6" cy="-7.2" r="2.1" fill="#4f323c"/>' +
        '<circle cx="-1.8" cy="-9.9" r="1.2" fill="#fff5d6"/><circle cx="0" cy="3" r="2.6" fill="#fff3f6" opacity="0.72"/></g>';
      return inner.slice(0, k) + ph + inner.slice(k);
    }
    // 叫人做事的入口：坐在長凳／地上時先站起來再做；kind 'bench'＝坐那件的空位；'benchPhone'＝坐下滑手機（已經坐在那張＝直接換成滑手機／不滑，不站起來）
    function act(p, it, kind) {
      const benchy = kind === 'bench' || kind === 'benchPhone';
      if (p.act && p.act.kind === 'bench') {
        if (benchy && it && p.act.fid === it.id && p.act.upAt == null && !!p.act.phone !== (kind === 'benchPhone')) { p.act.phone = kind === 'benchPhone'; return; }
        if (kind === 'bench' && it && p.act.fid === it.id) return goSit(p, it.id); benchBusy(p, p.act, nowS(), [it.id, kind]); return; }
      if (benchy) return goSit(p, it.id, kind === 'benchPhone');
      doAct(p, it, kind);
    }
    // ── 坐地上（後牆正面、左右牆側面）：動作工坊匯出的兩個動作＋工坊的兩節腿 ──
    //   LABK＝工坊 參考資料/MOTION_AI_LAB.js 算姿勢那幾段（clamp～solveLeg、sample、make1、install），建檔時照行號原樣抽出、去掉註解，
    //   包在自己的函式範圍裡（名字不跟這檔撞）；姿勢、腿長、膝蓋方向一律是它算的。
    const LABK = (function () {
      const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, +v || 0));
      const ankleLimits = face => face === 'left' || face === 'right' ? [-40, 90] : [-120, 120];
      const HIP_LIM = [-60, 150], KNEE_LIM = [0, 160];
      const sm = (x) => x * x * (3 - 2 * x);
      const seatHopLen = (len) => clamp(0.45 / len, 0.04, 0.25);
      function seatHopAt(tr, u, hopU) {
          const ev = tr.keys.filter(k => k.seatHop && k.ride);
          let best = null;
          ev.forEach((on, i) => {
              if (on.ride === 'none') return;
              const off = ev.slice(i + 1).find(e => e.ride === 'none'), t1 = on.t, t2 = off ? off.t : 9;
              let k = 0;
              if (u >= t1 - hopU && u < t1) k = (u - (t1 - hopU)) / hopU;
              else if (u >= t1 && u <= t2 - hopU) k = 1;
              else if (u > t2 - hopU && u < t2) k = (t2 - u) / hopU;
              if (k > 0) best = { name: on.ride, k: sm(clamp(k, 0, 1)), moving: k < 1 };
          });
          return best;
      }
      const WALK_CYCLE = .9, WALK_FADE = .15;
      function walkSeg(m, tr, i) {
          const ks = tr.keys, n = ks.length;
          if (n < 2 || (m.loop === 'once' && (i < 0 || i >= n - 1))) return null;
          i = ((i % n) + n) % n;
          const a = ks[i], b = ks[(i + 1) % n];
          let span = (b.t - a.t + 1) % 1; if (span <= 0) span = 1;
          const d = Math.hypot(num(b.move, 'x', 0) - num(a.move, 'x', 0), num(b.move, 'y', 0) - num(a.move, 'y', 0));
          const mid = (a.t + span / 2) % 1, sm0 = sample(ks, mid);
          const off = rideAt(tr, mid) || seatHopAt(tr, mid, seatHopLen(m.len)) || sm0.sit > .3 || sm0.feet.some(hasLegRig);
          const v = off ? 0 : d / (span * m.len);
          return { t: a.t, span, w: smooth((v - 12) / 45) };
      }
      function walkAmt(m, tr, u) {
          if (m.walk === false) return 0;
          const ks = tr.keys; let i = -1;
          for (let j = 0; j < ks.length; j++) if (ks[j].t <= u + 1e-9) i = j;
          if (i < 0) i = m.loop === 'once' ? -1 : ks.length - 1;
          const s = walkSeg(m, tr, i);
          if (!s || !s.w) return 0;
          const into = ((u - s.t + 1) % 1) * m.len, left = s.span * m.len - into;
          const prev = walkSeg(m, tr, i - 1), next = walkSeg(m, tr, i + 1);
          const fin = prev && prev.w > .05 ? 1 : smooth(into / WALK_FADE), fout = next && next.w > .05 ? 1 : smooth(left / WALK_FADE);
          return s.w * Math.min(fin, fout);
      }
      function addWalk(p, side, t, w) {
          const TAU = Math.PI * 2, q = ((t % WALK_CYCLE) + WALK_CYCLE) % WALK_CYCLE / WALK_CYCLE, h = (q * 2) % 1, up = Math.sin(Math.PI * h);
          const land = Math.max(0, 1 - h / .18) + Math.max(0, (h - .86) / .14), sw = Math.sin(TAU * q);
          if (side) {
              p.body.dy += -5 * up * w; p.body.sy *= 1 + (.04 * up - .06 * land) * w; p.body.sx *= 1 + (-.02 * up + .05 * land) * w;
              p.body.rot = (p.body.rot || 0) - 2 * w; p.head.rot = (p.head.rot || 0) + (-1.5 + 1.5 * sw) * w;
              p.feet[0].dx += -9 * sw * w; p.feet[0].dy += -5 * Math.max(0, sw) * up * w;
              p.feet[1].dx += 9 * sw * w; p.feet[1].dy += -5 * Math.max(0, -sw) * up * w;
              p.fists[0].x += 11 * sw * w; p.fists[0].y += -5 * up * w; p.fists[0].rot = (p.fists[0].rot || 0) - 18 * sw * w;
              p.fists[1].x -= 11 * sw * w; p.fists[1].y += -5 * up * w; p.fists[1].rot = (p.fists[1].rot || 0) + 18 * sw * w;
          } else {
              p.body.dy += -7 * up * w; p.body.sy *= 1 + (.05 * up - .07 * land) * w; p.body.sx *= 1 + (-.03 * up + .06 * land) * w;
              p.head.rot = (p.head.rot || 0) + 2.5 * sw * w;
              const st = q < .5 ? 0 : 1; p.feet[st].dy += -6 * up * w; p.feet[st].dx += (st ? 1 : -1) * 1.5 * up * w;
              p.fists.forEach((f, i) => { const s2 = Math.sin(TAU * q + (i ? Math.PI : 0)); f.x += s2 * 7 * (i ? -1 : 1) * .4 * w; f.y += (-6 * up - 4 * Math.abs(s2) + 2) * w; f.rot = (f.rot || 0) + s2 * 14 * w; });
          }
      }
      const lastKeyT = (m) => Math.max(...m.tracks.map(tr => tr.keys[tr.keys.length - 1].t));
      const ITEMS = { phone: 'scene-phone-front-v1', mic: 'scene-microphone-front-mic-grip-v1', tray: 'scene-tray-front-v1',
          cup: 'eat-cup-front-v1', fork: 'eat-fork-front-v1', spoon: 'eat-spoon-front-v1', croissant: 'eat-croissant-front-v1',
          pen: 'scene-writing-front-writer-v1', pad: 'scene-writing-front-support-v1' };
      const ITEM_NAME = { phone: '手機', mic: '麥克風', tray: '托盤', cup: '咖啡杯', fork: '叉子', spoon: '湯匙', croissant: '可頌', pen: '筆', pad: '點餐本' };
      function itemAt(tr, u, n) { let it = null; for (const k of tr.keys) { if (k.t > u) break; const f = k.fists && k.fists[n]; if (f && f.item) it = f.item; } return it && it !== 'none' && ITEMS[it] ? it : null; }
      const num = (o, k, d) => (o && Number.isFinite(+o[k])) ? +o[k] : d;
      function sample(keys, u) {
          let i = keys.length - 1;
          for (let j = 0; j < keys.length; j++) if (keys[j].t <= u + 1e-9) i = j;
          const a = keys[i], b = keys[(i + 1) % keys.length];
          if (Math.abs(u - a.t) < 1e-9) u = a.t;
          let span = (b.t - a.t + 1) % 1; if (span <= 0) span = 1;
          const w = keys.length === 1 ? 0 : sm(clamp(((u - a.t + 1) % 1) / span, 0, 1));
          const L = (pa, pb, k, d) => num(pa, k, d) + (num(pb, k, d) - num(pa, k, d)) * w;
          const g = (k) => [a[k] || {}, b[k] || {}];
          const [ba, bb] = g('body'), [ha, hb] = g('head'), [za, zb] = g('gaze'), [ma, mb] = g('move');
          const fa = a.fists || [], fb = b.fists || [], ea = a.feet || [], eb = b.feet || [];
          return {
              x: L(a, b, 'x', 0),
              sit: clamp(L(a, b, 'sit', 0), 0, 1), tilt: clamp(L(a, b, 'tilt', 0), -180, 180),
              footFront: a.footFront,
              layerOrder: a.layerOrder,
              sleep: a.sleep === true, zzz: a.zzz === true,
              move: { x: L(ma, mb, 'x', 0), y: L(ma, mb, 'y', 0) },
              tip: Math.max(0, Math.min(1, L(a, b, 'tip', 0))),
              body: { dy: L(ba, bb, 'dy', 0), rot: L(ba, bb, 'rot', 0), sx: L(ba, bb, 'sx', 1), sy: L(ba, bb, 'sy', 1) },
              head: { dy: L(ha, hb, 'dy', 0), rot: L(ha, hb, 'rot', 0) },
              gaze: { x: L(za, zb, 'x', 0), y: L(za, zb, 'y', 0) },
              fists: [0, 1].map(n => ({ dx: L(fa[n], fb[n], 'dx', 0), dy: L(fa[n], fb[n], 'dy', 0), rot: L(fa[n], fb[n], 'rot', 0), s: L(fa[n], fb[n], 's', 1), behindHead: fa[n]?.behindHead === true })),
              feet: [0, 1].map(n => {
                  const f = { dx:L(ea[n],eb[n],'dx',0), dy:L(ea[n],eb[n],'dy',0), rot:clamp(L(ea[n],eb[n],'rot',0),-120,120) };
                  if (ea[n]?.plant) f.plant = true;
                  if ([ea[n], eb[n]].some(v => v && (v.hip != null || v.knee != null))) {
                      f.hip = L(ea[n],eb[n],'hip',0); f.knee = L(ea[n],eb[n],'knee',0);
                  }
                  return f;
              }),
              expr: a.expr || null,
          };
      }
      function install(c, m, track, key) {
          const M = c.M;
          const H = c.W && c.W.MOCHI_HANDS;
          [false, true].forEach(side => (side ? M.SIDE_MOTIONS : M.MOTIONS)[key] = make1(M, m, track, side, H));
      }
      const radians = Math.PI / 180;
      const hasLegRig = f =>!!f && (f.plant === true || f.hip != null || f.knee != null);
      const LEG = { root: .2, rootUp: .6, thigh: [.05, 1.55], shin: [.15, .62], clear: .1 };
      const FRONT_LEG = { hip: .55, down: .3, out: .22, bare: 1, knee: 1.15, len: 1.1 };
      const kneesForward = (pose, side) => !side && pose.feet.some(f => hasLegRig(f) && !f.plant && Math.abs(+f.hip || 0) > 20);
      const autoLayerOrder = (pose, side) => kneesForward(pose, side) ? ['rightHand', 'leftHand', 'legs', 'head', 'body', 'lowerBody', 'backHair'] : null;
      const smooth = v => { v = clamp(v, 0, 1); return v * v * (3 - 2 * v); };
      const legFold = a => [smooth(Math.abs(a.hip) / 90), smooth(Math.max(Math.abs(a.hip), a.knee) / 90)];
      const legLens = (H, fold) => [LEG.thigh, LEG.shin].map((r, j) => H * (r[0] + (r[1] - r[0]) * fold[j]));
      const rootLift = (H, fold) => (LEG.rootUp - LEG.root) * H * fold[0];
      function legIK(x, y, L1, L2) {
          const d = clamp(Math.hypot(x, y), Math.abs(L1 - L2) + 1e-6, L1 + L2 - 1e-6);
          const inner = Math.acos(clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1)) / radians;
          const lift = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)) / radians;
          const knee = 180 - inner;
          return { hip: clamp(Math.atan2(x, y) / radians + lift, ...HIP_LIM), knee: clamp(knee, ...KNEE_LIM) };
      }
      function legReach(x, y, H) {
          const at = f => [f, f], short = f => { const L = legLens(H, at(f)); return L[0] + L[1] - Math.hypot(x, y + rootLift(H, at(f))) / .98; };
          let lo = 0, hi = 1;
          if (short(0) < 0) { for (let k = 0; k < 24; k++) { const mid = (lo + hi) / 2; if (short(mid) < 0) lo = mid; else hi = mid; } } else hi = 0;
          const L = legLens(H, at(hi));
          return { angles: legIK(x, y + rootLift(H, at(hi)), L[0], L[1]), lens: L, fold: at(hi) };
      }
      function solveLeg(model, side, i, pose) {
          const shape = side ? model.side : model, ft = shape.foot, f = pose.feet[i], H = ft.h;
          const cx = shape.body[0].x, base = Math.max(...shape.body.map(v=>v.y));
          const rest = {x:side ? ft.x + i*ft.gap : i ? 2*cx-ft.x : ft.x, y:ft.y-(side ? i*7 : 0)-ft.h*.25};
          const axis = side ? -1 : (i ? .48 : -.48);
          const x = (rest.x-cx)*pose.body.sx, y = (rest.y-LEG.root*H-base)*pose.body.sy, a = pose.body.rot*radians;
          const root = {x:cx+x*Math.cos(a)-y*Math.sin(a),y:base+pose.body.dy+x*Math.sin(a)+y*Math.cos(a)};
          const free = !(f.plant || !hasLegRig(f)), fwd = !side && free;
          let waist = null;
          if (fwd) {
              const top = Math.min(...shape.body.map(v => v.y)), wy = top + model.waist * (base - top), hy = wy + FRONT_LEG.hip * (base - wy);
              const tf = (px, py) => { const qx = (px - cx) * pose.body.sx, qy = (py - base) * pose.body.sy; return { x: cx + qx * Math.cos(a) - qy * Math.sin(a), y: base + pose.body.dy + qx * Math.sin(a) + qy * Math.cos(a) }; };
              Object.assign(root, tf(rest.x, hy)); waist = tf(cx, wy);
          }
          const root0 = {...root}, target = {x:rest.x+f.dx,y:rest.y+f.dy};
          let angles, lens, fold;
          if (!free) ({angles, lens, fold} = legReach((target.x-root.x)/axis, target.y-root.y, H));
          else { angles = {hip:clamp(f.hip,...HIP_LIM),knee:clamp(f.knee,...KNEE_LIM)}; fold = legFold(angles); lens = legLens(H, fold); }
          if (!fwd) root.y -= rootLift(H, fold);
          const end = fwd
              ? (p,deg,L) => ({x:p.x+Math.sign(axis)*FRONT_LEG.out*L*Math.sin(deg*radians),y:p.y+L*Math.cos(deg*radians)+FRONT_LEG.down*L*Math.sin(deg*radians)})
              : (p,deg,L) => ({x:p.x+axis*L*Math.sin(deg*radians),y:p.y+L*Math.cos(deg*radians)});
          let knee = end(root,angles.hip,lens[0]), ankle = end(knee,angles.hip-angles.knee,lens[1]);
          if (free) {
              const flat = fwd ? root.y + lens[0]*Math.cos(angles.hip*radians) + lens[1]*Math.cos((angles.hip-angles.knee)*radians) : ankle.y;
              const sink = flat - (rest.y + f.dy - LEG.clear * H * fold[1]);
              if (sink > 0) { root.y -= sink; knee = {x:knee.x, y:knee.y-sink}; ankle = {x:ankle.x, y:ankle.y-sink}; }
          }
          return {active:hasLegRig(f), root,root0,knee,ankle,rest,lens,H,axis,angles,fold:Math.max(...fold),waist};
      }
      function make1(M, m, track, side, H) {
          return { name: m.name, len: m.len, at(t) {
              const p = side ? M.restSide() : M.rest(), s = sample(track.keys, ((t / m.len) % 1 + 1) % 1);
              p.plant = true;
              p.sit = s.sit;
              p.body.dy += clamp(s.body.dy, -60, 40); p.body.rot = (p.body.rot || 0) + clamp(s.body.rot, -30, 30);
              p.body.sx *= clamp(s.body.sx, .7, 1.3); p.body.sy *= clamp(s.body.sy, .7, 1.3);
              p.head.dy += clamp(s.head.dy, -30, 30); p.head.rot = (p.head.rot || 0) + clamp(s.head.rot, -35, 35);
              if (!side && p.gaze) { p.gaze.x = clamp(s.gaze.x, -1, 1); p.gaze.y = clamp(s.gaze.y, -1, 1); }
              const u0 = ((t / m.len) % 1 + 1) % 1;
              p.fists.forEach((f, i) => {
                  const it = itemAt(track, u0, i); if (!it) return;
                  let id = ITEMS[it];
                  try { if (side && H && H.forView) { const h = H.forView(H.get(id), 'side'); if (h && h.id) id = h.id; } } catch (e) {}
                  f.hand = id;
              });
              p.fists.forEach((f, i) => { const o = s.fists[i]; f.x += clamp(o.dx, -160, 160); f.y += clamp(o.dy, -200, 80); f.rot = (f.rot || 0) + clamp(o.rot, -120, 120); f.s *= clamp(o.s, .6, 1.6); });
              const ww = walkAmt(m, track, u0);
              p.feet.forEach((f, i) => {
                  const o = s.feet[i];
                  if (hasLegRig(o)) {
                      const leg = solveLeg(M.D, side, i, s);
                      f.dx += leg.ankle.x-leg.rest.x; f.dy += leg.ankle.y-leg.rest.y;
                  } else {
                      f.dx += clamp(o.dx,-30,30) * (1 - ww); f.dy += clamp(o.dy,-40,10) * (1 - ww);
                  }
              });
              if (ww > 0) addWalk(p, side, t, ww);
              if (s.feet.some(hasLegRig)) p.sit = 0;
              return p;
          } };
      }
      const TIP_DEG = 20;
      function rideAt(tr, u) { let r = null; for (const k of tr.keys) { if (k.t > u) break; if (k.ride) r = k.ride; } return r && r !== 'none' ? r : null; }
      return { install, sample, solveLeg, hasLegRig, autoLayerOrder, ankleLimits, clamp, FRONT_LEG, TIP_DEG, lastKeyT };
    })();
    // ── 坐地上的腿：工坊 turnAnkles／footLayers／drawLegRig／lowerBodyParts／arrangePoseLayers 的字串版 ──
    //   工坊在畫好的 DOM 上搬節點、量 外框、螢幕變換；這檔不碰 DOM，改成：衣櫥那格字串只把 body 那組拆成小樹（其他頂層各留一段字串），
    //   節點怎麼搬、加什麼屬性照工坊一條一條做；要量的改成：
    //     腳的橢圓＝骨架（模型 foot＋這格 feet dx/dy）；變換＝把祖先的 transform 字串乘起來；
    //     上衣外框、側面鞋子外框、身體外框＝每個角色、每個朝向、每套衣服第一次遇到時從那格的路徑算一次存起來，
    //     之後上衣跟著 torso 那層的變換走、鞋子跟著腳的橢圓中心走（鞋的形狀在衣櫥裡是照腳的位置平移畫的）。
    const LABDRAW = (function (K) {
      // ── 小樹：<tag attrs>kids</tag>；屬性照原本順序、原字串存，沒改到的節點輸出跟輸入逐字一樣
      const TAG = /<(\/?)([A-Za-z][\w:.-]*)((?:\s+[^\s=\/>]+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*)\s*(\/?)>/g;
      const ATT = /([^\s=\/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'))?/g;
      function parse(s) {
        const root = { tag: '#root', at: [], kids: [], parent: null };
        let cur = root, last = 0, m; TAG.lastIndex = 0;
        while ((m = TAG.exec(s))) {
          if (m.index > last) cur.kids.push({ tag: '#text', raw: s.slice(last, m.index), parent: cur });
          last = TAG.lastIndex;
          if (m[1]) { cur = cur.parent || root; continue; }
          const at = []; let a; ATT.lastIndex = 0;
          while ((a = ATT.exec(m[3]))) at.push([a[1], a[2] != null ? a[2] : a[3] != null ? a[3] : '']);
          const n = { tag: m[2], at, kids: [], parent: cur, sc: !!m[4] };
          cur.kids.push(n); if (!m[4]) cur = n;
        }
        if (last < s.length) cur.kids.push({ tag: '#text', raw: s.slice(last), parent: cur });
        return root;
      }
      const out = n => n.tag === '#text' || n.tag === '#raw' ? n.raw : n.tag === '#root' ? n.kids.map(out).join('')
        : '<' + n.tag + n.at.map(a => ' ' + a[0] + '="' + a[1] + '"').join('') + (n.sc && !n.kids.length ? '/>' : '>' + n.kids.map(out).join('') + '</' + n.tag + '>');
      const attr = (n, k) => { if (!n || !n.at) return null; const a = n.at.find(x => x[0] === k); return a ? a[1] : null; };
      const has = (n, k) => attr(n, k) != null;
      const setA = (n, k, v) => { const a = n.at.find(x => x[0] === k); if (a) a[1] = String(v); else n.at.push([k, String(v)]); };
      const delA = (n, k) => { n.at = n.at.filter(x => x[0] !== k); };
      const isEl = n => n && n.tag !== '#text' && n.tag !== '#raw';
      const kidsEl = n => n ? n.kids.filter(isEl) : [];
      const walk = (n, fn) => { for (const k of n.kids) { if (k.tag === '#text' || k.tag === '#raw') continue; if (fn(k) === false) return false; if (walk(k, fn) === false) return false; } };
      const q = (n, f) => { let r = null; if (n) walk(n, k => { if (f(k)) { r = k; return false; } }); return r; };
      const qa = (n, f) => { const r = []; if (n) walk(n, k => { if (f(k)) r.push(k); }); return r; };
      const closest = (n, f) => { for (let x = n; x && x.tag !== '#root'; x = x.parent) if (f(x)) return x; return null; };
      const contains = (a, b) => { for (let x = b; x; x = x.parent) if (x === a) return true; return false; };
      const detach = n => { if (n.parent) { const i = n.parent.kids.indexOf(n); if (i >= 0) n.parent.kids.splice(i, 1); } n.parent = null; return n; };
      const before = (ref, n) => { detach(n); const p = ref.parent; p.kids.splice(p.kids.indexOf(ref), 0, n); n.parent = p; };
      const after = (ref, n) => { detach(n); const p = ref.parent; p.kids.splice(p.kids.indexOf(ref) + 1, 0, n); n.parent = p; };
      const append = (p, n) => { detach(n); p.kids.push(n); n.parent = p; };
      const prepend = (p, n) => { detach(n); p.kids.unshift(n); n.parent = p; };
      const nextEl = n => { const s = n.parent.kids; for (let i = s.indexOf(n) + 1; i < s.length; i++) if (isEl(s[i])) return s[i]; return null; };
      const el = (tag, at) => ({ tag, at: at || [], kids: [], parent: null, sc: false });
      const clone = n => ({ tag: n.tag, at: n.at.map(a => a.slice()), kids: [], parent: null, sc: n.sc });   // 同 cloneNode()（淺的）
      const mochi = k => n => attr(n, 'data-mochi') === k;
      // 文件順序（同 compareDocumentPosition）：從根走一遍編號
      const order = root => { const m = new Map(); let i = 0; (function w(n) { m.set(n, i++); if (n.tag !== '#raw') for (const k of n.kids) if (k.tag !== '#text') w(k); })(root); return m; };

      // ── 變換：[a b c d e f]，同 SVGMatrix
      const I = () => [1, 0, 0, 1, 0, 0];
      const mul = (A, B) => [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3], A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];
      const inv = M => { const d = M[0] * M[3] - M[1] * M[2]; return [M[3] / d, -M[1] / d, -M[2] / d, M[0] / d, (M[2] * M[5] - M[3] * M[4]) / d, (M[1] * M[4] - M[0] * M[5]) / d]; };
      const ap = (M, p) => ({ x: M[0] * p.x + M[2] * p.y + M[4], y: M[1] * p.x + M[3] * p.y + M[5] });
      const tr = (x, y) => [1, 0, 0, 1, x, y], rot = (deg, x, y) => { const r = deg * Math.PI / 180, c = Math.cos(r), s = Math.sin(r); return mul(mul(tr(x || 0, y || 0), [c, s, -s, c, 0, 0]), tr(-(x || 0), -(y || 0))); };
      function parseT(s) {
        let M = I(); if (!s) return M;
        const re = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g; let m;
        while ((m = re.exec(s))) {
          const v = (m[2].match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) || []).map(Number);
          const T = m[1] === 'matrix' ? v.slice(0, 6) : m[1] === 'translate' ? tr(v[0], v[1] || 0) : m[1] === 'scale' ? [v[0], 0, 0, v[1] != null ? v[1] : v[0], 0, 0]
            : m[1] === 'rotate' ? rot(v[0], v[1], v[2]) : m[1] === 'skewX' ? [1, 0, Math.tan(v[0] * Math.PI / 180), 1, 0, 0] : [1, Math.tan(v[0] * Math.PI / 180), 0, 1, 0, 0];
          M = mul(M, T);
        }
        return M;
      }
      // 從畫框（字串最外層）到這個節點自己座標的變換（同工坊的 toFrame×元素螢幕變換，含它自己的 transform）
      const ctm = n => { const ch = []; for (let x = n; x && x.tag !== '#root'; x = x.parent) ch.push(x); return ch.reverse().reduce((M, x) => mul(M, parseT(attr(x, 'transform'))), I()); };
      const ctmParent = n => n.parent && n.parent.tag !== '#root' ? ctm(n.parent) : I();
      const mstr = M => 'matrix(' + M.join(' ') + ')';

      // ── 外框（同工坊量的外框：自己的座標、不含描邊、clipPath／defs 不算、clip-path 不管）：只在快取第一次用
      function pathBox(d) {
        const t = (d.match(/[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) || []);
        let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0, px = 0, py = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        const add = (a, b) => { x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, a); y1 = Math.max(y1, b); };
        const nx = () => +t[i++];
        const roots = (a, b, c) => { const r = []; if (Math.abs(a) < 1e-12) { if (Math.abs(b) > 1e-12) r.push(-c / b); } else { const D = b * b - 4 * a * c; if (D >= 0) { const s = Math.sqrt(D); r.push((-b + s) / (2 * a), (-b - s) / (2 * a)); } } return r.filter(u => u > 0 && u < 1); };
        const cub = (p0, p1, p2, p3) => { [0, 1].forEach(k => { const a = -p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k], b = 2 * (p0[k] - 2 * p1[k] + p2[k]), c = p1[k] - p0[k]; roots(3 * a, 3 * b, 3 * c).forEach(u => { const v = w => (1 - u) ** 3 * p0[w] + 3 * (1 - u) ** 2 * u * p1[w] + 3 * (1 - u) * u * u * p2[w] + u ** 3 * p3[w]; add(v(0), v(1)); }); }); add(p3[0], p3[1]); };
        const quad = (p0, p1, p2) => { [0, 1].forEach(k => { const den = p0[k] - 2 * p1[k] + p2[k]; if (Math.abs(den) > 1e-12) { const u = (p0[k] - p1[k]) / den; if (u > 0 && u < 1) { const v = w => (1 - u) ** 2 * p0[w] + 2 * (1 - u) * u * p1[w] + u * u * p2[w]; add(v(0), v(1)); } } }); add(p2[0], p2[1]); };
        const arc = (x1_, y1_, rx, ry, phi, fa, fs, x2, y2) => {   // 端點式轉中心式，取 48 點＋端點
          if (!rx || !ry) { add(x2, y2); return; }
          rx = Math.abs(rx); ry = Math.abs(ry); const f = phi * Math.PI / 180, cf = Math.cos(f), sf = Math.sin(f);
          const dx = (x1_ - x2) / 2, dy = (y1_ - y2) / 2, xp = cf * dx + sf * dy, yp = -sf * dx + cf * dy;
          let L = xp * xp / (rx * rx) + yp * yp / (ry * ry); if (L > 1) { rx *= Math.sqrt(L); ry *= Math.sqrt(L); }
          const num = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp, den = rx * rx * yp * yp + ry * ry * xp * xp;
          const co = (fa === fs ? -1 : 1) * Math.sqrt(Math.max(0, num / den)), cxp = co * rx * yp / ry, cyp = -co * ry * xp / rx;
          const cx = cf * cxp - sf * cyp + (x1_ + x2) / 2, cy = sf * cxp + cf * cyp + (y1_ + y2) / 2;
          const ang = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
          const t1 = ang(1, 0, (xp - cxp) / rx, (yp - cyp) / ry); let dt = ang((xp - cxp) / rx, (yp - cyp) / ry, (-xp - cxp) / rx, (-yp - cyp) / ry);
          if (!fs && dt > 0) dt -= 2 * Math.PI; else if (fs && dt < 0) dt += 2 * Math.PI;
          const pt = a => [cx + rx * Math.cos(a) * cf - ry * Math.sin(a) * sf, cy + rx * Math.cos(a) * sf + ry * Math.sin(a) * cf];
          const cand = [0, 48]; if (!f) for (let k = -8; k <= 8; k++) { const a = k * Math.PI / 2; const u = (a - t1) / dt; if (u > 0 && u < 1) cand.push(u * 48); }   // 沒轉的橢圓：上下左右四個極值點正好取到
          else for (let k = 1; k < 48; k++) cand.push(k);
          cand.forEach(k => { const p = pt(t1 + dt * k / 48); add(p[0], p[1]); });
        };
        while (i < t.length) {
          if (/[A-Za-z]/.test(t[i])) cmd = t[i++];
          const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase(), ox = rel ? x : 0, oy = rel ? y : 0;
          if (C === 'Z') { x = sx; y = sy; add(x, y); continue; }
          if (C === 'M') { x = ox + nx(); y = oy + nx(); sx = x; sy = y; add(x, y); cmd = rel ? 'l' : 'L'; px = x; py = y; continue; }
          if (C === 'L') { x = ox + nx(); y = oy + nx(); add(x, y); px = x; py = y; continue; }
          if (C === 'H') { x = ox + nx(); add(x, y); px = x; py = y; continue; }
          if (C === 'V') { y = oy + nx(); add(x, y); px = x; py = y; continue; }
          if (C === 'C') { const a = [ox + nx(), oy + nx()], b = [ox + nx(), oy + nx()], e = [ox + nx(), oy + nx()]; cub([x, y], a, b, e); px = b[0]; py = b[1]; x = e[0]; y = e[1]; continue; }
          if (C === 'S') { const a = [2 * x - px, 2 * y - py], b = [ox + nx(), oy + nx()], e = [ox + nx(), oy + nx()]; cub([x, y], a, b, e); px = b[0]; py = b[1]; x = e[0]; y = e[1]; continue; }
          if (C === 'Q') { const a = [ox + nx(), oy + nx()], e = [ox + nx(), oy + nx()]; quad([x, y], a, e); px = a[0]; py = a[1]; x = e[0]; y = e[1]; continue; }
          if (C === 'T') { const a = [2 * x - px, 2 * y - py], e = [ox + nx(), oy + nx()]; quad([x, y], a, e); px = a[0]; py = a[1]; x = e[0]; y = e[1]; continue; }
          if (C === 'A') { const rx = nx(), ry = nx(), ph = nx(), fa = nx(), fs = nx(), ex = ox + nx(), ey = oy + nx(); arc(x, y, rx, ry, ph, fa, fs, ex, ey); x = ex; y = ey; px = x; py = y; continue; }
          i++;
        }
        return x1 < x0 ? null : { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
      }
      const NOBOX = new Set(['clipPath', 'defs', 'mask', 'filter', 'linearGradient', 'radialGradient', 'pattern', 'symbol', 'title', 'desc', 'style', 'metadata']);
      function bbox(n) {   // 這個節點自己座標裡的外框（子節點各自的 transform 算進去）
        const num = k => +attr(n, k) || 0;
        if (n.tag === 'path') return attr(n, 'd') ? pathBox(attr(n, 'd')) : null;
        if (n.tag === 'ellipse' || n.tag === 'circle') { const rx = n.tag === 'circle' ? num('r') : num('rx'), ry = n.tag === 'circle' ? num('r') : num('ry'); return { x: num('cx') - rx, y: num('cy') - ry, width: 2 * rx, height: 2 * ry }; }
        if (n.tag === 'rect' || n.tag === 'image' || n.tag === 'use') return n.tag === 'use' ? null : { x: num('x'), y: num('y'), width: num('width'), height: num('height') };
        if (n.tag === 'line') return { x: Math.min(num('x1'), num('x2')), y: Math.min(num('y1'), num('y2')), width: Math.abs(num('x2') - num('x1')), height: Math.abs(num('y2') - num('y1')) };
        if (n.tag === 'polygon' || n.tag === 'polyline') { const v = (attr(n, 'points') || '').trim().split(/[\s,]+/).map(Number); return v.length >= 2 ? pathBox('M' + v.join(' ')) : null; }
        if (NOBOX.has(n.tag)) return null;
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        for (const k of kidsEl(n)) {
          if (NOBOX.has(k.tag)) continue;
          const b = bbox(k); if (!b) continue;
          const M = parseT(attr(k, 'transform'));
          [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].forEach(([px, py]) => { const p = ap(M, { x: px, y: py }); x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); });
        }
        return x1 < x0 ? null : { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
      }
      // ── 量一次的快取：角色＋朝向＋這套衣服（換衣服、換鞋會換一份）
      const MEMO = new Map();
      const memoKey = (c, view) => (c.spec && c.spec.id || 'x') + '|' + view + '|' + JSON.stringify(c.M.OUTFIT) + '|' + (c.M.ui && c.M.ui.dress ? 1 : 0);
      // 腳的橢圓（工坊 turnAnkles／drawLegRig 量的腳外框）：衣櫥照模型 foot＋這格腳的 dx/dy 畫，直接算
      function footBox(model, side, i, P) {
        const shape = side ? model.side : model, ft = shape.foot, cx = shape.body[0].x, f = P.feet[i];
        const x = (side ? ft.x + i * ft.gap : i ? 2 * cx - ft.x : ft.x) + f.dx, y = ft.y - (side ? i * 7 : 0) + f.dy;
        return { x: x - ft.w / 2, y: y - ft.h / 2, width: ft.w, height: ft.h };
      }

      // ── 頂層：只把 body 那組拆成小樹；其他頂層元素整段留字串（#raw），要搬時才看它的 data-mochi
      function splitTop(s) {
        const root = { tag: '#root', at: [], kids: [], parent: null };
        let i = 0;
        while (i < s.length) {
          const lt = s.indexOf('<', i);
          if (lt < 0) { root.kids.push({ tag: '#text', raw: s.slice(i), parent: root }); break; }
          if (lt > i) root.kids.push({ tag: '#text', raw: s.slice(i, lt), parent: root });
          const gt = s.indexOf('>', lt), head = s.slice(lt, gt + 1), tm = /^<([A-Za-z][\w:.-]*)/.exec(head);
          if (!tm) { root.kids.push({ tag: '#text', raw: head, parent: root }); i = gt + 1; continue; }
          const tag = tm[1]; let end;
          if (head.endsWith('/>')) end = gt + 1;
          else {   // 找配對的結束標籤（只數同名標籤，同 _grabG 的做法）
            let dep = 1, k = gt + 1; const op = '<' + tag, cl = '</' + tag + '>';
            while (dep > 0) { const o = s.indexOf(op, k), c = s.indexOf(cl, k); if (c < 0) { k = s.length; break; } if (o >= 0 && o < c && /[\s>\/]/.test(s[o + op.length])) { const g2 = s.indexOf('>', o); if (s[g2 - 1] !== '/') dep++; k = g2 + 1; } else { dep--; k = c + cl.length; } }
            end = k;
          }
          const raw = s.slice(lt, end), mm = /data-mochi="([^"]+)"/.exec(head);
          if (mm && mm[1] === 'body') { const sub = parse(raw).kids[0]; sub.parent = root; root.kids.push(sub); }
          else root.kids.push({ tag: '#raw', raw, parent: root, mochi: mm ? mm[1] : null, head });
          i = end;
        }
        return root;
      }
      // 頂層那段字串裡面也有要搬的 data-mochi（側面的 fist-right 在 fist-far 裡）：那段才拆成小樹
      const expand = n => { if (n.tag !== '#raw') return n; const sub = parse(n.raw).kids[0]; const p = n.parent, i = p.kids.indexOf(n); p.kids[i] = sub; sub.parent = p; return sub; };
      function partsOf(root, names) {   // 同 frame.querySelectorAll('[data-mochi="a"],[data-mochi="b"]…')，照文件順序
        const want = new Set(names);
        root.kids.slice().forEach(k => { if (k.tag === '#raw' && [...want].some(nm => k.raw.indexOf('data-mochi="' + nm + '"', k.head.length) >= 0)) expand(k); });
        const r = [];
        for (const k of root.kids) { if (k.tag === '#raw') { if (want.has(k.mochi)) r.push(k); continue; } if (!isEl(k)) continue; if (want.has(attr(k, 'data-mochi'))) r.push(k); walk(k, d => { if (want.has(attr(d, 'data-mochi'))) r.push(d); }); }
        return r;
      }
      const qm = (root, key) => { const b = root.kids.find(k => isEl(k) && attr(k, 'data-mochi') === 'body'); if (key === 'body') return b || null; return b ? q(b, mochi(key)) : null; };

      // ── 工坊 footLayers（同一隻腳的膚色、鞋、褲管各是哪幾個節點）
      function footLayers(root, side, n, sit, ankleOnly = false) {
        const body = qm(root, 'body'), legs = qm(root, 'legs');
        if (!body) return [];
        const pair = (group, index) => { const paths = group && kidsEl(group); return paths ? [paths[index], paths[index + paths.length / 2]] : []; };
        if (side) {
          const tube = qm(root, 'side-leg-far');
          if (n === 1) return [qm(root, 'foot-far'), qm(root, 'shoe-far'), ankleOnly ? null : tube && has(tube.parent, 'filter') ? tube.parent : tube];
          if (legs) {
            const torso = qm(root, 'torso'), copy = torso ? kidsEl(torso).find(e => e.tag === 'g' && has(e, 'transform') && !has(e, 'data-mochi') && q(e, d => has(d, 'data-side-cloth') || attr(d, 'data-mochi') === 'side-leg-near')) : null;
            const nearTube = qm(root, 'side-leg-near');
            if (ankleOnly) return [legs, ...(copy ? kidsEl(copy) : []).filter(e => e !== nearTube)];
            if (copy && !nearTube) detach(copy);
            else if (copy) for (const e of kidsEl(copy)) if (e !== nearTube) detach(e);
            return [legs, nearTube];
          }
          const skin = kidsEl(body).find(e => e.tag === 'g' && kidsEl(e).length === 6 && kidsEl(e)[0].tag === 'path');
          if (!skin) return [];
          const shoe = [];
          for (let e = nextEl(skin); e && !has(e, 'data-mochi'); e = nextEl(e)) shoe.push(e);
          return [...pair(skin, 2), ...shoe];
        }
        const grouped = legs ? q(legs, e => attr(e, 'data-foot') === String(n)) : null;
        if (grouped) return [grouped];
        const skin = (legs && kidsEl(legs)[0]) || kidsEl(body).filter(e => e.tag === 'g' && kidsEl(e)[0] && kidsEl(e)[0].tag === 'path' && !e.at.length).slice(-1)[0];
        const shoes = qa(body, e => attr(e, 'data-cloth') === 'shoe');
        const shoe = shoes[q(body, e => has(e, 'data-back-shoes')) ? 1 - n : n];
        const kg = q(body, e => attr(e, 'data-cloth') === 'knees'), knees = kg ? kidsEl(kg).find(e => e.tag === 'g') : null;
        const skinPaths = pair(skin, !legs && sit < .5 ? n + 2 : n);
        return ankleOnly ? [...skinPaths, shoe] : [...skinPaths, ...pair(knees, n), shoe, q(body, e => attr(e, 'data-pant-leg') === String(n))];
      }

      // ── 工坊 turnAnkles：腳掌轉角度（側面抬腿：再加 膝−髖，腳跟著小腿轉）
      function turnAnkles(root, pose, face, model, P) {
        const side = face === 'left' || face === 'right';
        pose.feet.forEach((foot, i) => {
          const tipAngle = side && pose.tip > .01 ? K.TIP_DEG * pose.tip : 0;
          let rotation = K.clamp(foot.rot + tipAngle, ...K.ankleLimits(face)) - tipAngle;
          if (side && K.hasLegRig(foot) && !foot.plant) { const { angles } = K.solveLeg(model, side, i, pose); rotation += angles.knee - angles.hip; }
          if (!rotation) return;
          // 工坊這裡沒骨架的側面腳會順便彎衣櫥褲管（bendTrouserLeg，要 getPointAtLength）；坐地上兩個動作腳沒骨架的那段 rot 都是 0，走不到這裡，沒搬
          const index = face === 'back' ? 1 - i : i;
          const nodes = footLayers(root, side, index, pose.sit, true).filter(e => e && !['clipPath', 'defs', 'filter'].includes(e.tag));
          const skin = nodes[0];
          if (!skin) return;
          const outline = (skin.tag === 'path' ? null : q(skin, e => e.tag === 'path')) || skin;
          const box = footBox(model, side, index, P), basis = ctm(outline);
          const x = box.x + box.width / 2, y = box.y + box.height * .25;
          const turn = rot(side || face === 'back' ? -rotation : rotation, x, y);
          const world = mul(mul(basis, turn), inv(basis));
          for (const e of nodes) {
            const par = ctmParent(e), t = mul(mul(inv(par), world), par);
            setA(e, 'transform', mstr(t) + ' ' + (attr(e, 'transform') || ''));
            setA(e, 'data-ankle', i);
          }
        });
      }

      // ── 工坊 drawLegRig：兩節腿（褲管／光腿）畫進衣服層
      function drawLegRig(root, c, face, pose, model, P, pid) {
        const side = face === 'right' || face === 'left', body = qm(root, 'body');
        if (!body) return;
        const cloth = c.W && c.W.MOCHI_CLOTHES;
        const outfit = c.M.OUTFIT, bottom = cloth && cloth.kinds.bottom[outfit.bottom];
        const skirt = side && bottom && bottom.skirt && c.M.ui.dress;
        const rigged = pose.feet.some(K.hasLegRig);
        if (!skirt && !rigged) return;
        const clothPaint = outfit.colors && outfit.colors.bottom && cloth && cloth.recolorBottom ? cloth.recolorBottom(outfit.bottom, outfit.colors.bottom) || bottom : bottom;
        const project = p => face === 'back' ? { x: 2 * model.body[0].x - p.x, y: p.y } : p;
        const point = p => p.x + ' ' + p.y;
        // 上衣下襬最低那點：上衣外框（量一次、存 torso 自己的座標）兩個下角，照這格 torso 的變換搬到畫框
        const hemY = side ? null : (() => {
          const tops = qa(body, e => attr(e, 'data-cloth') === 'top'); if (!tops.length) return null;
          const mk = memoKey(c, 'front') + '|tops', boxes = MEMO.get(mk) || (MEMO.set(mk, tops.map(bbox)), MEMO.get(mk));
          let m = -Infinity;
          tops.forEach((e, k) => { const b = boxes[k]; if (!b) return; const M = ctm(e); for (const x of [b.x, b.x + b.width]) m = Math.max(m, ap(M, { x, y: b.y + b.height }).y); });
          return isFinite(m) ? m : null;
        })();
        for (const i of [1, 0]) {
          const leg = K.solveLeg(model, side, i, pose);
          if (!leg.active && !skirt) continue;
          const index = face === 'back' ? 1 - i : i;
          const old = side ? q(body, mochi('side-leg-' + (i ? 'far' : 'near'))) : null;
          const oldPaint = old ? kidsEl(old).filter(e => e.tag === 'path') : null;
          const long = !!old || !!(clothPaint && clothPaint.long) && c.M.ui.dress;
          const footPieces = footLayers(root, side, index, rigged ? 0 : pose.sit, true).filter(Boolean);
          const shoeSel = e => attr(e, 'data-cloth') === 'shoe' || attr(e, 'data-mochi') === 'shoe-far' || has(e, 'data-side-cloth');
          const inShoe = e => !!closest(e, shoeSel);
          // 長褲＋鞋、這隻腿有骨架：衣櫥的光腳、接腿膚色補片藏起來（只藏不刪）
          if (long && leg.active) {
            const shodHere = c.M.ui.dress && footPieces.some(e => shoeSel(e) || q(e, shoeSel));
            if (shodHere) {
              footPieces.forEach(e => {
                if (inShoe(e)) return;
                ((e.tag === 'path' || e.tag === 'ellipse') ? [e] : qa(e, d => (d.tag === 'path' || d.tag === 'ellipse') && !inShoe(d))).forEach(d => setA(d, 'visibility', 'hidden'));
              });
              const cp = q(body, e => e.tag === 'clipPath' && (attr(e, 'id') || '').indexOf('mochi-plant-clip') >= 0 && e.parent.tag === 'g');
              if (cp) setA(cp.parent, 'visibility', 'hidden');
            }
          }
          const foot = footPieces[0], outline = foot && (foot.tag === 'path' ? foot : q(foot, e => e.tag === 'path'));
          const skinFill = foot && (foot.tag === 'path' ? attr(footPieces[1], 'fill') : outline && nextEl(outline) && attr(nextEl(outline), 'fill'));
          const fill = long ? (oldPaint && oldPaint[2] && attr(oldPaint[2], 'stroke')) || clothPaint.fabric : skinFill || '#fadbc0';
          const edge = long ? (oldPaint && oldPaint[0] && attr(oldPaint[0], 'stroke')) || clothPaint.line : '#c29980';
          // 正面長褲寬：28.5＋(wide−2)×衣櫥褲子座標→畫框的比例（腳那條路徑到畫框的變換）
          const frontS = !side && outline ? (() => { const M = ctm(outline); return Math.hypot(M[0], M[1]); })() : 1;
          const frontW = !side && outline ? 28.5 + ((+(clothPaint && clothPaint.wide) || 0) - 2) * frontS : 0;
          const width = long ? Number(oldPaint && oldPaint[2] && attr(oldPaint[2], 'stroke-width')) || (side ? 23 : frontW || 28.5) : 15;
          const sideOld = side && !skirt;
          const root0 = project(sideOld ? leg.root : leg.root0), knee = project(leg.knee);
          let end = sideOld ? { x: knee.x + (project(leg.ankle).x - knee.x) * .83, y: knee.y + (project(leg.ankle).y - knee.y) * .83 } : project(leg.ankle);
          if (outline && !sideOld) {
            const { x, y, width: w, height: h } = footBox(model, side, index, P);
            const cx = x + w / 2, cy = y + h / 2;
            const shod = c.M.ui.dress && footPieces.some(e => attr(e, 'data-cloth') === 'shoe' || attr(e, 'data-mochi') === 'shoe-far' || has(e, 'data-side-cloth') || q(e, d => attr(d, 'data-cloth') === 'shoe' || has(d, 'data-side-cloth')));
            const shoeY = shod ? cloth.shoeTop({ cx, cy, w, h }) + 1.5 : cy;
            end = ap(ctm(outline), { x: cx, y: shoeY });
          }
          if (!leg.active && (!outline || Math.hypot(end.x - root0.x, end.y - root0.y) < leg.H * .32)) continue;
          const far = side && i === 1, flatHem = long;
          let clipSeq = 0;
          const layer = (d, over, alpha, dEdge, clipY, wd, clipTo, roundCap) => {
            const part = el('g');
            setA(part, 'data-rig-leg', index);
            if (long) setA(part, 'data-rig-fabric', '');
            if (over) { setA(part, 'data-rig-over', 1); after(body, part); } else if (old && old.parent) before(old, part); else before(body, part);
            if (alpha < 1) setA(part, 'opacity', alpha.toFixed(2));
            const cy = clipY != null ? clipY : leg.waist ? leg.waist.y + 1.5 : null;
            if (cy != null) {
              const cid = 'rf7-legclip-' + pid + '-' + index + (over ? 'o' : '') + (clipY != null ? 'h' : '') + (clipTo != null ? 'k' : '') + '-' + (clipSeq++);
              const cp = el('clipPath', [['id', cid], ['clipPathUnits', 'userSpaceOnUse']]), r = el('rect', [['x', '-9999'], ['y', String(cy)], ['width', '19999'], ['height', String(clipTo != null ? clipTo - cy : 1e5)]]);
              r.sc = true; append(cp, r); prepend(part, cp);
              setA(part, 'clip-path', 'url(#' + cid + ')');
            }
            setA(part, 'transform', mstr(inv(ctmParent(part))));
            const stroke = (color, w, dd) => {
              const p = el('path', [['d', dd || d], ['fill', 'none'], ['stroke', color], ['stroke-width', String(w)], ['stroke-linecap', flatHem && !roundCap ? 'butt' : 'round'], ['stroke-linejoin', 'round']]);
              p.sc = true; append(part, p);
            };
            const W0 = wd || width; stroke(edge, W0 + 2.6, dEdge); stroke(fill, W0);
            return part;
          };
          let dEdge = null;
          if (leg.waist && leg.active) {
            const len = Math.hypot(knee.x - root0.x, knee.y - root0.y), cut = Math.min(width * K.FRONT_LEG.bare, len * .9);
            const from = len > 1e-6 ? { x: root0.x + (knee.x - root0.x) * cut / len, y: root0.y + (knee.y - root0.y) * cut / len } : root0;
            dEdge = 'M' + point(from) + ' L' + point(knee) + ' L' + point(end);
          }
          if (flatHem) {
            const a = leg.active ? knee : root0, L = Math.hypot(end.x - a.x, end.y - a.y) || 1, ux = (end.x - a.x) / L, uy = (end.y - a.y) / L;
            let e1 = side ? { x: end.x + ux * width / 2, y: end.y + uy * width / 2 } : end, e2 = { x: e1.x + ux * 1.3, y: e1.y + uy * 1.3 };
            // 側面：褲口對齊鞋口（鞋子外框最上緣、腳踝那一欄，投影到小腿線上）再往鞋上多蓋 0.2 褲管寬
            const shoe = sideOld && c.M.ui.dress ? footPieces.map(e => shoeSel(e) ? e : q(e, shoeSel)).find(Boolean) : null;
            if (shoe) {
              const M = ctm(shoe), b = shoeBox(c, shoe, model, index, P), an = project(leg.ankle);
              const loc = ap(inv(M), an), top = ap(M, { x: loc.x, y: b.y });
              const t = (top.x - a.x) * ux + (top.y - a.y) * uy + width * .2;
              e2 = { x: a.x + ux * t, y: a.y + uy * t }; e1 = { x: e2.x - ux * 1.3, y: e2.y - uy * 1.3 };
            }
            dEdge = dEdge ? dEdge.replace(/ L[^L]*$/, ' L' + point(e2)) : 'M' + point(root0) + (leg.active ? ' L' + point(knee) : '') + ' L' + point(e2);
            end = e1;
          }
          const legD = 'M' + point(root0) + (leg.active ? ' L' + point(knee) : '') + ' L' + point(end), main = layer(legD, false, 1, dEdge);
          if (leg.waist && leg.active) {
            setA(main, 'data-rig-under', attr(main, 'data-rig-leg')); delA(main, 'data-rig-leg');
            // 褲管＝固定長度的管子（FRONT_LEG.len×褲頭到屁股底），從鞋口沿小腿往上量；頂超過褲頭上緣＝相交：切在褲頭、蓋外套、切口圓頭當膝蓋；沒相交＝整條墊上衣底下
            const wy = leg.waist.y, Lt = K.FRONT_LEG.len * (root0.y - wy) / K.FRONT_LEG.hip;
            const sx = knee.x - end.x, sy = knee.y - end.y, sl = Math.hypot(sx, sy);
            const u = sl > 1e-6 && sy < 0 ? { x: sx / sl, y: sy / sl } : { x: 0, y: -1 };
            let top = { x: end.x + u.x * Lt, y: end.y + u.y * Lt };
            // 褲口淺色紋路（衣櫥 leg() 的 bands：褲口往上 2.3、兩側各內縮 1.6、粗 2.6、hem 色）
            const band = part => { if (!clothPaint || !clothPaint.hem) return; const k = frontS, cc = { x: end.x + u.x * 2.3 * k, y: end.y + u.y * 2.3 * k }, h = width / 2 - 1.6 * k;
              const p = el('path', [['d', 'M' + point({ x: cc.x + u.y * h, y: cc.y - u.x * h }) + ' L' + point({ x: cc.x - u.y * h, y: cc.y + u.x * h })], ['fill', 'none'], ['stroke', clothPaint.hem], ['stroke-width', String(2.6 * k)], ['stroke-linecap', 'round']]); p.sc = true; append(part, p); };
            if (top.y < wy) {
              top = { x: end.x + u.x * (wy - end.y) / u.y, y: wy };
              detach(main);
              const tube = layer('M' + point(top) + ' L' + point(end), false, 1, null, -9999);
              const [edgeP, fillP] = kidsEl(tube).filter(e => e.tag === 'path');
              const tip = { x: top.x - u.x * .01, y: top.y - u.y * .01 };
              const cap = src => { const cc = clone(src); setA(cc, 'd', 'M' + point(top) + ' L' + point(tip)); setA(cc, 'stroke-linecap', 'round'); return cc; };
              after(edgeP, cap(edgeP)); after(fillP, cap(fillP));
              band(tube);
            } else {
              if (hemY != null && top.y > hemY - 2 && u.y < -1e-6) top = { x: end.x + u.x * (hemY - 2 - end.y) / u.y, y: hemY - 2 };
              const tubeD = 'M' + point(top) + ' L' + point(end), bare = Math.min(width * K.FRONT_LEG.bare, Lt * .9);
              const tubeEdge = 'M' + point({ x: top.x - u.x * bare, y: top.y - u.y * bare }) + ' L' + point({ x: end.x - u.x * 1.3, y: end.y - u.y * 1.3 });
              const [edgeP, fillP] = kidsEl(main).filter(e => e.tag === 'path'); setA(edgeP, 'd', tubeEdge); setA(fillP, 'd', tubeD);
              band(main);
            }
          }
          const show = K.clamp((leg.fold - .3) / .25, 0, 1);
          if (!pose.layerOrder && !K.autoLayerOrder(pose, side) && !long && !skirt && !far && show > 0) {
            const back = Math.min(1, width * .9 / Math.max(leg.lens[0], 1e-6));
            const from = { x: knee.x + (root0.x - knee.x) * back, y: knee.y + (root0.y - knee.y) * back };
            const over = layer('M' + point(from) + ' L' + point(knee) + ' L' + point(end), true, show);
            const shoe = side && show > .5 && qm(root, 'legs');
            if (shoe && shoe.parent) {
              const m = mul(inv(ctmParent(over)), ctmParent(shoe));
              const wrap = el('g', [['transform', mstr(m)]]);
              setA(wrap, 'data-rig-leg', index); before(over, wrap); append(wrap, shoe);
            }
          }
          if (old) detach(old);
        }
      }
      // 側面鞋子外框（工坊量的鞋子外框）：衣櫥側面鞋是照腳的位置平移畫的 → 第一次量「鞋框－腳橢圓中心」存起來，之後跟著這格腳的橢圓中心
      function shoeBox(c, shoe, model, index, P) {
        const fb = footBox(model, true, index, P), fc = { x: fb.x + fb.width / 2, y: fb.y + fb.height / 2 };
        const mk = memoKey(c, 'side') + '|shoe' + index;
        let o = MEMO.get(mk);
        if (!o) { const b = bbox(shoe); o = b ? { dx: b.x - fc.x, dy: b.y - fc.y, w: b.width, h: b.height } : { dx: -fb.width / 2, dy: -fb.height / 2, w: fb.width, h: fb.height }; MEMO.set(mk, o); }
        return { x: fc.x + o.dx, y: fc.y + o.dy, width: o.w, height: o.h };
      }

      // ── 工坊 lowerBodyParts：下半身與下裝（站著的身形照腰線裁成上下兩層）
      function lowerBodyParts(c, body, model, side, sit, pid) {
        const torso = q(body, mochi('torso')) || body;
        const clothes = kidsEl(torso).filter(e => attr(e, 'data-cloth') === 'bottom');
        if (side) {
          const bottom = (c.W.MOCHI_SIDE_CLOTHES_DATA && c.W.MOCHI_SIDE_CLOTHES_DATA.bottom[c.M.OUTFIT.bottom]) || [];
          const ids = new Set(bottom.map(piece => piece.id));
          const sc = q(torso, mochi('side-clothes'));
          clothes.push(...(sc ? qa(sc, e => has(e, 'data-side-cloth')) : []).filter(e => ids.has(attr(e, 'data-side-cloth'))));
        }
        const core = kidsEl(torso).find(e => e.tag === 'g' && !e.at.length && kidsEl(e)[0] && kidsEl(e)[0].tag === 'path');
        if (!core) return clothes;
        const paths = kidsEl(core), count = paths.length / 2;
        if (sit > 0 && count >= 2) return [paths[1], paths[count + 1], ...clothes];
        const points = (side ? model.side : model).body.map(p => p.y);
        const top = Math.min(...points), waist = top + model.waist * (Math.max(...points) - top);
        const mk = memoKey(c, side ? 'side' : 'front') + '|core', cb = MEMO.get(mk) || (MEMO.set(mk, bbox(core)), MEMO.get(mk));
        const { x, y, width, height } = cb, pad = 5;
        const upperId = 'rf7-upper-waist-' + pid, lowerId = 'rf7-lower-waist-' + pid;
        const pre = parse('<defs><clipPath id="' + upperId + '"><rect x="' + (x - pad) + '" y="' + (y - pad) + '" width="' + (width + 2 * pad) + '" height="' + (waist - y + pad + .35) + '"/></clipPath>' +
          '<clipPath id="' + lowerId + '"><rect x="' + (x - pad) + '" y="' + (waist - .35) + '" width="' + (width + 2 * pad) + '" height="' + (y + height + pad - waist + .35) + '"/></clipPath></defs>' +
          '<g clip-path="url(#' + upperId + ')"></g><g clip-path="url(#' + lowerId + ')"></g>').kids;
        pre.slice().reverse().forEach(n => prepend(core, n));
        const upper = kidsEl(core)[1], lower = kidsEl(core)[2];
        append(lower, clone(paths[0])); append(lower, clone(paths[count]));
        append(upper, paths[0]); append(upper, paths[count]);
        const fcp = kidsEl(torso).map(g => g.tag === 'g' && kidsEl(g).find(e => e.tag === 'clipPath' && (attr(e, 'id') || '').indexOf('mochi-plant-clip') >= 0) ? g : null).find(Boolean);
        return [lower, fcp, ...clothes].filter(Boolean);
      }

      // ── 工坊 arrangePoseLayers：圖層照 layerOrder（膝蓋往前＝腿在頭上面、手底下）重排
      function arrangePoseLayers(root, c, face, pose, model, pid) {
        const side = face === 'left' || face === 'right';
        const hands = partsOf(root, ['fist-left', 'fist-right']);
        const hand = name => { const part = hands.find(e => (e.tag === '#raw' ? e.mochi : attr(e, 'data-mochi')) === name); return part ? (part.tag === '#raw' ? part : closest(part, mochi('fist-far')) || part) : null; };
        const sit = pose.feet.some(K.hasLegRig) ? 0 : pose.sit, skin = [];
        const layeredFeet = [0, 1].map(n => {
          const index = face === 'back' ? 1 - n : n;
          const rig = qa(root, e => attr(e, 'data-rig-leg') === String(index));
          let foot = footLayers(root, side, index, sit).filter(Boolean);
          if (rig.some(e => has(e, 'data-rig-fabric'))) {
            foot = foot.flatMap(e => {
              if (has(e, 'data-foot')) { skin.push(...kidsEl(e).slice(0, 2)); return kidsEl(e).slice(2); }
              if (attr(e, 'data-mochi') === 'legs') { skin.push(...kidsEl(e).slice(0, 1)); return kidsEl(e).slice(1); }
              if (e.tag === 'path' || attr(e, 'data-mochi') === 'foot-far') { skin.push(e); return []; }
              return [e];
            });
          }
          return [...foot, ...rig];
        });
        const body = qm(root, 'body');
        const lowerBody = [...(body ? lowerBodyParts(c, body, model, side, sit, pid) : []), ...skin, ...qa(root, e => has(e, 'data-rig-under'))];
        const layers = {
          rightHand: [hand(face === 'back' ? 'fist-left' : 'fist-right')],
          leftHand: [hand(face === 'back' ? 'fist-right' : 'fist-left')],
          head: partsOf(root, ['head', 'eyes', 'head-hair', 'back-veil', 'side-veil-top']),
          body: [...partsOf(root, ['side-clothes-back', 'neck', 'body']), ...qa(root, e => has(e, 'data-lab-clothes'))],
          lowerBody,
          legs: layeredFeet.flat(),
          backHair: partsOf(root, ['head-back', 'side-hair-back', 'side-veil'])
        };
        const tail = partsOf(root, ['tail']).find(e => e.parent === root) || null;
        for (const name of (pose.layerOrder || K.autoLayerOrder(pose, side)).slice().reverse()) {
          const nodes = [...new Set(layers[name].filter(Boolean))];
          const top = nodes.filter(e => !nodes.some(o => o !== e && contains(o, e)));
          const ord = order(root); top.sort((a, b) => ord.get(a) - ord.get(b));
          const group = el('g', [['data-pose-layer', name]]);
          for (const node of top) {
            if (node.parent === root) append(group, node);
            else { const wrap = el('g', [['transform', mstr(ctmParent(node))]]); append(wrap, node); append(group, wrap); }
          }
          if (tail) before(tail, group); else append(root, group);
        }
      }

      // 一格：inner＝衣櫥那格（去掉外層 <svg>），pose＝工坊 sample 那格，P＝衣櫥姿勢（make1 回的，算腳的橢圓用）；pid＝這個人（clip id 不撞）
      function draw(c, view, pose, P, inner, pid) {
        const face = view === 'side' ? 'left' : view, model = c.M.D, side = view === 'side';
        // 三段都不會動到的格（腳沒骨架、沒轉腳踝、不是側面裙子、不排圖層）：原樣回去，不拆字串
        const skirt = side && c.W.MOCHI_CLOTHES && (c.W.MOCHI_CLOTHES.kinds.bottom[c.M.OUTFIT.bottom] || {}).skirt && c.M.ui.dress;
        if (!pose.feet.some(K.hasLegRig) && !skirt && !pose.layerOrder && !pose.feet.some(f => K.clamp(f.rot, ...K.ankleLimits(face)))) return inner;
        const root = splitTop(inner);
        if (!qm(root, 'body')) return inner;
        turnAnkles(root, pose, face, model, P);
        drawLegRig(root, c, face, pose, model, P, pid);
        if (pose.layerOrder || K.autoLayerOrder(pose, face === 'left' || face === 'right')) arrangePoseLayers(root, c, face, pose, model, pid);
        return out(root);
      }
      return { draw, _t: { parse, out, splitTop, pathBox, bbox, footBox, parseT, ctm } };
    })(LABK);
    // 兩個動作（mochi-ai-motions v2，建檔時已經過工坊 norm）：front＝後牆前坐地上（正面）；side＝左右牆坐地上（側面，朝左那張、朝右由外層鏡射）
    const FLOOR_MOT = {"front":{"name":"坐地上（正面）","people":1,"len":2,"loop":"once","tracks":[{"face":"front","keys":[{"t":0},{"t":0.25,"body":{"dy":0.4,"rot":-4,"sx":0.97,"sy":1.03},"head":{"dy":2,"rot":-5},"fists":[{"dx":-12,"dy":-8},{"dx":-8,"dy":-5}],"feet":[{"hip":11.312363173310612,"knee":22.957471851701058},{"hip":9.572840559908737,"knee":23.286309389859667}]},{"t":0.55,"sit":1,"body":{"dy":10,"rot":4,"sx":1.08,"sy":0.92},"head":{"dy":5,"rot":6},"fists":[{"dx":20,"dy":16},{"dx":10,"dy":16.8}],"feet":[{"hip":71,"knee":110.8,"dx":0.7109268813889287,"dy":2.6624288740154043},{"hip":80.1,"knee":95.7}]},{"t":0.78,"sit":1,"body":{"dy":30.7,"rot":1,"sx":1.03,"sy":0.98},"head":{"dy":1,"rot":2},"fists":[{"dx":16,"dy":12},{"dx":10,"dy":8}],"expr":"calm","feet":[{"hip":57.4,"knee":0,"rot":-2},{"hip":66.7,"knee":0}]},{"t":0.999,"sit":1,"body":{"rot":2,"sx":1.04,"sy":0.97,"dy":37.4},"head":{"rot":3},"fists":[{"dx":18,"dy":14},{"dx":12,"dy":10}],"expr":"calm","feet":[{"hip":59.5,"knee":0,"rot":-10},{"hip":68.9,"knee":18}]}]}],"plant":true,"gap":330,"gapY":0},"side":{"name":"坐地上（側面）","people":1,"len":2,"loop":"once","tracks":[{"face":"right","keys":[{"t":0},{"t":0.25,"body":{"dy":-8,"rot":-4,"sx":0.97,"sy":1.03},"head":{"dy":2,"rot":-5},"fists":[{"dx":-12,"dy":-8},{"dx":-8,"dy":-5}]},{"t":0.55,"sit":1,"body":{"dy":10,"rot":4,"sx":1.08,"sy":0.92},"head":{"dy":5,"rot":6},"fists":[{"dx":20,"dy":16},{"dx":10,"dy":16.8}],"feet":[{"hip":71,"knee":110.8,"dx":0.7109268813889287,"dy":2.6624288740154043},{"hip":80.1,"knee":95.7}]},{"t":0.78,"sit":1,"body":{"dy":11.7,"rot":1,"sx":1.03,"sy":0.98},"head":{"dy":1,"rot":2},"fists":[{"dx":16,"dy":12},{"dx":10,"dy":8}],"expr":"calm","feet":[{"hip":57.4,"knee":0,"rot":-2},{"hip":66.7,"knee":0}]},{"t":0.999,"sit":1,"body":{"rot":2,"sx":1.04,"sy":0.97,"dy":16.9},"head":{"rot":3},"fists":[{"dx":18,"dy":14},{"dx":12,"dy":10}],"expr":"calm","feet":[{"hip":59.5,"knee":0,"rot":-10},{"hip":68.9,"knee":18}]}]}],"plant":true,"gap":330,"gapY":0}};
    // 裝進角色（同工坊 install：正面、側面兩份都裝）；同一個名字裝過就不再裝
    const floorKey = (c, id) => { const key = 'rf7_floor_' + id; if (!c.M.MOTIONS[key]) { const m = FLOOR_MOT[id]; LABK.install(c, m, m.tracks[0], key); } return key; };
    // 動作時間：到了＝從站著往後播、播到最後一格停住（坐著）；叫起來＝從當時那格往回播到站著（坐到一半叫起來也從那格往回），播完 0 才放開
    const labFloorAt = (a, t) => { const m = FLOOR_MOT[a.spot.lab], D = LABK.lastKeyT(m) * m.len, e = Math.min(D, Math.max(0, (a.upAt != null ? a.upAt : t) - a.t0)); return a.upAt != null ? Math.max(0, e - (t - a.upAt)) : e; };
    // 一格：工坊 sample 那格（畫腿用的 pose）＋衣櫥姿勢（make1 回的，腳的橢圓位置）→ 衣櫥那格字串 → 字串版畫腿。
    //   人整個用站著的對齊（腳底那條線對地；工坊坐地上不走衣櫥坐姿 sit，身體自己往下沉），衣櫥地上影子留著（工坊也留在地上）。
    //   位置：站位（spot.stand）往 spot.floor 滑，滑多少＝動作的 sit（0 站著～1 坐好）；側面滑到靠牆那點（背靠牆），正面不滑（腳在前、屁股在後）。
    function floorSvg(R, p, t, c) {
      const a = p.act, id = a.spot.lab, m = FLOOR_MOT[id], mt = labFloorAt(a, t), vw = a.spot.view || 'front', key = floorKey(c, id);
      const s = LABK.sample(m.tracks[0].keys, ((mt / m.len) % 1 + 1) % 1), P = (vw === 'side' ? c.M.SIDE_MOTIONS : c.M.MOTIONS)[key].at(mt);
      const inner = LABDRAW.draw(c, vw, s, P, strip(c.frame({ motion: key, view: vw, t: mt, expr: s.expr || undefined })), p.id);
      const st0 = a.spot.stand, fl = a.spot.floor || st0, k = s.sit;
      const pos = { x: st0.x + (fl.x - st0.x) * k, z: st0.z + (fl.z - st0.z) * k, y: 0, sit: 0 };
      return { svg: '<g data-pid="' + p.id + '">' + RF.personSeated(R, pos, { inner, box: c.box({ motion: 'idle', view: vw }), mirror: !!a.spot.mirror }) + '</g>', x: pos.x, z: pos.z, after: [] };
    }

    // ── 拳頭伸到把手：在人的 svg 字串裡找到那隻拳頭，照它上層的變換把畫面上的位移換回它自己的座標，前面加一個 translate
    //   拳頭在哪＝拳頭圖形外框的中心；手臂長＝人整個外框高的三成（搆不到就只伸到這麼長）
    const TF_RE = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g;
    const mul = (A, B) => [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3], A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];
    const apply = (M, x, y) => [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]];
    function tfOf(s) {
      let M = [1, 0, 0, 1, 0, 0], m; if (!s) return M;
      TF_RE.lastIndex = 0;
      while ((m = TF_RE.exec(s))) {
        const v = m[2].trim().split(/[\s,]+/).filter(Boolean).map(Number), k = m[1];
        let T;
        if (k === 'matrix') T = v;
        else if (k === 'translate') T = [1, 0, 0, 1, v[0] || 0, v[1] || 0];
        else if (k === 'scale') T = [v[0], 0, 0, v[1] != null ? v[1] : v[0], 0, 0];
        else if (k === 'rotate') { const a = v[0] * Math.PI / 180, c = Math.cos(a), sn = Math.sin(a), cx = v[1] || 0, cy = v[2] || 0; T = mul(mul([1, 0, 0, 1, cx, cy], [c, sn, -sn, c, 0, 0]), [1, 0, 0, 1, -cx, -cy]); }
        else if (k === 'skewX') T = [1, 0, Math.tan(v[0] * Math.PI / 180), 1, 0, 0];
        else T = [1, Math.tan(v[0] * Math.PI / 180), 0, 1, 0, 0];
        M = mul(M, T);
      }
      return M;
    }
    // 標籤掃描：<名字 屬性…> ／ </名字> ／ <名字 …/>
    const TAG_RE = /<(\/?)([A-Za-z][\w:.-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
    const attrOf = (a, n) => { const m = a.match(new RegExp('(?:^|\\s)' + n + '="([^"]*)"')); return m ? m[1] : null; };
    // 不算外框的容器（定義、裁切、漸層…）
    const NOBOX = { defs: 1, clipPath: 1, mask: 1, linearGradient: 1, radialGradient: 1, pattern: 1, symbol: 1, filter: 1, marker: 1, title: 1, desc: 1, style: 1, metadata: 1, script: 1 };
    // idx 那個元素所在的座標（它上層全部 transform 乘起來）
    function ctmAt(s, idx) {
      const stack = [[1, 0, 0, 1, 0, 0]]; let m; TAG_RE.lastIndex = 0;
      while ((m = TAG_RE.exec(s)) && m.index < idx) {
        if (m[1]) { stack.pop(); continue; }
        if (/\/\s*$/.test(m[3])) continue;
        stack.push(mul(stack[stack.length - 1], tfOf(attrOf(m[3], 'transform'))));
      }
      return stack[stack.length - 1];
    }
    // path 的緊外框（曲線取極值，不是控制點）
    function pathBox(d, B) {
      const tk = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) || [];
      let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0, cx = 0, cy = 0, qx = 0, qy = 0, prev = '';
      const add = (px, py) => { if (px < B[0]) B[0] = px; if (py < B[1]) B[1] = py; if (px > B[2]) B[2] = px; if (py > B[3]) B[3] = py; };
      const num = () => +tk[i++];
      const cubic = (x0, y0, x1, y1, x2, y2, x3, y3) => {
        add(x3, y3);
        [[x0, x1, x2, x3], [y0, y1, y2, y3]].forEach((P, ax) => {
          const a = -P[0] + 3 * P[1] - 3 * P[2] + P[3], b = 2 * (P[0] - 2 * P[1] + P[2]), c = P[1] - P[0];
          const ts = Math.abs(a) < 1e-12 ? (Math.abs(b) < 1e-12 ? [] : [-c / b]) : (() => { const D = b * b - 4 * a * c; if (D < 0) return []; const r = Math.sqrt(D); return [(-b + r) / (2 * a), (-b - r) / (2 * a)]; })();
          ts.forEach(t => { if (t > 0 && t < 1) { const u = 1 - t, X = u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, Y = u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3; add(X, Y); } });
        });
      };
      const quad = (x0, y0, x1, y1, x2, y2) => cubic(x0, y0, x0 + 2 / 3 * (x1 - x0), y0 + 2 / 3 * (y1 - y0), x2 + 2 / 3 * (x1 - x2), y2 + 2 / 3 * (y1 - y2), x2, y2);
      while (i < tk.length) {
        if (/[a-zA-Z]/.test(tk[i])) cmd = tk[i++];
        else if (!cmd) { i++; continue; }
        const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase(), ox = rel ? x : 0, oy = rel ? y : 0;
        if (C === 'Z') { x = sx; y = sy; prev = 'Z'; continue; }
        if (C === 'M') { x = ox + num(); y = oy + num(); sx = x; sy = y; add(x, y); cmd = rel ? 'l' : 'L'; prev = 'M'; continue; }
        if (C === 'L') { x = ox + num(); y = oy + num(); add(x, y); }
        else if (C === 'H') { x = ox + num(); add(x, y); }
        else if (C === 'V') { y = oy + num(); add(x, y); }
        else if (C === 'C') { const x1 = ox + num(), y1 = oy + num(), x2 = ox + num(), y2 = oy + num(), x3 = ox + num(), y3 = oy + num(); cubic(x, y, x1, y1, x2, y2, x3, y3); cx = x2; cy = y2; x = x3; y = y3; }
        else if (C === 'S') { const x1 = /[CS]/.test(prev) ? 2 * x - cx : x, y1 = /[CS]/.test(prev) ? 2 * y - cy : y, x2 = ox + num(), y2 = oy + num(), x3 = ox + num(), y3 = oy + num(); cubic(x, y, x1, y1, x2, y2, x3, y3); cx = x2; cy = y2; x = x3; y = y3; }
        else if (C === 'Q') { const x1 = ox + num(), y1 = oy + num(), x2 = ox + num(), y2 = oy + num(); quad(x, y, x1, y1, x2, y2); qx = x1; qy = y1; x = x2; y = y2; }
        else if (C === 'T') { const x1 = /[QT]/.test(prev) ? 2 * x - qx : x, y1 = /[QT]/.test(prev) ? 2 * y - qy : y, x2 = ox + num(), y2 = oy + num(); quad(x, y, x1, y1, x2, y2); qx = x1; qy = y1; x = x2; y = y2; }
        else if (C === 'A') {   // 弧：取 48 個點（外框只用來找拳頭中心和人有多高）
          const rx = Math.abs(num()), ry = Math.abs(num()), rot = num() * Math.PI / 180, fa = num(), fs = num(), x2 = ox + num(), y2 = oy + num();
          if (!rx || !ry) add(x2, y2);
          else {
            const co = Math.cos(rot), si = Math.sin(rot), dx = (x - x2) / 2, dy = (y - y2) / 2, x1p = co * dx + si * dy, y1p = -si * dx + co * dy;
            let Rx = rx, Ry = ry; const lam = x1p * x1p / (Rx * Rx) + y1p * y1p / (Ry * Ry); if (lam > 1) { Rx *= Math.sqrt(lam); Ry *= Math.sqrt(lam); }
            const num2 = Rx * Rx * Ry * Ry - Rx * Rx * y1p * y1p - Ry * Ry * x1p * x1p, den = Rx * Rx * y1p * y1p + Ry * Ry * x1p * x1p;
            const k = (fa === fs ? -1 : 1) * Math.sqrt(Math.max(0, num2 / den)), cxp = k * Rx * y1p / Ry, cyp = -k * Ry * x1p / Rx;
            const ccx = co * cxp - si * cyp + (x + x2) / 2, ccy = si * cxp + co * cyp + (y + y2) / 2;
            const ang = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
            const t1 = ang(1, 0, (x1p - cxp) / Rx, (y1p - cyp) / Ry); let dt = ang((x1p - cxp) / Rx, (y1p - cyp) / Ry, (-x1p - cxp) / Rx, (-y1p - cyp) / Ry);
            if (!fs && dt > 0) dt -= 2 * Math.PI; else if (fs && dt < 0) dt += 2 * Math.PI;
            for (let j = 0; j <= 48; j++) { const a = t1 + dt * j / 48; add(ccx + Rx * Math.cos(a) * co - Ry * Math.sin(a) * si, ccy + Rx * Math.cos(a) * si + Ry * Math.sin(a) * co); }
          }
          x = x2; y = y2;
        }
        else { i++; }
        prev = C;
      }
    }
    // idx 那個元素的外框（在它自己 transform 之後的座標裡；子元素各自的外框照它們的 transform 轉成四角再取外接框，同瀏覽器 getBBox）
    function boxAt(s, idx) {
      TAG_RE.lastIndex = idx; const m0 = TAG_RE.exec(s);
      const own = (name, a) => {
        const B = [Infinity, Infinity, -Infinity, -Infinity], n = +attrOf(a, 'x') || 0, ny = +attrOf(a, 'y') || 0;
        if (name === 'path') pathBox(attrOf(a, 'd') || '', B);
        else if (name === 'rect' || name === 'image') { const w = +attrOf(a, 'width') || 0, h = +attrOf(a, 'height') || 0; B[0] = n; B[1] = ny; B[2] = n + w; B[3] = ny + h; }
        else if (name === 'circle' || name === 'ellipse') { const cx = +attrOf(a, 'cx') || 0, cy = +attrOf(a, 'cy') || 0, r = +attrOf(a, 'r') || 0, rx = name === 'circle' ? r : +attrOf(a, 'rx') || 0, ry = name === 'circle' ? r : +attrOf(a, 'ry') || 0; B[0] = cx - rx; B[1] = cy - ry; B[2] = cx + rx; B[3] = cy + ry; }
        else if (name === 'line') { const x1 = +attrOf(a, 'x1') || 0, y1 = +attrOf(a, 'y1') || 0, x2 = +attrOf(a, 'x2') || 0, y2 = +attrOf(a, 'y2') || 0; B[0] = Math.min(x1, x2); B[1] = Math.min(y1, y2); B[2] = Math.max(x1, x2); B[3] = Math.max(y1, y2); }
        else if (name === 'polyline' || name === 'polygon') { const v = (attrOf(a, 'points') || '').trim().split(/[\s,]+/).map(Number); for (let j = 0; j + 1 < v.length; j += 2) { B[0] = Math.min(B[0], v[j]); B[1] = Math.min(B[1], v[j + 1]); B[2] = Math.max(B[2], v[j]); B[3] = Math.max(B[3], v[j + 1]); } }
        return B;
      };
      const hidden = a => attrOf(a, 'display') === 'none' || /display\s*:\s*none/.test(attrOf(a, 'style') || '');
      const uni = (A, B, M) => { if (!(B[2] >= B[0])) return; [[B[0], B[1]], [B[2], B[1]], [B[0], B[3]], [B[2], B[3]]].forEach(q => { const p = M ? apply(M, q[0], q[1]) : q; if (p[0] < A[0]) A[0] = p[0]; if (p[1] < A[1]) A[1] = p[1]; if (p[0] > A[0 + 2]) A[2] = p[0]; if (p[1] > A[3]) A[3] = p[1]; }); };
      // 遞迴：回傳 [外框（自己子座標）, 結束位置]
      function walk(m) {
        const name = m[2], a = m[3], self = /\/\s*$/.test(a);
        const B = own(name, a);
        if (self) return [B, TAG_RE.lastIndex];
        let mm;
        while ((mm = TAG_RE.exec(s))) {
          if (mm[1]) return [B, TAG_RE.lastIndex];
          const sub = walk(mm);
          if (!NOBOX[mm[2]] && !hidden(mm[3])) uni(B, sub[0], tfOf(attrOf(mm[3], 'transform')));
          TAG_RE.lastIndex = sub[1];
        }
        return [B, s.length];
      }
      return walk(m0)[0];
    }
    // 在第 idx 個標籤的 transform 前面加一段 translate（同 DOM 版 setAttribute('transform', 'translate(…) ' + 舊的)）
    function prependTf(s, idx, tx, ty) {
      TAG_RE.lastIndex = idx; const m = TAG_RE.exec(s), a = m[3], old = attrOf(a, 'transform');
      const add = 'translate(' + tx + ' ' + ty + ') ';
      const na = old != null ? a.replace(/(^|\s)transform="[^"]*"/, '$1transform="' + add + old + '"') : a.replace(/(\/?)\s*$/, ' transform="' + add + '"$1');
      return s.slice(0, m.index) + '<' + m[2] + na + '>' + s.slice(TAG_RE.lastIndex);
    }
    const tagIdx = (s, test) => { let m; TAG_RE.lastIndex = 0; while ((m = TAG_RE.exec(s))) if (!m[1] && test(m[3])) return m.index; return -1; };
    // 一個人的 svg：照 handDoors 一筆筆挪拳頭（同 DOM 版 reachHandles：拳頭中心→目標點的位移 × 權重，超過手臂長就縮到手臂長）
    function reachOne(svg, h) {
      const ob = OBJS[h.fid], w = h.pt || (ob && ob.handles && ob.handles[h.door]);
      if (!w) return svg;
      const q = R.project(w[0], w[1], w[2]); if (!q) return svg;
      const tp = { x: q[0], y: q[1] };
      const fs = ['fist-left', 'fist-right'].map(k => ({ k, i: tagIdx(svg, a => attrOf(a, 'data-mochi') === k) })).filter(e => e.i >= 0).map(e => {
        TAG_RE.lastIndex = e.i; const a = TAG_RE.exec(svg)[3], M = mul(ctmAt(svg, e.i), tfOf(attrOf(a, 'transform'))), B = boxAt(svg, e.i), c = apply(M, (B[0] + B[2]) / 2, (B[1] + B[3]) / 2);
        return { k: e.k, i: e.i, x: c[0], y: c[1] };
      });
      if (!fs.length) return svg;
      const f = (h.fist && fs.find(e => e.k === h.fist)) || fs.reduce((a, b) => Math.hypot(b.x - tp.x, b.y - tp.y) < Math.hypot(a.x - tp.x, a.y - tp.y) ? b : a);
      const G = boxAt(svg, 0), dist = Math.hypot(tp.x - f.x, tp.y - f.y), arm = (G[3] - G[1]) * 0.3, k = dist > arm ? arm / dist : 1;
      const dx = (tp.x - f.x) * h.w * k, dy = (tp.y - f.y) * h.w * k;
      const nudge = (s, i) => { const P = ctmAt(s, i), det = P[0] * P[3] - P[1] * P[2]; if (!det) return s; return prependTf(s, i, ((P[3] * dx - P[2] * dy) / det).toFixed(2), ((-P[1] * dx + P[0] * dy) / det).toFixed(2)); };
      svg = nudge(svg, f.i);
      if (h.carry) { const cls = h.carry.replace(/^\./, ''), ci = tagIdx(svg, a => (' ' + (attrOf(a, 'class') || '') + ' ').indexOf(' ' + cls + ' ') >= 0); if (ci >= 0) svg = nudge(svg, ci); }
      return svg;
    }
    function reachHandles(people) {
      return people.map(q => {
        const m = /^<g data-pid="([^"]*)"/.exec(q.svg), pid = m && m[1];
        let svg = q.svg;
        handDoors.forEach(h => { if (String(h.pid) === pid) svg = reachOne(svg, h); });
        return svg === q.svg ? q : Object.assign({}, q, { svg });
      });
    }
    // 同桌有人補畫桌面時，先畫的手（含手機）一起提到最後一張桌面之上，保留原來的人物順序。
    //   （排前後照 os_room_live 的 order，跟最後畫出來的順序一樣）
    function liftTableHands(people) {
      const HH = '<g class="rf-person-hand" data-tbl="', HF = '<g class="rf-dtable-front" data-tbl="';
      const find = (s, head) => { const r = []; let k = 0; while ((k = s.indexOf(head, k)) >= 0) { r.push({ k, tid: s.slice(k + head.length, s.indexOf('"', k + head.length)) }); k += head.length; } return r; };
      const tids = {};
      people.forEach(q => { find(q.svg, HH).forEach(e => { (tids[e.tid] = tids[e.tid] || { h: 0, f: 0 }).h++; }); find(q.svg, HF).forEach(e => { (tids[e.tid] = tids[e.tid] || { h: 0, f: 0 }).f++; }); });
      const go = Object.keys(tids).filter(k => tids[k].h >= 2 && tids[k].f >= 1);
      if (!go.length) return people;
      const od = LIVE.order(R, OBJS, people), pos = new Map(); od.seq.forEach((e, i) => { if (e.person) pos.set(e.person, i); });
      const out = people.map(q => Object.assign({}, q)), byOrig = new Map(people.map((q, i) => [q, out[i]]));
      const inOrder = people.slice().sort((a, b) => pos.get(a) - pos.get(b));
      go.forEach(tid => {
        const last = inOrder.filter(q => byOrig.get(q).svg.indexOf(HF + tid + '"') >= 0).pop(); if (!last) return;
        if (inOrder.find(q => byOrig.get(q).svg.includes(HH + tid + '"')) === last) return;
        let tail = '';
        inOrder.forEach(q => {
          const o = byOrig.get(q), pid = (/^<g data-pid="([^"]*)"/.exec(o.svg) || [])[1] || '';
          let r;
          while ((r = gRange(o.svg, HH + tid + '"'))) { tail += '<g data-pid="' + pid + '">' + o.svg.slice(r[0], r[1]) + '</g>'; o.svg = o.svg.slice(0, r[0]) + o.svg.slice(r[1]); }
        });
        byOrig.get(last).svg += tail;
      });
      return out;
    }

    // ── 一格
    // 家具生法照擺法＋選項：同一件、同樣選項就不重生（回傳複本，build 後面加 data-id 那些改的是複本）
    const memo = {};
    function rfM(it, RR, par, o) {
      const k = !o.lying && (!par || par._mk) ? it.type + '|' + (par ? par._mk : '') + '|' + JSON.stringify(o) : null;
      const L = memo[it.id] || (memo[it.id] = []);
      let hit = k && L.find(e => e.k === k);
      if (!hit) {
        const ob = par ? rf(it.type)(RR, par, o) : rf(it.type)(RR, o);
        if (ob && it.decals && window.OFFICE_WALLS) {   // 現成家具上的補丁、舊痕（辦公室第 1 級沙發）
          const add = ds => window.OFFICE_WALLS.decals(RR, ob._frame, ds), pi = o.lying ? ob.svg.indexOf('<g class="rf-person"') : -1;
          if (pi < 0) ob.svg = ob.svg.replace(/<\/g>$/, add(it.decals) + '</g>');
          else {
            // 有人躺在上面（小睡，人畫在沙發裡）：坐墊、靠墊上的補丁要在人底下，只有扶手側面那幾片（plane 'u'）還是畫在最後（扶手蓋在人前面）
            const ci = ob.svg.lastIndexOf('<clipPath', pi), at = ci >= 0 && /^<clipPath[^>]*>[\s\S]*?<\/clipPath><g clip-path="url\(#[^)]+\)">$/.test(ob.svg.slice(ci, pi)) ? ci : pi;
            ob.svg = ob.svg.slice(0, at) + add(it.decals.filter(d => d.plane !== 'u')) + ob.svg.slice(at).replace(/<\/g>$/, add(it.decals.filter(d => d.plane === 'u')) + '</g>');
          }
        }
        if (!k || !ob) return ob;
        hit = { k, ob }; L.unshift(hit); if (L.length > 4) L.pop();
      } else if (L[0] !== hit) { L.splice(L.indexOf(hit), 1); L.unshift(hit); }
      return Object.assign({}, hit.ob, { _mk: k });
    }
    let roomKey = null, lightS = null, STAT = null, statSig = null;
    function ensureRoom() {
      if (R && roomKey === st.type) return R;
      R = room(); roomKey = st.type; lightS = null; STAT = null; statSig = null;
      Object.keys(memo).forEach(k => delete memo[k]);
      if (opts.onRoom) opts.onRoom(st.type);
      return R;
    }
    // 換房間後先生一次那間的家具（穿門時要量門的站位、家具占哪）
    function drawRoom() {
      const t = nowS();
      ensureRoom(); OBJS = build(R, t); feet(R, OBJS); handDoors = [];
      arrive(t); chain(t); benchTick(t);
    }
    // 沒人在用時的整間家具：把人先拿開再生一次（給 os_room_live 的 scene.enter／update）
    function statics() {
      ensureRoom();
      const ppl = st.people; st.people = [];
      try { const o = build(R, nowS(), true); feet(R, o); return o; } finally { st.people = ppl; }
    }
    function lightOf() { if (lightS == null) { const f = SPECIAL[st.type] && SPECIAL[st.type].light; lightS = f ? f(R) : ''; } return lightS; }
    // 畫面上面要多留多少：浴缸後面的磁磚牆和浴簾、客廳的電視、陽台外景、房門門楣都比牆高
    function upOf() {
      const top = SPECIAL[st.type] && SPECIAL[st.type].top;
      let up = top ? +R.viewBox[1] * top : 0;
      if (R.balcony && R.balcony.up) up = Math.max(up, R.balcony.up);
      st.items.forEach(it => { const ob = OBJS[it.id]; if (it.type === 'roomDoor' && ob && ob.frame) [0, ob.size.w].forEach(u => { const w = ob.frame.at(u, 0, ob.size.h), q = R.project(w[0], w[1], w[2]); up = Math.max(up, 12 - q[1]); }); });
      return up;
    }
    // 一格：走到了就開始做事、做完接下一段、每件家具這一刻的樣子、每個人的 svg
    //   dyn＝跟「沒人在用」不一樣的那幾件（id → ob；null＝這一格不畫那件）
    //   reenter＝換了房間或收掉家具：用 statics 重新 scene.enter；changed＝平常的樣子變了的那幾件（開關燈、洗衣機裡有衣服），給 scene.update
    function frame() {
      const t = nowS();
      ensureRoom();
      OBJS = build(R, t); feet(R, OBJS); handDoors = [];
      arrive(t); chain(t); benchTick(t);
      let people = st.people.map(p => personSvg(R, p, OBJS, t)).filter(q => q.svg);
      if (handDoors.length) people = reachHandles(people);
      people = liftTableHands(people);
      const sig = st.type + '|' + JSON.stringify(st.items);
      let ch = null, reenter = false;
      if (sig !== statSig) {
        const old = STAT; STAT = statics(); statSig = sig;
        if (!old || Object.keys(old).some(k => !STAT[k])) reenter = true;   // 換房間、收掉家具：整間重新 enter
        else { ch = {}; Object.keys(STAT).forEach(k => { if (!old[k] || old[k].svg !== STAT[k].svg || old[k].depth !== STAT[k].depth) ch[k] = STAT[k]; }); if (!Object.keys(ch).length) ch = null; }
      }
      const dyn = {};
      Object.keys(OBJS).forEach(k => { const a = OBJS[k], b = STAT[k]; if (!b || a.svg !== b.svg || a.depth !== b.depth) dyn[k] = a; });
      Object.keys(STAT).forEach(k => { if (!OBJS[k]) dyn[k] = null; });
      const fr = { t, R, objs: OBJS, people, dyn, changed: ch, reenter, statics: reenter ? STAT : null, light: lightOf(), up: upOf() };
      flush();
      return fr;
    }
    // 整張 svg（跟房間工作台畫出來的同一格逐字一樣；正式畫面走 os_room_live，這個拿來對答案）
    function compose(fr) {
      let svg = composeAll(fr.R, fr.objs, fr.people);
      if (fr.light) svg = svg.replace(/<\/svg>\s*$/, fr.light + '</svg>');
      if (fr.up > 0) svg = svg.replace(/^<svg viewBox="0 0 ([\d.]+) ([\d.]+)"/, (m, w, h) => '<svg viewBox="0 ' + (-fr.up).toFixed(1) + ' ' + w + ' ' + (+h + fr.up).toFixed(1) + '"');
      return svg;
    }
    // 第一格 frame() 之前就叫 doAct：家具還沒生（OBJS 空的），站位、沙發格子、門的路線都找不到。先生一次（只生家具，不推進走路、不接下一段）
    function objsReady() { if (!Object.keys(OBJS).length) { ensureRoom(); OBJS = build(R, nowS()); feet(R, OBJS); } }
    const person = p => typeof p === 'object' ? p : st.people.find(q => q.id === p);
    const item = it => typeof it === 'object' ? it : st.items.find(i => i.id === it);
    return {
      CAT, AIDS, SPECIAL, DOOR_TO, catOf, actsOf, chars,
      get state() { return st; },
      get R() { return R; },
      frame, statics, compose, room: ensureRoom,
      doAct: (p, it, kind, o) => { objsReady(); p = person(p); act(p, item(it), kind); if (o && o.since != null) settleAct(p, o.since); },
      // 這個動作最短要播幾秒（整段一次：STAY 中間那段只會多繞、不會跳過，見 actT）：呼叫端排「做到幾點」時別短過它，不然收尾（沖水、站起來）還沒播就被下一件換掉
      tailLen: kind => kind === 'wash' || kind === 'face' ? actLen('dry') + 2 : kind === 'shower' || kind === 'showerBlow' ? Math.max(actLen('dryHair'), actLen('blow')) + 3 : 0,   // 做完會接著走去做的那段（chain）要幾秒：呼叫端算這件事本身幾點收時要扣掉（淋浴是會一直繞的，endAt 不扣就洗到整段結束、沒時間擦）
      minLen: kind => { const L = actLen(kind); return !isFinite(L) ? 0 : L + (kind === 'wash' || kind === 'face' ? actLen('dry') + 2 : kind === 'shower' || kind === 'showerBlow' ? Math.max(actLen('dryHair'), actLen('blow')) + 3 : 0); },   // 洗手、洗臉完接著走去擦（chain），走路約 2 秒；淋浴完接著擦或吹頭髮（走到毛巾架／洗手台約 3 秒），習慣差那種（showerLazy）不擦
      stop: p => { p = person(p); if (p.act && p.act.kind === 'bench') return benchBusy(p, p.act, nowS(), null); if (!putRemoteBack(p, null)) stopPerson(p); },
      sitFloor: (p, pt, o) => { ensureRoom(); objsReady(); p = person(p); floorClick(p, pt); if (o && o.since != null) settleAct(p, o.since); },
      seatsOf: id => OBJS[id] && OBJS[id].spec && (OBJS[id].spec.seats || OBJS[id].spec.seat) ? seatsOf(OBJS[id]) : null,
      waitBeside: (p,it,rank,pose) => { objsReady(); waitBeside(p,it,rank,pose); },
      walk: (p, to) => { p = person(p); stopPerson(p); walkTo(p, to, null); },
      seatedOn: p => seatedOn(person(p), nowS()),
      remove: id => removeItem(id),
      switchTo: to => { switchTo(to); ensureRoom(); },
      kitchenActs: it => { objsReady(); return kitchenActs(item(it)); },
      floorAt: (sx, sy) => floorAt(sx, sy, ensureRoom()),
      // 擺放（12-13）：點到的地方 → 擺法、疊到別件就不改（回 { ok, hit }）、加一件、放地上的轉 90 度；規則在工作台「擺放規則」那段
      optAt: (type, f, opt) => { ensureRoom(); return optAt(type, f, opt); },
      clashOf: (it, o) => { ensureRoom(); objsReady(); return clashOf(item(it), o); },
      tryPlace: (it, o) => { ensureRoom(); objsReady(); return tryPlace(item(it), o); },
      addItem: (c, f) => { ensureRoom(); objsReady(); return addItem(typeof c === 'string' ? catOf(c) : c, f); },
      canTurn: it => canTurn(item(it)),
      turnOpt: it => turnOpt(item(it)),
      clashMsg: id => clashMsg(id)
    };
  }

  window.OS_ROOM_ACTS = { home: home };
})();
