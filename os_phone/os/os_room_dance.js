// ----------------------------------------------------------------
// [檔案] os_room_dance.js（走位檔播放：照拍子算每個人這一刻站哪、在走還是在跳）
// 只算位置和動作，不畫圖；畫圖由呼叫端自己做（練習室頁；別的面板也可以直接讀這支）。
//
// 走位檔 show（JSON 也行）：
//   { bpm: 120,                 每分鐘幾拍；跳舞、走路都踩這個拍子
//     loop: 1,                  整串播完以後，從第幾步（0 起算）開始一直重複；不寫＝播完停在最後
//     steps: [
//       { walk: 4,              幾拍內走到 to（0／不寫＝不走，直接在原地接著跳）
//         to: [[x, z], ...],    每個人要站哪（房間公尺，順序＝人的順序；不寫＝站原地）
//         move: 'auto',         怎麼走：'face'＝面向觀眾、腳踩著挪過去、手繼續跳上一套；'turn'＝轉身走過去；
//                               'auto'（不寫）＝每個人看自己這一步多遠：FACE_MAX 公尺內 face、更遠 turn。也可以寫陣列，一人一個
//         center: 1,            這個隊形誰是 C 位（人的順序）；不寫＝站最前面（z 最小）、最靠隊形中間那位
//                               C 位有鏡頭，絕不露側面背面：接 C 位的人一路面向正面挪過去；
//                               交出 C 位的人前半段先面向正面往旁邊挪，交出去（過了一半）才可以轉身走
//         dance: 'dance1',      到了之後跳哪一套（ROOM_FURNITURE.ACTIONS 的名字，要有 beats、len）
//         beats: 8 }            跳幾拍（不寫＝0，不跳、直接下一步）
//     ] }
//
// 用法：
//   const plan = DANCE_SHOW.build(show, from)       from＝開始時每個人站哪 [[x, z], ...]
//   const me = DANCE_SHOW.pose(plan, beat, i)        beat＝從開始算第幾拍（秒 × bpm / 60），i＝第幾個人
//     → { x, z, mode, dir: [dx, dz]（走的方向）, walkT（轉身走的動作秒，一拍一步）, motion（跳哪套）, at（那套第幾秒）, step（第幾步） }
//       mode：'walk'＝轉身走（畫衣櫥 walk、照 dir 轉面）；'step'＝面向前方邊跳邊挪（畫 DANCE_SHOW.stepMotion 那個動作、正面）；
//             'dance'＝原地跳（正面）；'stand'＝站著
//   DANCE_SHOW.stepMotion(角色, motion) → 衣櫥動作 key：那套舞的上半身＋兩腳每拍輪流踩（腳本來的交叉、抬腳那拍不用）
//   DANCE_SHOW.length(plan) → 整串（不含重複）幾拍
// ----------------------------------------------------------------
(function (win) {
  var WALK_CYCLE = 0.9;   // 衣櫥 walk 一圈 0.9 秒＝兩步；一拍一步 → 每拍走 0.45 秒的動作
  var FACE_MAX = 1.0;     // auto：這麼近以內＝面向前方挪（換佔位、走遠的才轉身）；0.9 時往後退一格的會露背面
  var STEP_LIFT = 7;      // 邊跳邊挪：抬腳多高（同衣櫥走路抬腳約 6）

  // 隊形的 C 位：寫了 center 用它；不然＝z 最小（離鏡頭最近）、同排裡最靠隊形中間那位
  function centerOf(pos, s) {
    if (s && s.center != null) return s.center;
    var mx = pos.reduce(function (a, p) { return a + p[0]; }, 0) / pos.length, best = 0;
    pos.forEach(function (p, i) { var q = pos[best]; if (p[1] < q[1] - 0.05 || (Math.abs(p[1] - q[1]) <= 0.05 && Math.abs(p[0] - mx) < Math.abs(q[0] - mx))) best = i; });
    return best;
  }
  function segsOf(steps, from, prev, cFrom) {
    var segs = [], b = 0, pos = from.map(function (p) { return p.slice(); }), cNow = cFrom;   // cNow＝現在的 C 位（一開始散著＝沒有）
    steps.forEach(function (s) {
      var to = s.to ? s.to.map(function (p, i) { return p ? p.slice() : pos[i]; }) : pos;
      // 邊跳邊挪時手接著跳上一套（沒有上一套＝這一步要跳的那套）；done＝上一套已經跳了幾拍，接著數才不會跳格
      var cTo = centerOf(to, s);
      if (s.walk) { segs.push({ kind: 'walk', b0: b, b1: b + s.walk, from: pos, to: to, move: s.move || 'auto', step: s._i, cFrom: cNow, cTo: cTo, prev: prev || (s.dance ? { motion: s.dance, done: 0 } : null) }); b += s.walk; }
      pos = to; cNow = cTo;
      if (s.beats) { segs.push({ kind: 'dance', b0: b, b1: b + s.beats, at: to, motion: s.dance, step: s._i }); b += s.beats; prev = { motion: s.dance, done: s.beats }; }
    });
    return { segs: segs, total: b, end: pos, last: prev, center: cNow };
  }

  function build(show, from) {
    var steps = (show.steps || []).map(function (s, i) { return Object.assign({ _i: i }, s); });
    var first = segsOf(steps, from, null, null), loop = null;
    // 重複那段從「整串最後的站位」接著走，手接著最後那套
    if (show.loop != null && show.loop < steps.length) { loop = segsOf(steps.slice(show.loop), first.end, first.last, first.center); if (!loop.total) loop = null; }
    return { bpm: show.bpm || 120, first: first, loop: loop, n: from.length };
  }

  function danceAtBeat(motion, beats) {
    var A = win.ROOM_FURNITURE && win.ROOM_FURNITURE.ACTIONS[motion]; if (!A) return null;
    var nb = A.beats || 4; return (beats % nb) * A.len / nb;
  }

  function pose(plan, beat, i) {
    var part = plan.first, B = Math.max(0, beat);
    if (B >= part.total) {
      if (plan.loop) { B = (B - part.total) % plan.loop.total; part = plan.loop; }
      else { var e = part.end[i]; return { x: e[0], z: e[1], mode: 'stand', step: -1 }; }
    }
    var sg = part.segs[0];
    for (var k = 0; k < part.segs.length; k++) if (B >= part.segs[k].b0) sg = part.segs[k];
    var u = B - sg.b0;
    if (sg.kind === 'walk') {
      var a = sg.from[i], c = sg.to[i], w = Math.min(1, u / (sg.b1 - sg.b0)), dx = c[0] - a[0], dz = c[1] - a[1], d = Math.hypot(dx, dz);
      var mv = Array.isArray(sg.move) ? sg.move[i] || 'auto' : sg.move;
      var face = mv === 'face' || (mv !== 'turn' && d <= FACE_MAX);
      if (i === sg.cTo) face = true;                                   // 接 C 位：一路面向正面
      else if (i === sg.cFrom && sg.cFrom !== sg.cTo && w < 0.5) face = true;   // 交出 C 位：前半段先面向正面往旁邊挪
      var pv = sg.prev, at = pv ? danceAtBeat(pv.motion, pv.done + u) : null;
      if (d < 0.02) return at != null ? { x: c[0], z: c[1], mode: 'dance', motion: pv.motion, at: at, step: sg.step }   // 這一步不用動的人原地接著跳
                                      : { x: c[0], z: c[1], mode: 'stand', step: sg.step };
      var x = a[0] + dx * w, z = a[1] + dz * w;
      if (face && at != null) return { x: x, z: z, mode: 'step', dir: [dx, dz], motion: pv.motion, at: at, step: sg.step };
      return { x: x, z: z, mode: 'walk', dir: [dx, dz], walkT: u * WALK_CYCLE / 2, step: sg.step };
    }
    var p = sg.at[i], at2 = danceAtBeat(sg.motion, u);
    if (at2 == null) return { x: p[0], z: p[1], mode: 'stand', step: sg.step };
    return { x: p[0], z: p[1], mode: 'dance', motion: sg.motion, at: at2, step: sg.step };
  }

  // 邊跳邊挪：拿那套舞（ROOM_FURNITURE.installAction 裝好的）當底，腳換成每拍輪流抬一下；裝進角色的 M.MOTIONS，key＝原本的 key＋'_step'
  function stepMotion(c, motion) {
    var RF = win.ROOM_FURNITURE, A = RF && RF.ACTIONS[motion], key = RF && RF.installAction(c, motion, {}), M = c && c.M;
    if (!key || !M) return 'idle';
    var k2 = key + '_step'; if (M.MOTIONS[k2]) return k2;
    var base = M.MOTIONS[key], bl = A.len / (A.beats || 4);
    M.MOTIONS[k2] = { name: A.name + '（邊跳邊挪）', len: A.len, at: function (t) {
      var p = base.at(t), n = Math.floor(t / bl), ph = t / bl - n;
      if (p.feet) {
        p.feet.forEach(function (f) { f.dx = 0; f.dy = 0; });
        p.feet[n % 2].dy -= Math.sin(Math.PI * ph) * STEP_LIFT;
      }
      return p;
    } };
    return k2;
  }

  win.DANCE_SHOW = { build: build, pose: pose, stepMotion: stepMotion, length: function (plan) { return plan.first.total; }, FACE_MAX: FACE_MAX };
})(window);
