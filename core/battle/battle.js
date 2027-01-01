// [檔案] core/battle/battle.js（由戰鬥小樣的 pack.cjs 產生，不要手改）
// 職責：劇情戰鬥的畫面。第一次開戰才載入（os_phone/vn_story/vn_battle.js 的 _stage）。對外只有 VN_BATTLE_STAGE.play(host, setup, done)。
(function () {
const ALT = "https://raw.githubusercontent.com/nancywang3641/sound-files/20041a5a6454897430e25b8dc277b770d1790785/battle_v1/"; window.BATTLE_CDN = "https://cdn.jsdelivr.net/gh/nancywang3641/sound-files@20041a5a6454897430e25b8dc277b770d1790785/battle_v1/"; window.BATTLE_ART_ROOT = window.BATTLE_CDN;
const swap = window.BATTLE_ALT = u => typeof u === 'string' && u.startsWith(window.BATTLE_CDN) ? ALT + u.slice(window.BATTLE_CDN.length) : ''; window.BATTLE_SOUND_LIST = ["arrow-hit","bandage","bottle","breath","burn","camera","crate","crossbow","dodge","drone","fall","fire-boom","fireball","guard","hit-bat","hit-cut-2","hit-cut","hit-fist-2","hit-fist","hit-heavy","hit-pipe-2","hit-pipe","hit-pry","ice","jam","lamp-out","lamp","mob-a","mob-b","palm","pan","parry","pistol","plate","power-down","rain","sand","shimmer","shotgun","snow","swing-a","swing-b","swing-big","thunder","tide","wave","zap"];
// sound.js

window.BATTLE_SOUND = (function () {
  'use strict';
  const KEY = 'battle_sound', DATA = window.BATTLE_SOUND_DATA || {}, buf = {}, last = {}, LIST = window.BATTLE_SOUND_LIST || []; let ctx = null, out = null, ready = null, on = true, W = 1280;
  try { on = localStorage.getItem(KEY) !== '0'; } catch (e) { /* private window */ }
  const open = () => { if (ctx || !on) { if (ctx && ctx.state === 'suspended') ctx.resume(); return ready; } const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; ctx = new AC(); const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 6; lim.attack.value = .002; lim.release.value = .12; out = ctx.createGain(); out.gain.value = .8; out.connect(lim); lim.connect(ctx.destination);
    if (window.BATTLE_CDN) return ready = Promise.all(LIST.map(n => fetch(window.BATTLE_CDN + 'sfx/' + n + '.mp3').then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(d => new Promise(ok => ctx.decodeAudioData(d, a => { buf[n] = a; ok(); }, () => ok()))).catch(() => {})));
    ready = Promise.all(Object.entries(DATA).map(([n, s]) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Promise(ok => ctx.decodeAudioData(u.buffer, a => { buf[n] = a; ok(); }, () => ok())); })); return ready; };
  addEventListener('pointerdown', open, true); addEventListener('keydown', open, true);
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else if (on) ctx.resume(); });
  const seen = []; let flip = 0;
  const play = (name, o = {}) => { const list = name.split('|'), n = list[flip++ % list.length], now = performance.now() + (o.wait || 0) * 1000, gap = now - (last[name] || -1e9); if (gap < 45 && gap > -45) return; last[name] = now; seen.push(n); if (seen.length > 400) seen.shift(); if (!on || !ctx || !buf[n]) return;
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf[n]; s.playbackRate.value = (o.r || 1) * (.96 + Math.random() * .08); g.gain.value = (o.v == null ? 1 : o.v) * (gap < 160 ? .6 : 1); s.connect(g); if (ctx.createStereoPanner && o.x != null) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-.6, Math.min(.6, (o.x - .5) * 1.3)); g.connect(p); p.connect(out); } else g.connect(out); s.start(ctx.currentTime + (o.wait || 0)); };
  const BLADE = /^(sword|jian|dao|machete|cleaver|knife)$/;
  const swing = a => [BLADE.test(a && a.armNow) ? 'swing-b' : 'swing-a', { v: .55 }];
  const FX = {
    sw_cut: swing, sw_combo: swing, sw_rush: swing, sw_riposte: swing, sw_rise: swing, an_fly: ['swing-b', { v: .4, r: 1.2 }], an_swords: ['swing-b', { v: .6, r: .85 }], sw_sweep: ['swing-big', {}], sw_heavy: ['swing-big', { r: .92 }], bx_jab: ['swing-a', { v: .4 }], bx_hook: ['swing-a', { v: .7, r: .85 }], sw_wave: ['wave', {}], sw_parry: ['parry', {}],
    gn_flash: (a, c) => c.o && c.o.k === 'buck' ? ['shotgun', {}] : ['pistol', {}], ar_loose: ['crossbow', {}], ar_hit: ['arrow-hit', {}], wl_glass: ['bottle', {}], wl_sand: ['sand', {}], wl_lamp: ['lamp', {}], wl_lampout: ['lamp-out', {}], wl_wrap: ['bandage', {}], wl_pan: ['guard', { v: .7 }],
    md_jam: ['jam', { v: .7, wait: .12 }], md_fake: ['jam', { v: .55, r: 1.25, wait: .1 }], md_drone: ['drone', { v: .7 }], md_beam: ['zap', {}], md_dark: ['power-down', {}], md_spark: ['zap', { v: .45, r: .9 }], md_aim: ['guard', { v: .5, r: 1.3 }], md_crate: ['crate', { wait: .36 }], shield_gunner: ['plate', { v: .8 }],
    an_palm: ['palm', {}], an_breath: ['breath', { v: .8 }], an_lotus: ['breath', { v: .7, r: 1.1 }], an_snow: ['snow', {}], an_dot: ['hit-fist-2', { r: 1.35, v: .8, wait: .05 }], an_dodge: ['dodge', {}], ward_qi: ['breath', { v: .7, r: .9 }],
    mg_circle: ['shimmer', { v: .5, r: .85 }], shield_mage: ['shimmer', { v: .8 }], sp_heal: ['shimmer', { v: .8, r: 1.1 }], sp_mend: ['shimmer', { v: .6, r: 1.1 }], proj_trail: ['fireball', { v: .8 }], fire_burst: ['fire-boom', {}], thunder_drop: ['thunder', {}], mg_lance: ['ice', { v: .8 }], tide_wave: ['tide', {}],
    ow_umbrella: ['rain', { v: .8 }], ow_shot: ['camera', { wait: .26 }], ow_path: ['snow', { v: .7 }], ow_candle: ['lamp', { v: .7 }], ow_tower: ['lamp', {}], ow_road: ['shimmer', { v: .7, r: .9 }], ow_lamp: ['lamp', { v: .5 }] };
  const noise = (t, len, type, f, q, v) => { const n = ctx.createBufferSource(), b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3); const w = ctx.createBiquadFilter(), g = ctx.createGain(); w.type = type; w.frequency.value = f; w.Q.value = q; g.gain.value = v; n.buffer = b; n.connect(w); w.connect(g); g.connect(out); n.start(t); };
  const thud = (t, a, b, len, v) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(a, t); o.frequency.exponentialRampToValueAtTime(b, t + len); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g); g.connect(out); o.start(t); o.stop(t + len + .01); };
  const tick = k => { seen.push('card-' + k); if (!on || !ctx) return; const t = ctx.currentTime + .004;
    if (k === 'lift') { noise(t, .03, 'bandpass', 2600, .8, .35); } else if (k === 'near') { noise(t, .012, 'bandpass', 3800, 1.4, .4); }
    else if (k === 'in') { noise(t, .016, 'highpass', 2400, .7, .55); noise(t + .052, .03, 'bandpass', 1700, .9, 1.5); noise(t + .054, .012, 'highpass', 4200, .7, .5); thud(t + .052, 210, 82, .09, .75); }
    else if (k === 'out') { noise(t, .02, 'bandpass', 1500, 1, .8); thud(t, 130, 210, .05, .3); noise(t + .045, .03, 'highpass', 3000, .7, .25); }
    else if (k === 'play-light') { noise(t, .07, 'bandpass', 2900, .7, .8); noise(t + .03, .05, 'highpass', 4600, .7, .3); }
    else if (k === 'play-heavy') { noise(t, .02, 'highpass', 2000, .7, .6); thud(t + .02, 150, 44, .2, 1); noise(t + .02, .12, 'lowpass', 700, .8, 1); }
    else if (k === 'play-art') { for (let i = 0; i < 3; i++) thud(t + i * .045, [520, 780, 1170][i], [540, 800, 1190][i], .22, .2); noise(t, .2, 'highpass', 5200, .7, .18); }
    else if (k === 'full') for (let i = 0; i < 4; i++) { noise(t + i * .055, .014, 'bandpass', 2300 + i * 500, 2, .5); if (i === 3) thud(t + i * .055, 160, 60, .16, .8); } };
  const at = a => a && a.curX != null ? a.curX / W : null;
  const fx = (name, c, A, B) => { if (c && c.mute) return; let m = FX[name]; if (!m) return; if (typeof m === 'function') m = m(A, c || {}); const who = /^foe/.test(c && c.at || 'foe') ? B : A; play(m[0], Object.assign({ x: at(who) }, m[1])); };
  const HIT = a => { const n = a && a.armNow; return n === 'axe' ? 'hit-heavy' : n === 'crowbar' ? 'hit-pry' : n === 'bat' ? 'hit-bat' : BLADE.test(n) ? 'hit-cut|hit-cut-2' : !n || n === 'knuckle' ? 'hit-fist|hit-fist-2' : 'hit-pipe|hit-pipe-2'; };
  const OWN = /^(fire|bolt|ice|meteor|palm|dian|qi|pistol|shotgun|bottle)$/;
  const event = (x, now, a, b, era) => { const p = { x: at(b) };
    if (x.e === 'hit') { const mine = x.a && x.a.side === 'me' && !x.by; if (x.by === 'drone' || mine && OWN.test(now)) return; const hard = x.big || x.crit || mine && now === 'heavy'; play(x.by === 'swords' || x.by === 'watch' ? 'hit-cut|hit-cut-2' : x.by === 'bump' ? 'hit-fist|hit-fist-2' : HIT(a), Object.assign(p, { v: hard ? 1 : .85, r: hard ? .92 : 1 })); if (hard) play('hit-heavy', { x: p.x, v: .55, r: 1.05 }); }
    else if (x.e === 'block') play(era === 'waste' ? 'pan' : era === 'modern' ? 'plate' : 'parry', p); else if (x.e === 'fooled') play('hit-fist|hit-fist-2', p);
    else if (x.e === 'dot') play(x.kind === 'burn' ? 'burn' : 'sand', Object.assign(p, { v: x.kind === 'burn' ? .8 : .4, r: x.kind === 'burn' ? 1 : 1.3 })); else if (x.e === 'down') play('fall', Object.assign(p, { wait: .28 })); else if (x.e === 'guard') play('guard', p); else if (x.e === 'up') play('shimmer', Object.assign(p, { v: .7 })); };
  const growl = (a, big) => { if (big || Math.random() < .4) play('mob-a|mob-b', { x: at(a), v: big ? .9 : .5, r: ({ s_foe1: 1.25, s_foe3: .8 })[a.key] || 1 }); };
  return { play, tick, fx, event, growl, open, names: Object.keys(DATA), used: () => [...new Set(Object.values(FX).filter(Array.isArray).map(m => m[0]))], get seen() { return seen; }, get on() { return on; }, set width(w) { W = w; }, toggle() { on = !on; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) { /* private window */ } if (on) { open(); if (ctx) ctx.resume(); } else if (ctx) ctx.suspend(); return on; } };
})();

// rules.js

(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.BATTLE_RULES = make(); })(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';
  let R = Math.random; const d = s => (R() * s | 0) + 1;
  const T = { sp: 4, gain: 1, base: .75, open: .6, openMod: 3, mateOpen: 1, openMax: 3, plainCost: 1, rushMul: .65, qiMul: .7, comboMul: .4,
    atkMod: 4, atkMul: .75, heavyMod: 0, heavyMul: .67, early: .5, meteorCost: 5, meteorMod: 2, boltCost: 2, counterCost: 2, tideCost: 3, tideHeal: .15, blackout: 3, fake: 4, swordCost: 3, swords: 3, fireMul: 1.5, palm: .6, palmCost: 3, calib: 3, calibCost: 2, droneCost: 3, droneMul: .7, dianMul: .4, iceMul: .7, iceCost: 2, iceMod: 2, ward: 1, sweepCost: 2, sweepMul: .7, snowCost: 1, snowBack: 1, breath: 2, jam: 1, rush: 0, qiMod: 2,
    umbrellaCost: 3, freezeCost: 3, freezeHits: 1, lureCost: 2, watchCost: 3, watchMul: .7, lightCost: 3, lightHeal: .15, lightTurns: 3, roadCost: 2, roadMul: 1, roadBack: 1, grit: .5, up: .4,
    jump: [.35, .7, 1], jumpAt: .4, jumpMul: 1, jumpHeal: .2, coverMul: .35, coverBack: 1.1, coverWhen: .6, coverLow: .3, finish: 5,
    pipeCost: 0, pipeMul: .45, batCost: 2, batBump: .8, knifeCost: 0, knifeMul: .35, bleed: 2, bleedTurns: 3, cleaverCost: 1, cleaverLow: .5, cleaverMul: 1.7, axeCost: 2, axeMod: -2, axeDice: 2, ammo: 3, pistolMul: 1.3, pistolMod: 3, shotCost: 1, shotMul: .8, shotMod: 1, bottleCost: 4, bottleMul: .4, burn: 2, burnTurns: 2, sand: 1, decoyCost: 3, decoy: 2 };
  const unit = (side, name, hp, ac, atk, dmg, spd, x) => Object.assign({ side, name, id: '', hp, max: hp, ac, atk, n: dmg[0], s: dmg[1], b: dmg[2], spd, role: '', stun: 0, guard: 0, shield: 0, watch: 0, boost: 0, firm: 0, turnOn: 0, lured: 0, bleed: 0, burn: 0, open: 0, nature: '', bond: 2, order: 'free', mark: null, cover: 0, jumped: 0, owed: 0, does: '', at: null, charge: 0, stance: 0 }, x);
  const ME = () => unit('me', '你', 34, 13, 4, [1, 8, 3], 3);
  const MATE = { striker: n => unit('ally', n, 24, 12, 5, [1, 8, 2], 4), tank: n => unit('ally', n, 38, 15, 3, [1, 6, 1], 1, { role: 'tank' }), healer: n => unit('ally', n, 22, 12, 2, [1, 4, 1], 2, { role: 'healer' }) };
  const foe = (name, hp, ac, atk, dmg, spd, charge, stance) => unit('foe', name, hp, ac, atk, dmg, spd, { charge, stance });
  const FIGHTS = {
    modern: () => [[['striker', '搭檔', 'fierce', 2]], [foe('碼頭混混', 10, 12, 5, [1, 6, 5], 3, .15, .15), foe('黑衣打手', 12, 13, 5, [1, 8, 6], 2, .35, .1), foe('領頭的', 12, 13, 6, [1, 6, 6], 1, .15, .3)]],
    ancient: () => [[['striker', '師妹', 'kind', 3]], [foe('灰袍長老', 21, 14, 6, [1, 10, 7], 2, .35, .15), foe('紅衣刀客', 11, 12, 6, [1, 8, 5], 3, .15, .15)]],
    west: () => [[['healer', '牧師', 'kind', 2], ['tank', '騎士', 'fierce', 1]], [foe('黑禮服', 21, 13, 7, [1, 10, 9], 2, .35, .15), foe('紅髮騎士', 12, 12, 6, [1, 8, 7], 3, .15, .2), foe('紫袍劍士', 11, 12, 7, [1, 8, 7], 1, .15, .15)]],
    waste: () => [[['striker', '隊友', 'sharp', 1]], [foe('疾行種', 10, 13, 5, [1, 6, 4], 5, .15, .05), foe('遊蕩種', 14, 11, 5, [1, 8, 5], 1, .3, .05), foe('重甲種', 14, 15, 4, [1, 8, 4], 0, .15, .4)]],
    duel: () => [[], [foe('強敵', 20, 13, 6, [1, 10, 5], 2, .4, .15)]],
    three: () => [[], [foe('一', 8, 12, 4, [1, 6, 1], 3, .1, .12), foe('二', 8, 12, 4, [1, 6, 1], 2, .1, .12), foe('三', 8, 12, 4, [1, 6, 1], 1, .1, .12)]] };
  const alive = g => g.foes.filter(f => f.hp > 0), team = g => g.us.filter(u => u.hp > 0), hpOf = u => u.hp / u.max;
  const say = (g, e, x) => { if (g.ev) g.ev.push(Object.assign({ e }, x)); };
  const canStop = f => f.hp > 0 && !f.stun && !f.firm;
  const stop = (g, f) => { if (f.hp <= 0 || f.stun) return; if (f.firm) return say(g, 'firm', { t: f }); f.stun = 1; say(g, 'stop', { t: f }); };
  const weakest = g => team(g).sort((a, b) => hpOf(a) - hpOf(b))[0];
  const heal = (g, u, v, by) => { if (!u) return 0; v = Math.min(u.max - u.hp, Math.round(v)); u.hp += v; say(g, 'heal', { t: u, v, by, hp: u.hp }); return v; };
  const hurt = (t, v) => { const grit = t.side !== 'foe' && t.hp > t.max * T.grit && v >= t.hp; if (grit) v = t.hp - 1; t.hp = Math.max(0, t.hp - v); return { v, grit, hp: t.hp }; };
  const mean = (u, dice) => (u.n + (dice || 0)) * (u.s + 1) / 2 + u.b;
  const plan = (g, f) => { const r = R(), on = u => g.foes.filter(x => x !== f && x.hp > 0 && !x.stun && x.at === u); f.at = null; f.lured = 0; if (r < f.stance) f.does = 'stance'; else { f.does = r < f.stance + f.charge && g.opened ? 'charge' : 'hit'; const p = team(g), w = u => { const n = on(u).length; return (n > 1 && p.length > 1 ? 0 : n ? .6 : 1) * (u.side === 'me' ? 2 : u.role === 'tank' ? 3 : 1); }; let k = R() * p.reduce((s, u) => s + w(u), 0); f.at = p[0]; for (const u of p) { k -= w(u); if (k <= 0 && w(u)) { f.at = u; break; } } if (f.does === 'charge' && on(f.at).some(x => x.does === 'charge')) f.does = 'hit'; } say(g, 'plan', { t: f }); };
  const brought = s => { const z = s.dmg || [1, 6, 2], own = { dmg: z }; M[s.id] = s.kind === 'mend' ? [s.cost, 'mate', (g, t) => { t = t || weakest(g); heal(g, t, /%$/.test(s.heal) ? t.max * parseFloat(s.heal) / 100 : +s.heal || t.max * .3, 'aid'); }]
      : s.kind === 'all' ? [s.cost, '', g => alive(g).forEach((f, i) => me(g, f, { own: z, i, reach: 1 }))] : s.kind === 'daze' ? [s.cost, 'foe', (g, t) => { if (me(g, t, { own: z, mul: .4, reach: 1 })) stop(g, t); }] : [s.cost, 'foe', (g, t) => me(g, t, { own: z, reach: s.far ? 1 : 0 })]; OWNSLOT[s.id] = s.kind === 'one' || !s.kind ? 'heavy' : 'art';
    if (s.kind !== 'mend') HITS[s.id] = Object.assign({ reach: 1 }, own, s.kind === 'daze' ? { mul: .4 } : {}, s.kind === 'one' ? { reach: s.far ? 1 : 0 } : {}); };
  const bring = l => { for (const k in M) if (/^ai_/.test(k)) { delete M[k]; delete HITS[k]; delete OWNSLOT[k]; } (l || []).forEach(brought); };
  const NATURES = ['fierce', 'sharp', 'kind'], natureOf = x => NATURES.includes(x.nature) ? x.nature : x.role ? 'kind' : NATURES[[...String(x.name)].reduce((n, c) => n + c.codePointAt(0), 0) % 3];
  const mates = g => g.us.filter(u => u.side === 'ally' && u.hp > 0);
  const refuses = (g, u, order, foe) => { if (u.bond > 1 || order === 'free') return ''; if (u.nature === 'fierce') return order === 'cover' ? 'cover' : ''; if (u.nature === 'sharp') return order === 'cover' ? (hpOf(g.me) > .7 ? 'cover' : '') : alive(g).some(f => f !== foe && f.hp <= mean(u) && foe.hp > mean(u)) ? 'focus' : ''; return order === 'focus' && hpOf(g.me) < .5 ? 'focus' : ''; };
  const shout = (g, u, order, foe) => { const no = refuses(g, u, order, foe); if (no) return no; u.order = order; u.mark = order === 'focus' ? foe : null; if (order !== 'cover') u.cover = 0; return ''; };
  const stepper = (g, nature, healer) => { const u = mates(g).find(x => !x.jumped && !x.stun && x.nature === nature && (x.role === 'healer') === !!healer && R() < T.jump[x.bond - 1]); if (u) u.jumped = 1; return u; };
  const covering = g => mates(g).find(u => u.cover);
  const blocker = (g, f) => { const c = covering(g); if (!c || f.at !== g.me || f.stun || f.turnOn || f.lured || f.does === 'stance' || g.me.shield || g.dodge || g.me.guard || g.decoy) return null; const n = g.order.length; for (let i = 1; i <= n; i++) { const u = g.order[(Math.max(0, g.oi) + i) % n]; if (u.side === 'foe' && u.hp > 0 && !u.stun && !u.turnOn && u.at === g.me && u.does !== 'stance') return u === f ? c : null; } return null; };
  const start = (fight, deck, live) => {
    const own = typeof fight === 'object' && fight, from = (side, x) => Object.assign(unit(side, x.name, x.maxHp || x.hp, x.ac, x.atk, x.dmg, x.spd || 0, Object.assign({ role: x.role || '', charge: x.charge || 0, stance: x.stance || 0, luck: x.luck == null ? 1 : x.luck }, side === 'ally' ? { talk: x.talk, nature: natureOf(x), bond: Math.min(3, Math.max(1, x.bond || 2)) } : {})), { hp: Math.max(1, Math.min(x.hp, x.maxHp || x.hp)) });
    const [m, foes] = own ? [own.mates.map(x => from('ally', x)), own.foes.map(x => from('foe', x))] : FIGHTS[fight](), me = own ? from('me', own.me) : ME(), us = [me].concat(own ? m : m.map(([k, n, nature, bond]) => Object.assign(MATE[k](n), { nature, bond })));
    bring(own && own.skills);
    const g = { me, us, foes, deck, cap: own && own.me.maxSp || 6, sp: own && own.me.sp != null ? own.me.sp : T.sp, round: 1, drone: 0, droneOn: null, calib: 0, mine: 0, acted: 0, swords: 0, dodge: 0, riposte: 0, light: 0, ammo: T.ammo, decoy: 0, grudge: null, oi: -1, now: '', ev: live ? [] : null };
    g.order = us.concat(foes).map(u => [u, d(20) + u.spd]).sort((a, b) => b[1] - a[1]).map(x => x[0]); foes.forEach(f => plan(g, f)); g.opened = 1; return g; };
  const clone = g => { const map = new Map(), c = u => { let v = map.get(u); if (!v) { v = Object.assign({}, u); map.set(u, v); } return v; }, n = Object.assign({}, g, { ev: null }); n.us = g.us.map(c); n.foes = g.foes.map(c); n.me = map.get(g.me); n.order = g.order.map(c); n.foes.forEach(f => { if (f.at) f.at = map.get(f.at); }); if (g.droneOn) n.droneOn = map.get(g.droneOn); if (g.grudge) n.grudge = map.get(g.grudge); n.us.forEach(u => { if (u.mark) u.mark = map.get(u.mark); }); return n; };
  const chance = (g, a, t, o) => { if (o.sure || a === g.me && g.mine > 0 && !o.free || a.side !== 'foe' && g.calib > 0 && !o.free) return 1; const ac = (o.pierce ? Math.ceil(t.ac * .5) : t.ac) - T.openMod * (o.used || 0); return Math.min(.95, Math.max(.05, (21 - ac + a.atk + (o.mod || 0)) / 20)); };
  const swing = (g, a, t, o = {}) => {
    if (t.hp <= 0 || a.hp <= 0) return 0; const nat = d(20), ours = a.side !== 'foe'; let sure = o.sure;
    if (!o.free && ours) { if (a === g.me && g.mine > 0) { g.mine--; sure = 1; } else if (g.calib > 0) { g.calib--; sure = 1; } }
    const kind = a === g.me && !o.free && !o.by ? g.now : '', used = kind === 'heavy' ? t.open : 0;
    const ac = (o.pierce ? Math.ceil(t.ac * .5) : t.ac) - T.openMod * used, lk = a.luck == null ? 1 : a.luck, crit = nat >= 20 - Math.floor(lk / 3), hit = sure || crit || (nat > (lk ? 1 : 2) && nat + a.atk + (o.mod || 0) >= ac), held = ours && t.does === 'stance' && !t.stun && !o.reach;
    let done = 0;
    if (hit) { const [dn, ds, db] = o.own || [a.n, a.s, a.b]; let k = dn + (crit ? dn : 0) + (o.dice || 0), v = db; if (ours && a.boost && !o.free) { k++; a.boost = 0; } for (let i = 0; i < k; i++) v += d(ds); v = Math.max(1, Math.round(v * (o.mul || 1) * (kind === 'heavy' ? T.base + T.open * used : 1) * (held ? .5 : 1))); if (t.guard) v = Math.ceil(v / 2); const early = t === g.me && !g.acted; if (early) v = Math.ceil(v * T.early); done = v; say(g, 'hit', Object.assign({ a, t, crit, held, early, big: o.big, by: o.by, i: o.i, used }, hurt(t, v))); if (t === g.me && !ours) g.grudge = a; if (used) t.open = 0; if ((kind === 'light' || T.mateOpen && a.side === 'ally') && t.side === 'foe' && t.hp > 0 && t.open < T.openMax) { t.open++; say(g, 'open', { t, n: t.open }); } if (!t.hp) say(g, 'down', { t }); }
    else say(g, 'miss', { a, t, big: o.big, by: o.by, i: o.i });
    if (held && !o.quiet && t.hp > 0) { const n2 = d(20); if (n2 === 20 || (n2 > 1 && n2 + t.atk >= a.ac)) { let v = Math.max(1, d(t.s) + t.b); if (a.guard) v = Math.ceil(v / 2); say(g, 'hit', Object.assign({ a: t, t: a, by: 'stance' }, hurt(a, v))); if (!a.hp) say(g, 'down', { t: a }); } }
    return done; };
  const inDanger = (g, other) => { let b = g.me, v = -1; for (const u of team(g)) { if (other && u === g.me) continue; let x = 0; for (const f of alive(g)) if (f.at === u && !f.stun) x += mean(f, f.does === 'charge' ? 2 * f.n : 0); x *= 1.5 - .5 * hpOf(u); if (x > v && !u.shield) { v = x; b = u; } } return b; };
  const low = t => t.hp <= t.max * T.cleaverLow;
  const far = { reach: 1 }, me = (g, t, o) => swing(g, g.me, t, o);
  const M = {
    attack: [0, 'foe', (g, t) => me(g, t, HITS.attack)], heavy: [T.plainCost, 'foe', (g, t) => me(g, t, HITS.heavy)], guard: [0, '', g => { g.me.guard = 1; say(g, 'guard', { t: g.me }); }],
    combo: [0, 'foe', (g, t) => { me(g, t, { mul: T.comboMul, i: 0 }); me(g, t, { mul: T.comboMul, quiet: 1, i: 1 }); }], pierce: [2, 'foe', (g, t) => me(g, t, { pierce: 1 })],
    sweep: [T.sweepCost, '', g => alive(g).forEach((f, i) => me(g, f, { mul: T.sweepMul, i }))], rush: [T.rush, 'foe', (g, t) => { const c = t.does === 'charge'; if (me(g, t, { mul: T.rushMul, mod: 2 }) && c) stop(g, t); }],
    counter: [T.counterCost, '', g => { g.me.guard = 1; g.riposte = 1; say(g, 'guard', { t: g.me }); }], qi: [0, 'foe', (g, t) => me(g, t, { reach: 1, mul: T.qiMul, mod: T.qiMod })],
    heal: [3, '', g => { const u = weakest(g); heal(g, u, u.max * .3, 'aid'); }], ward: [T.ward, 'mate', (g, t) => { t = t || inDanger(g); t.shield = 1; say(g, 'shield', { t }); }],
    jam: [T.jam, 'foe', (g, t) => stop(g, t)], drone: [T.droneCost, 'foe', (g, t) => { me(g, t, { mul: T.droneMul, reach: 1, free: 1, by: 'drone' }); g.drone = 2; g.droneOn = t; }],
    blackout: [T.blackout, '', g => alive(g).forEach(f => stop(g, f))], calib: [T.calibCost, '', g => { g.calib = T.calib; say(g, 'calib'); }], fake: [T.fake, 'foe', (g, t) => { t.turnOn = 1; say(g, 'turn', { t }); }],
    snow: [T.snowCost, '', g => { g.dodge = 1; say(g, 'ready'); }], dian: [2, 'foe', (g, t) => { if (me(g, t, { mul: T.dianMul, mod: 4, reach: 1 })) stop(g, t); }],
    palm: [T.palmCost, '', g => alive(g).forEach((f, i) => { const x = f.does !== 'hit'; if (me(g, f, { mul: T.palm, reach: 1, i }) && x) stop(g, f); })], swords: [T.swordCost, '', g => { g.swords = T.swords; say(g, 'swords'); }],
    breath: [0, '', g => { g.me.guard = 1; g.sp = Math.min(g.cap, g.sp + T.breath); say(g, 'ki', { v: T.breath }); }],
    fire: [2, 'foe', (g, t) => me(g, t, { mul: T.fireMul, reach: 1 })], bolt: [T.boltCost, 'foe', (g, t) => { me(g, t, { reach: 1, i: 0 }); const o = alive(g).find(f => f !== t); if (o) me(g, o, { reach: 1, i: 1 }); }],
    ice: [T.iceCost, 'foe', (g, t) => { if (me(g, t, { mul: T.iceMul, mod: T.iceMod, reach: 1 })) stop(g, t); }], meteor: [T.meteorCost, '', g => alive(g).forEach((f, i) => me(g, f, { mod: T.meteorMod, reach: 1, i }))],
    tide: [T.tideCost, '', g => team(g).forEach(u => { heal(g, u, u.max * T.tideHeal); u.boost = 1; })],
    umbrella: [T.umbrellaCost, '', g => team(g).forEach(u => { u.shield = 1; say(g, 'shield', { t: u }); })],                                  // everyone's next hit is stopped
    freeze: [T.freezeCost, 'foe', (g, t) => { stop(g, t); g.mine = T.freezeHits; say(g, 'calib'); }],
    lure: [T.lureCost, 'foe', (g, t) => { if (t.does === 'stance') t.does = 'hit'; t.at = g.me; t.lured = 1; say(g, 'lure', { t }); }],
    watch: [T.watchCost, 'other', (g, t) => { t = t || inDanger(g, 1); t.shield = 1; t.watch = 1; say(g, 'shield', { t, by: 'watch' }); }],
    light: [T.lightCost, '', g => { g.light = T.lightTurns; say(g, 'light'); }],
    road: [T.roadCost, 'foe', (g, t) => { const v = me(g, t, { mul: T.roadMul }); if (v) heal(g, weakest(g), v * T.roadBack, 'road'); }] };
  Object.assign(M, {
    pipe: [T.pipeCost, '', g => alive(g).forEach((f, i) => me(g, f, { mul: T.pipeMul, i }))],
    bat: [T.batCost, 'foe', (g, t) => { if (!me(g, t)) return; const o = alive(g).find(f => f !== t); if (o) swing(g, g.me, o, { mul: T.batBump, sure: 1, reach: 1, free: 1, by: 'bump' }); }],
    knife: [T.knifeCost, 'foe', (g, t) => { for (const i of [0, 1]) if (me(g, t, { mul: T.knifeMul, quiet: i, i }) && t.hp > 0) { if (!t.bleed) say(g, 'bleed', { t }); t.bleed = T.bleedTurns; } }],
    cleaver: [T.cleaverCost, 'foe', (g, t) => me(g, t, { mul: low(t) ? T.cleaverMul : 1 })],
    axe: [T.axeCost, 'foe', (g, t) => me(g, t, { mod: T.axeMod, dice: T.axeDice, reach: 1 })],
    pistol: [0, 'foe', (g, t) => { g.ammo--; me(g, t, { mul: T.pistolMul, mod: T.pistolMod, reach: 1 }); }],
    shotgun: [T.shotCost, '', g => { g.ammo -= 2; alive(g).forEach((f, i) => me(g, f, { mul: T.shotMul, mod: T.shotMod, reach: 1, i })); }],
    bottle: [T.bottleCost, '', g => alive(g).forEach((f, i) => { if (me(g, f, { mul: T.bottleMul, reach: 1, sure: 1, i }) && f.hp > 0) { f.burn = T.burnTurns; say(g, 'burn', { t: f }); } })],
    sand: [T.sand, 'foe', (g, t) => stop(g, t)],
    decoy: [T.decoyCost, '', g => { g.decoy = T.decoy; say(g, 'decoy'); }] });
  const LIGHT = ['attack', 'rush', 'qi', 'combo', 'pipe', 'knife'], HEAVY = ['heavy', 'pierce', 'sweep', 'palm', 'fire', 'bolt', 'road', 'axe', 'bat', 'cleaver'], OWNSLOT = {};
  const slotOf = k => OWNSLOT[k] || (LIGHT.includes(k) ? 'light' : HEAVY.includes(k) ? 'heavy' : 'art'), SOCKETS = ['light', 'heavy', 'art', 'art'], PLAIN = { light: 'attack', heavy: 'heavy' };
  const arrange = l => { const rest = (l || []).filter(k => M[k]), take = z => { const i = rest.findIndex(k => slotOf(k) === z); return i < 0 ? PLAIN[z] || null : rest.splice(i, 1)[0]; }; return SOCKETS.map(take); };
  M.slip = [0, '', g => say(g, 'slip', { t: g.me })];
  const AMMO = { pistol: 1, shotgun: 2 };
  const OWN = ['umbrella', 'freeze', 'lure', 'watch', 'light', 'road'], BASIC = ['attack', 'heavy', 'guard'], ARM = ['combo', 'pierce', 'sweep', 'rush', 'counter', 'qi'];
  const ART = { modern: ['jam', 'drone', 'blackout', 'calib', 'fake', 'heal', 'ward'], ancient: ['snow', 'dian', 'palm', 'swords', 'breath', 'heal', 'ward'], west: ['fire', 'bolt', 'ice', 'meteor', 'tide', 'heal', 'ward'], waste: ['bottle', 'sand', 'decoy', 'heal', 'ward'] };
  const ARMS = { waste: ['pipe', 'pierce', 'bat', 'rush', 'knife', 'cleaver', 'counter', 'axe', 'pistol', 'shotgun', 'qi'] }, armOf = era => ARMS[era] || ARM;
  const PAST = { waste: [], modern: ['umbrella', 'freeze'], ancient: ['lure', 'watch'], west: ['light', 'road'] };
  const over = g => !team(g).length ? -1 : !alive(g).length ? 1 : 0;
  const next = g => { for (; ;) { g.oi++; if (g.oi >= g.order.length) { g.oi = 0; g.round++; } const u = g.order[g.oi]; if (u.hp <= 0) { if (u === g.me) g.prev = ''; continue; } if (u === g.me) { g.acted = 1; u.guard = 0; g.riposte = 0; g.dodge = 0; } return u; } };
  const auto = (g, u) => {
    if (u.side === 'ally') {
      if (g.me.hp <= 0) { const v = Math.round(g.me.max * T.up); g.me.hp = v; g.me.guard = 0; say(g, 'up', { a: u, t: g.me, v, hp: v }); return; }   // a mate's turn goes to getting you back on your feet
      if (u.order === 'focus' && (!u.mark || u.mark.hp <= 0)) { u.order = 'free'; u.mark = null; say(g, 'done', { t: u }); }
      const o = u.order, a = alive(g), low = team(g).filter(x => hpOf(x) < (o === 'focus' ? .35 : .6)).sort((a, b) => hpOf(a) - hpOf(b))[0]; if (u.role === 'healer' && low && o !== 'cover') { heal(g, low, low.max * .22, 'mate'); return; }
      const onMe = a.filter(f => f.at === g.me && !f.stun && !f.turnOn && f.does !== 'stance'), bad = onMe.some(f => f.does === 'charge') && hpOf(g.me) < T.coverWhen || hpOf(g.me) < T.coverLow && onMe.length;
      if (!u.cover && !covering(g) && g.me.hp > 0 && (o === 'cover' || o === 'free' && u.nature === 'kind' && u.role !== 'healer' && bad && !g.me.shield)) { u.cover = 1; say(g, 'cover', { t: u }); return; }
      const open = a.filter(f => f.does !== 'stance' || f.stun), pool = open.length ? open : a, weak = pool.slice().sort((x, y) => x.hp - y.hp)[0];
      const t = o === 'focus' ? u.mark : u.nature === 'fierce' ? (pool.includes(g.grudge) ? g.grudge : pool.find(f => f.at === g.me) || weak) : weak; if (t) swing(g, u, t, { quiet: 1 }); return; }
    for (const k of ['bleed', 'burn']) if (u[k] > 0 && u.hp > 0) { u[k]--; const x = hurt(u, T[k]); say(g, 'dot', { t: u, kind: k, v: x.v, hp: x.hp }); if (!u.hp) say(g, 'down', { t: u }); } if (u.hp <= 0) return;
    if (u.stun) { u.stun = 0; u.firm = 1; u.turnOn = 0; say(g, 'skip', { t: u }); plan(g, u); return; } u.firm = 0; if (u.does === 'stance') { say(g, 'hold', { t: u }); plan(g, u); return; }
    const big = u.does === 'charge', o = { mod: big ? 2 : 0, dice: big ? 2 * u.n : 0, big }, t = u.at && u.at.hp > 0 ? u.at : team(g)[0];
    if (u.turnOn) { u.turnOn = 0; const x = alive(g).filter(f => f !== u)[0]; if (x) swing(g, u, x, o); plan(g, u); return; }
    u.does = 'hit';
    if (g.decoy > 0) { g.decoy--; say(g, 'fooled', { a: u, t, big, left: g.decoy }); plan(g, u); return; }
    if (t === g.me && (u.lured || g.dodge)) { if (!u.lured) { g.dodge = 0; g.sp = Math.min(g.cap, g.sp + T.snowBack); g.me.boost = 1; } say(g, 'dodge', { a: u, t, big, v: u.lured ? 0 : T.snowBack }); }
    else if (t.shield) { t.shield = 0; say(g, 'block', { a: u, t, big }); if (t.watch) { t.watch = 0; swing(g, g.me, u, { mul: T.watchMul, reach: 1, free: 1, by: 'watch' }); } }
    else { let c = null; if (t === g.me && !t.guard) { c = covering(g); const asked = !!c; if (!c && mean(u, o.dice) >= t.hp * .6) c = stepper(g, 'kind'); if (c) { c.cover = 0; say(g, 'front', { a: c, t, asked }); } }
      if (c) { const was = c.guard; c.guard = 0; swing(g, u, c, Object.assign({ mul: T.coverMul }, o)); c.guard = was; if (c.hp > 0 && u.hp > 0) swing(g, c, u, { mul: T.coverBack, reach: 1, free: 1, by: 'cover' }); } else { const was = t.guard; swing(g, u, t, o); if (big && t === g.me && was) stop(g, u);
        if (t === g.me && hpOf(t) < T.jumpAt && g.grudge === u) { const m = t.hp > 0 && stepper(g, 'kind', 1); if (m) { say(g, 'jump', { a: m, t, how: 'mend' }); heal(g, t, t.max * T.jumpHeal, 'mate'); } else if (u.hp > 0) { const s = stepper(g, 'fierce'); if (s) { say(g, 'jump', { a: s, t: u, how: 'strike' }); swing(g, s, u, { sure: 1, reach: 1, free: 1, mul: T.jumpMul }); } } } } }
    if (t === g.me && g.me.hp > 0) { if (g.riposte) { g.riposte = 0; swing(g, g.me, u, { by: 'counter' }); } if (g.swords > 0 && u.hp > 0) { g.swords--; swing(g, g.me, u, { mul: .7, free: 1, reach: 1, by: 'swords' }); } }
    if (u.hp > 0) plan(g, u); };
  const act = (g, k, t) => {
    const was = g.us.map(u => [u.hp, u.shield]), foes = g.foes.map(f => f.hp); g.sp -= M[k][0]; g.prev = k; g.now = slotOf(k); M[k][2](g, t);
    g.us.forEach((u, i) => { if (u.side === 'ally' && !u.owed && u.hp > 0 && (u.hp > was[i][0] || u.shield > was[i][1])) { u.owed = 1; if (u.bond < 3) { u.bond++; say(g, 'bond', { t: u }); } } }); if (g.now === 'light') { const v = Math.min(T.gain, g.cap - g.sp); if (v > 0) { g.sp += v; say(g, 'gain', { t: g.me, v }); } } g.now = '';
    if (g.drone > 0 && k !== 'drone') { g.drone--; const x = g.droneOn && g.droneOn.hp > 0 ? g.droneOn : alive(g)[0]; if (x) swing(g, g.me, x, { mul: T.droneMul, reach: 1, free: 1, by: 'drone' }); }
    if (g.light > 0 && k !== 'light') { g.light--; const u = weakest(g); if (u) heal(g, u, u.max * T.lightHeal, 'light'); }
    const last = g.foes.find((f, i) => f.hp > 0 && f.hp < foes[i] && f.hp <= T.finish), s = last && stepper(g, 'sharp'); if (s) { say(g, 'jump', { a: s, t: last, how: 'finish' }); swing(g, s, last, { sure: 1, reach: 1, free: 1, own: [1, 4, T.finish - 1] }); } };
  const TURNS = ['ward', 'snow'], rests = (g, k) => TURNS.includes(k) && TURNS.includes(g.prev);
  const can = (g, k, t) => M[k][0] <= g.sp && (AMMO[k] || 0) <= g.ammo && (k !== 'decoy' || !g.decoy) && !rests(g, k) && (M[k][1] !== 'other' || team(g).length > 1) && (k !== 'fake' || alive(g).length > 1) && (k !== 'jam' && k !== 'sand' && k !== 'blackout' || (t ? canStop(t) : alive(g).some(canStop)));
  const firmTo = (g, k, t) => /^(jam|sand|dian|ice|freeze)$/.test(k) ? [t].filter(f => f && f.firm) : k === 'rush' ? [t].filter(f => f && f.firm && f.does === 'charge') : k === 'blackout' ? alive(g).filter(f => f.firm) : k === 'palm' ? alive(g).filter(f => f.firm && f.does !== 'hit') : [];
  const HITS = { attack: { mod: T.atkMod, mul: T.atkMul }, heavy: { mod: T.heavyMod, dice: 1, mul: T.heavyMul }, combo: { mul: 2 * T.comboMul, one: T.comboMul }, pierce: { pierce: 1 }, sweep: { mul: T.sweepMul }, rush: { mul: T.rushMul, mod: 2 }, qi: { mul: T.qiMul, mod: T.qiMod, reach: 1 }, drone: { mul: T.droneMul, reach: 1, free: 1 }, dian: { mul: T.dianMul, mod: 4, reach: 1 }, palm: { mul: T.palm, reach: 1 }, fire: { mul: T.fireMul, reach: 1 }, bolt: { reach: 1 }, ice: { mul: T.iceMul, mod: T.iceMod, reach: 1 }, meteor: { mod: T.meteorMod, reach: 1 }, road: { mul: T.roadMul }, pipe: { mul: T.pipeMul }, bat: {}, knife: { mul: 2 * T.knifeMul, one: T.knifeMul }, cleaver: {}, axe: { mod: T.axeMod, dice: T.axeDice, reach: 1 }, pistol: { mul: T.pistolMul, mod: T.pistolMod, reach: 1 }, shotgun: { mul: T.shotMul, mod: T.shotMod, reach: 1 }, bottle: { mul: T.bottleMul, sure: 1, reach: 1 } };
  const guess = (g, k, t) => { let o = HITS[k]; if (!o || !t) return null; if (k === 'cleaver' && low(t)) o = { mul: T.cleaverMul }; const held = t.does === 'stance' && !t.stun && !o.reach, heavy = slotOf(k) === 'heavy', used = heavy ? t.open : 0, more = heavy ? T.base + T.open * used : 1; return { used, p: Math.round(chance(g, g.me, t, Object.assign({}, o, { used })) * 100), v: Math.max(1, Math.round(mean(o.own ? { n: o.own[0], s: o.own[1], b: o.own[2] } : g.me, (o.dice || 0) + (g.me.boost && !o.free ? 1 : 0)) * (o.mul || 1) * more * (held ? .5 : 1))), held, fells: Math.max(1, Math.round(((o.own ? o.own[0] + o.own[2] : g.me.n + g.me.b) + (o.dice || 0) + (g.me.boost && !o.free ? 1 : 0)) * (o.one || o.mul || 1) * more * (held ? .5 : 1))) >= t.hp }; };
  const threat = (f, g) => f.does === 'stance' || f.stun ? 0 : Math.round(mean(f, f.does === 'charge' ? 2 * f.n : 0) * (g && !g.acted && f.at === g.me ? T.early : 1));
  return { T, FIGHTS, M, slotOf, SOCKETS, PLAIN, arrange, OWN, BASIC, ARM, ART, PAST, bring, start, clone, next, auto, act, over, alive, team, inDanger, weakest, can, rests, canStop, firmTo, guess, threat, mates, refuses, shout, blocker, covering, AMMO, armOf, cost: k => M[k][0], aim: k => M[k][1], hand: era => PAST[era].concat(ART[era], armOf(era)), roll: f => { R = f; } };
});

// cards.js

window.BATTLE_CARDS = (function () {
  'use strict';
  const KIND = { near: ['貼身', 'fa-hand-fist'], reach: ['遠距', 'fa-crosshairs'], wide: ['範圍', 'fa-burst'], anti: ['反制', 'fa-reply'], help: ['支援', 'fa-hand-holding-heart'] };
  const SLOT = { light: ['普攻', '回 1 點氣力，打中留破綻'], heavy: ['重攻', '花氣力，破綻越多越痛'], art: ['絕招', '花氣力，救急或翻盤'] };
  const e = (modern, ancient, west) => ({ modern, ancient, west });
  const CARDS = {
    attack: { kind: '', ic: 'fa-khanda', name: '攻擊', s: '打中留一道破綻' }, heavy: { kind: '', ic: 'fa-bolt', name: '重擊', s: '趁破綻重打一下' }, guard: { kind: '', ic: 'fa-shield-halved', name: '防禦', s: '受的傷減半' },
    slip: { kind: '', ic: 'fa-person-running', name: '脫身', s: '沒跑掉' },
    combo: { kind: 'near', name: e('連打', '三疊浪', '連斬'), s: '連打敵人兩下', t: '連打兩下，都打中就留兩道破綻。', w: '想快點疊滿破綻' },
    pierce: { kind: 'near', name: e('挑開', '撩劍', '擊飛'), s: '敵人防備減半', t: '這一下當他的防備只剩一半。', w: '他很硬，老是打不中' },
    sweep: { kind: 'wide', name: e('橫掃', '迴風掃葉', '旋斬'), s: '一次打全部敵人', t: '一次打全部敵人，各吃各的破綻。', w: '好幾個人身上都有破綻' },
    rush: { kind: 'anti', name: e('突進刺', '燕子掠', '突進斬'), s: '打斷敵人蓄力', t: '搶先一下，打得輕；他在蓄力就打斷。', w: '他在蓄力' },
    counter: { kind: 'anti', name: e('架棍反打', '借劍', '格擋反擊'), s: '架住敵人再還手', t: '這一輪少挨一半，誰打你就還他一下。', w: '他要打的是你' },
    qi: { kind: 'reach', name: e('電弧', '劍氣', '劍氣'), s: '隔空打一個敵人', t: '隔空打一下，比較容易中，不怕他架招。', w: '他架招等你靠近' },
    heal: { kind: 'help', name: e('急救包', '運功', '治癒陣'), s: '替自己人補血', t: '傷最重的自己人補回三成體力。', w: '有人快倒了' },
    ward: { kind: 'help', name: e('板盾', '護體真氣', '護盾結界'), s: '替自己人擋一擊', t: e('替一個自己人擋掉下一擊，再重都不痛。隔一輪才能再用。', '替一個自己人擋掉下一擊，再重都不痛。隔一輪才能再用，踏雪也算。', '替一個自己人擋掉下一擊，再重都不痛。隔一輪才能再用。'), w: '他要重打誰' },
    jam: { kind: 'anti', name: '干擾', s: '讓敵人停一輪', t: '一定成功，他下一次作廢。剛停過的停不住，要等他動過一次。', w: '他在蓄力' },
    drone: { kind: 'reach', name: '無人機', s: '無人機連打三輪', t: '飛過去先打一下，接下來兩輪再各補一下。', w: '這場還要打一陣子' },
    blackout: { kind: 'wide', name: '斷電', s: '敵人全部停一輪', t: '敵人全部停一輪。剛停過的停不住，要等他動過一次。', w: '他們同時要動手' },
    calib: { kind: 'help', name: '校準', s: '全隊三擊必中', t: '接下來三擊一定中，誰打的都算。', w: '接下來要連出重招' },
    fake: { kind: 'anti', name: '假指令', s: '敵人打他的同伴', t: '他下一次改打旁邊的自己人，蓄著的力照算。', w: '他在蓄力，旁邊還有人' },
    snow: { kind: 'anti', name: '踏雪', s: '你閃掉下一擊', t: '閃掉打你的第一下，拿回一點氣力，下一擊更重。隔一輪才能再用，護體真氣也算。', w: '確定他要打你' },
    dian: { kind: 'anti', name: '點穴', s: '打中就定住敵人', t: '傷害只有四成，但很容易中；中了他下一次作廢。剛停過的停不住。', w: '對手就一個，但很強' },
    palm: { kind: 'wide', name: '震山掌', s: '打斷全部敵人', t: '一次打全部；蓄力和架招都震散。', w: '有人蓄力，有人架招' },
    swords: { kind: 'help', name: '劍陣', s: '打你的人會被刺', t: '三把飛劍護著你，誰打你就飛一把刺回去。', w: '他們圍著你打' },
    breath: { kind: 'help', name: '調息', s: '你回兩點氣力', t: '不花氣力。這一輪少挨一半，再回兩點氣力。', w: '氣力見底' },
    fire: { kind: 'reach', name: '火球', s: '重燒一個敵人', t: '隔空重燒一下，不怕他架招。', w: '想先打倒一個' },
    bolt: { kind: 'wide', name: '落雷', s: '一次劈兩個敵人', t: '劈你選的那個，旁邊再劈一個。', w: '剛好兩個人' },
    ice: { kind: 'anti', name: '冰槍', s: '打中就凍住敵人', t: '傷害七成；中了就凍住，他下一次作廢。剛停過的停不住。', w: '他在蓄力' },
    meteor: { kind: 'wide', name: '隕石', s: '重砸全部敵人', t: '一次砸全部，各一整下，比較容易中。', w: '忍得到五點氣力' },
    tide: { kind: 'help', name: '星潮祝禱', s: '全隊補血又變強', t: '全隊各補一成五，每個人下一擊更重。', w: '隊友都在' } };
  Object.assign(CARDS, {
    pipe: { kind: 'wide', arm: 'pipe', name: '鐵管', s: '一次掃全部敵人', t: '掄一圈，打中的每一隻都留一道破綻。', w: '牠們圍上來' },
    bat: { kind: 'near', arm: 'bat', name: '球棒', s: '打飛去撞旁邊的', t: '打中就飛出去，撞到的那一隻也痛八成。', w: '牠們站在一起' },
    knife: { kind: 'near', arm: 'knife', name: '小刀', s: '割出會裂的傷口', t: '割兩下，都中留兩道破綻。傷口會裂三輪，每輪再扣一點。', w: '還要打好幾輪' },
    cleaver: { kind: 'near', arm: 'cleaver', name: '菜刀', s: '專砍快倒下的', t: '砍一下。牠體力剩不到一半，這一刀多七成。', w: '差一刀就倒' },
    axe: { kind: 'near', arm: 'axe', name: '消防斧', s: '硬殼也劈得開', t: '傷害多兩顆骰，比較難中。牠縮著也照樣劈開。', w: '那隻很硬' },
    pistol: { kind: 'reach', arm: 'pistol', name: '手槍', s: '一槍又準又痛', t: '不花氣力，花一發子彈。一場只有三發。', w: '氣力見底，或只差一下' },
    shotgun: { kind: 'wide', arm: 'shotgun', name: '散彈槍', s: '一次轟一整排', t: '花兩發子彈，全部各挨八成。一場只有三發。', w: '牠們同時要撲' },
    bottle: { kind: 'wide', name: '汽油瓶', s: '燒一整排敵人', t: '一定中，全部各挨不到一半，再燒兩輪。', w: '三隻都還站著' },
    sand: { kind: 'anti', name: '撒沙子', s: '讓牠停一輪', t: '一定成功，牠下一次作廢。剛停過的停不住，要等牠動過一次。', w: '牠要撲了' },
    decoy: { kind: 'help', name: '誘燈', s: '引開接下來兩下', t: '接下來兩次攻擊都會去撲那盞燈。燈還亮著不能再點。', w: '大家都掛了彩' } });
  const WORDS = { waste: {
    rush: { name: '鐵拳套', arm: 'knuckle', s: '打斷牠撲過來', t: '搶先一拳，打得輕；牠正要撲就打斷。', w: '牠要撲了' },
    pierce: { name: '撬棍', arm: 'crowbar', s: '撬開牠的硬殼', t: '這一下當牠的防備只剩一半。', w: '那隻很硬，老是打不中' },
    counter: { name: '砍刀', arm: 'machete', s: '架住再砍回去', t: '這一輪少挨一半，誰打你就砍回去。', w: '牠要打的是你' },
    qi: { name: '弩', arm: 'crossbow', s: '遠遠射一箭', t: '遠遠射一箭，比較容易中，不怕牠縮著。', w: '不想靠近，又想省子彈' },
    heal: { name: '繃帶', w: '有人快倒了' }, ward: { name: '鍋蓋', t: '替一個自己人擋掉下一擊，再重都不痛。隔一輪才能再用。', w: '牠要撲誰' },
    attack: { arm: 'pipe' }, heavy: { arm: 'pipe' } } };
  const seen = {}, get = (k, era) => { const w = WORDS[era] && WORDS[era][k]; return w ? seen[era + k] || (seen[era + k] = Object.assign({}, CARDS[k], w)) : CARDS[k]; };
  const nameOf = (k, era) => { const n = get(k, era).name; return typeof n === 'string' ? n : n[era]; };
  return { KIND, SLOT, CARDS, get, nameOf };
})();

// eras.js

window.BATTLE_ERAS = {
  modern: { nm: '現代', place: '貨櫃碼頭', help: ['fa-headphones', '現場頻道'], line: '你和搭檔，對三個人',
    us: [['m_hero', 'hero', 'baton'], ['m_ally1', 'ally1', 'baton']],
    foes: [['m_foe1', 'foe1', 'pipe', '人最快'], ['m_foe2', 'foe2', 'pipe', '愛蓄力'], ['m_foe3', 'foe3', 'pipe', '愛架招']] },
  ancient: { nm: '古代', place: '山寺前院', help: ['fa-yin-yang', '生效中'], line: '你和師妹，對兩個人',
    us: [['a_hero', 'hero', 'jian'], ['a_ally1', 'ally1', 'jian']],
    foes: [['a_foe2', 'foe1', 'staff', '很硬，愛蓄力'], ['a_foe1', 'foe2', 'dao', '下手重']] },
  west: { nm: '西幻', place: '舊王國拱門', help: ['fa-book-open', '生效中'], line: '你帶兩個人，對三個人',
    us: [['w_hero', 'hero', 'sword'], ['w_ally1', 'ally1', 'staff'], ['w_ally2', 'ally2', 'sword']],
    foes: [['w_foe2', 'foe3', 'sword', '很重，愛蓄力'], ['w_foe1', 'foe1', 'sword', '愛架招'], ['w_foe3', 'foe2', 'sword', '下手重']] },
  waste: { nm: '廢土', place: '牆外的舊街', help: ['fa-fire', '生效中'], line: '你和隊友，對三隻屍人',
    us: [['s_hero', 'hero', 'pipe'], ['s_ally1', 'ally1', 'machete']],
    foes: [['s_foe1', 'foe1', null, '最快'], ['s_foe2', 'foe2', null, '愛撲人'], ['s_foe3', 'foe3', null, '很硬，愛縮著']],
    does: { charge: '要撲了', stance: '縮著' }, held: '牠縮著', back: '縮著回手', half: '硬殼擋一半', hold: '縮著不動' } };

// objects.js

window.BATTLE_OBJ = (function () {
  'use strict';
  const JIAN = '<path d="M-5.5-18L-5-112L0-126L5-112L5.5-18Z" fill="#e3edf2" stroke="#3b4d5a" stroke-width="2.6"/><path d="M-14-20Q0-28 14-20L10-12H-10Z" fill="#c9a35a" stroke="#5d4323" stroke-width="2"/><rect x="-5" y="-13" width="10" height="36" rx="3" fill="#7a2d26" stroke="#3d1512" stroke-width="2"/>';
  return {
    drone: '<svg viewBox="-70 -40 140 80" xmlns="http://www.w3.org/2000/svg"><g fill="none" stroke="#dff6ff" stroke-width="2.5" opacity=".75"><ellipse cx="-46" cy="-19" rx="24" ry="4.5"/><ellipse cx="46" cy="-19" rx="24" ry="4.5"/></g><path d="M-46-17V-6L-16 1H16L46-6V-17" fill="none" stroke="#1d2832" stroke-width="7" stroke-linejoin="round"/><path d="M-46-17V-6L-16 1H16L46-6V-17" fill="none" stroke="#627789" stroke-width="2.5"/><path d="M-26-6Q0-22 26-6L20 13Q0 21-20 13Z" fill="#2c3a47" stroke="#111920" stroke-width="3"/><path d="M-19-5Q0-15 19-5" fill="none" stroke="#7f98aa" stroke-width="3" stroke-linecap="round"/><circle cx="13" cy="7" r="7.5" fill="#0d151c" stroke="#8fd3e8" stroke-width="2.5"/><circle cx="14" cy="6" r="3" fill="#bdf1ff"/><rect x="-3" y="15" width="22" height="7" rx="2.5" fill="#18222b" stroke="#0b1116" stroke-width="2"/><path d="M-14 15V25M-18 26H-8" stroke="#1d2832" stroke-width="3.5" stroke-linecap="round"/></svg>',
    jian: `<svg viewBox="-20 -130 40 160" xmlns="http://www.w3.org/2000/svg">${JIAN}</svg>`,
    swords: `<svg viewBox="-70 -140 140 180" xmlns="http://www.w3.org/2000/svg">${[-24, 0, 24].map(r => `<g transform="translate(${r * 1.5} ${Math.abs(r) * .5}) rotate(${r * .7})">${JIAN}</g>`).join('')}</svg>`,
    tower: '<svg viewBox="-60 -230 120 240" xmlns="http://www.w3.org/2000/svg"><path d="M-60 8Q-46-14-22-12Q0-24 26-13Q48-12 60 8Z" fill="#27303c" stroke="#141a22" stroke-width="2"/><path d="M-22-12L-15-168H15L22-12Z" fill="#e6e1d6" stroke="#4e5560" stroke-width="2.4"/><path d="M4-12L3-168H15L22-12Z" fill="#aeb2b8"/><path d="M-18.6-88L-17-124H17L18.6-88ZM-21.6-22L-20.2-54H20.2L21.6-22Z" fill="#b5483a"/><path d="M4-88L3.6-124H17L18.6-88ZM4-22V-54H20.2L21.6-22Z" fill="#84332a"/><rect x="-22" y="-176" width="44" height="9" rx="2" fill="#3a4452"/><rect x="-13" y="-202" width="26" height="27" fill="#ffd98a" stroke="#3a4452" stroke-width="2.4"/><path d="M-5-202V-175M5-202V-175" stroke="#3a4452" stroke-width="1.8"/><path d="M-17-202Q0-226 17-202Z" fill="#8c3a2f" stroke="#4e211b" stroke-width="2"/><path d="M-4-70h7v11h-7ZM-4-142h7v11h-7Z" fill="#3a4452"/></svg>',
    umbrella: '<svg viewBox="-60 -60 120 120" xmlns="http://www.w3.org/2000/svg"><path d="M0-44V38Q0 50 11 50T21 39" fill="none" stroke="#e9cf8e" stroke-width="4" stroke-linecap="round"/><path d="M-50 2Q-46-42 0-44Q46-42 50 2Q41-7 33 2Q25-7 17 2Q8-7 0 2Q-8-7-17 2Q-25-7-33 2Q-41-7-50 2Z" fill="#466ea3" stroke="#d6eaff" stroke-width="2.4" stroke-linejoin="round"/><path d="M0-44Q-19-26-17 2M0-44Q19-26 17 2" fill="none" stroke="#d6eaff" stroke-width="1.8" opacity=".8"/></svg>',
    bell: '<svg viewBox="-60 -60 120 120" xmlns="http://www.w3.org/2000/svg"><path d="M-36 38Q-34-46 0-48Q34-46 36 38Q0 50-36 38Z" fill="rgba(255,183,101,.28)" stroke="#ffd9a0" stroke-width="3.4"/><path d="M-34 12Q0 24 34 12M-30-14Q0-4 30-14" fill="none" stroke="#ffb765" stroke-width="2.4"/></svg>',
    candle: '<svg viewBox="-60 -60 120 120" xmlns="http://www.w3.org/2000/svg"><circle cy="-26" r="27" fill="#ffb648" opacity=".28"/><rect x="-11" y="-4" width="22" height="46" rx="3" fill="#efe2c6" stroke="#8a7350" stroke-width="2.4"/><path d="M0-44Q15-24 0-8Q-15-24 0-44Z" fill="#ffdf9a" stroke="#ff9a2e" stroke-width="2.6"/><path d="M-28 44H28" stroke="#8a7350" stroke-width="5" stroke-linecap="round"/></svg>',
    plate: '<svg viewBox="-60 -60 120 120" xmlns="http://www.w3.org/2000/svg"><path d="M-30-40L0-50L30-40V8Q28 36 0 50Q-28 36-30 8Z" fill="#3a3320" stroke="#ffc95a" stroke-width="3.4" stroke-linejoin="round"/><path d="M0-34L22-22V4L0 16L-22 4V-22Z" fill="none" stroke="#ffe3a0" stroke-width="2.4"/></svg>',
    ward: '<svg viewBox="-60 -60 120 120" fill="none" stroke="#c9b4ff" stroke-width="3" stroke-linejoin="round"><circle r="50" fill="rgba(120,140,255,.18)" stroke="#8fb6ff"/><path d="M0-20L17-10V10L0 20L-17 10V-10Z"/><path d="M0-20V-50M17-10L43-25M17 10L43 25M0 20V50M-17 10L-43 25M-17-10L-43-25" opacity=".7"/></svg>',
    star: '<svg viewBox="-60 -60 120 120"><path d="M0-50C4-12 12-4 50 0C12 4 4 12 0 50C-4 12-12 4-50 0C-12-4-4-12 0-50Z" fill="#bff3e4"/><path d="M34-46C35-36 38-33 48-32C38-31 35-28 34-18C33-28 30-31 20-32C30-33 33-36 34-46ZM-34 18C-33 28-30 31-20 32C-30 33-33 36-34 46C-35 36-38 33-48 32C-38 31-35 28-34 18Z" fill="#ffe29a"/></svg>' };
})();
Object.assign(window.BATTLE_OBJ, (function () {
  'use strict';
  const SHELL = '<path d="M-9 40V-12Q-8-34 0-44Q8-34 9-12V40Z" fill="#dfa844"/><path d="M-9-10Q-8-34 0-44Q8-34 9-10Z" fill="#b5673a"/><path d="M-11 34H11V42H-11Z" fill="#c08a30"/>';
  return {
    bottle: '<svg viewBox="-60 -60 120 120" xmlns="http://www.w3.org/2000/svg"><g transform="rotate(16)"><path d="M-9-26V-6Q-20 2-20 14V40Q-20 48-12 48H12Q20 48 20 40V14Q20 2 9-6V-26Z" fill="#5f8a55" stroke="#22351f" stroke-width="3" stroke-linejoin="round"/><path d="M-17 18H17V41Q17 45 12 45H-12Q-17 45-17 41Z" fill="#d88b34"/><path d="M-13 12V38" stroke="#c4e3b4" stroke-width="3" stroke-linecap="round"/><path d="M4-34Q18-44 9-58Q4-50-2-55Q-8-44 4-34Z" fill="#ffb03a" stroke="#d2560f" stroke-width="2.4"/><path d="M4-38Q10-43 6-49Q0-44 4-38Z" fill="#fff0bd"/><path d="M-8-24H8L10-37Q2-33-4-38Z" fill="#e9dcc0" stroke="#5b4c33" stroke-width="2.2"/></g></svg>',
    pan: '<svg viewBox="-60 -60 120 120" xmlns="http://www.w3.org/2000/svg"><circle r="46" fill="#7f888b" stroke="#23292b" stroke-width="3.4"/><circle r="36" fill="none" stroke="#aeb7ba" stroke-width="2.6"/><path d="M-32-16Q-20-36 4-37" fill="none" stroke="#e8edee" stroke-width="4" stroke-linecap="round"/><path d="M-12-5H12Q15 7 0 8Q-15 7-12-5Z" fill="#3a2e24" stroke="#171210" stroke-width="2.4"/><path d="M22 14l9 7M17 24l5 10M-30 18q6 8 13 11" stroke="#a5673f" stroke-width="3" stroke-linecap="round"/></svg>',
    lamp: '<svg viewBox="-60 -60 120 120" xmlns="http://www.w3.org/2000/svg"><circle cy="4" r="44" fill="#ffb648" opacity=".2"/><path d="M-15-34Q0-58 15-34" fill="none" stroke="#3b342b" stroke-width="4"/><path d="M-18-34H18L22-24H-22Z" fill="#6c5a40" stroke="#2a2118" stroke-width="2.6"/><path d="M-18-24Q-26 6-18 32H18Q26 6 18-24Z" fill="#ffe0a0" stroke="#3b342b" stroke-width="3"/><path d="M0-14Q14 6 0 22Q-14 6 0-14Z" fill="#ff9d2e"/><path d="M0 0Q7 10 0 18Q-7 10 0 0Z" fill="#fff4cc"/><path d="M-7-24Q-10 6-7 32M7-24Q10 6 7 32" fill="none" stroke="#3b342b" stroke-width="2"/><path d="M-23 32H23L20 44H-20Z" fill="#a24a34" stroke="#2a2118" stroke-width="2.6"/></svg>',
    ammo: `<svg viewBox="-60 -60 120 120" xmlns="http://www.w3.org/2000/svg"><g stroke="#3f2a0c" stroke-width="2.8" stroke-linejoin="round"><g transform="translate(-28 6) rotate(-8)">${SHELL}</g><g transform="translate(28 6) rotate(8)">${SHELL}</g>${SHELL}</g></svg>` };
})());

// art.js

window.BATTLE_ART = {"modern_combo": 1, "modern_pierce": 1, "modern_sweep": 1, "modern_rush": 1, "modern_counter": 1, "modern_qi": 1, "modern_jam": 1, "modern_drone": 1, "modern_blackout": 1, "modern_calib": 1, "modern_fake": 1, "modern_heal": 1, "modern_ward": 1, "ancient_combo": 1, "ancient_pierce": 1, "ancient_sweep": 1, "ancient_rush": 1, "ancient_counter": 1, "ancient_qi": 1, "ancient_snow": 1, "ancient_dian": 1, "ancient_palm": 1, "ancient_swords": 1, "ancient_breath": 1, "ancient_heal": 1, "ancient_ward": 1, "west_combo": 1, "west_pierce": 1, "west_sweep": 1, "west_rush": 1, "west_counter": 1, "west_qi": 1, "west_fire": 1, "west_bolt": 1, "west_ice": 1, "west_meteor": 1, "west_tide": 1, "west_heal": 1, "west_ward": 1, "waste_pipe": 1, "waste_pierce": 1, "waste_bat": 1, "waste_rush": 1, "waste_knife": 1, "waste_cleaver": 1, "waste_axe": 1, "waste_counter": 1, "waste_pistol": 1, "waste_shotgun": 1, "waste_qi": 1, "waste_bottle": 1, "waste_sand": 1, "waste_decoy": 1, "waste_heal": 1, "waste_ward": 1};

// view.js

window.BATTLE_VIEW = (function () {
  'use strict';
  const C = window.BATTLE_CARDS, B = window.BATTLE_RULES, OBJ = window.BATTLE_OBJ, ROOT = (window.BATTLE_CDN || '../') + 'assets/', HAVE = window.BATTLE_ART || {};
  const OLD = { combo: 'combo', pierce: 'launch', rush: 'dash', counter: 'counter', qi: 'ranged', fire: 'm_fire', bolt: 'm_thunder', ice: 'm_ice', meteor: 'm_meteor', tide: 'm_tide', heal: { west: 'm_heal' }, ward: { west: 'm_barrier', modern: 'g_reload' } };
  const SIGN = { sweep: 'fa-burst', pipe: 'fa-burst', bat: 'fa-baseball-bat-ball', knife: 'fa-utensils', cleaver: 'fa-utensils', axe: 'fa-gavel', pistol: 'fa-gun', shotgun: 'fa-gun', bottle: 'fa-fire', sand: 'fa-hand-sparkles', decoy: 'fa-lightbulb', jam: 'fa-tower-broadcast', drone: 'fa-helicopter', blackout: 'fa-plug-circle-xmark', calib: 'fa-crosshairs', fake: 'fa-user-secret', heal: { modern: 'fa-parachute-box', ancient: 'fa-spa' }, snow: 'fa-wind', dian: 'fa-hand-point-up', palm: 'fa-hand', swords: 'fa-khanda', breath: 'fa-yin-yang', ward: { ancient: 'fa-shield' } };
  const api = {}, of = (t, k, era) => t[k] && (typeof t[k] === 'string' ? t[k] : t[k][era]);
  const pic = (k, era) => { const c = C.get(k, era); if (c.own) return `<img src="${ROOT}memory/${c.pic}.webp" alt="">`; if (HAVE[era + '_' + k]) return `<img src="${window.BATTLE_CDN || ''}art/${era}_${k}.webp" alt="">`; if (OBJ[k]) return OBJ[k]; if (/^ai_/.test(k)) return `<i class="fa-solid ${C.KIND[c.kind][1]}"></i>`; const o = of(OLD, k, era); return o ? `<img src="${ROOT}moves/${o}.webp" alt="">` : `<i class="fa-solid ${of(SIGN, k, era) || c.ic}"></i>`; };
  const pips = k => B.slotOf(k) === 'light' ? '<u>＋</u><i></i>' : '<i></i>'.repeat(B.cost(k)) + '<i class="shot"></i>'.repeat(B.AMMO[k] || 0) || '不花';
  const icon = (k, era) => { const c = C.get(k, era); return c.kind ? C.KIND[c.kind][1] : c.ic; };
  const arm = c => c.arm && c.kind ? `<span class="arm"><svg viewBox="-62 -138 124 200"><g transform="rotate(28 0 -38)">${window.BATTLE_ARM[c.arm]}</g></svg></span>` : '';
  const by = (k, era) => { const c = C.get(k, era); return !api.plain && c.by && c.by[era]; };
  const ORN = '<svg viewBox="0 0 184 260" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path id="cd-c1" d="M174 44V10H140M168 34C167 22 163 17 150 16M168 34C160 33 156 28 158 23C160 19 165 21 163 25M150 16C151 24 156 28 161 26"/><path d="M174 226V250H150"/><path d="M12 131H74M110 131H172" stroke-width="1.4" opacity=".75"/><path d="M92 121L101 131L92 141L83 131Z" fill="#ffe9b4" stroke="#8f641f" stroke-width="1.4"/></svg>';
  const card = (k, era, tag = 'div', cls = '') => { cls += ' z-' + B.slotOf(k); const c = C.get(k, era), n = C.nameOf(k, era), who = by(k, era);
    return `<${tag} class="cd ${c.kind}${c.own ? ' own' : ''} ${cls}" data-k="${k}"${tag === 'button' ? ` type="button" aria-label="${n}，${c.s}"` : ''}><span class="cd-shell"></span>${c.own ? '<span class="cd-floor"></span>' : ''}<span class="cd-art">${pic(k, era)}</span><span class="cd-cost">${pips(k)}</span>${arm(c)}${who ? `<span class="cd-by"><img src="${ROOT}voice/${who}.webp" alt=""></span>` : ''}<span class="cd-txt"><b><i class="fa-solid ${icon(k, era)}"></i>${n}</b><small>${c.s}</small></span>${c.own ? `<span class="cd-orn">${ORN}</span><span class="cd-who"><img src="${ROOT}${c.face}.webp" alt=""><span><em>${c.who}</em><span class="past">${c.past}</span></span></span>` : ''}<span class="cd-line"></span><span class="cd-pins"></span><span class="cd-gl"></span><span class="cd-in"><i class="fa-solid fa-check"></i></span></${tag}>`; };
  const cart = (k, era, x = '') => { const c = C.get(k, era), n = C.nameOf(k, era), who = by(k, era); return `<button type="button" class="act z-${B.slotOf(k)} ${c.kind}${c.own ? ' own' : ''}" data-k="${k}" aria-label="${n}，${c.s}"><span class="ct"><span class="ct-body"></span><span class="ct-label"><span class="pic">${pic(k, era)}</span><b><i class="fa-solid ${icon(k, era)}"></i><span>${n}</span></b></span>${arm(c)}${who ? `<img class="by" src="${ROOT}voice/${who}.webp" alt="">` : ''}</span>${x}</button>`; };
  const ART = {}, FACE = {}, head = (id, cls = '') => `<img class="hd ${/foe/.test(id) ? 'them' : 'us'} ${cls}" src="${FACE[id] || ROOT + 'heads/' + id + '.webp'}" alt="">`;
  return Object.assign(api, { ART, FACE, card, cart, pips, head, pic, icon, ROOT });
})();

// pick.js

window.BATTLE_PICK = (function () {
  'use strict';
  const C = window.BATTLE_CARDS, B = window.BATTLE_RULES, E = window.BATTLE_ERAS, V = window.BATTLE_VIEW, X = window.PxBase, Q = window.BATTLE_SOUND, NAMES = {};
  for (const k in E) { const [m, f] = B.FIGHTS[k](); NAMES[k] = { us: ['你'].concat(m.map(x => x[1])), foes: f.map(x => x.name) }; }
  const skin = (bt, era, scene) => { bt.className = `bt era-${era} ${scene}`; };
  const home = (bt, done) => { skin(bt, 'west', 'sc-home');
    bt.innerHTML = `<div class="gt pxb-win pxb-noir">${X.title('選年代', 'Battle')}<div class="gt-row">${Object.entries(E).map(([k, e]) => `<button type="button" class="gate era-${k} bg-${k}" data-era="${k}"><b>${e.nm}</b><strong>${e.place}</strong><span>${e.line}</span><span class="heads">${e.us.map(u => V.head(u[0])).join('')}<i class="fa-solid fa-xmark"></i>${e.foes.map(u => V.head(u[0])).join('')}</span></button>`).join('')}</div>${X.foot({ name: 'BATTLE', mid: '挑一個地方開打' })}</div>`; X.keepNet(bt.querySelector('.gt'));
    bt.onclick = ev => { const b = ev.target.closest('.gate'); if (b) done(b.dataset.era); }; };
  const sound = n => { const on = Q.toggle(); n.setAttribute('aria-pressed', on); n.querySelector('i').className = 'fa-solid ' + (on ? 'fa-volume-high' : 'fa-volume-xmark'); };
  const Z = B.SOCKETS, TABS = [['all', '全部'], ['light', C.SLOT.light[0]], ['heavy', C.SLOT.heavy[0]], ['art', C.SLOT.art[0]]];
  const deck = (bt, era, last, done, back, own) => {
    const e = own ? own.e : E[era], brought = own ? (own.rules.skills || []).map(s => s.id) : [], hand = brought.concat(B.hand(era).filter(k => !own || !B.OWN.includes(k))), names = own ? own.rules.foes.map(f => f.name) : NAMES[era].foes, byZ = z => hand.filter(k => B.slotOf(k) === z), set = { light: byZ('light'), heavy: byZ('heavy'), art: byZ('art') }, tabs = TABS.filter(([k]) => k === 'all' || set[k].length); set.all = set.light.concat(set.heavy, set.art);
    const bay = B.arrange((last || []).filter(Boolean)).map((k, i) => k === B.PLAIN[Z[i]] ? null : k), fits = (k, i) => B.slotOf(k) === Z[i], left = () => bay.filter((k, i) => !k && Z[i] === 'art').length, inBay = k => bay.indexOf(k), n4 = () => bay.filter(Boolean).length; let see = bay[0] || set.all[0], tab = 'all', swap = 0, shown = false; skin(bt, era, 'sc-pick');
    bt.innerHTML = `<div class="bt-bg bg-${era}"></div><div class="pk pxb-win pxb-noir"><header class="pk-top"><button type="button" class="tb" data-do="back"><i class="fa-solid fa-chevron-left"></i>年代</button>${X.title('配招', 'Loadout')}<small>${e.nm}・${e.place}</small><button type="button" class="tb pk-snd" data-do="snd" aria-pressed="${Q.on}" aria-label="聲音"><i class="fa-solid ${Q.on ? 'fa-volume-high' : 'fa-volume-xmark'}"></i></button></header>
<nav class="pxb-tabs"><i class="pxb-tink"></i>${tabs.map(([k, n]) => `<button type="button" class="pxb-tab tab" data-tab="${k}">${n}<small>${set[k].length}</small></button>`).join('')}</nav><div class="pk-list"></div><section class="pk-see"></section>
<footer class="pk-dock"><i class="con-trace"></i><div class="pk-foes${e.foes.length > 3 ? ' many' : ''}">${e.foes.map((f, i) => `<div>${V.head(f[0])}<b>${names[i]}</b><small>${f[3]}</small></div>`).join('')}</div><div class="pk-slots"></div><button type="button" class="pxb-btn is-main fight" data-do="go"></button></footer>${X.foot({ name: 'BATTLE', mid: ' ' })}</div>`; X.keepNet(bt.querySelector('.pk'));
    const q = s => bt.querySelector(s), list = q('.pk-list'), seeBox = q('.pk-see'), slots = q('.pk-slots'), go = q('.fight'), foot = q('.pxb-foot > span:nth-child(4)');
    const marks = () => { list.querySelectorAll('.cd').forEach(n => { n.classList.toggle('is-in', inBay(n.dataset.k) >= 0); n.classList.toggle('is-see', n.dataset.k === see); }); };
    const showList = () => { list.innerHTML = set[tab].map(k => V.card(k, era, 'button')).join(''); list.scrollTop = 0; bt.querySelectorAll('.tab').forEach(n => n.classList.toggle('is-on', n.dataset.tab === tab)); marks(); X.tabsPlace(q('.pxb-tabs'), shown); shown = true; };
    const showSee = () => { const c = C.get(see, era), z = B.slotOf(see), inn = inBay(see) >= 0, full = z === 'art' && !inn && !left(); seeBox.innerHTML = `${V.card(see, era)}<div class="tx"><p class="nm">${C.nameOf(see, era)}</p>${z === 'art' || c.own ? `<p><b class="zt z-${z}">${C.SLOT[z][0]}</b>` : `<p class="z z-${z}"><b class="zt">${C.SLOT[z][0]}</b>${C.SLOT[z][1]}</p><p>`}${c.t[era] || c.t}</p><p class="w"><i class="fa-solid fa-lightbulb"></i>${c.w}</p>${c.own ? `<p class="o"><i class="fa-solid fa-clock-rotate-left"></i>${c.who}的往事《${c.past}》</p>` : ''}</div><button type="button" class="pxb-btn go-in${inn ? ' is-out' : ' is-main'}" data-do="in">${inn ? '拿下來' : full ? (swap ? '換掉哪一張？' : '換上場') : '帶上場'}</button>`; };
    const sock = i => slots.children[i], fill = (i, how) => { const n = sock(i), k = bay[i], b = n.querySelector('.bay'); n.classList.toggle('is-full', !!k); b.innerHTML = k ? V.cart(k, era) : `<span class="none">${B.PLAIN[Z[i]] ? `空著就用<br>${C.nameOf(B.PLAIN[Z[i]], era)}` : '<i class="fa-solid fa-angles-down"></i>'}</span>`; n.style.setProperty('--k', k && getComputedStyle(b.firstChild).getPropertyValue('--k') || ''); if (k && how) { n.classList.remove('go-down'); void n.offsetWidth; n.classList.add('go-down'); } };
    const count = () => { slots.classList.toggle('is-swap', !!swap); const n = n4(), l = left(); foot.textContent = n ? `已帶 ${n} / 4` : '把卡拖進同顏色的槽'; go.disabled = l > 0; go.textContent = l ? `差 ${l} 張絕招` : '開打'; };
    const all = () => { marks(); showSee(); count(); };
    slots.innerHTML = [0, 1, 2, 3].map(i => `<div class="sock z-${Z[i]}" data-i="${i}"><span class="mouth"></span><div class="bay"></div><span class="lip"><i class="lamp"></i><em>${C.SLOT[Z[i]][0]}</em></span></div>`).join(''); [0, 1, 2, 3].forEach(i => fill(i));
    const still = matchMedia('(prefers-reduced-motion:reduce)').matches, box = () => { const r = bt.getBoundingClientRect(); return { x: r.left, y: r.top, z: r.width / bt.offsetWidth || 1 }; };
    const ghost = (k, w) => { const n = document.createElement('div'); n.className = 'pk-fly'; n.style.width = w + 'px'; n.innerHTML = V.card(k, era); bt.append(n); return n; };
    const put = (n, x, y, z = 1, r = 0, o = 1) => { n.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) rotate(${r}deg) scale(${z})`; n.style.opacity = o; };
    const mid = n => { const r = n.getBoundingClientRect(), b = box(); return { x: (r.left + r.width / 2 - b.x) / b.z, y: (r.top + r.height / 2 - b.y) / b.z, w: r.width / b.z, h: r.height / b.z }; };
    const glide = (n, a, b, ms, done) => { if (still) { n.remove(); return done(); } const t0 = performance.now(), f = t => { const u = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - u, 3); put(n, a.x + (b.x - a.x) * e, a.y + (b.y - a.y) * e - Math.sin(u * Math.PI) * (b.arc || 0), a.z + (b.z - a.z) * e, (a.r || 0) * (1 - e), b.o == null ? 1 : 1 + (b.o - 1) * e); if (u < 1) return requestAnimationFrame(f); n.remove(); done(); }; requestAnimationFrame(f); };
    const over = i => { const m = mid(sock(i)); return { x: m.x, y: m.y - m.h * .22, z: 1, w: m.w }; };
    const click = i => { fill(i, 1); all(); setTimeout(() => Q.tick('in'), still ? 0 : 70); if (navigator.vibrate) navigator.vibrate(12); if (n4() === 4) setTimeout(() => { if (n4() !== 4 || !slots.isConnected) return; slots.classList.remove('is-ready'); void slots.offsetWidth; slots.classList.add('is-ready'); Q.tick('full'); }, 330); };
    const home = (n, at, k) => { const c = [...list.querySelectorAll('.cd')].find(x => x.dataset.k === k), r = c && c.getBoundingClientRect(), l = list.getBoundingClientRect(), seen = r && r.bottom > l.top && r.top < l.bottom, m = seen ? mid(c) : { x: at.x, y: at.y + 60, w: at.w * .8 }; glide(n, at, { x: m.x, y: m.y, z: m.w / at.w, o: seen ? 1 : 0 }, 220, () => {}); };
    const insert = (k, i, n, at, from) => { const was = bay[i]; bay[i] = k; swap = 0; see = k; if (from != null && from !== i) { bay[from] = was; fill(from, was); } else if (was && was !== k) { const g = ghost(was, 120), m = over(i); home(g, { x: m.x, y: m.y, z: 1, w: 120 }, was); }
      const b = over(i); glide(n, at, { x: b.x, y: b.y, z: Math.min(1, b.w * .8 / at.w), o: .85 }, 110, () => click(i)); marks(); };
    const fly = (k, i, src) => { const m = mid(src), n = ghost(k, m.w); put(n, m.x, m.y); const b = over(i); swap = 0; const was = bay[i]; bay[i] = k; if (was) { const g = ghost(was, 120); home(g, { x: b.x, y: b.y, z: 1, w: 120 }, was); } Q.tick('lift'); glide(n, { x: m.x, y: m.y, z: 1 }, { x: b.x, y: b.y, z: Math.min(1, b.w * .8 / m.w), arc: 46 }, 260, () => click(i)); marks(); };
    const eject = i => { const k = bay[i], m = over(i), n = ghost(k, 120); bay[i] = null; fill(i); all(); Q.tick('out'); home(n, { x: m.x, y: m.y, z: 1, w: 120 }, k); };
    const cardOf = k => [...list.querySelectorAll('.cd')].find(x => x.dataset.k === k) || seeBox.querySelector('.cd');
    const toggle = src => { const i = inBay(see); if (i >= 0) return eject(i); const e = bay.findIndex((k, j) => fits(see, j) && (!k || Z[j] !== 'art')); if (e >= 0) return fly(see, e, src || cardOf(see)); swap = swap ? 0 : 1; all(); };
    let d = null, skip = 0;
    const lift = () => { const m = mid(d.src), w = d.from == null ? m.w : 120; d.on = 1; d.w = w; d.n = ghost(d.k, w); d.n.classList.add('is-held'); d.dx = d.from == null ? (d.x - m.x) : 0; d.dy = d.from == null ? (d.y - m.y) : -10; d.cx = d.px = d.x - d.dx; d.cy = d.y - d.dy; d.r = 0; d.z = 1; d.near = -1; see = d.k; swap = 0; if (d.from != null) { bay[d.from] = null; fill(d.from); Q.tick('out'); } else Q.tick('lift'); if (d.from == null) d.src.classList.add('is-away'); setTimeout(() => { if (slots.isConnected) all(); }, 90); bt.classList.add('is-drag'); [0, 1, 2, 3].forEach(i => sock(i).classList.toggle('is-no', !fits(d.k, i))); d.m = [0, 1, 2, 3].map(i => mid(sock(i))); /* the sockets do not move while a card is held: measured once, not every frame */ if (navigator.vibrate) navigator.vibrate(8); requestAnimationFrame(follow); };
    const follow = () => { if (!d || !d.on) return; let x = d.x - d.dx, y = d.y - d.dy, z = 1.04, hit = -1; for (let i = 0; i < 4; i++) { const m = d.m[i]; if (fits(d.k, i) && Math.abs(d.x - m.x) < m.w / 2 + 14 && d.y > m.y - m.h / 2 - 34 && d.y < m.y + m.h / 2 + 30) { hit = i; const o = { x: m.x, y: m.y - m.h * .22, w: m.w }; x += (o.x - x) * .8; y += (o.y - y) * .8; z = Math.min(1, o.w * .8 / d.w); } }
      if (hit !== d.near) { d.near = hit; [0, 1, 2, 3].forEach(i => sock(i).classList.toggle('is-near', i === hit)); if (hit >= 0) Q.tick('near'); } const e = still ? 1 : .34, vx = x - d.cx; d.cx += vx * e; d.cy += (y - d.cy) * e; d.z += (z - d.z) * .3; d.r += (Math.max(-13, Math.min(13, vx * .28)) - d.r) * .3; put(d.n, d.cx, d.cy, d.z, still ? 0 : d.r); requestAnimationFrame(follow); };
    const spot = ev => { const b = box(); return [(ev.clientX - b.x) / b.z, (ev.clientY - b.y) / b.z]; };
    const drop = ev => { if (!d) return; const h = d; clearTimeout(h.t); d = null; for (const [k, f] of EV) document.removeEventListener(k, f, k === 'touchmove' ? { passive: false } : undefined); if (!h.on) return; skip = 1; setTimeout(() => { skip = 0; }, 60); bt.classList.remove('is-drag'); bt.querySelectorAll('.is-away').forEach(n => n.classList.remove('is-away')); [0, 1, 2, 3].forEach(i => sock(i).classList.remove('is-near', 'is-no'));
      const at = { x: h.cx, y: h.cy, z: h.z, r: h.r, w: h.w }; if (h.near >= 0 && ev.type !== 'pointercancel') insert(h.k, h.near, h.n, at, h.from == null && inBay(h.k) >= 0 ? (i => (bay[i] = null, i))(inBay(h.k)) : h.from); else { home(h.n, at, h.k); all(); } };
    const move = ev => { if (!d || ev.pointerId !== d.id) return; const [x, y] = spot(ev); d.x = x; d.y = y; if (d.on) return; const a = Math.abs(x - d.x0), b = Math.abs(y - d.y0); if (d.wait) { if (a > 9 && a > b * 1.4) lift(); else if (b > 9) drop(ev); } else if (a + b > 6) lift(); };
    const EV = [['pointermove', move], ['pointerup', ev => { if (d && ev.pointerId === d.id) drop(ev); }], ['pointercancel', ev => { if (d && ev.pointerId === d.id) drop(ev); }], ['touchmove', ev => { if (d && d.on && ev.cancelable) ev.preventDefault(); }]];
    bt.onpointerdown = ev => { if (d || ev.button || !slots.isConnected) return; const src = ev.target.closest('.pk .cd,.pk-slots .act'); if (!src) return; const s = src.closest('.sock'), [x, y] = spot(ev); d = { id: ev.pointerId, k: src.dataset.k, src, from: s ? +s.dataset.i : null, x, y, x0: x, y0: y, wait: ev.pointerType !== 'mouse' && !!src.closest('.pk-list') }; if (d.wait) d.t = setTimeout(() => { if (d && !d.on) lift(); }, 190); for (const [k, f] of EV) document.addEventListener(k, f, k === 'touchmove' ? { passive: false } : undefined); };
    bt.ondragstart = ev => { ev.preventDefault(); }; bt.oncontextmenu = ev => { if (slots.isConnected && ev.target.closest('.cd,.act')) ev.preventDefault(); };
    let tip = null; bt.onpointermove = ev => { if (still || ev.pointerType !== 'mouse' || !slots.isConnected) return; const c = d && d.on ? null : ev.target.closest('.pk .cd'); if (tip && tip !== c) { tip.classList.remove('is-tip'); tip = null; } if (!c) return; const r = c.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width, y = (ev.clientY - r.top) / r.height; tip = c; c.classList.add('is-tip'); c.style.setProperty('--gx', (x * 100).toFixed(1) + '%'); c.style.setProperty('--gy', (y * 100).toFixed(1) + '%'); c.style.setProperty('--ry', ((x - .5) * 15).toFixed(1) + 'deg'); c.style.setProperty('--rx', ((.5 - y) * 12).toFixed(1) + 'deg'); };
    bt.onclick = ev => { if (skip) return; const t = ev.target.closest('button'); if (!t) return; const q2 = t.dataset;
      if (q2.do === 'snd') return sound(t); if (q2.do === 'back') return back(); if (q2.do === 'go') return !left() && done(B.arrange(bay.filter(Boolean)));
      if (q2.tab) { tab = q2.tab; return showList(); }
      if (q2.do === 'in') return toggle(seeBox.querySelector('.cd'));
      if (!q2.k) return; if (swap && t.closest('.sock.z-art')) return fly(see, +t.closest('.sock').dataset.i, cardOf(see));
      const again = see === q2.k && t.closest('.pk-list'); swap = 0; see = q2.k; if (again) return toggle(t); all(); };
    showList(); all(); return { four: () => bay.filter(Boolean) }; };
  return { home, deck, skin, sound, NAMES };
})();

// base/vfx_free/vfx-free-player.js

(function (root) {
  'use strict';
  const DEFS = Object.create(null);
  const listeners = new Set();
  function hash(i, salt) {
    let h = (i | 0) * 374761393 + ((salt | 0) + 1) * 668265263;
    h = (h ^ (h >>> 13)) * 1274126177;
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  function rng(seed) {
    let a = seed >>> 0 || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const PERM = new Uint8Array(512);
  (function () {
    const r = rng(1337), p = [];
    for (let i = 0; i < 256; i++) p.push(i);
    for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = p[i]; p[i] = p[j]; p[j] = t; }
    for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
  })();
  const GX = [1, -1, 1, -1, 1, -1, 0, 0], GY = [1, 1, -1, -1, 0, 0, 1, -1];
  function noise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const g = (ix, iy, dx, dy) => { const h = PERM[(PERM[ix & 255] + iy) & 255] & 7; return GX[h] * dx + GY[h] * dy; };
    const a = g(xi, yi, xf, yf), b = g(xi + 1, yi, xf - 1, yf), c = g(xi, yi + 1, xf, yf - 1), d = g(xi + 1, yi + 1, xf - 1, yf - 1);
    return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 0.7071 + 0.5;
  }
  function fbm(x, y, oct) {
    let s = 0, amp = 0.5, f = 1, n = 0;
    for (let o = 0; o < (oct || 4); o++) { s += amp * noise(x * f, y * f); n += amp; amp *= 0.5; f *= 2.03; }
    return s / n;
  }
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const lerp = (a, b, f) => a + (b - a) * f;
  const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
  const smooth = (a, b, x) => { const f = seg(x, a, b); return f * f * (3 - 2 * f); };
  const ease = {
    outCubic: f => 1 - Math.pow(1 - f, 3), inCubic: f => f * f * f, outQuad: f => 1 - (1 - f) * (1 - f),
    inQuad: f => f * f, outExpo: f => f >= 1 ? 1 : 1 - Math.pow(2, -10 * f), inExpo: f => f <= 0 ? 0 : Math.pow(2, 10 * f - 10),
    inOutSine: f => -(Math.cos(Math.PI * f) - 1) / 2, outBack: f => { const c = 1.9; return 1 + (c + 1) * Math.pow(f - 1, 3) + c * Math.pow(f - 1, 2); },
    bump: (f, p) => f <= 0 || f >= 1 ? 0 : f < p ? f / p : (1 - f) / (1 - p),
  };
  function hexRgb(c) {
    if (Array.isArray(c)) return c;
    let s = String(c).replace('#', '');
    if (s.length === 3) s = s.split('').map(ch => ch + ch).join('');
    const n = parseInt(s, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mix(c1, c2, f) {
    const a = hexRgb(c1), b = hexRgb(c2);
    return [Math.round(lerp(a[0], b[0], f)), Math.round(lerp(a[1], b[1], f)), Math.round(lerp(a[2], b[2], f))];
  }
  function ramp(stops, f) {
    f = clamp(f, 0, 1);
    for (let i = 1; i < stops.length; i++) if (f <= stops[i][0]) {
      const [p0, c0] = stops[i - 1], [p1, c1] = stops[i];
      return mix(c0, c1, (f - p0) / Math.max(1e-6, p1 - p0));
    }
    return hexRgb(stops[stops.length - 1][1]);
  }
  const rgba = (c, a) => { const v = hexRgb(c); return `rgba(${v[0]},${v[1]},${v[2]},${clamp(a, 0, 1)})`; };
  const doc = root.document;
  const mkCanvas = (w, h) => { const c = doc.createElement('canvas'); c.width = w; c.height = h; return c; };
  const SPR = 64;
  let glowBase = null;
  const tintCache = new Map();
  function glowShape() {
    if (glowBase) return glowBase;
    const c = mkCanvas(SPR, SPR), x = c.getContext('2d'), gr = x.createRadialGradient(SPR / 2, SPR / 2, 0, SPR / 2, SPR / 2, SPR / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,.75)');
    gr.addColorStop(0.45, 'rgba(255,255,255,.22)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, SPR, SPR);
    return (glowBase = c);
  }
  const PUFF_N = 6, PUFF = 96;
  let puffBase = null;
  function puffShapes() {
    if (puffBase) return puffBase;
    puffBase = [];
    for (let v = 0; v < PUFF_N; v++) {
      const c = mkCanvas(PUFF, PUFF), x = c.getContext('2d'), img = x.createImageData(PUFF, PUFF), d = img.data;
      for (let j = 0; j < PUFF; j++) for (let i = 0; i < PUFF; i++) {
        const dx = (i - PUFF / 2) / (PUFF / 2), dy = (j - PUFF / 2) / (PUFF / 2), r = Math.sqrt(dx * dx + dy * dy);
        const n = fbm(i / 22 + v * 7.3, j / 22 + v * 3.1, 4);
        const edge = 1 - smooth(0.35, 1.0, r + (n - 0.5) * 0.55);
        const a = clamp(edge * (0.55 + n * 0.7), 0, 1);
        const k = (j * PUFF + i) * 4; d[k] = d[k + 1] = d[k + 2] = 255; d[k + 3] = Math.round(a * 255);
      }
      x.putImageData(img, 0, 0); puffBase.push(c);
    }
    return puffBase;
  }
  let billowBase = null;
  function billowShapes() {
    if (billowBase) return billowBase;
    billowBase = [];
    for (let v = 0; v < PUFF_N; v++) {
      const c = mkCanvas(PUFF, PUFF), x = c.getContext('2d'), img = x.createImageData(PUFF, PUFF), d = img.data;
      for (let j = 0; j < PUFF; j++) for (let i = 0; i < PUFF; i++) {
        const dx = (i - PUFF / 2) / (PUFF / 2), dy = (j - PUFF / 2) / (PUFF / 2), r = Math.sqrt(dx * dx + dy * dy);
        const n = fbm(i / 18 + v * 5.7, j / 18 + v * 2.3, 4), n2 = fbm(i / 7 + v, j / 7 - v, 2);
        const edge = 1 - smooth(0.62, 0.8, r + (n - 0.5) * 0.75);
        const lit = clamp(0.84 - dy * 0.24 + (n2 - 0.5) * 0.2, 0.52, 1);
        const k = (j * PUFF + i) * 4, L = Math.round(255 * lit);
        d[k] = d[k + 1] = d[k + 2] = L; d[k + 3] = Math.round(clamp(edge, 0, 1) * 255);
      }
      x.putImageData(img, 0, 0); billowBase.push(c);
    }
    return billowBase;
  }
  let shardBase = null;
  function shardShape() {
    if (shardBase) return shardBase;
    const c = mkCanvas(SPR, SPR), x = c.getContext('2d');
    x.fillStyle = '#fff'; x.beginPath(); x.moveTo(SPR / 2, 2); x.lineTo(SPR * 0.62, SPR / 2); x.lineTo(SPR / 2, SPR - 2); x.lineTo(SPR * 0.38, SPR / 2); x.closePath(); x.fill();
    return (shardBase = c);
  }
  function tinted(kind, idx, color) {
    const v = hexRgb(color), q = v.map(n => Math.min(255, (n >> 4 << 4) + 8));
    const key = kind + idx + ':' + q.join(',');
    let c = tintCache.get(key);
    if (c) return c;
    const src = kind === 'glow' ? glowShape() : kind === 'shard' ? shardShape() : kind === 'billow' ? billowShapes()[idx] : puffShapes()[idx];
    c = mkCanvas(src.width, src.height);
    const x = c.getContext('2d');
    x.drawImage(src, 0, 0);
    if (kind === 'billow') { x.globalCompositeOperation = 'multiply'; x.fillStyle = `rgb(${q[0]},${q[1]},${q[2]})`; x.fillRect(0, 0, c.width, c.height); x.globalCompositeOperation = 'destination-in'; x.drawImage(src, 0, 0); }
    else { x.globalCompositeOperation = 'source-in'; x.fillStyle = `rgb(${q[0]},${q[1]},${q[2]})`; x.fillRect(0, 0, c.width, c.height); }
    if (tintCache.size > 900) { let n = 225; for (const old of tintCache.keys()) { tintCache.delete(old); if (!--n) break; } }
    tintCache.set(key, c);
    return c;
  }
  function glow(g, x, y, r, color, a) {
    if (a <= 0.003 || r <= 0) return;
    g.globalAlpha = clamp(a, 0, 1);
    const s = tinted('glow', 0, color); g.drawImage(s, x - r * 2, y - r * 2, r * 4, r * 4);
    g.globalAlpha = 1;
  }
  function puff(g, x, y, r, rot, color, a, variant) {
    if (a <= 0.003 || r <= 0) return;
    const s = tinted('puff', (variant | 0) % PUFF_N, color);
    g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha = clamp(a, 0, 1); g.drawImage(s, -r, -r, r * 2, r * 2); g.restore();
  }
  function billow(g, x, y, r, rot, color, a, variant) {
    if (a <= 0.003 || r <= 0) return;
    const s = tinted('billow', (variant | 0) % PUFF_N, color);
    g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha = clamp(a, 0, 1); g.drawImage(s, -r, -r, r * 2, r * 2); g.restore();
  }
  function shard(g, x, y, ang, len, w, color, a) {
    if (a <= 0.003) return;
    const s = tinted('shard', 0, color);
    g.save(); g.translate(x, y); g.rotate(ang + Math.PI / 2); g.globalAlpha = clamp(a, 0, 1); g.drawImage(s, -w / 2, -len / 2, w, len); g.restore();
  }
  function streak(g, x0, y0, x1, y1, w, color, a, core) {
    if (a <= 0.003) return;
    g.lineCap = 'round';
    g.strokeStyle = rgba(color, a * 0.28); g.lineWidth = w * 3; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    g.strokeStyle = rgba(color, a); g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    if (core) { g.strokeStyle = rgba(core, a); g.lineWidth = w * 0.4; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
  }
  function polyline(g, pts) { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); }
  function bolt(seed, x0, y0, x1, y1, jag, depth) {
    const r = rng(seed);
    let pts = [[x0, y0], [x1, y1]];
    let amp = Math.hypot(x1 - x0, y1 - y0) * (jag == null ? 0.18 : jag);
    for (let d = 0; d < (depth || 6); d++) {
      const nx = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
        const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1;
        const off = (r() - 0.5) * 2 * amp;
        nx.push([(ax + bx) / 2 - dy / L * off, (ay + by) / 2 + dx / L * off], pts[i]);
      }
      pts = nx; amp *= 0.52;
    }
    return pts;
  }
  function fly(x0, y0, vx, vy, t, k, gy) {
    if (t <= 0) return [x0, y0];
    if (!k) return [x0 + vx * t, y0 + vy * t + 0.5 * (gy || 0) * t * t];
    const e = 1 - Math.exp(-k * t), G = gy || 0;
    return [x0 + vx * e / k, y0 + G * t / k + (vy - G / k) * e / k];
  }
  const kit = {
    hash, rng, noise, fbm, clamp, lerp, seg, smooth, ease, hexRgb, mix, ramp, rgba,
    glow, puff, billow, shard, streak, polyline, bolt, fly, TAU: Math.PI * 2,
    view: [0, 0, 1000, 444],
    ppu: 1,
    mirror: false,
  };
  function register(name, def) {
    if (!def || typeof def.draw !== 'function' || !(def.dur > 0)) throw Error('VFXFree.register(' + name + '): needs { dur, draw }');
    DEFS[name] = Object.assign({ name, anchor: 'center' }, def);
    listeners.forEach(fn => { try { fn(name); } catch (e) { /* listener errors are the host's */ } });
  }
  function warm() { glowShape(); shardShape(); puffShapes(); billowShapes(); }
  const CALM_FPS = 12;
  function create(canvas, opts) {
    opts = opts || {};
    warm();
    const g = canvas.getContext('2d'), backCv = opts.back || null, gb = backCv ? backCv.getContext('2d') : null;
    const live = new Set();
    let raf = 0, idle = 0, view = [0, 0, 1000, 444], backDirty = false;
    const stats = { frames: 0, maxFrameMs: 0, sumFrameMs: 0 };
    let box = null;
    if (root.ResizeObserver) new root.ResizeObserver(() => { box = null; if (live.size) kick(); }).observe(canvas);
    function fit() {
      if (!box || !root.ResizeObserver) box = [canvas.clientWidth, canvas.clientHeight];
      const dpr = Math.min(opts.maxDpr || 2, root.devicePixelRatio || 1);
      const cw = Math.round(box[0] * dpr), ch = Math.round(box[1] * dpr);
      for (const c of backCv ? [canvas, backCv] : [canvas]) if (cw && ch && (c.width !== cw || c.height !== ch)) { c.width = cw; c.height = ch; }
      if (opts.view) view = opts.view() || view;
    }
    function paint(ctx, fn, it, t) {
      const sx = canvas.width / view[2], sy = canvas.height / view[3], sc = it.scale || 1;
      const at = (typeof it.at === 'function' ? it.at() : it.at) || [0, 0];
      ctx.save();
      ctx.setTransform(sx, 0, 0, sy, -view[0] * sx, -view[1] * sy);
      ctx.translate(at[0], at[1]);
      if (it.rot) ctx.rotate(it.rot);
      ctx.scale(it.mirror ? -sc : sc, sc);
      kit.ppu = sx * sc; kit.mirror = !!it.mirror;
      kit.view = [((it.mirror ? at[0] - view[0] - view[2] : view[0] - at[0])) / sc, (view[1] - at[1]) / sc, view[2] / sc, view[3] / sc];
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      try { return fn(ctx, t, kit, it.opts || {}); } finally { ctx.restore(); }
    }
    function drawOne(it) {
      const d = DEFS[it.name];
      if (!d) return false;
      const t = it.t;
      if (t > d.dur) return false;
      if (t < 0) return true;
      const behind = gb && it.opts && it.opts.layer === 'back';   // opts.layer 'back': the whole effect goes behind the actors
      if (d.back || behind) backDirty = true;
      if (d.back) paint(gb || g, d.back, it, t);
      return paint(behind ? gb : g, d.draw, it, t) !== false;
    }
    function wipe(ctx, c) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height); }
    function render(list) {
      fit(); wipe(g, canvas);
      if (gb && backDirty) { wipe(gb, backCv); backDirty = false; }
      const done = [];
      for (const it of list) if (!drawOne(it)) done.push(it);
      return done;
    }
    const isCalm = i => { const c = DEFS[i.name] && DEFS[i.name].calm; return i.paused || (c != null && i.t > c && !(i.opts && i.opts.end != null)); };
    function frame(now) {
      raf = 0; if (idle) { clearTimeout(idle); idle = 0; }
      const t0 = performance.now();
      const list = [];
      for (const inst of Array.from(live)) {
        if (inst.t0 === null) inst.t0 = now - inst.at0 * 1000 / inst.speed;
        if (!inst.paused) inst.t = (now - inst.t0) / 1000 * inst.speed;
        const d = DEFS[inst.name];
        if (!d || inst.t > d.dur) { live.delete(inst); continue; }
        list.push(inst);
      }
      for (const it of render(list)) live.delete(it);
      if (!live.size && list.length) render([]);
      const spent = performance.now() - t0;
      stats.frames++; stats.maxFrameMs = Math.max(stats.maxFrameMs, spent); stats.sumFrameMs += spent;
      if (stats.log) stats.log.push([t0, spent]);
      const moving = Array.from(live).filter(i => !i.paused);
      if (!moving.length || raf) return;
      if (moving.every(isCalm)) idle = setTimeout(kick, 1000 / CALM_FPS); else raf = requestAnimationFrame(frame);
    }
    const kick = () => { if (idle) { clearTimeout(idle); idle = 0; } if (!raf) raf = requestAnimationFrame(frame); };
    return {
      play(name, place) {
        place = place || {};
        if (!DEFS[name]) return null;
        const inst = {
          name, at: place.at || [0, 0], scale: place.scale || 1, mirror: !!place.mirror, rot: place.rot || 0, opts: place.opts,
          speed: place.speed || 1, t0: null, at0: place.t || 0, t: place.t || 0, paused: !!place.paused,
        };
        live.add(inst); kick();
        return {
          seek(t) { inst.t = t; inst.t0 = null; inst.at0 = t; live.add(inst); kick(); },
          pause() { inst.paused = true; },
          resume() { inst.paused = false; inst.t0 = null; inst.at0 = inst.t; kick(); },
          stop() { live.delete(inst); render(Array.from(live)); kick(); },
          end() { inst.opts = Object.assign({}, inst.opts, { end: inst.t }); kick(); },
          get t() { return inst.t; },
          get dur() { return DEFS[name] ? DEFS[name].dur : 0; },
        };
      },
      render(list) { render(list || []); },
      clear() { live.clear(); render([]); kick(); },
      nudge() { if (live.size) kick(); },
      alive: () => live.size,
      names: () => Array.from(live, i => i.name),
      stats,
    };
  }
  function prewarm(names, done) {
    const jobs = [];
    for (const n of (names || Object.keys(DEFS))) {
      const d = DEFS[n]; if (!d) continue;
      const len = d.benchLen || Math.min(d.dur, 2.5);
      for (const o of d.demos || [d.demo]) for (let i = 0; i < 16; i++) jobs.push([n, len * (i + 0.5) / 16, o]);
    }
    const cv = mkCanvas(64, 64), P = create(cv, { view: () => [-300, -300, 600, 600] });
    const ric = root.requestIdleCallback ? fn => root.requestIdleCallback(fn, { timeout: 2000 }) : fn => setTimeout(() => fn({ timeRemaining: () => 4 }), 50);
    const step = dl => {
      while (jobs.length && dl.timeRemaining() > 3) {
        const [n, t, demo] = jobs.shift();
        try { P.render([{ name: n, t, opts: demo }]); } catch (e) { /* a broken effect shows its error when it is played */ }
      }
      if (jobs.length) ric(step); else if (done) done();
    };
    ric(step);
  }
  root.VFXFree = {
    register, create, kit, warm, prewarm,
    has: name => !!DEFS[name],
    def: name => DEFS[name] || null,
    names: () => Object.keys(DEFS),
    onRegister(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
})(typeof window !== 'undefined' ? window : globalThis);

// base/vfx_free/vfx-brush.js

(function (root) {
  'use strict';
  const K = root.VFXFree.kit, { rgba, mix, clamp, lerp, seg, hash, fly, glow, puff, billow, shard, streak, ease, TAU } = K;
  const PAL = {
    sword:  { deep: '#1d4fd6', main: '#54b4ff', lite: '#bfe8ff', core: '#ffffff' },
    archer: { deep: '#0b7a5c', main: '#3fe0a4', lite: '#c4ffe6', core: '#ffffff' },
    mage:   { deep: '#4a22b8', main: '#a478ff', lite: '#e2d2ff', core: '#ffffff' },
    boxer:  { deep: '#a3122e', main: '#ff4f5e', lite: '#ffc7b8', core: '#fffaf2' },
    gunner: { deep: '#9a4a08', main: '#ffb42e', lite: '#ffeaa8', core: '#fffdf2' },
    fire:   { deep: '#a51c08', main: '#ff7a1e', lite: '#ffd27a', core: '#fff8e0' },
    ice:    { deep: '#1f6fb0', main: '#7fdcff', lite: '#dcf8ff', core: '#ffffff' },
    thunder:{ deep: '#5a2be0', main: '#b98cff', lite: '#fff3a0', core: '#ffffff' },
    heal:   { deep: '#0f8f4a', main: '#5fe88a', lite: '#d4ffdc', core: '#ffffff' },
    shield: { deep: '#1b62b8', main: '#6fd0ff', lite: '#dff6ff', core: '#ffffff' },
    power:  { deep: '#c4480a', main: '#ffc23a', lite: '#fff0b0', core: '#ffffff' },
    foe:    { deep: '#a8240c', main: '#ff7d4a', lite: '#ffd9b8', core: '#ffffff' },
  };
  const pal = (o, d) => (o && o.pal && (PAL[o.pal] || o.pal)) || PAL[d];
  function crescent(g, p, o) {
    const head = clamp(o.head == null ? 1 : o.head, 0, 1), tail = clamp(o.tail || 0, 0, 1), a = o.a == null ? 1 : o.a, thin = o.thin == null ? 1 : o.thin;
    if (head - tail < 0.02 || a <= 0.01 || thin <= 0.01) return;
    let { a0, a1 } = o; const R = o.R, W = (o.w || 24) * thin, seed = o.seed || 1;
    g.save();
    g.translate(o.x || 0, o.y || 0); if (o.rot) g.rotate(o.rot); g.scale(1, o.sq || 1);
    if (a1 < a0) { g.scale(1, -1); a0 = -a0; a1 = -a1; }
    const A = u => a0 + (a1 - a0) * u, N = 26, peak = o.peak || 0.72;
    const prof = s => s < peak ? Math.pow(s / peak, 1.25) : Math.pow(Math.max(0, 1 - (s - peak) / (1 - peak)), 0.62);
    const band = (from, to) => {
      g.beginPath();
      for (let i = 0; i <= N; i++) { const s = i / N, q = A(lerp(tail, head, s)), r = R - W * prof(s) * from; i ? g.lineTo(Math.cos(q) * r, Math.sin(q) * r) : g.moveTo(Math.cos(q) * r, Math.sin(q) * r); }
      for (let i = N; i >= 0; i--) { const s = i / N, q = A(lerp(tail, head, s)), r = R - W * prof(s) * to; g.lineTo(Math.cos(q) * r, Math.sin(q) * r); }
      g.closePath();
    };
    const fill = (c, al, lo) => {
      if (!g.createConicGradient) return rgba(c, al * a * 0.8);
      const t0 = A(tail), span = (A(head) - t0) / TAU, gr = g.createConicGradient(t0 - 0.02, 0, 0);
      gr.addColorStop(0, rgba(c, al * a * (lo || 0))); gr.addColorStop(clamp(span * 0.55, 0, 1), rgba(c, al * a * 0.85)); gr.addColorStop(clamp(span + 0.01, 0, 1), rgba(c, al * a)); gr.addColorStop(1, rgba(c, 0));
      return gr;
    };
    g.globalCompositeOperation = 'lighter';
    band(-0.35, 1.5); g.fillStyle = fill(p.deep, 0.5); g.fill();
    g.globalCompositeOperation = 'source-over';
    band(0, 1); g.fillStyle = fill(p.main, 0.95, 0.1); g.fill();
    band(0, 0.62); g.fillStyle = fill(p.lite, 0.95, 0.05); g.fill();
    g.globalCompositeOperation = 'lighter';
    band(0.02, 0.32); g.fillStyle = fill(p.core, 1, 0.1); g.fill();
    const nb = o.bris == null ? 7 : o.bris; g.lineCap = 'round';
    for (let i = 0; i < nb; i++) {
      const s0 = hash(i, seed + 1) * 0.6, s1 = Math.min(1, s0 + 0.2 + hash(i, seed + 2) * 0.35), r = R + W * (0.18 - hash(i, seed + 3) * 1.35);
      g.strokeStyle = rgba(i % 3 ? p.lite : p.core, a * (0.3 + 0.5 * hash(i, seed + 4)) * Math.min(1, thin * 1.6)); g.lineWidth = 0.7 + hash(i, seed + 5) * 1.5;
      g.beginPath(); g.arc(0, 0, r, A(lerp(tail, head, s0)), A(lerp(tail, head, s1))); g.stroke();
    }
    g.restore();
  }
  function swing(t, tin, hold, out) {
    const f = seg(t, 0, tin), o = seg(t, tin + hold, tin + hold + out);
    return { head: ease.outQuad(f), tail: 0.55 * ease.inQuad(o) + 0.12 * f, thin: 1 - ease.inQuad(o) * 0.96, a: 1 - Math.pow(o, 3) };
  }
  function cut(g, p, x, y, ang, len, w, a, f0, f1) {
    if (a <= 0.01 || w <= 0.05) return;
    f0 = f0 || 0; f1 = f1 == null ? 1 : f1;
    g.save(); g.translate(x, y); g.rotate(ang); g.globalCompositeOperation = 'lighter';
    const x0 = lerp(-len / 2, len / 2, f0), x1 = lerp(-len / 2, len / 2, f1), m = (x0 + x1) / 2;
    const lens = (ww, c, al) => { g.fillStyle = rgba(c, al * a); g.beginPath(); g.moveTo(x0, 0); g.quadraticCurveTo(m, -ww * 2, x1, 0); g.quadraticCurveTo(m, ww * 2, x0, 0); g.fill(); };
    lens(w * 3, p.deep, 0.35); lens(w * 1.5, p.main, 0.75); lens(w * 0.6, p.core, 1);
    g.restore();
  }
  function burst(g, p, x, y, r, o) {
    o = o || {}; const a = o.a == null ? 1 : o.a; if (a <= 0.01 || r <= 0.5) return;
    const n = o.n || 11, seed = o.seed || 1, inner = o.inner || 0.46, sq = o.sq || 1;
    const path = (R, k2) => {
      g.beginPath();
      for (let i = 0; i < n * 2; i++) {
        const q = (o.rot || 0) + i * Math.PI / n + (hash(i, seed) - 0.5) * 0.16, tip = i % 2 === 0, rr = R * (tip ? 0.72 + 0.42 * hash(i, seed + 1) : inner * (0.85 + 0.3 * hash(i, seed + 2)) * k2);
        const X = Math.cos(q) * rr, Y = Math.sin(q) * rr * sq; i ? g.lineTo(X, Y) : g.moveTo(X, Y);
      }
      g.closePath();
    };
    g.save(); g.translate(x, y);
    g.globalCompositeOperation = 'source-over';
    path(r * 1.12, 1.15); g.fillStyle = rgba(p.deep, 0.8 * a); g.fill();
    path(r * 0.94, 1); g.fillStyle = rgba(p.main, a); g.fill();
    path(r * 0.68, 0.95); g.fillStyle = rgba(p.lite, a); g.fill();
    path(r * 0.44, 0.9); g.fillStyle = rgba(p.core, a); g.fill();
    g.restore();
  }
  function ring(g, c, x, y, r, o) {
    o = o || {}; const a = o.a == null ? 1 : o.a, w = o.w == null ? r * 0.16 : o.w; if (a <= 0.01 || r <= 0.5) return;
    g.save(); g.translate(x, y); if (o.rot) g.rotate(o.rot); g.scale(1, o.sq || 1);
    g.globalCompositeOperation = o.op || 'lighter';
    const s = o.side || 0, dx = -Math.cos(s) * w * 0.42, dy = -Math.sin(s) * w * 0.42, ri = Math.max(0.1, r - w * 0.55);
    g.fillStyle = rgba(c, a * 0.28); g.beginPath(); g.arc(0, 0, r + w * 0.35, 0, TAU); g.arc(dx, dy, Math.max(0.1, r - w * 1.25), 0, TAU, true); g.fill();
    g.fillStyle = rgba(c, a); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.arc(dx, dy, ri, 0, TAU, true); g.fill();
    g.restore();
  }
  function dashRing(g, c, x, y, r, o) {
    o = o || {}; const a = o.a == null ? 1 : o.a; if (a <= 0.01) return; const n = o.n || 7;
    g.save(); g.translate(x, y); if (o.rot) g.rotate(o.rot); g.scale(1, o.sq || 1); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const q = i * TAU / n + (hash(i, o.seed || 1) - 0.5) * 0.7, L = 0.12 + hash(i, (o.seed || 1) + 1) * 0.42;
      g.strokeStyle = rgba(c, a * (0.4 + 0.6 * hash(i, 9))); g.lineWidth = (o.w || 3) * (0.5 + hash(i, 10)); g.beginPath(); g.arc(0, 0, r * (0.95 + 0.1 * hash(i, 11)), q, q + L); g.stroke();
    }
    g.restore();
  }
  function cone(g, c, x, y, ang, len, half, a, r0) {
    if (a <= 0.01 || len <= 1) return;
    g.save(); g.translate(x, y); g.rotate(ang); g.globalCompositeOperation = 'lighter';
    const gr = g.createRadialGradient(0, 0, r0 || 0, 0, 0, len); gr.addColorStop(0, rgba(c, a)); gr.addColorStop(0.45, rgba(c, a * 0.45)); gr.addColorStop(1, rgba(c, 0));
    g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, len, -half, half); g.closePath(); g.fill(); g.restore();
  }
  function spike(g, c, x, y, ang, len, w, a) {
    if (a <= 0.01 || len <= 0.5) return;
    const ca = Math.cos(ang), sa = Math.sin(ang); g.fillStyle = rgba(c, a);
    g.beginPath(); g.moveTo(x - sa * w / 2, y + ca * w / 2); g.lineTo(x + ca * len, y + sa * len); g.lineTo(x + sa * w / 2, y - ca * w / 2); g.lineTo(x - ca * w * 0.6, y - sa * w * 0.6); g.closePath(); g.fill();
  }
  function spikes(g, p, x, y, f, o) {
    if (f <= 0 || f >= 1) return;
    const n = o.n || 10, sd = o.seed || 1, e = ease.outExpo(f), fade = 1 - ease.inQuad(f);
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) {
      const spread = o.spread == null ? TAU : o.spread, q = (o.ang || 0) + (spread >= TAU ? i * TAU / n + (hash(i, sd) - 0.5) * 0.5 : (hash(i, sd) - 0.5) * spread);
      const L = o.r1 * (0.5 + 0.6 * hash(i, sd + 1)), base = lerp(o.r0 || 8, L * 0.86, e * (0.35 + 0.6 * f)), tip = lerp(o.r0 || 8, L, e), w = (o.w || 7) * (0.6 + 0.8 * hash(i, sd + 2)) * (1 - f * 0.75);
      spike(g, p.main, x + Math.cos(q) * base, y + Math.sin(q) * base, q, tip - base, w * 1.7, 0.55 * fade);
      spike(g, i % 2 ? p.core : p.lite, x + Math.cos(q) * base, y + Math.sin(q) * base, q, (tip - base) * 0.9, w * 0.7, fade);
    }
  }
  function spray(g, p, t, o) {
    const n = o.n || 12, sd = o.seed || 1, sp = o.sp || [120, 320], lf = o.life || [0.3, 0.6], sz = o.size || [1.4, 3], drag = o.drag == null ? 3 : o.drag, G = o.grav == null ? 500 : o.grav, kind = o.kind || 'spark';
    const spread = o.spread == null ? TAU : o.spread, solid = kind === 'chip' || kind === 'drop' || kind === 'leaf';
    g.globalCompositeOperation = solid ? 'source-over' : 'lighter';
    for (let i = 0; i < n; i++) {
      const age = t - hash(i, sd + 9) * (o.over || 0.02), life = lerp(lf[0], lf[1], hash(i, sd));
      if (age <= 0 || age >= life) continue;
      const f = age / life, q = (o.ang || 0) + (hash(i, sd + 1) - 0.5) * spread, v = lerp(sp[0], sp[1], hash(i, sd + 2)), s = lerp(sz[0], sz[1], hash(i, sd + 3));
      const x0 = (o.x || 0) + (hash(i, sd + 4) - 0.5) * (o.jit ? o.jit[0] : 0), y0 = (o.y || 0) + (hash(i, sd + 5) - 0.5) * (o.jit ? o.jit[1] : 0), vx = Math.cos(q) * v, vy = Math.sin(q) * v;
      const [x, y] = fly(x0, y0, vx, vy, age, drag, G), al = Math.min(1, (1 - f) * 1.8) * (o.a == null ? 1 : o.a), c = i % 3 === 0 ? p.lite : p.main;
      if (o.floor != null && y > o.floor) continue;
      if (kind === 'spark') { const [x1, y1] = fly(x0, y0, vx, vy, Math.max(0, age - 0.028), drag, G); streak(g, x1, y1, x, y, s * (1 - f * 0.5), c, al, f < 0.5 ? p.core : null); }
      else if (kind === 'glow') { const sway = o.sway ? Math.sin(age * 5 + i * 1.9) * o.sway : 0; glow(g, x + sway, y, s * 1.6, c, al * 0.8 * Math.min(1, age * 14)); glow(g, x + sway, y, s * 0.6, p.core, al * Math.min(1, age * 14)); }
      else if (kind === 'plus') { const sway = Math.sin(age * 4 + i) * (o.sway || 6), z = s * (1 - f * 0.3); g.strokeStyle = rgba(c, al * Math.min(1, age * 10)); g.lineWidth = z * 0.62; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + sway - z, y); g.lineTo(x + sway + z, y); g.moveTo(x + sway, y - z); g.lineTo(x + sway, y + z); g.stroke(); }
      else if (kind === 'leaf') leaf(g, x + Math.sin(age * 7 + i) * (o.sway || 5), y, s, q + age * (4 + 6 * hash(i, sd + 6)) * (i % 2 ? 1 : -1), i % 3 ? p.main : p.lite, al, Math.cos(age * 9 + i));
      else if (kind === 'drop') { shard(g, x, y, Math.atan2(vy + G * age, vx), s * 3, s * 1.5, i % 2 ? p.lite : p.main, al * 0.95); }
      else chip(g, x, y, s, hash(i, sd + 6) * TAU + age * 12 * (hash(i, sd + 7) - 0.5), i, o.dark ? (i % 3 ? o.dark : p.main) : i % 3 ? p.main : p.lite, al);
    }
    g.globalCompositeOperation = 'lighter';
  }
  function chip(g, x, y, s, rot, i, c, a) {
    if (a <= 0.01) return; g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha = clamp(a, 0, 1);
    const w = s * (0.8 + hash(i, 51) * 0.6), h = s * (1.2 + hash(i, 52) * 1.1);
    g.fillStyle = rgba(mix(c, '#0a1020', 0.35), 1); g.beginPath(); g.moveTo(-w, h * 0.5); g.lineTo(-w * 0.2, -h); g.lineTo(w, h * 0.35); g.closePath(); g.fill();
    g.fillStyle = rgba(c, 1); g.beginPath(); g.moveTo(-w, h * 0.5); g.lineTo(-w * 0.2, -h); g.lineTo(w * 0.1, h * 0.42); g.closePath(); g.fill();
    g.restore();
  }
  function leaf(g, x, y, s, rot, c, a, flip) {
    if (a <= 0.01) return; g.save(); g.translate(x, y); g.rotate(rot); g.scale(1, 0.25 + 0.75 * Math.abs(flip == null ? 1 : flip)); g.globalAlpha = clamp(a, 0, 1);
    g.fillStyle = rgba(flip < 0 ? mix(c, '#06301f', 0.25) : c, 1); g.beginPath(); g.moveTo(-s * 1.7, 0); g.quadraticCurveTo(-s * 0.2, -s * 1.15, s * 1.7, 0); g.quadraticCurveTo(-s * 0.2, s * 1.15, -s * 1.7, 0); g.fill();
    g.restore();
  }
  function star4(g, x, y, r, c, a, rot, slim) {
    if (a <= 0.01 || r <= 0.3) return; const k = slim || 0.12;
    g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.fillStyle = rgba(c, a); g.beginPath();
    for (let i = 0; i < 4; i++) { const q = i * Math.PI / 2, m = q + Math.PI / 4, L = i % 2 ? r * 0.72 : r; i ? g.lineTo(Math.cos(q) * L, Math.sin(q) * L) : g.moveTo(Math.cos(q) * L, Math.sin(q) * L); g.lineTo(Math.cos(m) * r * k, Math.sin(m) * r * k); }
    g.closePath(); g.fill(); g.restore();
  }
  function dust(g, x, y, f, o) {
    if (f <= 0 || f >= 1) return; o = o || {}; const n = o.n || 12, r = o.r || 70, sd = o.seed || 1;
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < n; i++) {
      const side = o.dir ? o.dir : i % 2 ? 1 : -1, reach = r * (0.25 + 0.85 * hash(i, sd)), e = ease.outCubic(f), sz = (o.size || 13) * (0.6 + 0.8 * hash(i, sd + 1)) * lerp(0.6, 1.5, e);
      billow(g, x + side * reach * e, y - sz * 0.45 - hash(i, sd + 2) * 16 * e, sz, (hash(i, sd + 3) - 0.5) * 1.2, i % 3 ? (o.c || '#8d9bb0') : (o.c2 || '#b8c4d4'), (o.a || 0.62) * Math.min(1, (1 - f) * 1.7), i);
    }
    g.globalCompositeOperation = 'lighter';
  }
  function crack(g, pts, f, w, c, a, sy) {
    const n = pts.length - 1, e = clamp(f, 0, 1) * n; if (e <= 0.05 || a <= 0.01) return; sy = sy || 1;
    const L = [], R = [];
    for (let i = 0; i <= Math.ceil(e); i++) {
      const k = Math.min(1, e - (i - 1)), A = pts[Math.max(0, i - 1)], B = pts[i], x = i ? lerp(A[0], B[0], k) : B[0], y = (i ? lerp(A[1], B[1], k) : B[1]) * sy;
      const C = pts[Math.min(n, i + 1)], D = pts[Math.max(0, i - 1)], dx = C[0] - D[0], dy = (C[1] - D[1]) * sy, m = Math.hypot(dx, dy) || 1, ww = w * (1 - i / (e + 0.001)) * 0.5 + 0.15;
      L.push([x - dy / m * ww, y + dx / m * ww]); R.push([x + dy / m * ww, y - dx / m * ww]);
    }
    g.fillStyle = rgba(c, a); g.beginPath(); L.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); for (let i = R.length - 1; i >= 0; i--) g.lineTo(R[i][0], R[i][1]); g.closePath(); g.fill();
  }
  function pool(g, x, y, r, c, a, sq) { if (a <= 0.01) return; g.save(); g.translate(x, y); g.scale(1, sq || 0.24); g.globalCompositeOperation = 'lighter'; glow(g, 0, 0, r, c, a); g.restore(); }
  function hexPath(g, x, y, r, rot) { for (let i = 0; i < 6; i++) { const q = (rot || 0) + i * Math.PI / 3; i ? g.lineTo(x + Math.cos(q) * r, y + Math.sin(q) * r) : g.moveTo(x + Math.cos(q) * r, y + Math.sin(q) * r); } g.closePath(); }
  const SIGNS = [[[0, -1, 0, 1], [-0.6, -0.4, 0.6, -0.4]], [[-0.6, 1, 0, -1, 0.6, 1], [-0.3, 0.3, 0.3, 0.3]], [[-0.6, -1, 0.6, 0, -0.6, 1]], [[0, -1, 0.65, -0.2, 0, 0.6, -0.65, -0.2, 0, -1], [0, 0.6, 0, 1]], [[-0.4, -1, -0.4, 1], [0.4, -1, 0.4, 1], [-0.4, 0, 0.4, 0]], [[-0.6, -0.7, 0, 0, 0.6, -0.7], [0, 0, 0, 1]],
    [[-0.6, 1, 0.6, -1], [-0.6, -0.4, 0, 0]], [[-0.5, -1, 0.5, -0.5, -0.5, 0, 0.5, 0.5, -0.5, 1]], [[0, -1, 0, 0.2], [-0.6, 0.2, 0.6, 0.2, 0, 1, -0.6, 0.2]], [[-0.6, 0, 0.6, 0], [0, -0.8, 0, -0.4], [0, 0.4, 0, 0.8]], [[-0.6, -1, -0.6, 0.4, 0, 1, 0.6, 0.4, 0.6, -1]], [[-0.6, -0.6, 0.6, 0.6], [0.6, -0.6, -0.6, 0.6], [0, -1, 0, -0.3]]];
  function sign(g, i, x, y, s, rot, c, a, lw) {
    if (a <= 0.01) return; g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.scale(s, s); g.strokeStyle = rgba(c, a); g.lineWidth = (lw || 1.6) / s; g.lineCap = g.lineJoin = 'round'; g.beginPath();
    for (const q of SIGNS[i % SIGNS.length]) for (let j = 0; j < q.length; j += 2) j ? g.lineTo(q[j], q[j + 1]) : g.moveTo(q[j], q[j + 1]);
    g.stroke(); g.restore();
  }

  Object.assign(K, { PAL, pal, crescent, swing, cut, burst, ring, dashRing, cone, spike, spikes, spray, chip, leaf, star4, dust, crack, pool, hexPath, sign });
})(typeof window !== 'undefined' ? window : globalThis);

// base/vfx_free/fx/fire_burst.js

(() => {
VFXFree.register('fire_burst', {
  dur: 1.7,
  hitAt: 0.16,
  anchor: 'center',
  back(g, t, k, o) { if (o.clear && t > 0.3) paint(g, t, k, o, true); },
  draw(g, t, k, o) { paint(g, t, k, o, false); },
});
function paint(g, t, k, o, rear) {
  const { hash, fly, glow, puff, streak, shard, ramp, seg, ease, lerp, TAU } = k;
  const T0 = 0.16;
  const FLOOR = 62;
  const FIRE = [[0, '#fffbe8'], [0.12, '#ffe38a'], [0.32, '#ff9a2a'], [0.6, '#d8401a'], [0.85, '#5a1408'], [1, '#200604']];
  const te = t - T0;
  const C = [];
  for (let i = 0; i < 30; i++) {
    const born = T0 + 0.12 + hash(i, 1) * 0.32, age = t - born, life = 0.95 + hash(i, 2) * 0.5;
    if (age <= 0 || age > life) continue;
    const f = age / life, a = hash(i, 3) * TAU, sp = 50 + hash(i, 4) * 80;
    const [x, y] = fly(Math.cos(a) * 30, Math.sin(a) * 22, Math.cos(a) * sp, Math.sin(a) * sp * 0.6 - 50, age, 1.6, -130);
    const r = lerp(26, 70, ease.outCubic(f)) * (0.7 + hash(i, 5) * 0.6);
    C.push([2 + f, x, y, r, (hash(i, 6) - 0.5) * 0.6, k.ramp([[0, '#b0501e'], [0.25, '#5a4038'], [1, '#4a4650']], f), 0.9 * ease.bump(f, 0.12) * (1 - f * 0.4), i]);
  }
  g.globalCompositeOperation = 'lighter';
  if (t < T0 + 0.02) {
    const f = seg(t, 0, T0);
    for (let i = 0; i < 22; i++) {
      const a = hash(i, 11) * TAU, d0 = 120 + hash(i, 12) * 90, lag = hash(i, 13) * 0.4;
      const ff = ease.inCubic(Math.max(0, (f - lag) / (1 - lag)));
      const d = lerp(d0, 6, ff), d2 = lerp(d0, 6, Math.max(0, ff - 0.18));
      streak(g, Math.cos(a) * d, Math.sin(a) * d, Math.cos(a) * d2, Math.sin(a) * d2, 2.2, '#ff8a2a', 0.2 + ff * 0.8, '#fff2c0');
    }
    glow(g, 0, 0, 12 + f * 34, '#ff9a30', 0.6 + f * 0.4);
    for (let i = 0; i < 8; i++) puff(g, Math.cos(i * 0.8 + t * 9) * 14 * (1 - f), Math.sin(i * 0.8 + t * 9) * 14 * (1 - f), 10 + f * 8, t * 6 + i, '#ff7a20', 0.35 * f, i);
    glow(g, 0, 0, 5 + f * 10, '#fffbe8', f);
  }
  if (te < 0) return;
  const thin = rear ? seg(te, 0.14, 0.4) : o.clear ? 1 - 0.92 * seg(te, 0.2, 0.46) : 1;
  if (!rear) {
  const fl = 1 - seg(te, 0, 0.16);
  glow(g, 0, 0, 160 * (0.6 + 0.4 * seg(te, 0, 0.05)), '#ff8a30', fl * 0.7);
  glow(g, 0, 0, 44, '#fffbe8', fl * fl);
  const sr = seg(te, 0, 0.42), R = 30 + 230 * ease.outExpo(sr);
  if (sr < 1) {
    const a = (1 - sr) * (1 - sr);
    g.lineWidth = 3 + 14 * (1 - sr); g.strokeStyle = k.rgba('#ffcf7a', 0.55 * a);
    g.beginPath(); g.arc(0, 0, R, 0, TAU); g.stroke();
    g.lineWidth = 2; g.strokeStyle = k.rgba('#fff4d0', 0.8 * a);
    g.beginPath(); g.arc(0, 0, R * 0.97, 0, TAU); g.stroke();
  }
  const gr = seg(te, 0.03, 0.6);
  if (gr < 1) {
    const RR = 40 + 260 * ease.outCubic(gr), a = 1 - gr;
    g.lineWidth = 4 * (1 - gr) + 1.5; g.strokeStyle = k.rgba('#ff8a30', 0.7 * a);
    g.beginPath(); g.ellipse(0, FLOOR, RR, RR * 0.16, 0, 0, TAU); g.stroke();
  }
  const sc = seg(te, 0.05, 1.5);
  if (sc < 1) { g.save(); g.scale(1, 0.2); glow(g, 0, FLOOR * 5, 90, '#ff5a1a', 0.55 * (1 - sc)); g.restore(); }
  }
  for (let i = 0; i < 22; i++) {
    const born = 0.06 + hash(i, 91) * 0.22, age = te - born, life = 0.5 + hash(i, 92) * 0.35;
    if (age <= 0 || age > life) continue;
    const f = age / life, x0 = (hash(i, 93) - 0.5) * 40;
    const [x, y] = fly(x0, 0, (hash(i, 94) - 0.5) * 60, -(220 + hash(i, 95) * 200), age, 3.5, -40);
    C.push([f, x, y, (20 + hash(i, 96) * 16) * lerp(0.8, 1.5, f), (hash(i, 97) - 0.5) * 0.5, ramp(FIRE, 0.15 + f * 0.8), f < 0.75 ? 1 : (1 - f) * 4, i + 3]);
  }
  for (let i = 0; i < 80; i++) {
    const born = hash(i, 21) * 0.12, age = te - born, life = 0.45 + hash(i, 22) * 0.55;
    if (age <= 0 || age > life) continue;
    const f = age / life, a = hash(i, 23) * TAU, sp = 160 + hash(i, 24) * 260;
    const [x, y] = fly(0, 0, Math.cos(a) * sp, Math.sin(a) * sp * 0.82, age, 5.5, -170);
    const r = (16 + hash(i, 25) * 20) * lerp(0.7, 1.8, ease.outCubic(f));
    const c = ramp(FIRE, Math.min(0.92, 0.08 + f * 1.0 + hash(i, 26) * 0.15));
    C.push([f, x, y, r, (hash(i, 27) - 0.5) * 0.5, c, f < 0.7 ? 1 : (1 - f) / 0.3, i]);
  }
  C.sort((p, q) => q[0] - p[0]);
  g.globalCompositeOperation = 'source-over';
  if (thin > 0.02) for (const [, x, y, r, rot, c, al, v] of C) k.billow(g, x, y, r, rot, c, al * thin, v);
  if (rear) return;
  g.globalCompositeOperation = 'lighter';
  for (const [f, x, y, r, , c] of C) if (f < 0.5) glow(g, x, y, r * 0.75, c, 0.32 * thin * (1 - f / 0.5));
  glow(g, 0, -seg(te, 0, 0.5) * 18, 40 * (1 - seg(te, 0.1, 0.5)), '#ffc060', 0.5 * (1 - seg(te, 0.05, 0.45)));
  for (let i = 0; i < 18; i++) {
    const x0 = (hash(i, 31) - 0.5) * 220, born = 0.05 + hash(i, 32) * 0.35, age = te - born, life = 0.35 + hash(i, 33) * 0.4;
    if (age <= 0 || age > life) continue;
    const f = age / life, h = (40 + hash(i, 34) * 60) * (1 - Math.abs(x0) / 260);
    for (let j = 0; j < 4; j++) {
      const u = j / 3, y = FLOOR - h * ease.outQuad(f) * u - 4, wob = Math.sin(age * 18 + i + u * 3) * 5 * u;
      puff(g, x0 + wob, y, (14 - u * 8) * (1 - f * 0.5), i + j, ramp(FIRE, 0.25 + u * 0.35 + f * 0.4), (1 - f) * 0.7, i + j);
    }
  }
  for (let i = 0; i < 64; i++) {
    const born = hash(i, 41) * 0.08, age = te - born, life = 0.35 + hash(i, 42) * 0.6;
    if (age <= 0 || age > life) continue;
    const f = age / life, a = hash(i, 43) * TAU, sp = 380 + hash(i, 44) * 520;
    const vx = Math.cos(a) * sp, vy = Math.sin(a) * sp - 120;
    const p1 = fly(0, 0, vx, vy, age, 3.2, 520), p0 = fly(0, 0, vx, vy, Math.max(0, age - 0.035), 3.2, 520);
    streak(g, p0[0], p0[1], p1[0], p1[1], 1.6 + hash(i, 45) * 1.6, ramp(FIRE, 0.15 + f * 0.6), 1 - f, f < 0.4 ? '#fffbe8' : null);
  }
  g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 14; i++) {
    const age = te - 0.1, life = 0.7 + hash(i, 52) * 0.4;
    if (age <= 0 || age > life) continue;
    const a = -Math.PI / 2 + (hash(i, 53) - 0.5) * 2.6, sp = 260 + hash(i, 54) * 260;
    const [x, y] = fly(Math.cos(a) * 40, Math.sin(a) * 40, Math.cos(a) * sp, Math.sin(a) * sp, age, 1.4, 900);
    if (y > FLOOR) continue;
    shard(g, x, y, age * 14 * (hash(i, 55) - 0.5), 9 + hash(i, 56) * 8, 6, '#2a1a14', 1 - age / life);
  }
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 26; i++) {
    const born = 0.25 + hash(i, 61) * 0.5, age = te - born, life = 0.6 + hash(i, 62) * 0.6;
    if (age <= 0 || age > life) continue;
    const f = age / life, x = (hash(i, 63) - 0.5) * 200 + Math.sin(age * 5 + i) * 10, y = (hash(i, 64) - 0.3) * 80 - age * (60 + hash(i, 65) * 70);
    glow(g, x, y, 2.4 + hash(i, 66) * 2, '#ff9a3a', ease.bump(f, 0.2) * 0.9);
  }
}
})();

// base/vfx_free/fx/ice_spike.js

(function () {
  const K = VFXFree.kit;
  const { hash, bolt } = K;
  function fly(x0, y0, vx, vy, t, k, G) {
    if (t <= 0) return [x0, y0];
    if (!k) return [x0 + vx * t, y0 + vy * t + 0.5 * G * t * t];
    const e = (1 - Math.exp(-k * t)) / k;
    return [x0 + vx * e, y0 + G * t / k + (vy - G / k) * e];
  }
  const T_ERUPT = 0.36;
  const T_CRACK = 0.9;
  const T_SHAT = 1.16;
  const DUR = 2.05;
  const FLAT = 0.24;
  const CR = [];
  function addCr(x, by, ang, L, W, t0, rd, back, see) { CR.push({ x, by, ang, L, W, t0, rd, back, see: see || 1, i: CR.length }); }
  addCr(-128, -10, -0.62, 70, 22, T_ERUPT + 0.10, 0.12, 1);
  addCr(118, -9, 0.55, 82, 24, T_ERUPT + 0.08, 0.12, 1);
  addCr(-62, -12, -0.22, 128, 30, T_ERUPT + 0.04, 0.11, 1);
  addCr(70, -11, 0.26, 120, 30, T_ERUPT + 0.05, 0.11, 1);
  addCr(14, -14, 0.04, 92, 26, T_ERUPT + 0.12, 0.10, 1);
  addCr(4, -2, 0.07, 205, 50, T_ERUPT, 0.12, 0, 0.62);
  addCr(-52, 4, 0.36, 168, 36, T_ERUPT + 0.03, 0.11, 0, 0.7);
  addCr(56, 5, -0.32, 156, 34, T_ERUPT + 0.06, 0.11, 0, 0.7);
  addCr(-104, 8, -0.48, 96, 28, T_ERUPT + 0.07, 0.12, 0);
  addCr(110, 9, 0.52, 88, 26, T_ERUPT + 0.09, 0.12, 0);
  addCr(-168, 12, -0.85, 46, 18, T_ERUPT + 0.13, 0.12, 0);
  addCr(172, 12, 0.8, 52, 18, T_ERUPT + 0.12, 0.12, 0);
  addCr(-26, 14, -0.12, 58, 20, T_ERUPT + 0.15, 0.10, 0);
  addCr(34, 15, 0.2, 48, 18, T_ERUPT + 0.17, 0.10, 0);
  for (const c of CR) {
    c.cracks = [];
    const n = 2 + Math.round(c.L / 60);
    for (let j = 0; j < n; j++) {
      const u0 = c.L * (0.12 + hash(c.i * 7 + j, 301) * 0.6), u1 = u0 + (0.08 + hash(c.i * 7 + j, 302) * 0.3) * c.L;
      const side = hash(c.i * 7 + j, 303) < 0.5 ? -1 : 1;
      const w0 = c.W * 0.5 * (1 - u0 / c.L), w1 = c.W * 0.5 * (1 - Math.min(c.L, Math.max(0, u1)) / c.L);
      c.cracks.push(bolt(c.i * 97 + j * 13 + 5, -side * w0 * 0.85, -u0, side * w1 * 0.9, -Math.max(4, Math.min(c.L * 0.92, u1)), 0.12, 2));
    }
    c.frags = [];
    const nf = 7 + Math.round(c.L / 11);
    c.stub = c.back ? 0 : c.L * (0.14 + hash(c.i, 330) * 0.1);
    for (let j = 0; j < nf; j++) {
      const s = c.i * 61 + j;
      const u = c.stub + (c.L - c.stub) * Math.pow(hash(s, 311), 0.85) * 0.94;
      const halfW = c.W * 0.5 * (1 - u / c.L * 0.9);
      const v = (hash(s, 312) * 2 - 1) * halfW * 0.85;
      const size = Math.max(3, halfW * (0.32 + hash(s, 313) * 0.42));
      const nv = hash(s, 314) < 0.5 ? 3 : 4, verts = [];
      for (let q = 0; q < nv; q++) {
        const a = (q / nv) * Math.PI * 2 + hash(s * 5 + q, 315) * 1.1;
        const r = size * (0.55 + hash(s * 5 + q, 316) * 0.6);
        verts.push([Math.cos(a) * r, Math.sin(a) * r * 1.5]);
      }
      c.frags.push({ u, v, size, verts, s });
    }
  }
  const GCR = [];
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2 + hash(i, 201) * 0.4, R = 120 + hash(i, 202) * 110;
    GCR.push({ pts: bolt(i * 31 + 3, 0, 0, Math.cos(a) * R, Math.sin(a) * R, 0.22, 4), d: hash(i, 203) * 0.12 });
  }

  const ICE_LIT = '#bfeaff', ICE_HI = '#f2fdff', ICE_MID = '#5aa6dc', ICE_DARK = '#1b4f8c', ICE_DEEP = '#0c2346';
  const OUTLINE = 'rgba(6,18,40,0.85)';
  function partial(g, pts, f, sy) {
    const n = pts.length - 1, e = f * n, m = Math.floor(e);
    g.beginPath(); g.moveTo(pts[0][0], pts[0][1] * sy);
    for (let i = 1; i <= m && i <= n; i++) g.lineTo(pts[i][0], pts[i][1] * sy);
    if (m < n) { const a = pts[m], b = pts[m + 1], r = e - m; g.lineTo(a[0] + (b[0] - a[0]) * r, (a[1] + (b[1] - a[1]) * r) * sy); }
  }
  function poly(g, p) { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); }
  function drawCrystal(g, k, c, grow, t, crack, shake, stub, sink) {
    const { L, W } = c;
    const dark = c.back ? 0.55 : 0;
    g.save();
    g.beginPath(); g.rect(-600, -800, 1200, 800 + c.by); g.clip();
    g.translate(c.x + shake, c.by);
    g.rotate(c.ang);
    g.translate(0, (1 - grow) * L);
    if (stub) {
      g.translate(0, sink);
      g.beginPath(); g.moveTo(-W, 20);
      for (let q = 0; q <= 6; q++) g.lineTo(-W / 2 + W * q / 6, -stub + (hash(c.i * 9 + q, 331) - 0.5) * stub * 0.5);
      g.lineTo(W, 20); g.closePath(); g.clip();
    }
    g.globalAlpha = c.see;
    const bl = -W / 2, br = W / 2, sL = [-W * 0.46, -L * 0.62], sR = [W * 0.44, -L * 0.66], tip = [W * 0.05, -L];
    const rt = [W * 0.04, -L * 0.71], rb = [W * 0.07, 6];
    const gr = g.createLinearGradient(0, 8, 0, -L * 0.7);
    gr.addColorStop(0, k.rgba(k.mix(ICE_DEEP, '#000', dark * 0.5), 0.95));
    gr.addColorStop(0.35, k.rgba(k.mix(ICE_MID, ICE_DEEP, dark), 0.9));
    gr.addColorStop(1, k.rgba(k.mix(ICE_LIT, ICE_MID, dark), 0.88));
    g.fillStyle = gr;
    poly(g, [bl, 8, sL[0], sL[1], rt[0], rt[1], rb[0], rb[1]]); g.fill();
    g.fillStyle = k.rgba(k.mix(ICE_DARK, ICE_DEEP, dark), 0.93);
    poly(g, [rb[0], rb[1], rt[0], rt[1], sR[0], sR[1], br, 8]); g.fill();
    g.fillStyle = k.rgba(k.mix(ICE_HI, ICE_MID, dark), 0.95);
    poly(g, [sL[0], sL[1], tip[0], tip[1], rt[0], rt[1]]); g.fill();
    g.fillStyle = k.rgba(k.mix('#6fb4e6', ICE_DARK, dark), 0.95);
    poly(g, [rt[0], rt[1], tip[0], tip[1], sR[0], sR[1]]); g.fill();
    g.strokeStyle = k.rgba(ICE_HI, 0.22 * (1 - dark)); g.lineWidth = Math.max(1, W * 0.05);
    g.beginPath();
    g.moveTo(-W * 0.3, -L * 0.08); g.lineTo(-W * 0.27, -L * 0.55);
    g.moveTo(-W * 0.14, -L * 0.02); g.lineTo(-W * 0.1, -L * 0.62);
    g.stroke();
    g.strokeStyle = OUTLINE; g.lineWidth = 1.6;
    poly(g, [bl, 8, sL[0], sL[1], tip[0], tip[1], sR[0], sR[1], br, 8]); g.stroke();
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'lighter';
    g.strokeStyle = k.rgba(ICE_HI, 0.75 * (1 - dark * 0.6)); g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(bl + 1, 0); g.lineTo(sL[0] + 1, sL[1]); g.lineTo(tip[0], tip[1] + 1.5); g.stroke();
    g.strokeStyle = k.rgba('#9fdcff', 0.4 * (1 - dark * 0.6)); g.lineWidth = 1;
    g.beginPath(); g.moveTo(rb[0], rb[1] - 6); g.lineTo(rt[0], rt[1]); g.lineTo(tip[0], tip[1]); g.stroke();
    const pulse = 0.55 + 0.25 * Math.sin(t * 9 + c.i * 1.7) + crack * 0.6;
    K.glow(g, -W * 0.08, -L * 0.45, W * 0.55, '#4fc4ff', 0.22 * pulse * (1 - dark * 0.5));
    const gl = ((t * 0.9 + c.i * 0.37) % 1);
    if (gl < 0.5 && !c.back) {
      const f = gl / 0.5, px = K.lerp(bl, sL[0], f) + 2, py = K.lerp(-2, sL[1], f);
      K.glow(g, px, py, 4 + W * 0.08, '#ffffff', 0.8 * Math.sin(f * Math.PI));
    }
    const hot = K.seg(crack, 0.8, 1);
    if (hot > 0) K.glow(g, 0, -L * 0.45, W * 0.9, '#dff6ff', 0.35 * hot);
    if (crack > 0) {
      for (const p of c.cracks) {
        partial(g, p, Math.min(1, crack * 1.2), 1);
        g.strokeStyle = k.rgba('#7fd8ff', 0.55 * crack); g.lineWidth = 4; g.stroke();
        g.strokeStyle = k.rgba('#ffffff', crack); g.lineWidth = 1.5; g.stroke();
      }
    }
    g.restore();
  }
  function toWorld(c, v, u) {
    const ca = Math.cos(c.ang), sa = Math.sin(c.ang);
    return [c.x + v * ca + u * sa, c.by + v * sa - u * ca];
  }

  VFXFree.register('ice_spike', {
    dur: DUR,
    hitAt: 0.36,
    anchor: 'ground',
    view: [-280, -290, 560, 350],
    draw(g, t, k) {
      const { glow, puff, shard, seg, ease, lerp, rgba, TAU } = k;
      const te = t - T_ERUPT, ts = t - T_SHAT;
      const fs = ease.outCubic(seg(t, 0, T_ERUPT + 0.15));
      const fade = 1 - seg(t, 1.45, DUR);
      const FR = 40 + 160 * fs;
      if (fade > 0) {
        g.save(); g.scale(1, FLAT);
        g.beginPath();
        for (let i = 0; i <= 40; i++) {
          const a = i / 40 * TAU, r = FR * (0.78 + 0.35 * k.noise(Math.cos(a) * 1.7 + 4, Math.sin(a) * 1.7 + 9));
          const x = Math.cos(a) * r, y = Math.sin(a) * r;
          i ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.closePath();
        g.fillStyle = rgba('#9fd6f2', 0.22 * fade); g.fill();
        g.strokeStyle = rgba('#d8f6ff', 0.18 * fade); g.lineWidth = 1.5 / FLAT * 0.6; g.stroke();
        g.restore();
      }

      g.globalCompositeOperation = 'lighter';
      const charge = seg(t, 0.02, T_ERUPT);
      if (t < T_SHAT + 0.3) {
        g.save(); g.scale(1, FLAT);
        glow(g, 0, 0, 40 + 70 * charge, '#2a8fe0', (0.25 + 0.5 * charge) * (1 - seg(t, T_ERUPT + 0.1, T_SHAT + 0.3) * 0.7));
        glow(g, 0, 0, 18 + 30 * charge, '#bff0ff', 0.6 * charge * (1 - seg(te, 0, 0.3)));
        g.restore();
      }
      if (fade > 0) {
        g.lineCap = 'round'; g.lineJoin = 'round';
        for (const c of GCR) {
          const f = ease.outCubic(seg(t, 0.04 + c.d, T_ERUPT + 0.12 + c.d));
          if (f <= 0) continue;
          partial(g, c.pts, f, FLAT);
          g.strokeStyle = rgba('#3aa8ff', 0.4 * fade); g.lineWidth = 5; g.stroke();
          g.strokeStyle = rgba('#d6f8ff', 0.9 * fade * (0.6 + 0.4 * charge)); g.lineWidth = 1.5; g.stroke();
        }
      }
      for (let i = 0; i < 26; i++) {
        const born = hash(i, 11) * 0.3, age = t - born, life = 0.5 + hash(i, 12) * 0.4;
        if (age <= 0 || age > life) continue;
        const f = age / life, a = hash(i, 13) * TAU, r = 30 + hash(i, 14) * 140;
        const x = Math.cos(a) * r * (1 - f * 0.35), y = Math.sin(a) * r * FLAT - f * (30 + hash(i, 15) * 50);
        glow(g, x, y, 2 + hash(i, 16) * 2, '#bff0ff', ease.bump(f, 0.3) * 0.9);
      }
      g.globalCompositeOperation = 'source-over';
      if (te < 0.05) {
        const f = seg(t, 0.08, T_ERUPT);
        for (let i = 0; i < 14; i++) {
          const x = (hash(i, 21) - 0.5) * 160, z = (hash(i, 22) - 0.5) * 30;
          const hop = Math.abs(Math.sin(t * (28 + hash(i, 23) * 14) + i)) * f * (4 + hash(i, 24) * 6);
          shard(g, x, z - hop - 1, hash(i, 25) * TAU, 5 + hash(i, 26) * 4, 4, '#2b2f3a', 0.9 * f);
        }
      }
      const crack = ease.outQuad(seg(t, T_CRACK, T_SHAT));
      if (ts < 0) {
        for (const c of CR) {
          const r = seg(t, c.t0, c.t0 + c.rd);
          if (r <= 0) continue;
          const grow = ease.outBack(r) * 0.97 + 0.03;
          const shake = crack > 0 ? Math.sin(t * 90 + c.i * 2.3) * 1.6 * crack : 0;
          drawCrystal(g, k, c, Math.min(grow, 1.04), t, crack, shake);
        }
      }
      if (te >= 0) {
        for (let i = 0; i < 18; i++) {
          const age = te - hash(i, 31) * 0.12, life = 0.7 + hash(i, 32) * 0.5;
          if (age <= 0 || age > life) continue;
          const f = age / life, dir = hash(i, 33) < 0.5 ? -1 : 1, sp = 90 + hash(i, 34) * 160;
          const [x, y] = fly(dir * (10 + hash(i, 35) * 60), -4, dir * sp, -40 - hash(i, 36) * 70, age, 2.6, -20);
          puff(g, x, y, (14 + hash(i, 37) * 16) * lerp(0.7, 1.8, ease.outCubic(f)), hash(i, 38) * TAU, '#5a6b80', 0.45 * ease.bump(f, 0.15), i);
        }
        for (let i = 0; i < 22; i++) {
          const age = te - hash(i, 41) * 0.1, life = 0.9;
          if (age <= 0 || age > life) continue;
          const a = -Math.PI / 2 + (hash(i, 42) - 0.5) * 2.4, sp = 220 + hash(i, 43) * 320;
          const [x, y] = fly((hash(i, 44) - 0.5) * 60, -2, Math.cos(a) * sp, Math.sin(a) * sp, age, 1.2, 1100);
          if (y > 4) continue;
          shard(g, x, y, age * 16 * (hash(i, 45) - 0.5) + i, 7 + hash(i, 46) * 9, 5 + hash(i, 47) * 3, '#262a33', 1 - seg(age, 0.5, life));
        }
        g.globalCompositeOperation = 'lighter';
        const fl = 1 - seg(te, 0, 0.25);
        glow(g, 0, -20, 90, '#3fb0ff', 0.6 * fl);
        glow(g, 0, -10, 40, '#eafcff', 0.9 * fl);
        const sr = seg(te, 0, 0.45);
        if (sr < 1) {
          const R = 30 + 210 * ease.outExpo(sr), a = (1 - sr) * (1 - sr);
          g.lineWidth = 2 + 9 * (1 - sr); g.strokeStyle = rgba('#7fd0ff', 0.55 * a);
          g.beginPath(); g.ellipse(0, 0, R, R * FLAT, 0, 0, TAU); g.stroke();
          g.lineWidth = 1.5; g.strokeStyle = rgba('#effcff', 0.8 * a);
          g.beginPath(); g.ellipse(0, 0, R * 0.96, R * 0.96 * FLAT, 0, 0, TAU); g.stroke();
        }
        for (let i = 0; i < 34; i++) {
          const age = te - hash(i, 51) * 0.16, life = 0.45 + hash(i, 52) * 0.4;
          if (age <= 0 || age > life) continue;
          const f = age / life, a = -Math.PI / 2 + (hash(i, 53) - 0.5) * 2.0, sp = 300 + hash(i, 54) * 380;
          const [x, y] = fly((hash(i, 55) - 0.5) * 80, -6, Math.cos(a) * sp, Math.sin(a) * sp, age, 2.2, 900);
          shard(g, x, y, age * 20 * (hash(i, 56) - 0.5) + i, 6 + hash(i, 57) * 8, 3 + hash(i, 58) * 2, '#bfeeff', (1 - f) * 0.95);
        }
      }
      g.globalCompositeOperation = 'source-over';
      if (te > 0) {
        for (let i = 0; i < 16; i++) {
          const born = 0.05 + hash(i, 61) * 0.9, age = te - born, life = 0.9 + hash(i, 62) * 0.5;
          if (age <= 0 || age > life) continue;
          const f = age / life, dir = hash(i, 63) < 0.5 ? -1 : 1;
          const x = dir * (20 + hash(i, 64) * 120 + age * (25 + hash(i, 65) * 30)), y = -6 - hash(i, 66) * 50 - age * 18;
          puff(g, x, y, 22 + 26 * f + hash(i, 67) * 12, hash(i, 68) * TAU + age * 0.6, '#a9d8f0', 0.16 * ease.bump(f, 0.3), i + 3);
        }
      }
      if (ts >= 0) {
        g.globalCompositeOperation = 'lighter';
        const fl = 1 - seg(ts, 0, 0.3);
        glow(g, 0, -95, 150, '#3fa8ff', 0.55 * fl);
        glow(g, 0, -90, 70, '#f2fdff', 0.9 * fl * fl);
        g.globalCompositeOperation = 'source-over';
        const sk = ease.inCubic(seg(ts, 0.25, DUR - T_SHAT - 0.05));
        if (sk < 1) for (const c of CR) if (c.stub) drawCrystal(g, k, c, 1, t, 0, 0, c.stub, sk * (c.stub + 12));
        for (const c of CR) {
          const cx = c.x + Math.sin(c.ang) * c.L * 0.45, cy = c.by - Math.cos(c.ang) * c.L * 0.45;
          for (const fr of c.frags) {
            const s = fr.s, delay = hash(s, 321) * 0.05, age = ts - delay;
            if (age < 0) {
              const [x0, y0] = toWorld(c, fr.v, fr.u);
              drawFrag(g, k, fr, x0, y0, c.ang, fr.v < 0 ? 0 : 1, 1, c.back);
              continue;
            }
            const life = 0.6 + hash(s, 322) * 0.3;
            if (age > life) continue;
            const [x0, y0] = toWorld(c, fr.v, fr.u);
            let dx = x0 - (cx * 0.4), dy = y0 - cy - 30; const dl = Math.hypot(dx, dy) || 1;
            const sp = 120 + hash(s, 323) * 190;
            const vx = dx / dl * sp + (hash(s, 324) - 0.5) * 90, vy = dy / dl * sp * 0.35 - 50 - hash(s, 325) * 110;
            let [x, y] = fly(x0, y0, vx, vy, age, 1.4, 1500);
            const rest = (hash(s, 327) - 0.4) * 28 - fr.size * 0.3;
            const wr = (hash(s, 326) - 0.5) * 22;
            let spin = age * wr;
            if (y > rest) {
              let lo = 0, hi = age;
              for (let q = 0; q < 9; q++) { const m = (lo + hi) / 2; if (fly(x0, y0, vx, vy, m, 1.4, 1500)[1] > rest) hi = m; else lo = m; }
              const p = fly(x0, y0, vx, vy, hi, 1.4, 1500), vxl = vx * Math.exp(-1.4 * hi), dt = age - hi;
              x = p[0] + vxl * 0.25 * (1 - Math.exp(-7 * dt)) / 7 * 4; y = rest;
              spin = hi * wr + wr * 0.08 * (1 - Math.exp(-7 * dt));
            }
            const f = age / life;
            drawFrag(g, k, fr, x, y, c.ang + spin, fr.v < 0 ? 0 : 1, 1 - seg(f, 0.6, 1), c.back);
          }
        }
        g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 60; i++) {
          const age = ts - hash(i, 71) * 0.08, life = 0.35 + hash(i, 72) * 0.4;
          if (age <= 0 || age > life) continue;
          const f = age / life, a = (hash(i, 73) < 0.5 ? Math.PI : 0) + (hash(i, 77) - 0.5) * 1.9, sp = 220 + hash(i, 74) * 380;
          const ox = (hash(i, 75) - 0.5) * 90, oy = -40 - hash(i, 76) * 130;
          const p1 = fly(ox, oy, Math.cos(a) * sp, Math.sin(a) * sp - 60, age, 3.2, 700), p0 = fly(ox, oy, Math.cos(a) * sp, Math.sin(a) * sp - 60, Math.max(0, age - 0.03), 3.2, 700);
          const ang = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]), len = Math.max(3, Math.hypot(p1[0] - p0[0], p1[1] - p0[1]));
          shard(g, (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, ang, len, 2.2, f < 0.3 ? '#ffffff' : '#9fdcff', (1 - f) * 0.95);
        }
        g.globalCompositeOperation = 'source-over';
        for (let i = 0; i < 16; i++) {
          const age = ts - hash(i, 81) * 0.1, life = 0.7 + hash(i, 82) * 0.4;
          if (age <= 0 || age > life) continue;
          const f = age / life, a = hash(i, 83) * TAU, sp = 70 + hash(i, 84) * 110;
          const [x, y] = fly(Math.cos(a) * 25, -70 + Math.sin(a) * 45, Math.cos(a) * sp, Math.sin(a) * sp * 0.6, age, 2.4, -30);
          puff(g, x, y, (18 + hash(i, 85) * 14) * lerp(0.8, 1.7, ease.outCubic(f)), hash(i, 86) * TAU + age, '#c4e6fa', 0.22 * ease.bump(f, 0.15), i);
        }
        g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 30; i++) {
          const born = 0.12 + hash(i, 91) * 0.4, age = ts - born, life = 0.5 + hash(i, 92) * 0.4;
          if (age <= 0 || age > life) continue;
          const f = age / life, x = (hash(i, 93) - 0.5) * 300 + Math.sin(age * 4 + i) * 8, y = -170 + hash(i, 94) * 120 + age * (60 + hash(i, 95) * 50);
          const tw = 0.5 + 0.5 * Math.sin(age * 30 + i * 3);
          glow(g, x, y, 1.6 + hash(i, 96) * 1.6, '#e8fbff', ease.bump(f, 0.25) * tw);
        }
      }
      g.globalCompositeOperation = 'source-over';
    },
  });
  function drawFrag(g, k, fr, x, y, rot, side, a, back) {
    if (a <= 0.01) return;
    const V = fr.verts;
    g.save(); g.translate(x, y); g.rotate(rot); g.globalAlpha = a;
    g.beginPath(); g.moveTo(V[0][0], V[0][1]); for (let i = 1; i < V.length; i++) g.lineTo(V[i][0], V[i][1]); g.closePath();
    g.fillStyle = side ? (back ? '#173f6e' : '#1f5c9a') : (back ? '#4f8fc0' : '#9ad8f6'); g.fill();
    g.strokeStyle = 'rgba(6,18,40,0.8)'; g.lineWidth = 1; g.stroke();
    g.strokeStyle = side ? 'rgba(160,220,255,0.6)' : 'rgba(240,253,255,0.95)'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(V[0][0], V[0][1]); g.lineTo(V[1][0], V[1][1]); g.stroke();
    g.restore();
  }
})();

// base/vfx_free/fx/thunder_drop.js

(function () {
  'use strict';
  const SKY = -430;
  const T_HIT = 0.42;
  const STROKES = [0, 0.075, 0.17];
  const ELEC = [[0, '#ffffff'], [0.15, '#e4ecff'], [0.38, '#9fb4ff'], [0.65, '#6a5cff'], [1, '#2a1a66']];
  function channel(g, pts, n, w, a, k) {
    if (a <= 0.003 || n < 2) return;
    g.lineJoin = 'round'; g.lineCap = 'round';
    const pass = (lw, col, al) => {
      g.strokeStyle = k.rgba(col, al); g.lineWidth = lw;
      g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < n; i++) g.lineTo(pts[i][0], pts[i][1]);
      g.stroke();
    };
    pass(w * 5.5, '#3546d8', 0.16 * a);
    pass(w * 2.4, '#7f97ff', 0.45 * a);
    pass(w, '#dfe7ff', 0.95 * a);
    pass(w * 0.4, '#ffffff', a);
  }
  function spark(g, k, seed, x0, y0, x1, y1, w, a) {
    if (a <= 0.003) return;
    const pts = k.bolt(seed, x0, y0, x1, y1, 0.35, 4);
    g.lineJoin = 'round';
    g.strokeStyle = k.rgba('#7f97ff', 0.4 * a); g.lineWidth = w * 3; k.polyline(g, pts); g.stroke();
    g.strokeStyle = k.rgba('#eef3ff', a); g.lineWidth = w; k.polyline(g, pts); g.stroke();
  }
  function mainBolt(k, s) {
    const x0 = -26 + (k.hash(s, 901) - 0.5) * 30, xh = (k.hash(s, 902) - 0.5) * 8;
    const top = k.bolt(4001 + s * 17, x0, SKY + 18, xh, -124, 0.2, 7);
    const low = k.bolt(4501 + s * 7, xh, -124, 0, -2, 0.1, 3);
    return top.concat(low.slice(1));
  }

  VFXFree.register('thunder_drop', {
    dur: 1.75,
    hitAt: 0.42,
    anchor: 'ground',
    view: [-330, -520, 660, 590],
    draw(g, t, k) {
      const { hash, fly, glow, puff, streak, shard, ramp, rgba, seg, smooth, ease, lerp, TAU } = k;
      const te = t - T_HIT;
      const q = Math.floor(t * 24);
      let I = 0;
      for (let s = 0; s < STROKES.length; s++) {
        const d = te - STROKES[s];
        if (d >= 0) I = Math.max(I, (s === 0 ? 1 : 0.75 - s * 0.1) * Math.exp(-d * 26));
      }
      const glowI = Math.max(I, te >= 0 ? 0.35 * Math.exp(-te * 5) : 0);
      const dark = smooth(0.0, 0.32, t) * (1 - smooth(T_HIT + 0.25, 1.5, t));
      if (dark > 0) glow(g, 0, -200, 520, '#03040b', 0.5 * dark);
      const gather = ease.outCubic(seg(t, 0, 0.38)), fade = 1 - smooth(0.95, 1.75, t);
      for (let i = 0; i < 26; i++) {
        const ring = hash(i, 1), a0 = hash(i, 2) * TAU + t * (0.6 + ring * 0.5) * (i & 1 ? 1 : -1) * 0.4;
        const rx = lerp(40, 210, ring) * lerp(1.8, 1, gather) + (1 - fade) * 60 * ring;
        const ry = lerp(10, 38, ring) * lerp(1.4, 1, gather);
        const x = Math.cos(a0) * rx, y = SKY + Math.sin(a0) * ry - (1 - ring) * 14 - (1 - fade) * 20;
        const r = (56 + hash(i, 3) * 40) * (1.1 - ring * 0.35);
        puff(g, x, y, r, hash(i, 4) * TAU + t * 0.5, ring < 0.5 ? '#1c2034' : '#2a3050', 0.9 * smooth(0, 0.2 + ring * 0.15, t) * fade, i);
      }
      if (te > -0.05 && te < 0.1) glow(g, 0, -40, 220, '#02030a', 0.45 * (1 - seg(te, -0.05, 0.1)));
      for (let i = 0; i < 18; i++) {
        const born = T_HIT + 0.12 + hash(i, 11) * 0.5, age = t - born, life = 0.8 + hash(i, 12) * 0.5;
        if (age <= 0 || age > life) continue;
        const f = age / life;
        const [x, y] = fly((hash(i, 13) - 0.5) * 50, -8, (hash(i, 14) - 0.5) * 50, -70 - hash(i, 15) * 50, age, 1.2, -30);
        const r = lerp(18, 54, ease.outCubic(f)) * (0.8 + hash(i, 16) * 0.4);
        puff(g, x + Math.sin(age * 2 + i) * 8, y, r, hash(i, 17) * TAU + age, '#3a3e52', 0.55 * ease.bump(f, 0.25), i);
      }
      for (let i = 0; i < 22; i++) {
        const age = te - hash(i, 21) * 0.06, life = 0.7 + hash(i, 22) * 0.5;
        if (age <= 0 || age > life) continue;
        const f = age / life, dir = hash(i, 23) < 0.5 ? -1 : 1, sp = 260 + hash(i, 24) * 300;
        const [x, y] = fly(dir * 12, -6, dir * sp, -30 - hash(i, 25) * 60, age, 4, -20);
        const r = lerp(14, 46, ease.outCubic(f)) * (0.7 + hash(i, 26) * 0.5);
        puff(g, x, Math.min(y, -r * 0.35), r, hash(i, 27) * TAU + age * dir, '#3a3f52', 0.6 * ease.bump(f, 0.15), i);
      }

      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 9; i++) {
        const on = hash(q, 31 + i) < (0.03 + seg(t, 0.1, T_HIT) * 0.4) * smooth(0.08, 0.22, t) - seg(t, 0.7, 1.15) * 0.4;
        if (!on || t > 1.4) continue;
        const x = (hash(q * 13 + i, 32) - 0.5) * 300, y = SKY + (hash(q * 7 + i, 33) - 0.5) * 50;
        glow(g, x, y, 34 + hash(i, 34) * 40, '#5c6cff', 0.35 * fade);
        if (hash(q, 35 + i) < 0.4) spark(g, k, q * 31 + i, x - 50, y, x + 50, y + (hash(q, 36 + i) - 0.5) * 30, 1.4, 0.7 * fade);
      }
      if (glowI > 0) glow(g, -20, SKY + 20, 260, '#6a7cff', 0.6 * glowI);
      const sg = smooth(0.06, 0.34, t) * (1 - smooth(T_HIT, T_HIT + 0.2, t));
      if (sg > 0) {
        g.save(); g.scale(1, 0.26);
        const rr = lerp(150, 70, ease.outCubic(seg(t, 0.06, T_HIT))), spin = t * 2.2;
        g.lineWidth = 2.5; g.strokeStyle = rgba('#8fa6ff', 0.75 * sg);
        g.beginPath(); g.arc(0, 0, rr, 0, TAU); g.stroke();
        g.lineWidth = 1.5; g.strokeStyle = rgba('#c8d4ff', 0.55 * sg);
        g.beginPath(); g.arc(0, 0, rr * 0.72, 0, TAU); g.stroke();
        g.lineWidth = 3;
        for (let i = 0; i < 12; i++) {
          const a = spin + i * TAU / 12, l = i % 3 ? 8 : 18;
          g.strokeStyle = rgba('#c8d4ff', 0.8 * sg);
          g.beginPath(); g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); g.lineTo(Math.cos(a) * (rr + l), Math.sin(a) * (rr + l)); g.stroke();
        }
        glow(g, 0, 0, rr * 0.9, '#3a4cff', 0.35 * sg);
        g.restore();
      }
      const st = seg(t, 0.18, T_HIT) * (te < 0 ? 1 : 0);
      for (let i = 0; i < 4; i++) {
        if (hash(q, 41 + i) > st * 0.9) continue;
        const x = (hash(q * 3 + i, 42) - 0.5) * 60, y = -hash(q * 5 + i, 43) * 110;
        spark(g, k, q * 17 + i, x, y, x + (hash(q, 44 + i) - 0.5) * 30, y - 12 - hash(q, 45 + i) * 18, 1.1, 0.8);
      }
      if (te < 0.02 && t > 0.24) {
        const steps = 9, f = seg(t, 0.25, T_HIT), stepF = Math.floor(f * steps) / steps;
        const pts = mainBolt(k, 0), n = Math.max(2, Math.round(pts.length * stepF));
        channel(g, pts, n, 1.2, 0.35 + 0.4 * hash(q, 51), k);
        glow(g, pts[n - 1][0], pts[n - 1][1], 14, '#aab8ff', 0.9);
        for (let b = 0; b < 4; b++) {
          const j = Math.floor((0.15 + hash(b, 52) * 0.6) * pts.length);
          if (j >= n) continue;
          const [bx, by] = pts[j], L = 60 + hash(b, 53) * 70, side = hash(b, 54) < 0.5 ? -1 : 1;
          const bp = k.bolt(5100 + b, bx, by, bx + side * L * 0.7, by + L, 0.3, 5);
          const bn = Math.max(2, Math.round(bp.length * Math.min(1, (n - j) / 30)));
          channel(g, bp, bn, 0.8, 0.3, k);
        }
      }

      if (te >= 0) {
        if (I > 0.02) { g.fillStyle = rgba('#a8b8ff', 0.4 * I); g.fillRect(-3000, -3000, 6000, 6000); }
        g.save(); g.scale(1, 4.2);
        glow(g, -10, SKY / 2 / 4.2, 52, '#5566ff', 0.5 * glowI);
        glow(g, -10, SKY / 2 / 4.2, 22, '#dfe6ff', 0.55 * I);
        g.restore();
        let s = 0;
        for (let i = 0; i < STROKES.length; i++) if (te >= STROKES[i]) s = i;
        const pts = mainBolt(k, s), chA = Math.max(I, 0.55 * Math.exp(-te * 7)) * (te < 0.45 ? 1 : 0);
        channel(g, pts, pts.length, lerp(3.2, 9, Math.min(1, I * 1.4)), chA, k);
        for (let i = 4; i < pts.length; i += 9) glow(g, pts[i][0], pts[i][1], 10 + hash(i, 61) * 8, '#c8d4ff', 0.7 * chA);
        if (s === 0) {
          for (let b = 0; b < 6; b++) {
            const j = Math.floor((0.08 + hash(b, 62) * 0.7) * pts.length), [bx, by] = pts[j];
            const L = 70 + hash(b, 63) * 110, side = hash(b, 64) < 0.5 ? -1 : 1;
            const bp = k.bolt(6100 + b, bx, by, bx + side * L * (0.5 + hash(b, 65) * 0.5), by + L * (0.6 + hash(b, 66) * 0.5), 0.3, 5);
            channel(g, bp, bp.length, 1.6, chA * 0.7, k);
          }
        }
        g.save(); g.scale(1, 0.62);
        glow(g, 0, -10 / 0.62, 170, '#7f93ff', 0.8 * glowI);
        glow(g, 0, -6 / 0.62, 70, '#ffffff', Math.min(1, I * 1.3));
        g.restore();
        g.save(); g.scale(1, 0.24);
        for (let rI = 0; rI < 2; rI++) {
          const f = seg(te, rI * 0.04, 0.4 + rI * 0.25);
          if (f >= 1) continue;
          const R = lerp(20, rI ? 200 : 320, ease.outExpo(f)), a = (1 - f) * (1 - f);
          g.lineWidth = (rI ? 6 : 12) * (1 - f) + 2; g.strokeStyle = rgba(rI ? '#c8d4ff' : '#8fa6ff', 0.75 * a);
          g.beginPath(); g.arc(0, 0, R, 0, TAU); g.stroke();
        }
        g.restore();
        const vs = seg(te, 0, 0.3);
        if (vs < 1) {
          g.save(); g.scale(1, 0.3);
          g.lineWidth = 3; g.strokeStyle = rgba('#e4ecff', 0.7 * (1 - vs));
          g.beginPath(); g.arc(0, -lerp(10, 90, ease.outCubic(vs)) / 0.3, lerp(30, 90, ease.outCubic(vs)), 0, TAU); g.stroke();
          g.restore();
        }
        const ck = seg(te, 0.02, 1.15);
        if (ck < 1) {
          g.save(); g.scale(1, 0.26);
          const grow = ease.outExpo(seg(te, 0, 0.12)), c = ramp(ELEC, 0.1 + ck * 0.8);
          for (let i = 0; i < 9; i++) {
            const a = (i / 9) * TAU + (hash(i, 71) - 0.5) * 0.5, L = (90 + hash(i, 72) * 130) * grow;
            const cp = k.bolt(7100 + i, 0, 0, Math.cos(a) * L, Math.sin(a) * L, 0.22, 4);
            g.lineJoin = 'round';
            g.strokeStyle = rgba(c, 0.35 * (1 - ck)); g.lineWidth = 9; k.polyline(g, cp); g.stroke();
            g.strokeStyle = rgba(ramp(ELEC, ck * 0.7), (1 - ck) * (1 - ck)); g.lineWidth = 2.6; k.polyline(g, cp); g.stroke();
            if (te < 0.7 && hash(q, 73 + i) < 0.35 * (1 - te / 0.7)) {
              const m = Math.floor(cp.length * (0.3 + hash(q, 74 + i) * 0.6));
              spark(g, k, q * 41 + i, cp[m][0], cp[m][1], cp[m][0] + (hash(q, 75 + i) - 0.5) * 30, cp[m][1] - 60 - hash(q, 76 + i) * 80, 1.6, 0.9);
            }
          }
          g.restore();
        }
        const cr = seg(te, 0.05, 1.3);
        if (cr < 1) {
          g.save(); g.scale(1, 0.25);
          glow(g, 0, 0, 60, ramp([[0, '#d8e2ff'], [0.3, '#7a7cff'], [0.7, '#6a2fb0'], [1, '#2a0f40']], cr), 0.9 * (1 - cr));
          g.restore();
        }
        for (let i = 0; i < 5; i++) {
          const life = 0.55 + hash(i, 81) * 0.25;
          if (te > life || hash(q, 82 + i) > 0.65 * (1 - te / life)) continue;
          const x0 = (hash(q * 3 + i, 83) - 0.5) * 56, y0 = -10 - hash(q * 7 + i, 84) * 110;
          const x1 = x0 + (hash(q * 11 + i, 85) - 0.5) * 70, y1 = y0 + (hash(q * 13 + i, 86) - 0.5) * 60;
          spark(g, k, q * 23 + i, x0, y0, x1, y1, 1.5, 0.95);
          glow(g, x1, y1, 7, '#aab8ff', 0.7);
        }
        glow(g, 0, -62, 70, '#9fb0ff', 0.45 * glowI);
        for (let i = 0; i < 46; i++) {
          const born = hash(i, 91) * 0.05, age = te - born, life = 0.3 + hash(i, 92) * 0.5;
          if (age <= 0 || age > life) continue;
          const f = age / life, a = -Math.PI / 2 + (hash(i, 93) - 0.5) * 2.9, sp = 300 + hash(i, 94) * 600;
          const vx = Math.cos(a) * sp, vy = Math.sin(a) * sp;
          let p1 = fly(0, -4, vx, vy, age, 2.8, 900), p0 = fly(0, -4, vx, vy, Math.max(0, age - 0.025), 2.8, 900);
          if (p1[1] > 0) { p1 = [p1[0], -p1[1] * 0.5]; p0 = [p0[0], Math.min(0, -p0[1] * 0.5)]; }
          streak(g, p0[0], p0[1], p1[0], p1[1], 1.3 + hash(i, 95) * 1.3, ramp(ELEC, 0.1 + f * 0.6), 1 - f, f < 0.4 ? '#ffffff' : null);
        }
        g.globalCompositeOperation = 'source-over';
        for (let i = 0; i < 12; i++) {
          const life = 0.55 + hash(i, 101) * 0.35, age = te - 0.01;
          if (age < 0.11) continue;
          if (age <= 0 || age > life) continue;
          const a = -Math.PI / 2 + (hash(i, 102) - 0.5) * 2.2, sp = 260 + hash(i, 103) * 320;
          const [x, y] = fly(0, -4, Math.cos(a) * sp, Math.sin(a) * sp, age, 1.3, 1100);
          if (y > 0) continue;
          const sz = 8 + hash(i, 104) * 10;
          shard(g, x, y, age * 12 * (hash(i, 105) - 0.5) + hash(i, 106) * 3, sz * 1.5, sz, '#1a1c26', Math.min(1, (1 - age / life) * 2));
        }
        g.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 24; i++) {
          const born = 0.15 + hash(i, 111) * 0.6, age = te - born, life = 0.5 + hash(i, 112) * 0.6;
          if (age <= 0 || age > life) continue;
          const f = age / life, x = (hash(i, 113) - 0.5) * 140 + Math.sin(age * 7 + i) * 8, y = -hash(i, 114) * 40 - age * (50 + hash(i, 115) * 60);
          const tw = hash(q, 116 + i) < 0.75 ? 1 : 0.3;
          glow(g, x, y, 2 + hash(i, 117) * 1.6, '#a8b8ff', ease.bump(f, 0.2) * tw);
        }
      }
    },
  });
})();

// base/vfx_free/fx/hits.js

(function () {
  const R = VFXFree.register;
  const K = VFXFree.kit;
  const H = (o, i, s) => K.hash(i + ((o.seed | 0) % 9973) * 131, s);
  const lifeS = (o, d) => Math.max(0.12, (o.life || d) / 1000);
  R('hit_spark', {
    benchLen: 0.45,
    dur: 1.0, anchor: 'center',
    demo: { col: '#ffe4a5', seed: 3 },
    draw(g, t, k, o) {
      const { glow, shard, streak, seg, ease, fly } = k;
      const L = lifeS(o, 320) * 1.15, f = seg(t, 0, L);
      if (f >= 1) return;
      const col = o.col || '#ffe4a5', core = o.core || '#ffffff';
      g.globalCompositeOperation = 'lighter';
      const pop = ease.outExpo(seg(t, 0, 0.05)), fade = 1 - ease.inQuad(f);
      glow(g, 0, 0, 40 * (0.6 + 0.6 * pop), col, 0.55 * fade);
      glow(g, 0, 0, 14 * (1 - f * 0.5), core, (1 - seg(f, 0, 0.45)));
      const a0 = (o.rot || 0) * Math.PI / 180 + H(o, 0, 1) * 0.8 - 0.4;
      const grow = ease.outCubic(seg(t, 0, L * 0.35)), shrink = 1 - ease.inCubic(seg(f, 0.35, 1));
      for (let j = 0; j < 4; j++) {
        const a = a0 + j * Math.PI / 2 + (j % 2 ? 0.18 : 0), long = j % 2 ? 0.55 : 1;
        const len = 96 * long * grow * shrink;
        shard(g, Math.cos(a) * len * 0.25, Math.sin(a) * len * 0.25, a, len, 7 * long * shrink + 1, col, 0.9 * fade);
        shard(g, Math.cos(a) * len * 0.25, Math.sin(a) * len * 0.25, a, len * 0.7, 2.4 * long + 0.6, core, fade);
      }
      for (let i = 0; i < 9; i++) {
        const age = t - 0.01, life = L * (0.6 + H(o, i, 3) * 0.5);
        if (age <= 0 || age > life) continue;
        const a = H(o, i, 4) * K.TAU, sp = 260 + H(o, i, 5) * 360, ff = age / life;
        const p1 = fly(0, 0, Math.cos(a) * sp, Math.sin(a) * sp, age, 5, 600), p0 = fly(0, 0, Math.cos(a) * sp, Math.sin(a) * sp, Math.max(0, age - 0.03), 5, 600);
        streak(g, p0[0], p0[1], p1[0], p1[1], 1.6, col, 1 - ff, ff < 0.4 ? core : null);
      }
    },
  });
  R('hit_slash', {
    dur: 0.42, anchor: 'center',
    demo: { col: '#9fd8ff', seed: 7 },
    draw(g, t, k, o) {
      const { seg, ease, glow, rgba } = k;
      const col = o.col || '#9fd8ff', core = o.core || '#ffffff';
      const f = seg(t, 0, 0.42);
      if (f >= 1) return;
      g.globalCompositeOperation = 'lighter';
      const open = ease.outExpo(seg(t, 0, 0.07)), fade = 1 - ease.inQuad(seg(f, 0.15, 1));
      g.save(); g.rotate(-0.55 + (H(o, 0, 1) - 0.5) * 0.4);
      const Rr = 84, th = 16 * (1 - f * 0.6);
      for (const [w, a, c] of [[2.6, 0.35, col], [1.4, 0.8, col], [0.5, 1, core]]) {
        g.fillStyle = rgba(c, a * fade);
        g.beginPath();
        const sw = 1.25 * open, rx = Rr * (1 + f * 0.25), ry = Rr * 0.32 * (1 + f * 0.2);
        g.ellipse(0, -ry, rx, ry + th * w * 0.5, 0, Math.PI / 2 - sw, Math.PI / 2 + sw);
        g.ellipse(0, -ry - th * w * 0.4, rx, ry, 0, Math.PI / 2 + sw, Math.PI / 2 - sw, true);
        g.fill();
      }
      g.restore();
      glow(g, 0, 0, 40, col, 0.6 * (1 - seg(f, 0, 0.5)));
      glow(g, 0, 0, 12, core, 1 - seg(f, 0, 0.3));
    },
  });
  R('hit_ring', {
    benchLen: 0.5,
    dur: 1.2, anchor: 'center',
    demo: { r0: 8, r1: 120, col: '#ff9a4a', life: 420, w: 6, sy: 1, seed: 2 },
    draw(g, t, k, o) {
      const { seg, ease, rgba, noise, lerp } = k;
      const L = lifeS(o, 380), f = seg(t, 0, L);
      if (f >= 1) return;
      const r = lerp(o.r0 == null ? 6 : o.r0, o.r1 == null ? 80 : o.r1, ease.outCubic(f)), sy = o.sy == null ? 1 : o.sy;
      const w = (o.w || 4) * 1.6, col = o.col || '#ffffff', fade = (1 - f) * (1 - f * 0.4);
      g.globalCompositeOperation = 'lighter';
      g.save(); g.scale(1, sy);
      const gr = g.createRadialGradient(0, 0, r * 0.55, 0, 0, r);
      gr.addColorStop(0, rgba(col, 0)); gr.addColorStop(1, rgba(col, 0.16 * fade));
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, r, 0, K.TAU); g.fill();
      const N = 28, sd = (o.seed | 0) % 97;
      for (let i = 0; i < N; i++) {
        const a0 = i / N * K.TAU, a1 = (i + 1.04) / N * K.TAU;
        const nz = noise(i * 0.55 + sd, t * 6 + sd * 0.1);
        const a = fade * (0.35 + 0.9 * nz);
        g.lineCap = 'butt';
        g.strokeStyle = rgba(col, a * 0.35); g.lineWidth = w * (2.2 - f) / sy;
        g.beginPath(); g.arc(0, 0, r - w * 0.4, a0, a1); g.stroke();
        g.strokeStyle = rgba(col, a); g.lineWidth = w * (0.9 - f * 0.5) / sy;
        g.beginPath(); g.arc(0, 0, r, a0, a1); g.stroke();
      }
      g.strokeStyle = rgba('#ffffff', 0.6 * fade * (1 - f)); g.lineWidth = Math.max(0.8, w * 0.22) / sy;
      g.beginPath(); g.arc(0, 0, r + w * 0.15, 0, K.TAU); g.stroke();
      g.restore();
    },
  });
  R('hit_rays', {
    benchLen: 0.45,
    dur: 1.0, anchor: 'center',
    demo: { n: 12, r0: 14, r1: 130, col: '#ffcf7a', life: 340, w: 4, seed: 4 },
    draw(g, t, k, o) {
      const { seg, ease, rgba, lerp, glow } = k;
      const L = lifeS(o, 300), f = seg(t, 0, L);
      if (f >= 1) return;
      const n = Math.max(3, o.n || 8), r0 = o.r0 || 10, r1 = o.r1 || 100, w = (o.w || 3) * 2.2, col = o.col || '#ffffff';
      g.globalCompositeOperation = 'lighter';
      const e = ease.outExpo(f), fade = 1 - ease.inQuad(f);
      glow(g, 0, 0, r0 * 2.2, col, 0.5 * fade);
      for (let i = 0; i < n; i++) {
        const a = H(o, 0, 9) * K.TAU + i * K.TAU / n + (H(o, i, 1) - 0.5) * 0.35, s = 0.6 + H(o, i, 2) * 0.6;
        const tip = lerp(r0, r0 + (r1 - r0) * s, e), base = lerp(r0, tip, 0.15 + 0.7 * f), ww = w * (0.6 + H(o, i, 3) * 0.8) * (1 - f * 0.7);
        const c = Math.cos(a), sn = Math.sin(a);
        for (const [m, al, cc] of [[2.2, 0.25, col], [1, 0.8, col], [0.35, 1, '#ffffff']]) {
          g.fillStyle = rgba(cc, al * fade);
          g.beginPath();
          g.moveTo(c * base - sn * ww * m / 2, sn * base + c * ww * m / 2);
          g.lineTo(c * tip, sn * tip);
          g.lineTo(c * base + sn * ww * m / 2, sn * base - c * ww * m / 2);
          g.closePath(); g.fill();
        }
      }
    },
  });
  R('hit_burst', {
    benchLen: 1.0,
    dur: 3, anchor: 'center',
    demo: { n: 22, colors: ['#ff7a2a', '#ffb15a', '#ffe27a'], speed: [120, 380], grav: 200, size: [2, 6], life: [500, 900], seed: 5 },
    draw(g, t, k, o) {
      const { glow, shard, streak, fly, lerp, seg, rgba } = k;
      const n = o.n || 10, sp = o.speed || [80, 260], lf = o.life || [350, 650], sz = o.size || [2, 5], dir = o.dir || [0, K.TAU];
      const cols = o.colors && o.colors.length ? o.colors : ['#ffffff'], G = o.grav == null ? 500 : o.grav;
      if (t > lf[1] / 1000 + 0.05) return false;
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < n; i++) {
        const life = lerp(lf[0], lf[1], H(o, i, 1)) / 1000;
        if (t > life) continue;
        const f = t / life, a = lerp(dir[0], dir[1], H(o, i, 2)), v = lerp(sp[0], sp[1], H(o, i, 3)), s = lerp(sz[0], sz[1], H(o, i, 4));
        const vx = Math.cos(a) * v, vy = Math.sin(a) * v, c = cols[i % cols.length];
        const [x, y] = fly(0, 0, vx, vy, t, 1.2, G);
        const al = Math.min(1, (1 - f) * 1.6);
        if (o.line) {
          const [x0, y0] = fly(0, 0, vx, vy, Math.max(0, t - 0.035), 1.2, G);
          streak(g, x0, y0, x, y, s * 0.6, c, al, f < 0.5 ? '#ffffff' : null);
        } else if (o.shard) {
          const rot = H(o, i, 5) * K.TAU + (H(o, i, 6) - 0.5) * 18 * t;
          g.globalCompositeOperation = 'source-over';
          shard(g, x, y, rot, s * 3.2, s * 1.5, c, al);
          g.globalCompositeOperation = 'lighter';
          const gl = Math.max(0, Math.sin(t * 22 + i * 1.7));
          glow(g, x, y, s * 1.4, '#ffffff', al * gl * gl * 0.8);
        } else if (o.kind === 'drop') {
          const ang = Math.atan2(vy + G * t, vx);
          g.globalCompositeOperation = 'source-over';
          shard(g, x, y, ang, s * 3, s * 1.6, c, al * 0.9);
          g.globalCompositeOperation = 'lighter';
          glow(g, x - Math.cos(ang) * s * 0.4, y - Math.sin(ang) * s * 0.4, s * 0.6, '#ffffff', al * 0.6);
        } else {
          glow(g, x, y, s * 2.2, c, al * 0.55);
          glow(g, x, y, s * 0.7, '#ffffff', al * (1 - f));
        }
      }
    },
  });
  R('screen_flash', {
    benchLen: 0.5,
    dur: 2, anchor: 'center',
    demo: { col: '#ff9a3a', a: 0.6, life: 360, w: 1000, h: 444 },
    draw(g, t, k, o) {
      const { seg, rgba } = k;
      const L = lifeS(o, 300), f = seg(t, 0, L);
      if (f >= 1) return false;
      const A = (o.a == null ? 0.4 : o.a) * (1 - f) * (1 - f), col = o.col || '#ffffff';
      const Rr = Math.hypot(o.w || 1000, o.h || 444) * 0.75;
      g.globalCompositeOperation = 'lighter';
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, Rr);
      gr.addColorStop(0, rgba('#ffffff', Math.min(1, A * 1.1))); gr.addColorStop(0.12, rgba(col, A * 0.9));
      gr.addColorStop(0.5, rgba(col, A * 0.4)); gr.addColorStop(1, rgba(col, A * 0.18));
      g.fillStyle = gr; g.fillRect(-Rr, -Rr, Rr * 2, Rr * 2);
    },
  });
  R('hit_speed', {
    dur: 0.3, anchor: 'center',
    demo: { len: 120, seed: 1 },
    draw(g, t, k, o) {
      const { seg, ease, rgba, lerp } = k;
      const f = seg(t, 0, 0.24);
      if (f >= 1) return;
      const len = o.len || 110, col = o.col || '#fff7df';
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) {
        const dy = (i - 2.5) * 11 + (H(o, i, 1) - 0.5) * 6, L = len * (0.6 + H(o, i, 2) * 0.6);
        const x0 = -(14 + L * f * 0.6), x1 = -(14 + L * lerp(0.35, 1, ease.outCubic(f)));
        const w = (i % 2 ? 2.4 : 4) * (1 - f);
        g.fillStyle = rgba(col, 0.85 * (1 - f));
        g.beginPath(); g.moveTo(x0, dy - w / 2); g.lineTo(x1, dy * (1 + f * 0.4)); g.lineTo(x0, dy + w / 2); g.closePath(); g.fill();
      }
    },
  });
  function smoothPts(P, sub) {
    if (P.length < 3) return P.slice();
    const out = [];
    for (let i = 0; i < P.length - 1; i++) {
      const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
      for (let s = 0; s < sub; s++) {
        const u = s / sub, u2 = u * u, u3 = u2 * u;
        const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * u + (2 * a - 5 * b + 4 * c - d) * u2 + (-a + 3 * b - 3 * c + d) * u3);
        out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1]), f(p0[2], p1[2], p2[2], p3[2])]);
      }
    }
    out.push(P[P.length - 1]);
    return out;
  }
  function ribbon(g, pts, widthAt, colAt, alpha) {
    if (pts.length < 2) return;
    const n = pts.length, L = [], Rr = [];
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      let dx = b[0] - a[0], dy = b[1] - a[1]; const m = Math.hypot(dx, dy) || 1; dx /= m; dy /= m;
      const w = widthAt(i / (n - 1)) / 2;
      L.push([pts[i][0] - dy * w, pts[i][1] + dx * w]); Rr.push([pts[i][0] + dy * w, pts[i][1] - dx * w]);
    }
    for (let i = 0; i < n - 1; i++) {
      const u = (i + 0.5) / (n - 1);
      g.fillStyle = K.rgba(colAt(u), alpha(u));
      g.beginPath(); g.moveTo(L[i][0], L[i][1]); g.lineTo(L[i + 1][0], L[i + 1][1]); g.lineTo(Rr[i + 1][0], Rr[i + 1][1]); g.lineTo(Rr[i][0], Rr[i][1]); g.closePath(); g.fill();
    }
  }
  const hostTime = (o, t) => o.now + Math.max(0, t - (o.wall || 0));
  function demoSwing(t) {
    const pts = [];
    for (let s = 0; s <= Math.min(t, 0.22); s += 1 / 60) { const a = -2.3 + (s / 0.22) * 2.9; pts.push([Math.cos(a) * 95 - 10, Math.sin(a) * 95 - 40, s]); }
    return { pts, end: t > 0.22 ? 0.22 : null };
  }
  function demoFlight(t, arc) {
    const pts = [], T = 0.5;
    for (let s = 0; s <= Math.min(t, T); s += 1 / 60) { const p = s / T; pts.push([-280 + 560 * p, -60 - (arc || 0) * 4 * p * (1 - p), s]); }
    return { pts, end: t > T ? T : null };
  }
  R('blade_trail', {
    benchLen: 0.5,
    dur: 8, anchor: 'center',
    demo: { col: '#9fd8ff', tail: '#3c7bff' },
    draw(g, t, k, o) {
      const src = o.pts ? o : demoSwing(t);
      const P = src.pts, end = src.end;
      if (!P || !P.length) return t < 2;
      if (o.pts && o.now != null) t = hostTime(o, t);
      if (end != null && t > end + 0.22) return false;
      if (end == null && t > P[P.length - 1][2] + 1) return false;
      const SPAN = o.span || 0.12, W = o.w || 34;
      const now = end != null ? Math.min(t, end) : t;
      const vis = P.filter(p => p[2] >= now - SPAN && p[2] <= now + 1e-6);
      const fadeOut = end != null ? 1 - k.seg(t, end, end + 0.2) : 1;
      const head = o.col || '#9fd8ff', tail = o.tail || '#3c7bff', core = o.core || '#ffffff';
      g.globalCompositeOperation = 'lighter';
      if (vis.length >= 2) {
        const pts = smoothPts(vis, 4);
        const wAt = u => W * Math.pow(Math.sin(Math.PI * Math.min(1, u * 0.92 + 0.08) * 0.5 + Math.PI * 0.5 * u), 1.2) * (0.25 + 0.75 * u);
        ribbon(g, pts, u => wAt(u) * 2.4, u => k.mix(tail, head, u), u => 0.3 * u * fadeOut);
        ribbon(g, pts, wAt, u => k.mix(tail, head, Math.pow(u, 0.6)), u => (0.3 + 0.7 * u) * fadeOut);
        ribbon(g, pts, u => wAt(u) * 0.28, () => core, u => u * u * fadeOut);
        const h = pts[pts.length - 1];
        k.glow(g, h[0], h[1], 10, head, 0.7 * fadeOut);
      }
      for (let i = 0; i < P.length; i++) {
        if (K.hash(i, 77) > 0.45) continue;
        const age = t - P[i][2], life = 0.18 + K.hash(i, 78) * 0.2;
        if (age <= 0 || age > life) continue;
        const a = P[Math.min(P.length - 1, i + 1)], b = P[i];
        const tx = a[0] - b[0], ty = a[1] - b[1], m = Math.hypot(tx, ty) || 1, side = K.hash(i, 79) < 0.7 ? 1 : -1;
        const vx = (-ty / m * side * 0.6 + tx / m * 0.8) * (160 + K.hash(i, 80) * 200), vy = (tx / m * side * 0.6 + ty / m * 0.8) * (160 + K.hash(i, 80) * 200);
        const p1 = k.fly(b[0], b[1], vx, vy, age, 4, 400), p0 = k.fly(b[0], b[1], vx, vy, Math.max(0, age - 0.025), 4, 400);
        k.streak(g, p0[0], p0[1], p1[0], p1[1], 1.3, head, 1 - age / life);
      }
    },
  });
  R('proj_trail', {
    benchLen: 1.4,
    dur: 12, anchor: 'center',
    demo: { kind: 'fireball', col: '#ff8a2a', w: 9 },
    draw(g, t, k, o) {
      const src = o.pts ? o : demoFlight(t, o.kind === 'plain' ? 6 : 30);
      const P = src.pts, end = src.end, kind = o.kind || 'plain';
      if (!P || !P.length) return t < 2;
      if (o.pts && o.now != null) t = hostTime(o, t);
      const SHED = kind === 'meteor' ? 0.9 : kind === 'fireball' ? 0.6 : kind === 'star' ? 0.7 : 0.25;
      if (end != null && t > end + SHED) return false;
      if (end == null && t > P[P.length - 1][2] + 2) return false;
      const col = o.col || '#fff3c4', W = Math.max(2, o.w || 3);
      const SPAN = o.span || 0.12;
      const now = end != null ? Math.min(t, end) : t;
      const fadeOut = end != null ? 1 - k.seg(t, end, end + 0.16) : 1;
      const vis = P.filter(p => p[2] >= now - SPAN && p[2] <= now + 1e-6);
      const head = P[P.length - 1];
      const big = kind === 'meteor' ? 2.4 : kind === 'fireball' ? 1.4 : kind === 'star' ? 1.2 : 1;
      const FIRE = [[0, '#fff6d8'], [0.2, '#ffd27a'], [0.45, '#ff8a2a'], [0.75, '#c2361a'], [1, '#3a0e08']];
      const step = kind === 'plain' ? 3 : 1;
      if (kind === 'meteor' || kind === 'fireball') {
        const C = [];
        for (let i = 0; i < P.length; i += step) {
          const age = t - P[i][2], life = (kind === 'meteor' ? 0.55 : 0.32) + K.hash(i, 21) * 0.3;
          if (age <= 0 || age > life) continue;
          const f = age / life, j = (K.hash(i, 22) - 0.5) * 2;
          const x = P[i][0] + j * W * 0.8, y = P[i][1] - age * 40 + (K.hash(i, 23) - 0.5) * W;
          C.push([f, x, y - age * (kind === 'meteor' ? 60 : 50), (W * 1.2 + 6) * big * 0.85 * k.lerp(0.75, 2.0, k.ease.outCubic(f)), (K.hash(i, 24) - 0.5) * 0.6, i]);
        }
        C.sort((a, b) => b[0] - a[0]);
        g.globalCompositeOperation = 'source-over';
        for (const [f, x, y, r, rot, i] of C) {
          const c = f > 0.6 ? k.mix(k.ramp(FIRE, 0.9), kind === 'meteor' ? '#3a3438' : '#2a2224', (f - 0.6) / 0.4) : k.ramp(FIRE, 0.25 + f);
          k.billow(g, x, y, r, rot, c, (f < 0.7 ? 0.95 : (1 - f) / 0.3 * 0.95), i);
        }
      }
      g.globalCompositeOperation = 'lighter';
      if (vis.length >= 2) {
        const pts = smoothPts(vis, 3);
        ribbon(g, pts, u => W * 2.6 * big * u, () => col, u => 0.2 * u * fadeOut);
        ribbon(g, pts, u => W * big * Math.pow(u, 0.7), u => k.mix(col, '#ffffff', u * u * 0.6), u => (0.1 + 0.8 * u) * fadeOut);
      }
      if (kind === 'star' || kind === 'plain') {
        for (let i = 0; i < P.length; i += step) {
          const age = t - P[i][2], life = kind === 'star' ? 0.45 + K.hash(i, 31) * 0.35 : 0.2;
          if (age <= 0 || age > life) continue;
          const f = age / life, x = P[i][0] + (K.hash(i, 32) - 0.5) * W * 3, y = P[i][1] + (K.hash(i, 33) - 0.5) * W * 3 + age * 30;
          const tw = kind === 'star' ? 0.5 + 0.5 * Math.sin(age * 30 + i) : 1;
          k.glow(g, x, y, (kind === 'star' ? 3 : 1.6) * (1 - f * 0.5), col, (1 - f) * tw);
          if (kind === 'star' && K.hash(i, 34) < 0.3) { k.shard(g, x, y, 0, 14 * (1 - f), 1.6, '#ffffff', (1 - f) * tw); k.shard(g, x, y, Math.PI / 2, 14 * (1 - f), 1.6, '#ffffff', (1 - f) * tw); }
        }
      }
      if (end == null || t <= end + 0.01) {
        const [hx, hy] = head, vis2 = P.length > 1 ? P[P.length - 2] : head;
        const ang = Math.atan2(hy - vis2[1], hx - vis2[0]);
        if (kind === 'fireball') {
          k.glow(g, hx, hy, 40, '#ff7a2a', 0.6);
          g.globalCompositeOperation = 'source-over';
          for (let j = 0; j < 6; j++) k.billow(g, hx + Math.cos(t * 11 + j * 1.3) * 9, hy + Math.sin(t * 13 + j) * 9, 24 - j * 2.5, j * 0.4, k.ramp(FIRE, 0.42 - j * 0.06), 1, j);
          g.globalCompositeOperation = 'lighter';
          k.glow(g, hx, hy, 12, '#fff6d8', 0.9);
        } else if (kind === 'meteor') {
          k.glow(g, hx, hy, 110, '#ff6a20', 0.5);
          g.globalCompositeOperation = 'source-over';
          g.save(); g.translate(hx, hy); g.rotate(t * 2.2);
          g.fillStyle = '#2e2420'; g.beginPath();
          for (let j = 0; j < 9; j++) { const a = j / 9 * K.TAU, rr = 34 + K.hash(j, 41) * 14; j ? g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
          g.closePath(); g.fill();
          g.globalCompositeOperation = 'lighter'; g.strokeStyle = k.rgba('#ff8a2a', 0.85); g.lineWidth = 3; g.lineCap = 'round';
          g.beginPath(); g.moveTo(-14, -10); g.lineTo(2, 0); g.lineTo(-4, 16); g.moveTo(8, -20); g.lineTo(14, -2); g.lineTo(28, 4); g.stroke();
          g.restore();
          g.save(); g.translate(hx, hy); g.rotate(ang);
          k.glow(g, 26, 0, 30, '#ffd27a', 0.8);
          g.restore();
        } else if (kind === 'star') {
          k.glow(g, hx, hy, 56, col, 0.55);
          k.glow(g, hx, hy, 20, '#ffffff', 0.9);
          const s = 1 + 0.15 * Math.sin(t * 24);
          for (let j = 0; j < 4; j++) k.shard(g, hx, hy, j * Math.PI / 2 + Math.PI / 4 * (j % 2 ? 0 : 0), (j % 2 ? 60 : 96) * s, 6, '#fff6c8', 0.95);
        }
      }
    },
  });
})();

// base/vfx_free/fx/sword.js

(function () {
  'use strict';
  const R = VFXFree.register, FLOOR = 96;
  const K = VFXFree.kit;
  function glint(g, k, p, x, y, r, f, rot) {
    if (f <= 0 || f >= 1) return; const a = 1 - f * f, e = k.ease.outExpo(f);
    g.globalCompositeOperation = 'lighter';
    k.glow(g, x, y, r * 0.9, p.main, 0.7 * a); k.star4(g, x, y, r * (0.5 + e) * (1 - f * 0.4), p.lite, a, rot || 0.5, 0.1); k.star4(g, x, y, r * 0.6 * (1 - f), p.core, a, (rot || 0.5) + 0.785, 0.14);
  }
  R('sw_cut', {
    dur: 0.62, hitAt: 0.08, anchor: 'center', demos: [{}, { pal: 'foe' }],
    draw(g, t, k, o) {
      const p = k.pal(o, 'sword'), s = k.swing(t, 0.11, 0.05, 0.3);
      k.crescent(g, p, Object.assign({ x: -92, y: 18, R: 128, a0: -2.05, a1: 0.98, sq: 0.82, rot: -0.12, w: 30, seed: o.seed % 50, bris: 6 }, s));
      const te = t - 0.08; if (te < 0 || o.miss) return;
      glint(g, k, p, 6, 6, 40, te / 0.22, 0.6);
      k.spray(g, p, te, { n: 9, seed: 3, x: 8, y: 6, ang: 0.35, spread: 1.7, sp: [180, 420], life: [0.16, 0.34], size: [1.2, 2.4], drag: 4 });
    },
  });
  R('sw_gather', {
    dur: 3, benchLen: 0.8, anchor: 'center', demo: { len: 0.7 },
    draw(g, t, k, o) {
      const p = k.pal(o, 'sword'), L = o.len || 0.6, f = k.seg(t, 0, L); if (t > L + 0.08) return false; const a = 1 - k.seg(t, L, L + 0.08);
      for (let i = 0; i < 14; i++) {
        const per = 0.3, c = t / per + k.hash(i, 1), ph = c % 1, cyc = Math.floor(c); if (t - ph * per < 0) continue;
        const q = k.hash(i * 7 + cyc, 2) * k.TAU, r = k.lerp(74 + 40 * k.hash(i, 3), 4, k.ease.inQuad(ph)), r2 = r + 26 * ph; g.globalCompositeOperation = 'lighter';
        k.streak(g, Math.cos(q) * r2, Math.sin(q) * r2, Math.cos(q) * r, Math.sin(q) * r, 1.5, i % 3 ? p.main : p.lite, a * ph);
      }
      k.glow(g, 0, 0, 14 + 30 * f, p.main, 0.75 * a * f); k.glow(g, 0, 0, 5 + 9 * f, p.core, a * f);
      k.star4(g, 0, 0, (16 + 34 * f) * (0.85 + 0.15 * Math.sin(t * 40)), p.lite, 0.9 * a * f, 0, 0.1);
    },
  });
  const HCR = []; for (let i = 0; i < 7; i++) { const q = [-0.12, 0.25, -0.5, 3.0, 3.5, 0.9, 2.3][i], L = [150, 118, 92, 96, 70, 74, 66][i]; HCR.push(K.bolt(i * 17 + 3, 0, 0, Math.cos(q) * L, Math.sin(q) * L * 0.34, 0.16, 4)); }
  R('sw_heavy', {
    dur: 1.15, hitAt: 0.1, anchor: 'center',
    back(g, t, k, o) {
      const p = k.pal(o, 'sword'), te = t - 0.1; if (te < 0) return;
      k.pool(g, -6, FLOOR, 120, p.main, 0.7 * (1 - k.seg(te, 0.05, 0.7)));
      const a = 1 - k.seg(te, 0.45, 0.95), run = k.ease.outExpo(k.seg(te, 0, 0.16));
      g.save(); g.translate(-6, FLOOR + 2); g.globalCompositeOperation = 'source-over'; for (const c of HCR) k.crack(g, c, run, 11, '#07101f', 0.85 * a);
      g.globalCompositeOperation = 'lighter'; for (const c of HCR) k.crack(g, c, run, 5.5, p.main, a * (1 - k.seg(te, 0.1, 0.8) * 0.6)); for (const c of HCR) k.crack(g, c, run, 2, p.core, a * (1 - k.seg(te, 0.05, 0.4)));
      g.restore();
      k.ring(g, p.lite, -6, FLOOR, 30 + 150 * k.ease.outCubic(k.seg(te, 0, 0.4)), { sq: 0.24, w: 12, a: 0.8 * (1 - k.seg(te, 0, 0.4)) });
    },
    draw(g, t, k, o) {
      const p = k.pal(o, 'sword'), s = k.swing(t, 0.13, 0.1, 0.34);
      k.crescent(g, p, Object.assign({ x: -104, y: 6, R: 176, a0: -2.45, a1: 1.06, sq: 0.86, rot: -0.06, w: 66, seed: 11, bris: 12, peak: 0.66 }, s));
      const te = t - 0.1; if (te < 0) return;
      k.cut(g, p, 26, 30, 1.32, 230, 9 * (1 - k.seg(te, 0.02, 0.3)), 1 - k.seg(te, 0.1, 0.34), 0, k.ease.outExpo(k.seg(te, 0, 0.08)));
      glint(g, k, p, 14, 4, 66, te / 0.28, 0.2);
      k.dust(g, -4, FLOOR + 4, k.seg(te, 0, 0.75), { n: 14, r: 118, size: 15, a: 0.5 });
      k.spray(g, p, te, { n: 16, seed: 5, x: 0, y: FLOOR - 4, ang: -Math.PI / 2, spread: 2.2, sp: [200, 520], life: [0.35, 0.75], size: [4, 8.5], drag: 1.6, grav: 1250, kind: 'chip', dark: '#5b6b84' });
      k.spray(g, p, te, { n: 20, seed: 8, x: 14, y: 10, ang: 0.4, spread: 2.4, sp: [240, 620], life: [0.2, 0.45], size: [1.5, 3], drag: 4 });
    },
  });
  const CUT3 = [{ x: -70, y: 34, R: 120, a0: -1.95, a1: 0.8, sq: 0.8, rot: 0.1, w: 24, seed: 21, m: [0.72, 150] }, { x: -58, y: -30, R: 118, a0: 1.85, a1: -0.85, sq: 0.8, rot: -0.16, w: 26, seed: 22, m: [-0.62, 160] }, { x: -44, y: -8, R: 176, a0: -2.6, a1: 1.15, sq: 0.42, rot: -0.06, w: 52, seed: 23, m: [0.06, 250] }];
  R('sw_combo', {
    dur: 1.0, hitAt: 0.07, anchor: 'center', demos: [{ i: 0 }, { i: 1 }, { i: 2 }],
    draw(g, t, k, o) {
      const p = k.pal(o, 'sword'), i = o.i || 0, c = CUT3[i], big = i === 2, s = k.swing(t, big ? 0.12 : 0.09, big ? 0.08 : 0.02, big ? 0.34 : 0.2);
      k.crescent(g, p, Object.assign({}, c, { bris: big ? 11 : 4 }, s));
      const te = t - 0.07; if (te < 0) return;
      const f = k.seg(te, 0.02, big ? 0.55 : 0.8); k.cut(g, p, 4, 0, c.m[0], c.m[1], (big ? 7 : 3.4) * (1 - f), 1 - f, 0, 1);
      if (big) { const f2 = k.seg(te, 0, 0.42); for (const j of [0, 1]) k.cut(g, p, 4, 0, CUT3[j].m[0], CUT3[j].m[1] * (1.1 + 0.3 * f2), 6 * (1 - f2), 1 - f2, 0, 1); k.spikes(g, p, 4, 0, k.seg(te, 0, 0.32), { n: 6, r0: 20, r1: 130, w: 7, seed: 4 }); }
      glint(g, k, p, 4, 0, big ? 70 : 34, te / (big ? 0.3 : 0.2), c.m[0]);
      k.spray(g, p, te, { n: big ? 22 : 8, seed: 31 + i, x: 4, y: 0, ang: c.m[0] * 0.8, spread: big ? 3.4 : 1.4, sp: [180, big ? 620 : 380], life: [0.16, 0.42], size: [1.2, big ? 2.9 : 2.1], drag: 4 });
    },
  });
  R('sw_rush', {
    dur: 1.4, benchLen: 0.5, anchor: 'ground', demo: { len: 0.4 },
    back(g, t, k, o) {
      const p = k.pal(o, 'sword'), L = o.len || 0.36, a = Math.min(1, t * 14) * (1 - k.seg(t, L, L + 0.16)); if (a <= 0) return; g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 13; i++) {
        const y = -14 - 158 * k.hash(i, 1), c = t / 0.16 + k.hash(i, 2), ph = c % 1, len = (120 + 190 * k.hash(i, 3)) * Math.min(1, t * 7), x = 6 - 110 * ph, w = 4 + 11 * k.hash(i, 4);
        const gr = g.createLinearGradient(x, 0, x - len, 0); gr.addColorStop(0, k.rgba(i % 3 ? p.main : p.lite, a * (1 - ph) * 0.9)); gr.addColorStop(1, k.rgba(p.deep, 0)); g.fillStyle = gr; g.beginPath(); g.moveTo(x, y - w / 2); g.lineTo(x - len, y); g.lineTo(x, y + w / 2); g.fill();
      }
    },
    draw(g, t, k, o) { const L = o.len || 0.36; if (t > L + 0.7) return false; k.dust(g, -30, 4, k.seg(t, 0, 0.6), { n: 9, r: 90, dir: -1, size: 12, a: 0.5 }); },
  });
  R('sw_dash', {
    dur: 0.85, hitAt: 0.05, anchor: 'center',
    draw(g, t, k, o) {
      const p = k.pal(o, 'sword'), run = k.ease.outExpo(k.seg(t, 0, 0.09)), te = t - 0.05, op = k.ease.outCubic(k.seg(te, 0.05, 0.2)), a = 1 - k.seg(te, 0.22, 0.6);
      k.cut(g, p, -40, 0, -0.045, 640, (3 + 13 * op) * (1 - k.seg(te, 0.18, 0.6)), a, k.seg(te, 0.1, 0.55) * 0.5, run);
      if (te < 0) return;
      for (let i = 0; i < 6; i++) { const dy = (i - 2.5) * 15 + 6 * k.hash(i, 1), f = k.seg(te, 0.02 + 0.02 * i, 0.4 + 0.02 * i); k.cut(g, p, 60 + 120 * f, dy, -0.045, 130 + 110 * k.hash(i, 2), 2.4 * (1 - f), (1 - f) * 0.9, 0, 1); }
      k.cone(g, p.main, -10, 0, -0.045, 260 * k.ease.outExpo(k.seg(te, 0, 0.2)), 0.34, 0.5 * (1 - k.seg(te, 0, 0.3)));
      glint(g, k, p, 6, 0, 62, te / 0.28, 0);
      k.spray(g, p, te, { n: 20, seed: 9, x: 10, ang: 0, spread: 0.8, sp: [320, 820], life: [0.18, 0.4], size: [1.4, 2.8], drag: 3.4, grav: 260 });
    },
  });
  R('sw_wave', {
    dur: 12, benchLen: 0.6, anchor: 'center',
    draw(g, t, k, o) {
      const P = o.pts; if (!P || !P.length) return t < 2; const p = k.pal(o, 'sword'), s = o.s || 1, end = o.end, T = o.now + Math.max(0, t - o.wall);
      const fade = end != null ? 1 - k.seg(T, end, end + 0.18) : 1; if (fade <= 0) return false;
      const h = P[P.length - 1], q = P[Math.max(0, P.length - 4)], dir = h[0] >= q[0] ? 1 : -1, grow = k.ease.outCubic(k.seg(T, 0, 0.12)), base = h[1] + 82 * s;
      const x0 = P[0][0], gr = g.createLinearGradient(h[0] - 210 * dir, 0, h[0], 0); g.globalCompositeOperation = 'lighter'; gr.addColorStop(0, k.rgba(p.deep, 0)); gr.addColorStop(1, k.rgba(p.main, 0.75 * fade));
      g.fillStyle = gr; const back = Math.min(210, Math.abs(h[0] - x0)); g.beginPath(); g.moveTo(h[0], base - 5); g.quadraticCurveTo(h[0] - back * 0.5 * dir, base - 3, h[0] - back * dir, base); g.quadraticCurveTo(h[0] - back * 0.5 * dir, base + 3, h[0], base + 5); g.fill();
      g.save(); g.translate(h[0], h[1]); g.scale(dir * s * grow, s * grow);
      for (let i = 2; i >= 0; i--) k.crescent(g, p, { x: -96 - i * 22, y: 0, R: 112 - i * 7, a0: -1.0, a1: 1.0, w: 40 - i * 9, peak: 0.5, sq: 1.02, a: fade * (i ? 0.34 / i : 1), seed: 40 + i, bris: i ? 0 : 7 });
      k.glow(g, 0, 0, 46, p.main, 0.45 * fade);
      for (let i = 0; i < 9; i++) { const c = T / 0.2 + k.hash(i, 5), ph = c % 1, y = (k.hash(i + 13 * Math.floor(c), 6) - 0.5) * 170; k.streak(g, -26 - 100 * ph - 30, y, -26 - 100 * ph, y, 1.5, i % 2 ? p.main : p.lite, fade * (1 - ph) * 0.9); }
      g.restore();
    },
  });
  R('sw_wave_hit', {
    dur: 0.6, hitAt: 0, anchor: 'center',
    draw(g, t, k, o) {
      const p = k.pal(o, 'sword'), f = k.seg(t, 0, 0.4);
      k.cut(g, p, 0, 0, 1.45, 250, 9 * (1 - f), 1 - f, 0, 1);
      for (const d of [-1, 1]) k.crescent(g, p, { x: -70 + 46 * k.ease.outCubic(f), y: d * 6, R: 104, a0: d * 0.08, a1: d * 1.25, w: 22 * (1 - f), peak: 0.35, a: 1 - f, seed: 44, bris: 3 });
      glint(g, k, p, 0, 0, 50, t / 0.26, 0.785);
      k.spray(g, p, t, { n: 18, seed: 12, ang: 0, spread: 2.2, sp: [200, 520], life: [0.2, 0.42], size: [1.3, 2.7], drag: 4 });
    },
  });
  R('sw_parry', {
    dur: 0.8, hitAt: 0, anchor: 'center',
    draw(g, t, k, o) {
      const p = k.PAL.gunner, b = k.pal(o, 'sword'), f = k.seg(t, 0, 0.36), e = k.ease.outExpo(f);
      for (let i = 0; i < 3; i++) { const ff = k.seg(t, i * 0.05, 0.36 + i * 0.07); if (ff > 0 && ff < 1) k.ring(g, i % 2 ? b.lite : b.main, 0, 0, 14 + (58 + i * 24) * k.ease.outExpo(ff), { w: 7 - i * 1.5, sq: 1, a: (1 - ff) * (0.95 - i * 0.2), side: Math.PI }); }
      g.globalCompositeOperation = 'lighter'; k.glow(g, 0, 0, 34, b.main, 0.8 * (1 - f));
      k.cut(g, b, 0, 0, -0.95, 150 * (0.5 + 0.5 * e), 5 * (1 - f), 1 - f, 0, 1); k.cut(g, p, 0, 0, 0.7, 120 * (0.5 + 0.5 * e), 4 * (1 - f), 1 - f, 0, 1);
      k.star4(g, 0, 0, 40 * (1 - f * 0.6), '#ffffff', 1 - f, 0.2, 0.12);
      k.spray(g, p, t, { n: 30, seed: 17, ang: -0.5, spread: 3.6, sp: [160, 560], life: [0.25, 0.7], size: [1.1, 2.3], drag: 2.2, grav: 900 });
    },
  });
  R('sw_riposte', {
    dur: 0.75, hitAt: 0.08, anchor: 'center',
    draw(g, t, k, o) {
      const p = k.pal(o, 'sword'), s = k.swing(t, 0.1, 0.06, 0.32);
      k.crescent(g, p, Object.assign({ x: -88, y: 6, R: 140, a0: 1.5, a1: -1.25, sq: 0.95, rot: 0.08, w: 40, seed: 27, bris: 8 }, s));
      const te = t - 0.08; if (te < 0) return; glint(g, k, p, 14, -6, 54, te / 0.26, 0.3);
      k.spray(g, k.PAL.gunner, te, { n: 10, seed: 19, x: 10, ang: -1.0, spread: 1.2, sp: [220, 480], life: [0.25, 0.5], size: [1.1, 2.1], drag: 3 });
      k.spray(g, p, te, { n: 12, seed: 18, x: 10, ang: -0.9, spread: 1.5, sp: [220, 560], life: [0.18, 0.4], size: [1.3, 2.6], drag: 4 });
    },
  });
  R('sw_focus', {
    dur: 3, benchLen: 1, anchor: 'ground', demo: { len: 0.8 },
    back(g, t, k, o) {
      const b = k.pal(o, 'sword'), p = k.PAL.power, L = o.len || 0.8, a = Math.min(1, t * 7) * (1 - k.seg(t, L, L + 0.12)); if (a <= 0) return;
      k.pool(g, 0, 2, 74, p.main, 0.8 * a);
      for (let i = 0; i < 16; i++) { const c = t / 0.42 + k.hash(i, 1), ph = c % 1, x = (k.hash(i + 31 * Math.floor(c), 2) - 0.5) * 132, h = 50 + 110 * k.hash(i, 3), y = -10 - 150 * ph, gr = g.createLinearGradient(0, y, 0, y + h * (1 - ph)); gr.addColorStop(0, k.rgba(i % 3 ? p.main : b.main, 0.85 * a * (1 - ph))); gr.addColorStop(1, k.rgba(p.deep, 0)); g.fillStyle = gr; const w = 2 + 4 * k.hash(i, 4); g.beginPath(); g.moveTo(x, y); g.lineTo(x + w / 2, y + h * (1 - ph)); g.lineTo(x - w / 2, y + h * (1 - ph)); g.fill(); }
    },
    draw(g, t, k, o) { const p = k.PAL.power, L = o.len || 0.8; if (t > L + 0.12) return false; const c = (t / 0.3) % 1, a = Math.min(1, t * 6) * (1 - k.seg(t, L, L + 0.12)); k.ring(g, p.main, 0, 2, k.lerp(112, 40, c), { sq: 0.24, w: 7, a: a * c }); },
  });
  const GL = []; for (let i = 0; i < 11; i++) { const q = i * K.TAU / 11 + K.hash(i, 71) * 0.4, L = 120 + 100 * K.hash(i, 72); GL.push(K.bolt(i * 23 + 9, Math.cos(q) * 18, Math.sin(q) * 18, Math.cos(q) * L, Math.sin(q) * L * 0.9, 0.12, 2)); }
  R('sw_crit', {
    dur: 1.2, hitAt: 0.1, anchor: 'center',
    back(g, t, k, o) {
      const p = k.PAL.power, te = t - 0.1; if (te < 0) return; const f = k.seg(te, 0, 0.5);
      k.burst(g, { deep: '#7a2a04', main: '#ff9a1e', lite: '#ffd34a', core: '#fff6c8' }, 6, 0, 150 * k.ease.outExpo(k.seg(te, 0, 0.16)), { n: 13, a: 1 - k.seg(te, 0.14, 0.42), seed: 6, inner: 0.52 });
      k.ring(g, p.main, 6, 0, 60 + 170 * k.ease.outCubic(f), { w: 16, a: 0.8 * (1 - f) });
    },
    draw(g, t, k, o) {
      const p = k.pal(o, 'sword'), gd = k.PAL.power, s = k.swing(t, 0.12, 0.1, 0.4), s2 = k.swing(t - 0.05, 0.11, 0.1, 0.4);
      k.crescent(g, p, Object.assign({ x: -96, y: 20, R: 178, a0: -2.2, a1: 0.95, sq: 0.8, rot: -0.1, w: 58, seed: 51, bris: 11 }, s));
      if (t > 0.05) k.crescent(g, { deep: gd.deep, main: gd.main, lite: gd.lite, core: gd.core }, Object.assign({ x: -84, y: -28, R: 172, a0: 1.9, a1: -0.95, sq: 0.8, rot: 0.12, w: 50, seed: 52, bris: 9 }, s2));
      const te = t - 0.1; if (te < 0) return; const a = 1 - k.seg(te, 0.12, 0.5), run = k.ease.outExpo(k.seg(te, 0, 0.1));
      g.globalCompositeOperation = 'lighter'; g.save(); g.translate(6, 0); for (const c of GL) { k.crack(g, c, run, 6, gd.main, 0.7 * a); k.crack(g, c, run, 2.6, '#ffffff', a); } g.restore();
      glint(g, k, gd, 6, 0, 104, te / 0.34, 0.1);
      k.spray(g, gd, te, { n: 26, seed: 14, x: 6, sp: [260, 760], life: [0.25, 0.6], size: [1.6, 3.4], drag: 3.4 });
      k.spray(g, { deep: p.deep, main: '#ffe9b0', lite: '#ffffff', core: '#fff' }, te, { n: 15, seed: 15, x: 6, sp: [180, 520], life: [0.4, 0.8], size: [4, 8], drag: 2, grav: 700, kind: 'chip' });
    },
  });
  R('sw_rise', {
    dur: 1.15, hitAt: 0.09, anchor: 'center',
    back(g, t, k, o) {
      const p = k.pal(o, 'sword'), te = t - 0.09; if (te < 0) return; const up = k.ease.outCubic(k.seg(te, 0, 0.35)), a = 1 - k.seg(te, 0.35, 0.9);
      const gr = g.createLinearGradient(0, FLOOR, 0, FLOOR - 330 * up); gr.addColorStop(0, k.rgba(p.main, 0.55 * a)); gr.addColorStop(1, k.rgba(p.deep, 0)); g.globalCompositeOperation = 'lighter'; g.fillStyle = gr; g.beginPath(); g.moveTo(-34, FLOOR); g.quadraticCurveTo(-52, FLOOR - 170 * up, -88, FLOOR - 330 * up); g.lineTo(98, FLOOR - 330 * up); g.quadraticCurveTo(62, FLOOR - 170 * up, 44, FLOOR); g.fill();
      for (let i = 0; i < 5; i++) { const ph = (te / 0.55 + i / 5) % 1, y = FLOOR - 300 * ph * up; k.ring(g, i % 2 ? p.lite : p.main, 5, y, 38 + 52 * ph, { sq: 0.26, w: 8, a: a * (1 - ph) * 0.9, side: -1.57 }); }
    },
    draw(g, t, k, o) {
      const p = k.pal(o, 'sword'), s = k.swing(t, 0.13, 0.08, 0.36), te = t - 0.09;
      k.crescent(g, p, Object.assign({ x: -78, y: -30, R: 158, a0: 1.72, a1: -1.35, sq: 1.12, rot: 0.02, w: 46, seed: 61, bris: 9 }, s));
      if (te < 0) return; glint(g, k, p, 8, 10, 56, te / 0.26, 0);
      g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 12; i++) { const c = te / 0.32 + k.hash(i, 1), ph = c % 1, a = (1 - k.seg(te, 0.4, 0.85)) * (1 - ph), x = 5 + (k.hash(i, 2) - 0.5) * 120, y = FLOOR - 20 - 260 * ph; k.streak(g, x, y + 40, x, y, 1.6, i % 2 ? p.main : p.lite, a * 0.85); }
      k.dust(g, 0, FLOOR + 4, k.seg(te, 0, 0.6), { n: 10, r: 80, a: 0.45 });
    },
  });
  R('land', {
    dur: 0.75, hitAt: 0, anchor: 'ground',
    back(g, t, k, o) { const f = k.seg(t, 0, 0.36); k.ring(g, '#b9c8dc', 0, 2, 20 + 95 * k.ease.outCubic(f), { sq: 0.22, w: 9, a: 0.7 * (1 - f) }); },
    draw(g, t, k, o) { k.dust(g, 0, 6, k.seg(t, 0, 0.72), { n: 14, r: 92, size: 14, a: 0.6, seed: 5 }); k.spray(g, k.PAL.sword, t, { n: 7, seed: 6, y: 0, ang: -1.57, spread: 2.3, sp: [90, 240], life: [0.25, 0.5], size: [2, 4], grav: 900, drag: 1.5, kind: 'chip', dark: '#5b6b84' }); },
  });
})();

// base/vfx_free/fx/mage_cast.js

(function () {
  'use strict';
  const R = VFXFree.register, K = VFXFree.kit, { TAU, hash, seg, ease, lerp, rgba } = K, SQ = 0.27, HP = Math.PI / 2;
  const P = K.PAL, EL = {
    arcane: { p: P.mage, acc: '#ffd9ff' }, fire: { p: P.fire, acc: '#ffd84a' }, ice: { p: P.ice, acc: '#f0fcff' }, thunder: { p: { deep: '#5a2be0', main: '#ffd93d', lite: '#fff6b8', core: '#ffffff' }, acc: '#dcc4ff' },
    heal: { p: P.heal, acc: '#eaffa8' }, shield: { p: P.shield, acc: '#ffffff' }, tide: { p: { deep: '#0a6d80', main: '#3fe4dc', lite: '#d0fff8', core: '#ffffff' }, acc: '#ffdc7a' },
    star: { p: { deep: '#4a22b8', main: '#c79cff', lite: '#ffe9b0', core: '#ffffff' }, acc: '#ffd35a' },
  };
  const GLYPH = [3, 8, 9, 11, 6, 7, 2];
  const elOf = o => EL[o.el] || EL.arcane;
  const shafts = new Map();
  function shaft(g, c, x, y, w, h, a) {
    if (a <= 0.01 || h === 0) return;
    let s = shafts.get(c);
    if (!s) {
      s = document.createElement('canvas'); s.width = 32; s.height = 96; const q = s.getContext('2d'), v = K.hexRgb(c), im = q.createImageData(32, 96);
      for (let j = 0; j < 96; j++) for (let i = 0; i < 32; i++) { const u = (i - 15.5) / 16, d = j / 95, n = (j * 32 + i) * 4; im.data[n] = v[0]; im.data[n + 1] = v[1]; im.data[n + 2] = v[2]; im.data[n + 3] = 255 * Math.pow(Math.max(0, 1 - u * u), 2) * Math.pow(d, 1.7) * (d > 0.96 ? (1 - d) / 0.04 : 1); }
      q.putImageData(im, 0, 0); shafts.set(c, s);
    }
    g.globalAlpha = Math.min(1, a); if (h > 0) g.drawImage(s, x - w / 2, y - h, w, h); else { g.save(); g.translate(x, y); g.scale(1, -1); g.drawImage(s, -w / 2, h, w, -h); g.restore(); } g.globalAlpha = 1;
  }
  function arcBand(g, c, r, w, q0, q1, a, near, taper) {
    if (a <= 0.01 || Math.abs(q1 - q0) < 0.02 || w < 0.1) return;
    const n = Math.max(5, Math.ceil(Math.abs(q1 - q0) / TAU * 54)), th = s => w * (0.5 + 0.5 * Math.sin((q0 + (q1 - q0) * s) * near)) * (taper ? Math.sin(Math.PI * Math.min(1, s * 1.02)) : 1) + w * (taper ? 0 : 0.28);
    g.fillStyle = rgba(c, a); g.beginPath();
    for (let i = 0; i <= n; i++) { const q = lerp(q0, q1, i / n), d = r + th(i / n) * 0.35; i ? g.lineTo(Math.cos(q) * d, Math.sin(q) * d) : g.moveTo(Math.cos(q) * d, Math.sin(q) * d); }
    for (let i = n; i >= 0; i--) { const q = lerp(q0, q1, i / n), d = r - th(i / n) * 0.65; g.lineTo(Math.cos(q) * d, Math.sin(q) * d); }
    g.closePath(); g.fill();
  }
  const FIG = {
    fire: [6, g => { g.moveTo(0.2, -0.13); g.bezierCurveTo(0.5, -0.42, 0.78, -0.2, 1.0, 0.22); g.bezierCurveTo(0.76, 0.02, 0.62, 0.02, 0.56, 0.14); g.bezierCurveTo(0.5, 0.0, 0.36, 0.02, 0.24, 0.14); }],
    ice: [6, g => { g.moveTo(0.1, -0.05); g.lineTo(1.0, 0); g.lineTo(0.1, 0.05); for (const [u, l] of [[0.42, 0.26], [0.66, 0.2]]) for (const s of [-1, 1]) { g.moveTo(u - 0.05, 0); g.lineTo(u + l * 0.62, s * l); g.lineTo(u + 0.06, 0); } }],
    thunder: [4, g => { g.moveTo(0.12, -0.1); g.lineTo(0.56, -0.3); g.lineTo(0.5, -0.07); g.lineTo(1.0, -0.13); g.lineTo(0.42, 0.26); g.lineTo(0.5, 0.03); g.lineTo(0.12, 0.12); }],
    heal: [8, (g, i) => { const L = i % 2 ? 0.7 : 1, w = i % 2 ? 0.2 : 0.27; g.moveTo(0.14, 0); g.quadraticCurveTo(0.5 * L, -w * 1.5, L, 0); g.quadraticCurveTo(0.5 * L, w * 1.5, 0.14, 0); }],
    shield: [6, g => { g.moveTo(0.98, 0); g.lineTo(0.49, 0.849); g.lineTo(0.41, 0.71); g.lineTo(0.82, 0); g.moveTo(0.6, 0); g.lineTo(0.3, 0.52); g.lineTo(0.12, 0.2); g.lineTo(0.24, 0); }],
    tide: [3, g => { g.arc(0, 0, 0.95, -0.2, 1.75); g.bezierCurveTo(0.2, 0.62, 0.62, 0.5, 0.55, 0.16); g.bezierCurveTo(0.5, -0.06, 0.24, -0.02, 0.3, 0.2); g.bezierCurveTo(0.0, 0.02, 0.4, -0.5, 0.93, -0.19); }],
    star: [5, g => { g.moveTo(0.99, 0); g.lineTo(0.31, 0.22); g.lineTo(0.12, 0); g.lineTo(0.31, -0.22); }],
    arcane: [7, g => { g.moveTo(0.99, 0); g.lineTo(0.42, 0.2); g.lineTo(0.2, 0.02); g.lineTo(0.42, -0.2); }],
  };
  function figure(g, el, r, rot, c, a, f) {
    const [n, path] = FIG[el] || FIG.arcane; if (a <= 0.01) return; g.fillStyle = rgba(c, a);
    for (let i = 0; i < n; i++) { const e = ease.outBack(seg(f, i / n * 0.5, i / n * 0.5 + 0.5)); if (e <= 0) continue; g.save(); g.rotate(rot + i * TAU / n); g.scale(r * e, r * e); g.beginPath(); path(g, i); g.closePath(); g.fill(); g.restore(); }
  }
  function sigil(g, k, o) {
    const { r, el, t, f, a, hot, w, near, sq } = o, E = EL[el] || EL.arcane, p = E.p, m = P.mage, spin = t * 0.5;
    g.save(); if (o.tilt) g.rotate(o.tilt); g.scale(1, sq);
    g.globalCompositeOperation = 'source-over'; k.glow(g, 0, 0, r * 0.66, '#0d0630', 0.6 * a);
    g.globalCompositeOperation = 'lighter';
    k.glow(g, 0, 0, r * 0.62 * f, m.deep, 0.8 * a); k.glow(g, 0, 0, r * (0.3 + 0.3 * hot) * f, p.main, (0.3 + 0.6 * hot) * a);
    const q0 = -HP * near, half = Math.PI * ease.inOutSine(seg(f, 0, 0.6));
    for (const s of [-1, 1]) {
      g.globalCompositeOperation = 'lighter'; arcBand(g, m.deep, r, 18 * w, q0, q0 + s * half, 0.85 * a, near); g.globalCompositeOperation = 'source-over'; arcBand(g, m.main, r, 8 * w, q0, q0 + s * half, a, near); arcBand(g, p.main, r * 0.945, 5.6 * w, q0, q0 + s * half, a, near); arcBand(g, hot > 0.3 ? p.core : p.lite, r * 0.97, 2.2 * w, q0, q0 + s * half, a, near); g.globalCompositeOperation = 'lighter';
      if (half < 3.1 && half > 0) { const q = q0 + s * half; k.glow(g, Math.cos(q) * r, Math.sin(q) * r, 17, p.lite, a); k.glow(g, Math.cos(q) * r, Math.sin(q) * r, 7, '#ffffff', a); }
    }
    g.globalCompositeOperation = 'source-over';
    const fb = seg(f, 0.45, 0.8);
    for (let i = 0; i < 5; i++) { const q = spin * 1.5 + i * TAU / 5, L = (0.5 + 0.34 * hash(i, 3)) * fb; arcBand(g, i % 2 ? m.main : p.main, r * (1.13 + 0.02 * (i % 2)), 10 * w, q, q + L, 0.95 * a, near, 1); }
    arcBand(g, p.main, r * 0.63, 6.5 * w, -spin, -spin + TAU * seg(f, 0.35, 0.75), 0.95 * a, near);
    const N = 11; for (let i = 0; i < N; i++) { const e = seg(f, 0.4 + i / N * 0.4, 0.55 + i / N * 0.4), q = spin * 0.6 + i * TAU / N; if (e > 0) k.sign(g, GLYPH[(i * 3 + (el ? el.length : 0)) % GLYPH.length], Math.cos(q) * r * 0.81, Math.sin(q) * r * 0.81, r * 0.092 * (1.7 - 0.7 * e), q + HP, i % 3 ? p.lite : E.acc, a * e, 2.7 * w); }
    figure(g, el, r * 0.57, -spin * 0.8, p.main, 0.92 * a, seg(f, 0.4, 1)); figure(g, el, r * 0.43, -spin * 0.8, hot > 0.4 ? p.core : p.lite, (0.6 + 0.4 * hot) * a, seg(f, 0.5, 1));
    g.globalCompositeOperation = 'lighter'; k.glow(g, 0, 0, r * 0.15, p.core, (0.5 + 0.5 * hot) * a * f);
    g.restore();
  }
  function life(t, L, inn, out) { const x = seg(t, L, L + out); return { f: seg(t, 0, inn), x, a: Math.min(1, t * 9) * (1 - ease.inQuad(x)), hot: Math.max(ease.inQuad(seg(t, L - 0.22, L)), 0) * (1 - x) }; }
  R('mg_circle', {
    dur: 9, benchLen: 1.2, anchor: 'ground', demos: ['fire', 'ice', 'thunder', 'heal', 'shield', 'tide', 'star'].map(el => ({ el, len: 0.8 })),
    back(g, t, k, o) {
      const L = o.len || 0.8, q = life(t, L, Math.min(0.42, L * 0.8), 0.34); if (q.x >= 1) return; const r = (o.r || 104) * (1 + 0.14 * ease.outCubic(q.x)), E = elOf(o), p = E.p;
      sigil(g, k, { r, el: o.el, t, f: q.f, a: q.a, hot: q.hot, w: 1 - 0.7 * q.x, near: 1, sq: SQ });
      const up = seg(q.f, 0.3, 1) * (1 + 0.7 * ease.outCubic(q.x) + 0.3 * q.hot);
      for (let i = 0; i < 19; i++) { const s = (i + 0.5) / 19, a = Math.PI * (1 + s), n = K.noise(i * 0.63, t * 1.9 + 3), h = (34 + 104 * n * n * 1.7) * up; shaft(g, i % 4 === 1 ? P.mage.main : p.main, Math.cos(a) * r, Math.sin(a) * r * SQ + 2, 31, h, q.a * (0.5 + 0.3 * q.hot)); if (i % 3 === 0) shaft(g, p.lite, Math.cos(a) * r, Math.sin(a) * r * SQ + 1, 7, h * 1.18, q.a * 0.8); }
      flakes(g, k, t, L, E, r, q.a * q.f, 0);
    },
    draw(g, t, k, o) {
      const L = o.len || 0.8; if (t > L + 0.36) return false; const q = life(t, L, Math.min(0.42, L * 0.8), 0.34), r = (o.r || 104) * (1 + 0.14 * ease.outCubic(q.x)), E = elOf(o);
      g.globalCompositeOperation = 'lighter'; const up = seg(q.f, 0.3, 1) * (1 + 0.5 * q.x);
      for (let i = 0; i < 13; i++) { const a = Math.PI * (i + 0.5) / 13, n = K.noise(i * 0.7 + 9, t * 2.1), h = (15 + 34 * n) * up * (0.5 + 0.7 * Math.abs(Math.cos(a))); shaft(g, E.p.main, Math.cos(a) * r, Math.sin(a) * r * SQ + 3, 27, h, q.a * (Math.cos(a) < -0.45 ? 0.14 : 0.42)); }
      flakes(g, k, t, L, E, r, q.a * q.f, 1);
    },
  });
  function flakes(g, k, t, L, E, r, a, front) {
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 24; i++) {
      const per = 0.75 + 0.5 * hash(i, 1), c = t / per + hash(i, 2), ph = c % 1, n = Math.floor(c); if (t - ph * per < 0.08 || t - ph * per > L) continue;
      const q = hash(i + n * 29, 4) * TAU, s = Math.sin(q); if ((s > 0) !== !!front) continue;
      const x = Math.cos(q) * r * (0.96 - 0.1 * ph), side = Math.min(1, Math.abs(x) / 62), y = s * r * SQ - (front ? 24 + 74 * side : 150) * ease.outQuad(ph), al = a * ease.bump(ph, 0.2);
      if (i % 3 === 0) { k.sign(g, GLYPH[(i / 3 + n) % GLYPH.length], x, y, 6.4 * (1 - 0.35 * ph), 0.5 * Math.sin(t * 2 + i), E.p.main, al * 0.55, 5); k.sign(g, GLYPH[(i / 3 + n) % GLYPH.length], x, y, 6.4 * (1 - 0.35 * ph), 0.5 * Math.sin(t * 2 + i), i % 2 ? E.p.lite : E.acc, al, 2); }
      else { k.glow(g, x, y, 3.4 * (1 - 0.4 * ph), E.p.main, al * 0.9); k.glow(g, x, y, 1.4, E.p.core, al); }
    }
  }
  R('mg_sky', {
    dur: 9, benchLen: 1.4, anchor: 'center', demos: [{ el: 'thunder', len: 0.9 }, { el: 'fire', len: 0.9, r: 132, punch: 1 }],
    back(g, t, k, o) {
      const L = o.len || 0.9, q = life(t, L, Math.min(0.5, L * 0.7), o.punch ? 0.5 : 0.4); if (q.x >= 1) return; const E = elOf(o), p = E.p, r = (o.r || 112) * (1 + 0.2 * ease.outCubic(q.x)), sq = 0.29;
      g.save(); if (o.tilt) g.rotate(o.tilt);
      for (let i = 0; i < 17; i++) { const a = Math.PI * (i + 0.5) / 17, n = K.noise(i * 0.6, t * 2.3 + 5); shaft(g, i % 3 ? p.main : P.mage.main, Math.cos(a) * r, Math.sin(a) * r * sq, 32, -(20 + 90 * n) * q.f * (1 + 0.6 * q.hot), q.a * 0.42); }
      if (!o.punch || q.x <= 0) sigil(g, k, { r, el: o.el, t: t * 1.3, f: q.f, a: q.a, hot: q.hot, w: 1.12 * (1 - 0.75 * q.x), near: -1, sq });
      else {
        const R0 = o.r || 112, e = ease.outCubic(q.x), dt = t - L;
        for (let i = 0; i < 11; i++) { const a0 = i * TAU / 11 + t * 0.6, w = 0.34 + 0.16 * hash(i, 21), d = (26 + 74 * hash(i, 22)) * e; g.save(); g.translate(Math.cos(a0 + w / 2) * d, Math.sin(a0 + w / 2) * d * sq + 210 * dt * dt * (0.6 + hash(i, 23))); g.rotate((hash(i, 24) - 0.5) * 1.5 * e); g.scale(1, sq * (1 - 0.7 * e * hash(i, 25))); g.globalCompositeOperation = 'source-over'; arcBand(g, P.mage.main, R0, 11, a0, a0 + w, q.a, -1); arcBand(g, p.main, R0 * 0.94, 8, a0, a0 + w, q.a, -1); if (i % 2) arcBand(g, p.main, R0 * 0.62, 7, a0, a0 + w * 1.4, q.a, -1); arcBand(g, p.core, R0 * 0.97, 3, a0, a0 + w, q.a, -1); g.restore(); }
        g.save(); g.scale(1, sq); figure(g, o.el, R0 * 0.57 * (1 + e), -t * 0.5, p.main, 0.9 * Math.pow(1 - q.x, 3), 1); g.restore();
      }
      g.globalCompositeOperation = 'lighter';
      if (o.el === 'thunder') { const n = Math.floor(t * 20); for (let i = 0; i < 4; i++) { if (hash(n + i * 7, 5) > 0.35 + 0.6 * seg(t, 0.1, L)) continue; const a0 = hash(n * 3 + i, 6) * TAU, a1 = a0 + 0.7 + hash(n + i, 7) * 1.4; zap(g, k, n * 13 + i, Math.cos(a0) * r, Math.sin(a0) * r * sq, Math.cos(a1) * r * 0.62, Math.sin(a1) * r * 0.62 * sq + 6, 2.2, q.a, i % 3 ? p.lite : E.acc, i % 3 ? p.main : P.mage.main); } }
      else if (o.el === 'fire') for (let i = 0; i < 20; i++) { const per = 0.6 + 0.4 * hash(i, 1), c = t / per + hash(i, 2), ph = c % 1, n = Math.floor(c), a = hash(i + 31 * n, 3) * TAU; if (t - ph * per < 0.1) continue; const x = Math.cos(a) * r * 0.96, y = Math.sin(a) * r * sq + 100 * ph * ph + 6, al = q.a * (1 - ph); k.streak(g, x, y - 9, x, y, 2.4 * (1 - ph * 0.5), ph < 0.4 ? E.acc : p.main, al); }
      if (o.punch && q.x > 0) { k.ring(g, p.lite, 0, 0, r * 0.4 + r * 0.9 * ease.outCubic(q.x), { sq, w: 20 * (1 - q.x), a: 1 - q.x, side: HP }); k.spray(g, p, t - L, { n: 20, seed: 4, ang: HP, spread: 5, sp: [140, 420], life: [0.25, 0.5], size: [1.6, 3], drag: 3, grav: 500 }); }
      g.restore();
    },
    draw(g, t, k, o) { if (t > (o.len || 0.9) + 0.52) return false; },
  });
  function zap(g, k, seed, x0, y0, x1, y1, w, a, c, halo) { const pts = k.bolt(seed, x0, y0, x1, y1, 0.3, 4); g.lineJoin = 'round'; k.polyline(g, pts); g.strokeStyle = rgba(halo, 0.5 * a); g.lineWidth = w * 3.4; g.stroke(); g.strokeStyle = rgba(c, a); g.lineWidth = w; g.stroke(); }
  const RIME = []; for (let i = 0; i < 12; i++) { const q = i * TAU / 12, L = i % 2 ? 0.62 : 1; RIME.push({ q, L, side: [0.34, 0.55, 0.74].map((u, j) => [u, 0.3 * (1 - u * 0.55) * (0.7 + 0.6 * hash(i * 3 + j, 8))]) }); }
  R('mg_mark', {
    dur: 9, benchLen: 1.2, anchor: 'ground', demos: [{ el: 'ice', len: 0.8 }, { el: 'fire', len: 0.9 }],
    back(g, t, k, o) {
      const L = o.len || 0.8, x = seg(t, L, L + 0.22); if (x >= 1) return; const E = elOf(o), p = E.p, r = o.r || 92, f = ease.outCubic(seg(t, 0, Math.min(0.5, L * 0.7))), a = Math.min(1, t * 8) * (1 - x), prog = seg(t, 0, L);
      g.save(); g.scale(1, SQ);
      if (o.el === 'ice') {
        g.globalCompositeOperation = 'source-over'; g.fillStyle = rgba('#8fd0f4', 0.3 * a); g.beginPath(); for (let i = 0; i <= 44; i++) { const q = i / 44 * TAU, rr = r * f * (0.8 + 0.5 * K.noise(Math.cos(q) * 2.4 + 5, Math.sin(q) * 2.4 + 5)); i ? g.lineTo(Math.cos(q) * rr, Math.sin(q) * rr) : g.moveTo(Math.cos(q) * rr, Math.sin(q) * rr); } g.fill();
        g.globalCompositeOperation = 'lighter'; k.glow(g, 0, 0, r * 0.6 * f, p.deep, 0.9 * a);
        for (const pass of [[p.main, 1.9, 0.6], [p.core, 0.8, 1]]) { g.fillStyle = rgba(pass[0], pass[2] * a); g.beginPath(); for (const s of RIME) { const l = r * s.L * f, ca = Math.cos(s.q), sa = Math.sin(s.q), w = 3.4 * pass[1], at = (u, v) => [ca * u - sa * v, sa * u + ca * v]; g.moveTo(...at(4, -w)); g.lineTo(...at(l, 0)); g.lineTo(...at(4, w)); for (const [u, b] of s.side) for (const d of [-1, 1]) { const e = seg(f, u, u + 0.22) * b * r * s.L; if (e <= 0) continue; const z = u * l; g.moveTo(...at(z - w * 0.6, 0)); g.lineTo(...at(z + e * 0.75, d * e)); g.lineTo(...at(z + w * 0.7, 0)); } } g.fill(); }
      } else {
        g.globalCompositeOperation = 'source-over'; k.glow(g, 0, 0, r * (0.3 + 0.5 * prog), '#0a0204', (0.45 + 0.5 * prog) * a);
        g.globalCompositeOperation = 'lighter'; k.glow(g, 0, 0, r * 0.7, p.deep, 0.75 * a * f);
        const pulse = 0.5 + 0.5 * Math.sin(20 * prog * prog + 6 * t); arcBand(g, p.deep, r, 18, 0, TAU * f, 0.9 * a, 1); arcBand(g, p.main, r, 8 + 4 * pulse, 0, TAU * f, a, 1);
        const c = (prog * prog * 5 + prog * 2) % 1;
        for (let i = 0; i < 6; i++) { const q = i * TAU / 6 + 0.3 * t, d = lerp(r * 1.42, r * 0.5, ease.inQuad(c)), al = a * Math.sin(Math.PI * Math.min(1, c * 1.05)); g.save(); g.rotate(q); g.translate(d, 0); g.fillStyle = rgba(p.main, al); g.beginPath(); g.moveTo(-20, 0); g.lineTo(16, -21); g.lineTo(7, 0); g.lineTo(16, 21); g.fill(); g.fillStyle = rgba(E.acc, al); g.beginPath(); g.moveTo(-14, 0); g.lineTo(9, -13); g.lineTo(3, 0); g.lineTo(9, 13); g.fill(); g.restore(); }
      }
      g.restore();
      for (let i = 0; i < 13; i++) { const q = Math.PI * (1 + (i + 0.5) / 13), n = K.noise(i * 0.7 + 2, t * 2); shaft(g, p.main, Math.cos(q) * r * f, Math.sin(q) * r * SQ * f, 28, (18 + 56 * n) * f * (0.6 + 0.8 * prog), a * 0.45); }
    },
    draw(g, t, k, o) {
      const L = o.len || 0.8; if (t > L + 0.24) return false; const p = elOf(o).p, r = o.r || 92, a = Math.min(1, t * 6) * (1 - seg(t, L, L + 0.22)), ice = o.el === 'ice'; g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 15; i++) { const per = 0.5 + 0.4 * hash(i, 1), c = t / per + hash(i, 2), ph = c % 1, n = Math.floor(c); if (t - ph * per < 0.05) continue; const q = hash(i + 17 * n, 3) * Math.PI, x = Math.cos(q) * r * 0.95, y = Math.sin(q) * r * SQ - 58 * ph, al = a * ease.bump(ph, 0.25); if (ice) { k.star4(g, x, y, 5.5, p.lite, al, 0.6, 0.2); k.glow(g, x, y, 3, p.main, al * 0.7); } else { k.glow(g, x, y, 3.4, p.main, al); k.glow(g, x, y, 1.5, '#ffe6a0', al); } }
    },
  });
  K.shaft = K.shaft || shaft; K.arcBand = K.arcBand || arcBand;
})();

// base/vfx_free/fx/mage_spell.js

(function () {
  'use strict';
  const R = VFXFree.register, K = VFXFree.kit, { TAU, hash, seg, ease, lerp, rgba, fly } = K, SQ = 0.27, HP = Math.PI / 2;
  function crystal(g, x, y, ang, L, W, a, dark, roll) {
    if (L < 2 || a <= 0.01) return; const r = W * (0.06 + 0.2 * (roll || 0)), s = L * 0.7;
    g.save(); g.translate(x, y); g.rotate(ang); g.globalAlpha = Math.min(1, a); g.globalCompositeOperation = 'source-over';
    const poly = (c, ...p) => { g.fillStyle = c; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.fill(); };
    poly(dark ? '#5fb4ea' : '#a9e3ff', 0, -W * 0.36, s, -W * 0.5, s * 1.03, r, 0, r);
    poly(dark ? '#17508f' : '#3a8fd6', 0, r, s * 1.03, r, s, W * 0.5, 0, W * 0.36);
    poly(dark ? '#bfeaff' : '#ffffff', s, -W * 0.5, L, 0, s * 1.03, r); poly(dark ? '#3a86c8' : '#79c8f5', s * 1.03, r, L, 0, s, W * 0.5);
    g.strokeStyle = '#ffffff'; g.lineWidth = Math.max(0.7, W * 0.07); g.beginPath(); g.moveTo(0, -W * 0.34); g.lineTo(s, -W * 0.48); g.lineTo(L, 0); g.stroke();
    g.restore();
  }
  R('mg_release', {
    dur: 0.42, hitAt: 0, anchor: 'center', demos: [{ el: 'fire' }, { el: 'ice' }, { el: 'thunder' }],
    draw(g, t, k, o) {
      const p = k.PAL[o.el] || k.PAL.mage, m = k.PAL.mage, f = seg(t, 0, 0.36), e = ease.outExpo(f), a = 1 - f, q = o.ang == null ? 0.42 : o.ang; g.globalCompositeOperation = 'lighter';
      g.save(); g.rotate(q); g.scale(0.36, 1); for (const [c, x, r, d] of [[m.main, 20, 58, 0], [p.main, 120, 42, 0.03], [p.lite, 230, 24, 0.06]]) { const ff = seg(t, d, 0.3 + d), ee = ease.outExpo(ff); if (ff > 0 && ff < 1) k.ring(g, c, x + 90 * ee, 0, r * (0.35 + 0.65 * ee), { w: 15 * (1 - ff), a: 1 - ff, side: 0 }); } g.restore();
      for (let i = 0; i < 5; i++) { const z = q + (i - 2) * 0.36, d = 34 + 62 * e * (0.7 + 0.5 * hash(i, 2)); k.sign(g, [7, 3, 8, 9, 11][i], Math.cos(z) * d, Math.sin(z) * d, 6, i, p.lite, a, 2); }
      k.cone(g, p.main, 0, 0, q, 130 * e, 0.42, 0.7 * a); k.glow(g, 0, 0, 34 * (1 - 0.5 * f), p.main, 0.9 * a); k.star4(g, 0, 0, 42 * (1 - f * 0.5), p.core, a * a, q, 0.12);
      k.spray(g, p, t, { n: 10, seed: 6, ang: q, spread: 1.1, sp: [180, 460], life: [0.16, 0.36], size: [1.4, 2.6], drag: 4 });
    },
  });
  R('mg_lance', {
    dur: 12, benchLen: 0.8, anchor: 'center', demo: { i: 2 },
    draw(g, t, k, o) {
      const S = o.pts; if (!S || !S.length) return t < 2; const p = k.PAL.ice, end = o.end, T = o.now + Math.max(0, t - o.wall); if (end != null && T > end + 0.6) return false;
      const h = S[S.length - 1], q = S[Math.max(0, S.length - 5)], ang = S.length > 1 ? Math.atan2(h[1] - q[1], h[0] - q[0]) : 0.4, s = (o.s || 1) * (o.i === 2 ? 1.18 : 0.94), born = S[0][2], sd = (o.i || 0) * 40;
      g.globalCompositeOperation = 'source-over';
      for (let i = 0; i < S.length; i += 2) { const age = T - S[i][2], lf = 0.34 + 0.2 * hash(i + sd, 1); if (age <= 0 || age > lf) continue; const f = age / lf, r = s * lerp(9, 25, ease.outQuad(f)); k.puff(g, S[i][0] - Math.cos(ang) * 60 * s, S[i][1] - Math.sin(ang) * 60 * s + (hash(i, 2) - 0.5) * 12 + 14 * f, r, i, '#a8dcf6', 0.5 * (1 - f) * Math.min(1, f * 6), i); }
      for (let i = 0; i < S.length; i++) { const age = T - S[i][2] - 0.02, lf = 0.3 + 0.28 * hash(i + sd, 3); if (age <= 0 || age > lf) continue; const f = age / lf, v = 60 + 90 * hash(i, 4), [x, y] = fly(S[i][0] - Math.cos(ang) * 40 * s, S[i][1] - Math.sin(ang) * 40 * s, (hash(i + sd, 5) - 0.3) * v, (hash(i + sd, 6) - 0.7) * v, age, 1.5, 620); k.chip(g, x, y, s * (2 + 3.2 * hash(i + sd, 7)) * (1 - f * 0.4), age * 14 + i, i, i % 3 ? p.main : p.lite, 1 - f); }
      if (end != null) return;
      g.save(); g.translate(h[0], h[1]); g.rotate(ang); const grow = ease.outBack(seg(T, born, born + 0.09)); g.scale(s * grow, s * grow); g.globalCompositeOperation = 'lighter';
      const reach = Math.min(190, Math.hypot(h[0] - S[0][0], h[1] - S[0][1]) / s + 20);
      for (const [w, c, a, l] of [[15, p.deep, 0.6, 1], [8, p.main, 0.6, 0.78]]) { const gr = g.createLinearGradient(-30, 0, -30 - reach * l, 0); gr.addColorStop(0, rgba(c, a)); gr.addColorStop(1, rgba(c, 0)); g.fillStyle = gr; g.beginPath(); g.moveTo(-10, -w); g.quadraticCurveTo(-70, -w * 0.7, -30 - reach * l, 0); g.quadraticCurveTo(-70, w * 0.7, -10, w); g.fill(); }
      k.glow(g, -28, 0, 34, p.deep, 0.8);
      const roll = Math.sin(T * 17 + (o.i || 0) * 2);
      crystal(g, -46, -5, Math.PI + 0.42, 34, 9, 1, 0, roll); crystal(g, -46, 5, Math.PI - 0.42, 30, 9, 1, 1, -roll); crystal(g, -62, 0, Math.PI, 52, 11, 1, 1, roll);
      crystal(g, -72, 0, 0, 92, 23, 1, 0, roll);
      g.globalCompositeOperation = 'lighter'; k.glow(g, 12, 0, 15, p.main, 0.9); k.star4(g, 17, 0, 20 + 5 * Math.sin(T * 40), p.core, 0.95, 0, 0.12);
      g.restore();
    },
  });
  function needles(g, k, p, n, r, len, w, a, sd) { g.globalCompositeOperation = 'source-over'; for (let i = 0; i < n; i++) { const q = (i + 0.7 * hash(i, sd)) * TAU / n, d = r * (0.8 + 0.4 * hash(i, sd + 1)), l = len * (0.55 + 0.8 * hash(i, sd + 2)); k.shard(g, Math.cos(q) * d, Math.sin(q) * d, q, l, w, i % 3 ? p.main : p.lite, a); } g.globalCompositeOperation = 'lighter'; }
  const BLOOM = [[[-0.9, 40], [-0.25, 56], [0.45, 44], [1.3, 30], [2.7, 34]], [[-1.6, 32], [-0.7, 46], [0.1, 58], [0.85, 42], [-2.6, 32]], [[-2.5, 52], [-1.75, 62], [-1.0, 84], [-0.35, 104], [0.3, 96], [0.95, 72], [1.7, 48], [2.6, 50]]];
  R('mg_lance_hit', {
    dur: 0.95, benchLen: 0.75, hitAt: 0, anchor: 'center', demos: [{ i: 0 }, { i: 1 }, { i: 2 }],
    back(g, t, k, o) {
      if (o.i !== 2) return; const p = k.PAL.ice, f = seg(t, 0, 0.4); k.burst(g, { deep: '#123c78', main: '#4aa8ea', lite: '#a8e4ff', core: '#eafaff' }, 0, 0, 128 * ease.outExpo(seg(t, 0, 0.14)), { n: 12, a: 1 - seg(t, 0.1, 0.32), seed: 8, inner: 0.42 });
      needles(g, k, p, 20, 58 + 116 * ease.outCubic(f), 46 * (1 - f * 0.5), 11, 1 - f, 9);
    },
    draw(g, t, k, o) {
      const p = k.PAL.ice, i = o.i || 0, big = i === 2, hold = big ? 0.3 : 0.17, brk = seg(t, hold, hold + 0.16), sc = big ? 1 : 0.92, ang = o.ang || 0.4;
      if (t > (big ? 0.95 : 0.62)) return false;
      g.globalCompositeOperation = 'source-over'; for (let j = 0; j < (big ? 8 : 4); j++) { const f = seg(t, 0.02, big ? 0.85 : 0.5); if (f <= 0 || f >= 1) continue; const q = j * 2.4 + i; k.puff(g, Math.cos(q) * 50 * sc * ease.outCubic(f), Math.sin(q) * 34 * sc * ease.outCubic(f) + 10 * f, (big ? 40 : 24) * (0.5 + 0.8 * f), q, '#b4e2f8', 0.42 * (1 - f), j); }
      for (const [q, L] of BLOOM[i]) { const g2 = ease.outBack(seg(t, 0, 0.07 + 0.0006 * L)); crystal(g, Math.cos(q + ang) * (4 + 22 * brk), Math.sin(q + ang) * (4 + 22 * brk), q + ang, L * sc * g2 * (1 - 0.25 * brk), (9 + L * 0.12) * (1 - 0.7 * brk), 1 - brk, q > 0.6 || q < -2, Math.sin(q * 5)); }
      const f = seg(t, 0, big ? 0.34 : 0.24), a = 1 - f; g.globalCompositeOperation = 'lighter';
      k.glow(g, 0, 0, (big ? 54 : 30) * (1 - 0.4 * f), p.main, 0.8 * a);
      for (let j = 0; j < 6; j++) { const q = ang + j * TAU / 6, l = (big ? 108 : 58) * (0.4 + 0.6 * ease.outExpo(f)); k.spike(g, j % 3 ? p.lite : p.core, 0, 0, q, l, (big ? 7 : 4.5) * a, a); for (const d of [-1, 1]) k.spike(g, p.lite, Math.cos(q) * l * 0.55, Math.sin(q) * l * 0.55, q + d * 0.95, l * 0.24, 3.4 * a, a); }
      if (!big) needles(g, k, p, 11, 22 + 44 * ease.outCubic(f), 20 * (1 - f * 0.4), 6, a, i);
      k.spray(g, p, t, { n: big ? 20 : 9, seed: 21 + i, ang: ang, spread: big ? 5 : 2.6, sp: [120, big ? 460 : 320], life: [0.3, big ? 0.85 : 0.55], size: [2.6, big ? 7 : 4.6], drag: 1.6, grav: 760, kind: 'chip' });
      if (big) k.spray(g, p, t - hold, { n: 14, seed: 27, sp: [80, 280], life: [0.3, 0.6], size: [2.4, 5], drag: 1.4, grav: 700, kind: 'chip' });
    },
  });
  const RC = 100, FISS = [], SLAB = [], ROCK = [];
  for (let i = 0; i < 12; i++) { const q = i * TAU / 12 + (hash(i, 31) - 0.5) * 0.35, L = RC * (1.45 + 0.95 * hash(i, 32)); FISS.push(K.bolt(i * 37 + 11, Math.cos(q) * RC * 0.7, Math.sin(q) * RC * 0.7, Math.cos(q) * L, Math.sin(q) * L, 0.17, 3)); }
  for (let i = 0; i < 17; i++) { const q = i * TAU / 17 + (hash(i, 33) - 0.5) * 0.16; SLAB.push({ q, w: 0.13 + 0.07 * hash(i, 34), h: 13 + 21 * hash(i, 35), out: 0.16 + 0.2 * hash(i, 36), d: 0.05 * hash(i, 37) }); }
  for (let i = 0; i < 15; i++) { const n = 6, v = []; for (let j = 0; j < n; j++) { const q = j * TAU / n, r = 0.72 + 0.5 * hash(i * 9 + j, 38); v.push([Math.cos(q) * r, Math.sin(q) * r]); } ROCK.push({ v, s: 6 + 11 * Math.pow(hash(i, 39), 1.6), q: -HP + (hash(i, 40) - 0.5) * 2.0, sp: 330 + 330 * hash(i, 41), w: (hash(i, 42) - 0.5) * 15 }); }
  function slabs(g, k, t, a, front) {
    for (const s of SLAB) {
      const sn = Math.sin(s.q); if ((sn > 0) !== front) continue; const e = ease.outBack(seg(t, s.d, s.d + 0.13)); if (e <= 0) continue;
      const pt = (q, r, h) => [Math.cos(q) * r, Math.sin(q) * r * SQ - h], r0 = RC * 0.93, r1 = RC * (1.08 + s.out), h = s.h * e, A = pt(s.q - s.w, r0, 0), B = pt(s.q + s.w, r0, 0), C = pt(s.q + s.w * 0.7, lerp(r0, r1, 0.45 * e), h), D = pt(s.q - s.w * 0.55, lerp(r0, r1, 0.5 * e), h * 0.8), E = pt(s.q + s.w * 0.2, r1, 0);
      g.globalCompositeOperation = 'source-over'; const hot = 1 - seg(t, 0.3, 1.5);
      g.fillStyle = rgba('#1c1412', a); g.beginPath(); g.moveTo(...A); g.lineTo(...D); g.lineTo(...C); g.lineTo(...B); g.lineTo(...E); g.fill();
      const face = k.mix('#4b3d39', '#e8641c', (front ? 0.1 : 0.62) * hot); g.fillStyle = rgba(face, a); g.beginPath(); if (front) { g.moveTo(...D); g.lineTo(...C); g.lineTo(...E); } else { g.moveTo(...A); g.lineTo(...D); g.lineTo(...C); g.lineTo(...B); } g.fill();
      g.strokeStyle = rgba(k.mix('#8a7469', '#ffc05a', hot), a); g.lineWidth = 1.5; g.beginPath(); g.moveTo(...D); g.lineTo(...C); g.stroke();
    }
  }
  function surge(g, k, t, front) {
    const f = seg(t, 0.01, 0.72); if (f <= 0 || f >= 1) return; g.globalCompositeOperation = 'source-over'; const e = ease.outCubic(f), n = 22;
    for (let i = 0; i < n; i++) { const q = (i + 0.5 * hash(i, 43)) * TAU / n, sn = Math.sin(q); if ((sn > 0) !== front) continue; const r = lerp(60, 205 + 50 * hash(i, 44), e), sz = lerp(13, 34, e) * (0.7 + 0.6 * hash(i, 45)); k.billow(g, Math.cos(q) * r, sn * r * SQ - sz * 0.42 - (front ? 0 : 14 * e), sz, i, k.ramp([[0, '#ffc45a'], [0.18, '#e8641c'], [0.45, '#7a4030'], [1, '#4b464e']], f + 0.12 * hash(i, 46)), (front ? 0.72 : 0.9) * Math.min(1, (1 - f) * 1.9), i); }
  }
  R('mg_crater', {
    dur: 2.3, hitAt: 0, anchor: 'ground',
    back(g, t, k) {
      const a = 1 - seg(t, 1.7, 2.3), cool = seg(t, 0.1, 1.7), open = ease.outExpo(seg(t, 0, 0.14)), run = ease.outExpo(seg(t, 0, 0.24));
      g.globalCompositeOperation = 'lighter'; const fl = 1 - seg(t, 0, 0.34); if (K.shaft && fl > 0) { K.shaft(g, '#ff7a1e', 0, 14, 330, 420, 0.75 * fl); K.shaft(g, '#ffd98a', 0, 12, 150, 440, 0.9 * fl); }
      k.pool(g, 0, 0, 170, '#ff5a14', 0.95 * (1 - cool * 0.75) * a, SQ);
      surge(g, k, t, false);
      g.save(); g.scale(1, SQ);
      g.globalCompositeOperation = 'source-over'; g.fillStyle = rgba('#140a08', 0.72 * a); g.beginPath(); for (let i = 0; i <= 40; i++) { const q = i / 40 * TAU, r = RC * 1.5 * open * (0.72 + 0.5 * k.noise(Math.cos(q) * 2 + 7, Math.sin(q) * 2 + 7)); i ? g.lineTo(Math.cos(q) * r, Math.sin(q) * r) : g.moveTo(Math.cos(q) * r, Math.sin(q) * r); } g.fill();
      const lava = k.ramp([[0, '#fff0b0'], [0.25, '#ffb63a'], [0.6, '#ff5a14'], [1, '#7a1a08']], cool);
      for (const c of FISS) k.crack(g, c, run, 21, '#0e0504', a); for (const c of FISS) k.crack(g, c, run, 13, k.mix('#ff5a14', '#6a1608', cool), a); for (const c of FISS) k.crack(g, c, run, 6, lava, a * (1 - cool * 0.5));
      g.fillStyle = rgba('#0b0403', a); g.beginPath(); g.arc(0, 0, RC * open, 0, TAU); g.fill();
      const pit = RC * 0.86 * open, gr = g.createRadialGradient(0, 24, 4, 0, 16, pit); gr.addColorStop(0, rgba(k.mix('#fff6cc', '#ff7a1e', cool), a)); gr.addColorStop(0.42, rgba(k.mix('#ffb030', '#d23a0c', cool), a)); gr.addColorStop(0.8, rgba(k.mix('#e8480e', '#641206', cool), a)); gr.addColorStop(1, rgba('#2a0804', a)); g.fillStyle = gr; g.beginPath(); g.ellipse(0, 16, pit, pit * 0.84, 0, 0, TAU); g.fill();
      for (let i = 0; i < 10; i++) { const q = i * 2.4, r = pit * (0.2 + 0.6 * hash(i, 47)), s = pit * (0.1 + 0.15 * hash(i, 48)) * seg(cool, 0.05, 0.6); if (s <= 0) continue; g.fillStyle = rgba('#24110d', 0.92 * a); g.beginPath(); for (let j = 0; j < 6; j++) { const z = j * TAU / 6 + i, d = s * (0.7 + 0.6 * hash(i * 7 + j, 49)); g.lineTo(Math.cos(q) * r + Math.cos(z) * d, 16 + Math.sin(q) * r * 0.8 + Math.sin(z) * d); } g.fill(); }
      g.globalCompositeOperation = 'lighter'; for (const [d, c, w, dl] of [[1, '#ffd27a', 26, 0], [0.72, '#ff6a1c', 34, 0.05]]) { const f = seg(t, dl, dl + 0.5); if (f > 0 && f < 1) k.ring(g, c, 0, 0, 50 + 250 * d * ease.outCubic(f), { w: w * (1 - f), a: 1 - f, side: HP }); }
      g.restore(); slabs(g, k, t, a, false);
    },
    draw(g, t, k) {
      const a = 1 - seg(t, 1.7, 2.3); slabs(g, k, t, a, true); surge(g, k, t, true);
      for (let i = 0; i < ROCK.length; i++) {
        const r = ROCK[i], vx = Math.cos(r.q) * r.sp, vy = Math.sin(r.q) * r.sp, G = 1150, T = -2 * vy / G, land = 4 + 26 * (hash(i, 50) - 0.3), u = Math.min(t, T), x = Math.cos(r.q) * 60 + vx * u, y = vy * u + G * u * u / 2 + land * u / T, al = 1 - seg(t, T + 0.25, T + 0.65); if (al <= 0) continue; const hot = 1 - seg(t, 0.1, 0.8);
        if (t < T) { g.globalCompositeOperation = 'lighter'; for (let j = 1; j < 4; j++) { const z = Math.max(0, u - j * 0.028); k.glow(g, Math.cos(r.q) * 60 + vx * z, vy * z + G * z * z / 2 + land * z / T, r.s * (1.15 - j * 0.22), '#ff7a1e', 0.55 * hot); } }
        else k.dust(g, x, land + 4, seg(t, T, T + 0.4), { n: 3, r: 20, size: 7, a: 0.45, seed: i });
        g.save(); g.translate(x, y); g.rotate(r.w * u); g.globalCompositeOperation = 'source-over'; const poly = (m, c) => { g.fillStyle = c; g.beginPath(); r.v.forEach((v, j) => j ? g.lineTo(v[0] * r.s * m, v[1] * r.s * m) : g.moveTo(v[0] * r.s * m, v[1] * r.s * m)); g.fill(); };
        poly(1.16, rgba(k.mix('#1a1210', '#ff8a2a', hot), al)); poly(0.96, rgba('#3a2d29', al)); g.fillStyle = rgba(k.mix('#6d5a52', '#ffb45a', hot * 0.5), al); g.beginPath(); g.moveTo(r.v[3][0] * r.s, r.v[3][1] * r.s); g.lineTo(r.v[4][0] * r.s, r.v[4][1] * r.s); g.lineTo(r.v[5][0] * r.s, r.v[5][1] * r.s); g.lineTo(0, 0); g.fill(); g.restore();
      }
      k.spray(g, k.PAL.fire, t, { n: 18, seed: 51, y: -6, ang: -HP, spread: 2.5, sp: [260, 760], life: [0.35, 0.9], size: [1.8, 3.6], drag: 1.8, grav: 900, jit: [90, 0] });
      k.spray(g, k.PAL.fire, t - 0.3, { n: 12, seed: 52, over: 0.9, ang: -HP, spread: 0.5, sp: [50, 120], life: [0.5, 0.9], size: [1.8, 3], drag: 0.4, grav: -40, jit: [190, 20], kind: 'glow', sway: 8 });
    },
  });
  const FERN = [[], [], []];
  function branch(x, y, q, L, gen, id) {
    const pts = [[x, y, Math.hypot(x, y)]]; let a = q;
    for (let i = 1; i <= 5; i++) { a += (hash(id * 11 + i, 61) - 0.5) * 1.0; x += Math.cos(a) * L / 5; y += Math.sin(a) * L / 5; pts.push([x, y, Math.hypot(x, y)]); if (gen < 2 && i > 1 && hash(id * 11 + i, 62) < 0.72) branch(x, y, a + (i % 2 ? 1 : -1) * (0.5 + 0.5 * hash(id + i, 63)), L * 0.46, gen + 1, id * 7 + i); }
    FERN[gen].push(pts);
  }
  for (let i = 0; i < 9; i++) branch(0, 0, i * TAU / 9 + 0.4 * hash(i, 64), 118 + 50 * hash(i, 65), 0, i + 1);
  function fern(g, reach, w, c, a) { if (a <= 0.01) return; g.lineCap = g.lineJoin = 'round'; for (let n = 0; n < 3; n++) { g.beginPath(); for (const p of FERN[n]) { if (p[0][2] > reach) continue; g.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length && p[i][2] <= reach; i++) g.lineTo(p[i][0], p[i][1]); } g.strokeStyle = rgba(c, a); g.lineWidth = w * [1, 0.6, 0.36][n]; g.stroke(); } }
  const VIO = '#9a5cff', YEL = '#ffe23a';
  function arc(g, k, pts, w, a) { if (a <= 0.01) return; g.lineCap = g.lineJoin = 'round';
    for (const [m, c, al, op] of [[5.2, '#5a22d8', 0.45, 'lighter'], [2.7, VIO, 0.9, 'source-over'], [1.5, YEL, 1, 'source-over'], [0.5, '#fffdf0', 1, 'source-over']]) { g.globalCompositeOperation = op; k.polyline(g, pts); g.strokeStyle = rgba(c, al * a); g.lineWidth = w * m; g.stroke(); }
    g.globalCompositeOperation = 'lighter';
  }
  R('mg_volt', {
    dur: 1.15, benchLen: 0.9, hitAt: 0, anchor: 'ground', demos: [{}, { big: 1 }],
    back(g, t, k, o) {
      const B = o.big ? 1.32 : 0.92, D = o.big ? 1.1 : 0.72, a = 1 - seg(t, D * 0.45, D); if (a <= 0) return; const run = 190 * ease.outExpo(seg(t, 0, 0.13)), hot = 1 - seg(t, 0.04, 0.4);
      k.pool(g, 0, 0, 125 * B, '#6a2cff', 0.95 * a, SQ); k.pool(g, 0, 0, 70 * B, YEL, 0.75 * hot, SQ);
      g.save(); g.scale(B, B * SQ); g.globalCompositeOperation = 'source-over'; fern(g, run, 11, '#160a30', 0.7 * a); g.globalCompositeOperation = 'lighter'; fern(g, run, 15, '#6a2cff', 0.45 * a); g.globalCompositeOperation = 'source-over'; fern(g, run, 6.4, k.mix(VIO, YEL, Math.min(1, hot * 1.3)), a); fern(g, run, 2.6, '#fffbe0', a * (0.25 + 0.75 * hot));
      g.globalCompositeOperation = 'lighter'; FERN[0].forEach((pts, i) => { const u = ((t / 0.42 + hash(i, 75)) % 1) * 5, j = Math.floor(u), A = pts[j], B = pts[j + 1]; if (t < 0.1 || !B) return; const x = lerp(A[0], B[0], u - j), y = lerp(A[1], B[1], u - j); k.glow(g, x, y, 9, YEL, 0.9 * a); k.glow(g, x, y, 3.4, '#ffffff', a); });
      g.globalCompositeOperation = 'lighter'; const n = Math.floor(t * 24); for (let j = 0; j < (o.big ? 2 : 1); j++) { const f = seg(t, j * 0.07, j * 0.07 + 0.38); if (f <= 0 || f >= 1) continue; const r = 30 + 150 * ease.outCubic(f), pts = []; for (let i = 0; i <= 34; i++) { const q = i / 34 * TAU, d = r * (1 + (hash(i % 34 + n * 41, 66 + j) - 0.5) * 0.2); pts.push([Math.cos(q) * d, Math.sin(q) * d]); } arc(g, k, pts, 5 * (1 - f) + 1, 1 - f); }
      g.restore();
      if (o.big) for (let j = 0; j < 4; j++) { if (t > 0.5 || hash(n + j * 5, 67) > 0.8 - t) continue; const s = j % 2 ? 1 : -1, x = s * (52 + 44 * hash(n * 3 + j, 68)); arc(g, k, k.bolt(n * 7 + j, x, 6, s * 14, -120 - 60 * hash(n + j, 69), 0.24, 4), 2.3, 0.9 * (1 - t)); }
    },
    draw(g, t, k, o) {
      const big = !!o.big, D = big ? 1.1 : 0.72, n = Math.floor(t * 24); if (t > D) return false; g.globalCompositeOperation = 'lighter';
      const S = t < 0.07 ? 0 : t < 0.15 ? 1 : 2, on = t < 0.24 ? [1, 0.8, 0.55][S] * (1 - seg(t, 0.15, 0.24)) : 0;
      if (on > 0) { const main = k.bolt(77 + S * 13, -14 + 22 * S, -400, 0, 0, 0.13, 5); arc(g, k, main, big ? 7.5 : 5, on); for (let j = 0; j < 3; j++) { const m = main[7 + j * 7]; arc(g, k, k.bolt(90 + j + S * 5, m[0], m[1], m[0] + (j % 2 ? 1 : -1) * (60 + 26 * j), m[1] + 74, 0.24, 3), big ? 2.8 : 2.1, on * 0.9); }
        if (big) for (const s of [-1, 1]) arc(g, k, k.bolt(120 + s + S * 9, s * 96, -390, s * 62, 10, 0.13, 5), 3.8, on * 0.95); }
      const f0 = 1 - seg(t, 0, 0.16); k.glow(g, 0, -4, (big ? 58 : 40) * f0, YEL, f0); k.star4(g, 0, -4, (big ? 120 : 78) * f0, '#fffbe0', f0, 0, 0.1);
      for (let j = 0; j < (big ? 5 : 3); j++) { if (hash(n + j * 9, 70) > 0.85 - t * 0.7) continue; const q = hash(n * 5 + j, 71) * TAU, x = Math.cos(q) * 48, y = -92 + Math.sin(q) * 76; arc(g, k, k.bolt(n * 11 + j, x, y, x + (hash(n + j, 72) - 0.5) * 62, y + 20 + 34 * hash(n + j, 73), 0.36, 3), 1.7, 1 - t / D); }
      k.spray(g, { main: YEL, lite: '#fff8c0', core: '#ffffff', deep: VIO }, t, { n: big ? 24 : 13, seed: 74, y: -4, ang: -HP, spread: 2.7, sp: [200, big ? 620 : 440], life: [0.25, big ? 0.8 : 0.55], size: [1.4, 2.8], drag: 1.6, grav: 1100 });
    },
  });
  K.crystal = K.crystal || crystal;
})();

// base/vfx_free/fx/support.js

(function () {
  'use strict';
  const R = VFXFree.register, K = VFXFree.kit, { TAU, hash, seg, ease, lerp, rgba, fly, clamp } = K, SQ = 0.27, HP = Math.PI / 2;
  const TIDE = { deep: '#0a6d80', main: '#3fe4dc', lite: '#d0fff8', core: '#ffffff' }, GOLD = '#ffd35a';
  const shaft = (...a) => K.shaft && K.shaft(...a), hoop = (...a) => K.arcBand && K.arcBand(...a);
  const poly = (g, p) => { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); };
  function halo(g, c, y, r, w, a, front, sq) { if (a <= 0.01) return; g.save(); g.translate(0, y); g.scale(1, sq || SQ); hoop(g, c, r, w, front ? -0.06 : Math.PI - 0.06, front ? Math.PI + 0.06 : TAU + 0.06, a, front ? 1 : -1, 1); g.restore(); }
  function plus(g, x, y, s, c, a) { if (a <= 0.01) return; g.globalCompositeOperation = 'source-over'; for (const [w, col, m] of [[s * 1.0, '#0b6b3a', 1.12], [s * 0.62, c, 1]]) { g.strokeStyle = rgba(col, a); g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - s * m, y); g.lineTo(x + s * m, y); g.moveTo(x, y - s * m); g.lineTo(x, y + s * m); g.stroke(); } }
  function climb(g, k, t, o, half) {
    const p = k.PAL.heal;
    for (let i = 0; i < o.n; i++) {
      const age = t - (o.t0 || 0) - hash(i, 1) * o.over, L = 0.75 + 0.45 * hash(i, 2); if (age <= 0 || age >= L) continue;
      const f = age / L, q = hash(i, 3) * TAU + age * (2.6 + 1.4 * hash(i, 4)), sn = Math.sin(q); if ((sn > 0) !== !!half) continue;
      const r = o.r * (0.72 + 0.34 * hash(i, 5)) * (1 - 0.22 * f), x = Math.cos(q) * r, y = sn * r * SQ - 6 - o.h * (0.65 + 0.5 * hash(i, 6)) * ease.outQuad(f), a = Math.min(1, f * 8, (1 - f) * 3) * (half && Math.abs(x) < 50 && y < -58 && y > -172 ? 0.18 : 1);
      g.globalCompositeOperation = 'lighter'; k.glow(g, x, y, 9, p.main, 0.5 * a);
      if (i % 5 < 2) plus(g, x, y, 5.6 + 2.6 * hash(i, 7), i % 2 ? p.lite : '#8dffb0', a);
      else { g.globalCompositeOperation = 'source-over'; k.leaf(g, x, y, 7 + 3.6 * hash(i, 7), q * 1.2 + i, i % 3 ? '#54d97c' : '#b9ffb0', a, Math.cos(age * 6 + i)); }
    }
    g.globalCompositeOperation = 'lighter';
  }
  R('sp_heal', {
    dur: 1.75, hitAt: 0.1, anchor: 'ground',
    back(g, t, k) {
      const p = k.PAL.heal, a = 1 - seg(t, 1.1, 1.7), e = ease.outBack(seg(t, 0, 0.24)), up = ease.outCubic(seg(t, 0.05, 0.4)); g.globalCompositeOperation = 'lighter';
      k.pool(g, 0, 2, 128, p.main, 0.75 * a, SQ);
      g.save(); g.scale(1, SQ); hoop(g, p.deep, 98 * e, 19, 0, TAU, 0.9 * a, 1); g.globalCompositeOperation = 'source-over'; hoop(g, p.main, 98 * e, 8, 0, TAU, a, 1); hoop(g, p.lite, 98 * e, 2.6, 0, TAU, a, 1);
      for (let i = 0; i < 18; i++) { const q = i * TAU / 18 + 0.25 * t, s = i % 2 ? 19 : 15; k.leaf(g, Math.cos(q) * (i % 2 ? 114 : 82) * e, Math.sin(q) * (i % 2 ? 114 : 82) * e, s * e, q + (i % 2 ? 1.15 : 2.0), i % 3 ? '#4fd67a' : '#a9f5a4', a, 1); }
      g.restore(); g.globalCompositeOperation = 'lighter';
      for (const d of [-1, 1]) { shaft(g, p.main, d * 84, 8, 74, 290 * up, 0.8 * a); shaft(g, p.lite, d * 97, 6, 16, 250 * up, 0.75 * a); } shaft(g, p.main, 0, 8, 270, 320 * up, 0.7 * a); shaft(g, p.lite, 0, 6, 120, 330 * up, 0.42 * a * (1 - seg(t, 0.2, 0.8)));
      for (let i = 0; i < 15; i++) { const q = Math.PI * (1 + (i + 0.5) / 15), n = k.noise(i * 0.6, t * 1.8), h = (50 + 170 * n * n * 1.5) * up; shaft(g, i % 4 ? p.main : p.lite, Math.cos(q) * 98, Math.sin(q) * 98 * SQ + 2, i % 4 ? 32 : 10, h, 0.55 * a); }
      for (let i = 0; i < 3; i++) { const f = seg(t, 0.1 + i * 0.24, 0.95 + i * 0.24); if (f > 0 && f < 1) halo(g, i % 2 ? p.lite : p.main, 4 - 215 * ease.outQuad(f), 98 - 10 * f, 19, Math.sin(Math.PI * Math.min(1, f * 1.1)), false); }
      climb(g, k, t, { n: 30, t0: 0.08, over: 0.7, r: 100, h: 180 }, 0);
    },
    draw(g, t, k) {
      const p = k.PAL.heal, a = 1 - seg(t, 1.1, 1.7), up = ease.outCubic(seg(t, 0.05, 0.4)); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 11; i++) { const q = Math.PI * (i + 0.5) / 11, n = k.noise(i * 0.8 + 5, t * 2); shaft(g, p.main, Math.cos(q) * 98, Math.sin(q) * 98 * SQ + 3, 30, (16 + 40 * n) * up, (Math.cos(q) < -0.45 ? 0.12 : 0.34) * a); }   // a teammate's face may be on that side
      for (let i = 0; i < 3; i++) { const f = seg(t, 0.1 + i * 0.24, 0.95 + i * 0.24); if (f > 0 && f < 1) { const y = 4 - 215 * ease.outQuad(f), clear = y < -62 && y > -165 ? 0.35 : 1; halo(g, i % 2 ? p.lite : p.main, y, 98 - 10 * f, 19, clear * Math.sin(Math.PI * Math.min(1, f * 1.1)), true); } }
      climb(g, k, t, { n: 30, t0: 0.08, over: 0.7, r: 100, h: 180 }, 1);
    },
  });
  const CH = -60;
  R('sp_mend', {
    dur: 1.35, hitAt: 0.42, anchor: 'ground', demos: [{}, { few: 1 }],
    back(g, t, k, o) {
      const p = k.PAL.heal, a = Math.min(1, t * 8) * (1 - seg(t, 0.4, 0.9)), r = o.few ? 60 : 78; k.pool(g, 0, 2, r * 1.2, p.main, 0.7 * a, SQ);
      const c = 1 - 0.55 * ease.inQuad(seg(t, 0, 0.42)); g.save(); g.scale(1, SQ); g.globalCompositeOperation = 'source-over'; hoop(g, p.main, r * c, 8, 0, TAU, 0.95 * a, 1); hoop(g, p.lite, r * c, 2.6, 0, TAU, a, 1); g.restore(); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 11; i++) { const q = Math.PI * (1 + (i + 0.5) / 11), n = k.noise(i * 0.7, t * 2.2); shaft(g, p.main, Math.cos(q) * r * c, Math.sin(q) * r * c * SQ + 2, 27, (24 + 90 * n * n) * seg(t, 0, 0.25), 0.6 * a); }
      const te = t - 0.42; if (te > 0) { k.glow(g, 0, CH - 20, 92 * ease.outCubic(seg(te, 0, 0.2)), p.main, 0.75 * (1 - seg(te, 0.05, 0.6))); }
    },
    draw(g, t, k, o) {
      const p = k.PAL.heal, te = t - 0.42, n = o.few ? 11 : 19; g.globalCompositeOperation = 'lighter';
      const at = (i, f) => { const q = hash(i, 11) * TAU + 2.6 * f, r = (o.few ? 60 : 82) * (0.8 + 0.5 * hash(i, 12)) * (1 - Math.pow(f, 1.8)); return [Math.cos(q) * r, lerp(Math.sin(q) * r * SQ, CH, ease.inOutSine(f)) + Math.sin(q) * r * 0.1]; };
      for (let i = 0; i < n; i++) { const d = 0.2 * i / n, f = seg(t, d, d + 0.23); if (f <= 0 || f >= 1) continue; let q = at(i, f); k.glow(g, q[0], q[1], 7, p.main, 0.9); k.glow(g, q[0], q[1], 3, p.core, 1); for (let j = 1; j < 6; j++) { const z = at(i, Math.max(0, f - 0.05 * j)); k.streak(g, z[0], z[1], q[0], q[1], 3.6 * (1 - j / 6.5), i % 3 ? p.main : p.lite, Math.min(1, f * 6) * (1 - j / 7)); q = z; } }
      if (te < 0) return;
      const f = seg(te, 0, 0.36), b = 1 - f; k.glow(g, 0, CH, 30 * b + 6, p.lite, b); k.star4(g, 0, CH, (o.few ? 34 : 48) * (0.6 + 0.4 * b), p.core, b, 0, 0.14); halo(g, p.main, CH, 20 + 70 * ease.outCubic(f), 17 * b, b, true, 0.34);
      for (let i = 0; i < (o.few ? 5 : 8); i++) { const age = te - 0.05 * i, L = 0.75; if (age <= 0 || age > L) continue; const u = age / L, s = i % 2 ? 1 : -1, x = s * (52 + 28 * hash(i, 14)) + Math.sin(age * 5 + i) * 4, y = CH + 26 - 92 * ease.outQuad(u) - 20 * hash(i, 15), al = Math.min(1, u * 8, (1 - u) * 2.6); if (i % 3 === 2) { g.globalCompositeOperation = 'source-over'; k.leaf(g, x, y, 6, i + age * 3, '#6fe58f', al, Math.cos(age * 6)); } else plus(g, x, y, 6 + 2.4 * hash(i, 16), i % 2 ? '#8dffb0' : p.lite, al); }
    },
  });
  const DH = 228;
  const rad = h => 100 * Math.pow(Math.max(0, 1 - Math.pow(h / DH, 2.7)), 0.5) * (0.95 + 0.05 * Math.min(1, h / 60));
  const on = (q, h) => { const r = rad(h); return [Math.sin(q) * r, 6 - h + Math.cos(q) * r * 0.2]; };
  const up = (t, o) => ({ e: ease.outCubic(seg(t, 0, 0.4)), x: o.end != null ? seg(t, o.end, o.end + 0.5) : 0 });
  const breath = t => 0.86 + 0.14 * Math.sin(t * 1.9);
  function outline(g, m, dx) { g.beginPath(); for (let i = 0; i <= 24; i++) { const h = DH * i / 24, r = rad(h) * m; g.lineTo(dx + r, 6 - h * (0.5 + 0.5 * m)); } for (let i = 24; i >= 0; i--) { const h = DH * i / 24, r = rad(h) * m; g.lineTo(dx - r, 6 - h * (0.5 + 0.5 * m)); } for (let i = 1; i < 12; i++) { const q = Math.PI * (1 - i / 12); g.lineTo(dx + Math.cos(q) * rad(0) * m, 6 + Math.sin(q) * rad(0) * m * 0.2); } g.closePath(); }
  function rib(g, q, w, c, a, top) { if (a <= 0.01) return; const L = [], M = []; for (let i = 0; i <= 12; i++) { const h = top * i / 12, z = w * Math.sin(Math.PI * (0.12 + 0.8 * i / 12)) * 0.012; L.push(on(q - z, h)); M.push(on(q + z, h)); } g.fillStyle = rgba(c, a); poly(g, L.concat(M.reverse())); g.fill(); }
  const CELL = []; for (let r = 0; r < 6; r++) for (let c = 0; c < 10; c++) { const n = r * 10 + c, q = (c + 0.5 * (r % 2) + 0.5 * hash(n, 21)) * TAU / 10, h = (r + 0.5) * DH / 6.3 + 10 * hash(n, 22); CELL.push({ q, h, n, v: [0, 1, 2].map(j => [(j + 0.5 * hash(n * 3 + j, 23)) * TAU / 3, 13 + 14 * hash(n * 3 + j, 24)]) }); }
  function burstDome(g, k, p, dt, x, side) {
    g.globalCompositeOperation = 'source-over';
    for (const s of CELL) { const cs = Math.cos(s.q); if ((cs > 0) !== !!side) continue; const [x0, y0] = on(s.q, s.h), v = 150 + 210 * hash(s.n, 25), [X, Y] = fly(x0, y0, Math.sin(s.q) * v + (hash(s.n, 26) - 0.5) * 60, (cs * 0.25 - 0.45 * (s.h / DH) - 0.25) * v, dt, 3.2, 620), a = Math.pow(1 - x, 1.3), z = (1 - 0.55 * x) * (0.5 + 0.5 * Math.abs(Math.sin(s.q)) + 0.2), w = s.n + dt * 9 * (hash(s.n, 27) - 0.5) * 2;
      const P3 = s.v.map(([q, r]) => [X + Math.cos(q + w) * r * z, Y + Math.sin(q + w) * r * z]); g.fillStyle = rgba(s.n % 3 ? p.main : p.lite, (side ? 0.62 : 0.45) * a); poly(g, P3); g.fill(); g.strokeStyle = rgba('#ffffff', 0.85 * a); g.lineWidth = 1.2; g.stroke(); }
    g.globalCompositeOperation = 'lighter';
  }
  function glass(g, p, a, side) {
    if (a <= 0.01) return; g.globalCompositeOperation = 'lighter';
    if (!side) { const gr = g.createRadialGradient(0, -104, 20, 0, -100, 128); gr.addColorStop(0, rgba(p.main, 0.05 * a)); gr.addColorStop(0.62, rgba(p.main, 0.16 * a)); gr.addColorStop(1, rgba(p.main, 0.62 * a)); g.fillStyle = gr; outline(g, 1, 0); g.fill(); return; }
    for (const [m, dx, c, al] of [[0.86, 0, p.deep, 0.55], [0.925, 2, p.main, 0.55], [0.972, 1.5, p.lite, 0.75]]) { g.fillStyle = rgba(c, al * a); outline(g, 1, 0); g.save(); g.clip(); g.beginPath(); g.rect(-160, -300, 320, 340); for (let i = 0; i <= 20; i++) { const h = DH * m * i / 20; g.lineTo(dx - rad(h / m) * m, 2 - h); } for (let i = 20; i >= 0; i--) { const h = DH * m * i / 20; g.lineTo(dx + rad(h / m) * m, 2 - h); } for (let i = 1; i < 10; i++) { const z = Math.PI * i / 10; g.lineTo(dx + Math.cos(z) * rad(0) * m, 2 + Math.sin(z) * 17 * m); } g.closePath(); g.fill('evenodd'); g.restore(); }
  }
  function sill(g, k, p, a, f, front) { if (a <= 0.01) return; g.save(); g.translate(0, 6); g.scale(1, 0.2); const r = rad(0) * f, q0 = front ? 0 : Math.PI; g.globalCompositeOperation = 'lighter'; hoop(g, p.deep, r, 26, q0, q0 + Math.PI, 0.7 * a, front ? 1 : -1); hoop(g, p.main, r, 11, q0, q0 + Math.PI, 0.9 * a, front ? 1 : -1); hoop(g, p.core, r, 4, q0, q0 + Math.PI, 0.9 * a, front ? 1 : -1); g.restore(); }
  function heater(g, s) { g.beginPath(); g.moveTo(0, -s * 1.08); g.quadraticCurveTo(s * 0.45, -s * 0.86, s * 0.92, -s * 0.92); g.bezierCurveTo(s * 1.0, s * 0.05, s * 0.62, s * 0.82, 0, s * 1.28); g.bezierCurveTo(-s * 0.62, s * 0.82, -s * 1.0, s * 0.05, -s * 0.92, -s * 0.92); g.quadraticCurveTo(-s * 0.45, -s * 0.86, 0, -s * 1.08); g.closePath(); }
  function crest(g, k, x, y, s, sx, a) {
    if (a <= 0.01) return; g.save(); g.translate(x, y); g.transform(sx, 0.1, 0, 1, 0, 0); g.globalCompositeOperation = 'lighter'; k.glow(g, 0, 0, s * 1.5, '#3f9bff', 0.75 * a); g.globalCompositeOperation = 'source-over'; g.globalAlpha = a;
    g.fillStyle = '#ffffff'; heater(g, s * 1.1); g.fill(); g.fillStyle = '#1f58c4'; heater(g, s * 0.96); g.fill(); g.fillStyle = '#5fb8ff'; heater(g, s * 0.8); g.fill();
    g.save(); heater(g, s * 0.8); g.clip(); g.fillStyle = '#2f78e0'; g.fillRect(0, -s * 1.2, s, s * 2.6); g.restore();
    g.fillStyle = '#ffffff'; poly(g, [[-0.1 * s, -0.42 * s], [0.1 * s, -0.42 * s], [0.1 * s, 0.6 * s], [0, 0.82 * s], [-0.1 * s, 0.6 * s]]); g.fill(); g.fillStyle = '#ffe08a'; poly(g, [[-0.42 * s, -0.5 * s], [0.42 * s, -0.5 * s], [0.36 * s, -0.33 * s], [-0.36 * s, -0.33 * s]]); g.fill(); poly(g, [[-0.07 * s, -0.84 * s], [0.07 * s, -0.84 * s], [0.07 * s, -0.48 * s], [-0.07 * s, -0.48 * s]]); g.fill();
    g.restore();
  }
  const SW = { deep: '#1b55c8', main: '#62b8ff', lite: '#d6f1ff', core: '#ffffff' };
  R('shield_sword', {
    dur: 1e6, benchLen: 1.4, calm: 0.7, anchor: 'ground', demo: { endAt: 0.9 },
    back(g, t, k, o) {
      const { e, x } = up(t, o); if (x > 0) return burstDome(g, k, SW, t - o.end, x, 0); const top = DH * e, b = breath(t);
      g.save(); g.beginPath(); g.rect(-170, 6 - top, 340, top + 60); g.clip(); glass(g, SW, b * Math.min(1, e * 1.4), 0); for (const q of [2.3, 2.9, 3.4, 4.0]) rib(g, q, 7, SW.main, 0.5 * b, DH * 0.985); g.restore();
      sill(g, k, SW, b, Math.min(1, e * 1.3), false); if (e < 1) halo(g, SW.lite, 6 - top, rad(top), 12, 1 - e * e, false, 0.2);
    },
    draw(g, t, k, o) {
      const { e, x } = up(t, o); if (x >= 1) return false; const b = breath(t), pop = seg(t, 0, 0.3);
      if (x > 0) { burstDome(g, k, SW, t - o.end, x, 1); const f = seg(x, 0, 0.45); if (f < 1) { k.glow(g, 60, -100, 80, SW.main, 0.8 * (1 - f)); k.spikes(g, SW, 82, -100, f, { n: 9, r0: 10, r1: 95, w: 8, seed: 5 }); crest(g, k, 82 + 26 * f, -104, 29 * (1 + 0.5 * f), 0.66, 1 - f); } return; }
      const top = DH * e; g.save(); g.beginPath(); g.rect(-170, 6 - top, 340, top + 60); g.clip(); glass(g, SW, b, 1);
      for (const q of [-1.12, -0.52, 0.52, 1.12]) rib(g, q, 6, SW.lite, (Math.abs(q) > 1 ? 0.5 : 0.2) * b, DH * 0.985);
      g.fillStyle = rgba('#ffffff', 0.75 * b); const gl = []; for (let i = 0; i <= 10; i++) gl.push(on(-0.98 - 0.02 * i, 128 + 7.6 * i)); for (let i = 10; i >= 0; i--) gl.push(on(-0.98 - 0.02 * i + 0.13 * Math.sin(Math.PI * i / 10), 128 + 7.6 * i)); poly(g, gl); g.fill();
      const w = (t * 0.32) % 1; if (t > 0.6 && w < 0.5) rib(g, lerp(-1.4, 1.4, w * 2), 20, '#ffffff', 0.22 * Math.sin(Math.PI * w * 2), DH * 0.985);
      g.restore(); sill(g, k, SW, b, Math.min(1, e * 1.3), true); if (e < 1) halo(g, SW.core, 6 - top, rad(top), 15, 1 - e * e * e, true, 0.2);
      const s = lerp(64, 29, ease.outCubic(pop)); crest(g, k, lerp(52, 82, ease.outCubic(pop)), -100, s, lerp(1, 0.66, pop), Math.min(1, t * 16) * (0.9 + 0.1 * b));
      if (pop < 1) k.spray(g, SW, t - 0.06, { n: 14, seed: 9, x: 60, y: -100, sp: [120, 340], life: [0.2, 0.4], size: [1.4, 2.6], drag: 3.5 });
    },
  });
  const MG = { deep: '#3b34c8', main: '#7cc4ff', lite: '#e4f0ff', core: '#ffffff' }, VI = '#b48cff', HX = [], CY = -108, RX = 100, RY = 117, HS = 0.335;
  const ball = (a, b) => { const q = Math.hypot(a, b) || 1e-6, s = Math.sin(Math.min(HP, q)) / q; return [a * s * RX, CY + b * s * RY]; };
  for (let r = -5; r <= 5; r++) for (let c = -5; c <= 5; c++) { const a = c * HS * 1.5, b = (r + (c & 1 ? 0.5 : 0)) * HS * Math.sqrt(3), q = Math.hypot(a, b); if (q < 1.62) HX.push({ a, b, q, n: HX.length }); }
  function tiles(g, k, t, o, x, side) {
    const b0 = breath(t), dt = x > 0 ? t - o.end : 0;
    for (const h of HX) {
      const d = 0.24 * (0.5 - h.b / 3.2) + 0.06 * hash(h.n, 31), f = seg(t, d, d + 0.15); if (f <= 0) continue;
      const e = ease.outCubic(f), sn = Math.sin(Math.min(HP, h.q)), edge = sn * sn * sn, tw = Math.pow(Math.max(0, Math.sin(t * 1.3 + h.n * 2.4)), 6), out = (1 - e) * 0.9, sx = side ? 1 : -1;
      let ox = 0, oy = 0, z = 0.9, al = Math.min(1, f * 3), rot = 0; if (x > 0) { const v = 130 + 190 * hash(h.n, 32), q = Math.atan2(h.b, h.a) + (hash(h.n, 33) - 0.5) * 0.6; [ox, oy] = fly(0, 0, Math.cos(q) * v * (0.35 + sn), Math.sin(q) * v * (0.35 + sn) - 70, dt, 3, 560); z = 0.9 * (1 - 0.5 * x); rot = dt * 7 * (hash(h.n, 34) - 0.5) * 2; al = Math.pow(1 - x, 1.2); }
      const pts = []; for (let j = 0; j < 6; j++) { const q = j * TAU / 6 + rot; pts.push(ball(h.a + Math.cos(q) * HS * z * (1 + out), h.b + Math.sin(q) * HS * z * (1 + out))); }
      const c = ball(h.a, h.b), kx = 1 + out * 0.7; for (const p of pts) { p[0] = (p[0] * kx + ox) * sx; p[1] = CY + (p[1] - CY) * kx + oy; }
      const col = hash(h.n, 35) < 0.36 ? VI : MG.main, fresh = (1 - seg(t, d + 0.08, d + 0.34)) * (x > 0 ? 0 : 1);
      g.globalCompositeOperation = x > 0 ? 'source-over' : 'lighter'; poly(g, pts);
      g.fillStyle = rgba(fresh > 0.7 ? MG.lite : col, al * (side ? 0.045 + 0.4 * edge * b0 + 0.13 * fresh * (0.2 + 0.8 * sn) + 0.16 * tw * sn + 0.3 * (x > 0 ? 1 : 0) : 0.1 + 0.24 * edge)); g.fill();
      g.lineJoin = 'round'; g.strokeStyle = rgba(col, al * (side ? 0.14 + 0.5 * edge : 0.4)); g.lineWidth = 4.2; g.stroke(); g.strokeStyle = rgba(MG.lite, al * (side ? 0.2 + 0.75 * edge + 0.4 * fresh : 0.42)); g.lineWidth = side ? 1.5 : 1.1; g.stroke();
      if (side && x === 0 && h.n % 5 === 2 && sn > 0.6 && sn < 0.93) k.sign(g, [3, 8, 9, 11, 6][h.n % 4], c[0], c[1], 7.5, 0, MG.lite, al * (0.45 + 0.4 * tw), 1.7);
    }
    g.globalCompositeOperation = 'lighter';
  }
  R('shield_mage', {
    dur: 1e6, benchLen: 1.4, calm: 0.7, anchor: 'ground', demo: { endAt: 0.9 },
    back(g, t, k, o) {
      const { e, x } = up(t, o); if (x === 0) { const gr = g.createRadialGradient(0, CY, 24, 0, CY, 124); gr.addColorStop(0, rgba(MG.deep, 0)); gr.addColorStop(0.7, rgba('#5a62e8', 0.16 * e)); gr.addColorStop(1, rgba('#8f86ff', 0.5 * e)); g.globalCompositeOperation = 'lighter'; g.fillStyle = gr; g.beginPath(); g.ellipse(0, CY, RX, RY, 0, 0, TAU); g.fill(); }
      tiles(g, k, t, o, x, 0); if (x < 1) sill(g, k, { deep: MG.deep, main: VI, core: MG.lite }, (1 - x) * breath(t), Math.min(1, e * 1.3) * (1 + 0.5 * x), false);
    },
    draw(g, t, k, o) {
      const { e, x } = up(t, o); if (x >= 1) return false; tiles(g, k, t, o, x, 1); sill(g, k, { deep: MG.deep, main: VI, core: MG.lite }, (1 - x) * breath(t), Math.min(1, e * 1.3) * (1 + 0.5 * x), true);
      if (x > 0) { const f = seg(x, 0, 0.4); if (f < 1) { k.glow(g, 40, CY, 95, VI, 0.6 * (1 - f)); k.spikes(g, { main: VI, lite: MG.lite, core: '#fff' }, 74, CY, f, { n: 8, r0: 12, r1: 90, w: 7, seed: 3 }); } }
    },
  });
  const AM = { deep: '#a34e06', main: '#ffb02e', lite: '#ffe9a6', core: '#fffdf2' }, PX = 108, HR = 39;
  const wall = (u, v) => [PX + u * 0.38, -100 + v + u * 0.13];
  const PLT = [[0, 0]]; for (let i = 0; i < 6; i++) { const q = HP + i * TAU / 6; PLT.push([Math.cos(q) * HR * 1.82, Math.sin(q) * HR * 1.82]); }
  R('shield_gunner', {
    dur: 1e6, benchLen: 1.4, calm: 0.7, anchor: 'ground', demo: { endAt: 0.9 },
    back(g, t, k, o) { const { e, x } = up(t, o), b = breath(t) * (1 - x); k.pool(g, 70, 4, 92, AM.main, 0.55 * e * b, 0.22); sill(g, k, AM, 0.45 * e * b, e, false); },
    draw(g, t, k, o) {
      const { e, x } = up(t, o); if (x >= 1) return false; const b = breath(t), dt = x > 0 ? t - o.end : 0; g.globalCompositeOperation = 'lighter';
      if (x === 0) for (let i = 0; i < 6; i++) { const u = -84 + 33 * i, p = wall(u, 104); shaft(g, AM.main, p[0], p[1] + 4, 24, (70 + 50 * k.noise(i, t * 0.8)) * e, 0.42 * b); }
      const bar = [wall(-100, 107), wall(100, 107), wall(100, 113), wall(-100, 113)]; g.fillStyle = rgba(AM.lite, 0.95 * e * (1 - x)); poly(g, bar); g.fill();
      PLT.forEach(([u, v], i) => {
        const d = i ? 0.09 + 0.045 * i : 0, f = ease.outBack(seg(t, d, d + 0.16)); if (f <= 0) return; let ox = 0, oy = 0, z = 0.95, rot = 0, al = 1; const cu = u * (i ? f : 1), cv = v * (i ? f : 1);
        if (x > 0) { [ox, oy] = fly(0, 0, (hash(i, 41) - 0.25) * 330, (hash(i, 42) - 0.75) * 260 + v, dt, 2.4, 760); rot = dt * 6 * (hash(i, 43) - 0.5) * 2; al = Math.pow(1 - x, 1.1); z = 0.95 * (1 - 0.35 * x); }
        const H = (m, sh) => { const P6 = []; for (let j = 0; j < 6; j++) { const q = j * TAU / 6 + rot; const p = wall(cu + Math.cos(q) * HR * m * f * z, cv + Math.sin(q) * HR * m * f * z); P6.push([p[0] + ox - (sh || 0), p[1] + oy]); } return P6; };
        g.globalCompositeOperation = 'source-over'; g.fillStyle = rgba('#7a3804', 0.85 * al); poly(g, H(1, 5)); g.fill(); g.fillStyle = rgba(k.mix(AM.main, '#c86a08', i ? 0.25 + 0.3 * hash(i, 44) : 0), (0.62 + 0.12 * b) * al); poly(g, H(1)); g.fill();
        g.lineJoin = 'round'; g.strokeStyle = rgba(AM.lite, 0.95 * al); g.lineWidth = 2.6; g.stroke(); g.strokeStyle = rgba('#fff6d0', 0.55 * al); g.lineWidth = 1.2; poly(g, H(0.76)); g.stroke();
        const c6 = H(0.92); g.fillStyle = rgba('#fff3c0', 0.5 * al); poly(g, [c6[3], c6[4], c6[5], H(0.5)[5], H(0.5)[4], H(0.5)[3]]); g.fill();
        if (!i) { g.strokeStyle = rgba('#fffdf2', al); g.lineWidth = 3; for (const s of [-1, 1]) { g.beginPath(); const A = wall(-15, s * 4 - 13), B = wall(0, s * 4 + 3), C = wall(15, s * 4 - 13); g.moveTo(A[0] + ox, A[1] + oy + 5 * s); g.lineTo(B[0] + ox, B[1] + oy + 5 * s); g.lineTo(C[0] + ox, C[1] + oy + 5 * s); g.stroke(); } }
        const fl = 1 - seg(t, d + 0.05, d + 0.28); if (fl > 0 && x === 0) { g.globalCompositeOperation = 'lighter'; g.fillStyle = rgba(AM.lite, 0.8 * fl); poly(g, H(1)); g.fill(); }
      });
      g.globalCompositeOperation = 'lighter';
      if (x === 0) { const y = -104 + 208 * ((t * 0.28) % 1); if (t > 0.45) { g.fillStyle = rgba(AM.lite, 0.34); poly(g, [wall(-72, y), wall(72, y), wall(72, y + 6), wall(-72, y + 6)]); g.fill(); } sill(g, k, AM, 0.4 * e * b, e, true); }
      else { const f = seg(x, 0, 0.5); if (f < 1) { k.glow(g, PX, -100, 80, AM.main, 0.8 * (1 - f)); k.spikes(g, AM, PX, -100, f, { n: 10, r0: 14, r1: 105, w: 8, seed: 6 }); } k.spray(g, AM, dt, { n: 20, seed: 45, x: PX, y: -100, sp: [120, 420], life: [0.25, 0.5], size: [2.6, 6], drag: 2.2, grav: 800, jit: [50, 150], kind: 'chip' }); }
    },
  });
  const ICE = [[-46, -9, -0.3, 176, 58, 0.05, 0], [50, -9, 0.27, 186, 60, 0.07, 0], [6, -12, 0.06, 226, 84, 0.1, 0],
    [0, 2, 0.01, 208, 122, 0.06, 1], [-52, 6, -0.17, 146, 54, 0.02, 1], [54, 6, 0.15, 160, 56, 0.04, 1],
    [-74, 9, -0.55, 84, 32, 0, 2], [74, 9, 0.48, 92, 34, 0.02, 2], [-34, 13, -0.2, 62, 34, 0.09, 2], [30, 14, 0.13, 74, 38, 0.11, 2], [-4, 16, -0.03, 44, 30, 0.14, 2], [-98, 9, -0.9, 40, 20, 0.1, 2], [96, 9, 0.8, 44, 20, 0.12, 2]];
  function block(g, k, c, i, grow, a, t) {
    if (grow <= 0.02 || a <= 0.01) return; const [x, y, lean, L0, W, , ly] = c, L = L0 * grow, back = ly === 0, body = ly === 1, j = (n, s) => (hash(i * 13 + n, 51) - 0.5) * s;
    g.save(); g.translate(x, y); g.rotate(lean); g.lineJoin = 'round';
    const ex = [-0.5, -0.22 + j(1, 0.12), 0.12 + j(2, 0.14), 0.34 + j(3, 0.06), 0.5].map(v => v * W), sh = [0.62 + j(4, 0.16), 0.84 + j(5, 0.1), 0.88 + j(6, 0.1), 0.78 + j(7, 0.1), 0.58 + j(8, 0.16)].map(v => -v * L), tip = [W * (0.02 + j(9, 0.3)), -L], ft = [2, 7, 8, 6, 2];
    const shade = ['#d8f5ff', '#a5dcf8', '#5fa9de', '#3a7dbd'], al = back ? [0.6, 0.6, 0.7, 0.75] : body ? [0.16, 0, 0, 0.22] : [0.66, 0.55, 0.62, 0.72];
    for (let q = 0; q < 4; q++) { g.fillStyle = rgba(back ? k.mix(shade[q], '#1a4a86', 0.35) : shade[q], al[q] * a); poly(g, [[ex[q], ft[q]], [ex[q], sh[q]], [ex[q + 1], sh[q + 1]], [ex[q + 1], ft[q + 1]]]); g.fill(); g.fillStyle = rgba(q < 2 ? '#f4fdff' : '#8ccbf0', Math.min(1, al[q] + (body ? 0.06 : 0.16)) * a); poly(g, [[ex[q], sh[q]], tip, [ex[q + 1], sh[q + 1]]]); g.fill(); }
    if (!back) { const h = Math.min(L * 0.5, 74), gr = g.createLinearGradient(0, 6, 0, -h); gr.addColorStop(0, rgba('#eafaff', (body ? 0.34 : 0.75) * a)); gr.addColorStop(1, rgba('#bfe8ff', 0)); g.fillStyle = gr; poly(g, [[ex[0], 2], [ex[0], Math.max(-h, sh[0])], [ex[4], Math.max(-h, sh[4])], [ex[4], 2], [0, 9]]); g.fill(); }
    g.strokeStyle = rgba(back ? '#a5dcf8' : '#ffffff', (back ? 0.5 : 0.9) * a); g.lineWidth = back ? 1.2 : 1.8; poly(g, [[ex[0], ft[0]], [ex[0], sh[0]], tip, [ex[4], sh[4]], [ex[4], ft[4]]]); g.stroke();
    g.strokeStyle = rgba('#ffffff', (body ? 0.36 : 0.5) * a); g.lineWidth = 1.1; g.beginPath(); for (let q = 1; q < 4; q++) { g.moveTo(ex[q], ft[q] - 6); g.lineTo(ex[q], sh[q]); g.lineTo(tip[0], tip[1]); } for (let q = 0; q < 4; q++) { g.moveTo(ex[q], sh[q]); g.lineTo(ex[q + 1], sh[q + 1]); } g.stroke();
    g.restore();
  }
  const BITS = []; for (let i = 0; i < 40; i++) { const y = -8 - 186 * hash(i, 61), w = 62 * (0.55 + 0.45 * Math.sin(Math.PI * clamp(-y / 200, 0, 1))); BITS.push({ x: (hash(i, 62) - 0.5) * 2 * w, y, s: 7 + 13 * hash(i, 63), w: (hash(i, 64) - 0.5) * 16, v: [0, 1, 2, 3].map(j => [(j + 0.55 * hash(i * 5 + j, 65)) * TAU / 4, 0.6 + 0.6 * hash(i * 5 + j, 66)]) }); }
  R('frozen', {
    dur: 1e6, benchLen: 1.6, calm: 0.7, anchor: 'ground', demo: { endAt: 0.9 },
    back(g, t, k, o) {
      const x = o.end != null ? seg(t, o.end, o.end + 0.6) : 0, f = ease.outCubic(seg(t, 0, 0.35)), a = 1 - x;
      g.save(); g.scale(1, SQ); g.globalCompositeOperation = 'source-over'; g.fillStyle = rgba('#a9def8', 0.42 * a); g.beginPath(); for (let i = 0; i <= 40; i++) { const q = i / 40 * TAU, r = 136 * f * (0.74 + 0.5 * k.noise(Math.cos(q) * 2.6 + 3, Math.sin(q) * 2.6 + 3)); g.lineTo(Math.cos(q) * r, Math.sin(q) * r); } g.fill(); g.strokeStyle = rgba('#f0fcff', 0.6 * a); g.lineWidth = 3; g.stroke(); g.restore();
      k.pool(g, 0, 0, 96, '#4fb4ff', 0.6 * a * breath(t), SQ); g.globalCompositeOperation = 'source-over';
      if (o.end == null) ICE.forEach((c, i) => c[6] === 0 && block(g, k, c, i, ease.outBack(seg(t, c[5], c[5] + 0.18)), 1, t));
      else k.burst(g, { deep: '#123c78', main: '#4aa8ea', lite: '#a8e4ff', core: '#eafaff' }, 0, -96, 150 * ease.outExpo(seg(t, o.end, o.end + 0.14)), { n: 13, a: 1 - seg(t, o.end + 0.08, o.end + 0.3), seed: 9, inner: 0.5 });
    },
    draw(g, t, k, o) {
      const p = k.PAL.ice; g.globalCompositeOperation = 'source-over';
      if (o.end == null) {
        for (const ly of [1, 2]) ICE.forEach((c, i) => c[6] === ly && block(g, k, c, i, ease.outBack(seg(t, c[5], c[5] + 0.18)), 1, t));
        const fl = 1 - seg(t, 0.2, 0.42); if (t > 0.12 && fl > 0) { g.globalCompositeOperation = 'lighter'; k.glow(g, 0, -70, 74, p.main, 0.6 * fl); k.spray(g, p, t - 0.12, { n: 14, seed: 67, y: -20, ang: -HP, spread: 2.6, sp: [160, 420], life: [0.25, 0.5], size: [2, 5], drag: 2, grav: 800, jit: [110, 0], kind: 'chip' }); }
        g.globalCompositeOperation = 'source-over'; for (let i = 0; i < 6; i++) { const c = t * 0.3 + i / 6, ph = c % 1, s = i % 2 ? 1 : -1; k.puff(g, s * (36 + 78 * ph), 4 - 5 * ph, 17 + 17 * ph, i, '#dcf4ff', 0.36 * Math.sin(Math.PI * ph) * seg(t, 0.2, 0.6), i); }
        for (let i = 0; i < 5; i++) { const c = t * 0.55 + hash(i, 68), ph = c % 1, n = Math.floor(c) * 7 + i; g.globalCompositeOperation = 'lighter'; k.star4(g, (hash(n, 69) - 0.5) * 128, -26 - 160 * hash(n, 70), 13 * Math.sin(Math.PI * Math.min(1, ph * 2.4)), '#ffffff', seg(t, 0.25, 0.5), 0, 0.13); }
        return;
      }
      const dt = t - o.end, x = seg(dt, 0, 0.75); if (x >= 1) return false;
      for (let i = 0; i < 7; i++) { const f = seg(dt, 0, 0.6); if (f < 1) k.puff(g, (i - 3) * 24 * (1 + f), -40 - 26 * (i % 3) - 26 * f, 34 + 34 * f, i, '#c4e8fa', 0.45 * (1 - f), i); }
      BITS.forEach((b, i) => { const v = 150 + 300 * hash(i, 71), q = Math.atan2(b.y + 80, b.x * 1.3) + (hash(i, 72) - 0.5) * 0.7, [X, Y0] = fly(b.x, b.y, Math.cos(q) * v, Math.sin(q) * v - 130, dt, 1.6, 1150), Y = Math.min(Y0, 6 + 12 * hash(i, 73)), a = Math.min(1, (1 - x) * 2.2), w = b.w * dt, P4 = b.v.map(([z, r]) => [X + Math.cos(z + w) * r * b.s, Y + Math.sin(z + w) * r * b.s]);
        g.fillStyle = rgba(i % 3 ? '#8fd2f6' : '#d8f5ff', 0.85 * a); poly(g, P4); g.fill(); g.fillStyle = rgba('#3a86c8', 0.8 * a); poly(g, [P4[1], P4[2], [X, Y]]); g.fill(); g.strokeStyle = rgba('#ffffff', 0.9 * a); g.lineWidth = 1.2; poly(g, P4); g.stroke(); });
      const f = seg(dt, 0, 0.3); if (f < 1) { k.spikes(g, p, 0, -92, f, { n: 12, r0: 20, r1: 150, w: 9, seed: 7 }); g.globalCompositeOperation = 'lighter'; k.glow(g, 0, -92, 66 * (1 - f), '#dff6ff', 0.9 * (1 - f)); }
    },
  });
  const BREAK = new (typeof Path2D === 'undefined' ? function () { } : Path2D)('M190 0C130-6 84-34 48-62C18-86-34-88-50-54C-55-42-48-30-36-29C-40-42-27-57-10-52C6-47-2-16-40 0Z'), LIP = new (typeof Path2D === 'undefined' ? function () { } : Path2D)('M150-12C112-24 82-44 54-66C22-92-38-94-55-55C-60-41-50-27-35-28C-45-34-49-44-44-54C-32-78 14-76 42-54C70-32 104-20 150-12Z');
  const starUp = (g, k, x, y, s, a) => { g.globalCompositeOperation = 'lighter'; k.glow(g, x, y, s * 1.3, '#ffb52e', 0.7 * a); k.star4(g, x, y, s * 1.5, GOLD, a, 0, 0.26); k.star4(g, x, y, s * 0.75, '#fffbe4', a, 0, 0.3); };
  function breaker(g, x, y, s, a, tone) {
    if (a <= 0.01 || s <= 0.02) return; g.save(); g.translate(x, y); g.scale(s, s); const gr = g.createLinearGradient(-40, -40, 190, 0); gr.addColorStop(0, rgba(tone ? '#2bc9cf' : TIDE.main, 0.86 * a)); gr.addColorStop(0.45, rgba('#17a3b8', 0.6 * a)); gr.addColorStop(1, rgba(TIDE.deep, 0)); g.globalCompositeOperation = 'source-over'; g.fillStyle = gr; g.fill(BREAK);
    const lr = g.createLinearGradient(-50, 0, 150, 0); lr.addColorStop(0, rgba('#ffffff', a)); lr.addColorStop(0.5, rgba(TIDE.lite, 0.9 * a)); lr.addColorStop(1, rgba(TIDE.lite, 0)); g.fillStyle = lr; g.fill(LIP); g.restore();
  }
  R('tide_wave', {
    dur: 1.35, hitAt: 0.12, anchor: 'ground',
    back(g, t, k) { sweep(g, k, t, 0); },
    draw(g, t, k) { sweep(g, k, t, 1); },
  });
  function sweep(g, k, t, front) {
    for (const [dy, s, d, sd] of front ? [[62, 0.72, 0.1, 3]] : [[-58, 1.0, 0, 1], [-8, 1.15, 0.05, 2]]) {
      const f = seg(t, d, d + 1.0); if (f <= 0 || f >= 1) continue; const X = lerp(170, -330, ease.inOutSine(f) * 0.75 + f * 0.25), a = Math.min(1, f * 7, (1 - f) * 4), z = s * (0.55 + 0.6 * Math.sin(Math.PI * Math.min(1, f * 1.15)));
      g.globalCompositeOperation = 'lighter'; k.pool(g, X + 60, dy, 120 * s, TIDE.main, 0.6 * a, 0.16); breaker(g, X + 74 * z, dy + 3, z * 0.8, 0.75 * a, 1); breaker(g, X, dy + 5, z, a);
      g.globalCompositeOperation = 'source-over'; for (let i = 0; i < 9; i++) { const c = t / 0.42 + hash(i + sd * 9, 81), ph = c % 1, n = Math.floor(c) * 11 + i + sd; k.glow(g, X - 44 * z + (hash(n, 82) - 0.6) * 60 * ph, dy - 66 * z - 34 * ph + 70 * ph * ph + (hash(n, 83) - 0.5) * 24, 2.6, '#eafffb', a * (1 - ph)); }
      for (let i = 0; i < 6; i++) { const age = t - d - 0.12 - 0.1 * i, L = 0.7; if (age <= 0 || age > L) continue; const u = age / L, x0 = lerp(170, -330, ease.inOutSine(clamp((0.12 + 0.1 * i) / 1.0, 0, 1)) * 0.75 + (0.12 + 0.1 * i) * 0.25); starUp(g, k, x0 + 40 + 30 * hash(i + sd, 84), dy - 30 * s - 80 * ease.outQuad(u) * (front ? 0.7 : 1), 7 + 4 * hash(i + sd, 85), Math.min(1, u * 7, (1 - u) * 2.4)); }
    }
  }
  const NEAR = 0.42;
  const split = (sn, near, front, o) => (!o.rear && sn > near) === !!front;
  function eddy(g, k, t, front, o) {
    const n = 4, spin = 4.6 * ease.outQuad(seg(t, 0, 1.3)) + 0.5 * t, grow = ease.outBack(seg(t, 0, 0.3)) * (1 - ease.inQuad(seg(t, 1.0, 1.45))), a = Math.min(1, t * 9) * (1 - seg(t, 1.05, 1.5)); if (a <= 0) return; const L = [];
    for (let i = 0; i < n; i++) { const q = (i * TAU / n + 0.3 + spin) % TAU, sn = Math.sin(q); if (split(sn, NEAR, front, o)) L.push([sn, q, i]); }
    L.sort((p, q) => p[0] - q[0]);
    for (const [sn, q, i] of L) { const z = (sn > 0 ? 0.47 + 0.05 * (i % 2) : 0.62) * grow, x = Math.cos(q) * 76, y = sn * 76 * SQ + 7, turn = Math.max(0.3, Math.pow(Math.abs(sn), 0.6)); g.save(); g.translate(x, y); g.scale((sn > 0 ? 1 : -1) * turn, 1); breaker(g, 34 * z, 0, z * 0.78, 0.7 * a, 1); breaker(g, 0, 0, z, a); g.restore(); for (let j = 0; j < 4; j++) { const c = t / 0.36 + hash(i * 4 + j, 86), ph = c % 1; k.glow(g, x - (sn > 0 ? 1 : -1) * 30 * z * turn + (hash(i * 4 + j, 82) - 0.5) * 30, y - 56 * z - 30 * ph + 52 * ph * ph, 2.3, '#eafffb', a * (1 - ph)); } }
  }
  R('tide_ally', {
    dur: 6, benchLen: 1.7, anchor: 'ground', demo: { wait: 0 },
    back(g, t, k, o) {
      t -= (o.wait || 0) + (o.after || 0); if (t <= 0 || t > 1.65) return; const a = Math.min(1, t * 8) * (1 - seg(t, 1.0, 1.6)); k.pool(g, 0, 2, 112, TIDE.main, 0.75 * a, SQ);
      g.save(); g.scale(1, SQ); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 3; i++) { const f = seg(t, i * 0.16, 0.6 + i * 0.16); if (f > 0 && f < 1) hoop(g, i % 2 ? TIDE.lite : TIDE.main, 34 + 84 * ease.outCubic(f), 15 * (1 - f), 0, TAU, 1 - f, 1); } g.restore();
      shaft(g, TIDE.main, 0, 6, 210, 260 * ease.outCubic(seg(t, 0.1, 0.6)), 0.45 * a); eddy(g, k, t, 0, o); goldUp(g, k, t, 0, o);
    },
    draw(g, t, k, o) { t -= (o.wait || 0) + (o.after || 0); if (t > 1.65) return false; if (t <= 0) return; eddy(g, k, t, 1, o); goldUp(g, k, t, 1, o); },
  });
  function goldUp(g, k, t, front, o) { for (let i = 0; i < 17; i++) { const age = t - 0.18 - 0.75 * hash(i, 87), L = 0.6 + 0.35 * hash(i, 88); if (age <= 0 || age >= L) continue; const q = hash(i, 89) * TAU, sn = Math.sin(q); if (!split(sn, NEAR, front, o)) continue; const f = age / L, x = Math.cos(q) * 84, y = sn * 84 * SQ - 14 - 165 * ease.outQuad(f) * (front ? 0.62 : 1); starUp(g, k, x, y, 5.5 + 5 * hash(i, 90), Math.min(1, f * 6, (1 - f) * 2.4) * (Math.abs(x) < 40 && front ? 0.5 : 1)); } }
  const arrowUp = (g, k, x, y, s, a) => { if (a <= 0.01) return; g.globalCompositeOperation = 'lighter'; k.glow(g, x, y, s * 1.5, '#ff9a1e', 0.55 * a); g.globalCompositeOperation = 'source-over'; const P8 = m => [[0, -1.5], [0.98, -0.12], [0.42, -0.2], [0.34, 1.1], [0, 1.42], [-0.34, 1.1], [-0.42, -0.2], [-0.98, -0.12]].map(([u, v]) => [x + u * s * m[0], y + v * s * m[1]]); g.fillStyle = rgba('#a8430a', 0.95 * a); poly(g, P8([1.3, 1.17])); g.fill(); g.fillStyle = rgba('#ffc23a', a); poly(g, P8([1, 1])); g.fill(); g.fillStyle = rgba('#fff3b8', a); poly(g, [[x, y - 1.36 * s], [x, y + 1.15 * s], [x - 0.24 * s, y + 0.95 * s], [x - 0.3 * s, y - 0.3 * s], [x - 0.74 * s, y - 0.2 * s]]); g.fill(); };
  function arrows(g, k, t, o, front) {
    const x0 = o.end != null ? seg(t, o.end, o.end + 0.42) : 0, a0 = 1 - x0, jump = 1 - ease.outCubic(seg(t, 0, 0.5));
    for (let i = 0; i < 7; i++) { const c = t / 2.6 + i / 7 + 0.31 * (i % 2), ph = c % 1, q = i * TAU / 7 + 0.5 * t, sn = Math.sin(q); if (!split(sn, 0.3, front, o)) continue; const r = 68 + 22 * x0, x = Math.cos(q) * r, y = sn * r * SQ - 2 - 62 * ph - 46 * jump * seg(t, 0, 0.2) - 90 * ease.outQuad(x0), a = Math.min(1, ph * 5, (1 - ph) * 3.4) * a0 * Math.min(1, t * 6); arrowUp(g, k, x, y, (9.8 + 1.8 * sn) * (1 - 0.3 * ph), a); }
  }
  const late = (t, o) => o.wait ? [t - o.wait, o.end != null ? Object.assign({}, o, { end: Math.max(0, o.end - o.wait) }) : o] : [t, o];
  R('power_up', {
    dur: 1e6, benchLen: 1.6, calm: 2.2, anchor: 'ground', demo: { endAt: 1.2 },
    back(g, t, k, o) {
      [t, o] = late(t, o); if (t <= 0) return;
      const x = o.end != null ? seg(t, o.end, o.end + 0.42) : 0, a = Math.min(1, t * 5) * (1 - x), P = k.PAL.power; k.pool(g, 0, 2, 82, '#ff9a1e', 0.62 * a * breath(t), SQ);
      g.save(); g.scale(1, SQ); g.globalCompositeOperation = 'source-over'; for (let i = 0; i < 3; i++) { const q = i * TAU / 3 + 0.5 * t; hoop(g, '#c4570a', 68 + 30 * x, 12, q, q + 1.75, 0.8 * a, 1, 1); hoop(g, P.main, 68 + 30 * x, 7.5, q, q + 1.7, a, 1, 1); } g.restore();
      const f = seg(t, 0, 0.45); if (f < 1) for (let i = 0; i < 9; i++) { const q = Math.PI * (1 + (i + 0.5) / 9); shaft(g, P.main, Math.cos(q) * 68, Math.sin(q) * 68 * SQ + 2, 24, 130 * ease.outCubic(f) * (0.6 + 0.5 * hash(i, 91)), 0.7 * (1 - f)); }
      arrows(g, k, t, o, 0);
    },
    draw(g, t, k, o) {
      [t, o] = late(t, o); if (t <= 0) return o.end == null; if (o.end != null && t > o.end + 0.6) return false; arrows(g, k, t, o, 1);
      if (o.end != null) k.spray(g, { main: '#ffc23a', lite: '#fff0b0', core: '#ffffff' }, t - o.end, { n: 20, seed: 92, y: -24, ang: -HP, spread: 3.6, sp: [60, 210], life: [0.25, 0.55], size: [1.6, 3], drag: 2.6, grav: -60, jit: [130, 34], kind: 'glow' });
      else if (t < 0.7 && !o.rear) k.spray(g, { main: '#ffc23a', lite: '#fff0b0', core: '#ffffff' }, t, { n: 12, seed: 93, y: 0, ang: -HP, spread: 0.7, sp: [140, 320], life: [0.25, 0.5], size: [1.4, 2.6], drag: 2.4, grav: 0, jit: [140, 20] });
    },
  });
})();

// base/vfx_free/fx/boxer.js

(function () {
  'use strict';
  const K = VFXFree.kit, { rgba, hash, seg, lerp, clamp, ease, TAU } = K, HP = Math.PI / 2;
  const R = (id, d) => VFXFree.register(id, Object.assign({}, d, { back: d.back && ((g, t, k, o) => { if (!o.pre || t < d.hitAt) d.back(g, t, k, o); }), draw: (g, t, k, o) => o.pre && t >= d.hitAt ? false : d.draw(g, t, k, o) }));
  const BLUE = { deep: '#12408f', main: '#4fb4ff', lite: '#d3f0ff', core: '#ffffff' };
  const over = g => { g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; };
  function darts(g, p, x, y, f, o) {
    if (f <= 0 || f >= 1) return; over(g);
    const n = o.n || 7, sd = o.seed || 1, e = ease.outExpo(f), k2 = ease.inQuad(f), sp = o.spread == null ? TAU : o.spread;
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) {
      const q = (o.ang || 0) + (sp >= TAU ? i * TAU / n + (hash(i, sd) - 0.5) * 0.4 : ((i + 0.5) / n - 0.5) * sp + (hash(i, sd) - 0.5) * sp / n * 0.8);
      const L = o.r1 * (0.5 + 0.55 * hash(i, sd + 1)), r0 = o.r0 || 10, tip = lerp(r0, L, e), base = lerp(r0, L, Math.min(1, k2 * 1.05)), w = (o.w || 9) * (0.55 + 0.8 * hash(i, sd + 2)) * (1 - k2);
      if (tip - base < 1 || w < 0.4) continue; const c = Math.cos(q), s = Math.sin(q), m = pass ? 0 : 2.2, W = w / 2 + m;
      g.fillStyle = rgba(pass ? (i % 3 === 1 ? p.lite : p.main) : p.deep, pass ? 1 : 0.85); g.beginPath();
      g.moveTo(x + c * (tip + m * 3), y + s * (tip + m * 3)); g.lineTo(x + c * (base + (tip - base) * 0.3) - s * W, y + s * (base + (tip - base) * 0.3) + c * W); g.lineTo(x + c * (base - m), y + s * (base - m)); g.lineTo(x + c * (base + (tip - base) * 0.3) + s * W, y + s * (base + (tip - base) * 0.3) - c * W); g.closePath(); g.fill();
    }
  }
  function shell(g, c, x, y, ang, r, w, half, a, cx) {
    if (a <= 0.01 || r <= 1) return; g.save(); g.translate(x, y); g.rotate(ang); g.scale(cx || 1, 1); g.fillStyle = rgba(c, a);
    g.beginPath(); g.arc(0, 0, r, -half, half); const ex = Math.cos(half) * r; g.quadraticCurveTo(2 * (r - w) - ex, 0, ex, -Math.sin(half) * r); g.fill(); g.restore();
  }
  function dots(g, c, x, y, ang, r0, r1, half, size, a) {
    if (a <= 0.01) return; g.save(); g.translate(x, y); g.rotate(ang); g.fillStyle = rgba(c, a); g.beginPath();
    for (let r = r0, j = 0; r < r1; r += size * 2.3, j++) { const n = Math.max(1, Math.round(r * half * 2 / (size * 2.5))), z = size * (1 - (r - r0) / (r1 - r0)); if (z < 0.5) break; for (let i = 0; i < n; i++) { const q = ((i + (j % 2 ? 0.5 : 0)) / n - 0.5) * 2 * half, X = Math.cos(q) * r, Y = Math.sin(q) * r; g.moveTo(X + z, Y); g.arc(X, Y, z, 0, TAU); } }
    g.fill(); g.restore();
  }
  function swoosh(g, p, o) {
    const a = o.a == null ? 1 : o.a, head = clamp(o.head, 0, 1); if (a <= 0.01 || head <= 0.03) return; over(g);
    g.save(); g.translate(o.x, o.y); g.rotate(o.rot || 0);
    const A = u => o.a0 + (o.a1 - o.a0) * u, N = 22, strips = [[-0.16, 1.16, 0, p.deep], [0, 0.3, 0.06, p.main], [0.26, 0.62, 0.22, p.main], [0.36, 0.52, 0.34, p.core], [0.58, 0.8, 0.12, p.main], [0.78, 1, 0.38, p.lite]];
    for (const [v0, v1, lag, c] of strips) {
      const t0 = Math.max(o.from || 0, lerp(o.tail || 0, head, lag)), n = N; if (head - t0 < 0.02) continue;
      const pt = (s, v) => { const u = lerp(t0, head, s), q = A(u), g0 = Math.pow(clamp((u - (o.tail || 0)) / Math.max(0.05, head - (o.tail || 0)), 0, 1), 0.8), cap = Math.sqrt(Math.max(0, 1 - Math.pow(clamp((s - 0.9) / 0.1, 0, 1), 2))), W = o.w * g0, d = (v - 0.5) * W * cap; return [Math.cos(q) * (o.rx - d), Math.sin(q) * (o.ry - d * 0.9)]; };
      g.fillStyle = rgba(c, a * (c === p.deep ? 0.8 : 1)); g.beginPath();
      for (let i = 0; i <= n; i++) { const q = pt(i / n, v0); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); } for (let i = n; i >= 0; i--) { const q = pt(i / n, v1); g.lineTo(q[0], q[1]); }
      g.closePath(); g.fill();
    }
    g.restore();
  }
  function sonic(g, c, x, y, r, w, sq, a, half, tilt) {
    if (a <= 0.01 || r <= 1) return; const N = 30, q0 = half ? (half > 0 ? HP : -HP) : 0, q1 = q0 + (half ? Math.PI : TAU); over(g);
    g.save(); g.translate(x, y); g.rotate(tilt || 0); g.fillStyle = rgba(c, a); g.beginPath();
    for (let i = 0; i <= N; i++) { const q = lerp(q0, q1, i / N); g.lineTo(Math.cos(q) * r * sq, Math.sin(q) * r); }
    for (let i = N; i >= 0; i--) { const q = lerp(q0, q1, i / N), rr = r - w * (0.22 + 0.78 * Math.abs(Math.sin(q * 0.5 + 0.6))); g.lineTo(Math.cos(q) * rr * sq, Math.sin(q) * rr); }
    g.closePath(); g.fill(); g.restore();
  }
  const pop = (te, d) => ease.outBack(seg(te, 0, d || 0.06));
  R('bx_jab', {
    dur: 0.4, hitAt: 0.04, anchor: 'center',
    draw(g, t, k, o) {
      const p = k.pal(o, 'boxer'), te = t - 0.04;
      darts(g, p, -58, 2, seg(t, 0, 0.14), { n: 2, ang: 0, spread: 0.3, r0: 0, r1: 66, w: 8, seed: 3 }); if (te < 0) return;
      darts(g, p, 6, -6, seg(te, 0, 0.24), { n: 5, ang: -0.1, spread: 2.5, r0: 22, r1: 74, w: 8, seed: 4 });
      const f = seg(te, 0.05, 0.17); if (f < 1) k.burst(g, p, 6, -5, 33 * pop(te, 0.04) * (1 - f * 0.75), { n: 8, a: 1, seed: 5, inner: 0.52, rot: 0.2 });
    },
  });
  R('bx_cross', {
    dur: 0.62, hitAt: 0.06, anchor: 'center',
    back(g, t, k, o) {
      const p = k.pal(o, 'boxer'), te = t - 0.06; if (te < 0) return; const e = ease.outExpo(seg(te, 0, 0.2)), a = 1 - seg(te, 0.12, 0.34); over(g);
      const L = 60 + 205 * e, h = 0.56; g.save(); g.translate(-22, 0); g.rotate(-0.1); for (const [s, c, al] of [[1, p.deep, 0.8], [0.84, p.main, 0.95], [0.5, p.lite, 0.9]]) { g.fillStyle = rgba(c, al * a); g.beginPath(); g.moveTo(-6 + 170 * seg(te, 0.1, 0.34), 0); g.lineTo(L * Math.cos(h * s), -L * Math.sin(h * s)); g.lineTo(L * 0.86, -L * 0.1 * s); g.lineTo(L * (0.9 + 0.1 * s), 0); g.lineTo(L * 0.86, L * 0.1 * s); g.lineTo(L * Math.cos(h * s), L * Math.sin(h * s)); g.closePath(); g.fill(); } g.restore();
      dots(g, p.lite, 0, 0, -0.1, L * 0.62, L * 1.35, 0.46, 6, 0.7 * a);
    },
    draw(g, t, k, o) {
      const p = k.pal(o, 'boxer'), te = t - 0.06;
      darts(g, p, -104, 4, seg(t, 0, 0.2), { n: 3, ang: 0, spread: 0.24, r0: 0, r1: 116, w: 12, seed: 6 }); if (te < 0) return; over(g);
      for (let i = 0; i < 3; i++) { const f = seg(te, i * 0.035, 0.26 + i * 0.05); if (f > 0 && f < 1) shell(g, [p.main, p.lite, p.core][i], -34 + 26 * i, 0, -0.1, 44 + 118 * ease.outCubic(f), 24 * (1 - f) + 1, 0.74 - 0.12 * i, 1 - f * f); }
      darts(g, p, 2, -4, seg(te, 0, 0.32), { n: 9, ang: -0.1, spread: 3.6, r0: 34, r1: 138, w: 12, seed: 7 });
      const f = seg(te, 0.08, 0.24); if (f < 1) k.burst(g, p, 0, -2, 54 * pop(te) * (1 - f * 0.8), { n: 10, seed: 8, inner: 0.5 });
      k.spray(g, p, te, { n: 9, seed: 9, x: 4, ang: -0.2, spread: 2, sp: [180, 420], life: [0.25, 0.45], size: [3, 5.5], drag: 2, grav: 700, kind: 'chip' });
    },
  });
  const HOOK = { x: -84, y: -34, rx: 100, ry: 46, rot: 0.36, a0: -3.7, a1: 0.16, w: 42 };
  function hook(g, p, t, from) { const out = seg(t, 0.17, 0.42); swoosh(g, p, Object.assign({}, HOOK, { head: ease.outQuad(seg(t, 0, 0.1)), tail: 0.9 * ease.inQuad(out), w: HOOK.w * (1 - 0.6 * out), a: 1 - seg(t, 0.36, 0.44), from })); }
  R('bx_hook', {
    dur: 0.72, hitAt: 0.09, anchor: 'center',
    back(g, t, k, o) { const p = k.pal(o, 'boxer'); hook(g, p, t, 0); const te = t - 0.09; if (te > 0) dots(g, p.main, 14, 0, 0.62, 50, 90 + 130 * ease.outExpo(seg(te, 0, 0.2)), 0.6, 6.5, 0.85 * (1 - seg(te, 0.15, 0.4))); },
    draw(g, t, k, o) {
      const p = k.pal(o, 'boxer'), te = t - 0.09; hook(g, p, t, 0.62); if (te < 0) return; over(g);
      for (let i = 0; i < 3; i++) { const f = seg(te, i * 0.03, 0.26 + i * 0.05); if (f > 0 && f < 1) shell(g, [p.main, p.lite, p.core][i], -26 + i * 16, -34 + i * 8, 0.66, 60 + (104 - i * 14) * ease.outCubic(f), 20 * (1 - f) + 1, 0.74 - i * 0.12, 1 - f * f); }
      darts(g, p, 8, 4, seg(te, 0, 0.34), { n: 6, ang: 0.66, spread: 1.5, r0: 26, r1: 142, w: 13, seed: 12 });
      const f = seg(te, 0.07, 0.24); if (f < 1) k.burst(g, p, 6, 2, 50 * pop(te) * (1 - f * 0.8), { n: 9, seed: 13, inner: 0.44, sq: 0.8, rot: 0.6 });
    },
  });
  R('bx_upper', {
    dur: 0.95, hitAt: 0.07, anchor: 'center',
    back(g, t, k, o) {
      const p = k.pal(o, 'boxer'), te = t - 0.07; if (te < 0) return; over(g);
      const X = 54, Y = 78;
      for (let pass = 0; pass < 3; pass++) for (let i = 0; i < 11; i++) {
        const u = (i - 5) / 5, d = Math.abs(u), born = 0.015 * d * 5 + 0.03 * hash(i, 71), f = seg(te, born, born + 0.5); if (f <= 0 || f >= 1) continue;
        const H = (345 - 170 * d) * (0.85 + 0.3 * hash(i, 72)), top = H * ease.outExpo(Math.min(1, f * 1.5)), bot = H * 1.02 * Math.pow(f, 2.4), h = top - bot; if (h < 6) continue;
        const x = X + u * 60, lean = u * 0.2, w = (30 - 9 * d) * (1 - 0.6 * f * f), m = pass ? 0 : 4, z = pass === 2 ? 0.45 : 1, c = pass === 0 ? p.deep : pass === 1 ? (i % 2 ? p.main : p.lite) : (i % 2 ? p.lite : p.core);
        const at = q => [x + Math.sin(lean) * q * (1 + 0.5 * q / 345), Y - q * Math.cos(lean)], [bx, by] = at(bot - m), [mx, my] = at(bot + h * 0.3), [tx, ty] = at(bot + h * (pass === 2 ? 0.8 : 1) + m * 4), W = w * z + m;
        g.fillStyle = rgba(c, pass ? 1 : 0.85); g.beginPath(); g.moveTo(bx - W * 0.45, by); g.quadraticCurveTo(mx - W * 0.9, my, tx, ty); g.quadraticCurveTo(mx + W * 0.9, my, bx + W * 0.45, by); g.closePath(); g.fill();
      }
      for (let i = 0; i < 3; i++) { const f = seg(te, 0.03 + i * 0.07, 0.36 + i * 0.1); if (f > 0 && f < 1) { g.save(); g.translate(X, 60 - (70 + 80 * i) * 1 - 60 * f); g.rotate(HP); sonic(g, i % 2 ? p.lite : p.core, 0, 0, 62 + 58 * f, 12 * (1 - f) + 1, 0.26, (1 - f), -1); g.restore(); } }
    },
    draw(g, t, k, o) {
      const p = k.pal(o, 'boxer'), te = t - 0.07, out = seg(t, 0.14, 0.4);
      swoosh(g, p, { x: -72, y: -34, rx: 80, ry: 122, a0: 1.75, a1: -0.95, w: 30 * (1 - 0.5 * out), head: ease.outQuad(seg(t, 0, 0.13)), tail: 0.92 * ease.inQuad(out), a: 1 - seg(t, 0.34, 0.42) }); if (te < 0) return; over(g);
      for (let i = 0; i < 3; i++) { const f = seg(te, 0.03 + i * 0.07, 0.36 + i * 0.1); if (f > 0 && f < 1) { g.save(); g.translate(54, 60 - (70 + 80 * i) - 60 * f); g.rotate(HP); sonic(g, i % 2 ? p.lite : p.core, 0, 0, 62 + 58 * f, 12 * (1 - f) + 1, 0.26, 1 - f, 1); g.restore(); } }
      darts(g, p, 40, -60, seg(te, 0.02, 0.42), { n: 7, ang: -HP, spread: 1.1, r0: 40, r1: 215, w: 14, seed: 15 });
      const f = seg(te, 0.07, 0.24); if (f < 1) k.burst(g, p, 4, 0, 50 * pop(te) * (1 - f * 0.8), { n: 9, seed: 16, inner: 0.48, rot: -0.3 });
      k.spray(g, p, te, { n: 10, seed: 17, x: 20, y: 0, ang: -HP, spread: 1.2, sp: [260, 560], life: [0.4, 0.75], size: [3, 6], drag: 1.4, grav: 900, kind: 'chip' });
    },
  });
  function mark(g, p, x, y, s, rot, a) {
    if (a <= 0.01) return; g.save(); g.translate(x, y); g.rotate(rot); g.scale(s, s); g.lineCap = g.lineJoin = 'round'; over(g);
    const shape = () => { for (let i = 0; i < 4; i++) { const X = -10.5 + i * 7, h = [5, 7, 7, 5][i]; g.moveTo(X, -h); g.lineTo(X, 3); } g.moveTo(-9, 10); g.lineTo(6, 9); };
    g.strokeStyle = rgba(p.deep, a * 0.9); g.lineWidth = 12; g.beginPath(); shape(); g.stroke();
    g.strokeStyle = rgba(p.main, a); g.lineWidth = 6.6; g.beginPath(); shape(); g.stroke();
    g.strokeStyle = rgba(p.lite, a); g.lineWidth = 2.2; g.beginPath(); for (let i = 0; i < 4; i++) { const X = -11.5 + i * 7, h = [5, 7, 7, 5][i]; g.moveTo(X, -h); g.lineTo(X, -h + 3.5); } g.stroke(); g.restore();
  }
  const SPOT = [[14, -46, -0.35], [58, -6, 0.2], [70, -74, 0.3], [2, 8, -0.15], [44, -40, 0.05]];
  R('bx_flurry', {
    dur: 0.78, hitAt: 0.03, anchor: 'center', demos: [{ i: 0 }, { i: 1 }, { i: 2 }, { i: 3 }, { i: 4 }],
    draw(g, t, k, o) {
      const p = k.pal(o, 'boxer'), i = (o.i || 0) % 5, [x, y, r] = SPOT[i], te = t - 0.03;
      darts(g, p, x - 62, y + 8, seg(t, 0, 0.13), { n: 2, ang: -0.1, spread: 0.36, r0: 0, r1: 64, w: 8, seed: 20 + i }); if (te < 0) return;
      const f = seg(te, 0.03, 0.12); if (f < 1) k.burst(g, p, x, y, 32 * pop(te, 0.04) * (1 - f * 0.5), { n: 8, seed: 21 + i, inner: 0.5, a: 1 - f });
      darts(g, p, x, y, seg(te, 0, 0.24), { n: 6, r0: 20, r1: 52, w: 7, seed: 22 + i });
      mark(g, p, x, y, 1.15 + 0.75 * (1 - ease.outCubic(seg(te, 0, 0.1))), r, Math.min(1, te * 40) * (1 - seg(te, 0.42, 0.72)));
    },
  });
  R('bx_finish', {
    dur: 0.95, hitAt: 0.06, anchor: 'center',
    back(g, t, k, o) {
      const p = k.pal(o, 'boxer'), te = t - 0.06; if (te < 0) return; const f = seg(te, 0.12, 0.36);
      if (f < 1) k.burst(g, p, 40, -30, (128 * pop(te, 0.08) + 14 * te) * (1 - 0.45 * ease.inQuad(f)), { n: 14, a: 1 - f * f, seed: 24, inner: 0.6 });
      dots(g, p.main, 40, -30, 0, 104, 120 + 110 * ease.outExpo(seg(te, 0, 0.22)), Math.PI, 7, 0.8 * (1 - seg(te, 0.18, 0.45)));
    },
    draw(g, t, k, o) {
      const p = k.pal(o, 'boxer'), te = t - 0.06;
      darts(g, p, -120, 2, seg(t, 0, 0.2), { n: 4, ang: 0, spread: 0.3, r0: 0, r1: 130, w: 13, seed: 25 }); if (te < 0) return; over(g);
      const f = seg(te, 0.08, 0.26); if (f < 1) k.burst(g, p, 4, -4, 62 * pop(te) * (1 - f * 0.85), { n: 10, seed: 26, inner: 0.5 });
      const rf = seg(te, 0, 0.36); sonic(g, p.lite, 30 + 60 * rf, -20, 50 + 110 * ease.outCubic(rf), 34 * (1 - rf), 0.5, 1 - rf * rf, 0, -0.1);
      for (let i = 0; i < 5; i++) { const q = -2.5 + i * 0.92, e = ease.outCubic(seg(te, 0, 0.5)), d = 46 + 105 * e, a = Math.min(1, te * 30) * (1 - seg(te, 0.26, 0.52)); mark(g, p, 40 + Math.cos(q) * d, -34 + Math.sin(q) * d * 0.85, 1.3 - 0.35 * e, q * 0.35, a); }
      darts(g, p, 20, -14, seg(te, 0, 0.36), { n: 12, r0: 52, r1: 190, w: 14, seed: 27 });
      k.spray(g, p, te, { n: 14, seed: 28, x: 10, y: -10, ang: -0.6, spread: 3, sp: [220, 520], life: [0.35, 0.7], size: [3, 6.5], drag: 1.8, grav: 850, kind: 'chip' });
    },
  });
  function wrap(g, t, near) {
    const out = seg(t, 0.12, 0.42), o = { x: 8, y: -14, rx: 112, ry: 80, rot: -0.22, a0: -0.35, a1: -5.0, w: 34 * (1 - 0.55 * out), head: ease.outCubic(seg(t, -0.05, 0.2)), tail: 0.95 * ease.inQuad(out), a: 1 - seg(t, 0.34, 0.44) };
    swoosh(g, BLUE, near ? Object.assign(o, { from: 0.56 }) : o);
  }
  R('bx_slip', {
    dur: 0.75, hitAt: 0, anchor: 'center',
    back(g, t, k, o) {
      const p = BLUE; over(g); wrap(g, t, false);
      for (let i = 0; i < 4; i++) { const f = seg(t, i * 0.045, 0.34 + i * 0.07); if (f <= 0 || f >= 1) continue; const x = 34 + i * 27 + 16 * f, a = (1 - f) * (0.95 - i * 0.15); shell(g, p.deep, x - 84, -14, 0, 126, 46 - i * 7, 0.94, a * 0.8, 0.8); shell(g, i % 2 ? p.main : p.lite, x - 84, -14, 0, 120, (36 - i * 6) * (1 - f * 0.6), 0.86, a, 0.8); }
      dots(g, p.main, -30, -10, 0, 100, 215, 0.5, 5.5, 0.55 * (1 - seg(t, 0.12, 0.42)));
    },
    draw(g, t, k, o) {
      const p = BLUE; wrap(g, t, true); over(g);
      for (let i = 0; i < 5; i++) {
        const f = seg(t, i * 0.025, 0.3 + i * 0.04); if (f <= 0 || f >= 1) continue; const y = [-104, -70, 30, 58, 84][i], bow = [-22, -10, 10, 14, 8][i], L = [200, 120, 150, 230, 140][i], x1 = 120 - 170 * ease.outCubic(f), x0 = x1 + L * (1 - ease.inQuad(f)), w = [13, 7, 6, 12, 6][i] * (1 - f * 0.7);
        g.fillStyle = rgba(i % 2 ? p.lite : p.main, 1 - f * f); g.beginPath(); g.moveTo(x1, y); g.quadraticCurveTo((x0 + x1) / 2, y + bow - w, x0, y + bow * 0.3); g.quadraticCurveTo((x0 + x1) / 2, y + bow + w, x1, y); g.fill();
      }
      k.spray(g, p, t, { n: 10, seed: 31, x: 10, y: 10, ang: Math.PI, spread: 1.3, sp: [120, 340], life: [0.25, 0.5], size: [1.4, 2.6], drag: 3, grav: 0, jit: [60, 170] });
    },
  });
  R('bx_counter', {
    dur: 0.85, hitAt: 0.08, anchor: 'center',
    back(g, t, k, o) {
      const p = k.pal(o, 'boxer'), te = t - 0.08; if (te < 0) return; const f = seg(te, 0.1, 0.34);
      if (f < 1) { const r = 104 * pop(te, 0.07) * (1 - 0.4 * f); k.burst(g, { deep: BLUE.deep, main: BLUE.main, lite: BLUE.lite, core: BLUE.lite }, 26, -14, r * 1.16, { n: 11, seed: 33, a: 1 - f * f, inner: 0.56 }); k.burst(g, p, 26, -14, r * 0.92, { n: 11, seed: 33, a: 1 - f * f, inner: 0.56 }); }
      dots(g, BLUE.main, 26, -14, -0.2, 90, 110 + 130 * ease.outExpo(seg(te, 0, 0.22)), 0.9, 6.5, 0.8 * (1 - seg(te, 0.16, 0.42)));
    },
    draw(g, t, k, o) {
      const p = k.pal(o, 'boxer'), te = t - 0.08, out = seg(t, 0.14, 0.38);
      swoosh(g, BLUE, { x: -92, y: -40, rx: 104, ry: 62, rot: 0.1, a0: 2.9, a1: 0.55, w: 34 * (1 - 0.5 * out), head: ease.outQuad(seg(t, 0, 0.09)), tail: 0.92 * ease.inQuad(out), a: 1 - seg(t, 0.32, 0.4) }); if (te < 0) return; over(g);
      for (let i = 0; i < 3; i++) { const ff = seg(te, i * 0.035, 0.28 + i * 0.05); if (ff > 0 && ff < 1) shell(g, i === 1 ? p.main : i ? BLUE.lite : BLUE.main, -24 + 20 * i, 0, -0.22, 50 + 128 * ease.outCubic(ff), 19 * (1 - ff) + 1, 0.72 - 0.1 * i, 1 - ff * ff); }
      darts(g, p, 4, -4, seg(te, 0, 0.34), { n: 8, ang: -0.2, spread: 3.2, r0: 36, r1: 160, w: 13, seed: 34 }); darts(g, BLUE, 4, -4, seg(te, 0.02, 0.4), { n: 5, ang: -0.1, spread: 2.6, r0: 44, r1: 185, w: 8, seed: 35 });
      const f = seg(te, 0.08, 0.26); if (f < 1) k.burst(g, p, 2, -2, 56 * pop(te) * (1 - f * 0.85), { n: 10, seed: 36, inner: 0.48 });
    },
  });
  R('bx_charge', {
    dur: 4, benchLen: 0.85, anchor: 'center', demo: { len: 0.78 },
    back(g, t, k, o) {
      const p = k.pal(o, 'boxer'), L = o.len || 0.78, f = seg(t, 0, L), a = Math.min(1, t * 9) * (1 - seg(t, L, L + 0.06)); if (a <= 0) return; over(g);
      const beat = 1 + 0.09 * Math.sin(t * 38), r = (26 + 46 * ease.outQuad(f)) * beat;
      k.burst(g, p, 0, 0, r, { n: 12, seed: 40 + Math.floor(t * 14) % 3, a: 0.95 * a, inner: 0.62 });
    },
    draw(g, t, k, o) {
      const p = k.pal(o, 'boxer'), L = o.len || 0.78, f = seg(t, 0, L); if (t > L + 0.06) return false; const a = Math.min(1, t * 9) * (1 - seg(t, L, L + 0.06)); over(g);
      const per = 0.3; for (let i = 0; i < 20; i++) {
        const c = t / per * (1 + 0.5 * f) + hash(i, 41), ph = c % 1, cyc = Math.floor(c), q = hash(i * 7 + cyc, 42) * TAU, r1 = lerp(118, 20, ease.inQuad(ph)), len = 46 * (0.5 + 0.8 * hash(i, 43)) * Math.sin(Math.PI * Math.min(1, ph * 1.15)), w = 8 + 7 * hash(i, 44); if (len < 1) continue;
        const cx = Math.cos(q), sy = Math.sin(q); g.fillStyle = rgba(i % 3 ? p.main : p.lite, a * Math.min(1, ph * 3)); g.beginPath(); g.moveTo(cx * r1, sy * r1); g.lineTo(cx * (r1 + len) - sy * w / 2, sy * (r1 + len) + cx * w / 2); g.lineTo(cx * (r1 + len * 0.8), sy * (r1 + len * 0.8)); g.lineTo(cx * (r1 + len) + sy * w / 2, sy * (r1 + len) - cx * w / 2); g.closePath(); g.fill();
      }
      for (let i = 0; i < 2; i++) { const c = (t / 0.34 + i * 0.5) % 1; k.ring(g, i ? p.lite : p.main, 0, 0, lerp(92, 22, ease.inQuad(c)), { w: 17 * c + 2, a: a * c, op: 'source-over', side: i * 2 }); }
      const gl = ease.bump(seg(t, L - 0.16, L + 0.06), 0.6); if (gl > 0) { k.star4(g, 0, 0, 74 * gl, p.lite, gl, 0, 0.13); k.star4(g, 0, 0, 34 * gl, p.core, gl, 0.785, 0.2); }
    },
  });
  const RINGS = [[74, 46, 0, 26, 0.46], [118, 25, 0.05, 84, 0.42], [164, 12, 0.11, 146, 0.38]];
  function rings(g, p, te, half) { RINGS.forEach(([r, w, d, dx, sq], i) => { const f = seg(te, d, d + 0.5); if (f <= 0 || f >= 1) return; const e = ease.outExpo(f), a = 1 - Math.pow(f, 2.2), X = -6 + dx * e, r1 = r * (0.35 + 0.8 * e); sonic(g, p.deep, X, -16, r1 + 5, w * (1 - f * 0.6) + 11, sq, a * 0.9, half, -0.08); sonic(g, [p.core, p.lite, p.main][i], X, -16, r1, w * (1 - f * 0.6), sq, a, half, -0.08); }); }
  R('bx_power', {
    dur: 1.25, hitAt: 0.07, anchor: 'center',
    back(g, t, k, o) {
      const p = k.pal(o, 'boxer'), te = t - 0.07; if (te < 0) return; const f = seg(te, 0.2, 0.5), r = (186 * pop(te, 0.1) + 40 * te) * (1 - 0.3 * ease.inQuad(f)); g.save(); g.scale(0.8, 0.8);
      if (f < 1) k.burst(g, p, 112, -44, r, { n: 17, seed: 51, a: 1 - f * f, inner: 0.62 });
      dots(g, p.main, 112, -44, 0, 158, 178 + 140 * ease.outExpo(seg(te, 0, 0.3)), Math.PI, 8, 0.5 * (1 - seg(te, 0.22, 0.55))); rings(g, p, te, -1); g.restore();
    },
    draw(g, t, k, o) {
      const p = k.pal(o, 'boxer'), te = t - 0.07; g.save(); g.scale(0.8, 0.8);
      darts(g, p, -112, 26, seg(t, 0, 0.2), { n: 4, ang: -0.12, spread: 0.26, r0: 0, r1: 122, w: 15, seed: 52 }); if (te < 0) { g.restore(); return; }
      rings(g, p, te, 1);
      darts(g, p, 14, 4, seg(te, 0, 0.42), { n: 10, ang: 0.12, spread: 3.9, r0: 92, r1: 276, w: 18, seed: 53 });
      const f = seg(te, 0.05, 0.22); if (f < 1) k.burst(g, p, 0, 10, 56 * pop(te) * (1 - f * 0.9), { n: 11, seed: 54, inner: 0.5 });
      k.spray(g, p, te, { n: 18, seed: 55, x: 6, y: -6, ang: -0.5, spread: 3.0, sp: [260, 700], life: [0.4, 0.85], size: [4, 8], drag: 1.7, grav: 850, kind: 'chip' }); g.restore();
    },
  });
  const QK = []; for (let i = 0; i < 9; i++) { const q = [0.05, 0.42, 0.95, 1.7, 2.35, 2.85, 3.25, 3.9, 5.6][i], L = [186, 150, 104, 92, 108, 160, 176, 96, 100][i]; QK.push(K.bolt(i * 19 + 5, 0, 0, Math.cos(q) * L, Math.sin(q) * L * 0.36, 0.17, 4)); }
  R('bx_quake', {
    dur: 1.35, hitAt: 0.05, anchor: 'ground',
    back(g, t, k, o) {
      const p = k.pal(o, 'boxer'), te = t - 0.05; if (te < 0) return; over(g); const a = 1 - seg(te, 0.75, 1.25), run = ease.outExpo(seg(te, 0, 0.18));
      g.save(); g.translate(-20, 2); for (const c of QK) k.crack(g, c, run, 17, '#160a14', 0.92 * a); for (const c of QK) k.crack(g, c, run, 7, p.main, a * (1 - seg(te, 0.12, 0.8))); for (const c of QK) k.crack(g, c, run, 2.6, p.core, a * (1 - seg(te, 0.05, 0.4))); g.restore();
      for (let i = 0; i < 2; i++) { const f = seg(te, i * 0.07, 0.42 + i * 0.12); if (f < 1) k.ring(g, i ? p.lite : p.main, -20, 2, 40 + (180 + i * 60) * ease.outCubic(f), { sq: 0.24, w: (22 - i * 12) * (1 - f) + 2, a: (1 - f), op: 'source-over' }); }
    },
    draw(g, t, k, o) {
      const te = t - 0.05; if (te < 0) return; over(g);
      for (let i = 0; i < 9; i++) { const life = 0.5 + 0.35 * hash(i, 61), f = te / life; if (f >= 1) continue; const x = -20 + (i - 4) * 36 + (hash(i, 62) - 0.5) * 20, y = 4 - (70 + 110 * hash(i, 63)) * 4 * f * (1 - f) * (1 - Math.abs(i - 4) * 0.1), s = 8 + 9 * hash(i, 64), r = f * 5 * (hash(i, 65) - 0.5);
        g.save(); g.translate(x + (i - 4) * 14 * f, y); g.rotate(r); g.fillStyle = rgba('#2c3a50', 1); g.beginPath(); g.moveTo(-s, -s * 0.2); g.lineTo(-s * 0.3, -s * 0.8); g.lineTo(s, -s * 0.35); g.lineTo(s * 0.7, s * 0.55); g.lineTo(-s * 0.6, s * 0.6); g.closePath(); g.fill(); g.fillStyle = rgba('#74869f', 1); g.beginPath(); g.moveTo(-s, -s * 0.2); g.lineTo(-s * 0.3, -s * 0.8); g.lineTo(s, -s * 0.35); g.lineTo(s * 0.1, s * 0.02); g.closePath(); g.fill(); g.restore(); }
      k.dust(g, -20, 8, seg(te, 0, 1.0), { n: 18, r: 172, size: 19, a: 0.6, seed: 66 });
    },
  });
})();

// base/vfx_free/fx/gunner.js

(function () {
  'use strict';
  const R = VFXFree.register, K = VFXFree.kit, { rgba, lerp, seg, hash, ease, TAU } = K, FLOOR = 48;
  const PATH = { pts: [[-200, 0, 0], [-100, 0, 0.1], [0, 0, 0.2]], now: 0.2, wall: 0, s: 1 };
  const SMK = ['#59616c', '#7a828d', '#a2a9b3'], RED = '#ff4a3a';
  function at(P, T) { let i = P.length - 1; if (T >= P[i][2]) return P[i]; while (i > 0 && P[i - 1][2] > T) i--; if (!i) return P[0]; const A = P[i - 1], B = P[i], f = (T - A[2]) / ((B[2] - A[2]) || 1e-6); return [lerp(A[0], B[0], f), lerp(A[1], B[1], f)]; }
  function flight(t, o) {
    let P = o.pts; if (!P || !P.length) return null; const T = o.now + Math.max(0, t - o.wall);
    if (o.off) { const S = o.s || 1, D = o.by || 0.2; P = P.map(q => { const f = o.line ? q[2] / D : Math.min(1, q[2] / D); return [q[0] + o.off[0] * S * f, q[1] + o.off[1] * S * f, q[2]]; }); }
    const h = P[P.length - 1], b = at(P, h[2] - 0.045), dx = h[0] - b[0], dy = h[1] - b[1];
    return { P, T, h, s: o.s || 1, end: o.end, ang: Math.hypot(dx, dy) > 0.5 ? Math.atan2(dy, dx) : (o.a0 || 0), gone: o.end != null ? T - o.end : -1, run: Math.hypot(h[0] - P[0][0], h[1] - P[0][1]) };
  }
  const aim = o => { const v = o.to || [1, -0.1]; return Math.atan2(v[1], v[0]); };
  function tongue(g, p, ang, len, w, a, sd) {
    if (a <= 0.01 || len < 2) return; g.save(); g.rotate(ang); g.globalCompositeOperation = 'source-over';
    const s = hash(sd, 1) < 0.5 ? -1 : 1, k1 = 0.5 + 0.16 * hash(sd, 2);
    const path = (L, W) => { g.beginPath(); g.moveTo(0, -W * 0.3); g.quadraticCurveTo(L * 0.22, -W * 1.15, L * k1, -W * 0.62); if (s < 0) { g.lineTo(L * (k1 + 0.17), -W * 1.05); g.lineTo(L * (k1 + 0.12), -W * 0.42); } g.lineTo(L, 0); if (s > 0) { g.lineTo(L * (k1 + 0.12), W * 0.42); g.lineTo(L * (k1 + 0.17), W * 1.05); } g.lineTo(L * k1, W * 0.62); g.quadraticCurveTo(L * 0.22, W * 1.15, 0, W * 0.3); g.closePath(); };
    path(len, w); g.fillStyle = rgba('#d9780c', 0.85 * a); g.fill(); path(len * 0.84, w * 0.74); g.fillStyle = rgba(p.main, a); g.fill(); path(len * 0.68, w * 0.52); g.fillStyle = rgba(p.lite, a); g.fill(); path(len * 0.4, w * 0.26); g.fillStyle = rgba(p.core, a); g.fill();
    g.restore();
  }
  function smoke(g, k, t, x, y, o) {
    g.globalCompositeOperation = 'source-over'; const n = o.n || 5, sd = o.seed || 1;
    for (let i = 0; i < n; i++) {
      const L = (o.life || 0.6) * (0.65 + 0.5 * hash(i, sd)), f = (t - 0.05 * hash(i, sd + 5)) / L; if (f <= 0 || f >= 1) continue;
      const q = (o.ang || 0) + (hash(i, sd + 1) - 0.5) * (o.spread || 1), r = (o.reach || 40) * (0.3 + 0.8 * hash(i, sd + 2)) * ease.outCubic(f), z = (o.size || 12) * (0.6 + 0.7 * hash(i, sd + 3)) * lerp(0.55, 1.6, ease.outQuad(f));
      k.billow(g, x + Math.cos(q) * r, y + Math.sin(q) * r - (o.rise || 26) * f * f, z, hash(i, sd + 4) * 6 + f, SMK[(i + (o.tone || 0)) % 3], (o.a || 0.7) * Math.min(1, f * 9) * Math.min(1, (1 - f) * 1.8), i);
    }
  }
  function wisp(g, t, x, y, h, a, sd) {
    if (a <= 0.01) return; g.globalCompositeOperation = 'source-over'; const L = [], Q = [], up = ease.outQuad(Math.min(1, t * 2.4)) * h;
    for (let i = 0; i <= 10; i++) { const u = i / 10, X = x + Math.sin(u * 5 + sd - t * 5) * 7 * u, Y = y - up * u, w = 0.8 + 3.2 * u * (1 - u * 0.5); L.push([X - w, Y]); Q.push([X + w, Y]); }
    g.fillStyle = rgba('#a9b0ba', a); g.beginPath(); L.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); for (let i = 10; i >= 0; i--) g.lineTo(Q[i][0], Q[i][1]); g.closePath(); g.fill();
  }
  const hoop = (g, k, c, x, y, r, ang, w, a, sq) => k.ring(g, c, x, y, r, { rot: ang + Math.PI / 2, sq: sq || 0.34, w, a, side: -Math.PI / 2, op: 'source-over' });
  function shell(g, t, x, y, fl, sd, L, w, hull) {
    if (t <= 0 || t > 1.1) return; const vx = -(16 + 30 * hash(sd, 1)), vy = -(22 + 24 * hash(sd, 2)), G = 950, D = fl - y, t1 = (-vy + Math.sqrt(vy * vy + 2 * G * D)) / G, v2 = -(vy + G * t1) * 0.34, t2 = t1 + 2 * -v2 / G;
    let X, Y, q; const sp = 16 + 8 * hash(sd, 3);
    if (t < t1) { X = vx * t; Y = vy * t + G * t * t / 2; q = sp * t; } else if (t < t2) { const u = t - t1; X = vx * t1 + vx * 0.4 * u; Y = D + v2 * u + G * u * u / 2; q = sp * t1 - 9 * u; } else { X = vx * t1 + vx * 0.4 * (t2 - t1); Y = D; q = 0.12; }
    g.save(); g.translate(x + X, y + Y); g.rotate(q); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1 - seg(t, 0.8, 1.1);
    const box = (c, a, b, d, e) => { g.fillStyle = c; g.fillRect(a, b, d, e); };
    box('#4a2c08', -L / 2 - 1, -w / 2 - 1, L + 2, w + 2); box(hull || '#e0a53a', -L / 2, -w / 2, L, w); box(hull ? '#ff8a70' : '#ffe9a6', -L / 2, -w / 2, L, w * 0.36); box('#c98a26', L / 2 - L * 0.24, -w / 2, L * 0.24, w);
    g.restore();
  }
  function hole(g, x, y, r, a, heat) {
    if (a <= 0.01) return; const R0 = r * (0.75 + 0.55 * heat), dot = (R1, c, al) => { g.fillStyle = rgba(c, al); g.beginPath(); g.ellipse(x, y, R1 * 0.86, R1, 0.2, 0, TAU); g.fill(); };
    g.globalCompositeOperation = 'source-over'; K.glow(g, x, y, r * 2.6, '#ffb42e', 0.85 * a * heat); dot(R0 * 1.5, '#7a3c08', 0.8 * a); dot(R0 * 1.12, K.mix('#c9780f', '#ffb42e', heat), a); dot(R0 * 0.6, K.mix('#f0a02a', '#fff6d8', heat), a);
  }
  function lit(g, k, x, y, r, c, a) { g.globalCompositeOperation = 'source-over'; k.glow(g, x, y, r, c, a); g.globalCompositeOperation = 'lighter'; }
  R('gn_flash', {
    dur: 1.15, hitAt: 0, anchor: 'center', demos: [{ k: 'shot' }, { k: 'burst', i: 1 }, { k: 'buck' }, { k: 'snipe' }, { k: 'gren' }],
    back(g, t, k, o) {
      const kd = o.k || 'shot', p = k.pal(o, 'gunner'); if (kd !== 'buck' && kd !== 'snipe') return;
      k.pool(g, -30, 50, 130, p.main, 0.9 * (1 - seg(t, 0, 0.22))); k.dust(g, -40, 54, seg(t, 0, 0.6), { n: 10, r: 105, dir: -1, size: 12, a: 0.5, c: '#5a616c', c2: '#8d949e' });
    },
    draw(g, t, k, o) {
      const p = k.pal(o, 'gunner'), kd = o.k || 'shot', ang = aim(o), ca = Math.cos(ang), sa = Math.sin(ang), i = o.i || 0;
      const F = (d, len, w, life, sd, lag) => { const f = seg(t, lag || 0, (lag || 0) + life); if (f < 1 && t >= (lag || 0)) tongue(g, p, ang + d, len * (0.55 + 0.45 * ease.outExpo(f * 1.6 > 1 ? 1 : f * 1.6)), w * (1 - f * f), 1 - Math.pow(f, 4), sd + (t > life * 0.45 ? 7 : 0)); };
      const pop = (r, life) => { const f = seg(t, 0, life); if (f < 1) { g.globalCompositeOperation = 'lighter'; k.glow(g, 0, 0, r * (1 - f * 0.5), p.main, 0.75 * (1 - f)); } };
      if (kd === 'shot') {
        smoke(g, k, t, 10, 0, { n: 5, seed: 3, ang, spread: 0.9, reach: 44, size: 9, rise: 30, life: 0.65, a: 0.6, tone: 1 }); pop(34, 0.14);
        F(-0.78, 38, 11, 0.13, 1); F(0.78, 38, 11, 0.13, 2); F(0, 66, 15, 0.15, 3); shell(g, t, -20, 3, 50, 11, 9, 4.2);
        k.spray(g, p, t, { n: 7, seed: 5, ang, spread: 1.3, sp: [200, 460], life: [0.1, 0.22], size: [1, 1.9], drag: 4, grav: 0 });
      } else if (kd === 'burst') {
        smoke(g, k, t, 8, 0, { n: 3, seed: 13 + i * 5, ang: ang - 0.4, spread: 0.8, reach: 34, size: 8, rise: 34, life: 0.6, a: 0.55, tone: 1 }); pop(26, 0.1);
        F([-0.7, 0.75, -0.7][i], 32, 10, 0.1, 21 + i); if (i === 2) F(0.75, 34, 11, 0.11, 27); F([0.08, -0.08, 0][i], [44, 48, 62][i], [12, 12, 15][i], 0.11, 24 + i); shell(g, t, -20, 3, 50, 31 + i, 8, 3.8);
      } else if (kd === 'buck') {
        smoke(g, k, t, 26, 0, { n: 10, seed: 41, ang, spread: 1.5, reach: 105, size: 17, rise: 34, life: 0.95, a: 0.72 }); pop(74, 0.2);
        for (let j = 0; j < 7; j++) { const d = (j - 3) * 0.2; F(d, (128 - Math.abs(j - 3) * 17) * (0.85 + 0.3 * hash(j, 43)), 19 - Math.abs(j - 3) * 1.6, 0.19 + 0.03 * hash(j, 44), 45 + j); }
        shell(g, t, -18, 5, 50, 51, 13, 6.4, '#c23b2a'); shell(g, t - 0.06, -24, 6, 53, 53, 13, 6.4, '#c23b2a');
        k.spray(g, p, t, { n: 16, seed: 47, ang, spread: 1.25, sp: [260, 700], life: [0.14, 0.34], size: [1.3, 2.6], drag: 4, grav: 100 });
      } else if (kd === 'snipe') {
        const h = seg(t, 0.02, 0.8), r = ease.outCubic(h); pop(58, 0.2);
        smoke(g, k, t, 6, 0, { n: 6, seed: 61, ang: ang + Math.PI / 2, spread: 5.6, reach: 40, size: 10, rise: 28, life: 0.8, a: 0.6 });
        F(-2.0, 62, 13, 0.17, 62); F(2.0, 56, 13, 0.17, 63); F(0, 176, 15, 0.17, 64);
        if (h > 0 && h < 1) { hoop(g, k, '#9aa2ad', ca * (34 + 62 * r), sa * (34 + 62 * r), 9 + 30 * r, ang, 15 * (1 - h * 0.5), 0.85 * (1 - h), 0.36); hoop(g, k, '#d5dae0', ca * (34 + 62 * r) + 1, sa * (34 + 62 * r), 8 + 29 * r, ang, 6 * (1 - h * 0.5), 0.7 * (1 - h), 0.36); }
        shell(g, t - 0.12, -24, 5, 50, 65, 15, 5);
      } else {                      // a launcher's thump: hardly any flame, a fat round puff
        F(0, 40, 17, 0.1, 71); F(-0.6, 24, 11, 0.09, 72); F(0.6, 24, 11, 0.09, 73); pop(36, 0.12);
        g.globalCompositeOperation = 'source-over'; for (let j = 0; j < 9; j++) { const L = 0.55 + 0.25 * hash(j, 75), f = seg(t, 0.01, L); if (f >= 1 || f <= 0) continue; const q = j * TAU / 9, e = ease.outCubic(f), D = 16 + 30 * e, X = Math.cos(q) * (5 + 10 * e), Y = Math.sin(q) * (9 + 24 * e); k.billow(g, ca * D + X * ca - Y * sa, sa * D + X * sa + Y * ca - 14 * f * f, 8 + 10 * e, q + f, SMK[1 + j % 2], 0.78 * (1 - f) * Math.min(1, f * 20), j); }
      }
    },
  });
  const BT = [[0, 30], [36, 32], [18, 62]], BM = [18, 42];
  R('gn_bullet', {
    dur: 12, benchLen: 0.5, anchor: 'center', demo: PATH,
    draw(g, t, k, o) {
      const F = flight(t, o); if (!F) return t < 2; const p = k.pal(o, 'gunner'), s = F.s, a = 1 - seg(F.gone, 0, 0.3); if (a <= 0) return false;
      g.globalCompositeOperation = 'source-over'; for (let i = 1; i < 9; i++) { const T0 = F.T - i * 0.03; if (T0 < 0.01 || (F.end != null && T0 > F.end)) continue; const q = at(F.P, T0), f = i / 9; k.puff(g, q[0], q[1] - 6 * f * s, (3 + 6 * f) * s, i, '#8d949e', 0.42 * (1 - f) * a, i); }
      if (F.gone > 0.05) return true; const big = o.i === 2 || o.i == null, L = Math.min(big ? 92 : 74, F.run / s + 6);
      g.save(); g.translate(F.h[0], F.h[1]); g.rotate(F.ang); g.scale(s, s);
      const tail = (l, w, c, al) => { const gr = g.createLinearGradient(6, 0, -l, 0); gr.addColorStop(0, rgba(c, al)); gr.addColorStop(0.4, rgba(c, al * 0.7)); gr.addColorStop(1, rgba(c, 0)); g.fillStyle = gr; g.beginPath(); g.moveTo(8, 0); g.quadraticCurveTo(0, -w, -l, 0); g.quadraticCurveTo(0, w, 8, 0); g.fill(); };
      g.globalCompositeOperation = 'lighter'; k.glow(g, -4, 0, 17, p.main, 0.75); g.globalCompositeOperation = 'source-over'; tail(L, 13, '#e06a10', 0.8); tail(L * 0.8, 9, p.main, 1); tail(L * 0.5, 5, p.lite, 1);
      g.fillStyle = '#6b3a06'; g.beginPath(); g.ellipse(0, 0, 10.5, 4.9, 0, 0, TAU); g.fill(); g.fillStyle = '#ffd36a'; g.beginPath(); g.ellipse(0.5, 0, 9.3, 3.9, 0, 0, TAU); g.fill(); g.fillStyle = p.core; g.beginPath(); g.ellipse(3, -1, 5.4, 1.7, 0, 0, TAU); g.fill();
      g.restore();
    },
  });
  R('gn_pellet', {
    dur: 12, benchLen: 0.5, anchor: 'center', demo: PATH,
    draw(g, t, k, o) {
      const F = flight(t, o); if (!F) return t < 2; if (F.gone >= 0) return false; const p = k.pal(o, 'gunner'), s = F.s, L = Math.min(34, F.run / s + 4);
      g.save(); g.translate(F.h[0], F.h[1]); g.rotate(F.ang); g.scale(s, s); g.globalCompositeOperation = 'lighter'; k.glow(g, 0, 0, 9, p.main, 0.7); g.globalCompositeOperation = 'source-over';
      k.spike(g, '#e06a10', -2, 0, Math.PI, L, 9, 0.8); k.spike(g, p.main, 0, 0, Math.PI, L * 0.75, 6.4, 1); g.fillStyle = '#5a3208'; g.beginPath(); g.arc(0, 0, 5, 0, TAU); g.fill(); g.fillStyle = p.lite; g.beginPath(); g.arc(0.6, -0.6, 3.7, 0, TAU); g.fill(); g.restore();
    },
  });
  function beam(g, k, o, t, behind) {
    const F = flight(t, o); if (!F) return t < 2; const p = k.pal(o, 'gunner'), s = F.s, th = o.th == null ? 0.19 : o.th, a = 1 - seg(F.gone, 0.1, 0.62); if (a <= 0) return false;
    const thru = F.h[2] > th, M = at(F.P, Math.min(th, F.h[2])), A = behind ? M : F.P[0], B = behind ? F.h : M; if (behind && !thru) return true;
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]) / s, fade = 1 - (behind ? seg(F.T, th + 0.12, th + 0.4) : seg(F.T, th + 0.04, th + 0.3)), W = fade * (0.92 + 0.08 * Math.sin(F.T * 120));
    if (!behind) { g.globalCompositeOperation = 'source-over'; const x0 = F.P[0]; for (let i = 0; i < 12; i++) { const u = (i + 0.5) / 12, f = seg(F.T, th * u + 0.04, th * u + 0.75), al = 0.5 * Math.min(1, f * 5) * (1 - f) * a; if (al > 0.01) k.puff(g, lerp(x0[0], M[0], u), lerp(x0[1], M[1], u) - (10 + 12 * hash(i, 2)) * f * s, (7 + 15 * f) * s, i + f, '#8d949e', al, i); } }
    if (W > 0.02) {
      g.save(); g.translate(B[0], B[1]); g.rotate(F.ang); g.scale(s, s);
      const bar = (w, c, al, op) => { g.globalCompositeOperation = op || 'source-over'; const l = L + (behind ? 0 : 0), gr = g.createLinearGradient(0, 0, -Math.max(l, 1), 0); gr.addColorStop(0, rgba(c, al)); gr.addColorStop(0.6, rgba(c, al * 0.85)); gr.addColorStop(1, rgba(c, behind ? al * 0.85 : al * 0.35)); g.fillStyle = gr; g.beginPath(); g.moveTo(w * 1.6, 0); g.lineTo(0, -w); g.lineTo(-l, -w * (behind ? 1 : 0.55)); g.lineTo(-l, w * (behind ? 1 : 0.55)); g.lineTo(0, w); g.closePath(); g.fill(); };
      bar(21 * W, p.deep, 0.55 * fade, 'lighter'); bar(11.5 * W, '#e0780c', 0.9 * fade); bar(8.6 * W, p.main, fade); bar(5.2 * W, p.lite, fade); bar(2.4 * W, p.core, fade);
      if (F.gone < 0 && (behind || !thru)) { g.globalCompositeOperation = 'lighter'; k.glow(g, 0, 0, 34, p.main, 0.9); for (const d of [-1, 1]) k.spike(g, p.lite, -8, d * 7, Math.PI - d * 0.3, 54, 9, 0.9); }
      g.restore();
    }
    for (let i = 0; i < 4; i++) { const T0 = 0.05 + i * 0.058; if (T0 > F.T || (F.end != null && T0 > F.end) || (T0 > th) !== behind) continue; const f = seg(F.T, T0, T0 + 0.66), q = at(F.P, T0), e = ease.outCubic(f); if (f >= 1) continue; hoop(g, k, '#8d949e', q[0], q[1] - 5 * f, (11 + (30 - 3 * i) * e) * s, F.ang, 13 * s * (1 - f * 0.4), 0.8 * (1 - f), 0.34); hoop(g, k, '#e4d9c0', q[0], q[1] - 5 * f, (11 + (29 - 3 * i) * e) * s, F.ang, 5 * s * (1 - f * 0.4), 0.7 * (1 - f), 0.34); }
    return true;
  }
  R('gn_beam', { dur: 12, benchLen: 0.6, anchor: 'center', demo: PATH, back(g, t, k, o) { beam(g, k, o, t, true); }, draw(g, t, k, o) { return beam(g, k, o, t, false); } });
  R('gn_shell', {
    dur: 12, benchLen: 0.9, anchor: 'center', demo: PATH,
    draw(g, t, k, o) {
      const F = flight(t, o); if (!F) return t < 2; const p = k.pal(o, 'gunner'), s = F.s; if (F.gone > 0.5) return false;
      g.globalCompositeOperation = 'source-over'; for (let i = Math.max(0, Math.ceil((F.T - 0.5) / 0.022)); i * 0.022 < F.T; i++) { const T0 = i * 0.022; if (F.end != null && T0 > F.end) break; const f = (F.T - T0) / 0.5, q = at(F.P, T0); k.billow(g, q[0] + (hash(i, 1) - 0.5) * 8 * s, q[1] + ((hash(i, 2) - 0.5) * 7 - 12 * f) * s, (5.5 + 11 * ease.outQuad(f)) * s, i * 1.7 + f, SMK[i % 3], 0.74 * (1 - f) * (1 - seg(F.gone, 0, 0.35)) * Math.min(1, f * 8), i); }
      if (F.gone >= 0) return true;
      const D = o.dur || 0.57, hz = 6 + 16 * seg(F.T, 0, D), on = (F.T * hz) % 1 < 0.5 ? 1 : 0.15;
      g.save(); g.translate(F.h[0], F.h[1]); g.scale(s, s); g.rotate(F.T * 13);
      g.fillStyle = '#12161c'; g.beginPath(); g.roundRect(-14, -9.5, 28, 19, 7); g.fill(); g.fillStyle = '#434b57'; g.beginPath(); g.roundRect(-12.4, -8, 24.8, 16, 5.6); g.fill(); g.fillStyle = '#6d7683'; g.beginPath(); g.roundRect(-11, -7, 22, 4.6, 2.3); g.fill(); g.fillStyle = p.main; g.fillRect(-4, -8, 3.4, 16); g.fillRect(3, -8, 3.4, 16); g.fillStyle = '#ffeaa8'; g.fillRect(-4, -7, 3.4, 4); g.fillRect(3, -7, 3.4, 4);
      g.fillStyle = '#2a0c08'; g.beginPath(); g.arc(12, 0, 4.4, 0, TAU); g.fill(); g.fillStyle = rgba(RED, 0.3 + 0.7 * on); g.beginPath(); g.arc(12, 0, 3.2, 0, TAU); g.fill(); g.globalCompositeOperation = 'lighter'; k.glow(g, 12, 0, 15, RED, 0.95 * on); k.glow(g, 12, 0, 4, '#ffe0d0', on); g.restore();
    },
  });
  R('gn_aim', {
    dur: 5, benchLen: 0.85, anchor: 'center', demo: { len: 0.78, to: [314, -46] },
    draw(g, t, k, o) {
      const L = o.len || 0.78, v = o.to || [314, -46], X = v[0], Y = v[1] + (o.dy || 0); if (t > L + 0.05) return false;
      const f = seg(t, 0.05, L * 0.74), e = ease.inOutSine(f), lock = seg(t, L * 0.74, L * 0.74 + 0.1), a = Math.min(1, t * 9) * (1 - seg(t, L, L + 0.05)), reach = ease.outCubic(seg(t, 0, 0.14)), ang = Math.atan2(Y, X), D = Math.hypot(X, Y);
      g.save(); g.rotate(ang); g.globalCompositeOperation = 'lighter';
      const th = (w, al) => { const gr = g.createLinearGradient(0, 0, D, 0); gr.addColorStop(0, rgba(RED, al * 0.35)); gr.addColorStop(1, rgba(RED, al)); g.fillStyle = gr; g.fillRect(2, -w / 2, D * reach, w); };
      th(6 + 3 * lock, 0.28 * a); th(1.5 + 0.9 * lock, 0.95 * a); const ph = (t / 0.26) % 1; k.shard(g, D * ph * reach, 0, 0, 60, 3.4, '#ffd0c8', 0.9 * a); g.restore();
      const r = lerp(96, 25, e) * (1 + 0.16 * Math.sin(Math.PI * lock)), q0 = (1 - e) * -0.9, w = 3 + 2 * lock, c = lock > 0 && lock < 1 ? '#fff0ea' : RED, al = a * (0.35 + 0.65 * f);
      g.save(); g.translate(X, Y); g.rotate(q0); g.globalCompositeOperation = 'source-over'; g.lineCap = 'butt';
      for (const [cc, ww, aa] of [['#3a0a06', w + 2.6, 0.55 * al], [c, w, al]]) { g.strokeStyle = rgba(cc, aa); g.lineWidth = ww; for (let i = 0; i < 4; i++) { const m = i * TAU / 4 + TAU / 8; g.beginPath(); g.arc(0, 0, r, m - 0.5, m + 0.5); g.stroke(); const q = i * TAU / 4; g.beginPath(); g.moveTo(Math.cos(q) * r * 0.62, Math.sin(q) * r * 0.62); g.lineTo(Math.cos(q) * r * 1.22, Math.sin(q) * r * 1.22); g.stroke(); } }
      g.globalCompositeOperation = 'lighter'; k.glow(g, 0, 0, 7 + 7 * lock, RED, a * (0.6 + 0.4 * Math.sin(t * 40))); k.glow(g, 0, 0, 2.6, '#ffe6e0', a); g.restore();
      k.glow(g, 0, 0, 9, RED, 0.7 * a);
    },
  });
  function ricochet(g, k, p, t, x, y, ang, n, sp, sd) { for (const d of [-1, 1]) k.spray(g, p, t, { n, seed: sd + d, x, y, ang: ang + Math.PI + d * 0.72, spread: 0.5, sp: [sp * 0.4, sp], life: [0.14, 0.36], size: [1.2, 2.5], drag: 3.2, grav: 520 }); }
  R('gn_hit', {
    dur: 0.62, hitAt: 0, anchor: 'center', demo: { ang: -0.05 },
    back(g, t, k, o) { const p = k.pal(o, 'gunner'); k.burst(g, { deep: '#8a3f06', main: p.main, lite: p.lite, core: p.core }, 0, 0, 58 * ease.outExpo(seg(t, 0, 0.08)), { n: 8, a: 1 - seg(t, 0.07, 0.15), seed: 4, inner: 0.4 }); },
    draw(g, t, k, o) {
      const p = k.pal(o, 'gunner'), ang = o.ang || 0, f = seg(t, 0, 0.13); if (f < 1) { lit(g, k, 0, 0, 30 * (1 - f), p.main, 1 - f); k.glow(g, 0, 0, 11 * (1 - f), p.core, 1 - f); }
      for (const d of [-0.72, 0.72]) { const h = seg(t, 0, 0.14); if (h < 1) { g.save(); tongue(g, p, ang + Math.PI + d, 46 * ease.outExpo(h) + 6, 8 * (1 - h), 1 - h, d > 0 ? 81 : 82); g.restore(); } }
      hole(g, 0, 0, 3.6, 1 - seg(t, 0.36, 0.6), 1 - seg(t, 0.02, 0.4)); wisp(g, t, 0, -3, 44, 0.55 * (1 - seg(t, 0.2, 0.6)), 1); ricochet(g, k, p, t, 0, 0, ang, 7, 460, 84);
    },
  });
  R('gn_hit_burst', {
    dur: 1.25, hitAt: 0, anchor: 'center', demos: [{ i: 0, ang: 0 }, { i: 1, ang: 0 }, { i: 2, ang: 0 }],
    back(g, t, k, o) {
      if (o.i !== 2) return; const p = k.pal(o, 'gunner'), f = seg(t, 0, 0.34), c = [BM[0] - BT[2][0], BM[1] - BT[2][1]];
      BT.forEach((q, j) => { const h = t - 0.035 * (2 - j); if (h > 0) k.burst(g, { deep: '#8a3f06', main: p.main, lite: p.lite, core: p.core }, (q[0] - BM[0]) * 2.4 + c[0], (q[1] - BM[1]) * 2.4 + c[1], 62 * ease.outExpo(seg(h, 0, 0.09)), { n: 7, a: 1 - seg(h, 0.09, 0.2), seed: 91 + j, inner: 0.42 }); });
      k.ring(g, p.main, c[0], c[1], 30 + 100 * ease.outCubic(f), { w: 17 * (1 - f * 0.6), a: 0.9 * (1 - f), side: Math.PI });
    },
    draw(g, t, k, o) {
      const p = k.pal(o, 'gunner'), i = o.i || 0, ang = o.ang || 0, hold = [0.95, 0.5, 0.3][i], f = seg(t, 0, 0.13);
      if (f < 1) { lit(g, k, 0, 0, 24 * (1 - f), p.main, 1 - f); k.glow(g, 0, 0, 9 * (1 - f), p.core, 1 - f); tongue(g, p, ang + Math.PI + [0.65, -0.65, 0.2][i], 40 * ease.outExpo(f) + 6, 8 * (1 - f), 1 - f, 95 + i); }
      hole(g, 0, 0, 3.8, 1 - seg(t, hold, hold + 0.2), 1 - seg(t, 0.02, 0.5)); wisp(g, t, 0, -3, 40, 0.5 * (1 - seg(t, hold * 0.6, hold + 0.15)), i * 2);
      if (i < 2) { k.spray(g, p, t, { n: 7, seed: 97 + i, ang: ang + Math.PI + [0.65, -0.65][i], spread: 0.7, sp: [160, 420], life: [0.14, 0.32], size: [1.1, 2.2], drag: 3.2, grav: 520 }); return; }
      for (let j = 0; j < 3; j++) { const x = BT[j][0] - BT[2][0], y = BT[j][1] - BT[2][1], q = Math.atan2(BT[j][1] - BM[1], BT[j][0] - BM[0]), h = seg(t, 0.03, 0.2); if (h > 0 && h < 1) { g.save(); g.translate(x, y); tongue(g, p, q, 62 * ease.outExpo(h) + 8, 11 * (1 - h * 0.7), 1 - h * h, 101 + j); g.restore(); } k.spray(g, p, t - 0.02, { n: 7, seed: 104 + j, x, y, ang: q, spread: 0.8, sp: [220, 560], life: [0.18, 0.4], size: [1.3, 2.7], drag: 3, grav: 420 }); }
    },
  });
  const POPS = []; for (let i = 0; i < 9; i++) { const q = i * 2.4, r = 14 + 9.5 * Math.sqrt(i) * 1.5; POPS.push([8 + Math.cos(q) * r * 0.95, 2 + Math.sin(q) * r * 0.72, 0.012 * i, 15 + 11 * hash(i, 111)]); }
  R('gn_hit_buck', {
    dur: 1.0, hitAt: 0, anchor: 'center', demo: { ang: 0 },
    back(g, t, k, o) {
      const p = k.pal(o, 'gunner'), f = seg(t, 0, 0.5); k.burst(g, { deep: '#8a3f06', main: '#e08a10', lite: p.main, core: p.lite }, 4, -6, 132 * ease.outExpo(seg(t, 0, 0.1)), { n: 17, a: 1 - seg(t, 0.07, 0.17), seed: 8, inner: 0.62, sq: 0.92 });
      smoke(g, k, t, 34, -6, { n: 9, seed: 115, ang: 0, spread: 2.4, reach: 120, size: 20, rise: 30, life: 0.95, a: 0.75 }); k.pool(g, 0, FLOOR + 4, 130, p.main, 0.7 * (1 - f)); k.dust(g, 10, FLOOR + 6, seg(t, 0, 0.7), { n: 11, r: 130, size: 13, a: 0.5, c: '#5a616c', c2: '#8d949e' });
    },
    draw(g, t, k, o) {
      const p = k.pal(o, 'gunner'), ang = o.ang || 0; POPS.forEach((q, i) => { const h = t - q[2]; if (h <= 0) return; hole(g, q[0] * 0.72, q[1] * 0.8, 2.6 + 1.3 * hash(i, 112), 1 - seg(t, 0.4 + 0.02 * i, 0.72), 1 - seg(h, 0.02, 0.4)); if (h < 0.15) k.burst(g, { deep: '#8a3f06', main: p.main, lite: p.lite, core: p.core }, q[0], q[1], q[3] * (0.6 + 0.6 * ease.outExpo(seg(h, 0, 0.06))), { n: 6, a: 1 - seg(h, 0.05, 0.15), seed: 120 + i, inner: 0.4 }); });
      ricochet(g, k, p, t, 0, 0, ang, 10, 620, 130); k.spray(g, p, t, { n: 16, seed: 133, x: 10, ang, spread: 2.2, sp: [220, 640], life: [0.18, 0.44], size: [1.4, 3], drag: 3, grav: 420 });
      k.spray(g, p, t, { n: 9, seed: 135, ang: -1.2, spread: 2.6, sp: [140, 400], life: [0.4, 0.8], size: [3, 6], drag: 1.8, grav: 900, kind: 'chip', dark: '#4b525c' }); wisp(g, t, -10, -12, 50, 0.45 * (1 - seg(t, 0.4, 0.9)), 1); wisp(g, t, 12, 0, 44, 0.45 * (1 - seg(t, 0.4, 0.9)), 3);
    },
  });
  R('gn_pock', { dur: 0.6, hitAt: 0, anchor: 'center', demo: { ang: 0 },
    draw(g, t, k, o) { const p = k.pal(o, 'gunner'); if (t < 0.13) k.burst(g, { deep: '#8a3f06', main: p.main, lite: p.lite, core: p.core }, 0, 0, 22 * (0.6 + 0.5 * ease.outExpo(seg(t, 0, 0.06))), { n: 6, a: 1 - seg(t, 0.05, 0.13), seed: (o.seed || 1) % 30, inner: 0.4 }); hole(g, 0, 0, 3, 1 - seg(t, 0.34, 0.58), 1 - seg(t, 0.02, 0.35)); k.spray(g, p, t, { n: 5, seed: (o.seed || 1) % 40, ang: (o.ang || 0) + Math.PI, spread: 1.8, sp: [140, 340], life: [0.12, 0.28], size: [1, 2], drag: 3.4, grav: 500 }); } });
  R('gn_hit_snipe', {
    dur: 1.2, hitAt: 0, anchor: 'center', demo: { ang: -0.05 },
    back(g, t, k, o) {
      const p = k.pal(o, 'gunner'), ang = o.ang || 0; g.save(); g.rotate(ang); g.translate(26, 0);
      smoke(g, k, t - 0.05, 40, 0, { n: 10, seed: 141, ang: 0, spread: 0.8, reach: 210, size: 19, rise: 24, life: 0.95, a: 0.75 });
      for (let i = 0; i < 7; i++) { const d = (i - 3) * 0.13, f = seg(t, 0.008 * i, 0.26 + 0.05 * hash(i, 142)); if (f < 1) tongue(g, p, d, (240 - Math.abs(i - 3) * 38) * ease.outExpo(f) * (0.9 + 0.2 * hash(i, 143)), 23 * (1 - f * 0.8), 1 - Math.pow(f, 3), 144 + i); } g.restore();
      const h = seg(t, 0.01, 0.75), e = ease.outCubic(h); hoop(g, k, '#6d7580', 34 + 34 * e, 0, 24 + 82 * e, ang, 34 * (1 - h * 0.6), 0.85 * (1 - h), 0.36); hoop(g, k, '#e4d9c0', 34 + 34 * e, 0, 24 + 80 * e, ang, 13 * (1 - h * 0.6), 0.8 * (1 - h), 0.36);
      k.pool(g, 20, FLOOR + 4, 150, p.main, 0.85 * (1 - seg(t, 0.03, 0.4))); k.dust(g, 30, FLOOR + 6, seg(t, 0, 0.8), { n: 13, r: 190, dir: 1, size: 15, a: 0.55, c: '#5a616c', c2: '#8d949e' });
    },
    draw(g, t, k, o) {
      const p = k.pal(o, 'gunner'), ang = o.ang || 0, f = seg(t, 0, 0.24), e = ease.outExpo(f), h = seg(t, 0, 0.42);
      hoop(g, k, p.main, -12, 0, 12 + 62 * ease.outExpo(seg(t, 0, 0.3)), ang, 18 * (1 - seg(t, 0, 0.3) * 0.8), 1 - seg(t, 0, 0.3), 0.34);
      if (h < 1) { g.globalCompositeOperation = 'source-over'; g.lineCap = 'butt'; const r = 25 + 74 * ease.outExpo(h); for (const [c, w, a] of [['#5a1008', 9, 0.5], ['#ff6a48', 6, 1], ['#ffe9d0', 2.2, 1]]) { g.strokeStyle = rgba(c, a * (1 - h)); g.lineWidth = w * (1 - h * 0.8); for (let i = 0; i < 4; i++) { const m = i * TAU / 4 + TAU / 8; g.beginPath(); g.arc(0, 0, r, m - 0.42, m + 0.42); g.stroke(); } } }
      if (f < 1) { k.cut(g, { deep: p.deep, main: p.main, lite: p.lite, core: p.core }, 0, 0, ang + Math.PI / 2, 190 * e + 30, 9 * (1 - f), 1 - f, 0, 1); lit(g, k, 0, 0, 50 * (1 - f), p.main, 1 - f); k.glow(g, 0, 0, 20 * (1 - f), p.core, 1 - f); }
      g.save(); g.rotate(ang); g.translate(52, 0); for (let i = 0; i < 3; i++) { const u = seg(t, 0.01 * i, 0.2 + 0.03 * i); if (u < 1) tongue(g, p, (i - 1) * 0.2, (i === 1 ? 205 : 130) * ease.outExpo(u), 17 * (1 - u * 0.8), 1 - u * u, 160 + i); } g.restore();
      hole(g, 0, 0, 5.4, 1 - seg(t, 0.7, 1.0), 1 - seg(t, 0.04, 0.7)); wisp(g, t, 0, -4, 66, 0.6 * (1 - seg(t, 0.45, 1.05)), 2);
      k.spray(g, p, t, { n: 16, seed: 151, x: 40, ang, spread: 0.7, sp: [340, 900], life: [0.2, 0.46], size: [1.5, 3.2], drag: 2.8, grav: 260 }); ricochet(g, k, p, t, 0, 0, ang, 8, 560, 154);
      k.spray(g, p, t, { n: 8, seed: 157, x: 40, ang: ang - 0.35, spread: 1.0, sp: [200, 520], life: [0.45, 0.9], size: [3.4, 6.4], drag: 1.6, grav: 900, kind: 'chip', dark: '#4b525c' });
    },
  });
  const SC = []; for (let i = 0; i < 9; i++) { const q = i * TAU / 9 + 0.3 * hash(i, 161), L = 84 + 66 * hash(i, 162); SC.push(K.bolt(i * 13 + 5, Math.cos(q) * 12, Math.sin(q) * 4, Math.cos(q) * L, Math.sin(q) * L * 0.27, 0.13, 3)); }
  function dome(g, p, cy, r, w, a) {
    if (a <= 0.01) return; const sq = 0.94; g.save(); g.translate(0, cy); g.beginPath(); g.ellipse(0, 0, r, r * sq, 0, Math.PI, 0); g.ellipse(0, 0, r, r * 0.2, 0, 0, Math.PI); g.closePath();
    const gr = g.createRadialGradient(0, -r * 0.1, r * 0.45, 0, 0, r); gr.addColorStop(0, rgba(p.main, 0)); gr.addColorStop(0.62, rgba(p.main, 0.12 * a)); gr.addColorStop(0.9, rgba(p.main, 0.42 * a)); gr.addColorStop(1, rgba(p.lite, 0.75 * a)); g.globalCompositeOperation = 'source-over'; g.fillStyle = gr; g.fill();
    const rim = (R1, W, c, al) => { g.fillStyle = rgba(c, al); g.beginPath(); g.ellipse(0, 0, R1, R1 * sq, 0, Math.PI, 0); g.ellipse(0, 0, R1 - W * 0.35, (R1 - W) * sq, 0, 0, Math.PI, true); g.closePath(); g.fill(); };
    rim(r + w * 0.3, w * 1.5, p.deep, 0.55 * a); rim(r, w, p.main, a); rim(r - w * 0.12, w * 0.5, p.core, a); g.restore();
  }
  R('gn_blast', {
    dur: 1.7, hitAt: 0, anchor: 'center', demo: { ang: 0.6 },
    back(g, t, k, o) {
      const p = k.pal(o, 'gunner'), f = seg(t, 0, 0.62), e = ease.outExpo(seg(t, 0, 0.42)), a = 1 - ease.inQuad(f), sa = 1 - seg(t, 0.9, 1.6);
      g.save(); g.translate(0, FLOOR + 2); g.globalCompositeOperation = 'source-over'; g.save(); g.scale(1, 0.25); k.glow(g, 0, 0, 74, '#0c0e12', 0.9 * sa); g.restore(); const run = ease.outExpo(seg(t, 0, 0.16)); for (const c of SC) k.crack(g, c, run, 9, '#0a0c10', 0.85 * sa); g.globalCompositeOperation = 'lighter'; for (const c of SC) k.crack(g, c, run, 3, p.main, (1 - seg(t, 0.1, 0.7))); g.restore();
      g.globalCompositeOperation = 'source-over'; for (const pass of [0, 1]) for (let i = 0; i < 20; i++) {
        const L = 1.0 + 0.6 * hash(i, 172), h = (t - 0.05 * hash(i, 171)) / L; if (h <= 0 || h >= 1) continue; const u = i / 19, q = -Math.PI / 2 + (u - 0.5) * 2.7, r = (62 + 62 * hash(i, 174)) * ease.outExpo(Math.min(1, h * 1.4)), z = (27 + 17 * hash(i, 175)) * lerp(0.6, 1.45, ease.outQuad(h)), al = 0.95 * Math.min(1, h * 14) * Math.min(1, (1 - h) * 2), x = Math.cos(q) * r * 1.25, y = 14 + Math.sin(q) * r * 1.1 - 62 * h * h;
        if (pass) k.billow(g, x, y, z, i + h * 0.8, i % 2 ? '#15181d' : '#272c34', al, i); else k.billow(g, x - z * 0.12, y - z * 0.2, z * 1.08, i + h * 0.8, '#7b838e', al * 0.85, i);
      }
      smoke(g, k, t, 58, FLOOR - 4, { n: 6, seed: 186, ang: 0, spread: 0.7, reach: 110, size: 18, rise: 20, life: 1.0, a: 0.8 });
      g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 10; i++) { const h = seg(t, 0.06 + 0.05 * hash(i, 176), 0.6 + 0.5 * hash(i, 177)); if (h > 0 && h < 1) { const q = -Math.PI / 2 + (hash(i, 178) - 0.5) * 2.3, r = (50 + 96 * hash(i, 179)) * ease.outExpo(h); k.glow(g, Math.cos(q) * r, 10 + Math.sin(q) * r - 40 * h * h, 4 * (1 - h) + 1, p.main, (1 - h) * (0.6 + 0.4 * Math.sin(t * 50 + i))); } }
      dome(g, p, FLOOR, 30 + 146 * e, 20 * (1 - f * 0.75), a);
      const w = seg(t, 0, 0.5); k.ring(g, p.main, 0, FLOOR + 2, 40 + 185 * ease.outCubic(w), { sq: 0.2, w: 17, a: 0.95 * (1 - w), side: Math.PI / 2 }); const w2 = seg(t, 0.08, 0.7); if (w2 > 0) k.ring(g, '#aeb5bf', 0, FLOOR + 2, 30 + 165 * ease.outCubic(w2), { sq: 0.2, w: 22, a: 0.5 * (1 - w2), side: Math.PI / 2, op: 'source-over' });
    },
    draw(g, t, k, o) {
      const p = k.pal(o, 'gunner'), f = seg(t, 0, 0.13), e = ease.outExpo(seg(t, 0, 0.42)), d = seg(t, 0, 0.4), r = 30 + 146 * e;
      if (f < 1) { lit(g, k, 0, 8, 74 * (1 - f * 0.6), p.lite, 1 - f); k.glow(g, 0, 8, 34 * (1 - f), p.core, 1 - f); }
      if (d < 1) { g.save(); g.translate(0, FLOOR); g.globalCompositeOperation = 'lighter'; for (const [h, w, al] of [[0, 9, 0.95], [0.42, 5, 0.55], [0.72, 4, 0.45]]) { const rr = r * Math.sqrt(1 - h * h), y = -r * h * 0.94; g.fillStyle = rgba(h ? p.lite : p.main, al * (1 - d)); g.beginPath(); g.ellipse(0, y, rr, rr * 0.2, 0, 0, Math.PI); g.ellipse(0, y, rr, Math.max(0.1, rr * 0.2 - w * (1 - d)), 0, Math.PI, 0, true); g.closePath(); g.fill(); } g.restore(); }
      smoke(g, k, t, -58, FLOOR - 4, { n: 5, seed: 181, ang: Math.PI, spread: 0.7, reach: 78, size: 17, rise: 20, life: 1.0, a: 0.8 });
      g.globalCompositeOperation = 'source-over'; for (let i = 0; i < 20; i++) { const L = 0.65 + 0.6 * hash(i, 191), h = t / L; if (h >= 1) continue; const q = -Math.PI / 2 + (hash(i, 192) - 0.5) * 2.9, v = 260 + 380 * hash(i, 193), [x, y] = k.fly(0, 6, Math.cos(q) * v, Math.sin(q) * v, t, 1.5, 780); if (y > FLOOR + 10) continue; const z = 4 + 4.6 * hash(i, 194), sp = t * (9 + 12 * hash(i, 195)) + i, face = Math.abs(Math.sin(sp)); k.chip(g, x, y, z, sp * 0.6, i, face > 0.75 ? p.lite : i % 4 ? p.main : '#c9780f', Math.min(1, (1 - h) * 2.4)); if (face > 0.93) { g.globalCompositeOperation = 'lighter'; k.glow(g, x, y, 7, p.lite, 0.9 * (1 - h)); g.globalCompositeOperation = 'source-over'; } }
      k.spray(g, p, t, { n: 16, seed: 197, y: 6, ang: -Math.PI / 2, spread: 4, sp: [320, 820], life: [0.2, 0.45], size: [1.5, 3], drag: 3.2, grav: 300 });
    },
  });
  const CLICK = i => 0.16 + 0.1 * i, SEAT = 0.66, RX = 82, RY = 22, CY = -52;
  function round(g, x, y, h, tilt, a, hot) {
    if (a <= 0.01) return; const w = h * 0.36; g.save(); g.translate(x, y); g.rotate(tilt); g.globalCompositeOperation = 'source-over'; g.globalAlpha = Math.min(1, a);
    const tip = (W, H, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(-W / 2, -h * 0.12); g.quadraticCurveTo(-W / 2, -H, 0, -H - h * 0.06); g.quadraticCurveTo(W / 2, -H, W / 2, -h * 0.12); g.closePath(); g.fill(); };
    g.fillStyle = '#4a2c08'; g.fillRect(-w / 2 - 1.3, -h * 0.14, w + 2.6, h * 0.62); tip(w + 2.4, h * 0.5 + 1, '#4a2c08'); tip(w * 0.86, h * 0.48, '#d9793a'); g.fillStyle = '#ffc9a0'; g.fillRect(-w * 0.24, -h * 0.36, w * 0.16, h * 0.22);
    g.fillStyle = '#e8a92f'; g.fillRect(-w / 2, -h * 0.12, w, h * 0.56); g.fillStyle = '#ffeeb0'; g.fillRect(-w * 0.32, -h * 0.12, w * 0.24, h * 0.56); g.fillStyle = '#b06f14'; g.fillRect(w * 0.22, -h * 0.12, w * 0.28, h * 0.56); g.fillStyle = '#8a5510'; g.fillRect(-w / 2, h * 0.32, w, h * 0.04); g.restore();
    if (hot > 0) { g.globalCompositeOperation = 'lighter'; K.glow(g, x, y, h * 0.75, '#ffb42e', hot); K.glow(g, x, y, h * 0.3, '#fff3c8', hot); }
  }
  function drum(g, k, t, o, near) {
    const p = k.pal(o, 'gunner'), te = t - SEAT, spin = 0.5 + t * 0.9 + 4.4 * ease.outCubic(seg(te, 0.02, 0.5)), out = seg(te, 0.28, 0.6), a = Math.min(1, t * 9) * (1 - out), z = 1 + 0.5 * ease.inQuad(out); if (a <= 0) return;
    const half = near ? [0, Math.PI] : [Math.PI, TAU], lite = seg(te, 0, 0.06) * (1 - seg(te, 0.06, 0.4));
    const hoopBand = (r1, r2, dy, c, al) => { g.fillStyle = rgba(c, al * a); g.beginPath(); g.ellipse(0, CY + dy, RX * r1 * z, RY * r1 * z, 0, half[0], half[1]); g.ellipse(0, CY + dy, RX * r2 * z, RY * r2 * z, 0, half[1], half[0], true); g.closePath(); g.fill(); };
    g.globalCompositeOperation = 'source-over'; hoopBand(1.17, 0.83, 9, '#12161c', 0.6); hoopBand(1.16, 0.84, 6, '#4b525c', 0.85); hoopBand(1.16, 1.11, 6, p.main, 1); hoopBand(0.88, 0.84, 6, '#8a5510', 1); if (lite > 0) { g.globalCompositeOperation = 'lighter'; hoopBand(1.3, 0.72, 6, p.main, 0.7 * lite); }
    for (let i = 0; i < 6; i++) {
      const q = i * TAU / 6 + spin, tc = CLICK(i), f = seg(t, tc - 0.2, tc), hit = t - tc, sy = Math.sin(q); if (f <= 0) { if ((sy > 0) !== near) continue; g.globalCompositeOperation = 'source-over'; g.fillStyle = rgba('#0c0f14', 0.9 * a); g.beginPath(); g.ellipse(Math.cos(q) * RX, CY + sy * RY + 6, 7, 3, 0, 0, TAU); g.fill(); continue; }
      if ((sy > 0) !== near) continue; const e = ease.inQuad(f), rr = (lerp(1.75, 1, e)) * z, d = 0.88 + 0.16 * sy, x = Math.cos(q) * RX * rr, y0 = CY + sy * RY * rr, y = y0 - lerp(92, 0, e) + (hit > 0 ? -3 * Math.sin(Math.min(1, hit * 9) * Math.PI) : 0) - 60 * ease.inQuad(out);
      if (f < 1) { g.globalCompositeOperation = 'lighter'; k.spike(g, p.main, x, y - 4, Math.atan2(-92 * 0.6, Math.cos(q) * RX * 0.45), 46 * Math.sin(Math.PI * f), 9, 0.7 * a); }
      round(g, x, y - 6, 31 * d, (1 - e) * (Math.cos(q) > 0 ? 0.8 : -0.8), a * Math.min(1, f * 4), hit > 0 ? Math.max(0.85 * (1 - seg(hit, 0, 0.2)), 0.8 * lite) : 0);
      if (hit > 0 && hit < 0.22) { const h = hit / 0.22; k.ring(g, p.lite, x, y0 + 6, 7 + 20 * ease.outCubic(h), { sq: 0.36, w: 5, a: 1 - h }); k.spray(g, p, hit, { n: 4, seed: 201 + i, x, y: y0 + 4, ang: -Math.PI / 2, spread: 2.4, sp: [80, 200], life: [0.1, 0.2], size: [0.9, 1.7], drag: 3 }); }
    }
  }
  R('gn_reload', {
    dur: 1.6, hitAt: SEAT, anchor: 'ground', demo: {},
    back(g, t, k, o) {
      const p = k.pal(o, 'gunner'), te = t - SEAT; k.pool(g, 0, 2, 92, p.main, 0.6 * seg(t, 0, 0.5) * (1 - seg(te, 0.3, 0.7))); drum(g, k, t, o, false);
      if (te > 0) { g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 12; i++) { const h = seg(te, 0.1 * hash(i, 221), 0.4 + 0.3 * hash(i, 222)); if (h > 0 && h < 1) k.spike(g, i % 3 ? p.main : p.lite, (hash(i, 223) - 0.5) * 150, -10 - 150 * ease.outCubic(h), -Math.PI / 2, 70 * (1 - h), 7 * (1 - h) + 1, 0.9 * (1 - h)); } }
    },
    draw(g, t, k, o) {
      const p = k.pal(o, 'gunner'), te = t - SEAT; drum(g, k, t, o, true); if (te < 0) return;
      const f = seg(te, 0, 0.4); k.ring(g, p.main, 0, CY + 6, RX + 58 * ease.outCubic(f), { sq: 0.28, w: 12, a: 0.95 * (1 - f), side: Math.PI / 2 });
      k.spray(g, k.PAL.heal, te, { n: 7, seed: 211, y: -40, jit: [120, 60], ang: -Math.PI / 2, spread: 0.3, sp: [70, 130], life: [0.55, 0.9], size: [4, 6.5], drag: 0.8, grav: -30, kind: 'plus', over: 0.25 });
      k.spray(g, p, te, { n: 14, seed: 214, y: CY, jit: [150, 20], ang: -Math.PI / 2, spread: 0.7, sp: [90, 260], life: [0.35, 0.75], size: [1.6, 3], drag: 1.4, grav: -40, kind: 'glow', over: 0.18 });
    },
  });
})();

// base/vfx_free/fx/archer.js

(function () {
  'use strict';
  const R = VFXFree.register, K = VFXFree.kit, { rgba, lerp, seg, hash, ease, TAU } = K, FLOOR = 46;
  const PATH = { pts: [[-200, 0, 0], [-100, 0, 0.1], [0, 0, 0.2]], now: 0.2, wall: 0, s: 1 };
  function band(g, pts, w, c, a) {
    const n = pts.length - 1; if (n < 1 || a <= 0.01) return; const L = [], Q = [];
    for (let i = 0; i <= n; i++) {
      const A = pts[Math.max(0, i - 1)], B = pts[Math.min(n, i + 1)], dx = B[0] - A[0], dy = B[1] - A[1], m = Math.hypot(dx, dy) || 1, h = w(i / n), [x, y] = pts[i];
      L.push([x - dy / m * h, y + dx / m * h]); Q.push([x + dy / m * h, y - dx / m * h]);
    }
    g.fillStyle = rgba(c, a); g.beginPath(); L.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); for (let i = n; i >= 0; i--) g.lineTo(Q[i][0], Q[i][1]); g.closePath(); g.fill();
  }
  const LENS = u => Math.sin(Math.PI * Math.pow(u, 1.5));
  function gust(g, p, pts, w, a, thin) {
    if (a <= 0.01 || w <= 0.1) return;
    g.globalCompositeOperation = 'lighter'; if (!thin) band(g, pts, u => LENS(u) * w * 2, p.deep, 0.5 * a);
    g.globalCompositeOperation = 'source-over'; band(g, pts, u => LENS(u) * w, p.main, 0.9 * a);
    g.globalCompositeOperation = 'lighter'; band(g, pts, u => LENS(u) * w * 0.4, p.lite, a);
  }
  function arc(x, y, rx, ry, rot, q0, q1, n) { const c = Math.cos(rot), s = Math.sin(rot), P = []; n = n || 12; for (let i = 0; i <= n; i++) { const q = lerp(q0, q1, i / n), X = Math.cos(q) * rx, Y = Math.sin(q) * ry; P.push([x + X * c - Y * s, y + X * s + Y * c]); } return P; }
  function coil(x, y, r0, r1, q0, q1, sq, n) { const P = []; n = n || 14; for (let i = 0; i <= n; i++) { const f = i / n, q = lerp(q0, q1, f), r = lerp(r0, r1, f); P.push([x + Math.cos(q) * r, y + Math.sin(q) * r * (sq || 1)]); } return P; }
  function helix(g, p, o, front) {
    const { len, r0, r1, turns, spin, w, a } = o, tot = turns * TAU, n = o.n || 2; if (len < 6 || a <= 0.01) return;
    for (let j = 0; j < n; j++) {
      const s0 = spin + j * TAU / n;
      for (let m = Math.floor(s0 / Math.PI); m * Math.PI < s0 + tot; m++) {
        if ((((m % 2) + 2) % 2 === 0) !== front) continue;
        const qa = Math.max(m * Math.PI, s0), qb = Math.min((m + 1) * Math.PI, s0 + tot); if (qb - qa < 0.4) continue; const P = [];
        for (let i = 0; i <= 9; i++) { const q = lerp(qa, qb, i / 9), u = (q - s0) / tot, r = lerp(r0, r1, Math.pow(u, o.pw || 0.8)); P.push([-len * u * (o.dir || 1) + Math.sin(q) * r * 0.28, Math.cos(q) * r]); }
        const u = ((qa + qb) / 2 - s0) / tot; gust(g, front ? p : { deep: p.deep, main: p.deep, lite: p.main, core: p.lite }, P, w * (0.5 + 0.8 * u), a * (1 - Math.pow(u, 2.2)) * (front ? 1 : 0.6), true);
      }
    }
  }
  const hoop = (g, k, c, x, y, r, ang, w, a, sq) => k.ring(g, c, x, y, r, { rot: ang + Math.PI / 2, sq: sq || 0.34, w, a, side: -Math.PI / 2, op: 'source-over' });
  function lit(g, k, x, y, r, c, a) { g.globalCompositeOperation = 'source-over'; k.glow(g, x, y, r, c, a); g.globalCompositeOperation = 'lighter'; }
  function arrow(g, L, w, a, o) {
    if (a <= 0.01) return; o = o || {}; g.save(); g.globalCompositeOperation = 'source-over'; g.globalAlpha = Math.min(1, a);
    const poly = (c, q) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < q.length; i += 2) i ? g.lineTo(q[i], q[i + 1]) : g.moveTo(q[i], q[i + 1]); g.closePath(); g.fill(); };
    const h = w / 2, H = w * 1.9, V = w * 2.5, F = w * 5.2;
    poly('#0a4034', [-L, -h - 0.9, -4, -h - 0.7, -4, h + 0.7, -L, h + 0.9]); poly('#f1dfae', [-L, -h, -4, -h * 0.8, -4, h * 0.8, -L, h]); poly('#fffbe6', [-L, -h, -4, -h * 0.8, -4, -h * 0.1, -L, -h * 0.1]);
    poly('#0a4034', [-L + F + 2, 0, -L + F * 0.4, -V - 1, -L - F * 0.5 - 1.5, -V - 1, -L - 1, 0, -L - F * 0.5 - 1.5, V + 1, -L + F * 0.4, V + 1]);
    poly('#3fe0a4', [-L + F, 0, -L + F * 0.35, -V, -L - F * 0.45, -V, -L, 0]); poly('#1fae82', [-L + F, 0, -L + F * 0.35, V, -L - F * 0.45, V, -L, 0]); poly('#c4ffe6', [-L + F, -0.4, -L + F * 0.3, -V * 0.55, -L - F * 0.2, -V * 0.55, -L, -0.4]);
    if (!o.stuck) { poly('#0a4034', [3.5, 0, -H * 2.1 - 1, -H - 1.1, -H * 1.35, 0, -H * 2.1 - 1, H + 1.1]); poly('#e9fff6', [2, 0, -H * 2, -H, -H * 1.4, 0]); poly('#8fd9c0', [2, 0, -H * 2, H, -H * 1.4, 0]); }
    g.restore();
  }
  function stuck(g, k, p, t, x, y, ang, L, w, hold, deep) {
    if (t > hold + 0.3) return; const f = seg(t, hold, hold + 0.22), wob = 0.13 * Math.exp(-t * 9) * Math.sin(t * 74);
    g.save(); g.translate(x + Math.cos(ang) * (deep || 9), y + Math.sin(ang) * (deep || 9)); g.rotate(ang + wob); arrow(g, L, w, 1 - f, { stuck: true });
    if (t > hold) { g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 6; i++) { const u = (i + 0.5) / 6, e = seg(t, hold + 0.03 * i, hold + 0.24 + 0.01 * i); if (e > 0 && e < 1) k.glow(g, -L * u - 6 * e, -14 * e * (0.5 + hash(i, 3)), 2.6 * (1 - e) + 0.8, i % 2 ? p.lite : p.main, 1 - e); } }
    g.restore();
  }
  function at(P, T) { let i = P.length - 1; if (T >= P[i][2]) return P[i]; while (i > 0 && P[i - 1][2] > T) i--; if (!i) return P[0]; const A = P[i - 1], B = P[i], f = (T - A[2]) / ((B[2] - A[2]) || 1e-6); return [lerp(A[0], B[0], f), lerp(A[1], B[1], f)]; }
  function flight(t, o) {
    let P = o.pts; if (!P || !P.length) return null; const T = o.now + Math.max(0, t - o.wall);
    if (o.off) { const S = o.s || 1, D = o.by || 0.18; P = P.map(q => { const f = o.line ? q[2] / D : Math.min(1, q[2] / D); return [q[0] + o.off[0] * S * f, q[1] + o.off[1] * S * f, q[2]]; }); }
    const h = P[P.length - 1], b = at(P, h[2] - 0.045), dx = h[0] - b[0], dy = h[1] - b[1];
    return { P, T, h, s: o.s || 1, end: o.end, ang: Math.hypot(dx, dy) > 0.5 ? Math.atan2(dy, dx) : (o.a0 || 0), gone: o.end != null ? T - o.end : -1, run: Math.hypot(h[0] - P[0][0], h[1] - P[0][1]) };
  }
  function wake(F, span, amp, freq, ph, n) {
    const pts = []; n = n || 14;
    for (let i = 0; i <= n; i++) { const u = 1 - i / n, q = at(F.P, F.T - u * span), A = at(F.P, F.T - (u + 0.04) * span), B = at(F.P, F.T - (u - 0.04) * span), dx = B[0] - A[0], dy = B[1] - A[1], m = Math.hypot(dx, dy), d = m > 0.01 ? amp * F.s * Math.pow(u, 0.7) * Math.sin(u * freq + ph) / m : 0; pts.push([q[0] - dy * d, q[1] + dx * d]); }
    return pts;
  }
  function shed(g, k, F, c, every, life, r0, r1, w, a, sq) {
    for (let i = Math.max(1, Math.ceil((F.T - life) / every)); i * every < F.T; i++) { const T0 = i * every; if (F.end != null && T0 > F.end) break; const f = (F.T - T0) / life, q = at(F.P, T0), b = at(F.P, T0 - 0.03); hoop(g, k, c, q[0], q[1], lerp(r0, r1, ease.outCubic(f)) * F.s, Math.atan2(q[1] - b[1], q[0] - b[0]), w * F.s * (1 - f * 0.6), a * (1 - f), sq); }
  }
  const TRI = [[18, 24], [38, 56], [-2, 56]], MID = [18, 28];
  R('ar_arrow', {
    dur: 12, benchLen: 0.6, anchor: 'center', demos: [Object.assign({ k: 'shot' }, PATH), Object.assign({ k: 'triple', i: 2 }, PATH), Object.assign({ k: 'fan' }, PATH)],
    draw(g, t, k, o) {
      const F = flight(t, o); if (!F) return t < 2; const p = k.pal(o, 'archer'), kind = o.k || 'shot', s = F.s, a = 1 - seg(F.gone, 0, 0.14); if (a <= 0) return false;
      if (kind === 'shot') { shed(g, k, F, p.main, 0.095, 0.26, 6, 28, 9, 0.9, 0.4); gust(g, p, wake(F, 0.13, 9, 7, F.T * 26, 14), 5, a); gust(g, p, wake(F, 0.1, 9, 7, F.T * 26 + Math.PI, 14), 3.4, a * 0.8); }
      else if (kind === 'triple') { const big = o.i === 2; gust(g, p, wake(F, big ? 0.15 : 0.1, 4, 5, F.T * 30, 14), big ? 7.5 : 5, a); if (big) gust(g, p, wake(F, 0.12, 13, 8, F.T * 30 + 2, 14), 3.6, a * 0.9); }
      else gust(g, p, wake(F, 0.12, 2, 3, F.T * 18, 12), 6, a * 0.9);
      if (F.gone < 0) { const x = F.h[0], y = F.h[1]; g.globalCompositeOperation = 'lighter'; k.glow(g, x - Math.cos(F.ang) * 12 * s, y - Math.sin(F.ang) * 12 * s, 15 * s, p.main, 0.6); g.save(); g.translate(x, y); g.rotate(F.ang); arrow(g, (kind === 'shot' ? 56 : 48) * s, 3.1 * s, 1); g.restore(); }
    },
  });
  R('ar_drill', {
    dur: 12, benchLen: 0.6, anchor: 'center', demo: PATH,
    draw(g, t, k, o) {
      const F = flight(t, o); if (!F) return t < 2; const p = k.pal(o, 'archer'), s = F.s, a = 1 - seg(F.gone, 0, 0.12); if (a <= 0) return false;
      shed(g, k, F, p.main, 0.075, 0.26, 18, 60, 17, 0.7, 0.32);
      const len = Math.min(170, F.run / s + 14), H = { len, r0: 3, r1: 40, turns: 1.45, spin: F.T * 34, n: 3, w: 10.5, a, pw: 0.85 };
      g.save(); g.translate(F.h[0], F.h[1]); g.rotate(F.ang); g.scale(s, s);
      g.globalCompositeOperation = 'lighter'; const gr = g.createLinearGradient(6, 0, -len, 0); gr.addColorStop(0, rgba(p.main, 0.85 * a)); gr.addColorStop(0.3, rgba(p.main, 0.4 * a)); gr.addColorStop(1, rgba(p.deep, 0)); g.fillStyle = gr; g.beginPath(); g.moveTo(12, 0); g.quadraticCurveTo(-len * 0.3, -26, -len, -40); g.lineTo(-len, 40); g.quadraticCurveTo(-len * 0.3, 26, 12, 0); g.fill();
      helix(g, p, H, false);
      if (F.gone < 0) arrow(g, 82, 4.6, 1);
      helix(g, p, H, true);
      for (const d of [-1, 1]) gust(g, p, [[-58, d * 27], [-40, d * 21], [-22, d * 14], [-6, d * 7], [10, d * 1.5], [18, 0]], 4.6, a);
      k.glow(g, 6, 0, 13, p.lite, 0.9 * a);
      g.restore();
    },
  });
  function lance(g, k, o, t, behind) {
    const F = flight(t, o); if (!F) return t < 2; const p = k.pal(o, 'archer'), s = F.s, th = o.th == null ? 0.2 : o.th, a = 1 - seg(F.gone, 0, 0.22); if (a <= 0) return false;
    const thru = F.h[2] > th, M = at(F.P, Math.min(th, F.h[2])), A = behind ? M : F.P[0], B = behind ? F.h : M; if (behind && !thru) return true;
    const ang = F.ang, L = Math.hypot(B[0] - A[0], B[1] - A[1]) / s, age = Math.max(0, F.T - (behind ? F.h[2] : Math.min(th, F.h[2]))), thin = (behind ? 1 : 1 - seg(F.T, th, th + 0.24)) * a;
    g.save(); g.translate(B[0], B[1]); g.rotate(ang); g.scale(s, s); g.globalCompositeOperation = 'lighter';
    const beam = (w, c, al, reach) => { const l = Math.min(L, reach), gr = g.createLinearGradient(0, 0, -l, 0); gr.addColorStop(0, rgba(c, al)); gr.addColorStop(0.5, rgba(c, al * 0.45)); gr.addColorStop(1, rgba(c, 0)); g.fillStyle = gr; g.beginPath(); g.moveTo(0, -w); g.lineTo(-l, -w * 0.3); g.lineTo(-l, w * 0.3); g.lineTo(0, w); g.fill(); };
    if (thin > 0) { beam(9 * thin, p.deep, 0.75 * thin, 520); beam(4.2 * thin, p.main, 0.95 * thin, 420); beam(1.7 * thin, p.core, thin, 300); }
    if (F.gone < 0 && (behind || !thru)) { K.spike(g, p.main, -30, 0, 0, 62, 15, 0.85); K.spike(g, p.core, -26, 0, 0, 52, 6, 1); K.spike(g, p.main, -30, 0, Math.PI, 90, 9, 0.6); for (const d of [-1, 1]) gust(g, p, [[-74, d * 13], [-50, d * 10], [-28, d * 7], [-6, d * 3.5], [16, d * 0.6]], 2.6, 1, true); }
    g.restore();
    for (let i = 1; i < 10; i++) { const T0 = i * 0.05 - 0.012; if (T0 > F.T || (F.end != null && T0 > F.end)) break; if ((T0 > th) !== behind) continue; const f = seg(F.T, T0, T0 + 0.34); if (f >= 1) continue; const q = at(F.P, T0); hoop(g, k, p.main, q[0], q[1], (6 + (i % 2 ? 36 : 23) * ease.outCubic(f)) * s, ang, 13 * s * (1 - f * 0.7), 0.95 * (1 - f) * a, 0.26); }
    return true;
  }
  R('ar_lance', { dur: 12, benchLen: 0.6, anchor: 'center', demo: PATH, back(g, t, k, o) { lance(g, k, o, t, true); }, draw(g, t, k, o) { return lance(g, k, o, t, false); } });
  R('ar_sky', {
    dur: 12, benchLen: 0.8, anchor: 'center', demo: PATH,
    draw(g, t, k, o) {
      const F = flight(t, o); if (!F) return t < 2; const p = k.pal(o, 'archer'), s = F.s, a = 1 - Math.max(seg(F.gone, 0, 0.2), seg(F.T, 0.45, 0.7)); if (a <= 0) return false;
      for (const j of [0, 1]) gust(g, p, wake(F, 0.3, 24, 11, j * Math.PI - F.T * 9, 22), 6.5, a * 0.95);
      shed(g, k, F, p.main, 0.11, 0.34, 10, 42, 12, 0.8, 0.32);
      if (F.gone < 0) { g.globalCompositeOperation = 'lighter'; k.glow(g, F.h[0], F.h[1], 24 * s, p.main, 0.8); g.save(); g.translate(F.h[0], F.h[1]); g.rotate(F.ang); arrow(g, 62 * s, 3.6 * s, 1); g.restore(); }
    },
  });
  R('ar_drop', {
    dur: 12, benchLen: 0.4, anchor: 'center', demo: PATH,
    draw(g, t, k, o) {
      const F = flight(t, o); if (!F) return t < 2; const p = k.pal(o, 'archer'), s = F.s, a = 1 - seg(F.gone, 0, 0.1); if (a <= 0) return false;
      const L = Math.min(118, F.run / s + 8, o.from != null ? (F.h[1] - o.from) / s : 1e3) * (1 - seg(F.gone, 0, 0.1)); if (L < 4) return true;
      g.save(); g.translate(F.h[0], F.h[1]); g.rotate(F.ang); g.scale(s, s); g.globalCompositeOperation = 'source-over';
      const gr = g.createLinearGradient(4, 0, -L, 0); gr.addColorStop(0, rgba(p.main, a)); gr.addColorStop(0.35, rgba(p.main, 0.5 * a)); gr.addColorStop(1, rgba(p.deep, 0));
      g.fillStyle = gr; g.beginPath(); g.moveTo(8, 0); g.quadraticCurveTo(-L * 0.25, -7.5, -L, 0); g.quadraticCurveTo(-L * 0.25, 7.5, 8, 0); g.fill();
      if (F.gone < 0) { g.fillStyle = rgba(p.core, 0.95); g.beginPath(); g.moveTo(9, 0); g.lineTo(-7, -4.6); g.lineTo(-3.5, 0); g.lineTo(-7, 4.6); g.closePath(); g.fill(); K.spike(g, p.lite, -4, 0, Math.PI, 46, 2.6, 0.95); for (const d of [-1, 1]) { g.fillStyle = rgba(p.lite, 0.85); g.beginPath(); g.moveTo(-32, 0); g.lineTo(-42, d * 5.5); g.lineTo(-52, d * 5.5); g.lineTo(-44, 0); g.fill(); } }
      g.restore();
    },
  });
  R('ar_draw', {
    dur: 4, benchLen: 1.1, anchor: 'center', demos: [{ len: 1 }, { len: 0.45, k: 'pierce', to: [334, -40] }],
    back(g, t, k, o) {
      if (o.k === 'pierce') return; const p = k.pal(o, 'archer'), L = o.len || 1, f = seg(t, 0, L), a = Math.min(1, t * 6) * (1 - seg(t, L, L + 0.08)); if (a <= 0) return;
      k.pool(g, -44, 42, 96, p.main, 0.55 * a * f);
      for (let i = 0; i < 9; i++) {
        const per = lerp(0.62, 0.36, f), c = t / 0.46 + hash(i, 1), ph = c % 1, cyc = Math.floor(c), q = hash(i * 5 + cyc, 2) * TAU, R0 = 88 + 58 * hash(i, 3), r = v => R0 * Math.pow(1 - v, 1.25), P = [];
        const v1 = ph, v0 = Math.max(0, ph - 0.34); for (let j = 0; j <= 12; j++) { const v = lerp(v0, v1, j / 12), qq = q + 3.1 * v; P.push([Math.cos(qq) * r(v), Math.sin(qq) * r(v) * 0.82]); }
        gust(g, p, P, (3 + 4.5 * hash(i, 4)) * (0.5 + 0.7 * f) * (1 - ph * 0.5), a * Math.min(1, ph * 5) * Math.min(1, (1 - ph) * 6));
      }
      for (let i = 0; i < 5; i++) { const c = t / 0.7 + hash(i, 6), ph = c % 1, q = hash(i * 3 + Math.floor(c), 7) * TAU + 2.6 * ph, r = 120 * Math.pow(1 - ph, 1.1); k.leaf(g, Math.cos(q) * r, Math.sin(q) * r * 0.8, 4.2, q * 2 + t * 6, i % 2 ? p.main : p.lite, a * Math.min(1, ph * 6) * (1 - ph * 0.4), Math.cos(t * 9 + i)); }
      g.globalCompositeOperation = 'lighter';
    },
    draw(g, t, k, o) {
      const p = k.pal(o, 'archer'), L = o.len || 1, f = seg(t, 0, L); if (t > L + 0.08) return false; const a = Math.min(1, t * 8) * (1 - seg(t, L, L + 0.08)), v = o.to || [1, -0.1], ang = Math.atan2(v[1], v[0]);
      if (o.k === 'pierce') {
        g.globalCompositeOperation = 'lighter'; const n = 26 + 74 * ease.inQuad(f);
        g.save(); g.rotate(ang); K.spike(g, p.main, 0, 0, 0, n, 8 * f + 2, 0.8 * a); K.spike(g, p.core, 0, 0, 0, n * 0.8, 3 * f + 1, a); K.spike(g, p.main, 0, 0, Math.PI, n * 0.6, 5 * f + 1, 0.6 * a);
        for (let i = 0; i < 7; i++) { const ph = (t / 0.22 + hash(i, 2)) % 1, y = (hash(i, 3) - 0.5) * 46 * (1 - ph * 0.8), x = lerp(-66, 30, ph); g.globalCompositeOperation = 'lighter'; k.streak(g, x - 30, y, x, y * 0.85, 1.3, i % 2 ? p.main : p.lite, a * Math.sin(Math.PI * ph) * (0.4 + 0.6 * f)); } g.restore();
        for (let i = 0; i < 2; i++) { const ph = (t / 0.3 + i / 2) % 1; hoop(g, k, p.main, Math.cos(ang) * 22, Math.sin(ang) * 22, lerp(40, 5, ph), ang, 4, a * ph * 0.95, 0.26); } return;
      }
      for (let i = 0; i < 3; i++) { const ph = (t / 0.42 + i / 3) % 1; hoop(g, k, i % 2 ? p.lite : p.main, 4, 0, lerp(52, 7, ease.inQuad(ph)), ang, 3 + 5 * f, a * ph * (0.4 + 0.6 * f), 0.36); }
      g.globalCompositeOperation = 'lighter'; const beat = 0.88 + 0.12 * Math.sin(t * 46); k.glow(g, 0, 0, (10 + 24 * f) * beat, p.main, 0.85 * a * f); k.glow(g, 0, 0, (4 + 8 * f) * beat, p.core, a * f);
      g.save(); g.rotate(ang); helix(g, p, { len: 46, r0: 2, r1: 17, turns: 1.5, spin: t * 22, n: 2, w: 3.4, a: a * f }, true); g.restore();
    },
  });
  R('ar_loose', {
    dur: 0.5, hitAt: 0, anchor: 'center', demos: [{ k: 'shot', to: [334, -40] }, { k: 'triple', i: 1, to: [334, -40] }, { k: 'pierce', to: [334, -40] }, { k: 'up', ang: -1.4 }],
    draw(g, t, k, o) {
      const p = k.pal(o, 'archer'), kind = o.k || 'shot', v = o.to || [1, -0.1], ang = o.ang != null ? o.ang : Math.atan2(v[1], v[0]), ca = Math.cos(ang), sa = Math.sin(ang), f = seg(t, 0, 0.3), e = ease.outCubic(f), a = 1 - f * f;
      if (kind === 'up') {
        const u = seg(t, 0, 0.5), b = 1 - u; for (let i = 0; i < 3; i++) { const h = seg(t, 0.03 * i, 0.36 + 0.04 * i); if (h > 0 && h < 1) hoop(g, k, i % 2 ? p.lite : p.main, ca * (18 + 60 * i) * ease.outCubic(h), sa * (18 + 60 * i) * ease.outCubic(h), 12 + (30 - i * 4) * ease.outCubic(h), ang, 8, 0.9 * (1 - h), 0.32); }
        const D = 8 + 175 * ease.outCubic(u), H = { len: Math.min(150, D), r0: 8, r1: 28, turns: 1.6, spin: t * 24, n: 2, w: 7.5, a: b }; g.save(); g.rotate(ang); g.translate(D, 0); helix(g, p, H, false); helix(g, p, H, true); g.restore();
        k.dust(g, -40, 44, seg(t, 0, 0.5), { n: 9, r: 80, size: 11, a: 0.5, c: '#7fae9f', c2: '#b9dccf' }); return;
      }
      g.globalCompositeOperation = 'lighter'; k.glow(g, 0, 0, 20 * (1 - f), p.main, 0.9 * a);
      if (kind === 'pierce') { k.cut(g, p, ca * 40, sa * 40, ang, 190, 5 * (1 - f), a, 0, 1); hoop(g, k, p.main, ca * 12, sa * 12, 8 + 42 * e, ang, 7 * (1 - f), a, 0.22); hoop(g, k, p.lite, ca * 40, sa * 40, 5 + 24 * e, ang, 5 * (1 - f), a, 0.22); return; }
      const tr = kind === 'triple', tilt = tr ? ((o.i || 0) - 1) * 0.5 : 0, z = tr ? 0.85 + 0.15 * (o.i || 0) : 1;
      hoop(g, k, p.main, ca * 26 * e, sa * 26 * e, (8 + 26 * e) * z, ang + tilt, 7 * (1 - f * 0.6), a, 0.34);
      g.save(); g.rotate(ang + tilt); g.scale(z, z); for (const d of [-1, 1]) { const h = ease.outCubic(seg(t, 0, 0.2)), q1 = d * lerp(2.7, -0.9, h), qm = d * lerp(2.7, -0.9, Math.max(0, h * 1.5 - 1 + 0.35 * f)); gust(g, p, coil(24 + 22 * e, d * 31, 34, 18, qm, q1, 0.8, 12), 7.5 * (1 - f * 0.6), a); } g.restore();
      k.spray(g, p, t, { n: tr ? 4 : 6, seed: 3 + (o.i || 0), ang, spread: 1.1, sp: [120, 300], life: [0.16, 0.3], size: [1.1, 2], drag: 4, grav: 0 });
    },
  });
  R('ar_loose_big', {
    dur: 0.7, hitAt: 0, anchor: 'center', demo: { to: [334, -40] },
    back(g, t, k, o) {
      const p = k.pal(o, 'archer'), f = seg(t, 0, 0.45), e = ease.outCubic(f); if (f >= 1) return; g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 8; i++) { const y = -70 + 15 * i + 8 * hash(i, 1), h = seg(t, 0.012 * i, 0.4), x = -30 - (120 + 90 * hash(i, 2)) * ease.outCubic(h), l = 90 * (1 - h) + 14; gust(g, p, [[x + l, y * 0.6], [x + l * 0.6, y * 0.8], [x + l * 0.3, y * 0.93], [x, y]], 5 * (1 - h), 1 - h); }
      k.pool(g, -40, 42, 120 * e + 20, p.main, 0.7 * (1 - f));
    },
    draw(g, t, k, o) {
      const p = k.pal(o, 'archer'), v = o.to || [1, -0.1], ang = Math.atan2(v[1], v[0]), ca = Math.cos(ang), sa = Math.sin(ang);
      { const u = seg(t, 0, 0.3), D = 20 + 190 * ease.outCubic(u), H = { len: Math.min(D, 130), r0: 12, r1: 46, turns: 1.2, spin: t * 30, n: 2, w: 10, a: 1 - u * u }; if (u < 1) { g.save(); g.rotate(ang); g.translate(D, 0); helix(g, p, H, false); helix(g, p, H, true); g.restore(); } }
      for (let i = 0; i < 4; i++) { const h = seg(t, 0.025 * i, 0.32 + 0.05 * i), e = ease.outCubic(h); if (h > 0 && h < 1) hoop(g, k, i % 2 ? p.lite : p.main, ca * (6 + 46 * i) * (0.4 + 0.6 * e), sa * (6 + 46 * i) * (0.4 + 0.6 * e), 10 + (56 - 9 * i) * e, ang, 11 * (1 - h * 0.7), 1 - h, 0.3); }
      g.globalCompositeOperation = 'lighter'; const f = seg(t, 0, 0.16); k.glow(g, 0, 0, 34 * (1 - f) + 6, p.main, 1 - f); k.glow(g, 4, 0, 12 * (1 - f), p.core, 1 - f);
      k.dust(g, -46, 44, seg(t, 0, 0.65), { n: 12, r: 120, dir: -1, size: 13, a: 0.5, c: '#7fae9f', c2: '#b9dccf' });
      k.spray(g, p, t, { n: 7, seed: 5, ang: ang + Math.PI, spread: 1.7, sp: [80, 260], life: [0.35, 0.65], size: [3, 5], drag: 2.4, grav: 60, kind: 'leaf' });
    },
  });
  R('ar_fan', {
    dur: 0.6, hitAt: 0, anchor: 'center', demo: { to: [334, -40] },
    draw(g, t, k, o) {
      const p = k.pal(o, 'archer'), v = o.to || [1, -0.1], ang = Math.atan2(v[1], v[0]), f = seg(t, 0, 0.42), e = ease.outExpo(f), a = 1 - f * f, H = 0.72;
      g.save(); g.rotate(ang);
      k.cone(g, p.main, 0, 0, 0, 40 + 130 * e, H, 0.26 * (1 - seg(t, 0, 0.22)));
      for (const [d, r, w] of [[1, 1, 26], [-1, 0.74, 15]]) k.crescent(g, p, { x: -26, y: 0, R: (46 + 138 * e) * r, a0: -H * d, a1: H * d, w: w * (1 - f * 0.8), peak: 0.5, head: ease.outQuad(seg(t, 0, 0.1)), a, seed: 70 + w, bris: 4 });
      for (let i = 0; i < 5; i++) { const q = (i - 2) * 0.33, h = seg(t, 0.01 * i, 0.3 + 0.02 * i), r1 = 30 + 160 * ease.outCubic(h), r0 = lerp(8, r1, 0.25 + 0.7 * h), b = (i - 2) * 9; gust(g, p, [0, 0.25, 0.5, 0.75, 1].map(u => { const r = lerp(r0, r1, u); return [Math.cos(q) * r + Math.sin(q) * b * Math.sin(u * 3), Math.sin(q) * r - Math.cos(q) * b * Math.sin(u * 3) * 0.5]; }), 5.5 * (1 - h), 1 - h); }
      g.restore(); k.spray(g, p, t, { n: 8, seed: 9, ang, spread: 1.5, sp: [160, 420], life: [0.25, 0.5], size: [2.6, 4.4], drag: 3, grav: 120, kind: 'leaf' });
    },
  });
  function split(g, p, f, r, w, a) { const e = ease.outCubic(f); for (const d of [-1, 1]) { const q1 = d * lerp(-2.6, 2.5, e), q0 = d * lerp(-2.6, 2.5, Math.max(0, e * 1.35 - 0.62)); gust(g, p, coil(r * (0.2 + 0.75 * e), d * r * 0.66, r * 0.66, r * 0.3, q0, q1, 0.86, 14), w * (1 - f * 0.55), a * (1 - f * f * f)); } }
  R('ar_hit', {
    dur: 0.62, hitAt: 0, anchor: 'center', demo: { ang: 0.1 },
    draw(g, t, k, o) {
      const p = k.pal(o, 'archer'), ang = o.ang || 0, ca = Math.cos(ang), sa = Math.sin(ang), f = seg(t, 0, 0.3), e = ease.outCubic(f);
      hoop(g, k, p.main, -ca * 8, -sa * 8, 8 + 44 * e, ang, 13 * (1 - f * 0.7), 1 - f, 0.36);
      g.save(); g.rotate(ang); split(g, p, seg(t, 0, 0.46), 60, 9.5, 1); g.restore();
      stuck(g, k, p, t, 0, 0, ang, 50, 3.1, 0.3);
      g.globalCompositeOperation = 'lighter'; lit(g, k, 0, 0, 26 * (1 - f), p.main, 0.95 * (1 - f)); k.glow(g, 0, 0, 9 * (1 - f), p.core, 1 - f);
      k.spray(g, p, t, { n: 8, seed: 3, ang, spread: 1.8, sp: [150, 360], life: [0.16, 0.34], size: [1.1, 2.2], drag: 4 });
      k.spray(g, p, t, { n: 6, seed: 6, ang: ang - 0.4, spread: 2.4, sp: [130, 330], life: [0.36, 0.6], size: [3.6, 5.4], drag: 2.6, grav: 160, kind: 'leaf' });
    },
  });
  R('ar_hit_charge', {
    dur: 1.15, hitAt: 0, anchor: 'center', demo: { ang: -0.12 },
    back(g, t, k, o) {
      k.dust(g, 26, FLOOR + 6, seg(t, 0.02, 0.85), { n: 13, r: 190, dir: 1, size: 16, a: 0.55, c: '#7fae9f', c2: '#b9dccf' });
      const p = k.pal(o, 'archer'), ang = (o.ang || 0) * 0.6, f = seg(t, 0, 0.62), e = ease.outExpo(seg(t, 0, 0.3)), a = 1 - ease.inQuad(f); if (f >= 1) return;
      g.save(); g.rotate(ang); const len = 60 + 230 * e;
      k.cone(g, p.deep, -10, 0, 0, len * 1.12, 0.56, 0.95 * a); k.cone(g, p.main, 0, 0, 0, len, 0.42, 0.85 * a * (1 - 0.5 * f));
      g.save(); g.translate(20 + 40 * f, 0); const H = { len: len * 0.92, r0: 16, r1: 104 + 30 * f, turns: 1.5, spin: -t * 15 + 1, n: 3, w: 11 * (1 - f * 0.7), a: a * 1.1, dir: -1, pw: 1 }; helix(g, p, H, false); g.restore();
      for (let i = 0; i < 3; i++) { const h = seg(t, 0.02 + 0.06 * i, 0.4 + 0.08 * i), eh = ease.outCubic(h); if (h > 0 && h < 1) hoop(g, k, i % 2 ? p.lite : p.main, 50 + (70 + 62 * i) * eh, 0, 20 + (48 + 24 * i) * eh, 0, 13 * (1 - h * 0.7), (1 - h), 0.32); }
      for (let i = 0; i < 9; i++) { const q = (hash(i, 1) - 0.5) * 0.86, h = seg(t, 0.03 * hash(i, 2), 0.3 + 0.2 * hash(i, 3)), r = 40 + 250 * ease.outCubic(h), l = 80 * (1 - h); if (h > 0 && h < 1) K.spike(g, i % 3 ? p.lite : p.core, Math.cos(q) * r, Math.sin(q) * r, q, l, 7 * (1 - h), 1 - h); }
      g.restore();
      k.pool(g, 30, FLOOR + 4, 150, p.main, 0.65 * (1 - seg(t, 0.05, 0.6))); k.ring(g, p.main, 10, FLOOR + 4, 20 + 140 * ease.outCubic(seg(t, 0, 0.45)), { sq: 0.22, w: 13, a: 0.9 * (1 - seg(t, 0, 0.45)), side: Math.PI });
    },
    draw(g, t, k, o) {
      const p = k.pal(o, 'archer'), ang = o.ang || 0, ca = Math.cos(ang), sa = Math.sin(ang), f = seg(t, 0, 0.36), e = ease.outExpo(f);
      hoop(g, k, p.main, -ca * 14, -sa * 14, 14 + 92 * e, ang, 17 * (1 - f * 0.75), 1 - f, 0.34); hoop(g, k, p.lite, -ca * 26, -sa * 26, 8 + 54 * e, ang, 10 * (1 - f * 0.75), 1 - f, 0.34);
      { const fb = seg(t, 0, 0.62), len = 230 * ease.outExpo(seg(t, 0, 0.3)); if (fb < 1) { g.save(); g.rotate(ang * 0.6); g.translate(44 + 50 * fb, 0); helix(g, p, { len, r0: 8, r1: 104 + 30 * fb, turns: 1.7, spin: -t * 17 + 1.2, n: 2, w: 9.5 * (1 - fb * 0.7), a: Math.pow(1 - fb, 1.5) * 1.1, dir: -1, pw: 1 }, true); g.restore(); } }
      g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 8; i++) { const q = ang + Math.PI + (i - 3.5) * 0.3 + 0.12 * (hash(i, 5) - 0.5), h = seg(t, 0, 0.2 + 0.1 * hash(i, 6)); if (h < 1) { const r = 16 + 70 * ease.outCubic(h) * (0.6 + 0.6 * hash(i, 7)); K.spike(g, i % 2 ? p.main : p.lite, Math.cos(q) * r, Math.sin(q) * r, q, 44 * (1 - h), 8 * (1 - h), 1 - h); } }
      stuck(g, k, p, t, 0, 0, ang, 74, 4.6, 0.46, 14);
      g.globalCompositeOperation = 'lighter'; const c = seg(t, 0, 0.2); lit(g, k, 0, 0, 52 * (1 - c), p.main, 1 - c); k.glow(g, 0, 0, 20 * (1 - c), p.core, 1 - c);
      k.dust(g, 0, FLOOR + 6, seg(t, 0.02, 0.6), { n: 5, r: 80, dir: -1, size: 12, a: 0.45, c: '#7fae9f', c2: '#b9dccf', seed: 7 });
      k.spray(g, p, t, { n: 16, seed: 12, ang: 0, spread: 1.0, sp: [260, 720], life: [0.2, 0.45], size: [1.5, 3], drag: 3, grav: 100 });
      k.spray(g, p, t, { n: 12, seed: 14, ang: -0.3, spread: 1.7, sp: [160, 460], life: [0.5, 1.05], size: [3.2, 5.6], drag: 2.2, grav: 170, kind: 'leaf' });
    },
  });
  R('ar_hit_triple', {
    dur: 1.3, hitAt: 0, anchor: 'center', demos: [{ i: 0, ang: 0.02 }, { i: 1, ang: 0.02 }, { i: 2, ang: 0.02 }],
    back(g, t, k, o) {
      if (o.i !== 2) return; g.translate(-TRI[2][0], -TRI[2][1]); const p = k.pal(o, 'archer'), f = seg(t, 0.03, 0.5), e = ease.outExpo(f), a = 1 - f * f; if (f >= 1) return;
      const tri = (r, c, al) => { g.fillStyle = rgba(c, al); g.beginPath(); for (let i = 0; i < 3; i++) { const q = -Math.PI / 2 + i * TAU / 3, m = q + TAU / 6; g.lineTo(MID[0] + Math.cos(q) * r, MID[1] + Math.sin(q) * r); g.quadraticCurveTo(MID[0] + Math.cos(m) * r * 0.2, MID[1] + Math.sin(m) * r * 0.2, MID[0] + Math.cos(q + TAU / 3) * r, MID[1] + Math.sin(q + TAU / 3) * r); } g.closePath(); g.fill(); };
      g.globalCompositeOperation = 'lighter'; tri(30 + 128 * e, p.deep, 0.75 * a); tri(20 + 104 * e, p.main, 0.7 * a * (1 - 0.6 * f)); k.glow(g, MID[0], MID[1], 70, p.main, 0.55 * a);
    },
    draw(g, t, k, o) {
      const p = k.pal(o, 'archer'), i = o.i || 0, x = 0, y = 0, ang = o.ang || 0, hold = [0.97, 0.49, 0.2][i];
      const pt = (q, tt, last) => { const b = 1 - seg(tt, last, last + 0.14), pop = 1 - seg(tt, 0, 0.2); g.globalCompositeOperation = 'lighter'; lit(g, k, q[0], q[1], (9 + 16 * pop) * b, p.main, b); k.glow(g, q[0], q[1], (3.4 + 5 * pop) * b, p.core, b); };
      if (i < 2) {
        const f = seg(t, 0, 0.3); hoop(g, k, p.main, x, y, 8 + 32 * ease.outCubic(f), ang, 11 * (1 - f * 0.6), 1 - f, 0.42); g.save(); g.rotate(ang + (i ? 0.5 : -0.5)); split(g, p, seg(t, 0, 0.34), 38, 6.5, 1); g.restore();
        stuck(g, k, p, t, x, y, ang + (i ? 0.16 : -0.16), 42, 2.9, hold); pt([0, 0], t, hold);
        k.spray(g, p, t, { n: 6, seed: 21 + i, x, y, ang, spread: 1.6, sp: [130, 300], life: [0.14, 0.28], size: [1, 1.9], drag: 4 }); return;
      }
      stuck(g, k, p, t, x, y, ang, 46, 3.1, hold);
      g.translate(-TRI[2][0], -TRI[2][1]);
      const f = seg(t, 0.02, 0.46), e = ease.outExpo(f), run = ease.outQuad(seg(t, 0, 0.09)), r = 34 + 88 * e, C = j => { const q = -Math.PI / 2 + j * TAU / 3; return [MID[0] + Math.cos(q) * r, MID[1] + Math.sin(q) * r]; };
      for (let j = 0; j < 3; j++) { const A = C(j), B = C(j + 1), mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2, pull = 0.42 * (0.3 + e), P = []; for (let n = 0; n <= 12; n++) { const u = lerp(-0.12, 1.12, n / 12 * run), bow = Math.sin(Math.PI * seg(u, 0, 1)) * pull; P.push([lerp(lerp(A[0], B[0], u), MID[0], bow), lerp(lerp(A[1], B[1], u), MID[1], bow)]); } gust(g, p, P, 9 * (1 - f * 0.8), 1 - f * f); }
      g.globalCompositeOperation = 'lighter'; for (let j = 0; j < 3; j++) { const q = -Math.PI / 2 + j * TAU / 3, h = seg(t, 0.03, 0.36), r0 = 40 + 90 * ease.outExpo(h); K.spike(g, p.main, MID[0] + Math.cos(q) * r0, MID[1] + Math.sin(q) * r0, q, 70 * (1 - h), 17 * (1 - h), 1 - h); K.spike(g, p.core, MID[0] + Math.cos(q) * r0, MID[1] + Math.sin(q) * r0, q, 56 * (1 - h), 7 * (1 - h), 1 - h); }
      for (let j = 0; j < 3; j++) pt(TRI[j], t, 0.14);
      k.spray(g, p, t, { n: 14, seed: 27, x: MID[0], y: MID[1], sp: [200, 480], life: [0.2, 0.42], size: [1.3, 2.7], drag: 4 });
      k.spray(g, p, t, { n: 6, seed: 29, x: MID[0], y: MID[1], ang: -1, spread: 3, sp: [110, 280], life: [0.4, 0.75], size: [3, 4.6], drag: 2.4, grav: 180, kind: 'leaf' });
    },
  });
  R('ar_hit_spread', {
    dur: 0.9, hitAt: 0, anchor: 'center', demos: [{ i: 0, ang: 0.15 }, { i: 1, ang: 0.4 }, { i: 2, ang: 0.15 }],
    draw(g, t, k, o) {
      const p = k.pal(o, 'archer'), i = o.i || 0, ang = o.ang || 0, f = seg(t, 0, 0.36), e = ease.outCubic(f), z = i === 2 ? 1.4 : 1.15;
      if (i === 2) { const h = seg(t, 0, 0.4); g.save(); g.translate(-54, -44); k.crescent(g, p, { x: 0, y: 0, R: 78 + 62 * ease.outExpo(h), a0: -0.8, a1: 1.05, w: 26 * (1 - h * 0.7), peak: 0.5, head: ease.outQuad(seg(t, 0, 0.1)), a: 1 - h * h, seed: 77, bris: 5 }); g.restore(); }
      g.save(); g.rotate(ang); for (const d of [-1, 0, 1]) { const q = d * 0.62, r1 = (18 + 62 * e) * z * (d ? 0.9 : 1.15), r0 = lerp(4, r1, 0.1 + 0.75 * f); gust(g, p, [0, 0.3, 0.6, 1].map(u => { const r = lerp(r0, r1, u), b = d * 12 * u * u; return [Math.cos(q) * r, Math.sin(q) * r + b]; }), 9 * z * (1 - f * 0.8), 1 - f * f); } g.restore();
      stuck(g, k, p, t, 0, 0, ang, 42, 2.9, [0.5, 0.42, 0.34][i]);
      g.globalCompositeOperation = 'lighter'; lit(g, k, 0, 0, 22 * z * (1 - f), p.main, 0.95 * (1 - f)); k.glow(g, 0, 0, 7 * (1 - f), p.core, 1 - f);
      k.spray(g, p, t, { n: i === 2 ? 10 : 6, seed: 33 + i, ang, spread: 1.3, sp: [150, 380], life: [0.16, 0.34], size: [1, 2.1], drag: 4 });
    },
  });
  R('ar_ground', {
    dur: 1.4, hitAt: 0, anchor: 'ground', demo: { ang: 0.35 },
    draw(g, t, k, o) {
      const p = k.pal(o, 'archer'), ang = Math.max(0.42, o.ang || 0.4), f = seg(t, 0, 0.32); k.ring(g, p.main, 0, 0, 5 + 34 * ease.outCubic(f), { sq: 0.26, w: 6, a: 0.85 * (1 - f) });
      stuck(g, k, p, t, 0, 0, ang, 44, 2.9, 0.85, 4);
      k.dust(g, 0, 3, seg(t, 0, 0.5), { n: 6, r: 34, size: 8, a: 0.6, c: '#8a9aa8', c2: '#c0ccd6' }); k.spray(g, p, t, { n: 5, seed: 41, y: -3, ang: -1.4, spread: 1.6, sp: [90, 220], life: [0.2, 0.4], size: [1.8, 3], drag: 2, grav: 800, kind: 'chip', dark: '#5b6b84' });
    },
  });
  R('ar_hit_pierce', {
    dur: 0.85, hitAt: 0, anchor: 'center', demo: { ang: -0.12 },
    back(g, t, k, o) {
      const p = k.pal(o, 'archer'), ang = o.ang || 0; g.save(); g.rotate(ang);
      for (let i = 0; i < 3; i++) { const h = seg(t, 0.03 * i, 0.42 + 0.07 * i), e = ease.outExpo(h); if (h > 0 && h < 1) hoop(g, k, i % 2 ? p.lite : p.main, 58 + 52 * i + 26 * e, 0, 10 + (62 - 13 * i) * e, 0, 12 * (1 - h * 0.7), 1 - h, 0.24); }
      for (let i = 0; i < 10; i++) { const y = (hash(i, 1) - 0.5) * 62, h = seg(t, 0.02 * hash(i, 2), 0.34 + 0.24 * hash(i, 3)), x = 40 + 260 * ease.outCubic(h), l = 120 * (1 - h); if (h > 0 && h < 1) gust(g, p, [[x - l, y], [x - l * 0.6, y * 0.72], [x - l * 0.3, y * 0.5], [x, y * 0.36]], 3.4 * (1 - h * 0.6), 1 - h); }
      g.restore();
    },
    draw(g, t, k, o) {
      const p = k.pal(o, 'archer'), ang = o.ang || 0, f = seg(t, 0, 0.34), e = ease.outExpo(f); g.save(); g.rotate(ang);
      hoop(g, k, p.main, -16, 0, 8 + 58 * e, 0, 11 * (1 - f * 0.75), 1 - f, 0.24);
      g.globalCompositeOperation = 'lighter'; const c = seg(t, 0, 0.26); k.cut(g, p, 0, 0, Math.PI / 2, 120 * (1 - c * 0.4), 8 * (1 - c), 1 - c, 0, 1); lit(g, k, 0, 0, 30 * (1 - c), p.main, 1 - c); k.glow(g, 0, 0, 10 * (1 - c), p.core, 1 - c);
      g.restore(); k.spray(g, p, t, { n: 13, seed: 45, x: 10, ang, spread: 0.45, sp: [380, 950], life: [0.16, 0.36], size: [3, 6], drag: 3, grav: 0, kind: 'drop' });
    },
  });
  function wheel(g, p, t, rx, ry, a, half, n, sd, w) {
    for (let i = 0; i < n; i++) { const v = 1.9 + 1.5 * hash(i, sd), q1 = i * TAU / n + t * v + hash(i, sd + 1), span = 1.0 + 0.9 * hash(i, sd + 2), k2 = 0.7 + 0.42 * hash(i, sd + 3), y = Math.sin(q1 - span * 0.35); if (half != null && (y > 0 ? 1 : 0) !== half) continue; gust(g, p, arc(0, 0, rx * k2, ry * k2, 0, q1 - span, q1, 12), w * (0.6 + 0.7 * hash(i, sd + 4)) * (0.75 + 0.35 * y), a * (0.65 + 0.35 * y)); }
  }
  R('ar_rain_sky', {
    dur: 4, benchLen: 1.6, anchor: 'center', demo: { len: 1.2 },
    back(g, t, k, o) {
      const p = k.pal(o, 'archer'), L = o.len || 1.2, op = ease.outBack(seg(t, 0, 0.3)), out = seg(t, L, L + 0.35), a = Math.min(1, t * 7) * (1 - out); if (a <= 0) return; const z = op * (1 + 0.25 * out), rx = 158 * z, ry = 34 * z;
      g.globalCompositeOperation = 'source-over'; for (let i = 0; i < 10; i++) { const q = i * TAU / 10 + t * 0.9; k.billow(g, Math.cos(q) * rx * 0.92, Math.sin(q) * ry * 0.95 - 4, (26 + 12 * hash(i, 1)) * z, q, i % 2 ? '#1d6a5c' : '#2c8a76', 0.5 * a, i); }
      g.globalCompositeOperation = 'lighter'; g.save(); g.scale(1, 0.24); k.glow(g, 0, 0, 110 * z, p.main, 0.75 * a); k.glow(g, 0, 0, 44 * z, p.lite, 0.8 * a); g.restore();
      const gr = g.createLinearGradient(0, 0, 0, 200); gr.addColorStop(0, rgba(p.main, 0.15 * a)); gr.addColorStop(1, rgba(p.deep, 0)); g.fillStyle = gr;
      for (const w of [118, 98, 78, 58]) { g.beginPath(); g.ellipse(0, 0, w * z, w * 0.2 * z, 0, Math.PI, 0, true); g.lineTo(w * 0.8 * z - 16, 200); g.lineTo(-w * 0.8 * z - 16, 200); g.closePath(); g.fill(); }
      wheel(g, p, t * 1.4, rx, ry, a, null, 11, 11, 7.5);
    },
    draw(g, t, k, o) { if (t > (o.len || 1.2) + 0.35) return false; },
  });
  R('ar_rain_floor', {
    dur: 4, benchLen: 1.6, anchor: 'ground', demo: { len: 1.2 },
    back(g, t, k, o) { const p = k.pal(o, 'archer'), L = o.len || 1.2, out = seg(t, L, L + 0.4), a = Math.min(1, t * 5) * (1 - out); if (a <= 0) return; const z = 0.4 + 0.6 * ease.outCubic(seg(t, 0, 0.3)) + 0.2 * out; k.pool(g, 0, 2, 130 * z, p.main, 0.5 * a); wheel(g, p, t, 142 * z, 33 * z, a, 0, 9, 21, 6); k.dashRing(g, p.lite, 0, 0, 96 * z, { sq: 0.23, rot: 0, a: 0.6 * a, n: 9, w: 2.4, seed: 5 }); },
    draw(g, t, k, o) { const p = k.pal(o, 'archer'), L = o.len || 1.2; if (t > L + 0.4) return false; const out = seg(t, L, L + 0.4), a = Math.min(1, t * 5) * (1 - out), z = 0.4 + 0.6 * ease.outCubic(seg(t, 0, 0.3)) + 0.2 * out; wheel(g, p, t, 142 * z, 33 * z, a, 1, 9, 21, 6); },
  });
  R('ar_rain_hit', {
    dur: 0.5, hitAt: 0, anchor: 'center', demo: { ang: 1.4 },
    draw(g, t, k, o) {
      const p = k.pal(o, 'archer'), ang = o.ang == null ? 1.4 : o.ang, f = seg(t, 0, 0.3), e = ease.outCubic(f); g.globalCompositeOperation = 'lighter';
      const s = seg(t, 0.12, 0.42); if (s < 1) { const c = Math.cos(ang), n = Math.sin(ang); K.spike(g, p.main, c * 10, n * 10, ang + Math.PI, 66 * (1 - s * 0.5), 7 * (1 - s), 0.8 * (1 - s)); K.spike(g, p.core, c * 10, n * 10, ang + Math.PI, 54 * (1 - s * 0.5), 3 * (1 - s), 1 - s); }
      lit(g, k, 0, 0, 24 * (1 - f), p.main, 1 - f); k.glow(g, 0, 0, 8 * (1 - f), p.core, 1 - f);
      for (const d of [-1, 1]) gust(g, p, coil(d * (10 + 12 * e), -6, 20, 8, -Math.PI / 2 - d * (1.4 - 0.4 * e), -Math.PI / 2 + d * lerp(-1.4, 2.4, e), 0.8, 10), 4.6 * (1 - f), 1 - f * f, true);
      k.spray(g, p, t, { n: 5, seed: o.seed % 40, ang: -Math.PI / 2, spread: 2.2, sp: [110, 260], life: [0.14, 0.3], size: [1, 1.9], drag: 3 });
    },
  });
  R('ar_rain_ground', {
    dur: 0.5, hitAt: 0, anchor: 'ground', demo: { ang: 1.4 },
    draw(g, t, k, o) {
      const p = k.pal(o, 'archer'), ang = o.ang == null ? 1.4 : o.ang, f = seg(t, 0, 0.36), s = seg(t, 0.06, 0.4); k.ring(g, p.main, 0, 0, 4 + 30 * ease.outCubic(f), { sq: 0.27, w: 6, a: 1 - f });
      g.globalCompositeOperation = 'lighter'; if (s < 1) { K.spike(g, p.main, 0, 0, ang + Math.PI, 58 * (1 - s * 0.4), 6 * (1 - s), 0.8 * (1 - s)); K.spike(g, p.core, 0, 0, ang + Math.PI, 46 * (1 - s * 0.4), 2.4 * (1 - s), 1 - s); }
      for (let i = 0; i < 5; i++) { const q = -Math.PI / 2 + (i - 2) * 0.5, h = seg(t, 0, 0.2 + 0.08 * hash(i, 1)); if (h < 1) { const r = 6 + 24 * ease.outCubic(h); K.spike(g, i % 2 ? p.lite : p.main, Math.cos(q) * r, Math.sin(q) * r * 0.8, q, 15 * (1 - h), 4.5 * (1 - h), 1 - h); } }
    },
  });
})();

// base/skill-fx.js

window.SKILL_FX = {
  attack: {
    cues: [
      { t: 0.61, lead: 0.08, fx: 'sw_cut', at: 'foe' },
    ],
  },
  heavy: {
    cues: [
      { t: 0.3, fx: 'sw_gather', at: 'blade', follow: true, until: 0.53 },
      { t: 0.61, lead: 0.1, fx: 'sw_heavy', at: 'foe' },
    ],
  },
  miss: {
    cues: [
      { t: 0.61, lead: 0.08, fx: 'sw_cut', at: 'foe', dx: -34, o: { miss: 1 } },
    ],
  },
  foe_strike: {
    cues: [
      { t: 0.61, lead: 0.08, fx: 'sw_cut', at: 'hero', mirror: true, s: 0.92, o: { pal: 'foe' } },
    ],
  },
  combo: {
    cues: [
      { t: 0.32, lead: 0.07, fx: 'sw_combo', at: 'foe', o: { i: 0 } },
      { t: 0.52, lead: 0.07, fx: 'sw_combo', at: 'foe', o: { i: 1 } },
      { t: 0.74, lead: 0.07, fx: 'sw_combo', at: 'foe', o: { i: 2 } },
    ],
  },
  dash: {
    cues: [
      { t: 0.3, fx: 'sw_rush', at: 'heroFloor', follow: true, until: 0.465 },
      { t: 0.46, lead: 0.05, fx: 'sw_dash', at: 'foe' },
    ],
  },
  ranged: {
    cues: [
      { t: 0.08, fx: 'sw_gather', at: 'blade', follow: true, until: 0.27, s: 0.8 },
      { t: 0.52, fx: 'sw_wave_hit', at: 'foe' },
    ],
    fly: { fx: 'sw_wave' },
  },
  counter: {
    cues: [
      { t: 0.4, lead: 0.08, fx: 'sw_cut', at: 'hero', mirror: true, s: 0.9, o: { pal: 'foe', miss: 1 } },
      { t: 0.4, fx: 'sw_parry', at: 'foeBlade' },
      { t: 0.62, lead: 0.08, fx: 'sw_riposte', at: 'foe' },
    ],
  },
  crit: {
    cues: [
      { t: 0.34, fx: 'sw_focus', at: 'heroFloor', follow: true, until: 0.6 },
      { t: 0.66, lead: 0.1, fx: 'sw_crit', at: 'foe' },
    ],
  },
  launch: {
    cues: [
      { t: 0.42, lead: 0.09, fx: 'sw_rise', at: 'foe' },
      { t: 0.66, fx: 'land', at: 'foeFloor' },
      { t: 0.72, fx: 'land', at: 'foeFloor', s: 0.6 },
    ],
  },
  b_jab: {
    cues: [
      { t: 0.29, lead: 0.04, fx: 'bx_jab', at: 'fist0', follow: true, o: { pre: 1 } },
      { t: 0.29, lead: 0, from: 0.04, fx: 'bx_jab', at: 'fist0', o: {  } },
    ],
  },
  b_cross: {
    cues: [
      { t: 0.34, lead: 0.06, fx: 'bx_cross', at: 'fist1', follow: true, o: { pre: 1 } },
      { t: 0.34, lead: 0, from: 0.06, fx: 'bx_cross', at: 'fist1', o: {  } },
    ],
  },
  b_hook: {
    cues: [
      { t: 0.35, lead: 0.09, fx: 'bx_hook', at: 'fist0', follow: true, o: { pre: 1 } },
      { t: 0.35, lead: 0, from: 0.09, fx: 'bx_hook', at: 'fist0', o: {  } },
    ],
  },
  b_upper: {
    cues: [
      { t: 0.38, lead: 0.07, fx: 'bx_upper', at: 'fist0', follow: true, o: { pre: 1 } },
      { t: 0.38, lead: 0, from: 0.07, fx: 'bx_upper', at: 'fist0', o: {  } },
      { t: 0.6, lead: 0, fx: 'land', at: 'foeFloor' },
    ],
  },
  b_flurry: {
    cues: [
      { t: 0.26, lead: 0.03, fx: 'bx_flurry', at: 'fist0', follow: true, o: { pre: 1, i: 0 } },
      { t: 0.26, lead: 0, from: 0.03, fx: 'bx_flurry', at: 'fist0', o: { i: 0 } },
      { t: 0.32, lead: 0.03, fx: 'bx_flurry', at: 'fist1', follow: true, o: { pre: 1, i: 1 } },
      { t: 0.32, lead: 0, from: 0.03, fx: 'bx_flurry', at: 'fist1', o: { i: 1 } },
      { t: 0.38, lead: 0.03, fx: 'bx_flurry', at: 'fist0', follow: true, o: { pre: 1, i: 2 } },
      { t: 0.38, lead: 0, from: 0.03, fx: 'bx_flurry', at: 'fist0', o: { i: 2 } },
      { t: 0.44, lead: 0.03, fx: 'bx_flurry', at: 'fist1', follow: true, o: { pre: 1, i: 3 } },
      { t: 0.44, lead: 0, from: 0.03, fx: 'bx_flurry', at: 'fist1', o: { i: 3 } },
      { t: 0.5, lead: 0.03, fx: 'bx_flurry', at: 'fist0', follow: true, o: { pre: 1, i: 4 } },
      { t: 0.5, lead: 0, from: 0.03, fx: 'bx_flurry', at: 'fist0', o: { i: 4 } },
      { t: 0.7, lead: 0.06, fx: 'bx_finish', at: 'fist1', follow: true, o: { pre: 1 } },
      { t: 0.7, lead: 0, from: 0.06, fx: 'bx_finish', at: 'fist1', o: {  } },
    ],
  },
  b_slip: {
    cues: [
      { t: 0.4, lead: 0, fx: 'bx_slip', at: 'hero' },
      { t: 0.64, lead: 0.08, fx: 'bx_counter', at: 'fist1', follow: true, o: { pre: 1 } },
      { t: 0.64, lead: 0, from: 0.08, fx: 'bx_counter', at: 'fist1', o: {  } },
    ],
  },
  b_power: {
    cues: [
      { t: 0.3, fx: 'bx_charge', at: 'fist1', follow: true, until: 0.6 },
      { t: 0.6, lead: 0.07, fx: 'bx_power', at: 'fist1', follow: true, o: { pre: 1 } },
      { t: 0.6, lead: 0, from: 0.07, fx: 'bx_power', at: 'fist1', o: {  } },
      { t: 0.6, lead: 0.05, fx: 'bx_quake', at: 'foeFloor' },
    ],
  },
  fire: {
    cues: [
      { t: 0.18, fx: 'el_blade', at: 'blade', follow: true, until: 0.46, o: { el: 'fire' } },
      { t: 0.46, lead: 0.15, fx: 'el_fly', at: 'blade', to: 'foe', o: { el: 'fire' } },
      { t: 0.46, lead: 0.199, fx: 'fire_arc', at: 'foe', s: 1.2 },
      { t: 0.46, lead: 0, fx: 'el_fire_floor', at: 'foeFloor' },
    ],
  },
  ice: {
    cues: [
      { t: 0.18, fx: 'el_blade', at: 'blade', follow: true, until: 0.46, o: { el: 'ice' } },
      { t: 0.46, lead: 0.15, fx: 'el_fly', at: 'blade', to: 'foe', o: { el: 'ice' } },
      { t: 0.46, lead: 0.1, fx: 'el_ice', at: 'foe' },
    ],
  },
  thunder: {
    cues: [
      { t: 0.18, fx: 'el_blade', at: 'blade', follow: true, until: 0.46, o: { el: 'thunder' } },
      { t: 0.46, lead: 0.15, fx: 'el_fly', at: 'blade', to: 'foe', o: { el: 'thunder' } },
      { t: 0.46, lead: 0.1, fx: 'el_thunder', at: 'foe' },
    ],
  },
  ult_a_sword: {
    cues: [
      { t: 0.04, fx: 'ult_gather', at: 'blade', follow: true, until: 0.92 },
    ],
  },
  ult: {
    cues: [
      { t: 0.1, fx: 'sw_rush', at: 'heroFloor', follow: true, until: 0.28 },
      { t: 0.3, lead: 0.42, fx: 'ult_moon', at: 'foe' },
    ],
  },
  ult_a_mage: {
    cues: [
      { t: 0.02, fx: 'st_array', at: 'heroFloor', until: 0.9 },
      { t: 0.06, fx: 'st_book', at: 'book', follow: true, until: 0.92 },
    ],
  },
  ult_mage: {
    cues: [
      { t: 0, fx: 'st_array', at: 'heroFloor', until: 0.3 },
      { t: 0.04, fx: 'st_sky', at: 'foe', until: 0.7 },
    ],
    fly: [{ fx: 'st_comet', o: { i: 0 } }, { fx: 'st_comet', o: { i: 1 } }, { fx: 'st_comet', o: { i: 2 } }],
    boom: [{ fx: 'st_pop', o: { i: 0 } }, { fx: 'st_pop', o: { i: 1 } }, { fx: 'st_nova' }],
  },
  m_fire: {
    cues: [
      { t: 0.05, fx: 'mg_circle', at: 'heroFloor', until: 0.3, o: { el: 'fire' } },
      { t: 0.12, fx: 'sw_gather', at: 'book', follow: true, until: 0.3, s: 0.9, o: { pal: 'fire' } },
      { t: 0.3, fx: 'mg_release', at: 'book', o: { el: 'fire', ang: 0.1 } },
    ],
    fly: { fx: 'proj_trail', o: { kind: 'fireball', col: '#ff8a2a', w: 9, span: 0.19 } },
    boom: { fx: 'fire_burst', from: 0.15, s: 0.78, dy: 18, o: { clear: 1 } },
  },
  m_meteor: {
    cues: [
      { t: 0.05, fx: 'mg_circle', at: 'heroFloor', until: 0.36, o: { el: 'fire', r: 118 } },
      { t: 0.1, fx: 'sw_gather', at: 'book', follow: true, until: 0.36, s: 1.15, o: { pal: 'fire' } },
      { t: 0.12, fx: 'mg_sky', at: 'foeFloor', dx: -76, dy: -258, until: 0.495, o: { el: 'fire', r: 132, tilt: -0.26, punch: 1 } },
      { t: 0.22, fx: 'mg_mark', at: 'foeFloor', until: 0.58, o: { el: 'fire', r: 104 } },
      { t: 0.36, fx: 'mg_release', at: 'book', s: 1.25, o: { el: 'fire', ang: -0.9 } },
      { t: 0.58, fx: 'mg_crater', at: 'foeFloor' },
    ],
    fly: { fx: 'proj_trail', o: { kind: 'meteor', col: '#ff8a2a', w: 16, span: 0.25 } },
    boom: { fx: 'fire_burst', from: 0.15, s: 1.18, dy: 24, o: { clear: 1 } },
  },
  m_ice: {
    cues: [
      { t: 0.05, fx: 'mg_circle', at: 'heroFloor', until: 0.34, o: { el: 'ice' } },
      { t: 0.1, fx: 'sw_gather', at: 'book', follow: true, until: 0.28, s: 0.9, o: { pal: 'ice' } },
      { t: 0.16, fx: 'mg_mark', at: 'foeFloor', until: 0.46, o: { el: 'ice' } },
      { t: 0.28, fx: 'mg_release', at: 'book', s: 0.65, dy: -26, o: { el: 'ice', ang: 0.45 } },
      { t: 0.31, fx: 'mg_release', at: 'book', s: 0.65, dy: 0, o: { el: 'ice', ang: 0.45 } },
      { t: 0.34, fx: 'mg_release', at: 'book', s: 0.85, dy: 26, o: { el: 'ice', ang: 0.45 } },
      { t: 0.48, lead: 0.36, fx: 'ice_spike', at: 'foeFloor', s: 0.72, o: { layer: 'back' } },
    ],
    fly: i => ({ fx: 'mg_lance', o: { i } }),
    boom: i => ({ fx: 'mg_lance_hit', o: { i } }),
  },
  m_thunder: {
    cues: [
      { t: 0.05, fx: 'mg_circle', at: 'heroFloor', until: 0.4, o: { el: 'thunder' } },
      { t: 0.1, fx: 'sw_gather', at: 'book', follow: true, until: 0.38, s: 0.9, o: { pal: 'thunder' } },
      { t: 0.1, fx: 'mg_sky', at: 'foeFloor', dy: -262, until: 0.48, o: { el: 'thunder' } },
      { t: 0.4, lead: 0.42, fx: 'thunder_drop', at: 'foeFloor', s: 0.5 },
      { t: 0.4, fx: 'mg_volt', at: 'foeFloor' },
      { t: 0.48, lead: 0.2, from: 0.22, fx: 'thunder_drop', at: 'foeFloor', s: 0.7 },
      { t: 0.48, fx: 'mg_volt', at: 'foeFloor', o: { big: 1 } },
    ],
  },
  m_heal: {
    cues: [
      { t: 0.05, fx: 'mg_circle', at: 'heroFloor', until: 0.3, o: { el: 'heal' } },
      { t: 0.3, lead: 0.1, fx: 'sp_heal', at: 'heroFloor' },
    ],
  },
  m_barrier: {
    cues: [
      { t: 0.05, fx: 'mg_circle', at: 'heroFloor', until: 0.3, o: { el: 'shield' } },
    ],
  },
  m_tide: {
    cues: [
      { t: 0.05, fx: 'mg_circle', at: 'heroFloor', until: 0.28, o: { el: 'tide' } },
      { t: 0.28, lead: 0.12, fx: 'tide_wave', at: 'heroFloor' },
    ],
  },
  frozen: { fx: 'frozen', at: 'foeFloor', key: 'frozen' },
  shield_sword: { fx: 'shield_sword', at: 'owner', follow: true },
  shield_mage: { fx: 'shield_mage', at: 'owner', follow: true },
  shield_gunner: { fx: 'shield_gunner', at: 'owner', follow: true },
  tide_ally: { fx: 'tide_ally', at: 'owner', o: { after: 0.22 } },
  power_up: { fx: 'power_up', at: 'owner', follow: true, o: { wait: 1.1 } },
  a_shot: {
    cues: [
      { t: 0.38, fx: 'ar_loose', at: 'bow', to: 'foe', o: { k: 'shot' } },
    ],
    fly: { fx: 'ar_arrow', o: { k: 'shot', off: [0, 40], by: 0.36 } },
    boom: { fx: 'ar_hit', dy: 40 },
  },
  a_charge: {
    cues: [
      { t: 0.2, until: 0.66, fx: 'ar_draw', at: 'bow', to: 'foe', follow: true },
      { t: 0.66, fx: 'ar_loose_big', at: 'bow', to: 'foe' },
    ],
    fly: { fx: 'ar_drill', o: { off: [0, 36], by: 0.22 } },
    boom: { fx: 'ar_hit_charge', dy: 36 },
  },
  a_triple: {
    cues: [
      { t: 0.28, fx: 'ar_loose', at: 'bow', to: 'foe', o: { k: 'triple', i: 0 } },
      { t: 0.44, fx: 'ar_loose', at: 'bow', to: 'foe', o: { k: 'triple', i: 1 } },
      { t: 0.6, fx: 'ar_loose', at: 'bow', to: 'foe', o: { k: 'triple', i: 2 } },
    ],
    fly: [{ fx: 'ar_arrow', o: { k: 'triple', i: 0, off: [18, 24], by: 0.25 } }, { fx: 'ar_arrow', o: { k: 'triple', i: 1, off: [38, 56], by: 0.25 } }, { fx: 'ar_arrow', o: { k: 'triple', i: 2, off: [-2, 56], by: 0.25 } }],
    boom: [{ fx: 'ar_hit_triple', dx: 18, dy: 24, o: { i: 0 } }, { fx: 'ar_hit_triple', dx: 38, dy: 56, o: { i: 1 } }, { fx: 'ar_hit_triple', dx: -2, dy: 56, o: { i: 2 } }],
  },
  a_spread: {
    cues: [
      { t: 0.34, fx: 'ar_fan', at: 'bow', to: 'foe' },
    ],
    fly: [{ fx: 'ar_arrow', o: { k: 'fan', off: [6, 30], by: 0.45 } }, { fx: 'ar_arrow', o: { k: 'fan', off: [6, 18], by: 0.45 } }, { fx: 'ar_arrow', o: { k: 'fan', off: [6, -6], by: 0.45 } }, { fx: 'ar_arrow', o: { k: 'fan' } }, { fx: 'ar_arrow', o: { k: 'fan' } }],
    boom: [{ fx: 'ar_hit_spread', dx: 6, dy: 30, o: { i: 0 } }, { fx: 'ar_hit_spread', dx: 6, dy: 18, o: { i: 1 } }, { fx: 'ar_hit_spread', dx: 6, dy: -6, o: { i: 2 } }, { fx: 'ar_ground' }, { fx: 'ar_ground' }],
  },
  a_rain: {
    cues: [
      { t: 0.3, fx: 'ar_loose', at: 'bow', o: { k: 'up', ang: -1.4 } },
      { t: 0.42, until: 0.83, fx: 'ar_rain_sky', at: 'foe', dy: -204 },
      { t: 0.44, until: 0.83, fx: 'ar_rain_floor', at: 'foeFloor' },
    ],
    fly: i => i ? { fx: 'ar_drop', o: { a0: 1.44, from: 74 } } : { fx: 'ar_sky', o: { a0: -1.4 } },
    boom: i => !i ? null : i % 3 === 2 ? { fx: 'ar_rain_hit' } : { fx: 'ar_rain_ground' },
  },
  a_pierce: {
    cues: [
      { t: 0.24, until: 0.44, fx: 'ar_draw', at: 'bow', to: 'foe', follow: true, o: { k: 'pierce' } },
      { t: 0.44, fx: 'ar_loose', at: 'bow', to: 'foe', o: { k: 'pierce' } },
    ],
    fly: { fx: 'ar_lance', o: { th: 0.195, off: [0, 30], by: 0.195, line: 1 } },
    boom: { fx: 'ar_hit_pierce', dy: 30 },
  },
  g_shot: {
    cues: [
      { t: 0.36, fx: 'gn_flash', at: 'muzzle', to: 'foe', o: { k: 'shot' } },
    ],
    fly: { fx: 'gn_bullet', o: { off: [8, 40], by: 0.3 } },
    boom: { fx: 'gn_hit', dx: 8, dy: 40 },
  },
  g_burst: {
    cues: [
      { t: 0.26, fx: 'gn_flash', at: 'muzzle', to: 'foe', o: { k: 'burst', i: 0 } },
      { t: 0.42, fx: 'gn_flash', at: 'muzzle', to: 'foe', o: { k: 'burst', i: 1 } },
      { t: 0.58, fx: 'gn_flash', at: 'muzzle', to: 'foe', o: { k: 'burst', i: 2 } },
    ],
    fly: [{ fx: 'gn_bullet', o: { i: 0, off: [0, 30], by: 0.3 } }, { fx: 'gn_bullet', o: { i: 1, off: [36, 32], by: 0.3 } }, { fx: 'gn_bullet', o: { i: 2, off: [18, 62], by: 0.3 } }],
    boom: [{ fx: 'gn_hit_burst', dx: 0, dy: 30, o: { i: 0 } }, { fx: 'gn_hit_burst', dx: 36, dy: 32, o: { i: 1 } }, { fx: 'gn_hit_burst', dx: 18, dy: 62, o: { i: 2 } }],
  },
  g_buckshot: {
    cues: [
      { t: 0.34, fx: 'gn_flash', at: 'muzzle', to: 'foe', o: { k: 'buck' } },
    ],
    fly: [{ fx: 'gn_pellet', o: { off: [4, 46], by: 0.3 } }, { fx: 'gn_pellet', o: { off: [4, 40], by: 0.3 } }, { fx: 'gn_pellet', o: { off: [4, 36], by: 0.3 } }, { fx: 'gn_pellet', o: { off: [4, 32], by: 0.3 } }, { fx: 'gn_pellet', o: { off: [4, 26], by: 0.3 } }],
    boom: [{ fx: 'gn_pock', dx: 4, dy: 46 }, { fx: 'gn_pock', dx: 4, dy: 40 }, { fx: 'gn_hit_buck', dx: 4, dy: 36 }, { fx: 'gn_pock', dx: 4, dy: 32 }, { fx: 'gn_pock', dx: 4, dy: 26 }],
  },
  g_snipe: {
    cues: [
      { t: 0.12, until: 0.44, fx: 'gn_aim', at: 'muzzle', to: 'foe', follow: true, o: { dy: 50 } },
      { t: 0.44, fx: 'gn_flash', at: 'muzzle', to: 'foe', o: { k: 'snipe' } },
    ],
    fly: { fx: 'gn_beam', o: { th: 0.195, off: [0, 36], by: 0.195, line: 1 } },
    boom: { fx: 'gn_hit_snipe', dy: 36 },
  },
  g_grenade: {
    cues: [
      { t: 0.34, fx: 'gn_flash', at: 'muzzle', to: 'foe', o: { k: 'gren' } },
    ],
    fly: { fx: 'gn_shell', o: { off: [0, 34], by: 0.5, dur: 0.57 } },
    boom: { fx: 'gn_blast', dy: 34 },
  },
  g_reload: {
    cues: [
      { t: 0.34, lead: 0.66, fx: 'gn_reload', at: 'heroFloor' },
      { t: 0.34, lead: 0.42, fx: 'sp_mend', at: 'heroFloor', s: 0.88, o: { few: 1 } },
    ],
  },
  heal: {
    cues: [
      { t: 0.34, lead: 0.42, fx: 'sp_mend', at: 'heroFloor' },
    ],
  },
};
window.SKILL_FX_NAMES = ["sw_cut","sw_gather","sw_heavy","sw_combo","sw_rush","sw_dash","sw_wave_hit","sw_wave","sw_parry","sw_riposte","sw_focus","sw_crit","sw_rise","land","bx_jab","bx_cross","bx_hook","bx_upper","bx_flurry","bx_finish","bx_slip","bx_counter","bx_charge","bx_power","bx_quake","el_blade","el_fly","fire_arc","el_fire_floor","el_ice","el_thunder","ult_gather","ult_moon","st_array","st_book","st_sky","st_comet","st_pop","st_nova","mg_circle","mg_release","proj_trail","fire_burst","mg_sky","mg_mark","mg_crater","ice_spike","mg_lance","mg_lance_hit","thunder_drop","mg_volt","sp_heal","tide_wave","frozen","shield_sword","shield_mage","shield_gunner","tide_ally","power_up","ar_loose","ar_arrow","ar_hit","ar_draw","ar_loose_big","ar_drill","ar_hit_charge","ar_hit_triple","ar_fan","ar_hit_spread","ar_ground","ar_rain_sky","ar_rain_floor","ar_sky","ar_drop","ar_rain_ground","ar_rain_hit","ar_lance","ar_hit_pierce","gn_flash","gn_bullet","gn_hit","gn_hit_burst","gn_pellet","gn_pock","gn_hit_buck","gn_aim","gn_beam","gn_hit_snipe","gn_shell","gn_blast","gn_reload","sp_mend"];

// stage/pose-core.js

window.PoseCore = (function () {
  'use strict';
  let hero = null, foe = null, heroShown = null, mode = 'sword'; const boxRigUpdate = () => {}, reducedMotion = { matches: false };
  const limit = (x,min,max) => Math.max(min, Math.min(max,x));
  const ease = x => x*x*(3-2*x);
  const lerp = (a,b,k) => a+(b-a)*k;
  const FX = {
    impactT:.61,
    walkRanges:[[0,.38],[.75,1]],
    trailFrom:.535, trailTo:.77, trailSpan:.078,
  };
  function compileTrack(tr,name) {
    const keys = ((tr&&tr.keys)||[]).filter(k=>k && Number.isFinite(+k.t)).map(k=>({
      t:limit(+k.t,0,.999), lin:k.ease==='linear', x:+k.x||0, tilt:+k.tilt||0,
      bdy:+(k.body&&k.body.dy)||0, brot:+(k.body&&k.body.rot)||0,
      bsx:k.body&&k.body.sx!=null?+k.body.sx:1, bsy:k.body&&k.body.sy!=null?+k.body.sy:1,
      hdx:+(k.head&&k.head.dx)||0, hdy:+(k.head&&k.head.dy)||0, hrot:+(k.head&&k.head.rot)||0,
      f:[0,1].map(i=>{const f=(k.fists&&k.fists[i])||{};return {dx:+f.dx||0,dy:+f.dy||0,rot:+f.rot||0,s:f.s!=null?+f.s:1};})
    })).sort((a,b)=>a.t-b.t);
    if(!keys.length)throw new Error('「'+name+'」有一條沒有關鍵格');
    return keys;
  }
  function compile(m) {
    if(!Array.isArray(m.tracks)||!m.tracks.length)throw new Error('「'+m.name+'」沒有 tracks');
    return {name:m.name, len:limit(+m.len||1,.4,12), gap:m.gap!=null?+m.gap:null,
            atk:{keys:compileTrack(m.tracks[0],m.name)}, def:m.tracks[1]?{keys:compileTrack(m.tracks[1],m.name)}:null};
  }
  const NUM = ['x','tilt','bdy','brot','bsx','bsy','hdx','hdy','hrot'];
  function blend(a,b,k) {
    const o = {f:[]};
    for (const n of NUM) o[n]=lerp(a[n],b[n],k);
    for (let i=0;i<2;i++) o.f.push({dx:lerp(a.f[i].dx,b.f[i].dx,k),dy:lerp(a.f[i].dy,b.f[i].dy,k),rot:lerp(a.f[i].rot,b.f[i].rot,k),s:lerp(a.f[i].s,b.f[i].s,k)});
    return o;
  }
  function sample(track,u) {
    if(!track) return STAND;
    const ks = track.keys;
    if (u<=ks[0].t) return blend(ks[0],ks[0],0);
    if (u>=ks[ks.length-1].t) return blend(ks[ks.length-1],ks[ks.length-1],0);
    let i=1; while(i<ks.length-1 && u>ks[i].t)i++;
    { const r=limit((u-ks[i-1].t)/(ks[i].t-ks[i-1].t),0,1); return blend(ks[i-1],ks[i],ks[i].lin?r:ease(r)); }
  }
  const STAND = {x:0,tilt:0,bdy:0,brot:0,bsx:1,bsy:1,hdx:0,hdy:0,hrot:0,f:[{dx:0,dy:0,rot:0,s:1},{dx:0,dy:0,rot:0,s:1}]};
  function place(actor,p,walkPhase=-1,noRig=false,approach=null) {
    if(actor===hero) heroShown=p;
    const frame = walkPhase<0 ? -1 : Math.floor(walkPhase*actor.walkFrames.length)%actor.walkFrames.length;
    if(frame!==actor.walkFrame) {
      const body = frame<0 ? actor.restBody : actor.walkFrames[frame].cloneNode(true);
      actor.body.replaceWith(body); actor.body = body; actor.walkFrame = frame;
    }
    const dir = actor.dir;
    const opp = actor.team==='ally' ? foe : hero;
    const distScale = (Math.abs(p.x) > 4 && opp) ? Math.max(0.75, Math.min(1.85, (Math.abs(opp.homeX - actor.homeX) - 115) / (415 * actor.scale))) : 1;
    let px = actor.x + dir*p.x*actor.scale*distScale;
    const laneFrac = (Math.abs(p.x) > 4 && opp) ? Math.min(1, Math.abs(p.x) / 360) : 0;
    let py = actor.homeY + (opp ? (opp.homeY - actor.homeY) * laneFrac : 0);
    if(approach){
      px+=(approach.x-px)*approach.w;
      py+=(approach.y-py)*approach.w;
    }
    actor.curX = px; actor.curY = py;
    actor.motion.setAttribute('transform',`translate(${px.toFixed(1)} ${py.toFixed(1)}) rotate(${-dir*p.tilt})`);
    actor.wrap.setAttribute('transform',`translate(0 ${p.bdy}) translate(198 337.6) rotate(${p.brot}) scale(${p.bsx} ${p.bsy}) translate(-198 -337.6)`);
    actor.headEls.forEach((el,i)=>el.setAttribute('transform',`translate(${p.hdx} ${p.hdy}) rotate(${p.hrot} 198.7 270) ${actor.headBase[i]}`));
    const f0=p.f[0], f1=p.f[1];
    actor.handRig.setAttribute('transform',`translate(${f0.dx-8} ${f0.dy}) rotate(${f0.rot} ${actor.grip.x} ${actor.grip.y})`);
    if(actor.farFist){
      const cx=actor.farBox.x+actor.farBox.width/2, cy=actor.farBox.y+actor.farBox.height/2;
      actor.farFist.setAttribute('transform',`translate(${f1.dx} ${f1.dy}) rotate(${f1.rot} ${cx} ${cy})`);
    }
    if(!noRig && actor.boxRig?.on) boxRigUpdate(actor);
    actor.shadow.setAttribute('cx',px.toFixed(1));
    actor.shadow.setAttribute('cy',(py+6).toFixed(1));
    actor.shadow.setAttribute('rx',(52*actor.depth+Math.min(12,Math.abs(p.tilt)/4)+(actor===hero&&mode==='boxer'?Math.max(-7,p.bdy*.7):0)).toFixed(1));
    if(actor.selRing){ actor.selRing.setAttribute('cx',px.toFixed(1)); actor.selRing.setAttribute('cy',(py+4).toFixed(1)); }
  }
  function walkPhase(c,u) {
    if(reducedMotion.matches) return -1;
    const inRange = FX.walkRanges.some(([a,b])=>u>a&&u<b);
    if(!inRange) return -1;
    const stride = Math.max(30,sample(c.atk,FX.walkRanges[0][1]).x/2);
    return sample(c.atk,u).x/stride;
  }
  const pair = (a, b) => { hero = a.team === 'ally' ? a : b; foe = a.team === 'ally' ? b : a; };
  return { compile, sample, blend, ease, limit, lerp, STAND, FX, place, walkPhase, pair };
})();

// stage/motions.js
window.BATTLE_MOTIONS={"format":"mochi-ai-motions","version":2,"motions":[{"name":"斬擊・命中","people":2,"len":1.72,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0},{"t":0.38,"x":296.4,"head":{"rot":-2}},{"t":0.48,"x":308.1,"body":{"rot":7},"head":{"rot":6},"fists":[{"dx":19,"dy":-35,"rot":95},{"dx":14,"dy":-20,"rot":40}]},{"t":0.52,"x":343.2,"body":{"rot":-5},"head":{"rot":4},"fists":[{"dx":12,"dy":-41,"rot":88},{"dx":8,"dy":-22,"rot":32}]},{"t":0.61,"x":390,"body":{"rot":-10},"head":{"rot":-3},"fists":[{"dx":-20,"dy":-40,"rot":-36},{"dx":-26,"dy":-18,"rot":-30}]},{"t":0.69,"x":397.8,"body":{"rot":-15},"head":{"rot":-6},"fists":[{"dx":-26,"dy":0,"rot":-91},{"dx":-30,"dy":-8,"rot":-40}]},{"t":0.75,"x":366.6,"body":{"rot":-3}},{"t":0.98}]},{"face":"left","keys":[{"t":0.61},{"t":0.7698837209302325,"x":-48,"body":{"dy":-10,"rot":14},"head":{"rot":12},"fists":[{"dx":10,"dy":0,"rot":18},{"dx":14,"dy":-6,"rot":10}]},{"t":0.8818023255813954,"x":-14,"body":{"dy":-2,"rot":4},"head":{"rot":3}},{"t":0.999}]}]},{"name":"斬擊・命中倒地","people":2,"len":1.72,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0},{"t":0.38,"x":296.4,"head":{"rot":-2}},{"t":0.48,"x":308.1,"body":{"rot":7},"head":{"rot":6},"fists":[{"dx":19,"dy":-35,"rot":95},{"dx":14,"dy":-20,"rot":40}]},{"t":0.52,"x":343.2,"body":{"rot":-5},"head":{"rot":4},"fists":[{"dx":12,"dy":-41,"rot":88},{"dx":8,"dy":-22,"rot":32}]},{"t":0.61,"x":390,"body":{"rot":-10},"head":{"rot":-3},"fists":[{"dx":-20,"dy":-40,"rot":-36},{"dx":-26,"dy":-18,"rot":-30}]},{"t":0.69,"x":397.8,"body":{"rot":-15},"head":{"rot":-6},"fists":[{"dx":-26,"dy":0,"rot":-91},{"dx":-30,"dy":-8,"rot":-40}]},{"t":0.75,"x":366.6,"body":{"rot":-3}},{"t":0.98}]},{"face":"left","keys":[{"t":0.61},{"t":0.8018604651162791,"x":-40,"head":{"rot":0},"fists":[{"dx":10,"dy":0,"rot":12},{}]},{"t":0.999,"x":-50,"tilt":72,"fists":[{"dx":10,"dy":0,"rot":12},{}]}]}]},{"name":"斬擊・揮空","people":2,"len":1.72,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0},{"t":0.38,"x":296.4,"head":{"rot":-2}},{"t":0.48,"x":308.1,"body":{"rot":7},"head":{"rot":6},"fists":[{"dx":19,"dy":-35,"rot":95},{"dx":14,"dy":-20,"rot":40}]},{"t":0.52,"x":343.2,"body":{"rot":-5},"head":{"rot":4},"fists":[{"dx":12,"dy":-41,"rot":88},{"dx":8,"dy":-22,"rot":32}]},{"t":0.61,"x":390,"body":{"rot":-10},"head":{"rot":-3},"fists":[{"dx":-20,"dy":-40,"rot":-36},{"dx":-26,"dy":-18,"rot":-30}]},{"t":0.69,"x":397.8,"body":{"rot":-15},"head":{"rot":-6},"fists":[{"dx":-26,"dy":0,"rot":-91},{"dx":-30,"dy":-8,"rot":-40}]},{"t":0.75,"x":366.6,"body":{"rot":-3}},{"t":0.98}]},{"face":"left","keys":[{"t":0.53},{"t":0.68,"x":-62,"body":{"dy":-12,"rot":18},"head":{"rot":6},"fists":[{"dx":8,"dy":0,"rot":10},{}]},{"t":0.89,"x":-40,"body":{"dy":-4,"rot":8}},{"t":0.999}]}]},{"name":"重劈・命中","people":2,"len":2,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0},{"t":0.38,"x":273,"head":{"rot":-2}},{"t":0.46,"x":280.8,"body":{"dy":10,"rot":13},"head":{"rot":10},"fists":[{"dx":30,"dy":-52,"rot":128},{"dx":22,"dy":-34,"rot":70}]},{"t":0.53,"x":319.8,"body":{"dy":12,"rot":15},"head":{"rot":12},"fists":[{"dx":34,"dy":-58,"rot":138},{"dx":26,"dy":-36,"rot":76}]},{"t":0.61,"x":390,"body":{"dy":2,"rot":-14},"head":{"rot":-5},"fists":[{"dx":-22,"dy":-60,"rot":-40},{"dx":-30,"dy":-18,"rot":-34}]},{"t":0.7,"x":413.4,"body":{"dy":6,"rot":-22},"head":{"rot":-9},"fists":[{"dx":-30,"dy":6,"rot":-104},{"dx":-34,"dy":-4,"rot":-48}]},{"t":0.78,"x":374.4,"body":{"rot":-6}},{"t":0.98}]},{"face":"left","keys":[{"t":0.61},{"t":0.7475,"x":-48,"body":{"dy":-10,"rot":14},"head":{"rot":12},"fists":[{"dx":10,"dy":0,"rot":18},{"dx":14,"dy":-6,"rot":10}]},{"t":0.84375,"x":-14,"body":{"dy":-2,"rot":4},"head":{"rot":3}},{"t":0.999}]}]},{"name":"重劈・命中倒地","people":2,"len":2,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0},{"t":0.38,"x":273,"head":{"rot":-2}},{"t":0.46,"x":280.8,"body":{"dy":10,"rot":13},"head":{"rot":10},"fists":[{"dx":30,"dy":-52,"rot":128},{"dx":22,"dy":-34,"rot":70}]},{"t":0.53,"x":319.8,"body":{"dy":12,"rot":15},"head":{"rot":12},"fists":[{"dx":34,"dy":-58,"rot":138},{"dx":26,"dy":-36,"rot":76}]},{"t":0.61,"x":390,"body":{"dy":2,"rot":-14},"head":{"rot":-5},"fists":[{"dx":-22,"dy":-60,"rot":-40},{"dx":-30,"dy":-18,"rot":-34}]},{"t":0.7,"x":413.4,"body":{"dy":6,"rot":-22},"head":{"rot":-9},"fists":[{"dx":-30,"dy":6,"rot":-104},{"dx":-34,"dy":-4,"rot":-48}]},{"t":0.78,"x":374.4,"body":{"rot":-6}},{"t":0.98}]},{"face":"left","keys":[{"t":0.61},{"t":0.775,"x":-40,"head":{"rot":0},"fists":[{"dx":10,"dy":0,"rot":12},{}]},{"t":0.999,"x":-50,"tilt":72,"fists":[{"dx":10,"dy":0,"rot":12},{}]}]}]},{"name":"連擊","people":2,"len":2.8,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0},{"t":0.16,"x":273,"head":{"rot":-2}},{"t":0.22,"x":288.6,"body":{"rot":7},"head":{"rot":6},"fists":[{"dx":19,"dy":-35,"rot":95},{"dx":14,"dy":-20,"rot":40}]},{"t":0.32,"x":382.2,"body":{"rot":-10},"head":{"rot":-3},"fists":[{"dx":-20,"dy":-40,"rot":-36},{"dx":-26,"dy":-18,"rot":-30}]},{"t":0.37,"x":390,"body":{"rot":-15},"head":{"rot":-6},"fists":[{"dx":-26,"dy":0,"rot":-91},{"dx":-30,"dy":-8,"rot":-40}]},{"t":0.43,"x":374.4,"body":{"rot":7},"head":{"rot":5},"fists":[{"dx":19,"dy":-35,"rot":95},{"dx":14,"dy":-20,"rot":40}]},{"t":0.52,"x":390,"body":{"rot":-10},"head":{"rot":-3},"fists":[{"dx":-20,"dy":-40,"rot":-36},{"dx":-26,"dy":-18,"rot":-30}]},{"t":0.57,"x":393.9,"body":{"rot":-15},"head":{"rot":-6},"fists":[{"dx":-26,"dy":0,"rot":-91},{"dx":-30,"dy":-8,"rot":-40}]},{"t":0.65,"x":370.5,"body":{"dy":10,"rot":13},"head":{"rot":10},"fists":[{"dx":30,"dy":-52,"rot":128},{"dx":22,"dy":-34,"rot":70}]},{"t":0.74,"x":405.6,"body":{"dy":2,"rot":-14},"head":{"rot":-5},"fists":[{"dx":-22,"dy":-60,"rot":-40},{"dx":-30,"dy":-18,"rot":-34}]},{"t":0.82,"x":413.4,"body":{"dy":6,"rot":-22},"head":{"rot":-9},"fists":[{"dx":-30,"dy":6,"rot":-104},{"dx":-34,"dy":-4,"rot":-48}]},{"t":0.88,"x":351,"body":{"rot":-6}},{"t":0.99}]},{"face":"left","keys":[{"t":0.32},{"t":0.37,"x":-22,"body":{"dy":-4,"rot":8},"head":{"rot":8},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.44,"x":-10,"body":{"rot":3}},{"t":0.52,"x":-10,"body":{"rot":3}},{"t":0.57,"x":-30,"body":{"dy":-4,"rot":12},"head":{"rot":10},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.66,"x":-22,"body":{"rot":6}},{"t":0.74,"x":-22,"body":{"rot":6}},{"t":0.82,"x":-64,"body":{"dy":-12,"rot":18},"head":{"rot":14},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.91,"x":-16,"body":{"rot":4}},{"t":0.999}]}]},{"name":"突進斬","people":2,"len":2.2,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0},{"t":0.14,"x":-70,"body":{"dy":8,"rot":12},"head":{"rot":4},"fists":[{"dx":19,"dy":-35,"rot":95},{"dx":14,"dy":-20,"rot":40}]},{"t":0.3,"x":-82,"body":{"dy":14,"rot":16},"head":{"rot":6},"fists":[{"dx":30,"dy":-52,"rot":128},{"dx":22,"dy":-34,"rot":70}]},{"t":0.46,"x":390,"body":{"dy":4,"rot":-14},"head":{"rot":-4},"fists":[{"dx":-20,"dy":-40,"rot":-36},{"dx":-26,"dy":-18,"rot":-30}],"ease":"linear"},{"t":0.52,"x":413.4,"body":{"rot":-20},"head":{"rot":-7},"fists":[{"dx":-26,"dy":0,"rot":-91},{"dx":-30,"dy":-8,"rot":-40}]},{"t":0.62,"x":382.2,"body":{"rot":-4}},{"t":0.72,"x":351},{"t":0.99}]},{"face":"left","keys":[{"t":0.46},{"t":0.54,"x":-72,"body":{"dy":-10,"rot":16},"head":{"rot":12},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.66,"x":-14,"body":{"rot":4}},{"t":0.999}]}]},{"name":"遠程技","people":2,"len":2.2,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0},{"t":0.12,"x":0,"body":{"dy":4,"rot":7},"head":{"rot":-2},"fists":[{"dx":19,"dy":-35,"rot":95},{"dx":14,"dy":-20,"rot":40}]},{"t":0.22,"body":{"dy":6,"rot":11},"head":{"rot":-4},"fists":[{"dx":30,"dy":-52,"rot":128},{"dx":22,"dy":-34,"rot":70}]},{"t":0.3,"body":{"dy":0,"rot":-12},"head":{"rot":2},"fists":[{"dx":-28,"dy":-30,"rot":-50},{"dx":-26,"dy":-18,"rot":-30}]},{"t":0.42,"body":{"rot":-8},"fists":[{"dx":-28,"dy":-30,"rot":-50},{"dx":-26,"dy":-18,"rot":-30}]},{"t":0.62,"body":{"rot":-2}},{"t":0.8}]},{"face":"left","keys":[{"t":0.52},{"t":0.58,"x":-44,"body":{"dy":-6,"rot":12},"head":{"rot":10},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.72,"x":-14,"body":{"rot":4}},{"t":0.999}]}]},{"name":"格擋反擊","people":2,"len":3,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0},{"t":0.3,"body":{"dy":4,"rot":6},"head":{"rot":-2}},{"t":0.37,"body":{"dy":6,"rot":2},"head":{"rot":-2},"fists":[{"dx":-14,"dy":-30,"rot":35},{"dx":-12,"dy":-22,"rot":10}]},{"t":0.4,"x":-18,"body":{"dy":4,"rot":9},"head":{"rot":4},"fists":[{"dx":-14,"dy":-30,"rot":35},{"dx":-12,"dy":-22,"rot":10}]},{"t":0.46,"x":0,"body":{"dy":2,"rot":2},"fists":[{"dx":-14,"dy":-30,"rot":35},{"dx":-12,"dy":-22,"rot":10}]},{"t":0.52,"x":20,"body":{"rot":7},"head":{"rot":5},"fists":[{"dx":19,"dy":-35,"rot":95},{"dx":14,"dy":-20,"rot":40}]},{"t":0.62,"x":45,"body":{"rot":-10},"head":{"rot":-3},"fists":[{"dx":-20,"dy":-40,"rot":-36},{"dx":-26,"dy":-18,"rot":-30}]},{"t":0.68,"x":52,"body":{"rot":-15},"head":{"rot":-6},"fists":[{"dx":-26,"dy":0,"rot":-91},{"dx":-30,"dy":-8,"rot":-40}]},{"t":0.76,"x":45,"body":{"rot":-3}},{"t":0.82,"x":40},{"t":0.99}]},{"face":"left","keys":[{"t":0},{"t":0.22,"x":296.4,"head":{"rot":-2}},{"t":0.3,"x":308.1,"body":{"rot":7},"head":{"rot":6},"fists":[{"dx":19,"dy":-35,"rot":95},{"dx":14,"dy":-20,"rot":40}]},{"t":0.34,"x":343.2,"body":{"rot":-5},"head":{"rot":4},"fists":[{"dx":12,"dy":-41,"rot":88},{"dx":8,"dy":-22,"rot":32}]},{"t":0.4,"x":374.4,"body":{"rot":-10},"head":{"rot":-3},"fists":[{"dx":-20,"dy":-40,"rot":-36},{"dx":-26,"dy":-18,"rot":-30}]},{"t":0.46,"x":335.4,"body":{"dy":-6,"rot":14},"head":{"rot":10},"fists":[{"dx":20,"dy":-30,"rot":70},{"dx":14,"dy":-14,"rot":30}]},{"t":0.56,"x":335.4,"body":{"rot":8},"head":{"rot":6},"fists":[{"dx":24,"dy":-34,"rot":80},{"dx":16,"dy":-16,"rot":34}]},{"t":0.62,"x":335.4,"body":{"rot":7},"head":{"rot":6},"fists":[{"dx":24,"dy":-34,"rot":80},{"dx":16,"dy":-16,"rot":34}]},{"t":0.7,"x":265.4,"body":{"dy":-10,"rot":16},"head":{"rot":12},"fists":[{"dx":10,"dy":0,"rot":18},{"dx":14,"dy":-6,"rot":10}]},{"t":0.78,"x":255.4,"body":{"rot":8},"head":{"rot":6}},{"t":0.99}]}]},{"name":"暴擊","people":2,"len":2.6,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0},{"t":0.3,"x":273,"head":{"rot":-2}},{"t":0.44,"x":280.8,"body":{"dy":10,"rot":13},"head":{"rot":10},"fists":[{"dx":30,"dy":-52,"rot":128},{"dx":22,"dy":-34,"rot":70}]},{"t":0.56,"x":288.6,"body":{"dy":14,"rot":16},"head":{"rot":12},"fists":[{"dx":34,"dy":-60,"rot":142},{"dx":26,"dy":-38,"rot":80}]},{"t":0.66,"x":397.8,"body":{"dy":2,"rot":-16},"head":{"rot":-6},"fists":[{"dx":-24,"dy":-62,"rot":-42},{"dx":-32,"dy":-18,"rot":-36}]},{"t":0.75,"x":421.2,"body":{"dy":6,"rot":-24},"head":{"rot":-10},"fists":[{"dx":-32,"dy":6,"rot":-106},{"dx":-36,"dy":-4,"rot":-50}]},{"t":0.84,"x":374.4,"body":{"rot":-6}},{"t":0.99}]},{"face":"left","keys":[{"t":0.66},{"t":0.74,"x":-112,"body":{"dy":-18,"rot":26},"head":{"rot":20},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.86,"x":-60,"body":{"rot":14}},{"t":0.94,"x":-20,"body":{"rot":4}},{"t":0.999}]}]},{"name":"擊飛","people":2,"len":3.6,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0},{"t":0.2,"x":273,"head":{"rot":-2}},{"t":0.3,"x":312,"body":{"dy":12,"rot":14},"head":{"rot":8},"fists":[{"dx":26,"dy":12,"rot":-104},{"dx":20,"dy":-8,"rot":-48}]},{"t":0.42,"x":390,"body":{"dy":0,"rot":-16},"head":{"rot":-8},"fists":[{"dx":-24,"dy":-58,"rot":12},{"dx":-30,"dy":-30,"rot":-20}]},{"t":0.5,"x":405.6,"body":{"rot":-20},"head":{"rot":-6},"fists":[{"dx":-18,"dy":-76,"rot":60},{"dx":-30,"dy":-30,"rot":-30}]},{"t":0.6,"x":382.2,"body":{"rot":-6}},{"t":0.7,"x":351},{"t":0.99}]},{"face":"left","keys":[{"t":0.42},{"t":0.46,"x":-17.6,"body":{"dy":-49.6,"rot":14.9},"head":{"rot":14},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"tilt":1.6,"ease":"linear"},{"t":0.48,"x":-23.3,"body":{"dy":-89.3,"rot":15.8},"head":{"rot":14},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"tilt":4.7,"ease":"linear"},{"t":0.5,"x":-28.9,"body":{"dy":-119,"rot":16.7},"head":{"rot":14},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"tilt":9,"ease":"linear"},{"t":0.52,"x":-34.5,"body":{"dy":-138.8,"rot":17.6},"head":{"rot":14},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"tilt":14.3,"ease":"linear"},{"t":0.54,"x":-40.2,"body":{"dy":-148.8,"rot":18.5},"head":{"rot":14},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"tilt":20.4,"ease":"linear"},{"t":0.56,"x":-45.8,"body":{"dy":-148.8,"rot":19.5},"head":{"rot":14},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"tilt":27.3,"ease":"linear"},{"t":0.58,"x":-51.5,"body":{"dy":-138.8,"rot":20.4},"head":{"rot":14},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"tilt":34.9,"ease":"linear"},{"t":0.6,"x":-57.1,"body":{"dy":-119,"rot":21.3},"head":{"rot":14},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"tilt":43.3,"ease":"linear"},{"t":0.62,"x":-62.7,"body":{"dy":-89.3,"rot":22.2},"head":{"rot":14},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"tilt":52.2,"ease":"linear"},{"t":0.64,"x":-68.4,"body":{"dy":-49.6,"rot":23.1},"head":{"rot":14},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"tilt":61.8,"ease":"linear"},{"t":0.66,"x":-74,"body":{"dy":0,"rot":24},"head":{"rot":14},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"tilt":72,"ease":"linear"},{"t":0.675,"x":-76,"body":{"dy":-17},"tilt":66,"fists":[{"dx":10,"dy":0,"rot":12},{}],"ease":"linear"},{"t":0.69,"x":-78,"body":{"dy":-26},"tilt":62,"fists":[{"dx":10,"dy":0,"rot":12},{}],"ease":"linear"},{"t":0.705,"x":-80,"body":{"dy":-17},"tilt":66,"fists":[{"dx":10,"dy":0,"rot":12},{}],"ease":"linear"},{"t":0.72,"x":-82,"body":{"dy":0},"tilt":70,"fists":[{"dx":10,"dy":0,"rot":12},{}],"ease":"linear"},{"t":0.84,"x":-82,"tilt":70,"fists":[{"dx":10,"dy":0,"rot":12},{}]},{"t":0.88,"x":-70,"body":{"rot":6}},{"t":0.995,"x":0,"ease":"linear"}]}]},{"name":"屬性・火","people":2,"len":3,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0},{"t":0.1,"body":{"dy":4,"rot":6},"fists":[{"dx":10,"dy":-30,"rot":60},{"dx":8,"dy":-18,"rot":24}]},{"t":0.24,"body":{"dy":0,"rot":8},"head":{"rot":-6},"fists":[{"dx":0,"dy":-70,"rot":43},{"dx":6,"dy":-40,"rot":20}]},{"t":0.36,"body":{"dy":-4,"rot":8},"head":{"rot":-6},"fists":[{"dx":0,"dy":-74,"rot":43},{"dx":6,"dy":-42,"rot":20}]},{"t":0.46,"body":{"dy":0,"rot":-12},"head":{"rot":2},"fists":[{"dx":-28,"dy":-34,"rot":-45},{"dx":-26,"dy":-20,"rot":-30}]},{"t":0.62,"body":{"rot":-8},"fists":[{"dx":-28,"dy":-34,"rot":-45},{"dx":-26,"dy":-20,"rot":-30}]},{"t":0.76,"body":{"rot":-2}},{"t":0.99}]},{"face":"left","keys":[{"t":0.46},{"t":0.52,"x":-34,"body":{"dy":-6,"rot":12},"head":{"rot":10},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.62,"x":-26,"body":{"rot":8},"head":{"rot":6}},{"t":0.72,"x":-14,"body":{"rot":5}},{"t":0.8,"x":-14},{"t":0.999}]}]},{"name":"屬性・冰","people":2,"len":3,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0},{"t":0.1,"body":{"dy":4,"rot":6},"fists":[{"dx":10,"dy":-30,"rot":60},{"dx":8,"dy":-18,"rot":24}]},{"t":0.24,"body":{"dy":0,"rot":8},"head":{"rot":-6},"fists":[{"dx":0,"dy":-70,"rot":43},{"dx":6,"dy":-40,"rot":20}]},{"t":0.36,"body":{"dy":-4,"rot":8},"head":{"rot":-6},"fists":[{"dx":0,"dy":-74,"rot":43},{"dx":6,"dy":-42,"rot":20}]},{"t":0.46,"body":{"dy":0,"rot":-12},"head":{"rot":2},"fists":[{"dx":-28,"dy":-34,"rot":-45},{"dx":-26,"dy":-20,"rot":-30}]},{"t":0.62,"body":{"rot":-8},"fists":[{"dx":-28,"dy":-34,"rot":-45},{"dx":-26,"dy":-20,"rot":-30}]},{"t":0.76,"body":{"rot":-2}},{"t":0.99}]},{"face":"left","keys":[{"t":0.46},{"t":0.5,"x":-26,"body":{"dy":-2,"rot":10},"head":{"rot":8},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.8,"x":-26,"body":{"dy":-2,"rot":10},"head":{"rot":8},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.84,"x":-30,"body":{"dy":-6,"rot":13},"head":{"rot":10},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.9,"x":-12,"body":{"rot":4}},{"t":0.999}]}]},{"name":"屬性・雷","people":2,"len":3,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0},{"t":0.1,"body":{"dy":4,"rot":6},"fists":[{"dx":10,"dy":-30,"rot":60},{"dx":8,"dy":-18,"rot":24}]},{"t":0.24,"body":{"dy":0,"rot":8},"head":{"rot":-6},"fists":[{"dx":0,"dy":-70,"rot":43},{"dx":6,"dy":-40,"rot":20}]},{"t":0.36,"body":{"dy":-4,"rot":8},"head":{"rot":-6},"fists":[{"dx":0,"dy":-74,"rot":43},{"dx":6,"dy":-42,"rot":20}]},{"t":0.46,"body":{"dy":0,"rot":-12},"head":{"rot":2},"fists":[{"dx":-28,"dy":-34,"rot":-45},{"dx":-26,"dy":-20,"rot":-30}]},{"t":0.62,"body":{"rot":-8},"fists":[{"dx":-28,"dy":-34,"rot":-45},{"dx":-26,"dy":-20,"rot":-30}]},{"t":0.76,"body":{"rot":-2}},{"t":0.99}]},{"face":"left","keys":[{"t":0.46},{"t":0.47,"x":-5,"body":{"dy":-3,"rot":15},"head":{"rot":2},"fists":[{"dx":14,"dy":0,"rot":20},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.482,"x":-23,"body":{"dy":-3,"rot":1},"head":{"rot":14},"fists":[{"dx":6,"dy":0,"rot":8},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.494,"x":-5,"body":{"dy":-3,"rot":15},"head":{"rot":2},"fists":[{"dx":14,"dy":0,"rot":20},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.506,"x":-23,"body":{"dy":-3,"rot":1},"head":{"rot":14},"fists":[{"dx":6,"dy":0,"rot":8},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.518,"x":-5,"body":{"dy":-3,"rot":15},"head":{"rot":2},"fists":[{"dx":14,"dy":0,"rot":20},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.53,"x":-23,"body":{"dy":-3,"rot":1},"head":{"rot":14},"fists":[{"dx":6,"dy":0,"rot":8},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.542,"x":-5,"body":{"dy":-3,"rot":15},"head":{"rot":2},"fists":[{"dx":14,"dy":0,"rot":20},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.554,"x":-23,"body":{"dy":-3,"rot":1},"head":{"rot":14},"fists":[{"dx":6,"dy":0,"rot":8},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.566,"x":-5,"body":{"dy":-3,"rot":15},"head":{"rot":2},"fists":[{"dx":14,"dy":0,"rot":20},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.578,"x":-23,"body":{"dy":-3,"rot":1},"head":{"rot":14},"fists":[{"dx":6,"dy":0,"rot":8},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.59,"x":-5,"body":{"dy":-3,"rot":15},"head":{"rot":2},"fists":[{"dx":14,"dy":0,"rot":20},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.66,"x":-18,"body":{"rot":6}},{"t":0.76,"x":-8,"body":{"rot":2}},{"t":0.999}]}]},{"name":"補血・護盾","people":2,"len":2.4,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0},{"t":0.12,"body":{"dy":2,"rot":4},"fists":[{"dx":10,"dy":-30,"rot":60},{"dx":8,"dy":-18,"rot":24}]},{"t":0.26,"body":{"dy":-2,"rot":6},"head":{"rot":-6},"fists":[{"dx":0,"dy":-70,"rot":43},{"dx":6,"dy":-40,"rot":20}]},{"t":0.5,"body":{"dy":-6,"rot":6},"head":{"rot":-8},"fists":[{"dx":0,"dy":-74,"rot":43},{"dx":6,"dy":-42,"rot":20}]},{"t":0.64,"body":{"dy":0,"rot":0},"head":{"rot":0},"fists":[{"dx":-6,"dy":-40,"rot":10},{"dx":-4,"dy":-22,"rot":6}]},{"t":0.82},{"t":0.99}]},{"face":"left","keys":[{"t":0},{"t":0.999}]}]},{"name":"射擊・普通","people":2,"len":2.2,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0},{"t":0.1,"x":-8,"body":{"dy":2,"rot":3},"head":{"rot":-2},"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":-6,"dy":-40,"rot":0}]},{"t":0.14,"x":-8,"body":{"dy":2,"rot":3},"head":{"rot":-2},"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":-6,"dy":-40,"rot":0}]},{"t":0.34,"x":-14,"body":{"dy":3,"rot":6},"head":{"rot":-4},"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":40,"dy":-42,"rot":0}]},{"t":0.38,"x":-18,"body":{"rot":1},"head":{"rot":-1},"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":-6,"dy":-40,"rot":0}],"ease":"linear"},{"t":0.52,"x":-18,"body":{"rot":0},"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":-6,"dy":-40,"rot":0}]},{"t":0.66,"x":-8,"fists":[{"dx":-10,"dy":-20,"rot":0},{"dx":0,"dy":-10,"rot":0}]},{"t":0.84},{"t":0.99}]},{"face":"left","keys":[{"t":0.56},{"t":0.62,"x":-34,"body":{"dy":-6,"rot":12},"head":{"rot":10},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.74,"x":-12,"body":{"rot":4}},{"t":0.999}]}]},{"name":"射擊・蓄力","people":2,"len":3,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0},{"t":0.1,"x":-10,"body":{"dy":2,"rot":3},"head":{"rot":-2},"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":-6,"dy":-40,"rot":0}]},{"t":0.14,"x":-10,"body":{"dy":2,"rot":3},"head":{"rot":-2},"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":-6,"dy":-40,"rot":0}]},{"t":0.6,"x":-22,"body":{"dy":7,"rot":9},"head":{"rot":-6},"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":40,"dy":-42,"rot":0}]},{"t":0.66,"x":-34,"body":{"rot":1},"head":{"rot":-1},"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":-6,"dy":-40,"rot":0}],"ease":"linear"},{"t":0.8,"x":-34,"body":{"rot":0},"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":-6,"dy":-40,"rot":0}]},{"t":0.92,"x":-14,"fists":[{"dx":-10,"dy":-20,"rot":0},{"dx":0,"dy":-10,"rot":0}]},{"t":0.99}]},{"face":"left","keys":[{"t":0.74},{"t":0.8,"x":-92,"body":{"dy":-16,"rot":24},"head":{"rot":18},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.9,"x":-52,"body":{"rot":12}},{"t":0.97,"x":-14,"body":{"rot":4}},{"t":0.999}]}]},{"name":"射擊・三連","people":2,"len":2.6,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0},{"t":0.08,"x":-6,"body":{"dy":2,"rot":3},"head":{"rot":-2},"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":-6,"dy":-40,"rot":0}]},{"t":0.14,"x":-6,"body":{"rot":3},"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":-6,"dy":-40,"rot":0}]},{"t":0.23000000000000004,"x":-6,"body":{"dy":3,"rot":6},"head":{"rot":-4},"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":40,"dy":-42,"rot":0}]},{"t":0.28,"x":-14,"body":{"rot":1},"head":{"rot":-1},"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":-6,"dy":-40,"rot":0}],"ease":"linear"},{"t":0.31000000000000005,"x":-14,"body":{"rot":0},"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":-6,"dy":-40,"rot":0}]},{"t":0.39,"x":-14,"body":{"dy":3,"rot":6},"head":{"rot":-4},"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":40,"dy":-42,"rot":0}]},{"t":0.44,"x":-22,"body":{"rot":1},"head":{"rot":-1},"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":-6,"dy":-40,"rot":0}],"ease":"linear"},{"t":0.47,"x":-22,"body":{"rot":0},"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":-6,"dy":-40,"rot":0}]},{"t":0.5499999999999999,"x":-22,"body":{"dy":3,"rot":6},"head":{"rot":-4},"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":40,"dy":-42,"rot":0}]},{"t":0.6,"x":-30,"body":{"rot":1},"head":{"rot":-1},"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":-6,"dy":-40,"rot":0}],"ease":"linear"},{"t":0.63,"x":-30,"body":{"rot":0},"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":-6,"dy":-40,"rot":0}]},{"t":0.8,"x":-30,"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":-6,"dy":-40,"rot":0}]},{"t":0.92,"x":-12,"fists":[{"dx":-10,"dy":-20,"rot":0},{"dx":0,"dy":-10,"rot":0}]},{"t":0.99}]},{"face":"left","keys":[{"t":0.38},{"t":0.43,"x":-16,"body":{"dy":-2,"rot":6},"head":{"rot":5},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.5,"x":-6,"body":{"rot":2}},{"t":0.54,"x":-6,"body":{"rot":2}},{"t":0.59,"x":-24,"body":{"dy":-3,"rot":8},"head":{"rot":6},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.66,"x":-10,"body":{"rot":3}},{"t":0.7,"x":-10,"body":{"rot":3}},{"t":0.76,"x":-52,"body":{"dy":-8,"rot":17},"head":{"rot":13},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.88,"x":-14,"body":{"rot":4}},{"t":0.999}]}]},{"name":"射擊・散射","people":2,"len":2.4,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0},{"t":0.1,"x":-8,"body":{"dy":2,"rot":3},"head":{"rot":-2},"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":-6,"dy":-40,"rot":0}]},{"t":0.14,"x":-8,"body":{"rot":3},"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":-6,"dy":-40,"rot":0}]},{"t":0.3,"x":-14,"body":{"dy":4,"rot":6},"head":{"rot":-4},"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":40,"dy":-42,"rot":0}]},{"t":0.34,"x":-46,"body":{"dy":-6,"rot":-4},"head":{"rot":-1},"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":-6,"dy":-40,"rot":0}],"ease":"linear"},{"t":0.42,"x":-48,"body":{"dy":0,"rot":0},"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":-6,"dy":-40,"rot":0}]},{"t":0.52,"x":-48,"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":-6,"dy":-40,"rot":0}]},{"t":0.68,"x":-20,"fists":[{"dx":-10,"dy":-20,"rot":0},{"dx":0,"dy":-10,"rot":0}]},{"t":0.84},{"t":0.99}]},{"face":"left","keys":[{"t":0.54},{"t":0.58,"x":-24,"body":{"dy":-4,"rot":9},"head":{"rot":8},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.64,"x":-30,"body":{"rot":8}},{"t":0.74,"x":-12,"body":{"rot":3}},{"t":0.999}]}]},{"name":"射擊・箭雨","people":2,"len":3.2,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0},{"t":0.1,"x":-8,"body":{"dy":2,"rot":3},"head":{"rot":-2},"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":-6,"dy":-40,"rot":0}]},{"t":0.2,"x":-12,"body":{"dy":3,"rot":4},"head":{"rot":-5},"fists":[{"dx":-30,"dy":-62,"rot":52},{"dx":2,"dy":-66,"rot":0}]},{"t":0.26,"x":-16,"body":{"dy":3,"rot":6},"head":{"rot":-8},"fists":[{"dx":-30,"dy":-62,"rot":52},{"dx":36,"dy":-66,"rot":0}]},{"t":0.3,"x":-22,"body":{"dy":0,"rot":2},"head":{"rot":-8},"fists":[{"dx":-30,"dy":-62,"rot":52},{"dx":2,"dy":-66,"rot":0}],"ease":"linear"},{"t":0.5,"x":-22,"body":{"rot":2},"head":{"rot":-8},"fists":[{"dx":-30,"dy":-62,"rot":52},{"dx":2,"dy":-66,"rot":0}]},{"t":0.66,"x":-14,"head":{"rot":0},"fists":[{"dx":-10,"dy":-20,"rot":0},{"dx":0,"dy":-10,"rot":0}]},{"t":0.84},{"t":0.99}]},{"face":"left","keys":[{"t":0.5},{"t":0.54,"x":-3,"body":{"dy":-2,"rot":8},"head":{"rot":6},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.57,"x":-13,"body":{"dy":-2,"rot":2},"head":{"rot":6},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.6,"x":-3,"body":{"dy":-2,"rot":8},"head":{"rot":6},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.63,"x":-13,"body":{"dy":-2,"rot":2},"head":{"rot":6},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.66,"x":-3,"body":{"dy":-2,"rot":8},"head":{"rot":6},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.69,"x":-13,"body":{"dy":-2,"rot":2},"head":{"rot":6},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.72,"x":-3,"body":{"dy":-2,"rot":8},"head":{"rot":6},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.75,"x":-13,"body":{"dy":-2,"rot":2},"head":{"rot":6},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.78,"x":-3,"body":{"dy":-2,"rot":8},"head":{"rot":6},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.81,"x":-13,"body":{"dy":-2,"rot":2},"head":{"rot":6},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.84,"x":-3,"body":{"dy":-2,"rot":8},"head":{"rot":6},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.9,"x":-6,"body":{"rot":3}},{"t":0.999}]}]},{"name":"射擊・穿透","people":2,"len":2.4,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0},{"t":0.08,"x":-8,"body":{"dy":2,"rot":3},"head":{"rot":-2},"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":-6,"dy":-40,"rot":0}]},{"t":0.12,"x":-8,"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":-6,"dy":-40,"rot":0}]},{"t":0.38,"x":-18,"body":{"dy":7,"rot":8},"head":{"rot":-5},"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":40,"dy":-44,"rot":0}]},{"t":0.44,"x":-30,"body":{"rot":1},"head":{"rot":-1},"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":-6,"dy":-40,"rot":0}],"ease":"linear"},{"t":0.58,"x":-30,"body":{"rot":0},"fists":[{"dx":-34,"dy":-46,"rot":0},{"dx":-6,"dy":-40,"rot":0}]},{"t":0.74,"x":-12,"fists":[{"dx":-10,"dy":-20,"rot":0},{"dx":0,"dy":-10,"rot":0}]},{"t":0.99}]},{"face":"left","keys":[{"t":0.52},{"t":0.56,"x":-60,"body":{"dy":-8,"rot":21},"head":{"rot":15},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.7,"x":-40,"body":{"rot":10}},{"t":0.84,"x":-8,"body":{"rot":2}},{"t":0.999}]}]},{"name":"魔法・火球","people":2,"len":2.4,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0},{"t":0.07,"x":-12,"body":{"dy":2,"rot":2},"head":{"rot":-3},"fists":[{"dx":-26,"dy":-62,"rot":28},{"dx":-20,"dy":-56,"rot":20}]},{"t":0.1,"x":-14,"body":{"dy":2,"rot":2},"head":{"rot":-3},"fists":[{"dx":-26,"dy":-62,"rot":28},{"dx":-20,"dy":-56,"rot":20}]},{"t":0.3,"x":-18,"body":{"dy":4,"rot":5},"head":{"rot":-3},"fists":[{"dx":-26,"dy":-62,"rot":28},{"dx":-20,"dy":-56,"rot":20}]},{"t":0.34,"x":-26,"body":{"dy":0,"rot":-5},"head":{"rot":-1},"fists":[{"dx":-38,"dy":-50,"rot":-72},{"dx":-36,"dy":-46,"rot":-72}],"ease":"linear"},{"t":0.54,"x":-26,"body":{"rot":-1},"fists":[{"dx":-38,"dy":-50,"rot":-72},{"dx":-36,"dy":-46,"rot":-72}]},{"t":0.72,"x":-12,"fists":[{"dx":-10,"dy":-20,"rot":0},{"dx":0,"dy":-10,"rot":0}]},{"t":0.99}]},{"face":"left","keys":[{"t":0.46},{"t":0.49,"x":-50,"body":{"dy":-7,"rot":17},"head":{"rot":12},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.6,"x":-34,"body":{"rot":9}},{"t":0.76,"x":-8,"body":{"rot":2}},{"t":0.999}]}]},{"name":"魔法・冰槍","people":2,"len":2.8,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0},{"t":0.07,"x":-12,"body":{"dy":2,"rot":2},"head":{"rot":-3},"fists":[{"dx":-26,"dy":-62,"rot":28},{"dx":-20,"dy":-56,"rot":20}]},{"t":0.1,"x":-14,"body":{"dy":2,"rot":2},"head":{"rot":-3},"fists":[{"dx":-26,"dy":-62,"rot":28},{"dx":-20,"dy":-56,"rot":20}]},{"t":0.28,"x":-18,"body":{"dy":4,"rot":5},"head":{"rot":-3},"fists":[{"dx":-26,"dy":-62,"rot":28},{"dx":-20,"dy":-56,"rot":20}]},{"t":0.31,"x":-26,"body":{"dy":0,"rot":-5},"head":{"rot":-1},"fists":[{"dx":-38,"dy":-50,"rot":-72},{"dx":-36,"dy":-46,"rot":-72}],"ease":"linear"},{"t":0.52,"x":-28,"body":{"rot":-1},"fists":[{"dx":-38,"dy":-50,"rot":-72},{"dx":-36,"dy":-46,"rot":-72}]},{"t":0.74,"x":-12,"fists":[{"dx":-10,"dy":-20,"rot":0},{"dx":0,"dy":-10,"rot":0}]},{"t":0.99}]},{"face":"left","keys":[{"t":0.4},{"t":0.43,"x":-12,"body":{"dy":-2,"rot":6},"head":{"rot":5},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.45,"x":-12,"body":{"rot":6}},{"t":0.49,"x":-24,"body":{"dy":-3,"rot":9},"head":{"rot":6},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.52,"x":-24,"body":{"dy":-4,"rot":9},"head":{"rot":7},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.8,"x":-24,"body":{"dy":-4,"rot":9},"head":{"rot":7},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.84,"x":-34,"body":{"dy":-5,"rot":13},"head":{"rot":9},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.94,"x":-8,"body":{"rot":3}},{"t":0.999}]}]},{"name":"魔法・落雷","people":2,"len":2.6,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0},{"t":0.07,"x":-12,"body":{"dy":2,"rot":2},"head":{"rot":-3},"fists":[{"dx":-26,"dy":-62,"rot":28},{"dx":-20,"dy":-56,"rot":20}]},{"t":0.1,"x":-14,"body":{"dy":2,"rot":2},"head":{"rot":-3},"fists":[{"dx":-18,"dy":-84,"rot":55},{"dx":-12,"dy":-86,"rot":45}]},{"t":0.3,"x":-18,"body":{"dy":2,"rot":0},"head":{"rot":-3},"fists":[{"dx":-18,"dy":-84,"rot":55},{"dx":-12,"dy":-86,"rot":45}]},{"t":0.4,"x":-20,"body":{"rot":-2},"fists":[{"dx":-26,"dy":-96,"rot":70},{"dx":-20,"dy":-98,"rot":60}]},{"t":0.6,"x":-20,"fists":[{"dx":-26,"dy":-80,"rot":60},{"dx":-20,"dy":-82,"rot":50}]},{"t":0.78,"x":-12,"fists":[{"dx":-10,"dy":-20,"rot":0},{"dx":0,"dy":-10,"rot":0}]},{"t":0.99}]},{"face":"left","keys":[{"t":0.4},{"t":0.41,"x":-6,"body":{"dy":-3,"rot":8},"head":{"rot":6},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.44,"x":-2,"body":{"dy":-3,"rot":10},"head":{"rot":8},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.47,"x":-10,"body":{"rot":6}},{"t":0.49,"x":-30,"body":{"dy":-7,"rot":18},"head":{"rot":13},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.53,"x":-24,"body":{"dy":-5,"rot":14},"head":{"rot":10},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.64,"x":-22,"body":{"rot":8}},{"t":0.8,"x":-8,"body":{"rot":2}},{"t":0.999}]}]},{"name":"魔法・隕石","people":2,"len":5,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0},{"t":0.03,"x":-12,"body":{"dy":2,"rot":2},"head":{"rot":-3},"fists":[{"dx":-18,"dy":-84,"rot":55},{"dx":-12,"dy":-86,"rot":45}]},{"t":0.05,"x":-14,"body":{"dy":2,"rot":2},"head":{"rot":-3},"fists":[{"dx":-18,"dy":-84,"rot":55},{"dx":-12,"dy":-86,"rot":45}]},{"t":0.36,"x":-22,"body":{"dy":5,"rot":3},"head":{"rot":-3},"fists":[{"dx":-18,"dy":-84,"rot":55},{"dx":-12,"dy":-86,"rot":45}]},{"t":0.4,"x":-30,"body":{"dy":2,"rot":-6},"head":{"rot":-2},"fists":[{"dx":-30,"dy":-66,"rot":-30},{"dx":-26,"dy":-64,"rot":-30}],"ease":"linear"},{"t":0.62,"x":-30,"body":{"rot":-3},"fists":[{"dx":-38,"dy":-50,"rot":-72},{"dx":-36,"dy":-46,"rot":-72}]},{"t":0.8,"x":-14,"fists":[{"dx":-10,"dy":-20,"rot":0},{"dx":0,"dy":-10,"rot":0}]},{"t":0.99}]},{"face":"left","keys":[{"t":0.58},{"t":0.6,"x":-96,"body":{"dy":-17,"rot":26},"head":{"rot":19},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.66,"x":-70,"body":{"rot":19}},{"t":0.78,"x":-30,"body":{"rot":8}},{"t":0.88,"x":-8,"body":{"rot":3}},{"t":0.999}]}]},{"name":"魔法・治癒","people":2,"len":2.8,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0},{"t":0.06,"x":-8,"body":{"dy":2,"rot":2},"head":{"rot":-3},"fists":[{"dx":-26,"dy":-62,"rot":28},{"dx":-20,"dy":-56,"rot":20}]},{"t":0.08,"x":-8,"body":{"dy":2,"rot":0},"head":{"rot":-3},"fists":[{"dx":-18,"dy":-84,"rot":55},{"dx":-12,"dy":-86,"rot":45}]},{"t":0.28,"x":-8,"body":{"dy":4,"rot":0},"head":{"rot":-3},"fists":[{"dx":-18,"dy":-84,"rot":55},{"dx":-12,"dy":-86,"rot":45}]},{"t":0.34,"x":-8,"body":{"dy":-2,"rot":0},"fists":[{"dx":-22,"dy":-40,"rot":80},{"dx":-14,"dy":-40,"rot":70}]},{"t":0.6,"x":-8,"fists":[{"dx":-22,"dy":-44,"rot":70},{"dx":-14,"dy":-44,"rot":60}]},{"t":0.8,"x":-4,"fists":[{"dx":-10,"dy":-20,"rot":0},{"dx":0,"dy":-10,"rot":0}]},{"t":0.99}]},{"face":"left","keys":[{"t":0},{"t":0.999}]}]},{"name":"魔法・結界","people":2,"len":2.4,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0},{"t":0.06,"x":-8,"body":{"dy":2,"rot":2},"head":{"rot":-3},"fists":[{"dx":-26,"dy":-62,"rot":28},{"dx":-20,"dy":-56,"rot":20}]},{"t":0.08,"x":-10,"body":{"dy":2,"rot":2},"head":{"rot":-3},"fists":[{"dx":-26,"dy":-62,"rot":28},{"dx":-20,"dy":-56,"rot":20}]},{"t":0.28,"x":-12,"body":{"dy":3,"rot":3},"head":{"rot":-3},"fists":[{"dx":-26,"dy":-62,"rot":28},{"dx":-20,"dy":-56,"rot":20}]},{"t":0.31,"x":-20,"body":{"dy":0,"rot":-4},"head":{"rot":-1},"fists":[{"dx":-38,"dy":-50,"rot":-72},{"dx":-36,"dy":-46,"rot":-72}],"ease":"linear"},{"t":0.6,"x":-20,"fists":[{"dx":-38,"dy":-50,"rot":-72},{"dx":-36,"dy":-46,"rot":-72}]},{"t":0.82,"x":-8,"fists":[{"dx":-10,"dy":-20,"rot":0},{"dx":0,"dy":-10,"rot":0}]},{"t":0.99}]},{"face":"left","keys":[{"t":0},{"t":0.999}]}]},{"name":"拳手・待機","people":2,"len":2.8,"loop":"loop","gap":560,"tracks":[{"face":"right","keys":[{"t":0,"x":0,"body":{"dy":2,"rot":0},"head":{"rot":0},"fists":[{"dx":-38,"dy":-119.2,"rot":8},{"dx":-10,"dy":-113.9,"rot":0}],"tilt":0,"ease":"linear"},{"t":0.0179,"x":1.1,"body":{"dy":1.2,"rot":0},"head":{"rot":-0.1},"fists":[{"dx":-37.8,"dy":-116.7,"rot":9.1},{"dx":-9.8,"dy":-111.7,"rot":0}],"tilt":-0.43,"ease":"linear"},{"t":0.0357,"x":2.2,"body":{"dy":-1.1,"rot":0.2},"head":{"rot":-0.4},"fists":[{"dx":-37.9,"dy":-114,"rot":9.8},{"dx":-9.6,"dy":-108.9,"rot":0}],"tilt":-1.09,"ease":"linear"},{"t":0.0536,"x":3.3,"body":{"dy":-4.1,"rot":0.5},"head":{"rot":-0.8},"fists":[{"dx":-38.1,"dy":-111.8,"rot":10},{"dx":-9.3,"dy":-106.5,"rot":0}],"tilt":-1.86,"ease":"linear"},{"t":0.0714,"x":4.3,"body":{"dy":-6.9,"rot":0.8},"head":{"rot":-1.2},"fists":[{"dx":-38.3,"dy":-111,"rot":9.6},{"dx":-9.1,"dy":-105.1,"rot":0}],"tilt":-2.59,"ease":"linear"},{"t":0.0893,"x":5.3,"body":{"dy":-8.7,"rot":0.9},"head":{"rot":-1.5},"fists":[{"dx":-38.3,"dy":-111.7,"rot":8.7},{"dx":-8.9,"dy":-105.3,"rot":0}],"tilt":-3.13,"ease":"linear"},{"t":0.1071,"x":6.2,"body":{"dy":-8.9,"rot":0.9},"head":{"rot":-1.5},"fists":[{"dx":-38.1,"dy":-113.7,"rot":7.6},{"dx":-8.8,"dy":-106.9,"rot":0}],"tilt":-3.4,"ease":"linear"},{"t":0.125,"x":7.1,"body":{"dy":-7.4,"rot":0.6},"head":{"rot":-1.3},"fists":[{"dx":-37.6,"dy":-116.4,"rot":6.6},{"dx":-8.6,"dy":-109.4,"rot":0}],"tilt":-3.37,"ease":"linear"},{"t":0.1429,"x":7.8,"body":{"dy":-4.7,"rot":0.1},"head":{"rot":-0.9},"fists":[{"dx":-36.9,"dy":-119,"rot":6.1},{"dx":-8.4,"dy":-112.2,"rot":0}],"tilt":-3.13,"ease":"linear"},{"t":0.1607,"x":8.5,"body":{"dy":-1.7,"rot":-0.3},"head":{"rot":-0.5},"fists":[{"dx":-36.1,"dy":-120.7,"rot":6.1},{"dx":-8.3,"dy":-114.2,"rot":0}],"tilt":-2.8,"ease":"linear"},{"t":0.1786,"x":9,"body":{"dy":0.8,"rot":-0.7},"head":{"rot":-0.2},"fists":[{"dx":-35.5,"dy":-120.9,"rot":6.8},{"dx":-8.2,"dy":-115,"rot":0}],"tilt":-2.54,"ease":"linear"},{"t":0.1964,"x":9.4,"body":{"dy":2,"rot":-0.9},"head":{"rot":0},"fists":[{"dx":-35.2,"dy":-119.6,"rot":7.8},{"dx":-8.1,"dy":-114.2,"rot":0}],"tilt":-2.46,"ease":"linear"},{"t":0.2143,"x":9.7,"body":{"dy":1.5,"rot":-0.9},"head":{"rot":-0.1},"fists":[{"dx":-35.2,"dy":-117.2,"rot":8.9},{"dx":-8.1,"dy":-112.2,"rot":0}],"tilt":-2.62,"ease":"linear"},{"t":0.2321,"x":9.9,"body":{"dy":-0.6,"rot":-0.6},"head":{"rot":-0.4},"fists":[{"dx":-35.5,"dy":-114.5,"rot":9.7},{"dx":-8,"dy":-109.5,"rot":0}],"tilt":-3,"ease":"linear"},{"t":0.25,"x":10,"body":{"dy":-3.5,"rot":-0.3},"head":{"rot":-0.7},"fists":[{"dx":-36,"dy":-112.2,"rot":10},{"dx":-8,"dy":-106.9,"rot":0}],"tilt":-3.5,"ease":"linear"},{"t":0.2679,"x":9.9,"body":{"dy":-6.4,"rot":0.2},"head":{"rot":-1.1},"fists":[{"dx":-36.6,"dy":-111,"rot":9.7},{"dx":-8,"dy":-105.3,"rot":0}],"tilt":-3.96,"ease":"linear"},{"t":0.2857,"x":9.7,"body":{"dy":-8.5,"rot":0.5},"head":{"rot":-1.4},"fists":[{"dx":-37,"dy":-111.4,"rot":8.9},{"dx":-8.1,"dy":-105.1,"rot":0}],"tilt":-4.25,"ease":"linear"},{"t":0.3036,"x":9.4,"body":{"dy":-9,"rot":0.6},"head":{"rot":-1.5},"fists":[{"dx":-37.2,"dy":-113.2,"rot":7.8},{"dx":-8.1,"dy":-106.5,"rot":0}],"tilt":-4.25,"ease":"linear"},{"t":0.3214,"x":9,"body":{"dy":-7.8,"rot":0.4},"head":{"rot":-1.3},"fists":[{"dx":-37.1,"dy":-115.9,"rot":6.8},{"dx":-8.2,"dy":-108.9,"rot":0}],"tilt":-3.95,"ease":"linear"},{"t":0.3393,"x":8.5,"body":{"dy":-5.3,"rot":0.2},"head":{"rot":-1},"fists":[{"dx":-36.8,"dy":-118.5,"rot":6.1},{"dx":-8.3,"dy":-111.6,"rot":0}],"tilt":-3.4,"ease":"linear"},{"t":0.3571,"x":7.8,"body":{"dy":-2.3,"rot":-0.2},"head":{"rot":-0.6},"fists":[{"dx":-36.4,"dy":-120.4,"rot":6.1},{"dx":-8.4,"dy":-113.9,"rot":0}],"tilt":-2.73,"ease":"linear"},{"t":0.375,"x":7.1,"body":{"dy":0.4,"rot":-0.5},"head":{"rot":-0.2},"fists":[{"dx":-36.2,"dy":-121,"rot":6.6},{"dx":-8.6,"dy":-115,"rot":0}],"tilt":-2.1,"ease":"linear"},{"t":0.3929,"x":6.2,"body":{"dy":1.9,"rot":-0.6},"head":{"rot":0},"fists":[{"dx":-36.2,"dy":-120,"rot":7.6},{"dx":-8.8,"dy":-114.5,"rot":0}],"tilt":-1.64,"ease":"linear"},{"t":0.4107,"x":5.3,"body":{"dy":1.7,"rot":-0.5},"head":{"rot":0},"fists":[{"dx":-36.5,"dy":-117.8,"rot":8.7},{"dx":-8.9,"dy":-112.7,"rot":0}],"tilt":-1.43,"ease":"linear"},{"t":0.4286,"x":4.3,"body":{"dy":-0.1,"rot":-0.2},"head":{"rot":-0.3},"fists":[{"dx":-37.1,"dy":-115,"rot":9.6},{"dx":-9.1,"dy":-110,"rot":0}],"tilt":-1.47,"ease":"linear"},{"t":0.4464,"x":3.3,"body":{"dy":-2.9,"rot":0.3},"head":{"rot":-0.7},"fists":[{"dx":-37.9,"dy":-112.6,"rot":10},{"dx":-9.3,"dy":-107.4,"rot":0}],"tilt":-1.66,"ease":"linear"},{"t":0.4643,"x":2.2,"body":{"dy":-5.9,"rot":0.9},"head":{"rot":-1.1},"fists":[{"dx":-38.8,"dy":-111.2,"rot":9.8},{"dx":-9.6,"dy":-105.5,"rot":0}],"tilt":-1.87,"ease":"linear"},{"t":0.4821,"x":1.1,"body":{"dy":-8.2,"rot":1.3},"head":{"rot":-1.4},"fists":[{"dx":-39.5,"dy":-111.2,"rot":9.1},{"dx":-9.8,"dy":-105,"rot":0}],"tilt":-1.95,"ease":"linear"},{"t":0.5,"x":0,"body":{"dy":-9,"rot":1.5},"head":{"rot":-1.5},"fists":[{"dx":-40,"dy":-112.8,"rot":8},{"dx":-10,"dy":-106.1,"rot":0}],"tilt":-1.8,"ease":"linear"},{"t":0.5179,"x":-1.1,"body":{"dy":-8.2,"rot":1.5},"head":{"rot":-1.4},"fists":[{"dx":-40.2,"dy":-115.3,"rot":6.9},{"dx":-10.2,"dy":-108.3,"rot":0}],"tilt":-1.37,"ease":"linear"},{"t":0.5357,"x":-2.2,"body":{"dy":-5.9,"rot":1.3},"head":{"rot":-1.1},"fists":[{"dx":-40.1,"dy":-118,"rot":6.2},{"dx":-10.4,"dy":-111.1,"rot":0}],"tilt":-0.71,"ease":"linear"},{"t":0.5536,"x":-3.3,"body":{"dy":-2.9,"rot":1},"head":{"rot":-0.7},"fists":[{"dx":-39.9,"dy":-120.2,"rot":6},{"dx":-10.7,"dy":-113.5,"rot":0}],"tilt":0.06,"ease":"linear"},{"t":0.5714,"x":-4.3,"body":{"dy":-0.1,"rot":0.7},"head":{"rot":-0.3},"fists":[{"dx":-39.7,"dy":-121,"rot":6.4},{"dx":-10.9,"dy":-114.9,"rot":0}],"tilt":0.79,"ease":"linear"},{"t":0.5893,"x":-5.3,"body":{"dy":1.7,"rot":0.6},"head":{"rot":0},"fists":[{"dx":-39.7,"dy":-120.3,"rot":7.3},{"dx":-11.1,"dy":-114.7,"rot":0}],"tilt":1.33,"ease":"linear"},{"t":0.6071,"x":-6.2,"body":{"dy":1.9,"rot":0.6},"head":{"rot":0},"fists":[{"dx":-39.9,"dy":-118.3,"rot":8.4},{"dx":-11.2,"dy":-113.1,"rot":0}],"tilt":1.6,"ease":"linear"},{"t":0.625,"x":-7.1,"body":{"dy":0.4,"rot":0.9},"head":{"rot":-0.2},"fists":[{"dx":-40.4,"dy":-115.6,"rot":9.4},{"dx":-11.4,"dy":-110.6,"rot":0}],"tilt":1.57,"ease":"linear"},{"t":0.6429,"x":-7.8,"body":{"dy":-2.3,"rot":1.4},"head":{"rot":-0.6},"fists":[{"dx":-41.1,"dy":-113,"rot":9.9},{"dx":-11.6,"dy":-107.8,"rot":0}],"tilt":1.33,"ease":"linear"},{"t":0.6607,"x":-8.5,"body":{"dy":-5.3,"rot":1.8},"head":{"rot":-1},"fists":[{"dx":-41.9,"dy":-111.3,"rot":9.9},{"dx":-11.7,"dy":-105.8,"rot":0}],"tilt":1,"ease":"linear"},{"t":0.6786,"x":-9,"body":{"dy":-7.8,"rot":2.2},"head":{"rot":-1.3},"fists":[{"dx":-42.5,"dy":-111.1,"rot":9.2},{"dx":-11.8,"dy":-105,"rot":0}],"tilt":0.74,"ease":"linear"},{"t":0.6964,"x":-9.4,"body":{"dy":-9,"rot":2.4},"head":{"rot":-1.5},"fists":[{"dx":-42.8,"dy":-112.4,"rot":8.2},{"dx":-11.9,"dy":-105.8,"rot":0}],"tilt":0.66,"ease":"linear"},{"t":0.7143,"x":-9.7,"body":{"dy":-8.5,"rot":2.4},"head":{"rot":-1.4},"fists":[{"dx":-42.8,"dy":-114.8,"rot":7.1},{"dx":-11.9,"dy":-107.8,"rot":0}],"tilt":0.82,"ease":"linear"},{"t":0.7321,"x":-9.9,"body":{"dy":-6.4,"rot":2.1},"head":{"rot":-1.1},"fists":[{"dx":-42.5,"dy":-117.5,"rot":6.3},{"dx":-12,"dy":-110.5,"rot":0}],"tilt":1.2,"ease":"linear"},{"t":0.75,"x":-10,"body":{"dy":-3.5,"rot":1.8},"head":{"rot":-0.8},"fists":[{"dx":-42,"dy":-119.8,"rot":6},{"dx":-12,"dy":-113.1,"rot":0}],"tilt":1.7,"ease":"linear"},{"t":0.7679,"x":-9.9,"body":{"dy":-0.6,"rot":1.3},"head":{"rot":-0.4},"fists":[{"dx":-41.4,"dy":-121,"rot":6.3},{"dx":-12,"dy":-114.7,"rot":0}],"tilt":2.16,"ease":"linear"},{"t":0.7857,"x":-9.7,"body":{"dy":1.5,"rot":1},"head":{"rot":-0.1},"fists":[{"dx":-41,"dy":-120.6,"rot":7.1},{"dx":-11.9,"dy":-114.9,"rot":0}],"tilt":2.45,"ease":"linear"},{"t":0.8036,"x":-9.4,"body":{"dy":2,"rot":0.9},"head":{"rot":0},"fists":[{"dx":-40.8,"dy":-118.8,"rot":8.2},{"dx":-11.9,"dy":-113.5,"rot":0}],"tilt":2.45,"ease":"linear"},{"t":0.8214,"x":-9,"body":{"dy":0.8,"rot":1.1},"head":{"rot":-0.2},"fists":[{"dx":-40.9,"dy":-116.1,"rot":9.2},{"dx":-11.8,"dy":-111.1,"rot":0}],"tilt":2.15,"ease":"linear"},{"t":0.8393,"x":-8.5,"body":{"dy":-1.7,"rot":1.3},"head":{"rot":-0.5},"fists":[{"dx":-41.2,"dy":-113.5,"rot":9.9},{"dx":-11.7,"dy":-108.4,"rot":0}],"tilt":1.6,"ease":"linear"},{"t":0.8571,"x":-7.8,"body":{"dy":-4.7,"rot":1.7},"head":{"rot":-0.9},"fists":[{"dx":-41.6,"dy":-111.6,"rot":9.9},{"dx":-11.6,"dy":-106.1,"rot":0}],"tilt":0.93,"ease":"linear"},{"t":0.875,"x":-7.1,"body":{"dy":-7.4,"rot":2},"head":{"rot":-1.3},"fists":[{"dx":-41.8,"dy":-111,"rot":9.4},{"dx":-11.4,"dy":-105,"rot":0}],"tilt":0.3,"ease":"linear"},{"t":0.8929,"x":-6.2,"body":{"dy":-8.9,"rot":2.1},"head":{"rot":-1.5},"fists":[{"dx":-41.8,"dy":-112,"rot":8.4},{"dx":-11.2,"dy":-105.5,"rot":0}],"tilt":-0.16,"ease":"linear"},{"t":0.9107,"x":-5.3,"body":{"dy":-8.7,"rot":2},"head":{"rot":-1.5},"fists":[{"dx":-41.5,"dy":-114.2,"rot":7.3},{"dx":-11.1,"dy":-107.3,"rot":0}],"tilt":-0.37,"ease":"linear"},{"t":0.9286,"x":-4.3,"body":{"dy":-6.9,"rot":1.7},"head":{"rot":-1.2},"fists":[{"dx":-40.9,"dy":-117,"rot":6.4},{"dx":-10.9,"dy":-110,"rot":0}],"tilt":-0.33,"ease":"linear"},{"t":0.9464,"x":-3.3,"body":{"dy":-4.1,"rot":1.2},"head":{"rot":-0.8},"fists":[{"dx":-40.1,"dy":-119.4,"rot":6},{"dx":-10.7,"dy":-112.6,"rot":0}],"tilt":-0.14,"ease":"linear"},{"t":0.9643,"x":-2.2,"body":{"dy":-1.1,"rot":0.6},"head":{"rot":-0.4},"fists":[{"dx":-39.2,"dy":-120.8,"rot":6.2},{"dx":-10.4,"dy":-114.5,"rot":0}],"tilt":0.07,"ease":"linear"},{"t":0.9821,"x":-1.1,"body":{"dy":1.2,"rot":0.2},"head":{"rot":-0.1},"fists":[{"dx":-38.5,"dy":-120.8,"rot":6.9},{"dx":-10.2,"dy":-115,"rot":0}],"tilt":0.15,"ease":"linear"},{"t":0.999,"x":0,"body":{"dy":2,"rot":0},"head":{"rot":0},"fists":[{"dx":-38,"dy":-119.2,"rot":8},{"dx":-10,"dy":-113.9,"rot":0}],"tilt":0,"ease":"linear"}]},{"face":"left","keys":[{"t":0},{"t":0.999}]}]},{"name":"拳手・刺拳","people":2,"len":1.5,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0,"x":0,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}]},{"t":0.08,"x":60,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":-3,"ease":"linear"},{"t":0.2,"x":178,"body":{"rot":-2},"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":-4,"ease":"linear"},{"t":0.29,"x":225,"body":{"rot":-6},"head":{"rot":-3},"fists":[{"dx":-143,"dy":-118,"rot":0},{"dx":-10,"dy":-112,"rot":0}],"tilt":-4,"ease":"linear"},{"t":0.34,"x":225,"body":{"rot":-6},"head":{"rot":-3},"fists":[{"dx":-139,"dy":-118,"rot":0},{"dx":-10,"dy":-112,"rot":0}],"tilt":-4,"ease":"linear"},{"t":0.4,"x":219,"body":{"rot":-2},"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"ease":"linear"},{"t":0.54,"x":203,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":-2},{"t":0.78,"x":0,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":0},{"t":0.99,"x":0,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}]}]},{"face":"left","keys":[{"t":0.29},{"t":0.32,"x":-16,"body":{"dy":-2,"rot":6},"head":{"rot":5},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.46,"x":-6,"body":{"rot":2}},{"t":0.999}]}]},{"name":"拳手・直拳","people":2,"len":1.8,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0,"x":0,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}]},{"t":0.08,"x":60,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":-3,"ease":"linear"},{"t":0.18,"x":153,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":-3,"ease":"linear"},{"t":0.24,"x":195,"body":{"rot":11},"head":{"rot":3},"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":14,"dy":-110,"rot":0}],"tilt":2,"ease":"linear"},{"t":0.28,"x":195,"body":{"rot":13},"head":{"rot":4},"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":18,"dy":-108,"rot":0}],"tilt":2,"ease":"linear"},{"t":0.34,"x":235,"body":{"rot":-17},"head":{"rot":-6},"fists":[{"dx":-22,"dy":-116,"rot":6},{"dx":-149,"dy":-118,"rot":0}],"tilt":-6,"ease":"linear"},{"t":0.4,"x":235,"body":{"rot":-17},"head":{"rot":-6},"fists":[{"dx":-22,"dy":-116,"rot":6},{"dx":-145,"dy":-118,"rot":0}],"tilt":-6,"ease":"linear"},{"t":0.48,"x":225,"body":{"rot":-6},"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":-3,"ease":"linear"},{"t":0.62,"x":203,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":-1},{"t":0.86,"x":0,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":0},{"t":0.99,"x":0,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}]}]},{"face":"left","keys":[{"t":0.34},{"t":0.38,"x":-44,"body":{"dy":-6,"rot":14},"head":{"rot":11},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.52,"x":-26,"body":{"rot":8}},{"t":0.7,"x":-6,"body":{"rot":2}},{"t":0.999}]}]},{"name":"拳手・勾拳","people":2,"len":1.8,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0,"x":0,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}]},{"t":0.08,"x":60,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":-3,"ease":"linear"},{"t":0.2,"x":168,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":-3,"ease":"linear"},{"t":0.25,"x":193,"body":{"rot":14},"head":{"rot":6},"fists":[{"dx":16,"dy":-112,"rot":-55},{"dx":-10,"dy":-112,"rot":0}],"tilt":3,"ease":"linear"},{"t":0.3,"x":211,"body":{"rot":6},"head":{"rot":2},"fists":[{"dx":-44,"dy":-150,"rot":-5},{"dx":-10,"dy":-112,"rot":0}],"tilt":0,"ease":"linear"},{"t":0.35,"x":221,"body":{"rot":-12},"head":{"rot":-6},"fists":[{"dx":-123,"dy":-134,"rot":52},{"dx":-10,"dy":-112,"rot":0}],"tilt":-5,"ease":"linear"},{"t":0.4,"x":221,"body":{"rot":-12},"head":{"rot":-6},"fists":[{"dx":-82,"dy":-130,"rot":52},{"dx":-10,"dy":-112,"rot":0}],"tilt":-5,"ease":"linear"},{"t":0.48,"x":215,"body":{"rot":-3},"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":-2,"ease":"linear"},{"t":0.62,"x":199,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}]},{"t":0.84,"x":0,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":0},{"t":0.99,"x":0,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}]}]},{"face":"left","keys":[{"t":0.35},{"t":0.38,"x":-26,"body":{"dy":-4,"rot":10},"head":{"rot":34,"dx":16,"dy":-4},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.48,"x":-18,"body":{"rot":6},"head":{"rot":18}},{"t":0.64,"x":-6,"body":{"rot":2}},{"t":0.999}]}]},{"name":"拳手・上勾拳","people":2,"len":2,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0,"x":0,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}]},{"t":0.08,"x":60,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":-3,"ease":"linear"},{"t":0.18,"x":153,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":-3,"ease":"linear"},{"t":0.26,"x":185,"body":{"dy":16,"rot":12},"head":{"rot":4},"fists":[{"dx":-26,"dy":-72,"rot":-55},{"dx":-10,"dy":-112,"rot":0}],"tilt":0,"ease":"linear"},{"t":0.31,"x":203,"body":{"dy":26,"rot":18},"head":{"rot":6},"fists":[{"dx":-40,"dy":-50,"rot":-80},{"dx":-10,"dy":-112,"rot":0}],"tilt":-2,"ease":"linear"},{"t":0.38,"x":227,"body":{"dy":-2,"rot":-20},"head":{"rot":-8},"fists":[{"dx":-125,"dy":-118,"rot":-72},{"dx":-10,"dy":-112,"rot":0}],"tilt":-6,"ease":"linear"},{"t":0.43,"x":229,"body":{"dy":-12,"rot":-22},"head":{"rot":-8},"fists":[{"dx":-121,"dy":-152,"rot":-74},{"dx":-10,"dy":-112,"rot":0}],"tilt":-6,"ease":"linear"},{"t":0.52,"x":219,"body":{"dy":-2,"rot":-6},"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":-2,"ease":"linear"},{"t":0.66,"x":201,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}]},{"t":0.86,"x":0,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":0},{"t":0.99,"x":0,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}]}]},{"face":"left","keys":[{"t":0.38},{"t":0.4225,"x":-10.8,"body":{"dy":-20.1,"rot":12.5},"head":{"rot":18},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"tilt":0.8,"ease":"linear"},{"t":0.445,"x":-13.5,"body":{"dy":-34.5,"rot":13},"head":{"rot":18},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"tilt":1.5,"ease":"linear"},{"t":0.4675,"x":-16.2,"body":{"dy":-43.1,"rot":13.5},"head":{"rot":18},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"tilt":2.2,"ease":"linear"},{"t":0.49,"x":-19,"body":{"dy":-46,"rot":14},"head":{"rot":18},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"tilt":3,"ease":"linear"},{"t":0.5125,"x":-21.8,"body":{"dy":-43.1,"rot":14.5},"head":{"rot":18},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"tilt":3.8,"ease":"linear"},{"t":0.535,"x":-24.5,"body":{"dy":-34.5,"rot":15},"head":{"rot":18},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"tilt":4.5,"ease":"linear"},{"t":0.5575,"x":-27.2,"body":{"dy":-20.1,"rot":15.5},"head":{"rot":18},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"tilt":5.2,"ease":"linear"},{"t":0.58,"x":-30,"body":{"dy":0,"rot":16},"head":{"rot":18},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"tilt":6,"ease":"linear"},{"t":0.62,"x":-32,"body":{"dy":3,"rot":6},"ease":"linear"},{"t":0.72,"x":-22,"body":{"rot":3}},{"t":0.8,"x":-8},{"t":0.999}]}]},{"name":"拳手・連打","people":2,"len":2.6,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0,"x":0,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}]},{"t":0.07,"x":60,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":-3,"ease":"linear"},{"t":0.16,"x":163,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":-3,"ease":"linear"},{"t":0.23,"x":212,"body":{"rot":-1},"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":-3,"ease":"linear"},{"t":0.26,"x":218,"body":{"rot":-5},"head":{"rot":-2},"fists":[{"dx":-141,"dy":-118,"rot":0},{"dx":-10,"dy":-112,"rot":0}],"tilt":-4,"ease":"linear"},{"t":0.29,"x":212,"body":{"rot":1},"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":-3,"ease":"linear"},{"t":0.32,"x":218,"body":{"rot":-7},"head":{"rot":-2},"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-145,"dy":-117,"rot":0}],"tilt":-4,"ease":"linear"},{"t":0.35,"x":212,"body":{"rot":-1},"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":-3,"ease":"linear"},{"t":0.38,"x":218,"body":{"rot":-5},"head":{"rot":-2},"fists":[{"dx":-141,"dy":-118,"rot":0},{"dx":-10,"dy":-112,"rot":0}],"tilt":-4,"ease":"linear"},{"t":0.41,"x":212,"body":{"rot":1},"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":-3,"ease":"linear"},{"t":0.44,"x":218,"body":{"rot":-7},"head":{"rot":-2},"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-145,"dy":-117,"rot":0}],"tilt":-4,"ease":"linear"},{"t":0.47,"x":212,"body":{"rot":-1},"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":-3,"ease":"linear"},{"t":0.5,"x":218,"body":{"rot":-5},"head":{"rot":-2},"fists":[{"dx":-141,"dy":-118,"rot":0},{"dx":-10,"dy":-112,"rot":0}],"tilt":-4,"ease":"linear"},{"t":0.54,"x":213,"body":{"rot":1},"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":-3,"ease":"linear"},{"t":0.62,"x":199,"body":{"rot":14},"head":{"rot":4},"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":18,"dy":-108,"rot":0}],"tilt":2,"ease":"linear"},{"t":0.7,"x":239,"body":{"rot":-19},"head":{"rot":-7},"fists":[{"dx":-22,"dy":-116,"rot":6},{"dx":-151,"dy":-118,"rot":0}],"tilt":-6,"ease":"linear"},{"t":0.76,"x":239,"body":{"rot":-19},"head":{"rot":-7},"fists":[{"dx":-22,"dy":-116,"rot":6},{"dx":-147,"dy":-118,"rot":0}],"tilt":-6,"ease":"linear"},{"t":0.84,"x":219,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}]},{"t":0.94,"x":0,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":0},{"t":0.99,"x":0,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}]}]},{"face":"left","keys":[{"t":0.26},{"t":0.272,"x":-12,"body":{"dy":-2,"rot":10},"head":{"rot":7},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.305,"x":-10,"body":{"dy":0,"rot":4},"head":{"rot":3},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.332,"x":-14,"body":{"dy":-2,"rot":4},"head":{"rot":7},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.365,"x":-12,"body":{"dy":0,"rot":4},"head":{"rot":3},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.392,"x":-16,"body":{"dy":-2,"rot":10},"head":{"rot":7},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.425,"x":-14,"body":{"dy":0,"rot":4},"head":{"rot":3},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.452,"x":-18,"body":{"dy":-2,"rot":4},"head":{"rot":7},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.485,"x":-16,"body":{"dy":0,"rot":4},"head":{"rot":3},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.512,"x":-20,"body":{"dy":-2,"rot":10},"head":{"rot":7},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.545,"x":-18,"body":{"dy":0,"rot":4},"head":{"rot":3},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}],"ease":"linear"},{"t":0.7},{"t":0.74,"x":-82,"body":{"dy":-12,"rot":22},"head":{"rot":16},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.84,"x":-48,"body":{"rot":10}},{"t":0.92,"x":-12,"body":{"rot":3}},{"t":0.999}]}]},{"name":"拳手・閃身反擊","people":2,"len":2.6,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0,"x":0,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}]},{"t":0.28,"x":0,"body":{"dy":2},"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}]},{"t":0.34,"x":-14,"body":{"dy":14,"rot":10},"head":{"rot":-4},"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":4,"ease":"linear"},{"t":0.4,"x":-34,"body":{"dy":34,"rot":16},"head":{"rot":-8},"fists":[{"dx":-26,"dy":-96,"rot":10},{"dx":-6,"dy":-96,"rot":0}],"tilt":8,"ease":"linear"},{"t":0.46,"x":-32,"body":{"dy":30,"rot":14},"head":{"rot":-6},"fists":[{"dx":-26,"dy":-96,"rot":10},{"dx":-6,"dy":-96,"rot":0}],"tilt":6,"ease":"linear"},{"t":0.54,"x":-26,"body":{"dy":14,"rot":14},"head":{"rot":4},"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":16,"dy":-108,"rot":0}],"tilt":3,"ease":"linear"},{"t":0.58,"x":-18,"body":{"dy":4,"rot":14},"head":{"rot":4},"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":20,"dy":-106,"rot":0}],"tilt":2,"ease":"linear"},{"t":0.64,"x":-40,"body":{"rot":-17},"head":{"rot":-6},"fists":[{"dx":-22,"dy":-116,"rot":6},{"dx":-147,"dy":-118,"rot":0}],"tilt":-6,"ease":"linear"},{"t":0.7,"x":-40,"body":{"rot":-17},"head":{"rot":-6},"fists":[{"dx":-22,"dy":-116,"rot":6},{"dx":-143,"dy":-118,"rot":0}],"tilt":-6,"ease":"linear"},{"t":0.78,"x":0,"body":{"rot":-4},"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":-2,"ease":"linear"},{"t":0.88,"x":0,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":0},{"t":0.99,"x":0,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}]}]},{"face":"left","keys":[{"t":0},{"t":0.22,"x":296.4,"head":{"rot":-2}},{"t":0.3,"x":308.1,"body":{"rot":7},"head":{"rot":6},"fists":[{"dx":19,"dy":-35,"rot":95},{"dx":14,"dy":-20,"rot":40}]},{"t":0.34,"x":343.2,"body":{"rot":-5},"head":{"rot":4},"fists":[{"dx":12,"dy":-41,"rot":88},{"dx":8,"dy":-22,"rot":32}]},{"t":0.4,"x":374.4,"body":{"rot":-10},"head":{"rot":-3},"fists":[{"dx":-20,"dy":-40,"rot":-36},{"dx":-26,"dy":-18,"rot":-30}]},{"t":0.46,"x":366.6,"body":{"dy":-4,"rot":-4},"head":{"rot":2},"fists":[{"dx":-26,"dy":0,"rot":-91},{"dx":-30,"dy":-8,"rot":-40}]},{"t":0.54,"x":343.2,"body":{"rot":2},"head":{"rot":3},"fists":[{"dx":10,"dy":-10,"rot":30},{"dx":8,"dy":-6,"rot":12}]},{"t":0.64,"x":343.2},{"t":0.68,"x":291.2,"body":{"dy":-6,"rot":14},"head":{"rot":12},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.78,"x":285.2,"body":{"rot":8}},{"t":0.9,"x":195,"body":{"rot":2}},{"t":0.99,"x":0}]}]},{"name":"拳手・蓄力重拳","people":2,"len":2.6,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0,"x":0,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}]},{"t":0.08,"x":60,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":-3,"ease":"linear"},{"t":0.18,"x":153,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":-3,"ease":"linear"},{"t":0.26,"x":175,"body":{"dy":8,"rot":14},"head":{"rot":4},"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":24,"dy":-106,"rot":0}],"tilt":3,"ease":"linear"},{"t":0.38,"x":175,"body":{"dy":14,"rot":19},"head":{"rot":7},"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":34,"dy":-100,"rot":0}],"tilt":4,"ease":"linear"},{"t":0.54,"x":177,"body":{"dy":18,"rot":21},"head":{"rot":8},"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":38,"dy":-98,"rot":0}],"tilt":5,"ease":"linear"},{"t":0.6,"x":251,"body":{"dy":0,"rot":-24},"head":{"rot":-9},"fists":[{"dx":-20,"dy":-114,"rot":6},{"dx":-155,"dy":-118,"rot":0}],"tilt":-8,"ease":"linear"},{"t":0.68,"x":251,"body":{"dy":0,"rot":-24},"head":{"rot":-9},"fists":[{"dx":-20,"dy":-114,"rot":6},{"dx":-149,"dy":-118,"rot":0}],"tilt":-8,"ease":"linear"},{"t":0.78,"x":235,"body":{"rot":-8},"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":-3,"ease":"linear"},{"t":0.88,"x":199,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}]},{"t":0.97,"x":0,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}],"tilt":0},{"t":0.99,"x":0,"fists":[{"dx":-38,"dy":-118,"rot":8},{"dx":-10,"dy":-112,"rot":0}]}]},{"face":"left","keys":[{"t":0.6},{"t":0.66,"x":-118,"body":{"dy":-18,"rot":27},"head":{"rot":21},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.8,"x":-70,"body":{"rot":15}},{"t":0.9,"x":-24,"body":{"rot":5}},{"t":0.999}]}]},{"name":"必殺・蓄力","people":2,"len":1.2,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0},{"t":0.22,"body":{"dy":10,"rot":12},"head":{"rot":4},"fists":[{"dx":19,"dy":-35,"rot":95},{"dx":14,"dy":-20,"rot":40}]},{"t":0.5,"body":{"dy":-6,"rot":6},"head":{"rot":-8},"fists":[{"dx":0,"dy":-74,"rot":43},{"dx":6,"dy":-42,"rot":20}]},{"t":0.8,"body":{"dy":-8,"rot":5},"head":{"rot":-9},"fists":[{"dx":0,"dy":-74,"rot":43},{"dx":6,"dy":-42,"rot":20}]},{"t":0.99,"body":{"dy":-8,"rot":5},"head":{"rot":-9},"fists":[{"dx":0,"dy":-74,"rot":43},{"dx":6,"dy":-42,"rot":20}]}]},{"face":"left","keys":[{"t":0},{"t":0.4,"x":-6,"body":{"rot":3},"head":{"rot":2}},{"t":0.999,"x":-10,"body":{"rot":4},"head":{"rot":3}}]}]},{"name":"必殺・蒼月斬","people":2,"len":2.6,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0,"body":{"dy":-8,"rot":5},"head":{"rot":-9},"fists":[{"dx":0,"dy":-74,"rot":43},{"dx":6,"dy":-42,"rot":20}]},{"t":0.12,"x":-46,"body":{"dy":16,"rot":18},"head":{"rot":7},"fists":[{"dx":30,"dy":-52,"rot":128},{"dx":22,"dy":-34,"rot":70}]},{"t":0.27,"x":358.8,"body":{"dy":4,"rot":-16},"head":{"rot":-5},"fists":[{"dx":-24,"dy":-62,"rot":-42},{"dx":-32,"dy":-18,"rot":-36}],"ease":"linear"},{"t":0.33,"x":382.2,"body":{"dy":10,"rot":-28},"head":{"rot":-11},"fists":[{"dx":-34,"dy":8,"rot":-110},{"dx":-38,"dy":-4,"rot":-52}]},{"t":0.56,"x":382.2,"body":{"dy":10,"rot":-28},"head":{"rot":-11},"fists":[{"dx":-34,"dy":8,"rot":-110},{"dx":-38,"dy":-4,"rot":-52}]},{"t":0.68,"x":390,"body":{"rot":-6}},{"t":0.84,"x":195},{"t":0.99}]},{"face":"left","keys":[{"t":0,"x":-10,"body":{"rot":4},"head":{"rot":3}},{"t":0.3,"x":-10,"body":{"rot":4},"head":{"rot":3}},{"t":0.38,"x":-130,"body":{"dy":-22,"rot":30},"head":{"rot":24},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.62,"x":-70,"body":{"rot":12}},{"t":0.8,"x":-20,"body":{"rot":4}},{"t":0.999}]}]},{"name":"必殺・星穹吟唱","people":2,"len":1.2,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0},{"t":0.15,"x":-12,"body":{"dy":2,"rot":2},"head":{"rot":-3},"fists":[{"dx":-18,"dy":-84,"rot":55},{"dx":-12,"dy":-86,"rot":45}]},{"t":0.35,"x":-16,"body":{"dy":4,"rot":3},"head":{"rot":-3},"fists":[{"dx":-18,"dy":-84,"rot":55},{"dx":-12,"dy":-86,"rot":45}]},{"t":0.62,"x":-22,"body":{"dy":-6,"rot":-2},"head":{"rot":-3},"fists":[{"dx":-22,"dy":-98,"rot":65},{"dx":-16,"dy":-100,"rot":55}]},{"t":0.99,"x":-22,"body":{"dy":5,"rot":3},"head":{"rot":-3},"fists":[{"dx":-18,"dy":-84,"rot":55},{"dx":-12,"dy":-86,"rot":45}]}]},{"face":"left","keys":[{"t":0},{"t":0.999}]}]},{"name":"必殺・星穹墜落","people":2,"len":2.6,"loop":"once","gap":560,"tracks":[{"face":"right","keys":[{"t":0,"x":-22,"body":{"dy":5,"rot":3},"head":{"rot":-3},"fists":[{"dx":-18,"dy":-84,"rot":55},{"dx":-12,"dy":-86,"rot":45}]},{"t":0.12,"x":-22,"body":{"dy":5,"rot":3},"head":{"rot":-3},"fists":[{"dx":-18,"dy":-84,"rot":55},{"dx":-12,"dy":-86,"rot":45}]},{"t":0.22,"x":-24,"body":{"dy":-6,"rot":-2},"head":{"rot":-3},"fists":[{"dx":-22,"dy":-98,"rot":65},{"dx":-16,"dy":-100,"rot":55}]},{"t":0.3,"x":-30,"body":{"dy":0,"rot":-5},"head":{"rot":-1},"fists":[{"dx":-38,"dy":-50,"rot":-72},{"dx":-36,"dy":-46,"rot":-72}],"ease":"linear"},{"t":0.6,"x":-30,"body":{"rot":-3},"fists":[{"dx":-38,"dy":-50,"rot":-72},{"dx":-36,"dy":-46,"rot":-72}]},{"t":0.8,"x":-14,"fists":[{"dx":-10,"dy":-20,"rot":0},{"dx":0,"dy":-10,"rot":0}]},{"t":0.99}]},{"face":"left","keys":[{"t":0.4},{"t":0.44,"x":-40,"body":{"dy":-6,"rot":14},"head":{"rot":10},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.5,"x":-70,"body":{"dy":-12,"rot":22},"head":{"rot":16},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.57,"x":-120,"body":{"dy":-20,"rot":30},"head":{"rot":22},"fists":[{"dx":10,"dy":0,"rot":14},{"dx":12,"dy":-4,"rot":10}]},{"t":0.66,"x":-80,"body":{"rot":14}},{"t":0.8,"x":-30,"body":{"rot":6}},{"t":0.9,"x":-8,"body":{"rot":2}},{"t":0.999}]}]}],"objects":{},"props":{}};

// stage/weapons.js

window.BATTLE_ARM = {
    sword: '<path d="M-9-20L-9-100L0-124L9-100L9-20Z" fill="#cfdde9" stroke="#33465d" stroke-width="3" stroke-linejoin="round"/><path d="M0-118V-26" stroke="#fff" stroke-width="2"/><rect x="-6" y="-20" width="12" height="44" rx="4" fill="#4a3540" stroke="#d6af69" stroke-width="2"/><path d="M-22-24Q0-16 22-24L20-15Q0-8-20-15Z" fill="#dfb66d" stroke="#6e4a38" stroke-width="2"/><circle cy="25" r="7" fill="#e4b970" stroke="#61462d" stroke-width="2"/>',
    jian: '<path d="M-5.5-18L-5-112L0-126L5-112L5.5-18Z" fill="#e3edf2" stroke="#3b4d5a" stroke-width="2.6" stroke-linejoin="round"/><path d="M0-118V-22" stroke="#9db4c2" stroke-width="1.6"/><path d="M-14-20Q0-28 14-20L10-12H-10Z" fill="#c9a35a" stroke="#5d4323" stroke-width="2"/><rect x="-5" y="-13" width="10" height="36" rx="3" fill="#7a2d26" stroke="#3d1512" stroke-width="2"/><path d="M0 24C-8 36 6 44-2 58M0 24C4 38 10 42 6 56" fill="none" stroke="#c8452f" stroke-width="3" stroke-linecap="round"/>',
    dao: '<path d="M-7-18L-9-92Q-6-116 16-122Q12-70 8-18Z" fill="#cdd6da" stroke="#3a464d" stroke-width="2.8" stroke-linejoin="round"/><path d="M8-26Q12-72 12-108" fill="none" stroke="#fff" stroke-width="2"/><rect x="-15" y="-20" width="30" height="7" rx="3" fill="#a8783c" stroke="#4d3417" stroke-width="2"/><rect x="-5" y="-13" width="10" height="36" rx="3" fill="#2f2320" stroke="#140d0b" stroke-width="2"/>',
    baton: '<rect x="-6" y="-112" width="12" height="96" rx="6" fill="#28333e" stroke="#0f151b" stroke-width="2.6"/><rect x="-6" y="-104" width="12" height="7" fill="#8fd3e8"/><rect x="-6" y="-84" width="12" height="4" fill="#8fd3e8"/><path d="M-2-108V-22" stroke="#7d93a3" stroke-width="2"/><rect x="-7" y="-18" width="14" height="42" rx="5" fill="#151b21" stroke="#4e6070" stroke-width="2"/>',
    staff: '<rect x="-4.5" y="-118" width="9" height="168" rx="4" fill="#6b4a35" stroke="#2c1c13" stroke-width="2.4"/><path d="M-15-118Q-19-146 0-152Q19-146 15-118Q8-132 0-132Q-8-132-15-118Z" fill="#d6b069" stroke="#5d4323" stroke-width="2.4"/><circle cy="-134" r="8.5" fill="#bff3e4" stroke="#3c7f73" stroke-width="2"/>',
    pipe: '<rect x="-5" y="-108" width="10" height="130" rx="3" fill="#8d8f90" stroke="#36393b" stroke-width="2.6"/><rect x="-9" y="-112" width="18" height="16" rx="3" fill="#6d5748" stroke="#2f241d" stroke-width="2.4"/><path d="M-2-90V16" stroke="#c6c9ca" stroke-width="2"/>',
    crowbar: '<path d="M-5 26V-92Q-5-118 15-119Q27-119 30-108L23-104Q20-109 14-108Q6-107 6-92V26Q0 34-5 26Z" fill="#a83c2e" stroke="#3f1712" stroke-width="2.6" stroke-linejoin="round"/><path d="M-1-92V18" stroke="#d9705c" stroke-width="2"/><path d="M30-108L23-104M27-117L21-111" stroke="#3f1712" stroke-width="2"/><rect x="-7" y="-16" width="15" height="30" rx="3" fill="#3a3a38" stroke="#1d1c1b" stroke-width="2"/><path d="M-7-8L8-12M-7 0L8-4M-7 8L8 4" stroke="#6d6b66" stroke-width="1.8"/>',
    bat: '<path d="M-4.5 26L-5-14Q-6-44-11-72Q-14-100-9-114Q0-125 9-114Q14-100 11-72Q6-44 5-14L4.5 26Z" fill="#c08e55" stroke="#4a3018" stroke-width="2.8" stroke-linejoin="round"/><path d="M-5-108Q-8-88-4-62" fill="none" stroke="#ecc48c" stroke-width="2.4" stroke-linecap="round"/><rect x="-8" y="26" width="16" height="7" rx="3.5" fill="#8a5f32" stroke="#4a3018" stroke-width="2"/><path d="M-13-92L13-84M-12.5-80L12-72" stroke="#d8d2c4" stroke-width="5"/><path d="M-13-94.500L13-86.500M-12.500-77.500L12-69.500" stroke="#6d675b" stroke-width="1.2"/><path d="M12-104l9-4M-12-103l-9-5M13-96l8 0" stroke="#4d545a" stroke-width="3.2" stroke-linecap="round"/>',
    knife: '<path d="M-6-18L-6-58Q-5-74 5-82Q8-62 7-18Z" fill="#d4dbdd" stroke="#3a4145" stroke-width="2.4" stroke-linejoin="round"/><path d="M4-24Q5-52 3.500-70" fill="none" stroke="#fff" stroke-width="1.8"/><path d="M-6-28h4M-6-34h4M-6-40h4" stroke="#3a4145" stroke-width="1.6"/><rect x="-11" y="-20" width="22" height="6" rx="2.500" fill="#5b5148" stroke="#26201b" stroke-width="2"/><rect x="-6" y="-14" width="12" height="36" rx="4" fill="#7b5a3c" stroke="#33231a" stroke-width="2"/><path d="M-6-4L6-8M-6 4L6 0M-6 12L6 8" stroke="#c8b48f" stroke-width="2"/>',
    cleaver: '<path d="M-10-18H20Q24-18 24-24V-78Q24-83 18-83H-8Q-12-83-12-78Z" fill="#c7cfd1" stroke="#394044" stroke-width="2.800" stroke-linejoin="round"/><path d="M19-24V-77" stroke="#fff" stroke-width="2.400"/><circle cx="-3" cy="-73" r="4" fill="#394044"/><path d="M-6-50Q2-44 4-32M10-66q4 6 1 12" fill="none" stroke="#a7764f" stroke-width="2" stroke-linecap="round" opacity=".8"/><rect x="-7" y="-18" width="13" height="42" rx="4.500" fill="#6e4a30" stroke="#2d1c12" stroke-width="2.200"/><circle cx="-.5" cy="-8" r="2" fill="#d9bf8b"/><circle cx="-.5" cy="12" r="2" fill="#d9bf8b"/>',
    machete: '<path d="M-6-18L-7-60Q-9-100 4-120Q20-108 19-86Q17-60 9-46L8-18Z" fill="#b9c0bf" stroke="#343a3b" stroke-width="2.800" stroke-linejoin="round"/><path d="M14-98Q15-72 6-48" fill="none" stroke="#f3f6f5" stroke-width="2.200" stroke-linecap="round"/><path d="M-5-70q5 6 1 14M-3-96q5 3 4 9" fill="none" stroke="#a66b45" stroke-width="2.200" stroke-linecap="round" opacity=".85"/><path d="M-10-18H12" stroke="#343a3b" stroke-width="5" stroke-linecap="round"/><path d="M-6-14H7V18Q12 24 6 27Q-7 26-6 18Z" fill="#4d463b" stroke="#201c17" stroke-width="2.200"/><path d="M-6-4L7-8M-6 5L7 1M-6 14L7 10" stroke="#a99a78" stroke-width="2.200"/>',
    axe: '<path d="M-5.500 46L-4.500-112Q0-117 5-112L6 46Q0 52-5.500 46Z" fill="#a9743f" stroke="#43290f" stroke-width="2.600"/><path d="M-1-104V-20" stroke="#dba868" stroke-width="2"/><path d="M-7-110H8Q30-116 40-124Q46-96 38-66Q26-78 8-82H-7L-22-92V-100Z" fill="#b63b2b" stroke="#3f1510" stroke-width="2.800" stroke-linejoin="round"/><path d="M34-120Q46-96 38-66Q32-72 29-74Q35-96 28-113Z" fill="#dfe5e5" stroke="#3f4648" stroke-width="2"/><path d="M-4-104H18" stroke="#e8806c" stroke-width="2.400" stroke-linecap="round"/><rect x="-7" y="-14" width="15" height="34" rx="3" fill="#36332f" stroke="#1b1917" stroke-width="2"/>',
    pistol: '<path d="M-9-10L-8-70Q-8-75-3-75H8Q12-75 12-70V-12Z" fill="#565d61" stroke="#1d2022" stroke-width="2.600" stroke-linejoin="round"/><path d="M8-70V-18" stroke="#98a1a5" stroke-width="2.200"/><path d="M-8-26H12M-8-32H4M-8-38H4" stroke="#1d2022" stroke-width="1.600"/><path d="M-9-10H12L30-2Q34 2 31 8L26 16Q22 20 17 17L-5 6Z" fill="#7a5638" stroke="#2c1c10" stroke-width="2.600" stroke-linejoin="round"/><path d="M12-12Q24-22 14-30" fill="none" stroke="#1d2022" stroke-width="2.600"/><rect x="-2" y="-81" width="8" height="7" fill="#2b2f31"/>',
    shotgun: '<path d="M-8-6V-108Q-8-112-4-112H8Q12-112 12-108V-6Z" fill="#5d6468" stroke="#1d2022" stroke-width="2.600"/><path d="M2-112V-20" stroke="#1d2022" stroke-width="2"/><path d="M-4-104V-24M7-104V-24" stroke="#9aa3a7" stroke-width="1.800"/><rect x="-11" y="-62" width="26" height="26" rx="4" fill="#8a5f38" stroke="#33200f" stroke-width="2.400"/><path d="M-11-54H15M-11-46H15" stroke="#33200f" stroke-width="1.500"/><path d="M-9-8H13L16 8Q24 26 23 48Q10 56-2 48Q0 26-9 6Z" fill="#7a5130" stroke="#2c1a0c" stroke-width="2.600" stroke-linejoin="round"/><path d="M-10-18H14M-9-86H13" stroke="#c9b27c" stroke-width="4"/>',
    crossbow: '<path d="M-6 40V-84H6V40Q0 46-6 40Z" fill="#80603f" stroke="#33220f" stroke-width="2.600"/><path d="M-48-54Q-30-84 0-82Q30-84 48-54" fill="none" stroke="#2f3335" stroke-width="10" stroke-linecap="round"/><path d="M-48-54Q-30-84 0-82Q30-84 48-54" fill="none" stroke="#8b9498" stroke-width="5" stroke-linecap="round"/><path d="M-48-54L0-34L48-54" fill="none" stroke="#eee3c8" stroke-width="2.200"/><path d="M0-30V-108" stroke="#cbb27e" stroke-width="4"/><path d="M0-122L-6-104H6Z" fill="#d6dcde" stroke="#33393b" stroke-width="2" stroke-linejoin="round"/><path d="M6 2Q18 8 8 18" fill="none" stroke="#2f3335" stroke-width="3"/>',
    knuckle: '<path d="M-25-18Q-22-30-6-31H10Q25-29 27-14V10Q24 26 8 27H-9Q-24 25-26 9Z" fill="#7d6148" stroke="#2f2015" stroke-width="2.800"/><path d="M-24-14Q0-22 26-13V4Q0-5-26 4Z" fill="#8d979b" stroke="#2b3235" stroke-width="2.400"/><path d="M-20-12l5-9 5 7M-6-15l5-9 5 9M8-15l6-8 5 10" fill="#c7d0d3" stroke="#2b3235" stroke-width="2" stroke-linejoin="round"/><path d="M-22 14Q0 6 24 14" fill="none" stroke="#c9b48c" stroke-width="3.400"/>' };
window.BATTLE_HOLD = { staff: -14, axe: -66, crowbar: -62, bat: -62, cleaver: -56, machete: -56, pistol: -90, shotgun: -88, crossbow: -90, knuckle: 0 };
window.BATTLE_WORN = { knuckle: 1 };
window.BATTLE_SIZE = { pistol: 1.3, knife: 1.25, cleaver: 1.25, machete: 1.12, shotgun: 1.12, axe: 1.1, bat: 1.1, crowbar: 1.1 };
window.BATTLE_REACH = { pistol: 104, shotgun: 126, crossbow: 118 };

// stage/dolls.js
window.BATTLE_DOLLS={"a_ally2":{"grip":{"x":190.20121958532116,"y":319.84543460936544},"farBox":{"x":172.52833557128906,"y":285.132568359375,"width":63.34429931640625,"height":60.047607421875},"foot":368.6400146484375,"layers":[{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":true,"x":61,"y":24,"w":287,"h":243,"sx":433,"sy":0,"sw":431,"sh":365},{"role":"still","base":"","back":false,"x":153,"y":237,"w":105,"h":111,"sx":576,"sy":837,"sw":158,"sh":167},{"role":"far","base":"","back":false,"x":167,"y":280,"w":74,"h":71,"sx":837,"sy":837,"sw":111,"sh":107},{"role":"still","base":"","back":false,"x":166,"y":200,"w":66,"h":107,"sx":736,"sy":837,"sw":99,"sh":161},{"role":"body","base":"","back":false,"x":141,"y":235,"w":120,"h":139,"sx":0,"sy":837,"sw":180,"sh":209},{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":false,"x":61,"y":5,"w":287,"h":262,"sx":0,"sy":0,"sw":431,"sh":393},{"role":"hand","base":"","back":false,"x":153,"y":284,"w":74,"h":71,"sx":0,"sy":1048,"sw":111,"sh":107}],"steps":[{"x":135,"y":239,"w":130,"h":135,"sx":182,"sy":837,"sw":195,"sh":203},{"x":138,"y":229,"w":124,"h":144,"sx":0,"sy":619,"sw":186,"sh":216},{"x":139,"y":226,"w":122,"h":143,"sx":376,"sy":619,"sw":183,"sh":215},{"x":139,"y":224,"w":122,"h":143,"sx":561,"sy":619,"sw":183,"sh":215},{"x":139,"y":226,"w":122,"h":143,"sx":746,"sy":619,"sw":183,"sh":215},{"x":138,"y":229,"w":124,"h":144,"sx":188,"sy":619,"sw":186,"sh":216},{"x":135,"y":239,"w":130,"h":135,"sx":379,"sy":837,"sw":195,"sh":203},{"x":138,"y":229,"w":124,"h":145,"sx":555,"sy":395,"sw":186,"sh":218},{"x":139,"y":226,"w":122,"h":146,"sx":185,"sy":395,"sw":183,"sh":219},{"x":139,"y":224,"w":122,"h":148,"sx":0,"sy":395,"sw":183,"sh":222},{"x":139,"y":226,"w":122,"h":146,"sx":370,"sy":395,"sw":183,"sh":219},{"x":138,"y":229,"w":124,"h":145,"sx":743,"sy":395,"sw":186,"sh":218}]},"a_foe2":{"grip":{"x":190.20121958532116,"y":319.84543460936544},"farBox":{"x":172.52833557128906,"y":285.132568359375,"width":63.34429931640625,"height":60.047607421875},"foot":368.6400146484375,"layers":[{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":true,"x":71,"y":18,"w":277,"h":238,"sx":418,"sy":0,"sw":416,"sh":357},{"role":"still","base":"","back":false,"x":153,"y":237,"w":105,"h":111,"sx":394,"sy":809,"sw":158,"sh":167},{"role":"far","base":"","back":false,"x":167,"y":280,"w":74,"h":71,"sx":655,"sy":809,"sw":111,"sh":107},{"role":"still","base":"","back":false,"x":166,"y":200,"w":66,"h":107,"sx":554,"sy":809,"sw":99,"sh":161},{"role":"body","base":"","back":false,"x":141,"y":235,"w":120,"h":139,"sx":743,"sy":591,"sw":180,"sh":209},{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":false,"x":71,"y":18,"w":277,"h":245,"sx":0,"sy":0,"sw":416,"sh":368},{"role":"hand","base":"","back":false,"x":153,"y":284,"w":74,"h":71,"sx":768,"sy":809,"sw":111,"sh":107}],"steps":[{"x":135,"y":239,"w":130,"h":135,"sx":0,"sy":809,"sw":195,"sh":203},{"x":138,"y":229,"w":124,"h":144,"sx":746,"sy":370,"sw":186,"sh":216},{"x":139,"y":226,"w":122,"h":143,"sx":188,"sy":591,"sw":183,"sh":215},{"x":139,"y":224,"w":122,"h":143,"sx":373,"sy":591,"sw":183,"sh":215},{"x":139,"y":226,"w":122,"h":143,"sx":558,"sy":591,"sw":183,"sh":215},{"x":138,"y":229,"w":124,"h":144,"sx":0,"sy":591,"sw":186,"sh":216},{"x":135,"y":239,"w":130,"h":135,"sx":197,"sy":809,"sw":195,"sh":203},{"x":138,"y":229,"w":124,"h":145,"sx":370,"sy":370,"sw":186,"sh":218},{"x":139,"y":226,"w":122,"h":146,"sx":0,"sy":370,"sw":183,"sh":219},{"x":139,"y":224,"w":122,"h":148,"sx":836,"sy":0,"sw":183,"sh":222},{"x":139,"y":226,"w":122,"h":146,"sx":185,"sy":370,"sw":183,"sh":219},{"x":138,"y":229,"w":124,"h":145,"sx":558,"sy":370,"sw":186,"sh":218}]},"a_foe1":{"grip":{"x":190.20121958532116,"y":319.84543460936544},"farBox":{"x":172.52833557128906,"y":285.132568359375,"width":63.34429931640625,"height":60.047607421875},"foot":368.6400146484375,"layers":[{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":true,"x":63,"y":6,"w":288,"h":322,"sx":0,"sy":0,"sw":432,"sh":483},{"role":"still","base":"","back":false,"x":153,"y":237,"w":105,"h":111,"sx":576,"sy":927,"sw":158,"sh":167},{"role":"far","base":"","back":false,"x":167,"y":280,"w":74,"h":71,"sx":837,"sy":927,"sw":111,"sh":107},{"role":"still","base":"","back":false,"x":166,"y":200,"w":66,"h":107,"sx":736,"sy":927,"sw":99,"sh":161},{"role":"body","base":"","back":false,"x":141,"y":235,"w":120,"h":139,"sx":0,"sy":927,"sw":180,"sh":209},{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":false,"x":63,"y":6,"w":288,"h":322,"sx":434,"sy":0,"sw":432,"sh":483},{"role":"hand","base":"","back":false,"x":153,"y":284,"w":74,"h":71,"sx":0,"sy":1138,"sw":111,"sh":107}],"steps":[{"x":135,"y":239,"w":130,"h":135,"sx":182,"sy":927,"sw":195,"sh":203},{"x":138,"y":229,"w":124,"h":144,"sx":0,"sy":709,"sw":186,"sh":216},{"x":139,"y":226,"w":122,"h":143,"sx":376,"sy":709,"sw":183,"sh":215},{"x":139,"y":224,"w":122,"h":143,"sx":561,"sy":709,"sw":183,"sh":215},{"x":139,"y":226,"w":122,"h":143,"sx":746,"sy":709,"sw":183,"sh":215},{"x":138,"y":229,"w":124,"h":144,"sx":188,"sy":709,"sw":186,"sh":216},{"x":135,"y":239,"w":130,"h":135,"sx":379,"sy":927,"sw":195,"sh":203},{"x":138,"y":229,"w":124,"h":145,"sx":555,"sy":485,"sw":186,"sh":218},{"x":139,"y":226,"w":122,"h":146,"sx":185,"sy":485,"sw":183,"sh":219},{"x":139,"y":224,"w":122,"h":148,"sx":0,"sy":485,"sw":183,"sh":222},{"x":139,"y":226,"w":122,"h":146,"sx":370,"sy":485,"sw":183,"sh":219},{"x":138,"y":229,"w":124,"h":145,"sx":743,"sy":485,"sw":186,"sh":218}]},"a_ally1":{"grip":{"x":190.20121958532116,"y":319.84543460936544},"farBox":{"x":172.52833557128906,"y":285.132568359375,"width":63.34429931640625,"height":60.047607421875},"foot":368.6400146484375,"layers":[{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":true,"x":57,"y":-11,"w":323,"h":385,"sx":0,"sy":0,"sw":485,"sh":578},{"role":"still","base":"","back":false,"x":153,"y":237,"w":105,"h":111,"sx":576,"sy":1022,"sw":158,"sh":167},{"role":"far","base":"","back":false,"x":167,"y":280,"w":74,"h":71,"sx":837,"sy":1022,"sw":111,"sh":107},{"role":"still","base":"","back":false,"x":166,"y":200,"w":66,"h":107,"sx":736,"sy":1022,"sw":99,"sh":161},{"role":"body","base":"","back":false,"x":141,"y":235,"w":120,"h":139,"sx":0,"sy":1022,"sw":180,"sh":209},{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":false,"x":57,"y":-11,"w":323,"h":385,"sx":487,"sy":0,"sw":485,"sh":578},{"role":"hand","base":"","back":false,"x":153,"y":284,"w":74,"h":71,"sx":0,"sy":1233,"sw":111,"sh":107}],"steps":[{"x":135,"y":239,"w":130,"h":135,"sx":182,"sy":1022,"sw":195,"sh":203},{"x":138,"y":229,"w":124,"h":144,"sx":0,"sy":804,"sw":186,"sh":216},{"x":139,"y":226,"w":122,"h":143,"sx":376,"sy":804,"sw":183,"sh":215},{"x":139,"y":224,"w":122,"h":143,"sx":561,"sy":804,"sw":183,"sh":215},{"x":139,"y":226,"w":122,"h":143,"sx":746,"sy":804,"sw":183,"sh":215},{"x":138,"y":229,"w":124,"h":144,"sx":188,"sy":804,"sw":186,"sh":216},{"x":135,"y":239,"w":130,"h":135,"sx":379,"sy":1022,"sw":195,"sh":203},{"x":138,"y":229,"w":124,"h":145,"sx":555,"sy":580,"sw":186,"sh":218},{"x":139,"y":226,"w":122,"h":146,"sx":185,"sy":580,"sw":183,"sh":219},{"x":139,"y":224,"w":122,"h":148,"sx":0,"sy":580,"sw":183,"sh":222},{"x":139,"y":226,"w":122,"h":146,"sx":370,"sy":580,"sw":183,"sh":219},{"x":138,"y":229,"w":124,"h":145,"sx":743,"sy":580,"sw":186,"sh":218}]},"a_foe3":{"grip":{"x":190.20121958532116,"y":319.84543460936544},"farBox":{"x":172.52833557128906,"y":285.132568359375,"width":63.34429931640625,"height":60.047607421875},"foot":368.6400146484375,"layers":[{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":true,"x":50,"y":-5,"w":326,"h":311,"sx":0,"sy":0,"sw":489,"sh":467},{"role":"still","base":"","back":false,"x":153,"y":237,"w":105,"h":111,"sx":576,"sy":911,"sw":158,"sh":167},{"role":"far","base":"","back":false,"x":167,"y":280,"w":74,"h":71,"sx":837,"sy":911,"sw":111,"sh":107},{"role":"still","base":"","back":false,"x":166,"y":200,"w":66,"h":107,"sx":736,"sy":911,"sw":99,"sh":161},{"role":"body","base":"","back":false,"x":141,"y":235,"w":120,"h":139,"sx":0,"sy":911,"sw":180,"sh":209},{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":false,"x":50,"y":-5,"w":326,"h":311,"sx":491,"sy":0,"sw":489,"sh":467},{"role":"hand","base":"","back":false,"x":153,"y":284,"w":74,"h":71,"sx":0,"sy":1122,"sw":111,"sh":107}],"steps":[{"x":135,"y":239,"w":130,"h":135,"sx":182,"sy":911,"sw":195,"sh":203},{"x":138,"y":229,"w":124,"h":144,"sx":0,"sy":693,"sw":186,"sh":216},{"x":139,"y":226,"w":122,"h":143,"sx":376,"sy":693,"sw":183,"sh":215},{"x":139,"y":224,"w":122,"h":143,"sx":561,"sy":693,"sw":183,"sh":215},{"x":139,"y":226,"w":122,"h":143,"sx":746,"sy":693,"sw":183,"sh":215},{"x":138,"y":229,"w":124,"h":144,"sx":188,"sy":693,"sw":186,"sh":216},{"x":135,"y":239,"w":130,"h":135,"sx":379,"sy":911,"sw":195,"sh":203},{"x":138,"y":229,"w":124,"h":145,"sx":555,"sy":469,"sw":186,"sh":218},{"x":139,"y":226,"w":122,"h":146,"sx":185,"sy":469,"sw":183,"sh":219},{"x":139,"y":224,"w":122,"h":148,"sx":0,"sy":469,"sw":183,"sh":222},{"x":139,"y":226,"w":122,"h":146,"sx":370,"sy":469,"sw":183,"sh":219},{"x":138,"y":229,"w":124,"h":145,"sx":743,"sy":469,"sw":186,"sh":218}]},"m_ally1":{"grip":{"x":190.20121958532116,"y":319.84543460936544},"farBox":{"x":172.52833557128906,"y":285.132568359375,"width":63.34429931640625,"height":60.047607421875},"foot":367.6400146484375,"layers":[{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":true,"x":91,"y":36,"w":253,"h":245,"sx":416,"sy":0,"sw":380,"sh":368},{"role":"still","base":"","back":false,"x":149,"y":237,"w":103,"h":96,"sx":280,"sy":840,"sw":155,"sh":144},{"role":"far","base":"","back":false,"x":167,"y":280,"w":74,"h":71,"sx":437,"sy":840,"sw":111,"sh":107},{"role":"still","base":"","back":false,"x":166,"y":200,"w":66,"h":107,"sx":179,"sy":840,"sw":99,"sh":161},{"role":"body","base":"","back":false,"x":145,"y":237,"w":109,"h":136,"sx":679,"sy":626,"sw":164,"sh":204},{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":false,"x":68,"y":10,"w":276,"h":271,"sx":0,"sy":0,"sw":414,"sh":407},{"role":"hand","base":"","back":false,"x":153,"y":284,"w":74,"h":71,"sx":550,"sy":840,"sw":111,"sh":107}],"steps":[{"x":140,"y":241,"w":118,"h":132,"sx":845,"sy":626,"sw":177,"sh":198},{"x":142,"y":231,"w":113,"h":141,"sx":684,"sy":409,"sw":170,"sh":212},{"x":143,"y":228,"w":111,"h":139,"sx":172,"sy":626,"sw":167,"sh":209},{"x":143,"y":227,"w":111,"h":139,"sx":341,"sy":626,"sw":167,"sh":209},{"x":143,"y":228,"w":111,"h":139,"sx":510,"sy":626,"sw":167,"sh":209},{"x":142,"y":231,"w":113,"h":141,"sx":0,"sy":626,"sw":170,"sh":212},{"x":140,"y":241,"w":118,"h":132,"sx":0,"sy":840,"sw":177,"sh":198},{"x":142,"y":231,"w":113,"h":142,"sx":340,"sy":409,"sw":170,"sh":213},{"x":143,"y":228,"w":112,"h":143,"sx":0,"sy":409,"sw":168,"sh":215},{"x":143,"y":227,"w":112,"h":144,"sx":798,"sy":0,"sw":168,"sh":216},{"x":143,"y":228,"w":112,"h":143,"sx":170,"sy":409,"sw":168,"sh":215},{"x":142,"y":231,"w":113,"h":142,"sx":512,"sy":409,"sw":170,"sh":213}]},"m_foe1":{"grip":{"x":190.20121958532116,"y":319.84543460936544},"farBox":{"x":172.52833557128906,"y":285.132568359375,"width":63.34429931640625,"height":60.047607421875},"foot":368.6400146484375,"layers":[{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":true,"x":90,"y":33,"w":220,"h":224,"sx":338,"sy":0,"sw":330,"sh":336},{"role":"still","base":"","back":false,"x":146,"y":238,"w":105,"h":89,"sx":282,"sy":776,"sw":158,"sh":134},{"role":"far","base":"","back":false,"x":167,"y":280,"w":74,"h":71,"sx":442,"sy":776,"sw":111,"sh":107},{"role":"still","base":"","back":false,"x":166,"y":200,"w":66,"h":107,"sx":181,"sy":776,"sw":99,"sh":161},{"role":"body","base":"","back":false,"x":145,"y":238,"w":109,"h":136,"sx":510,"sy":564,"sw":164,"sh":204},{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":false,"x":86,"y":33,"w":224,"h":230,"sx":0,"sy":0,"sw":336,"sh":345},{"role":"hand","base":"","back":false,"x":153,"y":284,"w":74,"h":71,"sx":555,"sy":776,"sw":111,"sh":107}],"steps":[{"x":139,"y":242,"w":119,"h":132,"sx":676,"sy":564,"sw":179,"sh":198},{"x":142,"y":232,"w":113,"h":141,"sx":516,"sy":347,"sw":170,"sh":212},{"x":142,"y":229,"w":112,"h":139,"sx":170,"sy":564,"sw":168,"sh":209},{"x":142,"y":227,"w":112,"h":140,"sx":0,"sy":564,"sw":168,"sh":210},{"x":142,"y":229,"w":112,"h":139,"sx":340,"sy":564,"sw":168,"sh":209},{"x":142,"y":232,"w":113,"h":141,"sx":688,"sy":347,"sw":170,"sh":212},{"x":139,"y":242,"w":119,"h":132,"sx":0,"sy":776,"sw":179,"sh":198},{"x":142,"y":232,"w":113,"h":142,"sx":172,"sy":347,"sw":170,"sh":213},{"x":142,"y":229,"w":113,"h":143,"sx":842,"sy":0,"sw":170,"sh":215},{"x":142,"y":227,"w":113,"h":145,"sx":670,"sy":0,"sw":170,"sh":218},{"x":142,"y":229,"w":113,"h":143,"sx":0,"sy":347,"sw":170,"sh":215},{"x":142,"y":232,"w":113,"h":142,"sx":344,"sy":347,"sw":170,"sh":213}]},"a_hero":{"grip":{"x":190.20121958532116,"y":319.84543460936544},"farBox":{"x":172.52833557128906,"y":285.132568359375,"width":63.34429931640625,"height":60.047607421875},"foot":368.6400146484375,"layers":[{"role":"still","base":"","back":false,"x":153,"y":237,"w":105,"h":111,"sx":576,"sy":875,"sw":158,"sh":167},{"role":"far","base":"","back":false,"x":167,"y":280,"w":74,"h":71,"sx":837,"sy":875,"sw":111,"sh":107},{"role":"still","base":"","back":false,"x":166,"y":200,"w":66,"h":107,"sx":736,"sy":875,"sw":99,"sh":161},{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":true,"x":59,"y":28,"w":307,"h":246,"sx":470,"sy":0,"sw":461,"sh":369},{"role":"body","base":"","back":false,"x":141,"y":235,"w":120,"h":139,"sx":0,"sy":875,"sw":180,"sh":209},{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":false,"x":54,"y":-13,"w":312,"h":287,"sx":0,"sy":0,"sw":468,"sh":431},{"role":"hand","base":"","back":false,"x":153,"y":284,"w":74,"h":71,"sx":0,"sy":1086,"sw":111,"sh":107}],"steps":[{"x":135,"y":239,"w":130,"h":135,"sx":182,"sy":875,"sw":195,"sh":203},{"x":138,"y":229,"w":124,"h":144,"sx":0,"sy":657,"sw":186,"sh":216},{"x":139,"y":226,"w":122,"h":143,"sx":376,"sy":657,"sw":183,"sh":215},{"x":139,"y":224,"w":122,"h":143,"sx":561,"sy":657,"sw":183,"sh":215},{"x":139,"y":226,"w":122,"h":143,"sx":746,"sy":657,"sw":183,"sh":215},{"x":138,"y":229,"w":124,"h":144,"sx":188,"sy":657,"sw":186,"sh":216},{"x":135,"y":239,"w":130,"h":135,"sx":379,"sy":875,"sw":195,"sh":203},{"x":138,"y":229,"w":124,"h":145,"sx":555,"sy":433,"sw":186,"sh":218},{"x":139,"y":226,"w":122,"h":146,"sx":185,"sy":433,"sw":183,"sh":219},{"x":139,"y":224,"w":122,"h":148,"sx":0,"sy":433,"sw":183,"sh":222},{"x":139,"y":226,"w":122,"h":146,"sx":370,"sy":433,"sw":183,"sh":219},{"x":138,"y":229,"w":124,"h":145,"sx":743,"sy":433,"sw":186,"sh":218}]},"m_foe2":{"grip":{"x":190.20121958532116,"y":319.84543460936544},"farBox":{"x":172.52833557128906,"y":285.132568359375,"width":63.34429931640625,"height":60.047607421875},"foot":368.6400146484375,"layers":[{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":true,"x":60,"y":16,"w":300,"h":264,"sx":0,"sy":0,"sw":450,"sh":396},{"role":"far","base":"","back":false,"x":167,"y":280,"w":74,"h":71,"sx":459,"sy":830,"sw":111,"sh":107},{"role":"still","base":"","back":false,"x":166,"y":200,"w":66,"h":107,"sx":358,"sy":830,"sw":99,"sh":161},{"role":"body","base":"","back":false,"x":145,"y":238,"w":109,"h":136,"sx":851,"sy":616,"sw":164,"sh":204},{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":false,"x":59,"y":16,"w":301,"h":264,"sx":452,"sy":0,"sw":452,"sh":396},{"role":"hand","base":"","back":false,"x":153,"y":284,"w":74,"h":71,"sx":572,"sy":830,"sw":111,"sh":107}],"steps":[{"x":140,"y":242,"w":118,"h":132,"sx":0,"sy":830,"sw":177,"sh":198},{"x":142,"y":232,"w":113,"h":141,"sx":0,"sy":616,"sw":170,"sh":212},{"x":143,"y":229,"w":111,"h":139,"sx":344,"sy":616,"sw":167,"sh":209},{"x":143,"y":228,"w":111,"h":139,"sx":513,"sy":616,"sw":167,"sh":209},{"x":143,"y":229,"w":111,"h":139,"sx":682,"sy":616,"sw":167,"sh":209},{"x":142,"y":232,"w":113,"h":141,"sx":172,"sy":616,"sw":170,"sh":212},{"x":140,"y":242,"w":118,"h":132,"sx":179,"sy":830,"sw":177,"sh":198},{"x":142,"y":232,"w":113,"h":142,"sx":510,"sy":398,"sw":170,"sh":213},{"x":143,"y":229,"w":112,"h":143,"sx":170,"sy":398,"sw":168,"sh":215},{"x":143,"y":228,"w":112,"h":144,"sx":0,"sy":398,"sw":168,"sh":216},{"x":143,"y":229,"w":112,"h":143,"sx":340,"sy":398,"sw":168,"sh":215},{"x":142,"y":232,"w":113,"h":142,"sx":682,"sy":398,"sw":170,"sh":213}]},"m_foe3":{"grip":{"x":190.20121958532116,"y":319.84543460936544},"farBox":{"x":172.52833557128906,"y":285.132568359375,"width":63.34429931640625,"height":60.047607421875},"foot":368.6400146484375,"layers":[{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":true,"x":91,"y":-14,"w":271,"h":271,"sx":461,"sy":0,"sw":407,"sh":407},{"role":"still","base":"","back":false,"x":148,"y":237,"w":108,"h":111,"sx":537,"sy":854,"sw":162,"sh":167},{"role":"far","base":"","back":false,"x":167,"y":280,"w":74,"h":71,"sx":802,"sy":854,"sw":111,"sh":107},{"role":"still","base":"","back":false,"x":166,"y":200,"w":66,"h":107,"sx":701,"sy":854,"sw":99,"sh":161},{"role":"body","base":"","back":false,"x":146,"y":237,"w":111,"h":137,"sx":0,"sy":854,"sw":167,"sh":206},{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":false,"x":56,"y":-14,"w":306,"h":277,"sx":0,"sy":0,"sw":459,"sh":416},{"role":"hand","base":"","back":false,"x":153,"y":284,"w":74,"h":71,"sx":0,"sy":1062,"sw":111,"sh":107}],"steps":[{"x":140,"y":241,"w":121,"h":133,"sx":169,"sy":854,"sw":182,"sh":200},{"x":143,"y":231,"w":115,"h":142,"sx":0,"sy":639,"sw":173,"sh":213},{"x":143,"y":228,"w":114,"h":140,"sx":523,"sy":639,"sw":171,"sh":210},{"x":143,"y":226,"w":114,"h":141,"sx":350,"sy":639,"sw":171,"sh":212},{"x":143,"y":228,"w":114,"h":140,"sx":696,"sy":639,"sw":171,"sh":210},{"x":143,"y":231,"w":115,"h":142,"sx":175,"sy":639,"sw":173,"sh":213},{"x":140,"y":241,"w":121,"h":133,"sx":353,"sy":854,"sw":182,"sh":200},{"x":143,"y":231,"w":115,"h":143,"sx":525,"sy":418,"sw":173,"sh":215},{"x":143,"y":228,"w":115,"h":144,"sx":175,"sy":418,"sw":173,"sh":216},{"x":143,"y":226,"w":115,"h":146,"sx":0,"sy":418,"sw":173,"sh":219},{"x":143,"y":228,"w":115,"h":144,"sx":350,"sy":418,"sw":173,"sh":216},{"x":143,"y":231,"w":115,"h":143,"sx":700,"sy":418,"sw":173,"sh":215}]},"w_ally1":{"grip":{"x":190.20121958532116,"y":319.84543460936544},"farBox":{"x":172.52833557128906,"y":285.132568359375,"width":63.34429931640625,"height":60.047607421875},"foot":368.6400146484375,"layers":[{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":true,"x":48,"y":13,"w":306,"h":315,"sx":463,"sy":0,"sw":459,"sh":473},{"role":"still","base":"","back":false,"x":194,"y":294,"w":69,"h":69,"sx":887,"sy":913,"sw":104,"sh":104},{"role":"far","base":"","back":false,"x":167,"y":280,"w":74,"h":71,"sx":661,"sy":913,"sw":111,"sh":107},{"role":"still","base":"","back":false,"x":166,"y":200,"w":66,"h":107,"sx":560,"sy":913,"sw":99,"sh":161},{"role":"body","base":"","back":false,"x":146,"y":237,"w":117,"h":137,"sx":0,"sy":913,"sw":176,"sh":206},{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":false,"x":47,"y":11,"w":307,"h":317,"sx":0,"sy":0,"sw":461,"sh":476},{"role":"hand","base":"","back":false,"x":153,"y":284,"w":74,"h":71,"sx":774,"sy":913,"sw":111,"sh":107}],"steps":[{"x":141,"y":241,"w":126,"h":133,"sx":178,"sy":913,"sw":189,"sh":200},{"x":143,"y":231,"w":120,"h":142,"sx":0,"sy":698,"sw":180,"sh":213},{"x":143,"y":228,"w":119,"h":140,"sx":364,"sy":698,"sw":179,"sh":210},{"x":143,"y":227,"w":119,"h":140,"sx":545,"sy":698,"sw":179,"sh":210},{"x":143,"y":228,"w":119,"h":140,"sx":726,"sy":698,"sw":179,"sh":210},{"x":143,"y":231,"w":120,"h":142,"sx":182,"sy":698,"sw":180,"sh":213},{"x":141,"y":241,"w":126,"h":133,"sx":369,"sy":913,"sw":189,"sh":200},{"x":143,"y":231,"w":120,"h":143,"sx":546,"sy":478,"sw":180,"sh":215},{"x":143,"y":228,"w":120,"h":144,"sx":182,"sy":478,"sw":180,"sh":216},{"x":143,"y":227,"w":120,"h":145,"sx":0,"sy":478,"sw":180,"sh":218},{"x":143,"y":228,"w":120,"h":144,"sx":364,"sy":478,"sw":180,"sh":216},{"x":143,"y":231,"w":120,"h":143,"sx":728,"sy":478,"sw":180,"sh":215}]},"m_hero":{"grip":{"x":190.20121958532116,"y":319.84543460936544},"farBox":{"x":172.52833557128906,"y":285.132568359375,"width":63.34429931640625,"height":60.047607421875},"foot":368.6400146484375,"layers":[{"role":"still","base":"","back":false,"x":146,"y":238,"w":106,"h":88,"sx":634,"sy":873,"sw":159,"sh":132},{"role":"far","base":"","back":false,"x":167,"y":280,"w":74,"h":71,"sx":795,"sy":873,"sw":111,"sh":107},{"role":"still","base":"","back":false,"x":166,"y":200,"w":66,"h":107,"sx":533,"sy":873,"sw":99,"sh":161},{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":true,"x":59,"y":28,"w":307,"h":246,"sx":470,"sy":0,"sw":461,"sh":369},{"role":"body","base":"","back":false,"x":144,"y":236,"w":111,"h":138,"sx":0,"sy":873,"sw":167,"sh":207},{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":false,"x":54,"y":-13,"w":312,"h":287,"sx":0,"sy":0,"sw":468,"sh":431},{"role":"hand","base":"","back":false,"x":153,"y":284,"w":74,"h":71,"sx":908,"sy":873,"sw":111,"sh":107}],"steps":[{"x":139,"y":240,"w":120,"h":134,"sx":169,"sy":873,"sw":180,"sh":201},{"x":141,"y":230,"w":115,"h":143,"sx":0,"sy":656,"sw":173,"sh":215},{"x":142,"y":227,"w":113,"h":142,"sx":350,"sy":656,"sw":170,"sh":213},{"x":142,"y":225,"w":113,"h":142,"sx":522,"sy":656,"sw":170,"sh":213},{"x":142,"y":227,"w":113,"h":142,"sx":694,"sy":656,"sw":170,"sh":213},{"x":141,"y":230,"w":115,"h":143,"sx":175,"sy":656,"sw":173,"sh":215},{"x":139,"y":240,"w":120,"h":134,"sx":351,"sy":873,"sw":180,"sh":201},{"x":141,"y":230,"w":115,"h":144,"sx":519,"sy":433,"sw":173,"sh":216},{"x":142,"y":227,"w":114,"h":145,"sx":173,"sy":433,"sw":171,"sh":218},{"x":142,"y":225,"w":114,"h":147,"sx":0,"sy":433,"sw":171,"sh":221},{"x":142,"y":227,"w":114,"h":145,"sx":346,"sy":433,"sw":171,"sh":218},{"x":141,"y":230,"w":115,"h":144,"sx":694,"sy":433,"sw":173,"sh":216}]},"w_ally2":{"grip":{"x":190.20121958532116,"y":319.84543460936544},"farBox":{"x":172.52833557128906,"y":285.132568359375,"width":63.34429931640625,"height":60.047607421875},"foot":368.6400146484375,"layers":[{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":true,"x":91,"y":37,"w":267,"h":232,"sx":455,"sy":0,"sw":401,"sh":348},{"role":"still","base":"","back":false,"x":194,"y":294,"w":69,"h":69,"sx":887,"sy":814,"sw":104,"sh":104},{"role":"far","base":"","back":false,"x":167,"y":280,"w":74,"h":71,"sx":661,"sy":814,"sw":111,"sh":107},{"role":"still","base":"","back":false,"x":166,"y":200,"w":66,"h":107,"sx":560,"sy":814,"sw":99,"sh":161},{"role":"body","base":"","back":false,"x":146,"y":237,"w":117,"h":137,"sx":0,"sy":814,"sw":176,"sh":206},{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":false,"x":56,"y":18,"w":302,"h":251,"sx":0,"sy":0,"sw":453,"sh":377},{"role":"hand","base":"","back":false,"x":153,"y":284,"w":74,"h":71,"sx":774,"sy":814,"sw":111,"sh":107}],"steps":[{"x":141,"y":241,"w":126,"h":133,"sx":178,"sy":814,"sw":189,"sh":200},{"x":143,"y":231,"w":120,"h":142,"sx":0,"sy":599,"sw":180,"sh":213},{"x":143,"y":228,"w":119,"h":140,"sx":364,"sy":599,"sw":179,"sh":210},{"x":143,"y":227,"w":119,"h":140,"sx":545,"sy":599,"sw":179,"sh":210},{"x":143,"y":228,"w":119,"h":140,"sx":726,"sy":599,"sw":179,"sh":210},{"x":143,"y":231,"w":120,"h":142,"sx":182,"sy":599,"sw":180,"sh":213},{"x":141,"y":241,"w":126,"h":133,"sx":369,"sy":814,"sw":189,"sh":200},{"x":143,"y":231,"w":120,"h":143,"sx":546,"sy":379,"sw":180,"sh":215},{"x":143,"y":228,"w":120,"h":144,"sx":182,"sy":379,"sw":180,"sh":216},{"x":143,"y":227,"w":120,"h":145,"sx":0,"sy":379,"sw":180,"sh":218},{"x":143,"y":228,"w":120,"h":144,"sx":364,"sy":379,"sw":180,"sh":216},{"x":143,"y":231,"w":120,"h":143,"sx":728,"sy":379,"sw":180,"sh":215}]},"w_foe2":{"grip":{"x":190.20121958532116,"y":319.84543460936544},"farBox":{"x":172.52833557128906,"y":285.132568359375,"width":63.34429931640625,"height":60.047607421875},"foot":367.6400146484375,"layers":[{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":true,"x":91,"y":-14,"w":271,"h":271,"sx":461,"sy":0,"sw":407,"sh":407},{"role":"still","base":"","back":false,"x":199,"y":238,"w":56,"h":115,"sx":176,"sy":848,"sw":84,"sh":173},{"role":"far","base":"","back":false,"x":167,"y":280,"w":74,"h":71,"sx":363,"sy":848,"sw":111,"sh":107},{"role":"still","base":"","back":false,"x":166,"y":200,"w":66,"h":107,"sx":262,"sy":848,"sw":99,"sh":161},{"role":"body","base":"","back":false,"x":146,"y":238,"w":107,"h":135,"sx":670,"sy":636,"sw":161,"sh":203},{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":false,"x":56,"y":-14,"w":306,"h":277,"sx":0,"sy":0,"sw":459,"sh":416},{"role":"hand","base":"","back":false,"x":153,"y":284,"w":74,"h":71,"sx":476,"sy":848,"sw":111,"sh":107}],"steps":[{"x":141,"y":241,"w":116,"h":132,"sx":833,"sy":636,"sw":174,"sh":198},{"x":143,"y":232,"w":111,"h":140,"sx":845,"sy":418,"sw":167,"sh":210},{"x":143,"y":229,"w":110,"h":138,"sx":336,"sy":636,"sw":165,"sh":207},{"x":143,"y":227,"w":110,"h":139,"sx":169,"sy":636,"sw":165,"sh":209},{"x":143,"y":229,"w":110,"h":138,"sx":503,"sy":636,"sw":165,"sh":207},{"x":143,"y":232,"w":111,"h":140,"sx":0,"sy":636,"sw":167,"sh":210},{"x":141,"y":241,"w":116,"h":132,"sx":0,"sy":848,"sw":174,"sh":198},{"x":143,"y":232,"w":111,"h":141,"sx":507,"sy":418,"sw":167,"sh":212},{"x":143,"y":229,"w":111,"h":142,"sx":169,"sy":418,"sw":167,"sh":213},{"x":143,"y":227,"w":111,"h":144,"sx":0,"sy":418,"sw":167,"sh":216},{"x":143,"y":229,"w":111,"h":142,"sx":338,"sy":418,"sw":167,"sh":213},{"x":143,"y":232,"w":111,"h":141,"sx":676,"sy":418,"sw":167,"sh":212}]},"w_foe1":{"grip":{"x":190.20121958532116,"y":319.84543460936544},"farBox":{"x":172.52833557128906,"y":285.132568359375,"width":63.34429931640625,"height":60.047607421875},"foot":368.6400146484375,"layers":[{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":true,"x":61,"y":14,"w":289,"h":265,"sx":0,"sy":0,"sw":434,"sh":398},{"role":"still","base":"","back":false,"x":144,"y":238,"w":124,"h":120,"sx":625,"sy":836,"sw":186,"sh":180},{"role":"far","base":"","back":false,"x":167,"y":280,"w":74,"h":71,"sx":0,"sy":1042,"sw":111,"sh":107},{"role":"still","base":"","back":false,"x":166,"y":200,"w":66,"h":107,"sx":813,"sy":836,"sw":99,"sh":161},{"role":"body","base":"","back":false,"x":143,"y":238,"w":130,"h":136,"sx":0,"sy":836,"sw":195,"sh":204},{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":false,"x":60,"y":14,"w":290,"h":265,"sx":436,"sy":0,"sw":435,"sh":398},{"role":"hand","base":"","back":false,"x":153,"y":284,"w":74,"h":71,"sx":113,"sy":1042,"sw":111,"sh":107}],"steps":[{"x":137,"y":241,"w":141,"h":133,"sx":197,"sy":836,"sw":212,"sh":200},{"x":140,"y":231,"w":134,"h":142,"sx":0,"sy":621,"sw":201,"sh":213},{"x":140,"y":228,"w":133,"h":141,"sx":406,"sy":621,"sw":200,"sh":212},{"x":140,"y":226,"w":133,"h":141,"sx":608,"sy":621,"sw":200,"sh":212},{"x":140,"y":228,"w":133,"h":141,"sx":810,"sy":621,"sw":200,"sh":212},{"x":140,"y":231,"w":134,"h":142,"sx":203,"sy":621,"sw":201,"sh":213},{"x":137,"y":241,"w":141,"h":133,"sx":411,"sy":836,"sw":212,"sh":200},{"x":140,"y":231,"w":134,"h":143,"sx":606,"sy":400,"sw":201,"sh":215},{"x":140,"y":228,"w":133,"h":144,"sx":202,"sy":400,"sw":200,"sh":216},{"x":140,"y":226,"w":133,"h":146,"sx":0,"sy":400,"sw":200,"sh":219},{"x":140,"y":228,"w":133,"h":144,"sx":404,"sy":400,"sw":200,"sh":216},{"x":140,"y":231,"w":134,"h":143,"sx":809,"sy":400,"sw":201,"sh":215}]},"w_foe3":{"grip":{"x":190.20121958532116,"y":319.84543460936544},"farBox":{"x":172.52833557128906,"y":285.132568359375,"width":63.34429931640625,"height":60.047607421875},"foot":368.6400146484375,"layers":[{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":true,"x":44,"y":-25,"w":336,"h":302,"sx":0,"sy":0,"sw":504,"sh":453},{"role":"still","base":"","back":false,"x":144,"y":238,"w":124,"h":120,"sx":625,"sy":891,"sw":186,"sh":180},{"role":"far","base":"","back":false,"x":167,"y":280,"w":74,"h":71,"sx":0,"sy":1097,"sw":111,"sh":107},{"role":"still","base":"","back":false,"x":166,"y":200,"w":66,"h":107,"sx":813,"sy":891,"sw":99,"sh":161},{"role":"body","base":"","back":false,"x":143,"y":238,"w":130,"h":136,"sx":0,"sy":891,"sw":195,"sh":204},{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":false,"x":44,"y":-25,"w":336,"h":302,"sx":506,"sy":0,"sw":504,"sh":453},{"role":"hand","base":"","back":false,"x":153,"y":284,"w":74,"h":71,"sx":113,"sy":1097,"sw":111,"sh":107}],"steps":[{"x":137,"y":241,"w":141,"h":133,"sx":197,"sy":891,"sw":212,"sh":200},{"x":140,"y":231,"w":134,"h":142,"sx":0,"sy":676,"sw":201,"sh":213},{"x":140,"y":228,"w":133,"h":141,"sx":406,"sy":676,"sw":200,"sh":212},{"x":140,"y":226,"w":133,"h":141,"sx":608,"sy":676,"sw":200,"sh":212},{"x":140,"y":228,"w":133,"h":141,"sx":810,"sy":676,"sw":200,"sh":212},{"x":140,"y":231,"w":134,"h":142,"sx":203,"sy":676,"sw":201,"sh":213},{"x":137,"y":241,"w":141,"h":133,"sx":411,"sy":891,"sw":212,"sh":200},{"x":140,"y":231,"w":134,"h":143,"sx":606,"sy":455,"sw":201,"sh":215},{"x":140,"y":228,"w":133,"h":144,"sx":202,"sy":455,"sw":200,"sh":216},{"x":140,"y":226,"w":133,"h":146,"sx":0,"sy":455,"sw":200,"sh":219},{"x":140,"y":228,"w":133,"h":144,"sx":404,"sy":455,"sw":200,"sh":216},{"x":140,"y":231,"w":134,"h":143,"sx":809,"sy":455,"sw":201,"sh":215}]},"w_hero":{"grip":{"x":190.20121958532116,"y":319.84543460936544},"farBox":{"x":172.52833557128906,"y":285.132568359375,"width":63.34429931640625,"height":60.047607421875},"foot":368.6400146484375,"layers":[{"role":"still","base":"","back":false,"x":194,"y":294,"w":69,"h":69,"sx":887,"sy":868,"sw":104,"sh":104},{"role":"far","base":"","back":false,"x":167,"y":280,"w":74,"h":71,"sx":661,"sy":868,"sw":111,"sh":107},{"role":"still","base":"","back":false,"x":166,"y":200,"w":66,"h":107,"sx":560,"sy":868,"sw":99,"sh":161},{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":true,"x":59,"y":28,"w":307,"h":246,"sx":470,"sy":0,"sw":461,"sh":369},{"role":"body","base":"","back":false,"x":146,"y":237,"w":117,"h":137,"sx":0,"sy":868,"sw":176,"sh":206},{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":false,"x":54,"y":-13,"w":312,"h":287,"sx":0,"sy":0,"sw":468,"sh":431},{"role":"hand","base":"","back":false,"x":153,"y":284,"w":74,"h":71,"sx":774,"sy":868,"sw":111,"sh":107}],"steps":[{"x":141,"y":241,"w":126,"h":133,"sx":178,"sy":868,"sw":189,"sh":200},{"x":143,"y":231,"w":120,"h":142,"sx":0,"sy":653,"sw":180,"sh":213},{"x":143,"y":228,"w":119,"h":140,"sx":364,"sy":653,"sw":179,"sh":210},{"x":143,"y":227,"w":119,"h":140,"sx":545,"sy":653,"sw":179,"sh":210},{"x":143,"y":228,"w":119,"h":140,"sx":726,"sy":653,"sw":179,"sh":210},{"x":143,"y":231,"w":120,"h":142,"sx":182,"sy":653,"sw":180,"sh":213},{"x":141,"y":241,"w":126,"h":133,"sx":369,"sy":868,"sw":189,"sh":200},{"x":143,"y":231,"w":120,"h":143,"sx":546,"sy":433,"sw":180,"sh":215},{"x":143,"y":228,"w":120,"h":144,"sx":182,"sy":433,"sw":180,"sh":216},{"x":143,"y":227,"w":120,"h":145,"sx":0,"sy":433,"sw":180,"sh":218},{"x":143,"y":228,"w":120,"h":144,"sx":364,"sy":433,"sw":180,"sh":216},{"x":143,"y":231,"w":120,"h":143,"sx":728,"sy":433,"sw":180,"sh":215}]},"s_ally1":{"grip":{"x":190.20121958532116,"y":319.84543460936544},"farBox":{"x":172.52833557128906,"y":285.132568359375,"width":63.34429931640625,"height":60.047607421875},"foot":368.6400146484375,"layers":[{"role":"still","base":"","back":false,"x":63,"y":14,"w":285,"h":261,"sx":472,"sy":0,"sw":428,"sh":392},{"role":"far","base":"","back":false,"x":167,"y":280,"w":74,"h":71,"sx":463,"sy":886,"sw":111,"sh":107},{"role":"still","base":"","back":false,"x":166,"y":200,"w":66,"h":107,"sx":362,"sy":886,"sw":99,"sh":161},{"role":"body","base":"","back":false,"x":145,"y":238,"w":109,"h":136,"sx":854,"sy":672,"sw":164,"sh":204},{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":false,"x":60,"y":-22,"w":313,"h":301,"sx":0,"sy":0,"sw":470,"sh":452},{"role":"still","base":"","back":false,"x":-3,"y":-6,"w":11,"h":11,"sx":689,"sy":886,"sw":17,"sh":17},{"role":"hand","base":"","back":false,"x":153,"y":284,"w":74,"h":71,"sx":576,"sy":886,"sw":111,"sh":107}],"steps":[{"x":139,"y":242,"w":119,"h":132,"sx":0,"sy":886,"sw":179,"sh":198},{"x":142,"y":232,"w":113,"h":141,"sx":0,"sy":672,"sw":170,"sh":212},{"x":142,"y":229,"w":112,"h":139,"sx":344,"sy":672,"sw":168,"sh":209},{"x":142,"y":228,"w":112,"h":139,"sx":514,"sy":672,"sw":168,"sh":209},{"x":142,"y":229,"w":112,"h":139,"sx":684,"sy":672,"sw":168,"sh":209},{"x":142,"y":232,"w":113,"h":141,"sx":172,"sy":672,"sw":170,"sh":212},{"x":139,"y":242,"w":119,"h":132,"sx":181,"sy":886,"sw":179,"sh":198},{"x":142,"y":232,"w":113,"h":142,"sx":516,"sy":454,"sw":170,"sh":213},{"x":142,"y":229,"w":113,"h":143,"sx":172,"sy":454,"sw":170,"sh":215},{"x":142,"y":228,"w":113,"h":144,"sx":0,"sy":454,"sw":170,"sh":216},{"x":142,"y":229,"w":113,"h":143,"sx":344,"sy":454,"sw":170,"sh":215},{"x":142,"y":232,"w":113,"h":142,"sx":688,"sy":454,"sw":170,"sh":213}]},"s_hero":{"grip":{"x":190.20121958532116,"y":319.84543460936544},"farBox":{"x":172.52833557128906,"y":285.132568359375,"width":63.34429931640625,"height":60.047607421875},"foot":368.6400146484375,"layers":[{"role":"still","base":"","back":false,"x":146,"y":238,"w":105,"h":79,"sx":459,"sy":865,"sw":158,"sh":119},{"role":"far","base":"","back":false,"x":167,"y":280,"w":74,"h":71,"sx":619,"sy":865,"sw":111,"sh":107},{"role":"still","base":"","back":false,"x":166,"y":200,"w":66,"h":107,"sx":358,"sy":865,"sw":99,"sh":161},{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":true,"x":59,"y":28,"w":307,"h":246,"sx":470,"sy":0,"sw":461,"sh":369},{"role":"body","base":"","back":false,"x":146,"y":238,"w":109,"h":136,"sx":852,"sy":651,"sw":164,"sh":204},{"role":"head","base":"translate(0 0) rotate(0 198.7 226) matrix(0.986 0 0 0.986 2.81 -0.11)","back":false,"x":54,"y":-13,"w":312,"h":287,"sx":0,"sy":0,"sw":468,"sh":431},{"role":"hand","base":"","back":false,"x":153,"y":284,"w":74,"h":71,"sx":732,"sy":865,"sw":111,"sh":107}],"steps":[{"x":141,"y":242,"w":118,"h":132,"sx":0,"sy":865,"sw":177,"sh":198},{"x":143,"y":232,"w":113,"h":141,"sx":0,"sy":651,"sw":170,"sh":212},{"x":144,"y":230,"w":111,"h":138,"sx":514,"sy":651,"sw":167,"sh":207},{"x":143,"y":228,"w":112,"h":139,"sx":344,"sy":651,"sw":168,"sh":209},{"x":144,"y":230,"w":111,"h":138,"sx":683,"sy":651,"sw":167,"sh":207},{"x":143,"y":232,"w":113,"h":141,"sx":172,"sy":651,"sw":170,"sh":212},{"x":141,"y":242,"w":118,"h":132,"sx":179,"sy":865,"sw":177,"sh":198},{"x":143,"y":232,"w":113,"h":142,"sx":172,"sy":433,"sw":170,"sh":213},{"x":144,"y":230,"w":112,"h":142,"sx":344,"sy":433,"sw":168,"sh":213},{"x":143,"y":228,"w":113,"h":144,"sx":0,"sy":433,"sw":170,"sh":216},{"x":144,"y":230,"w":112,"h":142,"sx":514,"sy":433,"sw":168,"sh":213},{"x":143,"y":232,"w":113,"h":142,"sx":684,"sy":433,"sw":170,"sh":213}]}};

// stage/mobs.js

Object.assign(window.BATTLE_DOLLS,{"s_foe1":{"grip":{"x":120,"y":262},"farBox":{"x":120,"y":262,"width":0,"height":0},"foot":368.6,"layers":[{"x":-53.3,"y":-65.8,"w":487.6,"h":442.6,"sx":238,"sy":432,"sw":238,"sh":216,"role":"body","base":"","back":false}],"steps":[{"x":-53.3,"y":-65.8,"w":487.6,"h":442.6,"sx":0,"sy":0,"sw":238,"sh":216},{"x":-53.3,"y":-65.8,"w":487.6,"h":442.6,"sx":238,"sy":0,"sw":238,"sh":216},{"x":-53.3,"y":-65.8,"w":487.6,"h":442.6,"sx":476,"sy":0,"sw":238,"sh":216},{"x":-53.3,"y":-65.8,"w":487.6,"h":442.6,"sx":714,"sy":0,"sw":238,"sh":216},{"x":-53.3,"y":-65.8,"w":487.6,"h":442.6,"sx":0,"sy":216,"sw":238,"sh":216},{"x":-53.3,"y":-65.8,"w":487.6,"h":442.6,"sx":238,"sy":216,"sw":238,"sh":216},{"x":-53.3,"y":-65.8,"w":487.6,"h":442.6,"sx":476,"sy":216,"sw":238,"sh":216},{"x":-53.3,"y":-65.8,"w":487.6,"h":442.6,"sx":714,"sy":216,"sw":238,"sh":216},{"x":-53.3,"y":-65.8,"w":487.6,"h":442.6,"sx":0,"sy":432,"sw":238,"sh":216}],"acts":{"stand":[{"x":-53.3,"y":-65.8,"w":487.6,"h":442.6,"sx":238,"sy":432,"sw":238,"sh":216}],"lunge":[{"x":-53.3,"y":-65.8,"w":487.6,"h":442.6,"sx":476,"sy":432,"sw":238,"sh":216},{"x":-53.3,"y":-65.8,"w":487.6,"h":442.6,"sx":714,"sy":432,"sw":238,"sh":216},{"x":-53.3,"y":-65.8,"w":487.6,"h":442.6,"sx":0,"sy":648,"sw":238,"sh":216}],"dizzy":[{"x":-53.3,"y":-65.8,"w":487.6,"h":442.6,"sx":238,"sy":648,"sw":238,"sh":216},{"x":-53.3,"y":-65.8,"w":487.6,"h":442.6,"sx":476,"sy":648,"sw":238,"sh":216},{"x":-53.3,"y":-65.8,"w":487.6,"h":442.6,"sx":714,"sy":648,"sw":238,"sh":216}]}},"s_foe2":{"grip":{"x":120,"y":262},"farBox":{"x":120,"y":262,"width":0,"height":0},"foot":368.6,"layers":[{"x":-20.5,"y":-30.9,"w":389.3,"h":409.8,"sx":190,"sy":400,"sw":190,"sh":200,"role":"body","base":"","back":false}],"steps":[{"x":-20.5,"y":-30.9,"w":389.3,"h":409.8,"sx":0,"sy":0,"sw":190,"sh":200},{"x":-20.5,"y":-30.9,"w":389.3,"h":409.8,"sx":190,"sy":0,"sw":190,"sh":200},{"x":-20.5,"y":-30.9,"w":389.3,"h":409.8,"sx":380,"sy":0,"sw":190,"sh":200},{"x":-20.5,"y":-30.9,"w":389.3,"h":409.8,"sx":570,"sy":0,"sw":190,"sh":200},{"x":-20.5,"y":-30.9,"w":389.3,"h":409.8,"sx":0,"sy":200,"sw":190,"sh":200},{"x":-20.5,"y":-30.9,"w":389.3,"h":409.8,"sx":190,"sy":200,"sw":190,"sh":200},{"x":-20.5,"y":-30.9,"w":389.3,"h":409.8,"sx":380,"sy":200,"sw":190,"sh":200},{"x":-20.5,"y":-30.9,"w":389.3,"h":409.8,"sx":570,"sy":200,"sw":190,"sh":200},{"x":-20.5,"y":-30.9,"w":389.3,"h":409.8,"sx":0,"sy":400,"sw":190,"sh":200}],"acts":{"stand":[{"x":-20.5,"y":-30.9,"w":389.3,"h":409.8,"sx":190,"sy":400,"sw":190,"sh":200}],"lunge":[{"x":-20.5,"y":-30.9,"w":389.3,"h":409.8,"sx":380,"sy":400,"sw":190,"sh":200},{"x":-20.5,"y":-30.9,"w":389.3,"h":409.8,"sx":570,"sy":400,"sw":190,"sh":200},{"x":-20.5,"y":-30.9,"w":389.3,"h":409.8,"sx":0,"sy":600,"sw":190,"sh":200}],"dizzy":[{"x":-20.5,"y":-30.9,"w":389.3,"h":409.8,"sx":190,"sy":600,"sw":190,"sh":200},{"x":-20.5,"y":-30.9,"w":389.3,"h":409.8,"sx":380,"sy":600,"sw":190,"sh":200},{"x":-20.5,"y":-30.9,"w":389.3,"h":409.8,"sx":570,"sy":600,"sw":190,"sh":200}]}},"s_foe3":{"grip":{"x":120,"y":262},"farBox":{"x":120,"y":262,"width":0,"height":0},"foot":368.6,"layers":[{"x":-84.1,"y":-63.7,"w":471.2,"h":442.6,"sx":230,"sy":432,"sw":230,"sh":216,"role":"body","base":"","back":false}],"steps":[{"x":-84.1,"y":-63.7,"w":471.2,"h":442.6,"sx":0,"sy":0,"sw":230,"sh":216},{"x":-84.1,"y":-63.7,"w":471.2,"h":442.6,"sx":230,"sy":0,"sw":230,"sh":216},{"x":-84.1,"y":-63.7,"w":471.2,"h":442.6,"sx":460,"sy":0,"sw":230,"sh":216},{"x":-84.1,"y":-63.7,"w":471.2,"h":442.6,"sx":690,"sy":0,"sw":230,"sh":216},{"x":-84.1,"y":-63.7,"w":471.2,"h":442.6,"sx":0,"sy":216,"sw":230,"sh":216},{"x":-84.1,"y":-63.7,"w":471.2,"h":442.6,"sx":230,"sy":216,"sw":230,"sh":216},{"x":-84.1,"y":-63.7,"w":471.2,"h":442.6,"sx":460,"sy":216,"sw":230,"sh":216},{"x":-84.1,"y":-63.7,"w":471.2,"h":442.6,"sx":690,"sy":216,"sw":230,"sh":216},{"x":-84.1,"y":-63.7,"w":471.2,"h":442.6,"sx":0,"sy":432,"sw":230,"sh":216}],"acts":{"stand":[{"x":-84.1,"y":-63.7,"w":471.2,"h":442.6,"sx":230,"sy":432,"sw":230,"sh":216}],"lunge":[{"x":-84.1,"y":-63.7,"w":471.2,"h":442.6,"sx":460,"sy":432,"sw":230,"sh":216},{"x":-84.1,"y":-63.7,"w":471.2,"h":442.6,"sx":690,"sy":432,"sw":230,"sh":216},{"x":-84.1,"y":-63.7,"w":471.2,"h":442.6,"sx":0,"sy":648,"sw":230,"sh":216}],"dizzy":[{"x":-84.1,"y":-63.7,"w":471.2,"h":442.6,"sx":230,"sy":648,"sw":230,"sh":216},{"x":-84.1,"y":-63.7,"w":471.2,"h":442.6,"sx":460,"sy":648,"sw":230,"sh":216},{"x":-84.1,"y":-63.7,"w":471.2,"h":442.6,"sx":690,"sy":648,"sw":230,"sh":216}]}},"s_foe4":{"grip":{"x":120,"y":262},"farBox":{"x":120,"y":262,"width":0,"height":0},"foot":368.6,"layers":[{"x":-14.4,"y":-4.3,"w":418.0,"h":381.1,"sx":204,"sy":372,"sw":204,"sh":186,"role":"body","base":"","back":false}],"steps":[{"x":-14.4,"y":-4.3,"w":418.0,"h":381.1,"sx":0,"sy":0,"sw":204,"sh":186},{"x":-14.4,"y":-4.3,"w":418.0,"h":381.1,"sx":204,"sy":0,"sw":204,"sh":186},{"x":-14.4,"y":-4.3,"w":418.0,"h":381.1,"sx":408,"sy":0,"sw":204,"sh":186},{"x":-14.4,"y":-4.3,"w":418.0,"h":381.1,"sx":612,"sy":0,"sw":204,"sh":186},{"x":-14.4,"y":-4.3,"w":418.0,"h":381.1,"sx":0,"sy":186,"sw":204,"sh":186},{"x":-14.4,"y":-4.3,"w":418.0,"h":381.1,"sx":204,"sy":186,"sw":204,"sh":186},{"x":-14.4,"y":-4.3,"w":418.0,"h":381.1,"sx":408,"sy":186,"sw":204,"sh":186},{"x":-14.4,"y":-4.3,"w":418.0,"h":381.1,"sx":612,"sy":186,"sw":204,"sh":186},{"x":-14.4,"y":-4.3,"w":418.0,"h":381.1,"sx":0,"sy":372,"sw":204,"sh":186}],"acts":{"stand":[{"x":-14.4,"y":-4.3,"w":418.0,"h":381.1,"sx":204,"sy":372,"sw":204,"sh":186}],"lunge":[{"x":-14.4,"y":-4.3,"w":418.0,"h":381.1,"sx":408,"sy":372,"sw":204,"sh":186},{"x":-14.4,"y":-4.3,"w":418.0,"h":381.1,"sx":612,"sy":372,"sw":204,"sh":186},{"x":-14.4,"y":-4.3,"w":418.0,"h":381.1,"sx":0,"sy":558,"sw":204,"sh":186}],"dizzy":[{"x":-14.4,"y":-4.3,"w":418.0,"h":381.1,"sx":204,"sy":558,"sw":204,"sh":186},{"x":-14.4,"y":-4.3,"w":418.0,"h":381.1,"sx":408,"sy":558,"sw":204,"sh":186},{"x":-14.4,"y":-4.3,"w":418.0,"h":381.1,"sx":612,"sy":558,"sw":204,"sh":186}]}},"s_foe5":{"grip":{"x":120,"y":262},"farBox":{"x":120,"y":262,"width":0,"height":0},"foot":368.6,"layers":[{"x":-82.0,"y":-16.6,"w":450.8,"h":393.4,"sx":220,"sy":384,"sw":220,"sh":192,"role":"body","base":"","back":false}],"steps":[{"x":-82.0,"y":-16.6,"w":450.8,"h":393.4,"sx":0,"sy":0,"sw":220,"sh":192},{"x":-82.0,"y":-16.6,"w":450.8,"h":393.4,"sx":220,"sy":0,"sw":220,"sh":192},{"x":-82.0,"y":-16.6,"w":450.8,"h":393.4,"sx":440,"sy":0,"sw":220,"sh":192},{"x":-82.0,"y":-16.6,"w":450.8,"h":393.4,"sx":660,"sy":0,"sw":220,"sh":192},{"x":-82.0,"y":-16.6,"w":450.8,"h":393.4,"sx":0,"sy":192,"sw":220,"sh":192},{"x":-82.0,"y":-16.6,"w":450.8,"h":393.4,"sx":220,"sy":192,"sw":220,"sh":192},{"x":-82.0,"y":-16.6,"w":450.8,"h":393.4,"sx":440,"sy":192,"sw":220,"sh":192},{"x":-82.0,"y":-16.6,"w":450.8,"h":393.4,"sx":660,"sy":192,"sw":220,"sh":192},{"x":-82.0,"y":-16.6,"w":450.8,"h":393.4,"sx":0,"sy":384,"sw":220,"sh":192}],"acts":{"stand":[{"x":-82.0,"y":-16.6,"w":450.8,"h":393.4,"sx":220,"sy":384,"sw":220,"sh":192}],"lunge":[{"x":-82.0,"y":-16.6,"w":450.8,"h":393.4,"sx":440,"sy":384,"sw":220,"sh":192},{"x":-82.0,"y":-16.6,"w":450.8,"h":393.4,"sx":660,"sy":384,"sw":220,"sh":192},{"x":-82.0,"y":-16.6,"w":450.8,"h":393.4,"sx":0,"sy":576,"sw":220,"sh":192}],"dizzy":[{"x":-82.0,"y":-16.6,"w":450.8,"h":393.4,"sx":220,"sy":576,"sw":220,"sh":192},{"x":-82.0,"y":-16.6,"w":450.8,"h":393.4,"sx":440,"sy":576,"sw":220,"sh":192},{"x":-82.0,"y":-16.6,"w":450.8,"h":393.4,"sx":660,"sy":576,"sw":220,"sh":192}]}},"s_foe6":{"grip":{"x":120,"y":262},"farBox":{"x":120,"y":262,"width":0,"height":0},"foot":368.6,"layers":[{"x":-8.2,"y":-28.9,"w":389.3,"h":405.7,"sx":190,"sy":396,"sw":190,"sh":198,"role":"body","base":"","back":false}],"steps":[{"x":-8.2,"y":-28.9,"w":389.3,"h":405.7,"sx":0,"sy":0,"sw":190,"sh":198},{"x":-8.2,"y":-28.9,"w":389.3,"h":405.7,"sx":190,"sy":0,"sw":190,"sh":198},{"x":-8.2,"y":-28.9,"w":389.3,"h":405.7,"sx":380,"sy":0,"sw":190,"sh":198},{"x":-8.2,"y":-28.9,"w":389.3,"h":405.7,"sx":570,"sy":0,"sw":190,"sh":198},{"x":-8.2,"y":-28.9,"w":389.3,"h":405.7,"sx":0,"sy":198,"sw":190,"sh":198},{"x":-8.2,"y":-28.9,"w":389.3,"h":405.7,"sx":190,"sy":198,"sw":190,"sh":198},{"x":-8.2,"y":-28.9,"w":389.3,"h":405.7,"sx":380,"sy":198,"sw":190,"sh":198},{"x":-8.2,"y":-28.9,"w":389.3,"h":405.7,"sx":570,"sy":198,"sw":190,"sh":198},{"x":-8.2,"y":-28.9,"w":389.3,"h":405.7,"sx":0,"sy":396,"sw":190,"sh":198}],"acts":{"stand":[{"x":-8.2,"y":-28.9,"w":389.3,"h":405.7,"sx":190,"sy":396,"sw":190,"sh":198}],"lunge":[{"x":-8.2,"y":-28.9,"w":389.3,"h":405.7,"sx":380,"sy":396,"sw":190,"sh":198},{"x":-8.2,"y":-28.9,"w":389.3,"h":405.7,"sx":570,"sy":396,"sw":190,"sh":198},{"x":-8.2,"y":-28.9,"w":389.3,"h":405.7,"sx":0,"sy":594,"sw":190,"sh":198}],"dizzy":[{"x":-8.2,"y":-28.9,"w":389.3,"h":405.7,"sx":190,"sy":594,"sw":190,"sh":198},{"x":-8.2,"y":-28.9,"w":389.3,"h":405.7,"sx":380,"sy":594,"sw":190,"sh":198},{"x":-8.2,"y":-28.9,"w":389.3,"h":405.7,"sx":570,"sy":594,"sw":190,"sh":198}]}},"s_foe7":{"grip":{"x":120,"y":262},"farBox":{"x":120,"y":262,"width":0,"height":0},"foot":368.6,"layers":[{"x":-28.7,"y":-57.6,"w":418.0,"h":434.4,"sx":204,"sy":424,"sw":204,"sh":212,"role":"body","base":"","back":false}],"steps":[{"x":-28.7,"y":-57.6,"w":418.0,"h":434.4,"sx":0,"sy":0,"sw":204,"sh":212},{"x":-28.7,"y":-57.6,"w":418.0,"h":434.4,"sx":204,"sy":0,"sw":204,"sh":212},{"x":-28.7,"y":-57.6,"w":418.0,"h":434.4,"sx":408,"sy":0,"sw":204,"sh":212},{"x":-28.7,"y":-57.6,"w":418.0,"h":434.4,"sx":612,"sy":0,"sw":204,"sh":212},{"x":-28.7,"y":-57.6,"w":418.0,"h":434.4,"sx":0,"sy":212,"sw":204,"sh":212},{"x":-28.7,"y":-57.6,"w":418.0,"h":434.4,"sx":204,"sy":212,"sw":204,"sh":212},{"x":-28.7,"y":-57.6,"w":418.0,"h":434.4,"sx":408,"sy":212,"sw":204,"sh":212},{"x":-28.7,"y":-57.6,"w":418.0,"h":434.4,"sx":612,"sy":212,"sw":204,"sh":212},{"x":-28.7,"y":-57.6,"w":418.0,"h":434.4,"sx":0,"sy":424,"sw":204,"sh":212}],"acts":{"stand":[{"x":-28.7,"y":-57.6,"w":418.0,"h":434.4,"sx":204,"sy":424,"sw":204,"sh":212}],"lunge":[{"x":-28.7,"y":-57.6,"w":418.0,"h":434.4,"sx":408,"sy":424,"sw":204,"sh":212},{"x":-28.7,"y":-57.6,"w":418.0,"h":434.4,"sx":612,"sy":424,"sw":204,"sh":212},{"x":-28.7,"y":-57.6,"w":418.0,"h":434.4,"sx":0,"sy":636,"sw":204,"sh":212}],"dizzy":[{"x":-28.7,"y":-57.6,"w":418.0,"h":434.4,"sx":204,"sy":636,"sw":204,"sh":212},{"x":-28.7,"y":-57.6,"w":418.0,"h":434.4,"sx":408,"sy":636,"sw":204,"sh":212},{"x":-28.7,"y":-57.6,"w":418.0,"h":434.4,"sx":612,"sy":636,"sw":204,"sh":212}]}},"s_foe8":{"grip":{"x":120,"y":262},"farBox":{"x":120,"y":262,"width":0,"height":0},"foot":368.6,"layers":[{"x":4.1,"y":-47.3,"w":401.6,"h":426.2,"sx":196,"sy":416,"sw":196,"sh":208,"role":"body","base":"","back":false}],"steps":[{"x":4.1,"y":-47.3,"w":401.6,"h":426.2,"sx":0,"sy":0,"sw":196,"sh":208},{"x":4.1,"y":-47.3,"w":401.6,"h":426.2,"sx":196,"sy":0,"sw":196,"sh":208},{"x":4.1,"y":-47.3,"w":401.6,"h":426.2,"sx":392,"sy":0,"sw":196,"sh":208},{"x":4.1,"y":-47.3,"w":401.6,"h":426.2,"sx":588,"sy":0,"sw":196,"sh":208},{"x":4.1,"y":-47.3,"w":401.6,"h":426.2,"sx":0,"sy":208,"sw":196,"sh":208},{"x":4.1,"y":-47.3,"w":401.6,"h":426.2,"sx":196,"sy":208,"sw":196,"sh":208},{"x":4.1,"y":-47.3,"w":401.6,"h":426.2,"sx":392,"sy":208,"sw":196,"sh":208},{"x":4.1,"y":-47.3,"w":401.6,"h":426.2,"sx":588,"sy":208,"sw":196,"sh":208},{"x":4.1,"y":-47.3,"w":401.6,"h":426.2,"sx":0,"sy":416,"sw":196,"sh":208}],"acts":{"stand":[{"x":4.1,"y":-47.3,"w":401.6,"h":426.2,"sx":196,"sy":416,"sw":196,"sh":208}],"lunge":[{"x":4.1,"y":-47.3,"w":401.6,"h":426.2,"sx":392,"sy":416,"sw":196,"sh":208},{"x":4.1,"y":-47.3,"w":401.6,"h":426.2,"sx":588,"sy":416,"sw":196,"sh":208},{"x":4.1,"y":-47.3,"w":401.6,"h":426.2,"sx":0,"sy":624,"sw":196,"sh":208}],"dizzy":[{"x":4.1,"y":-47.3,"w":401.6,"h":426.2,"sx":196,"sy":624,"sw":196,"sh":208},{"x":4.1,"y":-47.3,"w":401.6,"h":426.2,"sx":392,"sy":624,"sw":196,"sh":208},{"x":4.1,"y":-47.3,"w":401.6,"h":426.2,"sx":588,"sy":624,"sw":196,"sh":208}]}}});

// stage/doll-stage.js

window.DollStage = (function () {
  'use strict';
  const RE = /(translate|rotate|scale|matrix)\(([^)]*)\)/g, D2R = Math.PI / 180, MID = 198.7, TALL = 377;   // TALL: how high the practice page's own doll is in drawing units
  function apply(c, str) { RE.lastIndex = 0; for (let m; (m = RE.exec(str));) { const v = m[2].trim().split(/[\s,]+/).map(Number); if (m[1] === 'translate') c.translate(v[0], v[1] || 0); else if (m[1] === 'scale') c.scale(v[0], v.length > 1 ? v[1] : v[0]); else if (m[1] === 'matrix') c.transform(v[0], v[1], v[2], v[3], v[4], v[5]); else if (v.length > 1) { c.translate(v[1], v[2]); c.rotate(v[0] * D2R); c.translate(-v[1], -v[2]); } else c.rotate(v[0] * D2R); } }
  const node = () => ({ a: {}, setAttribute(k, v) { this.a[k] = v; }, getAttribute(k) { return this.a[k]; } });
  const swap = i => ({ i, cloneNode() { return this; }, replaceWith() {} });
  function doll(id, art, img, o) {
    const dir = o.team === 'ally' ? 1 : -1, heads = art.layers.filter(l => l.role === 'head'), rest = swap(-1);
    return { id, art, img, team: o.team, dir, facing: -dir, depth: o.depth || 1, scale: o.tall / TALL, homeX: o.x, homeY: o.y, x: o.x, y: o.y, curX: o.x, curY: o.y, weapon: o.weapon || null, flash: 0,
      motion: node(), wrap: node(), headEls: heads.map(node), heads, headBase: heads.map(l => l.base), handRig: node(), grip: art.grip, farFist: node(), farBox: art.farBox, shadow: node(), selRing: null,
      restBody: rest, body: rest, walkFrames: art.steps.map((_, i) => swap(i)), walkFrame: -1 }; }
  function part(c, img, l) { c.drawImage(img, l.sx, l.sy, l.sw, l.sh, l.x, l.y, l.w, l.h); }
  const HIP = 337.6, spin = (c, deg, x, y) => { c.translate(x, y); c.rotate(deg * D2R); c.translate(-x, -y); };
  const swell = (c, b) => { c.translate(198, HIP); c.scale(b.sx, b.sy); c.translate(-198, -HIP); };
  function trunk(c, img, l, b) { const cut = HIP - l.y, k = l.sh / l.h, lap = 1.5; if (cut <= lap || cut >= l.h - lap) { part(c, img, l); return; }
    c.drawImage(img, l.sx, l.sy + (cut - lap) * k, l.sw, l.sh - (cut - lap) * k, l.x, l.y + cut - lap, l.w, l.h - cut + lap); swell(c, b); c.drawImage(img, l.sx, l.sy, l.sw, (cut + lap) * k, l.x, l.y, l.w, cut + lap); }
  function paint(c, a) {
    const see = a.alpha == null ? 1 : a.alpha; if (see <= 0) return; const S = a.shadow.a; c.save(); c.globalAlpha = .5 * see; c.fillStyle = '#070d15'; c.beginPath(); c.ellipse(+S.cx, +S.cy - 6, +S.rx * a.scale / .483, 9 * a.scale / .483, 0, 0, 7); c.fill(); c.restore();
    body(c, a, see); if (a.flash > 0) { c.globalCompositeOperation = 'lighter'; body(c, a, a.flash * see); c.globalCompositeOperation = 'source-over'; } }
  function pose(a) { const A = a.art.acts, m = a.mood || (a.daze ? 'dizzy' : ''); if (m === 'dizzy') return A.dizzy[1 + (Math.floor((a.beat || 0) / 1.2) & 1)]; return m ? A.lunge[+m[5]] : A.stand[0]; }
  function body(c, a, see) {
    c.save(); c.globalAlpha = see; apply(c, a.motion.a.transform); c.scale(a.facing * a.scale, a.scale); c.translate(-MID, -a.art.foot); apply(c, a.wrap.a.transform);
    const b = a.air;
    for (const l of a.art.layers) { c.save();
      if (b && l.role !== 'body') { if (l.role === 'still') swell(c, b); else c.translate(0, l.role === 'head' ? b.head : l.role === 'hand' ? b.near : b.far); }
      if (l.role === 'head') { apply(c, a.headEls[a.heads.indexOf(l)].a.transform); part(c, a.img, l); }
      else if (l.role === 'far') { apply(c, a.farFist.a.transform); if (b) spin(c, b.farTurn, a.farBox.x + a.farBox.width / 2, a.farBox.y + a.farBox.height / 2); part(c, a.img, l); }
      else if (l.role === 'body') { const s = a.body.i >= 0 ? a.art.steps[a.body.i] : a.art.acts ? pose(a) : l; if (b) trunk(c, a.img, s, b); else part(c, a.img, s); }
      else if (l.role === 'hand') { apply(c, a.handRig.a.transform); if (b) spin(c, b.nearTurn, a.grip.x, a.grip.y); if (a.weapon) { c.save(); c.translate(a.grip.x, a.grip.y); c.rotate((a.weapon.turn == null ? -43 : a.weapon.turn) * D2R); if (!a.weapon.worn) part(c, a.weapon.img, a.weapon.box); c.restore(); } part(c, a.img, l); if (a.weapon && a.weapon.worn) { c.translate(a.grip.x, a.grip.y); part(c, a.weapon.img, a.weapon.box); } }
      else part(c, a.img, l);
      c.restore(); }
    c.restore(); }
  let pen = null;
  function onWeapon(a, x, y) { pen = pen || document.createElement('canvas').getContext('2d'); pen.setTransform(1, 0, 0, 1, 0, 0); apply(pen, a.motion.a.transform); pen.scale(a.facing * a.scale, a.scale); pen.translate(-MID, -a.art.foot); apply(pen, a.wrap.a.transform); apply(pen, a.handRig.a.transform); pen.translate(a.grip.x, a.grip.y); pen.rotate((a.weapon && a.weapon.turn != null ? a.weapon.turn : -43) * D2R); const p = pen.getTransform().transformPoint(new DOMPoint(x, y)); return { x: p.x, y: p.y }; }
  function create(canvas) {
    const c = canvas.getContext('2d'), cast = []; let box = null; new ResizeObserver(() => { box = null; }).observe(canvas);
    return { cast, draw(cam) { if (!box) { const k = Math.min(2, devicePixelRatio || 1); box = [canvas.clientWidth, canvas.clientHeight, k]; canvas.width = box[0] * k; canvas.height = box[1] * k; } const k = box[2]; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, canvas.width, canvas.height); if (cam) c.setTransform(k * cam.z, 0, 0, k * cam.z, k * cam.x, k * cam.y); else c.setTransform(k, 0, 0, k, 0, 0); for (const a of cast.slice().sort((p, q) => p.curY - q.curY)) paint(c, a); } }; }
  const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => createImageBitmap(i).then(ok, () => ok(i)); i.onerror = () => { const a = window.BATTLE_ALT && window.BATTLE_ALT(src); if (a && i.getAttribute('src') !== a) i.src = a; else no(Error('no picture ' + String(src).slice(-40))); }; i.src = src; });
  const weapon = async (svg, turn, worn) => ({ turn, worn, box: { sx: 0, sy: 0, sw: 300, sh: 390, x: -100, y: -170, w: 200, h: 260 }, img: await load('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-100 -170 200 260" width="300" height="390">${svg}</svg>`)) });
  return { create, doll, load, weapon, paint, apply, onWeapon };
})();

// fx.js

(function () {
  'use strict';
  const R = VFXFree.register, K = VFXFree.kit, { TAU, hash, seg, ease, lerp, rgba, clamp } = K, PI = Math.PI, SQ = .27;
  const CY = { deep: '#0b5f86', main: '#5fd0ee', lite: '#d3f6ff', core: '#ffffff' }, QI = { deep: '#a3521c', main: '#ffb765', lite: '#ffe9c4', core: '#ffffff' }, SNOW = { deep: '#4c74b8', main: '#a9d2ff', lite: '#e9f5ff', core: '#ffffff' }, LAMP = { deep: '#a8580c', main: '#ffb648', lite: '#ffe9b0', core: '#fffdf0' };
  const add = g => { g.globalCompositeOperation = 'lighter'; }, over = g => { g.globalCompositeOperation = 'source-over'; };
  const out = (o, t, d) => o.end != null ? 1 - seg(t, o.end, o.end + d) : 1, gone = (o, t, d) => o.end != null && t > o.end + d;
  const arc = (g, c, a, w, x, y, r, a0, a1) => { if (a <= .01) return; g.strokeStyle = rgba(c, a); g.lineWidth = w; g.beginPath(); g.arc(x, y, Math.max(.1, r), a0, a1); g.stroke(); };
  const flat = (g, fn) => { g.save(); g.scale(1, SQ); fn(); g.restore(); };
  const glyph = (g, ch, size, c, a) => { g.font = `900 ${size}px "Font Awesome 6 Free"`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = rgba(c, a); g.fillText(ch, 0, 0); };
  const pics = {}; const pic = (n, w, h) => { if (pics[n]) return pics[n].ok ? pics[n] : null; const i = new Image(); pics[n] = i; i.onload = () => { i.ok = 1; }; i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(window.BATTLE_OBJ[n].replace('<svg ', `<svg width="${w}" height="${h}" `)); return null; };
  ['drone', 'jian', 'tower'].forEach(n => pic(n, ...{ drone: [280, 160], jian: [80, 320], tower: [240, 480] }[n]));
  R('sw_sweep', { dur: .95, hitAt: .13, anchor: 'center', demos: [{}], draw(g, t, k, o) {
    const p = k.pal(o, 'sword'), arc_ = (dt, R, w, y, seed, bris) => k.crescent(g, p, Object.assign({ R, w, a0: 2.75, a1: -.5, sq: .3, x: 150, y, seed, bris }, k.swing(t - dt, .19, .12, .4)));
    arc_(0, 300, 96, -8, 4, 12); arc_(.05, 236, 46, 6, 9, 5);
    add(g); for (let i = 0; i < 16; i++) { const q = lerp(2.4, -.4, hash(i, 3)), f = seg(t, .06 + (2.4 - q) * .05, .5 + hash(i, 5) * .3), r = 296 + 60 * ease.outCubic(f); if (f > 0 && f < 1) k.streak(g, 150 + Math.cos(q) * r, -8 + Math.sin(q) * r * .3, 150 + Math.cos(q) * (r + 26 * (1 - f)), -8 + Math.sin(q) * (r + 26 * (1 - f)) * .3, 2.4 * (1 - f), i % 2 ? p.lite : p.main, 1 - f, p.core); } } });
  R('md_spark', { dur: .9, hitAt: 0, anchor: 'center', draw(g, t, k) { const a = 1 - seg(t, .45, .9); add(g); k.glow(g, 0, 0, 80 * (1 - seg(t, 0, .4)), CY.main, .7 * a); g.lineJoin = 'round'; for (let i = 0; i < 4; i++) { const n = Math.floor(t * 20) + i * 5; if (hash(n, 1) > .72) continue; const q = hash(n, 2) * TAU, r = 40 + 50 * hash(n, 3), pts = k.bolt(n, Math.cos(q) * 14, Math.sin(q) * 20, Math.cos(q) * r, Math.sin(q) * r, .3, 4); k.polyline(g, pts); g.strokeStyle = rgba(CY.main, .5 * a); g.lineWidth = 6; g.stroke(); g.strokeStyle = rgba('#fff', a); g.lineWidth = 1.8; g.stroke(); } k.spray(g, CY, t, { n: 14, sp: [90, 280], life: [.25, .6], seed: 5, grav: 420 }); } });
  R('md_call', { dur: 3, benchLen: 1, anchor: 'center', draw(g, t, k, o) { const L = o.len || 1, a = Math.min(1, t * 8) * (1 - seg(t, L - .15, L)); if (t > L) return false; add(g); g.lineCap = 'round'; for (let i = 0; i < 3; i++) { const f = (t * 1.6 + i / 3) % 1; for (const q of [0, PI]) arc(g, CY.main, a * (1 - f) * .95, 3.4, 0, -38, 30 + 44 * f, q - .5, q + .5); } } });
  R('md_jam', { dur: 1.05, hitAt: .3, anchor: 'center', draw(g, t, k) {
    const inn = seg(t, 0, .3), a = 1 - seg(t, .62, 1.05); add(g); g.lineCap = 'round';
    for (let i = 0; i < 4; i++) { const f = seg(t, i * .06, .3 + i * .05), r = lerp(150, 34 + i * 13, ease.inQuad(f)); if (f > 0) for (let j = 0; j < 4; j++) arc(g, i % 2 ? CY.lite : CY.main, a * f * .9, 4 - i * .5, 0, 0, r, j * PI / 2 + t * (i % 2 ? 3 : -3), j * PI / 2 + t * (i % 2 ? 3 : -3) + .8); }
    if (inn >= 1) { const u = t - .3; k.glow(g, 0, 0, 66 * (1 - seg(u, 0, .3)), CY.lite, .9 * (1 - seg(u, 0, .3)));
      for (let i = 0; i < 13; i++) { const st = Math.floor(u * 22) + i, y = -78 + 156 * hash(st, 5), w = 30 + 84 * hash(st, 6), x = (hash(st, 7) - .5) * 46; g.fillStyle = rgba(i % 3 ? CY.main : i % 2 ? '#ff6b8a' : '#fff', a * (.35 + .5 * hash(st, 8))); g.fillRect(x - w / 2, y, w, 2 + 5 * hash(st, 9)); } } } });
  const beamAt = [84, -112];   // where the drone hangs, from the target's chest: on our side of him, below the page's own panel
  R('md_drone', { dur: 1e6, benchLen: 1.6, calm: 1.2, anchor: 'center', draw(g, t, k, o) { if (gone(o, t, .45)) return false; const e = ease.outCubic(seg(t, 0, .5)), f = o.end != null ? ease.inQuad(seg(t, o.end, o.end + .45)) : 0, x = beamAt[0] + 420 * (1 - e) + 380 * f, y = beamAt[1] - 60 * (1 - e) - 120 * f + Math.sin(t * 3.4) * 5, im = pic('drone'); if (im) { g.save(); g.translate(x, y); g.rotate((1 - e) * .22 - f * .2 + Math.sin(t * 2.3) * .03); g.drawImage(im, -58, -33, 116, 66); g.restore(); } add(g); k.glow(g, x + 11, y + 7, 9 + 2 * Math.sin(t * 9), CY.lite, .8); } });
  R('md_beam', { dur: .5, hitAt: .02, anchor: 'center', draw(g, t, k) { const a = 1 - seg(t, .12, .42), w = 9 * (1 - seg(t, .1, .42)) + 1, x = beamAt[0] - 8, y = beamAt[1] + 14, hx = 14, hy = -30; add(g); k.streak(g, x, y, hx, hy, w * 1.7, CY.main, a, '#fff'); k.glow(g, x, y, 24, CY.lite, a); k.burst(g, { deep: '#7a3b08', main: '#ffb42e', lite: '#ffeaa8', core: '#fff' }, hx, hy, 40 * ease.outExpo(seg(t, 0, .12)), { a, n: 9, seed: 3 }); add(g); k.spray(g, CY, t, { n: 12, x: hx, y: hy, sp: [120, 330], life: [.2, .42], seed: 8 }); } });
  R('md_dark', { dur: 1.7, hitAt: .2, anchor: 'ground', back(g, t, k) { const [x, y, w, h] = k.view, on = t < .1 ? .75 : t < .17 ? .15 : t < .24 ? .85 : .8 * (1 - seg(t, 1.05, 1.65)); over(g); g.fillStyle = rgba('#02050c', on); g.fillRect(x, y, w, h); }, draw(g, t, k) { const [x, y, w] = k.view, f = seg(t, .05, .5); if (f <= 0 || f >= 1) return; add(g); for (let i = 0; i < 2; i++) { const yy = y + 60 + i * 60, q = k.bolt(9 + i + Math.floor(t * 18), x, yy, x + w, yy + 20, .05, 6); g.lineJoin = 'round'; k.polyline(g, q); g.strokeStyle = rgba(CY.main, .35 * (1 - f)); g.lineWidth = 7; g.stroke(); g.strokeStyle = rgba('#fff', .9 * (1 - f)); g.lineWidth = 1.8; g.stroke(); } } });
  R('md_aim', { dur: 1.2, hitAt: .3, anchor: 'center', draw(g, t, k) { const f = ease.outBack(seg(t, 0, .3)), a = Math.min(1, t * 9) * (1 - seg(t, .8, 1.15)), r = lerp(130, 48, f), lock = seg(t, .3, .5); add(g); g.save(); g.rotate((1 - f) * 1.4); for (let j = 0; j < 4; j++) { arc(g, CY.main, a, 4.4, 0, 0, r, j * PI / 2 + .22, j * PI / 2 + 1.35); const q = j * PI / 2; k.streak(g, Math.cos(q) * r * .72, Math.sin(q) * r * .72, Math.cos(q) * r * 1.26, Math.sin(q) * r * 1.26, 3.2, CY.lite, a); } g.restore(); arc(g, '#fff', a * (1 - lock) * (t > .3 ? 1 : 0), 6 * (1 - lock), 0, 0, 48 + 50 * lock, 0, TAU); k.glow(g, 0, 0, 7, t > .3 ? '#ffd27a' : CY.lite, a); } });
  R('md_fake', { dur: 1.35, hitAt: .3, anchor: 'center', draw(g, t, k) { const a = Math.min(1, t * 8) * (1 - seg(t, .95, 1.3)); over(g); for (let i = 0; i < 3; i++) { const f = ease.outBack(seg(t, i * .07, .24 + i * .07)), st = Math.floor(t * 14) + i * 7, jx = t < .5 ? (hash(st, 2) - .5) * 9 : 0, x = [-66, 62, -48][i] + jx, y = [-74, -40, 30][i]; if (f <= 0) continue; g.save(); g.translate(x, y); g.scale(f, f); g.globalAlpha = a; g.fillStyle = 'rgba(8,18,26,.9)'; g.strokeStyle = rgba(i === 1 ? '#ff6b8a' : CY.main, 1); g.lineWidth = 2.4; g.beginPath(); g.rect(-34, -19, 68, 38); g.fill(); g.stroke(); g.fillStyle = rgba(i === 1 ? '#ff6b8a' : CY.lite, 1); for (let j = 0; j < 3; j++) g.fillRect(-26, -10 + j * 9, 14 + 38 * hash(st + j, 4), 3.4); g.restore(); } g.globalAlpha = 1; const u = seg(t, .3, .62); if (u > 0) { add(g); g.save(); g.translate(0, -112); g.rotate(PI * 2 * ease.outCubic(u)); glyph(g, '\uf2f1', 44, '#ffd27a', a); g.restore(); } } });
  R('md_crate', { dur: 1.5, hitAt: .42, anchor: 'ground', draw(g, t, k) { const f = ease.outQuad(seg(t, 0, .42)), a = 1 - seg(t, .95, 1.4), y = lerp(-330, -16, f), sw = Math.sin(t * 6) * 9 * (1 - f), ch = 1 - seg(t, .42, .62); over(g); g.globalAlpha = a; if (ch > 0) { g.save(); g.translate(sw, y - 74 + 46 * (1 - ch)); g.scale(1, ch); g.strokeStyle = '#dfe9ee'; g.lineWidth = 1.6; g.beginPath(); for (const x of [-40, -14, 14, 40]) { g.moveTo(x, 0); g.lineTo(x * .3, 58); } g.stroke(); for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#e8edf0' : '#e0563f'; g.beginPath(); g.moveTo(-44 + i * 22, 0); g.quadraticCurveTo(-34 + i * 18, -46, 0, -48); g.quadraticCurveTo(-16 + i * 16, -40, -22 + i * 22, 0); g.closePath(); g.fill(); } g.restore(); } g.save(); g.translate(sw * .4, y); g.fillStyle = '#f0f3f4'; g.strokeStyle = '#5b6a72'; g.lineWidth = 2.4; g.beginPath(); g.rect(-20, -16, 40, 31); g.fill(); g.stroke(); g.fillStyle = '#e0563f'; g.fillRect(-4, -11, 8, 21); g.fillRect(-10.5, -4.5, 21, 8); g.restore(); g.globalAlpha = 1; add(g); if (t > .42) k.dust(g, 0, 0, seg(t, .42, 1), { r: 60, a: .5 }); } });
  R('an_snow', { dur: 1e6, benchLen: 1.2, calm: 1, anchor: 'ground', demo: { burst: 1 }, draw(g, t, k, o) { if (o.burst && t > 1.1 || gone(o, t, .4)) return false; const a = Math.min(1, t * 6) * (o.burst ? 1 - seg(t, .7, 1.1) : out(o, t, .4)); add(g); flat(g, () => { for (let i = 0; i < 3; i++) { const q = t * 2.6 + i * TAU / 3; arc(g, SNOW.main, .7 * a, 5, 0, 0, 58 + 12 * i, q, q + 1.5); arc(g, '#fff', .8 * a, 1.8, 0, 0, 58 + 12 * i, q + .5, q + 1.5); } }); for (let i = 0; i < (o.burst ? 26 : 12); i++) { const L = .9 + hash(i, 2) * .5, f = ((t + hash(i, 3) * L) % L) / L, q = hash(i, 4) * TAU + t * 1.6, r = 40 + 44 * hash(i, 5); k.star4(g, Math.cos(q) * r, Math.sin(q) * r * SQ - 8 - f * (60 + 90 * hash(i, 6)), 4 + 5 * hash(i, 7), i % 3 ? SNOW.lite : '#fff', a * Math.sin(f * PI), t * 2 + i, .22); } } });
  R('an_dodge', { dur: .85, hitAt: 0, anchor: 'ground', draw(g, t, k) { add(g); const a = 1 - seg(t, .1, .7); for (let i = 0; i < 9; i++) { const y = -14 - 150 * hash(i, 1), f = ease.outExpo(seg(t, hash(i, 2) * .06, .3)), x = 70 - 190 * f * (.6 + .5 * hash(i, 3)); k.streak(g, 70 - 40 * hash(i, 4), y, x, y, 2.4 + 2.6 * hash(i, 5), i % 2 ? SNOW.main : SNOW.lite, a * .8, '#fff'); } k.spray(g, SNOW, t, { n: 24, y: -10, x: 20, ang: -PI / 2, spread: 2.4, sp: [60, 260], life: [.4, .8], size: [2, 4.6], grav: 160, kind: 'glow', seed: 5 }); k.dust(g, 0, 0, seg(t, 0, .6), { r: 80, c: '#cfe2f5', c2: '#fff', a: .55 }); } });
  R('an_dot', { dur: 1.1, hitAt: .06, anchor: 'center', draw(g, t, k, o) { const u = t - .06, a = 1 - seg(t, .7, 1.08); add(g); if (u < 0) { k.streak(g, -120 + 120 * seg(t, 0, .06), 0, -30 + 30 * seg(t, 0, .06), 0, 5, QI.main, .9, '#fff'); return; } k.star4(g, 0, 0, 92 * (1 - seg(u, 0, .34)), QI.lite, 1 - seg(u, .1, .34), .2, .09); k.ring(g, QI.main, 0, 0, 12 + 76 * ease.outCubic(seg(u, 0, .4)), { w: 9 * (1 - seg(u, 0, .4)), a: 1 - seg(u, .1, .42) }); if (!o.ok) return; const f = ease.outBack(seg(u, .08, .26)); over(g); g.save(); g.scale(2.1 - 1.1 * f, 2.1 - 1.1 * f); g.rotate(-.12); g.globalAlpha = a * Math.min(1, f + .1); g.fillStyle = '#b32a1c'; g.beginPath(); g.rect(-25, -25, 50, 50); g.fill(); g.strokeStyle = '#ffd9b8'; g.lineWidth = 2.2; g.strokeRect(-20.5, -20.5, 41, 41); g.fillStyle = '#ffeed6'; g.font = '700 32px "LXGW WenKai TC","LXGW WenKai","Noto Serif TC",serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('封', 0, 2); g.restore(); g.globalAlpha = 1; } });
  let palmPic = null; const palm = () => { if (palmPic || !document.fonts.check('900 20px "Font Awesome 6 Free"')) return palmPic; const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 340; x.font = '900 230px "Font Awesome 6 Free"'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.shadowColor = QI.main; x.shadowBlur = 34; x.fillStyle = rgba(QI.main, .42); x.fillText('\uf256', 170, 170); x.shadowBlur = 0; [[15, QI.deep, .5], [8, QI.main, .8], [3.4, '#fffaf0', 1]].forEach(([w, c1, al]) => { x.lineWidth = w; x.strokeStyle = rgba(c1, al); x.strokeText('\uf256', 170, 170); }); return palmPic = c; };
  R('an_palm', { dur: 1.1, hitAt: .3, anchor: 'center', draw(g, t, k) { const f = ease.outQuad(seg(t, 0, .34)), a = Math.min(1, t * 10) * (1 - seg(t, .32, .66)), im = palm(); add(g);
    for (let i = 0; i < 3; i++) { const u = seg(t, i * .08, .46 + i * .08); if (u > 0 && u < 1) { g.save(); g.translate(60 + 330 * u, 0); g.scale(.34, 1); k.ring(g, i % 2 ? QI.lite : QI.main, 0, 0, 60 + 110 * u, { w: 24 * (1 - u), a: (1 - u) * .85, side: 0 }); g.restore(); } }
    if (im) for (let i = 3; i >= 0; i--) { const q = Math.max(0, f - i * .1), s = lerp(.35, 1.08, q), al = a * (i ? .2 - i * .04 : 1); if (al <= 0) continue; g.save(); g.globalAlpha = al; g.translate(lerp(40, 330, q), -14); g.transform(s * .74, -.1 * s, 0, s, 0, 0); g.drawImage(im, -170, -170); g.restore(); }
    for (let i = 0; i < 9; i++) { const y = -96 + i * 22 + 8 * hash(i, 2), x1 = lerp(40, 300, f) - 30 * hash(i, 5), L = 130 * a * (.5 + .5 * hash(i, 7)); if (L > 4) k.streak(g, x1, y, x1 - L, y, 2.4, i % 2 ? QI.main : QI.lite, a * .8, '#fff'); }
    k.glow(g, lerp(40, 330, f), -10, 90, QI.main, a * .3); } });
  R('an_breath', { dur: 6, benchLen: 1.2, anchor: 'ground', back(g, t, k, o) { const L = o.len || 1.2, a = Math.min(1, t * 5) * (1 - seg(t, L - .2, L)); if (t > L) return; k.pool(g, 0, 2, 108, QI.main, .6 * a, SQ); over(g); flat(g, () => { g.save(); g.rotate(-t * 1.6); glyph(g, '\uf6ad', 172, QI.lite, .82 * a); g.restore(); add(g); k.dashRing(g, QI.main, 0, 0, 108, { w: 7, a, n: 8, rot: t * 1.2 }); }); }, draw(g, t, k, o) { const L = o.len || 1.2, a = Math.min(1, t * 5) * (1 - seg(t, L - .2, L)); if (t > L) return false; add(g); for (let i = 0; i < 18; i++) { const D = .5 + .3 * hash(i, 1), f = ((t + hash(i, 2) * D) % D) / D, q = hash(i, 3) * TAU + (1 - f) * 2.2, r = lerp(130, 8, ease.inQuad(f)), x = Math.cos(q) * r, y = -78 + Math.sin(q) * r * .62; k.streak(g, x, y, x + Math.cos(q + 1.9) * 15, y + Math.sin(q + 1.9) * 10, 2.6, i % 3 ? QI.main : QI.lite, a * Math.sin(f * PI) * .9, '#fff'); } } });
  R('an_lotus', { dur: 1.7, hitAt: .5, anchor: 'ground', back(g, t, k) { const e = ease.outBack(seg(t, 0, .4)), a = Math.min(1, t * 6) * (1 - seg(t, 1.1, 1.6)); k.pool(g, 0, 2, 120, '#7fe0a0', .6 * a, SQ); over(g); flat(g, () => { for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 9; i++) { const q = (i + ring * .5) * TAU / 9 + t * .25, r = (ring ? 52 : 84) * e; k.leaf(g, Math.cos(q) * r, Math.sin(q) * r, (ring ? 17 : 23) * e, q, ring ? '#fff1d8' : i % 2 ? '#ffd59a' : '#ffc07a', a, 1); } }); }, draw() { } });
  const hangAt = [[-54, -166, -.24], [54, -160, .24], [86, -112, .44]];
  R('an_swords', { dur: 1e6, benchLen: 1.4, calm: .9, anchor: 'ground', demo: { n: 3 }, draw(g, t, k, o) { if (gone(o, t, .35)) return false; const n = typeof o.n === 'function' ? o.n() : o.n || 3, im = pic('jian'); for (let i = 0; i < n; i++) { const f = ease.outBack(seg(t, i * .08, .36 + i * .08)), [x, y, r] = hangAt[i], b = Math.sin(t * 2.4 + i * 2) * 4; if (f <= 0) continue; add(g); k.glow(g, x, y + b, 34, QI.main, .34 * out(o, t, .35)); over(g); g.save(); g.translate(x, y + b + 60 * (1 - f)); g.rotate(r); g.globalAlpha = Math.min(1, f) * out(o, t, .35); if (im) g.drawImage(im, -10, -40, 20, 80); g.restore(); } } });
  R('an_fly', { dur: 6, benchLen: .5, anchor: 'center', draw(g, t, k, o) { const P = o.pts; if (!P || !P.length) return t < 1; if (o.end != null && t > o.end) return false; const h = P[P.length - 1], p = P[Math.max(0, P.length - 6)], q = Math.atan2(h[1] - p[1], h[0] - p[0]), im = pic('jian'); add(g); k.streak(g, p[0], p[1], h[0], h[1], 8, QI.main, .7, QI.lite); over(g); g.save(); g.translate(h[0], h[1]); g.rotate(q + PI / 2); if (im) g.drawImage(im, -11, -44, 22, 88); g.restore(); } });
  R('ward_qi', { dur: 1e6, benchLen: 1.4, calm: .8, anchor: 'ground', demo: { endAt: .9 }, draw(g, t, k, o) { const L = .5; if (gone(o, t, L)) return false; const e = ease.outBack(seg(t, 0, .3)), b = o.end != null ? seg(t, o.end, o.end + L) : 0, a = 1 - b, w = 74 * e * (1 + .25 * b), h = 186 * e * (1 + .12 * b); g.save(); g.beginPath(); g.moveTo(-w, 0); g.bezierCurveTo(-w * .95, -h * .62, -w * .82, -h, 0, -h); g.bezierCurveTo(w * .82, -h, w * .95, -h * .62, w, 0); g.quadraticCurveTo(0, 26, -w, 0); g.closePath(); add(g); const gr = g.createRadialGradient(0, -h * .45, 20, 0, -h * .45, h * .62); gr.addColorStop(0, rgba(QI.main, .02 * a)); gr.addColorStop(.7, rgba(QI.main, .16 * a)); gr.addColorStop(1, rgba(QI.lite, .5 * a)); g.fillStyle = gr; g.fill(); g.strokeStyle = rgba(QI.main, .85 * a); g.lineWidth = 4; g.stroke(); g.strokeStyle = rgba('#fff', .8 * a); g.lineWidth = 1.4; g.stroke(); g.clip(); for (const [y, n] of [[-h * .3, 9], [-h * .62, 7]]) for (let i = 0; i < n; i++) { const q = (i / n + t * .06) % 1 * TAU, x = Math.sin(q) * w * .86; if (Math.cos(q) > 0) k.sign(g, i, x, y + Math.cos(q) * 7, 7.5, 0, QI.lite, .8 * a, 1.8); } g.restore(); if (b > 0) { add(g); k.spray(g, QI, t - o.end, { n: 18, y: -90, sp: [120, 340], life: [.25, .5], seed: 6 }); } } });
  R('ow_rain', { dur: 1.15, hitAt: .3, anchor: 'ground', draw(g, t, k) { const a = 1 - seg(t, .7, 1.1); add(g); for (let i = 0; i < 22; i++) { const L = .24, f = ((t + hash(i, 1) * L) % L) / L, x = -84 + 168 * hash(i, 2), y = lerp(-380, t > .25 ? -190 + Math.abs(x) * .32 : 0, f); k.streak(g, x + 5, y - 32, x, y, 1.8, '#9fc4e8', a * .8, '#fff'); } } });
  R('ow_umbrella', { dur: 1e6, benchLen: 1.4, calm: .8, anchor: 'ground', demo: { endAt: .9 }, draw(g, t, k, o) { const L = .5; if (gone(o, t, L)) return false; const e = ease.outBack(seg(t, 0, .34)), b = o.end != null ? seg(t, o.end, o.end + L) : 0, a = 1 - b, w = 88 * e * (1 + .3 * b), y = -176 - 22 * b, h = 46 * e; g.save(); g.translate(0, y); g.rotate(-.1); over(g); g.strokeStyle = rgba('#e9cf8e', .9 * a); g.lineWidth = 3; g.beginPath(); g.moveTo(0, -h); g.lineTo(0, 52); g.stroke(); for (let i = 0; i < 6; i++) { const x0 = -w + i * w / 3, x1 = x0 + w / 3; g.fillStyle = rgba(i % 2 ? '#31517f' : '#466ea3', .86 * a); g.beginPath(); g.moveTo(0, -h); g.quadraticCurveTo(x0 * .82, -h * .82, x0, 4); g.quadraticCurveTo((x0 + x1) / 2, -9, x1, 4); g.quadraticCurveTo(x1 * .82, -h * .82, 0, -h); g.closePath(); g.fill(); } add(g); g.strokeStyle = rgba('#d6eaff', .75 * a); g.lineWidth = 1.8; g.beginPath(); g.moveTo(-w, 4); g.quadraticCurveTo(-w * .82, -h * .82, 0, -h); g.quadraticCurveTo(w * .82, -h * .82, w, 4); g.stroke(); k.glow(g, 0, 26, 40, LAMP.main, .32 * a); g.restore(); if (b > 0) k.spray(g, { deep: '#3a68a8', main: '#8fc0ee', lite: '#e2f2ff', core: '#fff' }, t - o.end, { n: 22, y: -170, ang: -PI / 2, spread: 2.8, sp: [90, 320], life: [.3, .6], seed: 4, kind: 'drop', size: [2, 4], grav: 620 }); } });
  R('ow_shot', { dur: .7, hitAt: .28, anchor: 'center', draw(g, t, k) { const f = ease.outQuad(seg(t, 0, .28)), a = 1 - seg(t, .4, .7), w = lerp(170, 78, f), h = lerp(190, 104, f); add(g); g.strokeStyle = rgba('#fff', a); g.lineWidth = 5; g.lineCap = 'square'; for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.beginPath(); g.moveTo(x * w, y * (h - 30)); g.lineTo(x * w, y * h); g.lineTo(x * (w - 30), y * h); g.stroke(); } const u = seg(t, .28, .52); if (t > .28 && u < 1) { g.fillStyle = rgba('#fff', .8 * (1 - u)); g.fillRect(-90, -116, 180, 232); k.star4(g, 0, -20, 190 * (1 - u), '#fff', 1 - u, 0, .06); } } });
  R('ow_photo', { dur: 1e6, benchLen: 1.3, calm: .5, anchor: 'ground', demo: { endAt: .8 }, back(g, t, k, o) { if (gone(o, t, .4)) return; const a = out(o, t, .4) * Math.min(1, t * 8); g.save(); g.translate(0, -88); g.rotate(-.05); over(g); g.fillStyle = rgba('#5a4326', .5 * a); g.fillRect(-84, -112, 168, 206); g.restore(); }, draw(g, t, k, o) { if (gone(o, t, .4)) return false; const b = o.end != null ? seg(t, o.end, o.end + .4) : 0, a = (1 - b) * Math.min(1, t * 8), e = 1 + .12 * (1 - ease.outBack(seg(t, 0, .22))) + .1 * b; g.save(); g.translate(0, -88 - 20 * b); g.rotate(-.05 - .1 * b); g.scale(e, e); over(g); g.fillStyle = rgba('#c79a55', .17 * a); g.fillRect(-82, -110, 164, 196); g.fillStyle = rgba('#f4ead6', a); g.beginPath(); g.rect(-92, -120, 184, 236); g.rect(82, -110, -164, 194); g.fill('evenodd'); g.strokeStyle = rgba('#8a7350', .7 * a); g.lineWidth = 1.4; g.strokeRect(-92, -120, 184, 236); g.restore(); } });
  R('ow_path', { dur: 1.75, hitAt: .55, anchor: 'ground', demo: { to: [320, 0] }, draw(g, t, k, o) { const [tx, ty] = o.to || [320, 0], a = 1 - seg(t, 1.2, 1.7), N = 8, sgn = tx < 0 ? -1 : 1; add(g);
    for (let i = 0; i < N; i++) { const at0 = .04 + (N - 1 - i) * .07, f = ease.outBack(seg(t, at0, at0 + .16)), u = i / (N - 1), x = lerp(58 * sgn, tx - 40 * sgn, u), y = lerp(6, ty + 4, u) + (i % 2 ? 9 : -9), hot = 1 - .55 * seg(t, at0 + .1, at0 + .6); if (f <= 0) continue; g.save(); g.translate(x, y); g.save(); g.scale(1, .4); k.glow(g, 0, 0, 44 * f, LAMP.main, .75 * a * hot); g.restore(); over(g); g.fillStyle = rgba('#fff3d2', .95 * a); g.beginPath(); g.ellipse(-8 * sgn * f, 0, 9.5 * f, 6.2 * f, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(10.5 * sgn * f, 0, 5.4 * f, 5 * f, 0, 0, TAU); g.fill(); add(g); g.restore(); k.star4(g, x, y - 16 - 26 * seg(t, at0, at0 + .7), 9 * f * hot, SNOW.lite, a * hot, 0, .25); }
    const s0 = Math.min(1, t * 4) * a; for (let i = 0; i < 46; i++) { const L = 1.5 + hash(i, 1), f = ((t + hash(i, 2) * L) % L) / L, x = lerp(-70 * sgn, tx + 70 * sgn, hash(i, 3)) + 16 * Math.sin(t * 2.2 + i), y = lerp(-310, 14, f), r = 2.2 + 3.4 * hash(i, 4); k.glow(g, x, y, r * 1.7, '#dbeaff', s0 * Math.sin(f * PI) * .95); } } });
  R('ow_lamp', { dur: 1e6, benchLen: 1.3, calm: .8, anchor: 'ground', demo: { endAt: .8 }, draw(g, t, k, o) { if (gone(o, t, .4)) return false; const a = Math.min(1, t * 5) * out(o, t, .4), y = -222 + Math.sin(t * 2) * 2; add(g); k.cone(g, LAMP.main, 0, y + 10, PI / 2, 240, .38, .72 * a); k.glow(g, 0, y + 6, 34, LAMP.lite, a); over(g); g.fillStyle = rgba('#20242e', a); g.beginPath(); g.moveTo(-17, y + 2); g.quadraticCurveTo(0, y - 20, 17, y + 2); g.closePath(); g.fill(); add(g); for (let i = 0; i < 9; i++) { const L = 1.6, f = ((t + hash(i, 1) * L) % L) / L; k.glow(g, -48 + 96 * hash(i, 2) + 6 * Math.sin(t * 2 + i), y + 20 + 190 * f, 3.2, '#fff', a * Math.sin(f * PI) * .8); } } });
  R('ow_candle', { dur: 1e6, benchLen: 1.4, calm: .8, anchor: 'ground', demo: { endAt: .9 }, draw(g, t, k, o) { if (o.burst && t > .9) return false; const L = .45; if (gone(o, t, L)) return false; const b = o.end != null ? seg(t, o.end, o.end + L) : 0, a = Math.min(1, t * 6) * (1 - b) * (o.burst ? 1 - seg(t, .4, .9) : 1); if (o.burst) { add(g); k.pool(g, 0, 2, 150 * ease.outCubic(seg(t, 0, .4)), LAMP.main, .8 * a, SQ); return; } add(g); k.pool(g, 0, 2, 104, LAMP.main, .55 * a, SQ); for (let i = 0; i < 9; i++) { const q = i * TAU / 9 + .3, x = Math.cos(q) * 82 * (1 + b), y = Math.sin(q) * 82 * SQ, z = i % 3, fl = 1 + .16 * Math.sin(t * 11 + i * 2.3), hgt = 14 + z * 5; over(g); g.fillStyle = rgba('#efe2c6', a); g.fillRect(x - 4, y - hgt, 8, hgt); g.fillStyle = rgba('#b89d6c', a); g.fillRect(x + 1, y - hgt, 3, hgt); add(g); k.glow(g, x, y - hgt - 7, 13 * fl, LAMP.main, .9 * a); k.shard(g, x, y - hgt - 8, PI / 2, 21 * fl, 10, LAMP.lite, a); } if (b > 0) k.spray(g, LAMP, t - o.end, { n: 22, y: -40, ang: -PI / 2, spread: 2, sp: [90, 330], life: [.3, .55], seed: 7, kind: 'glow', size: [3, 6], grav: -60 }); } });
  R('ow_answer', { dur: .8, hitAt: .12, anchor: 'center', draw(g, t, k) { const s = k.swing(t, .1, .08, .4); k.crescent(g, LAMP, Object.assign({ R: 96, w: 40, a0: -2.2, a1: .9, sq: .9, x: -16, seed: 3 }, s)); add(g); if (t > .1) k.spray(g, LAMP, t - .1, { n: 18, sp: [100, 330], life: [.25, .55], seed: 2, kind: 'glow', size: [3, 6], grav: -120 }); } });
  R('ow_tower', { dur: 1e6, benchLen: 2, calm: 1.2, anchor: 'ground', demo: {}, back(g, t, k, o) { if (gone(o, t, .6)) return; const e = ease.outCubic(seg(t, 0, .5)), a = e * out(o, t, .6), im = pic('tower'); over(g); g.save(); g.globalAlpha = a; if (im) g.drawImage(im, -52, -208 + 40 * (1 - e), 104, 208); g.restore(); add(g); const u = o.aim && o.aim(), y = -176 + 40 * (1 - e), q = u ? Math.atan2(u[1] - y, u[0]) : -.12 + .5 * Math.sin(t * .9), on = u ? 1 : .55; k.cone(g, LAMP.main, 0, y, q, u ? Math.hypot(u[0], u[1] - y) * 1.5 : 430, .13, .8 * a * on); k.cone(g, '#fff', 0, y, q, u ? Math.hypot(u[0], u[1] - y) * 1.3 : 330, .05, .6 * a * on); k.cone(g, LAMP.main, 0, y, q + PI, 210, .13, .4 * a); k.glow(g, 0, y, 30, LAMP.lite, a); }, draw(g, t, k, o) { if (gone(o, t, .6)) return false; } });
  R('ow_road', { dur: 1.2, hitAt: .7, anchor: 'center', demo: { to: [-300, 0] }, draw(g, t, k, o) { const [tx, ty] = o.to || [-300, 0]; add(g); for (let i = 0; i < 20; i++) { const s = hash(i, 1) * .28, f = seg(t, s, s + .55); if (f <= 0 || f >= 1) continue; const e = ease.inOutSine(f), P = e => [lerp((hash(i, 2) - .5) * 44, tx + (hash(i, 3) - .5) * 24, e), lerp((hash(i, 4) - .5) * 50, ty, e) - Math.sin(e * PI) * (50 + 80 * hash(i, 5))], [x, y] = P(e), [x1, y1] = P(Math.max(0, e - .09)); k.streak(g, x1, y1, x, y, 4.2, LAMP.main, .85 * Math.sin(f * PI) + .1, LAMP.core); k.glow(g, x, y, 8, LAMP.lite, .8 * Math.sin(f * PI)); } } });
})();

// fx-waste.js

(function () {
  'use strict';
  const R = VFXFree.register, K = VFXFree.kit, { TAU, hash, seg, ease, lerp, rgba } = K, PI = Math.PI, SQ = .27, LAMP = { main: '#ffb648', lite: '#ffe9b0' }, GRIT = ['#d9b98a', '#b8925f', '#f0dcb4'];
  const add = g => { g.globalCompositeOperation = 'lighter'; }, over = g => { g.globalCompositeOperation = 'source-over'; };
  const gone = (o, t, d) => o.end != null && t > o.end + d, out = (o, t, d) => o.end != null ? 1 - seg(t, o.end, o.end + d) : 1;
  const pics = {}, pic = n => { const p = pics[n]; if (p) return p.ok ? p : null; const i = pics[n] = new Image(); i.onload = () => { i.ok = 1; }; i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(window.BATTLE_OBJ[n].replace('<svg ', '<svg width="240" height="240" ')); return null; };
  ['bottle', 'lamp', 'pan'].forEach(pic);
  const put = (g, n, x, y, w, turn, a) => { const im = pic(n); if (!im) return; over(g); g.save(); g.globalAlpha = a; g.translate(x, y); g.rotate(turn); g.drawImage(im, -w / 2, -w / 2, w, w); g.restore(); };
  const flame = (g, x, y, h, w, t, sd, a) => { for (const [c, z] of [['#d2500f', 1], ['#ff9a2a', .74], ['#ffe08a', .44]]) { const H = h * z * (1 + .16 * Math.sin(t * 13 + sd)), W = w * z, s = Math.sin(t * 9 + sd * 2) * w * .35; g.fillStyle = rgba(c, a); g.beginPath(); g.moveTo(x - W, y); g.bezierCurveTo(x - W * 1.1, y - H * .5, x + s - W * .3, y - H * .6, x + s, y - H); g.bezierCurveTo(x + s + W * .2, y - H * .6, x + W * 1.1, y - H * .4, x + W, y); g.closePath(); g.fill(); } };
  R('wl_throw', { dur: 12, benchLen: .6, anchor: 'center', demo: { pts: [[-160, 0, 0], [0, -40, .3]], now: .3, wall: 0, s: 1 }, draw(g, t, k, o) { if (o.end != null) return false; const P = o.pts; if (!P || !P.length) return true; const h = P[P.length - 1], T = h[2]; put(g, 'bottle', h[0], h[1], 62 * (o.s || 1), T * 15, 1); add(g); for (let i = 0; i < P.length; i += 2) { const f = (T - P[i][2]) / .28; if (f < 1) k.glow(g, P[i][0], P[i][1], 15 * (1 - f), '#ff8a2a', .5 * (1 - f)); } } });
  R('wl_glass', { dur: .7, hitAt: 0, anchor: 'center', draw(g, t, k) { over(g); for (let i = 0; i < 12; i++) { const q = -PI * hash(i, 1), v = 130 + 190 * hash(i, 2), x = Math.cos(q) * v * t, y = Math.sin(q) * v * t + 420 * t * t, a = 1 - seg(t, .3, .65), z = 4 + 5 * hash(i, 3); g.save(); g.translate(x, y); g.rotate(t * 14 * (hash(i, 4) - .5) + i); g.fillStyle = rgba(i % 3 ? '#8fc07f' : '#dff2d6', a); g.beginPath(); g.moveTo(-z, z * .6); g.lineTo(z * .8, z * .3); g.lineTo(-z * .1, -z); g.closePath(); g.fill(); g.restore(); } } });
  R('wl_burn', { dur: 1e6, benchLen: 1.2, calm: .8, anchor: 'ground', demo: { endAt: .8 }, draw(g, t, k, o) { if (gone(o, t, .4)) return false; const a = Math.min(1, t * 6) * out(o, t, .4); add(g); k.pool(g, 0, 2, 78, '#ff8a2a', .55 * a, SQ); over(g); for (const [x, y, h, w, s] of [[-34, 3, 40, 11, 1], [30, 4, 46, 12, 4], [-6, 8, 34, 10, 7], [48, -1, 26, 8, 2]]) flame(g, x, y, h * (.3 + .7 * a), w, t, s, .95 * a); add(g); for (let i = 0; i < 7; i++) { const L = .8, f = ((t + hash(i, 1) * L) % L) / L; k.glow(g, -40 + 80 * hash(i, 2) + 8 * Math.sin(t * 5 + i), -20 - 96 * f, 3, '#ffb45a', a * (1 - f)); } } });
  R('wl_bleed', { dur: 1e6, benchLen: 1.2, calm: .8, anchor: 'ground', demo: { endAt: .8 }, draw(g, t, k, o) { if (gone(o, t, .3)) return false; const a = Math.min(1, t * 8) * out(o, t, .3); over(g); g.lineCap = 'round'; for (const [x, y] of [[-16, -74], [-6, -56]]) { g.strokeStyle = rgba('#4a1d10', .9 * a); g.lineWidth = 7; g.beginPath(); g.moveTo(x - 13, y + 8); g.lineTo(x + 13, y - 8); g.stroke(); g.strokeStyle = rgba('#ff9a5a', a); g.lineWidth = 2.6; g.stroke(); } for (let i = 0; i < 12; i++) { const L = .75, f = ((t + hash(i, 1) * L) % L) / L; g.fillStyle = rgba(GRIT[i % 3], a * (1 - f * f)); g.beginPath(); g.arc(-22 + 20 * hash(i, 2) - 8 * f, -66 + 14 * hash(i, 3) + 64 * f * f, 2.6 * (1 - .4 * f), 0, TAU); g.fill(); } } });
  R('wl_sand', { dur: 1.1, hitAt: .16, anchor: 'center', draw(g, t, k) { over(g); const a = 1 - seg(t, .55, 1.05); for (let i = 0; i < 46; i++) { const f = ease.outCubic(seg(t, hash(i, 9) * .06, .3 + .3 * hash(i, 1))), q = (hash(i, 2) - .5) * 1.1, r = lerp(-190, 20 + 46 * hash(i, 3), f), y = -30 + Math.sin(q) * 70 * f + 60 * t * t; g.fillStyle = rgba(GRIT[i % 3], a * (.5 + .5 * hash(i, 4))); g.beginPath(); g.arc(r, y, 1.6 + 2.6 * hash(i, 5), 0, TAU); g.fill(); } for (let i = 0; i < 7; i++) { const f = seg(t, .14, .8); if (f > 0) k.puff(g, 4 + 34 * (hash(i, 6) - .4) * (1 + f), -40 + 46 * (hash(i, 7) - .5) - 14 * f, 13 + 22 * f, i, '#cfae7e', .5 * (1 - f), i); } } });
  R('wl_lamp', { dur: 1e6, benchLen: 1.3, calm: .8, anchor: 'ground', demo: { endAt: .9 }, back(g, t, k, o) { const a = Math.min(1, t * 5) * out(o, t, .3); add(g); k.pool(g, 0, 2, 170 + 8 * Math.sin(t * 3), LAMP.main, .7 * a, SQ); }, draw(g, t, k, o) { if (gone(o, t, .3)) return false; const a = Math.min(1, t * 6) * out(o, t, .3), up = ease.outBack(seg(t, 0, .3)), y = -104 * up, sw = Math.sin(t * 2.1) * .07; over(g); g.lineCap = 'round'; for (const [c, w] of [['#2a2118', 9], ['#7b6040', 4.6]]) { g.strokeStyle = rgba(c, a); g.lineWidth = w; g.beginPath(); g.moveTo(-26, 3); g.lineTo(0, y + 26); g.moveTo(26, 3); g.lineTo(0, y + 26); g.moveTo(4, -4); g.lineTo(0, y + 26); g.stroke(); } add(g); k.glow(g, 0, y - 4, 76 + 6 * Math.sin(t * 7), LAMP.main, .6 * a); put(g, 'lamp', 0, y - 6, 78 * up, sw, a); add(g); for (let i = 0; i < 5; i++) { const q = t * (1.6 + .3 * i) + i * 1.7; k.glow(g, Math.cos(q) * (40 + 5 * i), y - 4 + Math.sin(q * 1.3) * 26, 3.4, LAMP.lite, .9 * a); } } });
  R('wl_lampout', { dur: .8, hitAt: 0, anchor: 'ground', draw(g, t, k) { over(g); const f = seg(t, 0, .75); for (let i = 0; i < 8; i++) k.puff(g, 40 * (hash(i, 1) - .5) * (1 + f), -100 - 60 * f * hash(i, 2), 9 + 20 * f, i, '#6d675f', .6 * (1 - f), i); add(g); k.glow(g, 0, -106, 60 * (1 - seg(t, 0, .15)), LAMP.lite, 1 - seg(t, 0, .15)); } });
  R('wl_pan', { dur: 1e6, benchLen: 1.3, calm: .8, anchor: 'ground', demo: { endAt: .9 }, draw(g, t, k, o) { if (gone(o, t, .3)) return false; const f = o.end != null ? seg(t, o.end, o.end + .3) : 0, a = Math.min(1, t * 7) * (1 - f), up = ease.outBack(seg(t, 0, .28)); g.save(); g.translate(60 + 26 * f, -70 - 3 * Math.sin(t * 2.6) - 34 * f); g.scale(.62, 1); g.rotate(.06 * Math.sin(t * 2.1) + f); put(g, 'pan', 0, 0, 104 * up, 0, a); const s = (t % 2.4) / .5; if (s < 1 && !f) { add(g); g.globalAlpha = 1; k.glow(g, -30 + 60 * s, -34 + 40 * s, 15 * Math.sin(s * PI), '#ffffff', .7 * a); } g.restore(); } });
  R('wl_wrap', { dur: 1.1, hitAt: .4, anchor: 'ground', draw(g, t, k) { over(g); g.lineCap = 'butt'; const a = 1 - seg(t, .75, 1.1); for (let i = 0; i < 3; i++) { const f = ease.outCubic(seg(t, i * .1, .4 + i * .1)); if (f <= 0) continue; const y = -46 - i * 17; for (const [c, w] of [['#6d5f47', 13], ['#f0e6d0', 9.5]]) { g.strokeStyle = rgba(c, a); g.lineWidth = w; g.beginPath(); g.ellipse(0, y, 47, 12, -.12, PI * 1.02, PI * 1.02 - TAU * f * .56, true); g.stroke(); } } } });
})();

// warm.js

window.BATTLE_WARM = {"modern":{"*":["sw_cut","sw_gather","sw_heavy","an_dodge","power_up","an_fly","sw_parry","sw_focus"],"umbrella":["ow_rain","ow_umbrella"],"freeze":["md_call","ow_shot","ow_photo"],"jam":["md_call","md_jam"],"drone":["md_call","md_drone","md_beam"],"blackout":["md_call","md_dark","md_spark"],"calib":["md_call","md_aim"],"fake":["md_call","md_fake"],"heal":["md_crate","sp_mend"],"ward":["shield_gunner"],"combo":["sw_combo"],"pierce":["sw_rise","land"],"sweep":["sw_sweep"],"rush":["sw_rush","sw_dash"],"counter":[],"qi":["sw_wave","sw_wave_hit"]},"ancient":{"*":["sw_cut","sw_gather","sw_heavy","an_dodge","power_up","an_fly","sw_parry","sw_focus"],"lure":["an_snow","ow_path","ow_lamp"],"watch":["ow_candle"],"snow":["an_snow"],"dian":["an_dot"],"palm":["an_breath","an_palm","bx_quake"],"swords":["an_swords"],"breath":["an_breath"],"heal":["an_lotus","sp_mend"],"ward":["ward_qi"],"combo":["sw_combo"],"pierce":["sw_rise","land"],"sweep":["sw_sweep"],"rush":["sw_rush","sw_dash"],"counter":[],"qi":["sw_wave","sw_wave_hit"]},"west":{"*":["sw_cut","sw_gather","sw_heavy","an_dodge","power_up","an_fly","sw_parry","sw_focus"],"light":["mg_circle","ow_tower"],"road":["ow_road","sp_mend"],"fire":["mg_circle","mg_release","proj_trail","fire_burst"],"bolt":["mg_circle","mg_sky","thunder_drop","mg_volt"],"ice":["mg_circle","mg_mark","mg_release","mg_lance","ice_spike","mg_lance_hit","frozen"],"meteor":["mg_circle","mg_sky","mg_mark","mg_release","proj_trail","fire_burst","mg_crater"],"tide":["mg_circle","tide_wave"],"heal":["mg_circle","sp_heal"],"ward":["mg_circle","shield_mage"],"combo":["sw_combo"],"pierce":["sw_rise","land"],"sweep":["sw_sweep"],"rush":["sw_rush","sw_dash"],"counter":[],"qi":["sw_wave","sw_wave_hit"]},"waste":{"*":["bx_jab","sw_gather","bx_hook","an_dodge","power_up","wl_lampout","an_fly","sw_parry","sw_cut","sw_heavy","sw_focus"],"bottle":["wl_throw","wl_glass","fire_burst","wl_burn"],"sand":["wl_sand"],"decoy":["wl_lamp"],"heal":["wl_wrap","sp_mend"],"ward":["wl_pan"],"pipe":["sw_sweep","hit_burst"],"pierce":[],"bat":["bx_quake"],"rush":[],"knife":["wl_bleed"],"cleaver":["hit_burst"],"counter":[],"axe":["bx_quake"],"pistol":["gn_flash","gn_bullet","gn_hit"],"shotgun":["gn_flash","gn_pellet","gn_hit_buck"],"qi":["ar_loose","ar_arrow","ar_hit"]}};

// cam.js

window.BATTLE_CAM = (function () {
  'use strict';
  const LAG = 1.25 / 3.2, SEL = 1.04, TILT = 6, ZOOM = { light: 1.12, heavy: 1.2, ult: 1.48, field: 1.05, party: 1.07 };
  const damp = (cur, target, vel, time, dt, max = Infinity) => { const w = 2 / Math.max(.02, time), x = w * dt, e = 1 / (1 + x + .48 * x * x + .235 * x * x * x), far = max * time, d = Math.max(-far, Math.min(far, cur - target)), k = (vel + w * d) * dt; return [cur - d + (d + k) * e, (vel - w * k) * e]; };
  function create(host, still) {
    let cx = 500, x = 500, y = 330, z = 1, vx = 0, vy = 0, vz = 0, ry = 0, rz = 0, vry = 0, vrz = 0, tx = 500, ty = 330, tz = 1, sp = .26, sz = .28, punch = 0, base = 330, shot = null, locked = false, timer = 0, calm = true;
    const mid = () => host.W / host.U / 2, set = (X, Y, Z, p, s) => { if (still) return; tx = X; ty = Y; tz = Z; sp = p; sz = s; calm = false; };
    const frame = (a, wx, wy, ahead = 0) => { const big = shot && shot.how === 'ult', kx = big ? Math.min(.75, wx * 1.7) : wx, ky = big ? Math.min(.55, wy * 1.7) : wy; return [cx + (a.curX + ahead - cx) * kx, base + (a.curY - base) * ky]; };
    const zoom = () => !shot ? 1 : shot.how === 'ult' && host.W < 560 ? 1.26 : ZOOM[shot.how],
      to = (p, Z, s1, s2) => set(p[0], p[1], Z, s1, s2),
      keep = (p, Z, b) => { if (!b) return p; const half = cx / (Z + .06), m = Math.min(106, half * .34); return [Math.max(b.curX + m - half, Math.min(b.curX - m + half, p[0])), Math.max(p[1], b.homeY)]; };
    const home = (p = .36, s = .1) => { clearTimeout(timer); shot = null; locked = false; set(cx, base, 1, p, s); };
    const api = {
      size(line) { cx = mid(); base = line; x = tx = cx; y = ty = base; z = tz = 1; vx = vy = vz = ry = rz = vry = vrz = punch = 0; calm = true; },
      open(how, at, own) { clearTimeout(timer); shot = { how, at, own }; locked = false; },
      home,
      frame(a, b, t) { if (!shot) return; const Z = zoom(), own = shot.own; if (b !== a) shot.b = b; if (t >= .82) { set(cx, base, 1, .36, .1); return; }
        if (shot.how === 'field' || shot.how === 'party') return to(frame(shot.how === 'party' || !shot.at ? a : shot.at, .12, .1), Z, .28, .15);
        if (a === b) { const at = shot.at && shot.at !== a && t > .3 ? shot.at : null; return at ? to(frame(at, .44, .16), Z + .02, LAG, .1) : to(frame(a, .34, .16), Z + .04, .28, .1); }
        if (locked) return to(keep(frame(b, own ? .44 : .3, .16), Z, b), Z + (shot.how === 'ult' ? .05 : 0), .26, .1);
        if (t < .16) return to(frame(a, own ? .36 : .24, .14), Z, .24, .09); if (performance.now() - api.shotAt < 140) return;
        const walks = Math.abs(a.curX - a.homeX) > 30; to(walks ? keep(frame(a, own ? .44 : .3, .16, 24 * a.dir), Z, t > .3 ? b : null) : frame(a, own ? .36 : .24, .14, 20 * a.dir), Z + (walks && shot.how === 'ult' ? .04 : 0), walks ? (shot.how === 'ult' ? .22 : LAG) : .28, .1); },
      shotAt: -1e9,
      track(px, py) { if (!shot || locked || /field|party/.test(shot.how)) return; api.shotAt = performance.now(); to(keep(frame({ curX: px, curY: base }, .48, 0), zoom(), shot.b || shot.at), zoom() + (shot.how === 'ult' ? .05 : 0), .16, .1); },
      impact(b, heavy, missed) { if (!shot || still) return; locked = true; const big = shot.how === 'ult'; calm = false; if (missed) return; punch = Math.max(punch, big ? .1 : heavy ? .045 : .02); if (/field|party/.test(shot.how)) return; to(keep(frame(b, heavy ? .48 : .38, .16), zoom(), b), zoom() + (big ? .08 : heavy ? .03 : 0), .2, .09); },
      glance(a) { if (still || shot) return; clearTimeout(timer); to(frame(a, .38, .22), SEL, .18, .08); timer = setTimeout(() => { if (!shot) home(.42, .42); }, 360); },
      step(dt) { if (still || calm) return false; dt = Math.min(.05, dt * host.speed); const big = shot && shot.how === 'ult';
        [z, vz] = damp(z, tz, vz, sz, dt, 8); punch *= Math.exp(-15 * dt); const Z = Math.max(1, z + punch), room = cx - cx / Z; [x, vx] = damp(x, Math.max(cx - room, Math.min(cx + room, tx)), vx, sp, dt, big ? 760 : 460); [y, vy] = damp(y, ty, vy, sp, dt, 260);
        const n = Math.max(-1, Math.min(1, (x - cx) / 150)); [ry, vry] = damp(ry, -n * TILT, vry, Math.max(.32, sp), dt, 36); [rz, vrz] = damp(rz, -n * TILT * .08, vrz, Math.max(.32, sp), dt, 8);
        const at = Math.abs(z - tz) < .0012 && Math.abs(vz) < .01 && punch < .001 && Math.abs(vx) < 3 && Math.abs(vry) < .6; if (at && tz === 1 && tx === cx && Math.abs(x - cx) < .6 && Math.abs(ry) < .12) { x = cx; y = base; z = 1; ry = rz = vx = vy = vz = vry = vrz = punch = 0; calm = true; } return true; },
      get moving() { return !calm; }, get z() { return Math.max(1, z + punch); },
      get now() { const Z = Math.max(1, z + punch), U = host.U, room = cx - cx / Z, X = Math.max(cx - room, Math.min(cx + room, x)); return { z: Z, x: (cx - X * Z) * U, y: y * (1 - Z) * U, tilt: Math.abs(ry) > .05 ? `perspective(${Math.round(host.W * .76)}px) scale(${(1 + Math.abs(ry) * .016 + Math.abs(rz) * .014).toFixed(4)}) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg)` : '' }; } };
    return api;
  }
  return { create };
})();

// stage.js

window.BATTLE_STAGE = (function () {
  'use strict';
  const Q = window.BATTLE_SOUND, P = window.PoseCore, S = window.DollStage, FXT = window.SKILL_FX, M = {};
  const motion = n => M[n] || (M[n] = P.compile(window.BATTLE_MOTIONS.motions.find(m => m.name === n)));
  const DESK = { hero: [.33, .695], ally1: [.205, .635], ally2: [.115, .735], foe1: [.67, .695], foe2: [.795, .635], foe3: [.885, .735] };
  const PHONE = { hero: [.355, .57], ally1: [.145, .455], ally2: [.12, .605], foe1: [.645, .57], foe2: [.845, .455], foe3: [.865, .605] };
  const RANK = { 4: [[.4, 1], [.27, .86], [.17, 1], [.08, .86]], 5: [[.41, 1], [.32, .86], [.23, 1], [.14, .86], [.06, 1]], 6: [[.42, 1], [.345, .86], [.265, 1], [.19, .86], [.11, 1], [.04, .86]] };
  const crowd = (T, ph, us, foes) => { const O = {}; [[us, 0], [foes, 1]].forEach(([l, m]) => { const R = RANK[l.length]; l.forEach((s, i) => { if (!R) { O[s] = T[s].concat(s === 'ally1' || s === 'foe2' ? .8 : 1); return; } const [x, z] = R[i], y = ph ? (z === 1 ? .585 : .47) : (z === 1 ? .715 : .635); O[s] = [m ? 1 - x : x, y, z * (l.length > 4 ? .8 : .88)]; }); }); return O; };
  const cache = {}, load = src => cache[src] || (cache[src] = S.load(src)), arm = n => cache['w:' + n] || (cache['w:' + n] = S.weapon(window.BATTLE_SIZE[n] ? `<g transform="scale(${window.BATTLE_SIZE[n]})">${window.BATTLE_ARM[n]}</g>` : window.BATTLE_ARM[n], n in window.BATTLE_HOLD ? window.BATTLE_HOLD[n] : -43, window.BATTLE_WORN[n]));
  function create(bt, era, arms = [], e = window.BATTLE_ERAS[era]) {
    const q = s => bt.querySelector(s), cast = q('.bt-cast'), over = q('.bt-over'), bg = q('.bt-bg'), who = {}, spots = {};
    let W = 0, H = 0, U = 1, sx = 0, sy = 0, shake = 0, dead = false, raf = 0, nap = 0, last = 0, seen = 0, hold = 0, top = 150;
    const field = q('.bt-field'), lens = q('.bt-lens'), jobs = new Set(), st = { get W() { return W; }, get H() { return H; }, get U() { return U; }, get busy() { return jobs.size; }, who, spots, speed: 1, log: [], cost: [], calm: 0 };
    const cam = st.cam = window.BATTLE_CAM.create(st, matchMedia('(prefers-reduced-motion: reduce)').matches);
    const measure = () => { W = bt.clientWidth; H = bt.clientHeight; const ph = W < 560, F = q('.con').offsetTop + Math.min(0, q('.con-slots').offsetTop) * .8; top = ph ? q('.bt-foes').offsetTop + (e.foes.length > 3 ? H < 640 ? 70 : 88 : H < 640 ? 46 : 60) : 150; U = (ph ? Math.min(126, W * .323, (F - top) * .5) : 189 * Math.min(1.5, Math.max(.8, Math.min(W / 1280, H / 720)))) / 182; Q.width = W / U; const T = crowd(ph ? PHONE : DESK, ph, e.us.map(u => u[1]), e.foes.map(u => u[1])), hx = W / U, hy = H / U, dock = F / H;
      for (const k in who) { const a = who[k], [x, y, d] = T[a.spot], back = d === .8 && /ally1|foe2/.test(a.spot) || y < (ph ? .5 : .65), front = Math.min(y, dock - .045), yy = !ph ? y : back ? Math.min(y, Math.min(T.hero[1], dock - .045) - .8 * 182 * U / H) : front; a.homeX = a.x = x * hx; a.homeY = a.y = yy * hy; a.depth = d; a.scale = 182 * d / 377; P.place(a, a.pose || P.STAND); put(a); } for (const k in who) if (who[k].ahead) { const a = who[k], p = before(who[k].ahead); a.homeX = a.x = p.x; a.homeY = a.y = p.y; P.place(a, a.pose || P.STAND); put(a); } const h = who[e.us[0][0]]; bg.style.transformOrigin = `${-bg.offsetLeft}px ${-bg.offsetTop}px`; cam.size(h ? h.homeY : .69 * hy); draw(); };
    const before = b => ({ x: b.homeX + b.dir * 78 * b.depth, y: b.homeY + 5 });
    const put = a => { const s = spots[a.key]; if (!s) return; const w = Math.max(48, 104 * a.depth * U), h = 178 * a.depth * U; s.style.cssText = `left:${(a.homeX * U).toFixed(1)}px;top:${(a.homeY * U).toFixed(1)}px;width:${w.toFixed(1)}px;height:${h.toFixed(1)}px`; };
    const stage = S.create(cast), fx = VFXFree.create(q('.fx-front'), { back: q('.fx-back'), view: () => { look(); const c = eye; return [-(c.x + sx) / U / c.z, -(c.y + sy) / U / c.z, W / U / c.z, H / U / c.z]; } });
    const draw = () => { if (dead || !W) return; look(); const c = eye; stage.draw({ x: c.x + sx, y: c.y + sy, z: U * c.z }); const t = c.z === 1 && !c.x && !sx && !sy ? '' : `translate(${(c.x + sx).toFixed(2)}px,${(c.y + sy).toFixed(2)}px) scale(${c.z.toFixed(4)})`; if (t !== was) { was = t; bg.style.transform = field.style.transform = over.style.transform = t; } if (c.tilt !== lean) { lean = c.tilt; lens.style.transform = lean; } };
    let was = '', lean = '', seenAt = -1, eye = cam.now; const look = () => { const n = document.timeline.currentTime; if (n === seenAt) return; const dt = seenAt < 0 ? 0 : (n - seenAt) / 1000; seenAt = n; if (cam.moving) cam.step(Math.min(.05, dt)); eye = cam.now; };
    const TAU = Math.PI * 2, DEEP = 1.6, NECK = 100, quiet = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const breathe = dt => { for (const k in who) { const a = who[k]; if (!a.on) continue; const want = !quiet && a.still && !a.out && !a.on.frozen && !a.on.photo ? 1 : 0; a.lung += (want - a.lung) * Math.min(1, dt * (want ? 3 : 16)); a.beat += dt / a.pace * TAU; if (a.lung < .01) { a.air = null; continue; }
      const t = a.beat, v = a.lung, up = .025 * DEEP * v; a.air = { sy: 1 + up * Math.sin(t), sx: 1 - .02 * DEEP * v * Math.sin(t), head: -NECK * up * Math.sin(t - .35), near: 3 * v * Math.sin(t + .6), nearTurn: 4 * v * Math.sin(t + 1), far: 3 * v * Math.sin(t + 1.6), farTurn: 4 * v * Math.sin(t + 2) }; } };
    const next = () => { if (!raf && !dead) raf = requestAnimationFrame(tick); };
    const tick = now => { raf = 0; if (dead) return;
      if (!jobs.size && shake <= 0 && !cam.moving) { const c0 = performance.now(); last = 0; breathe(seen ? Math.min(.1, (now - seen) / 1000) : 0); seen = now; draw(); st.calm++; st.air = performance.now() - c0; if (!quiet && !nap) nap = setTimeout(() => { nap = 0; next(); }, 27); return; }
      let dt = last ? Math.min(50, now - last) / 1000 : 1 / 60; if (last) st.log.push(now - last); last = now; const c0 = performance.now(), real = hold > 0 ? 0 : dt; seen = now; dt *= st.speed; if (hold > 0) { hold -= dt; dt = 0; }
      if (shake > 0) { shake = Math.max(0, shake - (dt || .008) * 26); sx = Math.sin(now * .09) * shake; sy = Math.cos(now * .11) * shake * .7; if (!shake) sx = sy = 0; }
      for (const j of Array.from(jobs)) if (j(dt) === false) jobs.delete(j); breathe(real); draw(); st.cost.push(performance.now() - c0); next(); };
    const go = j => { jobs.add(j); next(); };
    const wait = s => new Promise(ok => { let t = 0; go(dt => (t += dt) < s || (ok(), false)); });
    const at = { chest: a => ({ x: a.curX + (a.dir < 0 ? 6 : -6), y: a.curY - 96 * a.depth }), floor: a => ({ x: a.curX, y: a.curY }), blade: a => S.onWeapon(a, 0, -126), muzzle: a => S.onWeapon(a, 2, -(a.weapon && a.weapon.reach || 126)), head: a => ({ x: a.curX, y: a.curY - 176 * a.depth }) };
    const spotOf = (name, A, B) => { switch (name) { case 'foe': return at.chest(B); case 'foeFloor': return at.floor(B); case 'hero': return at.chest(A); case 'heroFloor': case 'owner': return at.floor(A); case 'blade': case 'book': return at.blade(A); case 'foeBlade': return at.blade(B); default: return at.chest(B); } };
    let seed = 7;
    const play = (name, c, A, B, x = {}) => { if (!VFXFree.has(name)) return null; Q.fx(name, c, A, B); const o = /^foe/.test(c.at || 'foe') ? B : A, s = o.depth * (c.s || 1), dir = (c.mirror ? -1 : 1) * A.dir, spot = () => { const p = x.p || spotOf(c.at || 'foe', A, B); return [p.x + (c.dx || 0) * o.depth * A.dir, p.y + (c.dy || 0) * o.depth]; }, p = spot(); seed = seed * 16807 % 2147483647; const opt = Object.assign({ seed }, c.o, x.o); if (c.to) { const t = spotOf(c.to, A, B); opt.to = [(t.x - p[0]) / s * dir, (t.y - p[1]) / s]; } if (x.len != null) opt.len = x.len; return fx.play(name, { at: c.follow ? spot : p, scale: s, mirror: dir < 0, opts: opt, t: c.from || 0, speed: st.speed }); };
    const cues = (list, m, A, B) => (list || []).map(c => ({ c, from: Math.max(0, c.t - (c.lead || 0) / m.len), len: c.until != null ? (c.until - c.t) * m.len : null, A, B: c.on || B })).sort((a, b) => a.from - b.from);
    const runCues = (qu, t) => { while (qu.length && t >= qu[0].from) { const k = qu.shift(); play(k.c.fx, k.c, k.A, k.B, { len: k.len }); } };
    const clip = (a, m, track, t0, t1, o = {}) => new Promise(ok => { const top = Math.max(1, ...track.keys.map(k => k.x)); let t = t0; a.clip = (a.clip || 0) + 1; a.still = false; const mine = a.clip; if (o.pair) P.pair(a, o.pair); const tag = spots[a.key]; if (tag) tag.classList.toggle('is-gone', !!o.to);
      go(dt => { if (a.clip !== mine) { ok(false); return false; } t = Math.min(t1, t + dt / m.len * (o.rate || 1)); const p = P.sample(track, t); P.pair(a, o.pair || a); const w = o.to ? Math.max(0, p.x / top) : 0; P.place(a, p, o.to ? P.walkPhase(m, t) : -1, false, o.to ? { x: a.homeX + (o.to.x - a.homeX) * w, y: a.homeY + (o.to.y - a.homeY) * w, w: 1 } : null); if (o.to && w > .5 && a.curY <= o.to.y) a.curY = o.to.y + .1; if (o.frame) o.frame(t); if (t >= t1) { if (tag) tag.classList.remove('is-gone'); ok(true); return false; } }); });
    const rest = a => { if (a.out) return; a.still = true; a.pose = null; a.mood = null; P.place(a, P.STAND); };
    const rise = a => { a.out = 0; a.alpha = 1; a.clip = (a.clip || 0) + 1; rest(a); };
    const walk = (a, p, secs) => new Promise(ok => { const x0 = a.homeX, y0 = a.homeY, far = Math.hypot(p.x - x0, p.y - y0), was = a.dir, d = Math.sign(p.x - x0) || was, tag = spots[a.key]; if (far < 2) return ok(); let t = 0; a.clip = (a.clip || 0) + 1; const mine = a.clip; a.still = false; a.dir = d; a.facing = -d; if (tag) tag.classList.add('is-gone');
      go(dt => { t = Math.min(1, t + dt / secs); const e = t < .5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t), stop = t >= 1 || a.clip !== mine; a.homeX = a.x = x0 + (p.x - x0) * (stop ? 1 : e); a.homeY = a.y = y0 + (p.y - y0) * (stop ? 1 : e); P.place(a, P.STAND, stop ? -1 : t * Math.max(1, Math.round(far / 90)) % 1); if (stop) { a.dir = was; a.facing = -was; put(a); if (tag) tag.classList.remove('is-gone'); if (a.clip === mine) rest(a); ok(); return false; } }); });
    const front = (a, b, secs = .34) => { if (a.ahead) return Promise.resolve(); a.ahead = b; a.from = { x: a.homeX, y: a.homeY, w: W, h: H }; return walk(a, before(b), secs); };
    const home = a => { if (!a.ahead) return Promise.resolve(); a.ahead = null; const f = a.from; if (W !== f.w || H !== f.h) { measure(); return Promise.resolve(); } return a.out ? Promise.resolve() : walk(a, f, .4); };
    const flash = a => { a.flash = .7; go(dt => { a.flash -= (dt || .016) * 6; if (a.flash <= 0) { a.flash = 0; return false; } }); };
    const react = async (b, kind, from) => { const n = { flinch: '斬擊・命中', fall: '斬擊・命中倒地', dodge: '斬擊・揮空', launch: '擊飛' }[kind], m = motion(n), t0 = { flinch: .61, fall: .61, dodge: .53, launch: .42 }[kind], turned = from && Math.sign(from.homeX - b.homeX) === -b.dir; if (kind !== 'dodge') flash(b); const d = b.dir; if (turned) { b.dir = -d; }
      if (b.art.acts) b.mood = 'dizzy'; if (kind === 'fall') b.out = 1; const whole = await clip(b, m, m.def, t0, .999, { rate: 1.15 }); if (turned) b.dir = d; if (!whole) return; if (kind === 'fall') { if (b.team === 'enemy') await new Promise(ok => { b.alpha = 1; go(dt => { b.alpha -= dt * 2.4; if (b.alpha <= 0) { b.alpha = 0; ok(); return false; } }); }); else b.alpha = .85; } else rest(b); };
    const stop = s => { hold = Math.max(hold, s); }, jolt = v => { shake = Math.max(shake, v); go(() => false); };
    const fly = (name, from, to, secs, o = {}) => new Promise(ok => { const pts = [], opts = Object.assign({ pts, end: null, now: 0, wall: 0, s: o.s || 1, seed: ++seed }, o.o); let t = 0; Q.fx(name, { at: 'hero', o: o.o }, { curX: from.x }, null); const h = fx.play(name, { opts, speed: st.speed }); go(dt => { t += dt; const p = Math.min(1, t / secs), b = to(); cam.track(from.x + (b.x - from.x) * p); const x = from.x + (b.x - from.x) * p, y = from.y + (b.y - from.y) * p - (o.arc || 0) * 4 * p * (1 - p); opts.now = opts.wall = t; pts.push([x, y, t]); if (p >= 1) { opts.end = t; ok(b); return false; } }); });
    const num = (a, text, cls = '') => { const n = document.createElement('b'); n.className = 'bt-num ' + cls; n.textContent = text; n.style.left = (a.curX * U).toFixed(0) + 'px'; const t = performance.now(), row = a.said && t - a.said[0] < 420 ? a.said[1] + 1 : 0; a.said = [t, row]; n.style.top = (Math.max(top + 4, (a.curY - 150 * a.depth) * U) + row * (W < 560 ? 27 : 36)).toFixed(0) + 'px'; n.addEventListener('animationend', () => n.remove()); over.append(n); };
    const hang = (a, key, name, o = {}, place) => { drop(a, key); if (!VFXFree.has(name)) return; Q.fx(name, { at: 'hero' }, a, a); a.on[key] = fx.play(name, { at: place || (() => [a.curX, a.curY]), scale: a.depth * (o.s || 1), mirror: a.dir < 0, opts: Object.assign({ seed: ++seed }, o) }); };
    const drop = (a, key) => { const h = a.on[key]; if (h) { h.end(); delete a.on[key]; } };
    const spotBox = q('.bt-field'); [].concat(e.us.map(u => ['ally', u]), e.foes.map(u => ['enemy', u])).forEach(([team, [id, spot, arm_, , doll]]) => { who[id] = { key: id, doll: doll || id, spot, team, armName: arm_ }; });
    st.ready = Promise.all(Object.values(who).map(async w => { const art = window.BATTLE_DOLLS[w.doll], [img, a] = await Promise.all([load(art.src || window.BATTLE_ART_ROOT + 'dolls/' + w.doll + '.webp'), w.armName ? arm(w.armName) : null]); const d = S.doll(w.key, art, img, { team: w.team, x: 0, y: 0, depth: 1, tall: 182, weapon: a }); who[w.key] = Object.assign(d, { key: w.key, spot: w.spot, armNow: w.armName, on: {}, alpha: 1, still: true, lung: 0, beat: Object.keys(who).indexOf(w.key) * 2.3, pace: 2.4 + Object.keys(who).indexOf(w.key) * 7 % 5 * .09 }); stage.cast.push(who[w.key]); })).then(() => { if (dead) return; for (const k in who) { const b = document.createElement('button'); b.type = 'button'; b.className = 'bt-spot ' + (who[k].team === 'enemy' ? 'foe' : 'us'); b.dataset.id = k; b.innerHTML = '<span class="bt-ring"></span><span class="bt-turn"></span>' + (who[k].team === 'enemy' ? '<span class="bt-mark is-none"><i></i></span>' : ''); spotBox.append(b); spots[k] = b; } measure(); next(); });
    const FAR = /^(pistol|shotgun|crossbow)$/, rack = {}, usual = arms.find(n => !FAR.test(n)); arms.forEach(n => arm(n).then(w => { rack[n] = w; w.reach = window.BATTLE_REACH[n] || 126; if (n === usual) st.hold(e.us[0][0]); }));
    st.hold = (id, n) => { const a = who[id]; n = n && rack[n] ? n : usual; if (a && a.on && rack[n]) { a.weapon = rack[n]; a.armNow = n; } };
    st.ready = Promise.all([st.ready, ...arms.map(arm)]).then(() => { if (arms.length) st.hold(e.us[0][0]); });
    const ro = new ResizeObserver(() => { if (stage.cast.length === Object.keys(who).length) measure(); }); ro.observe(bt);
    return Object.assign(st, { motion, at, play, cues, runCues, clip, rest, rise, react, front, home, stop, jolt, fly, num, hang, drop, wait, fx, draw, flash, close() { dead = true; ro.disconnect(); if (raf) cancelAnimationFrame(raf); clearTimeout(nap); jobs.clear(); fx.clear(); stage.cast.length = 0; } });
  }
  return { create, motion, FXT };
})();

// scenes.js

window.BATTLE_SCENES = function (st, era) {
  'use strict';
  const T = window.SKILL_FX, D = u => st.who[u.id], mo = st.motion, W = { modern: 'g', ancient: 'a', west: 'm', waste: 's' }[era], PALE = { modern: { deep: '#0b5f86', main: '#5fd0ee', lite: '#d3f6ff', core: '#ffffff' }, ancient: { deep: '#a3521c', main: '#ffb765', lite: '#ffe9c4', core: '#ffffff' }, west: null, waste: { deep: '#7d4416', main: '#f0a95a', lite: '#ffe6bf', core: '#ffffff' } }[era];
  const dye = l => PALE ? l.map(c => /^sw_/.test(c.fx) && !(c.o && c.o.pal) ? Object.assign({}, c, { o: Object.assign({}, c.o, { pal: PALE }) }) : c) : l;
  const pal2 = { pal: PALE };
  const near = (A, B) => ({ x: B.homeX - A.dir * 112 * (.5 + B.depth / 2), y: B.homeY });
  const kindOf = e => e.e === 'hit' ? (e.hp ? 'flinch' : 'fall') : 'dodge';
  const face = (A, B) => { const d = Math.sign(B.homeX - A.homeX) || 1, was = A.dir; A.dir = d; A.facing = -d; return () => { A.dir = was; A.facing = -was; }; };
  const isBlow = e => /^(hit|miss|dodge|block)$/.test(e.e);
  const group = list => { const g = []; for (const e of list) { if (isBlow(e) && e.by !== 'stance' || !g.length) g.push([e]); else g[g.length - 1].push(e); } return g; };
  const fire = (g, land, how) => { for (const e of g || []) { land(e); if (e.by === 'stance') { if (e.e === 'hit') { const a = D(e.t); st.play('sw_cut', { at: 'foe', o: { pal: 'foe' }, s: .8 }, D(e.a), a); if (e.hp) st.flash(a); else st.react(a, 'fall', D(e.a)); } } else if (isBlow(e)) { const b = D(e.t); st.cam.impact(b, e.crit || e.big || how === 'heavy' || how === 'launch', e.e !== 'hit'); if (e.e === 'hit') { st.stop(e.crit || e.big || how === 'heavy' ? .15 : .085); if (e.crit || e.big || how === 'heavy') st.jolt(7); } if (e.e === 'miss' || e.e === 'dodge' || e.e === 'hit') st.react(b, how === 'launch' && e.e === 'hit' && e.hp ? 'launch' : kindOf(e), D(e.a)); } } };
  const act = async (A, B, name, o = {}) => { const m = mo(name), q = st.cues(o.cues, m, A, B), hits = (o.hits || []).slice(), back = o.go && B ? face(A, B) : () => {}, to = o.go && B ? near(A, B) : null; if (o.fly) o.fly.forEach(f => q.push({ from: f.rel, run: f.run })); q.sort((a, b) => a.from - b.from);
    await st.clip(A, m, o.track || m.atk, o.t0 || 0, o.t1 || .99, { rate: o.rate || 1.12, to, pair: B && B !== A ? B : null, frame: t => { st.cam.frame(A, B || A, t); if (A.art && A.art.acts) A.mood = t < .4 || t > .8 ? null : t < .55 ? 'lunge0' : t < .69 ? 'lunge1' : 'lunge2'; while (q.length && t >= q[0].from) { const k = q.shift(); if (k.run) k.run(); else st.play(k.c.fx, k.c, k.A, k.c.on || B, { len: k.len }); } while (hits.length && t >= hits[0][0]) { const h = hits.shift(); if (typeof h[1] === 'function') h[1](); else fire(h[1], o.land, h[2]); } } });
    for (const h of hits) if (typeof h[1] === 'function') h[1](); else fire(h[1], o.land, h[2]); back(); st.rest(A); };
  const sc = { st, D };
  const cast = (A, land, main, cues, o = {}) => act(A, o.B || A, o.m || '補血・護盾', { cues, land, rate: o.rate || 1.25, hits: [[o.c || .4, () => main.forEach(land)]] });
  const ring = (el, r) => ({ t: .05, fx: 'mg_circle', at: 'heroFloor', until: .3, o: { el, r } });
  const each = (list, f) => list.map(f).flat();
  const mine = {
    attack: (A, B, g, land) => act(A, B, '斬擊・命中', { go: 1, cues: dye(T.attack.cues), hits: [[.61, g[0]]], land }),
    heavy: (A, B, g, land) => act(A, B, '重劈・命中', { go: 1, cues: dye(T.heavy.cues), hits: [[.61, g[0], 'heavy']], land }),
    combo: (A, B, g, land) => act(A, B, '連擊', { go: 1, rate: 1.35, cues: dye(T.combo.cues), hits: [[.32, g[0]], [.74, g[1]]], land }),
    pierce: (A, B, g, land) => act(A, B, '擊飛', { go: 1, rate: 1.4, cues: dye(T.launch.cues), hits: [[.42, g[0], 'launch']], land }),
    rush: (A, B, g, land) => act(A, B, '突進斬', { go: 1, rate: 1.2, cues: dye(T.dash.cues), hits: [[.46, g[0]]], land }),
    sweep: (A, B, g, land) => { const l = g.map(x => D(x[0].t)), m = l.reduce((a, b) => a.homeX < b.homeX ? a : b); return act(A, m, '重劈・命中', { go: 1, cues: dye([T.heavy.cues[0], { t: .61, lead: .13, fx: 'sw_sweep', at: 'hero', o: { len: 0 } }]), hits: g.map((x, i) => [.6 + i * .025, x]), land }); },
    qi: (A, B, g, land) => act(A, B, '遠程技', { cues: dye(T.ranged.cues.slice(0, 1)), fly: [{ rel: .3, run: () => st.fly('sw_wave', st.at.blade(A), () => st.at.chest(B), .42, { arc: 30, o: PALE ? { pal: PALE } : {} }).then(() => { st.play('sw_wave_hit', { at: 'foe', o: PALE ? { pal: PALE } : {} }, A, B); fire(g[0], land); }) }], land }),
    fire: (A, B, g, land) => act(A, B, '魔法・火球', { cues: T.m_fire.cues, fly: [{ rel: .3, run: () => st.fly('proj_trail', st.at.blade(A), () => st.at.chest(B), .38, { arc: 46, o: T.m_fire.fly.o }).then(() => { st.play('fire_burst', { at: 'foe', from: .15, s: .78, dy: 18, o: { clear: 1 } }, A, B); st.jolt(5); fire(g[0], land); }) }], land }),
    bolt: (A, B, g, land) => { const o = g[1] ? D(g[1][0].t) : B; return act(A, B, '魔法・落雷', { cues: T.m_thunder.cues.slice(0, 3).concat([{ t: .4, lead: .2, from: .22, fx: 'thunder_drop', at: 'foeFloor', s: .62 }, { t: .4, fx: 'mg_volt', at: 'foeFloor' }], g[1] ? [{ t: .5, lead: .2, from: .22, fx: 'thunder_drop', at: 'foeFloor', s: .62, on: o }, { t: .5, fx: 'mg_volt', at: 'foeFloor', o: { big: 1 }, on: o }] : []), hits: [[.4, g[0]], [.5, g[1]]], land }); },
    ice: (A, B, g, land) => act(A, B, '魔法・冰槍', { rate: 1.3, cues: T.m_ice.cues.filter(c => c.fx !== 'ice_spike' || g[0].some(e => e.e === 'hit')), fly: [0, 1, 2].map(i => ({ rel: .28 + i * .03, run: () => { const b = st.at.blade(A); st.fly('mg_lance', { x: b.x, y: b.y + (i - 1) * 22 }, () => { const c = st.at.chest(B); return { x: c.x, y: c.y + (i - 1) * 20 }; }, .39, { o: { i } }).then(p => { st.play('mg_lance_hit', { at: 'foe', o: { i } }, A, B, { p }); if (i === 2) fire(g[0], land); }); } })), land }),
    meteor: (A, B, g, land) => { const l = g.map(x => D(x[0].t)), mid = l[0]; return act(A, mid, '魔法・隕石', { rate: 1.75, cues: [ring('fire', 118), T.m_meteor.cues[1], T.m_meteor.cues[2], T.m_meteor.cues[4]].concat(each(l, b => [{ t: .22, fx: 'mg_mark', at: 'foeFloor', until: .58, o: { el: 'fire', r: 92 }, on: b }])), fly: l.map((b, i) => ({ rel: .4 + i * .045, run: () => st.fly('proj_trail', { x: b.homeX - 190, y: -120 }, () => { const c = st.at.chest(b); return { x: c.x, y: c.y + 20 }; }, .62, { o: { kind: 'meteor', col: '#ff8a2a', w: 12, span: .22 } }).then(() => { st.play('fire_burst', { at: 'foe', from: .15, s: .8, dy: 24, o: { clear: 1 } }, A, b); st.play('mg_crater', { at: 'foeFloor', s: .8 }, A, b); st.jolt(9); fire(g[i], land); }) })), land }); },
    tide: (A, B, g, land, main) => cast(A, land, main, T.m_tide.cues, { m: '魔法・治癒', c: .36, rate: 1.4 }),
    road: (A, B, g, land) => { const hit = g[0].find(e => e.e === 'hit'), up = g[0].filter(e => e.e === 'heal'), rest = g[0].filter(e => e.e !== 'heal'); return act(A, B, '斬擊・命中', { go: 1, cues: [{ t: .61, lead: .08, fx: 'sw_cut', at: 'foe', o: { pal: { deep: '#a8580c', main: '#ffb648', lite: '#ffe9b0', core: '#fffdf0' } } }], hits: [[.61, rest], [.64, () => { if (hit && up[0]) { const u = D(up[0].t); st.play('ow_road', { at: 'foe', to: 'hero' }, u, B, { }); st.wait(.62).then(() => { st.play('sp_mend', { at: 'heroFloor', s: .9, from: .3, o: { few: 1 } }, u, u); up.forEach(land); }); } else up.forEach(land); }]], land }).then(() => up[0] ? st.wait(.35) : 0); },
    dian: (A, B, g, land) => act(A, B, '遠程技', { rate: 1.4, cues: [{ t: .1, fx: 'sw_gather', at: 'blade', follow: true, until: .27, s: .6, o: { pal: 'power' } }, { t: .34, lead: .06, fx: 'an_dot', at: 'foe', o: { ok: g[0].some(e => e.e === 'stop') ? 1 : 0 } }], hits: [[.36, g[0]]], land }),
    palm: (A, B, g, land) => act(A, D(g[0][0].t), '魔法・火球', { rate: 1.2, cues: [{ t: .08, fx: 'an_breath', at: 'heroFloor', until: .3, o: { one: 1 } }, { t: .34, lead: .02, fx: 'an_palm', at: 'hero' }].concat(each(g, (x, i) => [{ t: .48 + i * .02, fx: 'bx_quake', at: 'foeFloor', s: .8, on: D(x[0].t) }])), hits: g.map((x, i) => [.48 + i * .02, x, 'heavy']), land }),
    snow: (A, B, g, land, main) => cast(A, land, main, [{ t: .3, lead: .1, fx: 'an_snow', at: 'heroFloor', o: { burst: 1 } }]),
    swords: (A, B, g, land, main) => cast(A, land, main, [{ t: .3, fx: 'sw_focus', at: 'heroFloor', until: .6, o: { pal: 'power' } }]),
    breath: (A, B, g, land, main) => cast(A, land, main, [{ t: .12, fx: 'an_breath', at: 'heroFloor', until: .95 }], { m: '魔法・結界', rate: 1.2 }),
    slip: (A, B, g, land, main) => cast(A, land, main, [{ t: .2, fx: 'an_dodge', at: 'heroFloor' }], { rate: 1.6, c: .3 }),
    ai: (A, B, g, land, main) => { const e0 = main[0] || {}; if (e0.e === 'heal') return mine.heal(A, B, g, land, main); return g.length > 1 ? mine.sweep(A, B, g, land, main) : mine.heavy(A, B, g, land, main); },
    guard: (A, B, g, land, main) => cast(A, land, main, [{ t: .3, fx: 'sw_focus', at: 'heroFloor', until: .55 }], { rate: 1.7, c: .3 }),
    counter: (A, B, g, land, main) => cast(A, land, main, dye([{ t: .3, fx: 'sw_focus', at: 'heroFloor', until: .7 }, { t: .3, fx: 'sw_gather', at: 'blade', follow: true, until: .7 }]), { rate: 1.4, c: .3 }),
    heal: (A, B, g, land, main) => { const u = D(main[0].t); return cast(A, land, main, era === 'west' ? [ring('heal'), { t: .34, lead: .1, fx: 'sp_heal', at: 'foeFloor', on: u }] : era === 'modern' ? [{ t: .3, lead: .42, fx: 'md_crate', at: 'foeFloor', on: u }, { t: .52, lead: .42, fx: 'sp_mend', at: 'foeFloor', on: u }] : [{ t: .12, fx: 'an_lotus', at: 'foeFloor', on: u }, { t: .42, lead: .42, fx: 'sp_mend', at: 'foeFloor', on: u }], { m: era === 'west' ? '魔法・治癒' : '補血・護盾', c: era === 'modern' ? .52 : .42, rate: 1.1 }); },
    ward: (A, B, g, land, main) => cast(A, land, main, era === 'west' ? [ring('shield')] : [{ t: .1, fx: 'sw_focus', at: 'heroFloor', until: .4, o: { pal: era === 'ancient' ? 'power' : undefined } }], { m: '魔法・結界', rate: 1.4 }),
    jam: (A, B, g, land, main) => cast(A, land, main, [{ t: .1, fx: 'md_call', at: 'hero', until: .5 }, { t: .4, lead: .3, fx: 'md_jam', at: 'foe', on: B }], { rate: 1.35 }),
    fake: (A, B, g, land, main) => cast(A, land, main, [{ t: .1, fx: 'md_call', at: 'hero', until: .5 }, { t: .4, lead: .3, fx: 'md_fake', at: 'foe', on: B }], { rate: 1.25 }),
    blackout: (A, B, g, land, main) => cast(A, land, main, [{ t: .1, fx: 'md_call', at: 'hero', until: .5 }, { t: .34, fx: 'md_dark', at: 'heroFloor' }].concat(main.map((e, i) => ({ t: .4 + i * .05, fx: 'md_spark', at: 'foe', on: D(e.t) }))), { rate: 1.1 }),
    calib: (A, B, g, land, main) => cast(A, land, main, [{ t: .1, fx: 'md_call', at: 'hero', until: .5 }].concat(sc.foes().map((b, i) => ({ t: .4 + i * .05, lead: .3, fx: 'md_aim', at: 'foe', on: b }))), { rate: 1.25 }),
    drone: (A, B, g, land) => { const c = { t: .1, fx: 'md_call', at: 'hero', until: .4 }; return act(A, B, '補血・護盾', { cues: [c], hits: [[.2, () => sc.drone(B)], [.62, () => { sc.beam(B); fire(g[0], land); }]], land }); },
    umbrella: (A, B, g, land, main) => cast(A, land, main, main.map((e, i) => ({ t: .3 + i * .06, fx: 'ow_rain', at: 'foeFloor', on: D(e.t) })), { rate: 1.1, c: .42 }),
    freeze: (A, B, g, land, main) => cast(A, land, main, [{ t: .1, fx: 'md_call', at: 'hero', until: .4 }, { t: .42, lead: .28, fx: 'ow_shot', at: 'foe', on: B }], { rate: 1.2, c: .44 }),
    lure: (A, B, g, land, main) => cast(A, land, main, [{ t: .3, lead: .1, fx: 'an_snow', at: 'heroFloor', o: { burst: 1 } }, { t: .3, fx: 'ow_path', at: 'heroFloor', to: 'foeFloor', on: B }], { B, rate: 1.05, c: .5 }),
    watch: (A, B, g, land, main) => cast(A, land, main, [{ t: .3, fx: 'ow_candle', at: 'foeFloor', on: D(main[0].t), o: { burst: 1 } }], { rate: 1.2, c: .42 }),
    light: (A, B, g, land, main) => cast(A, land, main, [ring('heal', 86)], { m: '魔法・結界', rate: 1.15, c: .4 }) };
  if (era === 'waste') Object.assign(mine, window.BATTLE_SCENES_WASTE({ st, sc, T, act, cast, fire, dye, each, D }));
  sc.mine = (k, u, aim, main, land) => { const A = D(u), g = group(main), B = aim ? D(aim) : g[0] && isBlow(g[0][0]) ? D(g[0][0].t) : A; return (mine[k] || mine.ai)(A, B, g, land, main); };
  sc.after = async (e, land) => { const b = D(e.t); if (e.by === 'drone') { sc.drone(b); await st.wait(.42); sc.beam(b); fire([e], land); await st.wait(.5); } else if (e.by === 'light') { sc.sweepLight && sc.sweepLight(b); await st.wait(.4); st.play('sp_mend', { at: 'heroFloor', s: .9, from: .3, o: { few: 1 } }, b, b); land(e); await st.wait(.45); } };
  sc.theirs = async (u, list, land) => {
    const A = D(u); while (list[0] && list[0].e === 'dot') { const x = list.shift(); land(x); st.flash(A); if (x.hp) { await st.wait(.4); } else { list.filter(y => y.e === 'down').forEach(land); await st.react(A, 'fall', null); return; } }
    const i = list.findIndex(e => isBlow(e) || e.e === 'heal' || e.e === 'up' || e.e === 'skip' || e.e === 'hold' || e.e === 'fooled'), e = list[i]; if (!e) return;
    if (e.e === 'skip' || e.e === 'hold') { land(e); await st.wait(e.e === 'skip' ? .55 : .35); return; }
    if (e.e === 'up') { const b = D(e.t), back = b.homeX !== A.homeX ? face(A, b) : () => {}; await act(A, b, '補血・護盾', { rate: 1.3, cues: [{ t: .3, lead: .2, fx: 'sp_mend', at: 'foeFloor' }], hits: [[.42, () => list.forEach(land)]], land }); back(); st.rest(A); return; }
    if (e.e === 'heal') { const b = D(e.t); return act(A, b, '魔法・治癒', { rate: 1.5, cues: [ring('heal', 80), { t: .34, lead: .1, fx: 'sp_heal', at: 'foeFloor' }], hits: [[.36, () => list.forEach(land)]], land }); }
    if (e.e === 'fooled') { const L = sc.lamp(); return act(A, L, '斬擊・命中', { go: 1, rate: 1.35, cues: [{ t: .61, lead: .04, fx: 'bx_jab', at: 'foe', dy: 40, o: { pal: 'foe' } }], hits: [[.61, () => { land(e); st.stop(.07); if (!e.left) sc.lampOut(L); }]], land }); }
    if (A.art.acts && !A.art.person) window.BATTLE_SOUND.growl(A, e.big); const B = D(e.t), foe = u.side === 'foe', ans = list.find(x => x.by === 'counter'), pal = foe ? { pal: 'foe' } : PALE ? { pal: PALE } : {}, claw = foe && era === 'waste', cut = claw ? { t: .61, lead: .05, fx: e.big ? 'bx_hook' : 'bx_jab', at: 'foe', s: e.big ? 1 : .95, o: pal } : e.big ? { t: .61, lead: .1, fx: 'sw_heavy', at: 'foe', o: pal } : { t: .61, lead: .08, fx: 'sw_cut', at: 'foe', o: Object.assign(e.e === 'miss' ? { miss: 1 } : {}, pal) };
    const with_ = [e], later = []; for (const x of list.slice(i + 1)) { if (x.e === 'plan') continue; if (isBlow(x)) later.push([x]); else if (later.length) later[later.length - 1].push(x); else with_.push(x); }
    const blow = () => { if (e.e === 'block') { land(e); st.stop(.1); st.jolt(e.big ? 6 : 3); st.play('sw_parry', { at: 'foe', mute: 1, o: era === 'waste' ? pal2 : {} }, A, B); with_.slice(1).forEach(land); } else if (e.e === 'dodge') { st.play('an_dodge', { at: 'heroFloor' }, B, B); fire(with_, land); } else fire(with_, land, e.big ? 'heavy' : ''); };
    if (ans) {
      const m = mo('格擋反擊'), hero = B, back = near(A, B); let a = 0, b = 0; const q = st.cues([{ t: .4, lead: .08, fx: 'sw_cut', at: 'foe', o: pal }, { t: .4, fx: 'sw_parry', at: 'foeBlade', o: era === 'waste' ? pal2 : {} }], m, A, B), q2 = st.cues(dye([{ t: .62, lead: .08, fx: 'sw_riposte', at: 'foe' }]), m, B, A), rest2 = later.find(l => l[0] === ans), more = later.filter(l => l !== rest2);
      await Promise.all([st.clip(A, m, m.def, 0, .99, { rate: 1.3, to: back, pair: B, frame: t => { if (A.out) { A.clip++; } st.runCues(q, t); if (!a && t >= .4) { a = 1; blow2(); } } }), st.clip(B, m, m.atk, 0, .99, { rate: 1.3, frame: t => { st.runCues(q2, t); if (!b && t >= .62) { b = 1; rest2.forEach(land); st.stop(.1); if (ans.e === 'hit') { if (!ans.hp) st.react(A, 'fall', B); else st.flash(A); } } } })]);
      function blow2() { with_.forEach(land); if (e.e === 'hit') st.flash(B); st.stop(.09); }
      if (!A.out) st.rest(A); st.rest(B); for (const l of more) await reply(l); return; }
    await act(A, B, e.big ? '重劈・命中' : '斬擊・命中', { go: 1, rate: foe || u.side === 'ally' ? 1.35 : 1.12, cues: [e.big ? { t: .3, fx: 'sw_gather', at: 'blade', follow: true, until: .53, o: pal } : null, cut].filter(Boolean), hits: [[.61, blow]], land }); for (const l of later) await reply(l);
    async function reply(l) { const x = l[0], b = D(x.t), a = D(x.a); if (x.by === 'swords') { await sc.throwSword(a, b); fire(l, land); await st.wait(.45); } else if (x.by === 'cover') await act(a, b, '斬擊・命中', { go: 1, rate: 1.5, cues: [{ t: .61, lead: .08, fx: 'sw_cut', at: 'foe', o: PALE ? { pal: PALE } : {} }], hits: [[.61, l]], land }); else if (x.by === 'watch') { st.play('ow_answer', { at: 'foe' }, B, b); await st.wait(.12); fire(l, land); await st.wait(.45); } else { fire(l, land); await st.wait(.3); } } };
  return sc;
};

// scenes-waste.js

window.BATTLE_SCENES_WASTE = function (x_) {
  'use strict';
  const { st, sc, act, cast, fire, dye, each, D } = x_;
  const RUST = { deep: '#7d3a12', main: '#ff9d52', lite: '#ffe0bd', core: '#ffffff' }, STEEL = { deep: '#3d5566', main: '#b9cdd8', lite: '#eef7fb', core: '#ffffff' };
  const cut = (t, pal, s = 1, x = {}) => Object.assign({ t, lead: .08, fx: 'sw_cut', at: 'foe', s, o: { pal } }, x), front = g => g.map(x => D(x[0].t)).reduce((a, b) => a.homeX < b.homeX ? a : b);
  sc.lampOut = L => st.play('wl_lampout', { at: 'foeFloor' }, L, L);
  const shot = (A, B, kind, rel, after) => ({ rel, run: () => { const m = st.at.muzzle(A); st.play('gn_flash', { at: 'hero', to: 'foe', o: { k: kind } }, A, B, { p: m }); if (kind === 'buck') st.jolt(7); after(m); } });
  return {
    pipe: (A, B, g, land) => act(A, front(g), '重劈・命中', { go: 1, rate: 1.25, cues: dye([{ t: .61, lead: .13, fx: 'sw_sweep', at: 'hero', o: { len: 0 } }]).concat(each(g, (x, i) => [{ t: .61 + i * .025, fx: 'hit_burst', at: 'foe', s: .5, on: D(x[0].t) }])), hits: g.map((x, i) => [.6 + i * .025, x]), land }),
    pierce: (A, B, g, land) => act(A, B, '突進斬', { go: 1, rate: 1.15, cues: [{ t: .46, lead: .04, fx: 'sw_parry', at: 'foe', mute: 1, o: { pal: RUST } }, cut(.46, RUST, .8)], hits: [[.46, g[0]]], land }),
    bat: (A, B, g, land) => { const o = g[1] && D(g[1][0].t); return act(A, B, '擊飛', { go: 1, rate: 1.4, cues: [{ t: .42, lead: .03, fx: 'bx_hook', at: 'foe', o: { pal: 'gunner' } }].concat(o ? [{ t: .56, fx: 'bx_quake', at: 'foeFloor', s: .7, on: o }] : []), hits: [[.42, g[0], 'launch']].concat(o ? [[.56, g[1]]] : []), land }); },
    rush: (A, B, g, land) => act(A, B, '拳手・刺拳', { go: 1, rate: 1.05, cues: [{ t: .29, lead: .04, fx: 'bx_hook', at: 'foe', o: {} }], hits: [[.29, g[0], g[0].some(e => e.e === 'stop') ? 'heavy' : '']], land }),
    knife: (A, B, g, land) => act(A, B, '連擊', { go: 1, rate: 1.7, cues: [cut(.32, STEEL, .72, { dy: -10 }), cut(.74, STEEL, .72, { dy: 14, mirror: 1 })], hits: [[.32, g[0]], [.74, g[1]]], land }),
    cleaver: (A, B, g, land) => act(A, B, '斬擊・命中', { go: 1, rate: 1.25, cues: [cut(.61, STEEL, 1.05), { t: .61, fx: 'hit_burst', at: 'foe', s: .5 }], hits: [[.61, g[0]]], land }),
    axe: (A, B, g, land) => act(A, B, '重劈・命中', { go: 1, rate: 1.05, cues: [{ t: .28, fx: 'sw_gather', at: 'blade', follow: true, until: .53, o: { pal: RUST } }, { t: .61, lead: .1, fx: 'sw_heavy', at: 'foe', o: { pal: RUST } }, { t: .62, fx: 'bx_quake', at: 'foeFloor', s: .9 }], hits: [[.61, g[0], 'heavy']], land }),
    pistol: (A, B, g, land) => act(A, B, '射擊・普通', { rate: 1.25, fly: [shot(A, B, 'shot', .37, m => st.fly('gn_bullet', m, () => st.at.chest(B), .13, { o: {} }).then(() => { if (g[0].some(e => e.e === 'hit')) st.play('gn_hit', { at: 'foe' }, A, B); fire(g[0], land); }))], land }),
    shotgun: (A, B, g, land) => { const l = g.map(x => D(x[0].t)); return act(A, front(g), '射擊・普通', { rate: 1.15, fly: [shot(A, front(g), 'buck', .37, m => l.forEach((b, i) => { for (const dy of [-26, 0, 24]) st.fly('gn_pellet', m, () => { const c = st.at.chest(b); return { x: c.x, y: c.y + dy }; }, .13 + i * .03, { o: {} }).then(() => { if (dy) return; if (g[i].some(e => e.e === 'hit')) st.play('gn_hit_buck', { at: 'foe', s: .62 }, A, b); fire(g[i], land, i ? '' : 'heavy'); }); }))], land }); },
    qi: (A, B, g, land) => act(A, B, '射擊・普通', { rate: 1.2, fly: [{ rel: .37, run: () => { const m = st.at.muzzle(A); st.play('ar_loose', { at: 'hero', to: 'foe', o: { k: 'shot', pal: RUST } }, A, B, { p: m }); st.fly('ar_arrow', m, () => st.at.chest(B), .24, { arc: 6, o: { k: 'shot', pal: RUST } }).then(() => { if (g[0].some(e => e.e === 'hit')) st.play('ar_hit', { at: 'foe', o: { pal: RUST } }, A, B); fire(g[0], land); }); } }], land }),
    bottle: (A, B, g, land) => { const l = g.map(x => D(x[0].t)), mid = l.reduce((a, b) => a + b.homeX, 0) / l.length, L = l[0]; return act(A, L, '魔法・火球', { rate: 1.2, fly: [{ rel: .32, run: () => { const h = st.at.blade(A); st.fly('wl_throw', { x: h.x, y: h.y }, () => ({ x: mid, y: L.homeY - 34 }), .5, { arc: 120 }).then(p => { st.play('wl_glass', { at: 'foe' }, A, L, { p }); st.jolt(8); l.forEach((b, i) => st.wait(.07 * i).then(() => { st.play('fire_burst', { at: 'foe', mute: 1, from: .15, s: .72, dy: 26, o: { clear: 1 } }, A, b); fire(g[i], land); })); }); } }], land }).then(() => st.wait(.25)); },
    sand: (A, B, g, land, main) => act(A, B, '魔法・火球', { rate: 1.35, cues: [{ t: .36, lead: 0, fx: 'wl_sand', at: 'foe' }], hits: [[.42, () => main.forEach(land)]], land }),
    decoy: (A, B, g, land, main) => cast(A, land, main, [], { rate: 1.3, c: .34 }),
    heal: (A, B, g, land, main) => { const u = D(main[0].t); return cast(A, land, main, [{ t: .2, fx: 'wl_wrap', at: 'foeFloor', on: u }, { t: .44, lead: .3, fx: 'sp_mend', at: 'foeFloor', s: .9, on: u, o: { few: 1 } }], { c: .44, rate: 1.1 }); },
    ward: (A, B, g, land, main) => cast(A, land, main, [], { rate: 1.4, c: .34 }) };
};

// mates.js

window.BATTLE_MATES = (function () {
  'use strict';
  const NATURE = { fierce: ['衝動', '專打傷你的人'], sharp: ['冷靜', '先收快倒下的'], kind: ['護短', '你危險時擋在前面'] }, HEALER = ['護短', '先補血，再出手'], BOND = ['', '不熟', '熟', '很熟'];
  const ORDER = { focus: ['集火', 'fa-crosshairs'], cover: ['保護我', 'fa-shield-halved'], free: ['你自己來', 'fa-person-running'] };
  const SAID = {
    fierce: { focus: '交給我！', cover: '行，我頂著', free: '那我衝了！', no: '我不站著挨打', jump: '別碰我的人！', thanks: '記住了，之後聽你的', win: '就這樣？我還沒打過癮。', close: '你剛剛嚇死我了，下次站我後面。', lose: '可惡……先走，這筆我記著。', run: '跑什麼，我還能打……算了，你沒事就好。' },
    sharp: { focus: '看到了', cover: '我站前面', free: '我看著辦', no: '我有我的打法', jump: '我來收尾', thanks: '記住了，之後聽你的', win: '結束了。走吧，別待太久。', close: '贏得很險。你先坐下，我看看傷。', lose: '還走得動嗎？靠著我，先離開這裡。', run: '撤得對。留著命，再想辦法。' },
    kind: { focus: '好，先打他', cover: '躲我後面', free: '我會看著你', no: '你傷成這樣，我走不開', jump: '小心！', thanks: '謝謝你，換我顧你', win: '大家都沒事，太好了。', close: '別逞強，讓我看看你的傷。', lose: '沒事的，我在這裡，慢慢呼吸。', run: '先離開這裡，有沒有受傷？' } };
  const JUMP = { front: '替你擋', strike: '衝出去還手', finish: '搶著補一下', mend: '趕過來補血' }, WHY = { fierce: '不肯站著挨打', sharp: '有自己的打法', kind: '不肯離開你' };
  const LONG = { win: 40, close: 40, lose: 40, run: 40 }, KEYS = Object.keys(SAID.kind), CN = { 衝動: 'fierce', 冷靜: 'sharp', 護短: 'kind' };
  const read = line => { const p = String(line).replace(/^\s*\[Talk\||\]\s*$/g, '').split('|'), o = { name: (p[0] || '').trim(), talk: {} }; for (const x of p.slice(1)) { const i = x.indexOf('='); if (i < 0) continue; const k = x.slice(0, i).trim(), v = x.slice(i + 1).trim().replace(/^[「『"]|[」』"]$/g, ''); if (k === 'nature') { const Z = t => window.OS_ZH ? window.OS_ZH.toSimp(t) : t, n = Object.keys(CN).find(x => Z(x) === Z(v)); if (n) o.nature = CN[n]; } else if (KEYS.includes(k) && v && v.length <= (LONG[k] || 16)) o.talk[k] = v; } return o; };
  const TRIAL = {};
  return { ORDER, JUMP, BOND, WHY, TRIAL, read, nature: u => u.role === 'healer' ? HEALER : NATURE[u.nature], say: (u, k) => u.talk && u.talk[k] || SAID[u.nature || 'kind'][k], done: '他倒了，我自己挑' };
})();

// press.js

window.BATTLE_PRESS = (function () {
  'use strict';
  const SLOW = 1.6, HOLD = { light: .16, heavy: .4, art: .46 }, still = matchMedia('(prefers-reduced-motion:reduce)').matches, OUT = 'cubic-bezier(.16,.84,.3,1)'; let veil = null;
  const make = (host, cls, r, x = '') => { const n = document.createElement('div'); n.className = 'pr ' + cls; if (r) Object.assign(n.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' }); n.innerHTML = x; (veil || host).append(n); return n; };
  const run = (n, frames, ms, o = {}) => { const a = n.animate(frames, Object.assign({ duration: ms, fill: 'both', easing: 'linear' }, o)); return a.finished.then(() => n.remove(), () => n.remove()); };
  function go(bt, btn, o) {
    if (still || !btn) return; const z = o.slot, T = SLOW / (o.speed || 1), b = bt.getBoundingClientRect(), k = b.width / bt.offsetWidth || 1, box = n => { const r = n.getBoundingClientRect(); return { x: (r.left - b.left) / k, y: (r.top - b.top) / k, w: r.width / k, h: r.height / k }; };
    const con = bt.querySelector('.con'), C = box(con), lip = btn.querySelector('.lip') || btn, r = box(btn), L = box(lip), c = { x: r.x + r.w / 2, y: L.y }, big = z !== 'light';
    if (z === 'light' && !o.guard) { const e = [...bt.querySelectorAll('.pips i')].filter(x => x.classList.contains('on')).pop() || bt.querySelector('.pips i'); if (e) { const q = box(e), dx = q.x + q.w / 2 - c.x, dy = q.y + q.h / 2 - c.y; run(make(bt, 'pr-ki', { x: c.x - 7, y: c.y - 7, w: 14, h: 14 }), [{ transform: 'scale(.4)', opacity: 0 }, { transform: 'scale(1.5)', opacity: 1, offset: .2 }, { transform: `translate(${dx * .5}px,${dy * .5 - 30}px) scale(1.3)`, opacity: 1, offset: .6 }, { transform: `translate(${dx}px,${dy}px)`, opacity: 1 }], 380 * T, { easing: 'ease-in-out' }).then(() => !o.hush && e.isConnected && e.animate([{ transform: 'scale(2.1)' }, { transform: 'none' }], { duration: 220 * T, easing: OUT })); } }
    if (big) run(make(bt, 'pr-dim', { x: 0, y: 0, w: bt.offsetWidth, h: C.y }), [{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 1, offset: .55 }, { opacity: 0 }], (z === 'heavy' ? 420 : 520) * T);
    const ct = btn.querySelector('.ct') || btn.querySelector('.cap'), deep = o.guard ? 5 : big ? 42 : 30, HIT = o.guard ? .2 : big ? .3 : .22, ms = (big ? 480 : 360) * T, at = ms * HIT;
    if (!o.hush && ct) { ct.animate([{ transform: `translateY(${o.guard ? 0 : -24}px)`, easing: 'ease-out' }, { transform: `translateY(${o.guard ? 0 : big ? -42 : -30}px)`, offset: HIT * .55, easing: 'cubic-bezier(.7,0,1,.6)' }, { transform: `translateY(${deep}px)`, filter: 'brightness(2)', offset: HIT }, { transform: `translateY(${deep}px)`, filter: 'brightness(1.7)', offset: HIT + .2, easing: OUT }, { transform: 'none', filter: 'brightness(1)' }], { duration: ms }); if (big) con.animate([0, 1, -.7, .5, -.25, 0].map((v, i) => ({ transform: `translate(${i % 2 ? v * 3 : 0}px,${v * (z === 'heavy' ? 11 : 6)}px)` })), { duration: 260 * T, delay: at }); }
    run(make(bt, `pr-flash z-${z}`, { x: c.x - r.w * (big ? 1.1 : .8), y: c.y - r.w * (big ? .55 : .4), w: r.w * (big ? 2.2 : 1.6), h: r.w * (big ? 1.1 : .8) }), [{ transform: 'scale(.3)', opacity: 0 }, { transform: 'scale(.9)', opacity: 1, offset: .2 }, { transform: 'scale(1.15)', opacity: 0 }], 330 * T, { easing: OUT, delay: at });
    run(make(bt, `pr-lit z-${z}`, L), [{ opacity: 0 }, { opacity: 1, offset: .1 }, { opacity: .8, offset: .5 }, { opacity: 0 }], (big ? 480 : 340) * T, { delay: at });
    if (big) run(make(bt, `pr-beam z-${z}`, { x: r.x + 4, y: 0, w: r.w - 8, h: c.y }), [{ transform: 'scale(1,0)', opacity: 1 }, { transform: 'scale(1,1)', opacity: .95, offset: .3 }, { transform: 'scale(.06,1)', opacity: 0 }], 440 * T, { easing: OUT, delay: at });
    for (const d of [-1, 1]) { const far = d < 0 ? c.x : bt.offsetWidth - c.x; run(make(bt, `pr-run z-${z}`, { x: c.x - 45, y: C.y - 1, w: 90, h: 4 }), [{ transform: 'translateX(0) scaleX(.3)', opacity: 1 }, { transform: `translateX(${d * far}px) scaleX(1.6)`, opacity: .2 }], 420 * T, { easing: 'cubic-bezier(.3,.2,.6,1)', delay: at }); }
    const n = o.guard ? 5 : big ? 18 : 10, reach = big ? 230 : 120; for (let i = 0; i < n; i++) { const a = -Math.PI * (.1 + .8 * (i + .5) / n), d = reach * (.55 + .45 * ((i * 37) % 10) / 10), s = 4 + (i * 7) % 5; run(make(bt, `pr-bit z-${z}`, { x: c.x - s / 2 + ((i * 53) % 100 / 100 - .5) * r.w * .8, y: c.y - s / 2, w: s, h: s }), [{ transform: 'rotate(45deg)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d}px) rotate(200deg) scale(.3)`, opacity: 0 }], 420 * T, { easing: OUT, delay: at }); }
    if (!o.hush) { window.BATTLE_SOUND.tick('lift'); setTimeout(() => { window.BATTLE_SOUND.tick(o.guard ? 'near' : 'in'); if (!o.guard) window.BATTLE_SOUND.tick('play-' + z); }, at); } }
  const warm = (bt, l) => { if (still) return; veil = document.createElement('div'); veil.className = 'pr-veil'; bt.append(veil); const v = veil; try { l.forEach(([n, o]) => go(bt, n, Object.assign({}, o, { hush: 1, speed: 1 }))); } finally { veil = null; } setTimeout(() => v.remove(), 1100); };
  const burst = (bt, host, n) => { if (still || !host || !n) return; const b = bt.getBoundingClientRect(), k = b.width / bt.offsetWidth || 1, q = host.getBoundingClientRect(), x = (q.left + q.width / 2 - b.left) / k, y = (q.top - b.top) / k - 4; for (let i = 0; i < n * 5; i++) { const a = i / (n * 5) * Math.PI * 2 + .3, d = 34 + (i % 3) * 15 + n * 7, s = 6 + i % 4; run(make(bt, 'pr-bit z-heavy', { x: x - s / 2 + ((i % n) - (n - 1) / 2) * 15, y: y - s / 2, w: s, h: s }), [{ transform: 'rotate(45deg) scale(1.5)', opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d}px) rotate(225deg) scale(.4)`, opacity: 0 }], 420, { easing: OUT }); } };
  return { go, warm, burst, HOLD };
})();

// fight.js

window.BATTLE_FIGHT = (function () {
  'use strict';
  const B = window.BATTLE_RULES, C = window.BATTLE_CARDS, E = window.BATTLE_ERAS, V = window.BATTLE_VIEW, O = window.BATTLE_OBJ, Q = window.BATTLE_SOUND, MT = window.BATTLE_MATES;
  const DOES = { hit: ['出手', 'fa-hand-back-fist', 'is-hit'], charge: ['蓄力', 'fa-triangle-exclamation', 'is-charge'], stance: ['架招', 'fa-shield-halved', 'is-stance'], stop: ['停一次', 'fa-ban', 'is-stop'], turn: ['打自己人', 'fa-shuffle', 'is-stop'] };
  const SAY = { drone: '飛過去了', jam: '訊號壓住了', blackout: '關燈', calib: '數字給你', fake: '換他們聽我的', heal: '東西丟下去了', umbrella: '都靠過來', freeze: '別動' };
  let fast = false;
  const warmed = new Set(), warm = (era, four) => { const W = (window.BATTLE_WARM || {})[era]; if (!W || !window.VFXFree.prewarm) return; const l = [...new Set(four.flatMap(k => W[k] || []).concat(W['*']))].filter(n => !warmed.has(era + n)); l.forEach(n => warmed.add(era + n)); if (l.length) window.VFXFree.prewarm(l); };
  function start(bt, era, four, done, own) {
    if (own) B.bring(own.rules.skills); four = B.arrange(four).filter(Boolean);
    const e = own ? own.e : E[era], KNOW = {}; for (const k in DOES) KNOW[k] = e.does && e.does[k] ? [e.does[k], ...DOES[k].slice(1)] : DOES[k];
    const g = B.start(own ? own.rules : era, four, true), nm = u => u === g.me ? '你' : u.name, shown = new Map(), log = [[]], used = {}, keys = [], helped = [], by = []; let fell = 0; g.ev.length = 0;
    g.us.forEach((u, i) => { u.id = e.us[i][0]; }); g.foes.forEach((u, i) => { u.id = e.foes[i][0]; }); if (!own) g.us.slice(1).forEach(u => { u.talk = MT.TRIAL[u.id]; }); g.order.forEach(u => shown.set(u, u.hp));
    window.BATTLE_PICK.skin(bt, era, `sc-fight mates-${g.us.length - 1}${g.us.length > 3 ? ' crew' : ''}${g.foes.length > 3 ? ' pack' : ''}${g.order.length > 7 ? ' long' : ''} is-wait`);
    const cardOf = k => V.cart(k, era, `<span class="mouth"></span><span class="lip"><i class="lamp"></i><em>${C.SLOT[B.slotOf(k)][0]}</em><span class="cost">${V.pips(k)}</span></span><span class="go">出手</span><span class="rest">隔一輪</span>`), G = C.get('guard', era);
    bt.innerHTML = `<div class="bt-lens"><div class="bt-bg bg-${era}"></div><canvas class="fx-back"></canvas><canvas class="bt-cast"></canvas><div class="bt-field"></div><canvas class="fx-front"></canvas><div class="bt-over"></div></div>
<div class="bt-top"><button type="button" class="bt-ic" data-do="run"><i class="fa-solid fa-person-running"></i><span>撤退</span><small>${e.place}</small></button><button type="button" class="bt-ic bt-fast" data-do="fast" aria-pressed="${fast}"><i class="fa-solid fa-forward"></i><span>快轉</span></button><button type="button" class="bt-ic bt-snd" data-do="snd" aria-pressed="${Q.on}"><i class="fa-solid ${Q.on ? 'fa-volume-high' : 'fa-volume-xmark'}"></i><span>聲音</span></button><button type="button" class="bt-ic" data-do="log"><i class="fa-solid fa-scroll"></i><span>紀錄</span></button></div>
<div class="bt-order"><b></b><div>${g.order.map(u => `<span data-id="${u.id}">${V.head(u.id)}</span>`).join('')}</div></div><section class="bt-help" hidden><h3><i class="fa-solid ${e.help[0]}"></i>${e.help[1]}</h3><div class="bt-cards"></div></section><section class="bt-foes"></section>
<section class="con"><i class="con-trace"></i><div class="gauges">${g.us.map((u, i) => (i === 1 ? '<div class="bt-mates">' : '') + `<${i ? 'button type="button"' : 'div'} class="bt-man${i ? '' : ' is-me'}" data-id="${u.id}">${V.head(u.id)}<b>${nm(u)}</b><span class="bar"><i></i></span><strong></strong>${i ? '<i class="ord fa-solid"></i></button>' : '</div>'}` + (i ? '' : '<div class="bt-ki"><b>氣力</b><span class="pips"></span></div>')).join('')}${g.us.length > 1 ? '</div>' : ''}</div>
<div class="con-slots">${four.map(cardOf).join('')}</div><div class="lcd"></div><button type="button" class="act push" data-k="guard" aria-label="防禦，${G.s}"><span class="cap"><i class="fa-solid ${G.ic}"></i><b>${G.name}</b></span><span class="go">出手</span></button></section>`;
    const q = s => bt.querySelector(s), all = s => bt.querySelectorAll(s), st = window.BATTLE_STAGE.create(bt, era, era === 'waste' ? [...new Set(four.concat(B.armOf(era)).map(k => C.get(k, era).arm).filter(Boolean))] : [], e), sc = window.BATTLE_SCENES(st, era), line = q('.lcd'); st.speed = fast ? 1.9 : 1; let me = st.who[g.me.id], over = 0, pick = null, aim = null, mate = null, resolve = null, sayWho = null, help = '';
    const D = u => st.who[u.id];
    const say = (a, ...r) => { r = r.filter(Boolean); line.classList.toggle('is-long', r.length > 2 && r.join('').replace(/<[^>]+>/g, '').length > 24); line.innerHTML = `<b>${a}</b>${r.map(x => `<span>${x}</span>`).join('')}`; };
    const bar = u => { const n = q(`.bt-man[data-id="${u.id}"]`) || q(`.bt-foe[data-id="${u.id}"]`); if (!n) return; const hp = shown.get(u); n.querySelector('.bar').style.setProperty('--v', Math.round(hp / u.max * 100) + '%'); const s = n.querySelector('strong'); if (s) s.textContent = hp; n.classList.toggle('is-down', hp <= 0); };
    const ki = use => { q('.pips').innerHTML = Array.from({ length: 6 }, (_, i) => `<i class="${i < g.sp - (use || 0) ? 'on' : i < g.sp ? 'use' : ''}"></i>`).join(''); };
    const opened = new Map(), openOf = f => opened.get(f) || 0, cracks = f => `<span class="crk${openOf(f) >= 2 ? ' is-ripe' : ''}">${'<i></i>'.repeat(openOf(f))}</span>`;
    const firm = f => f.firm && !f.stun, no = l => `<em class="no">${l.map(nm).join('、')}這輪停不住</em>`;
    const of = u => nm(u).replace(/的$/, '') + '的';
    const does = f => f.stun ? 'stop' : f.turnOn ? 'turn' : f.does, foeRow = f => { const k = does(f), d = KNOW[k], bk = B.blocker(g, f), t = bk || (k === 'hit' || k === 'charge' ? f.at : null), v = t ? Math.max(1, Math.round(B.threat(f, g) * (bk ? B.T.coverMul : 1))) : 0; return `<button type="button" class="bt-foe${firm(f) ? ' is-firm' : ''}" data-id="${f.id}"><span class="does ${d[2]}"><i class="fa-solid ${d[1]}"></i></span><b>${nm(f)}${cracks(f)}</b><em class="${d[2]}"><i class="fa-solid ${d[1]}"></i><span class="w">${d[0]}</span>${t ? ` <span class="to">打${nm(t)} </span><span class="ap">約 </span>${v}` : ''}</em><span class="bar"><i></i></span><strong></strong>${firm(f) ? '<span class="firm"><i class="fa-solid fa-link-slash"></i><u>停不住</u></span>' : ''}${t ? V.head(t.id) : ''}</button>`; };
    const foes = () => { q('.bt-foes').innerHTML = g.foes.filter(f => shown.get(f) > 0).map(foeRow).join(''); g.foes.forEach(f => { bar(f); const s = st.spots[f.id]; if (!s) return; const k = does(f), m = s.querySelector('.bt-mark'); s.hidden = shown.get(f) <= 0; m.className = 'bt-mark ' + (k === 'hit' ? 'is-none' : DOES[k][2]); m.firstChild.className = 'fa-solid ' + DOES[k][1]; let c = s.querySelector('.bt-crk'); if (!c) { c = document.createElement('span'); c.className = 'bt-crk'; s.append(c); } const n = openOf(f); if (+c.dataset.n !== n) { c.dataset.n = n; c.innerHTML = '<i></i>'.repeat(n); c.classList.toggle('is-ripe', n >= 2); } }); ring(); };
    const ring = () => { const wide = pick && B.aim(pick) === '' && /^(sweep|palm|meteor|blackout|pipe|shotgun|bottle)$/.test(pick), a = asking || pick && B.aim(pick) === 'foe' ? aim : null, m = pick && /mate|other/.test(B.aim(pick)) ? mate : null; all('.bt-spot,.bt-foe').forEach(n => { const u = g.order.find(x => x.id === n.dataset.id); n.classList.toggle('is-aim', u === a || u === m || wide && u.side === 'foe' && shown.get(u) > 0); }); };
    let asking = null, all4 = false, box = null;
    const orders = () => { for (const u of g.us) { if (u === g.me) continue; const s = st.spots[u.id], r = q(`.bt-man[data-id="${u.id}"] .ord`), ic = u.order === 'free' ? 'fa-bullhorn' : MT.ORDER[u.order][1]; if (r) r.className = `ord fa-solid ${ic}${u.order === 'free' ? '' : ' is-told'}`; if (!s) continue; let c = s.querySelector('.bt-call'); if (!c) { c = document.createElement('span'); c.className = 'bt-call'; c.innerHTML = '<i></i>'; s.append(c); } c.classList.toggle('is-told', u.order !== 'free'); c.classList.toggle('is-out', shown.get(u) <= 0); c.firstChild.className = 'fa-solid ' + ic; }
      for (const f of g.foes) { const s = st.spots[f.id]; if (!s) continue; const l = g.us.filter(u => u.mark === f && shown.get(u) > 0), key = l.map(u => u.id).join(); let c = s.querySelector('.bt-tag'); if (!c) { c = document.createElement('span'); c.className = 'bt-tag'; s.append(c); } if (c.dataset.k !== key) { c.dataset.k = key; c.innerHTML = l.map(u => V.head(u.id)).join(''); } } };
    const hush = () => { if (!asking) return; asking = null; all4 = false; if (box) box.remove(); box = null; ring(); };
    const placeBox = () => { const s = st.spots[asking.id], w = box.offsetWidth, h = box.offsetHeight, x = parseFloat(s.style.left), y = parseFloat(s.style.top) - parseFloat(s.style.height), F = q('.bt-foes'), low = F.offsetTop + F.offsetHeight + 6, lx = Math.max(8, Math.min(bt.clientWidth - w - 8, x - w / 2)), roof = lx + w > F.offsetLeft ? low : 104, ty = Math.max(roof, y - h - 34); box.style.left = lx + 'px'; box.style.top = ty + 'px'; box.style.setProperty('--tail', Math.max(14, Math.min(w - 14, x - lx)) + 'px'); };
    const ask4 = u => { pick = null; asking = u; if (!aim || aim.hp <= 0) aim = B.alive(g).slice().sort((x, y) => y.open - x.open || x.hp - y.hp)[0]; lit(); if (box) box.remove(); box = document.createElement('div'); box.className = 'sh'; const n = MT.nature(u), many = B.mates(g).length > 1, free = all4 && many ? '各打各的' : n[1], one = (o, s) => `<button type="button" data-tell="${o}" class="${!all4 && u.order === o ? 'is-told' : ''}"><i class="fa-solid ${MT.ORDER[o][1]}"></i><b>${MT.ORDER[o][0]}</b><small>${s}</small></button>`;
      box.innerHTML = `<header><b>${all4 && many ? '大家' : nm(u)}</b>${all4 && many ? '' : `<span>${n[0]}</span><span>${MT.BOND[u.bond]}</span>`}${many ? `<button type="button" data-tell="all" aria-pressed="${all4}">對大家喊</button>` : ''}</header><div>${one('focus', nm(aim))}${one('cover', '替你擋一下')}${one('free', free)}</div>`; bt.append(box); placeBox(); ring(); say('喊一聲', '不花氣力，不佔回合', B.alive(g).length > 1 ? '點敵人換目標' : ''); };
    const speak = (u, t) => { const a = D(u), n = document.createElement('span'); n.className = 'bt-said'; n.textContent = t; q('.bt-over').append(n); const w = n.offsetWidth, x = a.curX * st.U, y = (a.curY - 188 * a.depth) * st.U, lx = Math.max(6, Math.min(st.W - w - 6, x - w / 2)); n.style.left = lx + 'px'; n.style.top = Math.max(8, y - 30) + 'px'; n.style.setProperty('--tail', Math.max(10, Math.min(w - 10, x - lx)) + 'px'); n.addEventListener('animationend', () => n.remove()); note(`${nm(u)}：${t}`); };
    const tellMate = o => { if (o === 'all') { all4 = !all4; return ask4(asking); } const l = all4 ? B.mates(g) : [asking], no = [], yes = []; for (const u of l) { const r = B.shout(g, u, o, aim); (r ? no : yes).push(u); if (r || yes.length === 1 || st.W > 900) speak(u, MT.say(u, r ? 'no' : o)); if (!u.cover) st.home(D(u)); } hush(); Q.tick(yes.length ? 'near' : 'out'); orders(); foes(); if (no.length) say(`${no.map(nm).join('、')}沒聽`, '跟你還不熟', '替他擋一次或補一次血就會聽'); else say(l.length > 1 ? '大家' : nm(l[0]), o === 'focus' ? `先打${nm(aim)}` : o === 'cover' ? '下一輪起站到你前面' : '照自己的意思打', o === 'free' ? '' : '到你改口為止'); };
    const cut = async (u, how, t) => { const w = MT.say(u, 'jump'), did = MT.JUMP[how], n = document.createElement('div'); n.className = 'bt-cut'; n.style.setProperty('--d', (1.15 / st.speed) + 's'); n.innerHTML = `<span class="slab"></span>${V.head(u.id)}<p><small>${nm(u)}</small><b>${w}</b></p>`; bt.append(n); n.addEventListener('animationend', e => { if (e.target === n) n.remove(); }); Q.play('swing-big', { v: .7, r: 1.1 }); st.jolt(4); const what = how === 'front' ? `${nm(u)}衝到你前面，${did}了一下` : how === 'mend' ? `${nm(u)}${did}` : `${nm(u)}${did}，對${nm(t)}`; note(what); by.push(u.id); helped.push(`第 ${g.round} 輪　${what}`); say(nm(u), what.slice(nm(u).length)); await st.wait(.72); };
    const others = async (who, ev) => { const segs = [[who, []]]; for (const x of ev) { if (x.e === 'jump') segs.push([x.a, [], x]); else segs[segs.length - 1][1].push(x); }
      for (const [w, l, j] of segs) { if (over) return; if (j) await cut(j.a, j.how, j.t); const f = l.find(x => x.e === 'front'), c = l.find(x => x.e === 'cover'); l.filter(x => x.e === 'done').forEach(x => speak(x.t, MT.done)); if (c) { say(nm(c.t), '站到你前面'); if (c.t.order !== 'cover') speak(c.t, MT.say(c.t, 'cover')); note(`${nm(c.t)}站到你前面`); await st.front(D(c.t), D(g.me)); await st.wait(.15); continue; }
        if (f) { if (f.asked) note(`${nm(f.a)}替你擋`); else { await cut(f.a, 'front'); await st.front(D(f.a), D(g.me), .2); } } if (l.length) { st.cam.open(j && j.how !== 'mend' ? 'ult' : l.some(x => x.big) ? 'heavy' : 'light'); await sc.theirs(w, l, land); st.cam.home(); } if (f && !f.a.cover) await st.home(D(f.a)); } };
    const turn = u => { all('[data-id]').forEach(n => n.classList.toggle('is-now', n.dataset.id === u.id)); const i = g.order.indexOf(u); all('.bt-order [data-id]').forEach((n, j) => { n.classList.toggle('is-done', j < i); n.hidden = shown.get(g.order[j]) <= 0; }); q('.bt-order b').textContent = `第 ${g.round} 輪`; bt.classList.toggle('is-wait', u !== g.me); };
    const aids = () => { const l = [], left = (n, m) => `<span class="left">${Array.from({ length: m }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`, thing = (art, n, x = '', on) => l.push(`<div class="bt-aid is-now thing"><div class="pic">${O[art]}</div><div class="lab"><span>${n}</span></div>${x}${on ? V.head(on.id) : ''}</div>`);
      if (e.voice) { const has = k => four.includes(k), at = { eddie: ['drone', 'umbrella'], dan: ['jam', 'fake', 'freeze'], kent: ['calib'], baize: ['blackout'], leon: ['heal'] }; for (const v of e.voice) { if (!at[v].some(has)) continue; const n = v === 'eddie' && g.drone ? left(g.drone, 2) : v === 'kent' && g.calib && four.includes('calib') ? left(g.calib, 3) : '', on = sayWho && sayWho[0] === v; l.push(`<div class="bt-aid${n || on ? ' is-now' : ''}"><div class="pic"><img src="${V.ROOT}voice/${v}.webp" alt=""></div><div class="lab"><span>${e.vn[v]}</span>${on ? '<span class="bt-wave"><i></i><i></i><i></i><i></i><i></i></span>' : '<i class="fa-solid fa-microphone"></i>'}</div>${n}${on ? `<span class="say">${sayWho[1]}</span>` : ''}</div>`); } }
      if (four.some(k => B.AMMO[k])) thing('ammo', '子彈', left(g.ammo, B.T.ammo)); if (g.decoy) thing('lamp', '誘燈', left(g.decoy, B.T.decoy));
      if (g.swords) thing('swords', '飛劍', left(g.swords, 3), g.me); if (g.light) thing('tower', '燈塔', left(g.light, 3));
      const sh = B.team(g).filter(u => u.shield); if (sh.some(u => u.watch)) thing('candle', '守夜', '', sh.find(u => u.watch)); const pl = sh.filter(u => !u.watch); if (pl.length) { const um = pl.some(u => D(u) && D(u).on && D(u).on.umbrella), n = um ? ['umbrella', '傘'] : { modern: ['plate', '板盾'], ancient: ['bell', '真氣'], west: ['ward', '結界'], waste: ['pan', '鍋蓋'] }[era]; thing(n[0], n[1], pl.length > 1 ? left(pl.length, pl.length) : '', pl.length === 1 ? pl[0] : null); }
      const bs = B.team(g).filter(u => u.boost); if (bs.length) thing('star', '<em>下一擊</em>更重', bs.length > 1 ? left(bs.length, bs.length) : '', bs.length === 1 ? bs[0] : null);
      const h = l.join(''); if (h !== help) { help = h; q('.bt-cards').innerHTML = h; q('.bt-help').hidden = !l.length; } };
    const stand = () => { for (const u of g.us) { const a = D(u); if (!a.on) continue; const W = { modern: 'shield_gunner', ancient: 'ward_qi', west: 'shield_mage', waste: 'wl_pan' }[era]; if (!u.shield) ['ward', 'umbrella', 'watch'].forEach(k => st.drop(a, k)); if (u.boost && u.hp > 0) { if (!a.on.power) st.hang(a, 'power', 'power_up'); } else st.drop(a, 'power'); if (u.shield && !a.on.ward && !a.on.umbrella && !a.on.watch) st.hang(a, 'ward', W); }
      for (const f of g.foes) { const a = D(f); if (!f.stun) { st.drop(a, 'frozen'); st.drop(a, 'photo'); } if (!f.lured || f.hp <= 0) st.drop(a, 'lamp'); a.daze = f.stun; for (const k of ['bleed', 'burn']) if (f[k] > 0 && f.hp > 0) { if (!a.on[k]) st.hang(a, k, 'wl_' + k); } else st.drop(a, k); } if (!g.decoy) st.drop(D(g.me), 'decoy'); const h = D(g.me); if (g.swords) { if (!h.on.swords) st.hang(h, 'swords', 'an_swords', { n: () => g.swords }); } else st.drop(h, 'swords'); if (g.dodge) { if (!h.on.snow) st.hang(h, 'snow', 'an_snow'); } else st.drop(h, 'snow'); if (!g.light && h.on.tower) st.drop(h, 'tower'); if (!g.drone && droneOn) { st.drop(droneOn, 'drone'); droneOn = null; } st.fx.nudge(); };
    let droneOn = null, lightAt = null;
    sc.foes = () => g.foes.filter(f => shown.get(f) > 0).map(D);
    sc.drone = b => { if (droneOn && droneOn !== b) { st.drop(droneOn, 'drone'); droneOn = null; } if (!droneOn) { droneOn = b; st.hang(b, 'drone', 'md_drone', {}, () => { const c = st.at.chest(b); return [c.x, c.y]; }); } };
    sc.beam = b => { st.play('md_beam', { at: 'foe', s: 1 }, b, b); };
    const towerSpot = () => [.5 * st.W / st.U, (g.us[1] ? D(g.us[1]) : D(g.me)).homeY - 8];
    const lampSpot = () => [.5 * st.W / st.U, D(g.me).homeY - 6];
    sc.lamp = () => { const [x, y] = lampSpot(); return { key: 'lamp', homeX: x, homeY: y, curX: x, curY: y, depth: 1, dir: 1, on: {} }; };
    sc.sweepLight = b => { lightAt = b; st.wait(.95).then(() => { lightAt = null; }); };
    sc.throwSword = (a, b) => st.fly('an_fly', { x: a.homeX + 54 * a.dir, y: a.homeY - 160 }, () => st.at.chest(b), .3, { arc: 14 });
    const note = t => log[log.length - 1].push(t), key = t => { if (keys.length < 12) keys.push(t); };
    let crits = 0, guarded = 0;
    const land = x => { if (x.crit && x.a && x.a.side === 'me') crits++; if (x.big && (x.e === 'block' || x.e === 'dodge' || x.t === g.me && g.me.guard)) guarded++; const t = x.t, a = t && D(t); Q.event(x, now, x.a && D(x.a), a, era);
      if (x.e === 'hit') { shown.set(t, x.hp); bar(t); st.num(a, '−' + x.v, (t.side === 'foe' ? '' : 'is-us ') + (x.crit ? 'is-crit' : '')); if (x.grit) { st.wait(.12).then(() => st.num(a, '撐住了', 'is-word')); note(`${nm(t)}撐住了，剩 1 點`); } if (x.early) { st.wait(.12).then(() => st.num(a, '站穩了', 'is-word')); note('你先站穩了，少挨一半'); } if (x.held) st.wait(.12).then(() => st.num(a, e.half || '架住一半', 'is-word')); const by = { drone: '無人機', swords: '飛劍', counter: '還手', watch: '守夜回手', stance: e.back || '架招回手', bump: '球棒' }[x.by]; note(`${by ? of(x.a) + by : nm(x.a)}打中${nm(t)}，${x.v}${x.crit ? '（會心）' : ''}`); if (x.used) { opened.set(t, 0); window.BATTLE_PRESS.burst(bt, st.spots[t.id], x.used); st.wait(.12).then(() => st.num(a, `破綻 ×${x.used}`, 'is-word')); note(`吃掉 ${x.used} 道破綻`); if (x.used > 1) key(`第 ${g.round} 輪　抓準 ${x.used} 道破綻，打${nm(t)} ${x.v}`); foes(); } if (x.crit && x.a.side !== 'foe') key(`第 ${g.round} 輪　${nm(x.a)}打出會心，${x.v}`); }
      else if (x.e === 'open') { opened.set(t, x.n); foes(); note(`${nm(t)}露出破綻，${x.n} 道`); } else if (x.e === 'gain') { st.num(D(g.me), `氣力 +${x.v}`, 'is-ki'); }
      else if (x.e === 'miss') { st.num(a, '落空', 'is-word'); note(`${nm(x.a)}打${nm(t)}，落空`); }
      else if (x.e === 'dodge') { st.num(a, '閃開', 'is-word'); note(`${nm(x.a)}打${nm(t)}，${nm(t)}閃開`); key(`第 ${g.round} 輪　閃開${of(x.a)}${x.big ? '重手' : '一下'}`); ki(); }
      else if (x.e === 'block') { st.num(a, '擋下', 'is-word'); note(`${nm(t)}擋下${of(x.a)}一擊`); key(`第 ${g.round} 輪　替${nm(t)}擋下${of(x.a)}${x.big ? '重手' : '一下'}`); stand(); }
      else if (x.e === 'heal') { if (x.v > 0) { shown.set(t, x.hp); bar(t); st.num(a, '+' + x.v, 'is-heal'); note(`${nm(t)}補回 ${x.v}`); } }
      else if (x.e === 'up') { by.push(x.a.id); shown.set(t, x.hp); bar(t); st.rise(a); st.num(a, '+' + x.v, 'is-heal'); note(`${nm(x.a)}把你扶起來，補回 ${x.v}`); key(`第 ${g.round} 輪　${nm(x.a)}把你扶起來`); }
      else if (x.e === 'down') { if (t === g.me) fell = 1; note(`${nm(t)}倒下`); if (t.side === 'foe') key(`第 ${g.round} 輪　${nm(t)}倒下`); else key(`第 ${g.round} 輪　${nm(t)}倒了`); setTimeout(foes, 350 / st.speed); Object.keys(a.on).forEach(k => st.drop(a, k)); }
      else if (x.e === 'stop') { const was = t.does; st.num(a, '停一次', 'is-word'); note(`${nm(t)}下一次作廢`); if (was === 'charge') key(`第 ${g.round} 輪　打斷${of(t)}蓄力`); if (now === 'ice') st.hang(a, 'frozen', 'frozen', { s: .92 }); if (now === 'freeze') st.hang(a, 'photo', 'ow_photo'); foes(); }
      else if (x.e === 'firm') { st.num(a, '停不住', 'is-word'); note(`${nm(t)}剛停過，這次停不住`); }
      else if (x.e === 'turn') { st.num(a, '聽錯了', 'is-word'); note(`${nm(t)}下一次會打自己人`); foes(); } else if (x.e === 'lure') { st.hang(a, 'lamp', 'ow_lamp'); note(`${nm(t)}改來找你`); foes(); }
      else if (x.e === 'shield') { st.hang(a, x.by === 'watch' ? 'watch' : now === 'umbrella' ? 'umbrella' : 'ward', x.by === 'watch' ? 'ow_candle' : now === 'umbrella' ? 'ow_umbrella' : { modern: 'shield_gunner', ancient: 'ward_qi', west: 'shield_mage', waste: 'wl_pan' }[era]); }
      else if (x.e === 'dot') { shown.set(t, x.hp); bar(t); st.num(a, '−' + x.v, 'is-dot'); note(`${nm(t)}${x.kind === 'burn' ? '還在燒' : '傷口又裂開'}，${x.v}`); }
      else if (x.e === 'bleed' || x.e === 'burn') { note(`${nm(t)}${x.e === 'burn' ? '身上著火' : '被割開一道'}`); st.hang(a, x.e, 'wl_' + x.e); }
      else if (x.e === 'decoy') st.hang(D(g.me), 'decoy', 'wl_lamp', { s: st.W < 560 ? .8 : 1 }, lampSpot);
      else if (x.e === 'fooled') { note(`${nm(x.a)}撲向誘燈`); key(`第 ${g.round} 輪　誘燈引開${of(x.a)}${x.big ? '重手' : '一下'}`); }
      else if (x.e === 'light') st.hang(D(g.me), 'tower', 'ow_tower', { s: st.W < 560 ? .72 : 1, aim: () => { if (!lightAt) return null; const p = towerSpot(); return [(lightAt.curX - p[0]), (lightAt.curY - 90 * lightAt.depth - p[1])]; } }, towerSpot);
      else if (x.e === 'slip') { st.num(a, '沒跑掉', 'is-word'); note('你想脫身，沒跑掉'); } else if (x.e === 'guard') st.num(a, '架好了', 'is-word'); else if (x.e === 'ki') { st.num(D(g.me), `氣力 +${x.v}`, 'is-ki'); ki(); } else if (x.e === 'ready') st.num(D(g.me), '等他來', 'is-word'); else if (x.e === 'skip') { st.num(a, '動不了', 'is-word'); note(`${nm(t)}停了一次`); } else if (x.e === 'hold') note(`${nm(t)}${e.hold || '架著招'}`);
      if (/^(swords|ready|calib|guard|ki)$/.test(x.e)) stand(); aids(); };
    let now = '';
    const best = k => { const a = B.alive(g); if (/^(jam|sand|rush|dian|ice|fake|freeze)$/.test(k)) { const c = a.filter(f => k === 'fake' ? !f.stun : B.canStop(f)).sort((x, y) => B.threat(y) - B.threat(x))[0]; if (c) return c; } if (k === 'lure') { const c = a.filter(f => !f.stun && f.at && f.at !== g.me).sort((x, y) => B.threat(y) - B.threat(x))[0]; if (c) return c; } const near = C.get(k, era).kind === 'near' || !C.get(k, era).kind, o = near ? a.filter(f => f.does !== 'stance' || f.stun) : a; const heavy = B.slotOf(k) === 'heavy'; return (o.length ? o : a).slice().sort((x, y) => heavy && y.open - x.open || x.hp - y.hp)[0]; };
    const usable = k => B.can(g, k, k === pick && B.aim(k) === 'foe' ? aim : undefined);
    const lit = () => { all('.act').forEach(n => { const on = n.dataset.k === pick; n.classList.toggle('is-on', on && usable(pick)); n.classList.toggle('is-see', on && !usable(pick)); }); ki(pick && usable(pick) ? B.cost(pick) : 0); };
    const tell = () => { if (!pick) return say('輪到你', B.alive(g).some(f => f.open) ? '他露出破綻了，重攻會更準、更痛' : '先用普攻打出破綻', g.round === 1 && B.mates(g).length ? '點隊友可以喊一聲' : ''); const c = C.get(pick, era), n = C.nameOf(pick, era), A = B.aim(pick), h = B.guess(g, pick, A === 'foe' ? aim : B.alive(g)[0]), mates = /mate|other/.test(A); if (B.rests(g, pick)) return say(n, `<em class="no">剛用過${C.nameOf(g.prev, era)}，隔一輪才能再用</em>`); const short = g.sp < B.cost(pick); if (short) return say(n, `還差 ${B.cost(pick) - g.sp} 點氣力`, '用普攻賺'); if ((B.AMMO[pick] || 0) > g.ammo) return say(n, g.ammo ? `子彈只剩 ${g.ammo} 發` : '子彈打完了'); if (pick === 'decoy' && g.decoy) return say(n, '上一盞還亮著'); if (!usable(pick)) return say(n, pick === 'fake' ? '旁邊沒有他的人了' : pick === 'jam' || pick === 'sand' ? (aim.stun ? `${nm(aim)}已經停住了` : no([aim])) : pick === 'blackout' ? (B.alive(g).some(firm) ? no(B.alive(g).filter(firm)) : '他們都停住了') : '沒有隊友可以守'); const stiff = B.firmTo(g, pick, A === 'foe' ? aim : null); if (stiff.length) return say(n, no(stiff), pick === 'freeze' ? '你下一擊必中' : pick === 'blackout' ? '其他人停一輪' : '', h ? `命中 ${h.p}%・約 ${h.v}${h.held ? '，' + (e.held || '他架著招') : ''}` : ''); say(n, A === 'foe' ? `對${nm(aim)}（剩 ${aim.hp}）` : mates ? `給${nm(mate)}` : '', h && h.held && A === 'foe' ? `${e.held || '他架著招'}，痛一半，可能還手` : h && h.used && A === 'foe' ? `吃掉 ${h.used} 道破綻` : c.s, h ? `命中 ${h.p}%・${h.fells && A === 'foe' ? '打中就倒' : '約 ' + h.v}` : ''); };
    const raise = k => { hush(); pick = k; if (era === 'waste' && !now) st.hold(g.me.id, k && C.get(k, era).arm); if (k) { if (B.aim(k) === 'foe' && (!aim || aim.hp <= 0 || !aim.kept)) aim = best(k); if (/mate|other/.test(B.aim(k))) mate = B.inDanger(g, B.aim(k) === 'other'); } lit(); ring(); tell(); };
    const resting = () => all('.act').forEach(n => n.classList.toggle('is-rest', B.rests(g, n.dataset.k)));
    const poor = () => { resting(); all('.act').forEach(n => { const k = n.dataset.k; n.classList.toggle('is-poor', !B.can(g, k)); n.classList.toggle('is-ripe', B.slotOf(k) === 'heavy' && B.can(g, k) && B.alive(g).some(f => f.open > 1)); }); };
    const ask = () => new Promise(ok => { resolve = ok; g.foes.forEach(f => { f.kept = 0; }); poor(); raise(null); });
    const aimAt = u => { if (!resolve || !u) return; if (asking && u.side === 'foe') { if (u.hp <= 0) return; g.foes.forEach(f => { f.kept = 0; }); u.kept = 1; aim = u; return ask4(asking); } if (u.side === 'foe') { if (u.hp <= 0) return; g.foes.forEach(f => { f.kept = 0; }); u.kept = 1; aim = u; st.cam.glance(D(u)); if (!pick || B.aim(pick) !== 'foe') { raise(four[0]); } else { lit(); ring(); tell(); } } else if (u.hp > 0 && pick && (B.aim(pick) === 'mate' || B.aim(pick) === 'other' && u !== g.me)) { mate = u; ring(); tell(); } else if (u !== g.me && u.hp > 0) { if (asking === u) raise(null); else { st.cam.glance(D(u)); ask4(u); } } };
    const cardGo = k => ({ slot: k === 'guard' ? 'light' : B.slotOf(k), guard: k === 'guard', speed: st.speed }), rehearse = () => window.BATTLE_PRESS.warm(bt, four.slice(0, 3).map(k => [q(`.act[data-k="${k}"]`), cardGo(k)]));
    let sure = 0;
    bt.onclick = ev => { const n = ev.target.closest('button'); if (!n) { if (asking && !ev.target.closest('.sh')) raise(null); return; } const d = n.dataset; if (d.tell) return resolve && asking ? tellMate(d.tell) : null;
      if (d.do === 'run') { if (sure && own && own.flee) { if (!resolve) return; sure = 0; if (1 + Math.floor(Math.random() * 20) + g.me.spd >= own.flee) return end(0); const r = resolve; resolve = null; return r(['slip', null]); } if (sure) return end(0); sure = 1; n.classList.add('is-sure'); n.querySelector('span').textContent = '真的要走'; setTimeout(() => { sure = 0; if (n.isConnected) { n.classList.remove('is-sure'); n.querySelector('span').textContent = '撤退'; } }, 2600); return; }
      if (d.do === 'fast') { fast = !fast; st.speed = fast ? 1.9 : 1; n.setAttribute('aria-pressed', fast); return; }
      if (d.do === 'snd') return window.BATTLE_PICK.sound(n);
      if (d.do === 'log') return showLog();
      if (d.do === 'shut') return n.closest('.lg').remove();
      if (d.id) return aimAt(g.order.find(u => u.id === d.id));
      if (d.k && resolve) { if (pick === d.k && usable(d.k)) { const r = resolve; resolve = null; const P = window.BATTLE_PRESS, x = [d.k, B.aim(d.k) === 'foe' ? aim : /mate|other/.test(B.aim(d.k)) ? mate : null]; P.go(bt, n, cardGo(d.k)); bt.classList.add('is-wait'); setTimeout(() => r(x), P.HOLD[d.k === 'guard' ? 'light' : B.slotOf(d.k)] * 1000 / st.speed); } else raise(d.k); } };
    const showLog = () => { const n = document.createElement('div'); n.className = 'lg'; n.innerHTML = `<div class="lg-box pxb-win pxb-noir"><header>${window.PxBase.title('紀錄', 'Log')}<button type="button" class="tb" data-do="shut" aria-label="關上"><i class="fa-solid fa-xmark"></i></button></header><ol></ol></div>`; const o = n.querySelector('ol'); o.innerHTML = log.map((l, i) => l.length ? `<h4>第 ${i + 1} 輪</h4>` + l.map(x => `<li>${x}</li>`).join('') : '').reverse().join('') || '<li>還沒有人出手</li>'; n.addEventListener('click', x => { if (x.target === n) n.remove(); }); bt.append(n); };
    const end = r => { if (over) return; over = 1; bt.onclick = null; st.close(); done({ r, round: g.round, crits, guarded, foes: g.foes.map(f => Math.max(0, shown.get(f))), fell, by, us: g.us.map(u => ({ talk: u.talk, nature: u.nature, bond: u.bond, id: u.id, n: nm(u), hp: Math.max(0, shown.get(u)), max: u.max })), used, helped, keys: keys.filter(k => !helped.includes(k)).concat(helped.slice(-2)), era, four }); };
    const playCard = async (k, t) => { now = k; if (era === 'waste') st.hold(g.me.id, C.get(k, era).arm); const n = C.nameOf(k, era), c = C.get(k, era), who = !V.plain && c.by && c.by[era] || (!V.plain && era === 'modern' && c.own ? c.face.split('/')[1] : ''); note(`你出「${n}」${t ? '，對' + nm(t) : ''}`); g.ev.length = 0; B.act(g, k, t); const ev0 = g.ev.splice(0), won = ev0.filter(x => x.e === 'bond'), J = ev0.findIndex(x => x.e === 'jump'), tail = J < 0 ? [] : ev0.splice(J), ev = ev0.filter(x => x.e !== 'bond'), at = ev.findIndex(x => x.by === 'light' || x.by === 'drone' && k !== 'drone'), first = at < 0 ? ev : ev.slice(0, at), rest = at < 0 ? [] : ev.slice(at);
      raise(null); ki(); say(n, t ? `對${nm(t)}` : c.s); if (who) { sayWho = [who, SAY[k]]; aids(); } const cuts = first.filter(x => x.e === 'hit' && x.a === g.me), ult = B.aim(k) === 'foe' && cuts.length && (cuts.some(x => x.used > 1) || c.own || B.over(g) > 0); st.cam.open(/^(tide|umbrella)$/.test(k) ? 'party' : /^(meteor|bolt|blackout|bottle|shotgun|calib)$/.test(k) ? 'field' : ult ? 'ult' : B.slotOf(k) === 'heavy' ? 'heavy' : 'light', k === 'calib' ? D(B.alive(g)[0] || g.foes[0]) : t && D(t) || cuts[0] && D(cuts[0].t), 1); await sc.mine(k, g.me, t, first, land); st.cam.home(); if (over) return; stand(); foes(); for (const x of rest) { if (/hit|miss|heal/.test(x.e)) await sc.after(x, land); else land(x); } won.forEach(x => speak(x.t, MT.say(x.t, 'thanks'))); if (tail.length) { await others(tail[0].a, tail); if (over) return; } sayWho = null; now = ''; resting(); stand(); aids(); foes(); };
    const loop = async () => {
      await st.ready; if (over) return; warm(era, four); foes(); orders(); g.us.forEach(bar); ki(); aids(); say(e.place, e.line); rehearse(); st.fx.nudge(); await st.wait(.7);
      for (; ;) { const o = B.over(g); if (o || over) break; const r0 = g.round, u = B.next(g); if (g.round !== r0) while (log.length < g.round) log.push([]); if (over) return; stand(); aids(); turn(u); g.ev.length = 0;
        if (u === g.me) { ki(); foes(); orders(); const [k, t] = await ask(); if (over) return; bt.classList.add('is-wait'); used[k] = (used[k] || 0) + 1; await playCard(k, t); if (over) return; await st.wait(.12); }
        else { const lift = u.side === 'ally' && g.me.hp <= 0; say(nm(u), lift ? '扶你起來' : u.side === 'foe' ? KNOW[does(u)][0] + (u.at && !u.stun && !u.turnOn && u.does !== 'stance' ? `　打${nm(u.at.hp > 0 ? u.at : g.me)}` : '') : '出手'); B.auto(g, u); const ev = g.ev.splice(0); await others(u, ev); if (over) return; stand(); foes(); orders(); aids(); await st.wait(.1); } }
      if (over) return; await st.wait(.6); end(B.over(g)); };
    const sync = () => { g.order.forEach(u => { shown.set(u, u.hp); opened.set(u, u.open); bar(u); }); ki(); poor(); stand(); aids(); foes(); };
    const theirs = async u => { B.auto(g, u); await others(u, g.ev.splice(0)); stand(); foes(); aids(); };
    const api = { g, st, sc, shown, playCard, theirs, sync, rehearse, get waiting() { return !!resolve; }, stop: () => { over = 1; bt.onclick = null; st.close(); } }; loop().catch(x => { console.error(x); }); return api; }
  return { start };
})();

// end.js

window.BATTLE_END = (function () {
  'use strict';
  const V = window.BATTLE_VIEW, X = window.PxBase, C = window.BATTLE_CARDS, M = window.BATTLE_MATES;
  const TITLE = { 1: ['贏了', 'Victory'], '-1': ['輸了', 'Defeat'], 0: ['撤退', 'Retreat'] };
  const order = x => { const l = x.us.slice(1).map(u => ({ u, w: (x.by.lastIndexOf(u.id) + 1) * 10 + (u.hp > 0 ? 5 : 0) + (u.bond || 0) })); return l.sort((a, b) => b.w - a.w).map(o => o.u).slice(0, 3); };
  const show = (bt, x, buttons, foot) => { const me = x.us[0], key = x.r < 0 ? 'lose' : !x.r ? 'run' : x.fell || me.hp < me.max * .35 ? 'close' : 'win', cast = order(x), n = document.createElement('div'), t = TITLE[Math.sign(x.r)], used = k => x.used[k] || 0;
    n.className = `rs r-${key}${cast.length ? '' : ' is-alone'}`; n.innerHTML = `<div class="rs-art"></div>${cast.length ? '<button type="button" class="rs-talk"><b></b><p></p><i class="fa-solid fa-caret-down"></i></button>' : ''}<div class="rs-box pxb-win pxb-noir${x.r > 0 ? '' : ' is-lost'}">${X.title(...t)}
<div class="rs-us">${x.us.map(u => `<div class="bt-man">${V.head(u.id)}<b>${u.n}</b><span class="bar"><i></i></span><strong>${u.hp || '倒下'}</strong></div>`).join('')}</div>
<div class="rs-cards">${x.four.filter(Boolean).map(k => `<div class="${used(k) ? '' : 'is-idle'}${C.get(k, x.era).own ? ' own' : ''}"><span class="pic">${V.pic(k, x.era)}</span><b>${C.nameOf(k, x.era)}</b><small>${used(k) ? used(k) + ' 次' : '沒用到'}</small></div>`).join('')}</div>
${x.keys.length ? `<ul class="rs-key">${x.keys.slice(-3).map(k => `<li><i class="fa-solid fa-star"></i>${k}</li>`).join('')}</ul>` : ''}
<div class="rs-go n${buttons.length}">${buttons.map(([b], i) => `<button type="button" class="pxb-btn${i ? '' : ' is-main'}" data-go="${i}">${b}</button>`).join('')}</div>${X.foot({ name: 'BATTLE', mid: foot || `打了 ${x.round} 輪` })}</div>`;
    n.querySelectorAll('.rs-us .bar').forEach((b, i) => b.style.setProperty('--v', Math.round(x.us[i].hp / x.us[i].max * 100) + '%'));
    const art = n.querySelector('.rs-art'), box = n.querySelector('.rs-talk'); const said = []; let at = 0, text = '', shown = 0, clock = 0;
    const settle = () => { clearInterval(clock); clock = 0; shown = text.length; box.querySelector('p').textContent = text; box.classList.toggle('has-more', at < cast.length - 1); };
    const speak = i => { at = i; const u = cast[i], a = V.ART[u.id], hurt = key !== 'win' && key !== 'run' || u.hp <= 0, src = a && (hurt && a.hurt || a.win || a.hurt || a.face); n.classList.toggle('no-art', !src); const old = art.firstElementChild; if (old) { old.classList.add('is-off'); setTimeout(() => old.remove(), 260); } if (src) { const im = new Image(); im.alt = u.n; im.draggable = false; im.onerror = () => { im.remove(); n.classList.add('no-art'); }; if (a.face && src === a.face) im.className = 'is-face'; else im.onload = () => im.classList.toggle('is-whole', im.naturalHeight > im.naturalWidth * 1.62); im.src = src; art.append(im); }
      box.querySelector('b').innerHTML = `${V.head(u.id)}<span>${u.n}</span>`; text = M.say(u, key); if (!said.some(x => x.name === u.n)) said.push({ name: u.n, text }); shown = 0; box.classList.remove('has-more'); clearInterval(clock); box.querySelector('p').textContent = ''; clock = setInterval(() => { if (!n.isConnected) return clearInterval(clock); if (++shown >= text.length) return settle(); box.querySelector('p').textContent = text.slice(0, shown); }, 34); };
    n.onclick = ev => { const b = ev.target.closest('[data-go]'); if (b) { clearInterval(clock); return buttons[b.dataset.go][1](said); } if (!box || ev.target.closest('.rs-box')) return; if (clock) settle(); else if (at < cast.length - 1) speak(at + 1); };
    bt.append(n); X.keepNet(n.querySelector('.rs-box')); if (box) setTimeout(() => { if (n.isConnected) speak(0); }, 260); return n; };
  return { show };
})();

// own.js

window.BATTLE_OWN = (function () {
  'use strict';
  const K = 1.5, made = {}; let n = 0;
  const url = cv => new Promise(ok => cv.toBlob(b => ok(URL.createObjectURL(b)), 'image/webp', .92)), canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  const draw = async (root, W, H) => { const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(root)); await im.decode(); const [c, g] = canvas(W, H); g.drawImage(im, 0, 0, W, H); return c; };
  const pack = shots => { const order = shots.map((c, i) => [c, i]).sort((a, b) => b[0].height - a[0].height), W = Math.max(1024, order.reduce((m, [c]) => Math.max(m, c.width + 2), 0)), at = []; let x = 0, y = 0, h = 0; for (const [c, i] of order) { if (x + c.width + 2 > W) { x = 0; y += h + 2; h = 0; } at[i] = [x, y, c.width, c.height]; x += c.width + 2; h = Math.max(h, c.height); } const [cv, g] = canvas(W, y + h); shots.forEach((c, i) => g.drawImage(c, at[i][0], at[i][1])); return [cv, at]; };
  async function parts(b) {
    const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:-9999px;top:0;visibility:hidden'; document.body.append(host);
    try { host.innerHTML = b.svg; const s = host.querySelector('svg'), sh = s.querySelector('[data-mochi="shadow"]'); if (sh) sh.remove();
      const isDef = e => /^(defs|filter)$/.test(e.tagName), all = [...s.children].filter(e => !isDef(e)), role = e => ({ head: 'head', 'side-hair-back': 'head', 'fist-far': 'far', 'fist-left': 'hand', body: 'body' })[e.dataset.mochi] || 'still';
      const box = e => { const r = e.getBBox(), m = e.transform.baseVal.consolidate(), q = m ? [[r.x, r.y], [r.x + r.width, r.y], [r.x, r.y + r.height], [r.x + r.width, r.y + r.height]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(m.matrix)) : null; return q ? [Math.min(...q.map(p => p.x)), Math.min(...q.map(p => p.y)), Math.max(...q.map(p => p.x)), Math.max(...q.map(p => p.y))] : [r.x, r.y, r.x + r.width, r.y + r.height]; };
      const shots = [], hand = s.querySelector('[data-mochi="fist-left"]'), hb = hand.getBBox(), hm = hand.transform.baseVal.consolidate(), mid = new DOMPoint(hb.x + hb.width / 2, hb.y + hb.height / 2), g = hm ? mid.matrixTransform(hm.matrix) : mid, fb = s.querySelector('[data-mochi="fist-far"]').getBBox();
      const snap = async (root, nodes, every, bare) => { const keep = nodes.map(e => [e, e.getAttribute('transform')]); if (bare) nodes.forEach(e => e.removeAttribute('transform')); every.forEach(e => { e.style.display = nodes.includes(e) ? '' : 'none'; });
        const q = nodes.map(box).reduce((a, c) => [Math.min(a[0], c[0]), Math.min(a[1], c[1]), Math.max(a[2], c[2]), Math.max(a[3], c[3])]), x = Math.floor(q[0] - 5), y = Math.floor(q[1] - 5), w = Math.ceil(q[2] + 5) - x, h = Math.ceil(q[3] + 5) - y, W = Math.round(w * K), H = Math.round(h * K);
        root.setAttribute('viewBox', [x, y, w, h].join(' ')); root.setAttribute('width', W); root.setAttribute('height', H); root.setAttribute('preserveAspectRatio', 'none'); const c = await draw(root, W, H);
        keep.forEach(([e, t]) => t == null ? e.removeAttribute('transform') : e.setAttribute('transform', t)); every.forEach(e => { e.style.display = ''; }); shots.push(c); return { i: shots.length - 1, x, y, w, h }; };
      const layers = []; for (let i = 0; i < all.length; i++) { const r = role(all[i]), run = [all[i]], first = all[i]; if (r === 'still') while (all[i + 1] && role(all[i + 1]) === 'still') run.push(all[++i]); layers.push(Object.assign({ role: r, base: r === 'head' ? first.getAttribute('transform') || '' : '', back: first.dataset.mochi === 'side-hair-back' }, await snap(s, run, all, r === 'head' || r === 'far'))); }
      const foot = box(s.querySelector('[data-mochi="body"]'))[3], steps = []; for (const t of b.walk) { const d = document.createElement('div'); d.innerHTML = t; host.append(d); const w = d.querySelector('svg'), e = w.querySelector('[data-mochi="body"]'); steps.push(await snap(w, [e], [...w.children].filter(x => !isDef(x)), false)); d.remove(); }
      const [cv, at] = pack(shots), fix = o => { const [sx, sy, sw, sh_] = at[o.i]; delete o.i; return Object.assign(o, { sx, sy, sw, sh: sh_ }); }; let face = '';
      host.innerHTML = b.front; const f = host.querySelector('svg'), h = f.querySelector('[data-mochi="face"],[data-mochi="head"]'); if (h) { const r = h.getBBox(), m = h.getCTM().inverse().multiply(f.getCTM()).inverse(), q = new DOMPoint(r.x + r.width / 2, r.y + r.height / 2).matrixTransform(m), w = Math.max(r.width * m.a, r.height * m.d) * .98; f.setAttribute('viewBox', [q.x - w / 2, q.y - w / 2, w, w].join(' ')); f.setAttribute('width', 128); f.setAttribute('height', 128); f.setAttribute('preserveAspectRatio', 'xMidYMid slice'); face = await url(await draw(f, 128, 128)); }
      return { doll: { grip: { x: g.x, y: g.y }, farBox: { x: fb.x, y: fb.y, width: fb.width, height: fb.height }, foot, layers: layers.map(fix), steps: steps.map(fix), src: await url(cv) }, face };
    } finally { host.remove(); } }
  async function open(src) { const i = new Image(); i.crossOrigin = 'anonymous'; await new Promise((ok, no) => { i.onload = ok; i.onerror = () => no(Error('no picture of him')); i.src = src; }); return i; }
  async function sheet(b) {
    const one = !b.sheet, i = await open(b.sheet || b.one), f = one && b.face ? await open(b.face).catch(() => i) : i, sm = one ? Math.min(1, 560 / i.naturalHeight) : 1, w = one ? i.naturalWidth * sm : i.naturalWidth / 3, h = one ? i.naturalHeight * sm : i.naturalHeight / 4;
    const cell = (col, row) => { const [c, g] = canvas(Math.round(w), Math.round(h)); if (one) g.drawImage(row ? i : f, 0, 0, c.width, c.height); else g.drawImage(i, col * w, row * h, w, h, 0, 0, c.width, c.height); return c; }, edge = c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let a = c.width, t = c.height, r = 0, l = 0; for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 24) { if (x < a) a = x; if (x > r) r = x; if (y < t) t = y; if (y > l) l = y; } return r > a && l > t ? [a, t, r + 1, l + 1] : null; };
    const shots = [cell(0, 1), cell(1, 1), cell(2, 1)], e = edge(shots[1]); if (!e) return null; const k = 364 / (e[3] - e[1]), mid = (e[0] + e[2]) / 2, [cv, at] = pack(shots), pic = n => ({ sx: at[n][0], sy: at[n][1], sw: at[n][2], sh: at[n][3], x: 198.7 - mid * k, y: 368.6 - e[3] * k, w: at[n][2] * k, h: at[n][3] * k }), stand = pic(1), none = { sx: 0, sy: 0, sw: 1, sh: 1, x: 0, y: 0, w: .001, h: .001 };
    const front = cell(1, 0), q = edge(front); let face = ''; if (q) { const s = Math.min(q[2] - q[0], (q[3] - q[1]) * .66), [c, g] = canvas(128, 128); g.drawImage(front, (q[0] + q[2]) / 2 - s / 2, q[1] + (q[3] - q[1]) * .04, s, s, 0, 0, 128, 128); face = await url(c); }
    return { doll: { grip: { x: 176, y: 318 }, farBox: { x: 176, y: 300, width: 0, height: 0 }, foot: 368.6, layers: [Object.assign({ role: 'body', base: '', back: false }, stand), Object.assign({ role: 'hand', base: '', back: false }, none)], steps: [pic(0), stand, pic(2), stand], acts: { stand: [stand], lunge: [stand, pic(0), pic(0)], dizzy: [stand, stand, stand] }, person: true, src: await url(cv) }, face }; }
  const make = body => { if (!body || !body.key) return Promise.resolve(null); return made[body.key] || (made[body.key] = (async () => { let r = null; if (body.parts) r = await parts(body.parts).catch(e => { console.warn('[battle] own doll', e); return null; }); if (!r && (body.sheet || body.one)) r = await sheet(body).catch(e => { console.warn('[battle] own sheet', e); return null; }); if (!r) { delete made[body.key]; return null; } const id = 'own_' + ++n; window.BATTLE_DOLLS[id] = r.doll; return { doll: id, face: r.face }; })()); };
  return { make };
})();

// story.js

window.BATTLE_STORY = (function () {
  'use strict';
  const C = window.BATTLE_CARDS, V = window.BATTLE_VIEW, D = window.BATTLE_DOLLS, P = window.BATTLE_PICK, F = window.BATTLE_FIGHT, B = window.BATTLE_RULES, E = window.BATTLE_ERAS;
  const WORDS = [['waste', /廢土|末日|末世|輻射|荒原|塵土|廢墟|屍人|喪屍|殭屍|感染者|避難所|拾荒/], ['ancient', /古代|武俠|江湖|仙|宗門|門派|客棧|山寨|鏢|劍客|刀客|朝廷|宮|寺|道士|內力|妖/], ['west', /魔法|法師|騎士|王國|城堡|巨龍|龍|精靈|哥布林|獸人|史萊姆|黏液|魔像|地下城|冒險者|公會|神殿|魔王|惡魔/]];
  const NAMED = { 現代: 'modern', 近未來: 'modern', 都市: 'modern', 古代: 'ancient', 武俠: 'ancient', 仙俠: 'ancient', 西幻: 'west', 奇幻: 'west', 魔法: 'west', 廢土: 'waste', 末日: 'waste' };
  const Z = t => window.OS_ZH ? window.OS_ZH.toSimp(t) : String(t), fold = re => re.z || (re.z = new RegExp(Z(re.source), re.flags)), is = (re, t) => fold(re).test(Z(t));
  const eraOf = s => { if (E[s.era]) return s.era; { const k = Object.keys(NAMED).find(x => Z(x) === Z(s.era)); if (k) return NAMED[k]; } const t = [s.era, s.place, s.hint].concat(s.foes.map(f => f.name)).join(' '); let best = 'modern', n = 0; for (const [k, re] of WORDS) { const m = (Z(t).match(new RegExp(Z(re.source), 'g')) || []).length; if (m > n) { n = m; best = k; } } return best; };
  const SLEEPER = [[/疾行/, 's_foe1'], [/遊蕩|游蕩/, 's_foe2'], [/重甲/, 's_foe3'], [/睡殼/, 's_foe4'], [/尋味/, 's_foe5'], [/報信/, 's_foe6'], [/亮芯/, 's_foe7'], [/背包種/, 's_foe8']], DEAD = /屍人|喪屍|殭屍|活屍|感染者|行屍/;
  const BEAST = /狼|犬|狗|熊|虎|豹|獅|蛇|龍|蟲|蛛|蜂|蟻|蠍|鼠|鳥|鴉|鷹|魚|鯊|鱷|怪|獸|像|史萊姆|黏液|藤|植物|樹精|機器|機械|無人機|砲塔|機甲|幽靈|亡靈|骷髏|鬼|惡靈|元素|火焰|影子/, PERSON = /人$|獵人|馴|騎士/, WOMAN = /女|姐|妹|婆|娘|她|后|妃|姬|巫/;
  const MEN = ['m_foe1', 'm_foe3', 'a_foe1', 'w_foe2'], WOMEN = ['m_foe2', 'm_ally1', 'w_foe1'], INK = { modern: ['#8fb3c8', '#8fb3c8'], ancient: ['#c39a80', '#c39a80'], west: ['#a99ad6', '#a99ad6'], waste: ['#c9a273', '#c9a273'] };
  const pic = src => new Promise((ok, no) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => ok(i); i.onerror = () => { const a = window.BATTLE_ALT && window.BATTLE_ALT(src); if (a && i.getAttribute('src') !== a) i.src = a; else no(Error('no picture')); }; i.src = src; });
  const url = cv => new Promise(ok => cv.toBlob(b => ok(URL.createObjectURL(b)), 'image/png'));
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  const made = {}; let host0 = null;
  const shade = (base, era, foe) => made[base + era + !!foe] || (made[base + era + !!foe] = (async () => { const tint = async src => { const i = await pic(src), [c, g] = canvas(i.width, i.height); g.drawImage(i, 0, 0); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = .9; g.fillStyle = foe ? '#b9695c' : INK[era][0]; g.fillRect(0, 0, c.width, c.height); const [o, q] = canvas(c.width, c.height); q.filter = 'drop-shadow(0 0 1.5px #1a1512) drop-shadow(0 0 1px #1a1512)'; q.drawImage(c, 0, 0); return url(o); };
    const id = 'shade_' + base + '_' + era + (foe ? '_foe' : ''); D[id] = Object.assign({}, D[base], { src: await tint(window.BATTLE_ART_ROOT + 'dolls/' + base + '.webp') }); return { doll: id, face: await tint(V.ROOT + 'heads/' + base + '.webp') }; })());
  const sign = (icon, era) => made[icon + era] || (made[icon + era] = (async () => { const n = document.createElement('i'); n.className = 'fa-solid ' + icon; n.style.cssText = 'position:absolute;visibility:hidden'; (host0 || document.body).append(n); const cs = getComputedStyle(n, '::before'), ch = (cs.content || '').replace(/["']/g, '') || '\uf54c', fam = getComputedStyle(n).fontFamily; n.remove(); try { await document.fonts.load('900 200px ' + fam, ch); } catch (e) { /* the default letterform then */ }
    const draw = (w, h, z, y) => { const [c, g] = canvas(w, h); g.font = `900 ${z}px ${fam}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = z * .09; g.strokeStyle = '#17130f'; g.strokeText(ch, w / 2, y); g.fillStyle = '#b9695c'; g.fillText(ch, w / 2, y); return c; };
    const L = { sx: 0, sy: 0, sw: 360, sh: 380, x: 198.7 - 165, y: 368.6 - 340, w: 330, h: 348 }, id = 'sign_' + icon + '_' + era; D[id] = { grip: { x: 110, y: 230 }, farBox: { x: 110, y: 230, width: 0, height: 0 }, foot: 368.6, layers: [Object.assign({ role: 'body', base: '', back: false }, L)], steps: [L], acts: { stand: [L], lunge: [L, L, L], dizzy: [L, L, L] }, src: await url(draw(360, 380, 250, 220)) }; const f = draw(128, 128, 74, 66); return { doll: id, face: await url(f) }; })());
  const own = id => ({ doll: id, face: V.ROOT + 'heads/' + id + '.webp' });
  const lookFoe = (f, i, era) => { const z = SLEEPER.find(([re]) => is(re, f.name)); if (z) return own(z[1]); if (is(DEAD, f.name)) return own('s_foe' + (1 + i % 8)); if (is(BEAST, f.name) && !is(PERSON, f.name)) return sign(f.icon || 'fa-skull', era); const l = is(WOMAN, f.name) ? WOMEN : MEN; return shade(l[i % l.length], era, 1); };
  const lookMate = async (a, i, era) => await window.BATTLE_OWN.make(a.body) || shade((is(WOMAN, a.name) || a.sex === 'f' ? WOMEN : MEN)[(i + 1) % 3], era);
  const FOEARM = { modern: 'pipe', ancient: 'dao', west: 'sword', waste: 'bat' }, OURARM = { modern: 'baton', ancient: 'jian', west: 'sword', waste: 'machete' };
  const KIND = { 單體: ['one', 'near'], 群體: ['all', 'wide'], 回復: ['mend', 'help'], 削弱: ['daze', 'anti'] };
  async function play(host, s, done) {
    host0 = host; const era = eraOf(s), base = E[era], bt = document.createElement('div'); bt.className = 'bt'; host.append(bt); let now = null, shut = false;
    const close = () => { shut = true; if (now) { now.stop(); now = null; } bt.remove(); };
    s = Object.assign({}, s, { allies: (s.allies || []).map(a => { if (typeof a.talk !== 'string') return a; const t = window.BATTLE_MATES.read(a.talk); return Object.assign({}, a, { talk: t.talk, nature: t.nature || a.nature }); }) });
    V.plain = true;   // no faces of the page's own cast on the cards
    try {
      const foes = await Promise.all(s.foes.map((f, i) => lookFoe(f, i, era))), mates = await Promise.all(s.allies.map((a, i) => lookMate(a, i, era))), hero = await window.BATTLE_OWN.make(s.me.body) || await shade('m_hero', era);
      await Promise.all([hero].concat(foes, mates).map(l => window.DollStage.load(D[l.doll].src || window.BATTLE_ART_ROOT + 'dolls/' + l.doll + '.webp'))); if (shut) return close;
      const id = (k, i) => k + '_st' + i; s.foes.forEach((f, i) => { V.FACE[id('foe', i)] = foes[i].face; }); s.allies.forEach((f, i) => { V.FACE[id('ally', i)] = f.face || mates[i].face; V.ART[id('ally', i)] = f.art || (f.face ? { face: f.face } : null); }); V.FACE.hero_st = hero.face;
      const e = Object.assign({}, base, { place: s.place || base.place, line: `你${s.allies.length ? '帶 ' + s.allies.length + ' 個人' : '一個人'}，對 ${s.foes.length} 個`, voice: null, help: ['fa-star', '生效中'],
        us: [['hero_st', 'hero', OURARM[era], '', hero.doll]].concat(s.allies.map((a, i) => [id('ally', i), 'ally' + (i + 1), OURARM[era], '', mates[i].doll])),
        foes: s.foes.map((f, i) => [id('foe', i), 'foe' + (i + 1), D[foes[i].doll].acts ? null : FOEARM[era], '', foes[i].doll]) });
      const skills = (s.skills || []).slice(0, 4).map((k, i) => { const [kind, c] = KIND[k.type] || KIND.單體, a = 'ai_' + i; C.CARDS[a] = { kind: c, ic: 'fa-star', name: k.name, s: k.desc || { one: '打一個敵人', all: '一次打全部敵人', mend: '替自己人補血', daze: '打中就停他一輪' }[kind], t: k.desc || '這場才有的招。', w: '這是你自己的招' }; return { id: a, kind, cost: k.cost, dmg: k.dmg, heal: k.heal }; });
      const own = { e, flee: s.flee, bg: s.bg, rules: { me: Object.assign({ name: '你' }, s.me), mates: s.allies, foes: s.foes.map(f => Object.assign({ stance: .12 }, f)), skills } };
      B.bring(skills); bt.classList.add('story');
      const hand = skills.map(k => k.id).concat(B.hand(era).filter(k => !B.OWN.includes(k))), first = skills.map(k => k.id).concat((s.last || []).filter(k => hand.includes(k) && !/^ai_/.test(k)), { modern: ['combo', 'sweep', 'heal', 'jam'], ancient: ['combo', 'palm', 'heal', 'snow'], west: ['rush', 'fire', 'heal', 'ward'], waste: ['pipe', 'cleaver', 'heal', 'ward'] }[era]), four = B.arrange([...new Set(first)]);
      const paint = () => { bt.classList.add('story'); if (s.bg) bt.querySelectorAll('.bt-bg').forEach(n => { n.style.backgroundImage = s.bg; }); };
      const begin = pick => { now = F.start(bt, era, pick, x => { now = null; const L = s.allies.length, out = { r: x.r, round: x.round, me: x.us[0].hp, allies: x.us.slice(1, 1 + L).map(u => u.hp), foes: x.foes, used: Object.keys(x.used).filter(k => !/^(attack|guard|slip)$/.test(k)).map(k => C.nameOf(k, era)), crits: x.crits, guarded: x.guarded, helped: x.helped, four: pick }; finish(x, out); }, own); paint(); };
      const finish = (x, out) => window.BATTLE_END.show(bt, x, [['繼續', said => { close(); done(Object.assign(out, { said })); }]]);
      P.deck(bt, era, four, begin, () => {}, own); paint();
    } catch (x) { close(); throw x; }
    return close; }
  return { play, eraOf };
})();

window.VN_BATTLE_STAGE = { cdn: window.BATTLE_CDN, async play(host, setup, done, css, base) {
  const box = document.createElement('div'); box.className = 'vnb-live'; const root = box.attachShadow({ mode: 'open' }), st = document.createElement('style'); st.textContent = base + '\n' + css.split('{{CDN}}').join(window.BATTLE_CDN); root.append(st);
  root.addEventListener('error', e => { const i = e.target, a = i && i.tagName === 'IMG' && swap(i.getAttribute('src')); if (a) i.src = a; }, true);
  host.append(box); let shut = null; const off = () => { if (shut) shut(); box.remove(); };
  try { shut = await window.BATTLE_STORY.play(root, setup, r => { box.remove(); done(r); }); } catch (e) { off(); throw e; } return off; } };
})();
