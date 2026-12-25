// 後院畫面的資料來源：丹、阿洛在伺服器上真的那兩塊地（唯讀，這裡什麼都不存、也不會送回去）。
//   畫面那幾支只認 RULES 這一組：now／mod／tw／season／weather／elves／st(誰)／G（規則庫）。規則庫就是 os_phone/farm/ 那四支，沒有另一份。
//   隔二十秒問一次版號（公告那支，幾 KB），有變才抓那家整份存檔（一份約 100KB）；有新的步驟、小精靈上完一班、過了一天，就轉成事件交給 YARD.on 演。
//   重看今天：把今天每一段（誰醒來那趟、哪隻小精靈那班）從開工前的樣子照順序再演一次，時鐘跟著那一段走，演完回到現在。
//   YARD_HOST 是外面那頁（os_farm.js）給的：peek／elves／patch 拿資料，dogOut／dogFact 問共同行程。
(function (root) {
  'use strict';
  const MIN = 60000, DAY = 1440 * MIN, TW = 480 * MIN, WHO = ['dan', 'aluo'], NAME = { dan: '丹', aluo: '阿洛' }, H = root.YARD_HOST, F = root.AureliaFarmCore, RC = root.RanchCore, W = root.FarmWalkCore, S = root.FarmShipCore;
  const POLL = 20000, SLOW = 60000, docs = {}, sts = {}, stepAt = {}, shiftAt = {}, base = {}; let elf = { owners: {} }, pat = {}, rep = null, vnow = 0, turn = 0, timer = 0, got = 0;
  F.STAMINA_MAX = 25;   // 住戶一天的體力上限跟伺服器 garden.js 的 setLimits 同一個數字（規則庫預設 50 是玩家自己種田用的），這裡只拿來顯示
  const clone = o => JSON.parse(JSON.stringify(o)), Y = () => root.YARD, now = () => rep ? vnow : Date.now(), tw = ms => new Date((ms == null ? now() : ms) + TW), mod = ms => { const d = tw(ms); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
  const season = ms => ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'][tw(ms).getUTCMonth()], day0 = () => { const t = Date.now(); return t - (t + TW - 240 * MIN) % DAY; };   // 後院的一天從清晨 4 點開始

  // ── 存檔 → 規則認得的樣子
  function build(w, d) { const st = F.normalizeState(d.state); RC.attach(st, d.state); S.attach(st, d.state); W.attach(st, d.state); st.dogAway = (st.ranch.dog || {}).away || 0; dog(w, st); return st; }
  // 狗跟人出門（共同行程）：那段時間不在家；跟離家出走是兩回事，只改這裡看到的，不動存檔
  function dog(w, st) { if (!st.ranch.dog) return; H.dogFact(w, st.dogAway > 0); const o = !st.dogAway && H.dogOut(w); st.dogTrip = o; st.ranch.dog.away = st.dogAway || (o ? 1 : 0); }
  function prices() { F.CROP_IDS.forEach(id => { const c = F.CROPS[id], b = base[id] || (base[id] = Object.assign({}, c)); Object.assign(c, b, (pat.crops || {})[id] || {}); const y = (root.YARD_CROPS || []).find(o => o.id === id); if (y) y.days = c.growDays; }); }
  const shopNow = () => { const L = pat.patch && pat.patch.shop; if (!L) return F.CROP_IDS.slice(); return F.CROP_IDS.filter(id => L.indexOf(F.CROPS[id].name) >= 0 || L.indexOf(id) >= 0); };

  // ── 伺服器記的步驟 → 畫面演的事
  const VERB = { fill: 'refill_can', feedall: 'feed_all', buy: 'buy_seed', buyhay: 'buy_hay', buytool: 'buy_tool', buymed: 'buy_medicine', buyanimal: 'buy_animal', buyplot: 'buy_plot', buyhive: 'buy_hive', upgradebarn: 'upgrade_barn', collectall: 'collect_all', cleanall: 'clean_all', pullall: 'pull_all' }, TOOL = { 水壺: 'can', 桶子: 'bucket', 剪刀: 'shears' };
  const trail = w => ((docs[w] || {}).garden || {}).trail || null, toAct = s => { const o = { v: VERB[s.v] || s.v, s: s.s, x: s.x, y: s.y, i: s.i, d: s.d || (s.p && s.i != null ? { plots: { [s.i]: s.p } } : {}), why: s.m || '', msg: s.t || s.m || '', at: s.at * 1000 }; if (s.v === 'plant') o.c = (s.p || {}).cropId || ((o.d.plots || {})[s.i] || {}).cropId; if (s.v === 'take') o.tool = TOOL[s.a] || s.a; if (s.i == null) delete o.i; return o; };
  const trip = (w, L) => ({ k: 'boss', who: w, acts: L.map(toAct), diary: (L.filter(s => s.v === 'diary').pop() || {}).t }), turnOf = (w, r) => ({ k: 'shift', who: w, slot: r.slot, rec: r, acts: clone(r.acts || []) });
  const shifts = w => (((elf.owners || {})[w] || {}).log || []).filter(r => r && r.kind === 'shift' && Array.isArray(r.notes) && r.did);
  const doneOf = (a, at) => { const A = Y().ACT[a.v]; return A && a.v !== 'go' ? { t: A[2](a), k: A[0], at: a.at || at } : null; };

  async function pullPatch() { const d = await H.patch(); if (d) { pat = d; prices(); got = Date.now(); } }
  // 一家：有變才往下做。小精靈那份先拿好再一起換，不然畫面會先跳成做完的樣子才開始演
  async function pull(w, first) {
    const d = await H.peek(w); if (!d || !d.state) throw Object.assign(Error('no land'), { who: w }); got = Date.now(); if (docs[w] && docs[w].rev === d.rev) { dog(w, sts[w]); return; }
    let e = null; if (!first) try { e = await H.elves(); } catch (x) { } const old = sts[w]; docs[w] = d; sts[w] = build(w, d); if (e && e.owners) elf = e; if (first) return;
    const T = trail(w), L = T && T.steps ? T.steps.filter(s => s.at > (stepAt[w] || 0)) : [], N = shifts(w).filter(r => r.at > (shiftAt[w] || 0)); mark(w); if (rep) return;
    if (old && old.day !== sts[w].day) { Y().on({ k: 'end', who: w, report: (sts[w].ship || {}).report, text: (sts[w].logs || []).slice(0, 6).join('\n') }); }
    N.forEach(r => { start(w, r.v0); Y().on(turnOf(w, r)); }); if (L.length) { if (T.steps.length === L.length) start(w, T.start); Y().on(trip(w, L)); }
  }
  const mark = w => { const T = trail(w), L = T && T.steps || [], R = shifts(w); if (L.length) stepAt[w] = L[L.length - 1].at; if (R.length) shiftAt[w] = R[R.length - 1].at; };
  const start = (w, v) => { if (v) { const { plots, ...o } = v.v || v, V = Y().V[w]; if (plots) V.plots = clone(plots); for (const k in o) if (k in V && o[k] != null) V[k] = clone(o[k]); Y().herd(w); } };
  // 沒給版號的舊伺服器：一分鐘輪流看一家
  function again() { clearTimeout(timer); timer = setTimeout(async () => { if (!document.hidden) try { await pullPatch(); const v = pat.revs; for (const w of v ? WHO.filter(w => docs[w].rev !== v[w]) : [WHO[turn++ % 2]]) await pull(w); WHO.forEach(w => dog(w, sts[w])); } catch (e) { } again(); }, pat.revs ? POLL : SLOW); }

  // 剛打開：今天已經做過的事補進「今天做了」，今天請假的小精靈不在
  function recall() {
    const t0 = day0(); WHO.forEach(w => { mark(w); const b = Y().find(w), T = trail(w); if (b && T && T.steps) b.done = T.steps.filter(s => s.at * 1000 >= t0).map(s => doneOf(toAct(s))).filter(Boolean).reverse().slice(0, 12);
      shifts(w).filter(r => r.at * 1000 >= t0).forEach(r => { const a = Y().find(w + ':' + r.elf); if (!a) return; a.rec = r; const at = r.at * 1000; a.done = (r.acts || []).map(x => doneOf(x, at)).filter(Boolean).reverse().slice(0, 12); if (!a.done.length && r.text) a.done = [{ t: r.text.replace(/^第 \d+ 日[｜\s]*/, ''), k: 'elf', at }]; if (/absent|rest/.test(r.status)) { a.away = true; a.doing = r.status === 'rest' ? '今天放假' : '今天請假'; a.why = (r.notes || []).join('；') || (r.status === 'rest' ? '老闆准的' : '早上沒有出現'); } }); });
  }

  // ── 重看今天
  function parts() { const t0 = day0(), L = []; WHO.forEach(w => { const T = trail(w); if (T && T.steps && T.steps.length && T.steps[T.steps.length - 1].at * 1000 >= t0) L.push(Object.assign(trip(w, T.steps), { at: T.steps[0].at * 1000, from: T.start, id: w })); shifts(w).forEach(r => { if (r.at * 1000 >= t0 && (r.acts || []).length) L.push(Object.assign(turnOf(w, r), { at: r.at * 1000, from: r.v0, id: w + ':' + r.elf })); }); }); return L.sort((a, b) => a.at - b.at); }
  function replay() {
    const L = parts(); if (!L.length) return false; const y = Y(), keep = { feed: y.feed.slice(), done: y.list.map(a => [a.id, a.done]) }; vnow = L[0].at; rep = { L, i: -1, keep, rest: 0 }; y.sync(); y.list.forEach(a => { a.done = []; if (a.kind === 'elf') a.away = false; }); y.feed.length = 0; y.news++;
    const seen = {}; L.forEach(s => { if (!seen[s.who]) { seen[s.who] = 1; start(s.who, s.from); } }); step(); return true;
  }
  function step() { const s = rep.L[++rep.i]; if (!s) return stop(); vnow = s.at; rep.rest = 2; if (rep.L.findIndex(x => x.who === s.who) !== rep.i) start(s.who, s.from); Y().on({ k: s.k, who: s.who, slot: s.slot, rec: s.rec, acts: clone(s.acts), diary: s.diary }); const a = rep.a = Y().find(s.id); if (a) { a.wait = 0; root.PAINT.follow = a; } if (API.onPart) API.onPart(s, rep.i, rep.L.length); }
  function stop() { if (!rep) return; const k = rep.keep, y = Y(); rep = null; root.PAINT.follow = null; y.sync(true); y.feed.length = 0; y.feed.push(...k.feed); y.news++; k.done.forEach(([id, d]) => { const a = y.find(id); if (a) a.done = d; }); recall(); if (API.onPart) API.onPart(null); }
  function tick(gm) { if (!rep) return; vnow += gm * MIN; const a = rep.a; if (a && !a.away && (a.cur || a.q.length)) return; rep.rest -= gm; if (rep.rest <= 0) step(); }

  const API = root.RULES = {
    MIN, DAY, WHO, get now() { return now(); }, get replaying() { return !!rep; }, get got() { return got; }, G: { F, R: RC, W, S, P: { shopNow, publicDoc: () => pat, prepOf: w => ((pat.typhoon || {}).prep || {})[w] || {} } },
    st: w => sts[w], tw, season, mod, elves: () => elf, weather: () => (pat.weather || {}).today || 'sun', wake: { dan: [420], aluo: [420] }, tick, replay, stop, recall, parts, onPart: null,
    // 開場：兩家、小精靈、公告一起拿。小精靈和公告拿不到照樣開（當成沒有）
    async boot() { const r = await Promise.all([pull('dan', true), pull('aluo', true), H.elves().catch(() => null), pullPatch().catch(() => null)]); if (r[2] && r[2].owners) elf = r[2]; prices(); again(); }
  };
})(window);
