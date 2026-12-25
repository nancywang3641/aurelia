// 後院的外景圖（樹、房子、柵欄、招牌）。tmp/yard_port/build_outdoor.cjs 包出來的，不要手改。
(function (root) { 'use strict';
const SKY = (function (win) { const window = win;

(function (S) {
  'use strict';
  S.TW = 48; S.TH = 40; S.W = 112; S.H = 92;
  S.rng = seed => { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  S.hash = (x, y, s) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  const sm = t => t * t * (3 - 2 * t);
  S.noise = (x, y, s) => { const xi = Math.floor(x), yi = Math.floor(y), u = sm(x - xi), v = sm(y - yi), h = S.hash; return (h(xi, yi, s) * (1 - u) + h(xi + 1, yi, s) * u) * (1 - v) + (h(xi, yi + 1, s) * (1 - u) + h(xi + 1, yi + 1, s) * u) * v; };
  S.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  S.lerp = (a, b, t) => a + (b - a) * t;
  S.ease = t => 1 - Math.pow(1 - S.clamp(t, 0, 1), 3);
  S.back = t => { t = S.clamp(t, 0, 1); const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  S.pick = (a, r) => a[Math.floor((r || Math.random)() * a.length)];
  S.shuffle = (a, r) => { a = a.slice(); r = r || Math.random; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1));[a[i], a[j]] = [a[j], a[i]]; } return a; };
  S.weighted = (items, w, r) => { let t = 0; for (const i of items) t += w(i); if (t <= 0) return null; let q = (r || Math.random)() * t; for (const i of items) { q -= w(i); if (q <= 0) return i; } return items[items.length - 1]; };
  S.idx = (x, y) => y * S.W + x;
  S.inMap = (x, y) => x >= 0 && y >= 0 && x < S.W && y < S.H;
  S.fmtS = n => n < 10000 ? String(Math.floor(n)) : n < 1e5 ? (Math.floor(n / 1000) / 10) + '萬' : Math.floor(n / 1e4) + '萬';
  S.fmt = n => Math.floor(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');

  const L = {}; S.on = (n, f) => { (L[n] = L[n] || []).push(f); }; S.emit = (n, a) => { const l = L[n]; if (l) for (const f of l) f(a); };
  S.DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]];
})(typeof window === 'undefined' ? (window.SKY = window.SKY || {}) : (window.SKY = window.SKY || {}));
;


(function (S) {
  'use strict';
  const TW = 48, TH = 40, INK = '#506481';
  const ART = S.ART = { TW, TH, INK, defs: {}, def(id, o) { o.id = id; ART.defs[id] = o; }, list: () => Object.keys(ART.defs) };
  const hex2 = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const to2 = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  const rgbHex = (r, g, b) => '#' + to2(r) + to2(g) + to2(b);

  ART.nightify = h => { const [r, g, b] = hex2(h); return rgbHex(r * .57 + 12, g * .63 + 18, b * .76 + 44); };
  ART.mix = (a, b, t) => { const A = hex2(a), B = hex2(b); return rgbHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); };
  ART.light = (c, t) => ART.mix(c, '#ffffff', t);
  ART.dark = (c, t) => ART.mix(c, '#3b3a63', t);
  const f = n => Math.round(n * 100) / 100;

  class Kit {
    constructor(opt) { this.night = !!opt.night; this.season = opt.season || 0; this.winter = this.season === 3; this.v = opt.v || 0; this.lv = opt.lv || 1; this.stage = opt.stage || 0; this.on = !!opt.on; this.out = []; this.df = []; this.n = 0; this.T = [0, 0, 1]; this.dr = null; }
    raw(s) { this.out.push(s); return this; }
    lit(day, night) { const c = hex2(this.night ? night : day); return `rgb(${c[0]},${c[1]},${c[2]})`; }
    st(o) { o = o || {}; const s = o.s === undefined ? INK : o.s; let a = ''; if (s) a += ` stroke="${s}" stroke-width="${o.sw || 1.2}"` + (o.so === undefined ? ' stroke-opacity=".62"' : o.so < 1 ? ` stroke-opacity="${o.so}"` : ''); if (o.o !== undefined) a += ` opacity="${o.o}"`; if (o.t) a += ` transform="${o.t}"`; if (o.dash) a += ` stroke-dasharray="${o.dash}"`; if (o.clip) a += ` clip-path="${o.clip}"`; return a; }
    rect(x, y, w, h, r, fill, o) { return this.raw(`<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(Math.min(r, w / 2, h / 2))}" fill="${fill}"${this.st(o)}/>`); }
    ell(cx, cy, rx, ry, fill, o) { return this.raw(`<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry === undefined ? rx : ry)}" fill="${fill}"${this.st(o)}/>`); }
    path(d, fill, o) { return this.raw(`<path d="${d}" fill="${fill || 'none'}"${this.st(o)}/>`); }
    line(d, stroke, sw, o) { return this.path(d, 'none', Object.assign({ s: stroke || INK, sw: sw || 1.2, so: stroke ? 1 : .62 }, o || {})); }
    g(t, fn) {
      const keep = this.T, m = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(t), z = /scale\(([-\d.]+)/.exec(t); this.T = [keep[0] + (m ? +m[1] * keep[2] : 0), keep[1] + (m ? +m[2] * keep[2] : 0), keep[2] * (z ? Math.abs(+z[1]) : 1)];
      this.out.push(`<g transform="${t}">`); fn(this); this.out.push('</g>'); this.T = keep; return this;
    }
    grad(stops, attr, tag) { const id = 'g' + (this.n++); const L = stops.length - 1; this.df.push(`<${tag || 'linearGradient'} id="${id}" ${attr}>` + stops.map((c, i) => `<stop offset="${f(i / L)}" stop-color="${c}"/>`).join('') + `</${tag || 'linearGradient'}>`); return `url(#${id})`; }
    lg(...c) { return this.grad(c, 'x2="0" y2="1"'); }
    lh(...c) { return this.grad(c, 'x2="1" y2="0"'); }
    rg(...c) { return this.grad(c, 'cx=".3" cy=".2" r=".95"', 'radialGradient'); }
    clip(d) { const id = 'c' + (this.n++); this.df.push(`<clipPath id="${id}"><path d="${d}"/></clipPath>`); return `url(#${id})`; }


    shadow(w, d, o) { return this.ell(0, -d / 2 + 5, w / 2 + 5, d / 2 + 3, '#5b5f95', { s: 0, o: o || .16 }); }

    base(w, h, ground) { const W = w * TW - 6, H = h * TH - 6, r = 13; this.rect(-W / 2 + 2, -H + 4, W, H, r, '#5b5f95', { s: 0, o: .15 }); this.rect(-W / 2, -H - 1, W, H, r, this.lh('#c5c4e7', '#dfdbf3', '#c9c9e8')); this.rect(-W / 2, -H - 6, W, H, r, ground || '#fffdfa', { so: .46 }); return this; }

    wall(x, y, w, h, r, c) { c = c || '#fff9f5'; this.rect(x, y, w, h, r === undefined ? 5 : r, this.lh(ART.mix(c, '#c9b6bd', .28), c, c, ART.mix(c, '#c3b0bb', .36))); return this; }
    band(x, y, w, h, c) { return this.rect(x, y, w, h, h / 2, c || '#fffdfa'); }

    win(x, y, w, h, o) {
      o = o || {}; const fr = o.frame || '#7a879c', on = !o.dark;
      const gl = this.lg(this.lit(o.warm ? '#ffd98c' : '#9fd2ec', on ? '#f6ac4c' : '#3a4a86'), this.lit(o.warm ? '#fff3c8' : '#e9f8fd', on ? '#ffeaa6' : '#5b6fb0'));
      if (o.arch) { const d = `M${f(x)} ${f(y + h)}V${f(y + w / 2)}A${f(w / 2)} ${f(w / 2)} 0 0 1 ${f(x + w)} ${f(y + w / 2)}V${f(y + h)}Z`; this.path(d, gl, { s: fr, sw: o.sw || 1.7, so: 1 }); }
      else this.rect(x, y, w, h, o.r === undefined ? 4 : o.r, gl, { s: fr, sw: o.sw || 1.7, so: 1 });
      const m = o.mull || 'cross', cx = x + w / 2, cy = o.arch ? y + w / 2 : y + h * .45;
      if (m === 'cross' || m === 'v') this.line(`M${f(cx)} ${f(y + 1)}V${f(y + h - 1)}`, fr, 1.1);
      if (m === 'cross' || m === 'h') this.line(`M${f(x + 1)} ${f(cy)}H${f(x + w - 1)}`, fr, 1.1);
      if (!this.night) this.line(`M${f(x + w * .18)} ${f(y + h * .32)}l${f(w * .16)} ${f(-h * .16)}M${f(x + w * .2)} ${f(y + h * .5)}l${f(w * .3)} ${f(-h * .3)}`, '#ffffff', 1.1, { so: .75 });
      return this;
    }
    door(cx, yb, w, h, c, o) {
      o = o || {}; c = c || '#b9744f'; const x = cx - w / 2, y = yb - h, [tx, ty, tz] = this.T; if (!this.dr || w * h * tz * tz > this.dr[2] * this.dr[3]) this.dr = [tx + cx * tz, ty + yb * tz, w * tz, h * tz, o.square ? 1 : 0];
      const d = o.square ? `M${f(x)} ${f(yb)}V${f(y + 3)}q0 -3 3 -3H${f(x + w - 3)}q3 0 3 3V${f(yb)}Z` : `M${f(x)} ${f(yb)}V${f(y + w / 2)}A${f(w / 2)} ${f(w / 2)} 0 0 1 ${f(x + w)} ${f(y + w / 2)}V${f(yb)}Z`;
      this.path(d, this.lg(ART.light(c, .18), c, ART.dark(c, .18)), { s: ART.dark(c, .5), sw: 1.5, so: .9 });
      if (o.glass !== false) this.rect(cx - w * .27, y + h * .24, w * .54, h * .28, w * .2, this.lit('#d9f1fa', '#ffe39a'), { s: ART.dark(c, .4), sw: 1 });
      this.ell(cx + w * .27, yb - h * .36, 1.3, 1.3, '#ffe2a0', { s: 0 }); return this;
    }
    steps(cx, yb, w) { this.rect(cx - w / 2, yb - 3, w, 5, 1.6, '#f4eef2'); this.rect(cx - w / 2 - 3, yb + 1, w + 6, 5, 1.6, '#fffdfa'); return this; }

    roof(x, y, w, h, c, o) {
      o = o || {}; const i = o.inset === undefined ? Math.min(12, w * .12) : o.inset, r = o.r === undefined ? 9 : o.r;
      const d = `M${f(x)} ${f(y + h)}L${f(x + i * .8)} ${f(y + r)}Q${f(x + i)} ${f(y)} ${f(x + i + r)} ${f(y)}H${f(x + w - i - r)}Q${f(x + w - i)} ${f(y)} ${f(x + w - i * .8)} ${f(y + r)}L${f(x + w)} ${f(y + h)}Z`;
      this.path(d, this.lg(ART.light(c, .24), c, ART.dark(c, .22)));
      const n = Math.max(3, Math.round(w / 15)); let s = ''; for (let k = 1; k < n; k++) { const t = k / n, bx = x + w * t, tx = x + i + (w - 2 * i) * t; s += `M${f(tx)} ${f(y + 3)}L${f(bx)} ${f(y + h - 2)}`; }
      this.line(s, ART.light(c, .5), 1, { so: .55 });
      if (this.winter) this.snowcap(x + i * .7, y - 2, w - i * 1.4, h * .5);
      if (o.eave !== 0) this.band(x - 4, y + h - 3, w + 8, 7); return this;
    }

    gable(x, y, w, h, c, wallc) {
      const cx = x + w / 2; if (wallc !== 0) this.path(`M${f(x + 4)} ${f(y + h)}L${f(cx)} ${f(y + 5)}L${f(x + w - 4)} ${f(y + h)}Z`, wallc || '#fff9f5', { s: 0 });
      const t = 7; const d = `M${f(x - 5)} ${f(y + h - 1)}L${f(cx - 3)} ${f(y - 1)}Q${f(cx)} ${f(y - 4)} ${f(cx + 3)} ${f(y - 1)}L${f(x + w + 5)} ${f(y + h - 1)}Q${f(x + w + 6)} ${f(y + h + 4)} ${f(x + w - 1)} ${f(y + h + 3)}L${f(cx)} ${f(y + t + 3)}L${f(x + 1)} ${f(y + h + 3)}Q${f(x - 6)} ${f(y + h + 4)} ${f(x - 5)} ${f(y + h - 1)}Z`;
      this.path(d, this.lg(ART.light(c, .22), c, ART.dark(c, .15)));
      if (this.winter) this.path(`M${f(x - 3)} ${f(y + h - 3)}L${f(cx - 3)} ${f(y - 3)}Q${f(cx)} ${f(y - 6)} ${f(cx + 3)} ${f(y - 3)}L${f(x + w + 3)} ${f(y + h - 3)}L${f(cx)} ${f(y + 2)}Z`, '#ffffff', { so: .25 }); return this;
    }
    dome(cx, yb, rx, ry, c) { this.path(`M${f(cx - rx)} ${f(yb)}C${f(cx - rx)} ${f(yb - ry * 1.32)} ${f(cx + rx)} ${f(yb - ry * 1.32)} ${f(cx + rx)} ${f(yb)}Z`, this.lh(ART.dark(c, .22), ART.light(c, .22), c, ART.dark(c, .22))); this.line(`M${f(cx)} ${f(yb)}V${f(yb - ry * .97)}M${f(cx - rx * .5)} ${f(yb)}Q${f(cx - rx * .42)} ${f(yb - ry * .7)} ${f(cx - 1)} ${f(yb - ry * .98)}M${f(cx + rx * .5)} ${f(yb)}Q${f(cx + rx * .42)} ${f(yb - ry * .7)} ${f(cx + 1)} ${f(yb - ry * .98)}`, ART.light(c, .5), 1, { so: .45 }); if (this.winter) this.path(`M${f(cx - rx * .7)} ${f(yb - ry * .72)}Q${f(cx)} ${f(yb - ry * 1.36)} ${f(cx + rx * .7)} ${f(yb - ry * .72)}Q${f(cx + rx * .35)} ${f(yb - ry * .6)} ${f(cx + rx * .1)} ${f(yb - ry * .74)}Q${f(cx - rx * .3)} ${f(yb - ry * .58)} ${f(cx - rx * .7)} ${f(yb - ry * .72)}Z`, '#ffffff', { so: .25 }); return this; }
    snowcap(x, y, w, h) { const n = Math.max(3, Math.round(w / 14)), s = w / n; let d = `M${f(x)} ${f(y + h * .7)}Q${f(x + 1)} ${f(y)} ${f(x + 9)} ${f(y)}H${f(x + w - 9)}Q${f(x + w - 1)} ${f(y)} ${f(x + w)} ${f(y + h * .7)}`; for (let k = n; k > 0; k--) d += `Q${f(x + s * (k - .5))} ${f(y + h * (k % 2 ? 1.25 : .85))} ${f(x + s * (k - 1))} ${f(y + h * .7)}`; return this.path(d + 'Z', '#ffffff', { so: .28 }); }

    awning(x, y, w, h, c, n) { n = n || Math.round(w / 13); const s = w / n; this.rect(x - 2, y - 5, w + 4, 9, 4, ART.dark(c, .06)); for (let k = 0; k < n; k++)this.path(`M${f(x + s * k)} ${f(y)}h${f(s)}v${f(h - s * .45)}q0 ${f(s * .5)} ${f(-s / 2)} ${f(s * .5)}q${f(-s / 2)} 0 ${f(-s / 2)} ${f(-s * .5)}Z`, k % 2 ? '#fffaf4' : c, { sw: 1 }); return this; }

    sign(cx, cy, r, icon, o) { o = o || {}; this.ell(cx, cy, r, r, this.lit('#fffdfa', '#fff3cf'), { sw: 1.4 }); this.ell(cx, cy, r - 2.6, r - 2.6, 'none', { s: this.lit('#d9a562', '#e6a94c'), sw: 1.3, so: 1 }); return this.g(`translate(${f(cx)} ${f(cy)}) scale(${f(r / 14)})`, icon); }

    leaf() { return this.winter ? this.rg('#ffffff', '#dfe9f2', '#a9bfcf') : this.season === 2 ? this.rg('#f6dfa0', '#d9b56c', '#a98350') : this.rg('#e8f0b4', '#a9cc92', '#6d9b82'); }
    bush(x, y, w, h) { h = h || w * .62; this.path(`M${f(x - w / 2)} ${f(y)}C${f(x - w * .56)} ${f(y - h * .75)} ${f(x - w * .26)} ${f(y - h * .95)} ${f(x - w * .14)} ${f(y - h * .78)}C${f(x - w * .05)} ${f(y - h * 1.25)} ${f(x + w * .24)} ${f(y - h * 1.15)} ${f(x + w * .22)} ${f(y - h * .72)}C${f(x + w * .42)} ${f(y - h * .9)} ${f(x + w * .55)} ${f(y - h * .5)} ${f(x + w / 2)} ${f(y)}Z`, this.leaf(), { s: '#385947', so: .5, sw: 1 }); return this; }
    flower(x, y, r, c) { for (let a = 0; a < 5; a++) { const t = a * 1.2566 - 1.57; this.ell(x + Math.cos(t) * r * .62, y + Math.sin(t) * r * .62, r * .5, r * .5, c, { s: 0 }); } this.ell(x, y, r * .36, r * .36, '#ffd76e', { s: 0 }); return this; }
    flowers(x, y, w, cols) { const n = Math.max(2, Math.round(w / 8)); for (let i = 0; i < n; i++)this.flower(x + w * (i + .5) / n, y - (i % 2 ? 2.6 : 0), 3, cols[i % cols.length]); return this; }
    pot(x, y, c, fl) { this.bush(x, y - 6, 11, 9); if (fl) this.flowers(x - 5, y - 10, 10, fl); this.path(`M${f(x - 5)} ${f(y - 8)}h10l-1.6 8h-6.8Z`, c || '#d08a62', { sw: 1 }); return this; }
    lantern(x, y, s) { s = s || 1; this.rect(x - 2.4 * s, y - 4 * s, 4.8 * s, 8 * s, 1.6 * s, this.lit('#fff1c4', '#ffe48f'), { s: '#8a6a42', sw: 1, so: .9 }); return this; }
    smoke() { return this; }
    svg(box) { let body = `<defs>${this.df.join('')}</defs>` + this.out.join(''); if (this.night) body = body.replace(/#[0-9a-fA-F]{6}\b/g, this.dusk || ART.nightify); const [x, y, w, h] = box; return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w}" height="${h}" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`; }
  }
  ART.Kit = Kit;

  ART.box = d => d.box || [-(d.w * TW / 2 + 10), -(d.h * TH + (d.top || 60)), d.w * TW + 20, d.h * TH + (d.top || 60) + 12];
  ART.svg = (id, opt) => { const d = ART.defs[id]; if (!d) throw Error('沒有這張圖 ' + id); const k = new Kit(opt || {}); if (k.stage && ART.BACK && ART.BACK[id]) ART.rear(k, id);  else d.draw(k); const b = d.boxOf ? d.boxOf(opt || {}) : ART.box(d); return { svg: k.svg(b), box: b, door: k.dr }; };
})(window.SKY = window.SKY || {});
;

(function (S) {
  'use strict';
  const A = S.ART;
  const SKIN = [
    { roof: '#6f93b4', wall: '#fff8f1', door: '#c07a52', trim: '#4f7597', fl: ['#ffffff', '#ffd3dc'], cloth: '#e6a35f' },
    { roof: '#cf8372', wall: '#fff6ec', door: '#5d8a84', trim: '#a9604f', fl: ['#ffe08a', '#ffffff'], cloth: '#7fb0ab' },
    { roof: '#8f86bd', wall: '#fbf6fc', door: '#a06a8c', trim: '#6e649c', fl: ['#f3a8bd', '#fff1f4'], cloth: '#e8b7c4' },
    { roof: '#7ba58b', wall: '#fffaf0', door: '#b98a4e', trim: '#55806a', fl: ['#f6b58f', '#ffffff'], cloth: '#d98f7f' }];
  const TOP = [0, 34, 52, 88, 128, 176];
  const flowersBox = (k, x, y, w, sk) => { k.bush(x + w / 2, y, w, 7); if (!k.winter) k.flowers(x, y - 4, w, sk.fl); k.rect(x, y - 2, w, 5, 2, '#c98a5c', { sw: 1 }); };
  const rail = (k, x, y, w) => { k.rect(x, y, w, 2.4, 1.2, '#fffdfa', { sw: .9 }); let d = ''; for (let i = 1; i < w / 5; i++)d += `M${x + i * 5} ${y + 2}v6`; k.line(d, '#a7abc4', 1); k.rect(x - 1, y + 7.5, w + 2, 2.6, 1.3, '#fffdfa', { sw: .9 }); };

  const wash = (k, x0, x1, y, cs, yb) => { yb = yb === undefined ? -13 : yb; k.line(`M${x0} ${y - 2}V${yb}M${x1} ${y - 2}V${yb}`, '#a08a78', 1.5); k.line(`M${x0} ${y}Q${(x0 + x1) / 2} ${y + 5} ${x1} ${y}`, '#8c99b9', 1); const n = cs.length, w = (x1 - x0) / n; cs.forEach((c, i) => { const cx = x0 + w * (i + .5), t = (i + .5) / n, yy = y + 10 * t * (1 - t) + 1.4, cw = Math.min(9, w * .74); if (i % 3 === 1) k.path(`M${cx - cw * .3} ${yy}h${cw * .6}l${cw * .34} 3l-${cw * .22} 2.4l-${cw * .14} -1v7h-${cw * .56}v-7l-${cw * .14} 1l-${cw * .22} -2.4Z`, c, { sw: .8 }); else k.rect(cx - cw / 2, yy, cw, i % 2 ? 9 : 11.5, 1, c, { sw: .8 }); }); };
  const veg = (k, x, y, w) => { k.rect(x, y - 10, w, 11, 3.4, k.winter ? '#eef3f8' : '#b98e6c', { sw: 1 }); if (k.winter) return; const n = Math.max(3, Math.round(w / 9)); for (let i = 0; i < n; i++) { const cx = x + w * (i + .5) / n, c = k.season === 2 ? '#d9a75c' : i % 2 ? '#8cc07c' : '#b4d88c'; k.path(`M${cx} ${y - 2}Q${cx - 6.4} ${y - 5} ${cx - 4.6} ${y - 11}Q${cx - 1.8} ${y - 10} ${cx} ${y - 6}Q${cx + 1.8} ${y - 10} ${cx + 4.6} ${y - 11}Q${cx + 6.4} ${y - 5} ${cx} ${y - 2}Z`, c, { s: '#4c7452', sw: .9 }); k.path(`M${cx} ${y - 3}Q${cx - 2.6} ${y - 9} ${cx} ${y - 14}Q${cx + 2.6} ${y - 9} ${cx} ${y - 3}Z`, c, { s: '#4c7452', sw: .9 }); if (k.season === 1 || k.season === 2) k.ell(cx + 2.6, y - 4.4, 1.9, 1.9, k.season === 1 ? '#ee7464' : '#f0a04e', { s: '#9c4a3c', sw: .6 }); } };
  const ivy = (k, x, y, w, h) => {
    const n = Math.round(h / 8); let l = '', r = ''; for (let i = 0; i < n; i++) { const y0 = y - h * i / n, y1 = y - h * (i + 1) / n, a = w / 2 * (1 - (i + 1) / n * .7), b = i % 2 ? 4.6 : 3.2; r += `Q${x + a + b} ${y0 - 2} ${x + a + (i % 2)} ${y1}`; l = `Q${x - a - (i % 2 ? 3 : 4.8)} ${y1 + 2} ${x - w / 2 * (1 - i / n * .7)} ${y0}` + l; }
    k.path(`M${x - w / 2} ${y}H${x + w / 2}${r}Q${x} ${y - h - 6} ${x - w / 2 * .3} ${y - h}${l}Z`, k.leaf(), { s: '#385947', so: .5, sw: 1 }); let v = ''; for (let i = 1; i < n; i++) { const yy = y - h * i / n + 3, dx = (i % 2 ? 1 : -1) * w * .16; v += `M${x + dx - 2.4} ${yy}q2.4 -3.4 4.8 0`; } k.line(v, k.winter ? '#8fa9ba' : '#4f7f5e', 1.1, { so: .6 });
  };
  const logs = (k, x, y, nx) => { for (let r = 0; r < 3; r++) for (let i = 0; i < nx - r; i++) k.ell(x + 3.4 + i * 6.8 + r * 3.4, y - 3.4 - r * 5.9, 3.4, 3.4, '#f0d2a6', { s: '#8a6248', sw: 1.1, so: .9 }); if (k.winter) k.path(`M${x + 6} ${y - 18}q${nx * 3 - 5} -5 ${nx * 6.8 - 13} 0Z`, '#ffffff', { so: .3 }); };
  const tub = (k, x, y) => { k.rect(x - 6, y - 15, 12, 15, 2.6, k.lh('#a9745a', '#d7a684', '#a9745a'), { sw: 1 }); k.line(`M${x - 6} ${y - 11}h12M${x - 6} ${y - 4}h12`, '#7d6a62', 1.1); k.ell(x, y - 15, 6, 2, k.winter ? '#ffffff' : '#a9dcec', { sw: 1 }); };
  const pipe = (k, x, y0, y1) => { k.line(`M${x} ${y0}V${y1}`, '#7f8cab', 3.4); k.line(`M${x} ${y0}V${y1}`, '#c6cee2', 1.8); };
  A.YARD = { wash, veg, ivy, logs, tub, pipe };
  function back(k, s, L) {
    k.base(2, 2, k.winter ? '#f8fbff' : L > 2 ? '#e6efcf' : '#e2ecc6');
    if (L === 1) {
      k.wall(-27, -52, 54, 38, 5, '#ecd2b3'); k.line('M-25 -44H25M-25 -36H25M-25 -28H25M-25 -20H25', '#c0946e', 1, { so: .5 }); k.rect(-19, -84, 8, 16, 1.5, '#d9a88c', { sw: 1 });
      k.gable(-29, -82, 58, 30, s.roof, '#f0dabb'); k.win(-5, -66, 10, 10, { r: 5, mull: 'none', frame: '#9a7150' }); k.win(-15, -43, 17, 15, { frame: '#9a7150', r: 3 }); k.rect(-17, -28, 21, 3.4, 1.4, '#c98a5c', { sw: .9 });
      logs(k, 7, -13, 4); veg(k, -40, -7, 36); k.bush(-37, -18, 14, 13); k.bush(38, -9, 17, 14); if (!k.winter) k.flowers(2, -6, 24, s.fl);
    } else if (L === 2) {
      k.wall(-37, -62, 74, 50, 6, A.mix(s.wall, '#e9dbd6', .35)); k.rect(17, -108, 10, 18, 2, '#e3b9a2', { sw: 1 }); k.rect(15, -110, 14, 5, 2, '#fffdfa', { sw: 1 }); k.roof(-41, -96, 82, 36, s.roof);
      k.win(-27, -50, 18, 18, { frame: s.trim, r: 4 }); k.win(7, -50, 18, 18, { frame: s.trim, r: 4, dark: k.v % 2 }); flowersBox(k, -28, -30, 20, s); pipe(k, 33, -60, -14); ivy(k, -34, -13, 15, 44);
      veg(k, 6, -5, 33); wash(k, -32, 6, -30, [s.cloth, '#fffaf4', A.light(s.roof, .45), '#ffe3b0']); k.bush(41, -10, 13, 17); if (!k.winter) k.flowers(-40, -6, 22, s.fl);
    } else if (L === 3) {
      const w = A.mix(s.wall, '#e9dbd6', .35); k.wall(-37, -60, 74, 48, 5, w); k.wall(-34, -98, 68, 38, 5, w); k.rect(-26, -140, 9, 17, 2, '#e3b9a2', { sw: 1 }); k.rect(-28, -142, 13, 5, 2, '#fffdfa', { sw: 1 }); k.roof(-39, -128, 78, 32, s.roof); k.band(-40, -64, 80, 6);
      k.win(-27, -91, 15, 16, { frame: s.trim, r: 4, dark: k.v % 2 }); k.door(5, -66, 14, 26, s.trim); k.win(17, -90, 12, 14, { frame: s.trim, r: 4 }); wash(k, -9, 28, -84, ['#fffaf4', s.cloth, A.light(s.roof, .45)], -66); rail(k, -12, -74, 44); flowersBox(k, -29, -72, 17, s);
      pipe(k, 34, -96, -14); ivy(k, -34, -13, 15, 56); k.win(-23, -50, 17, 18, { frame: s.trim, r: 4, warm: 1 }); k.win(5, -50, 17, 18, { frame: s.trim, r: 4 }); k.rect(-25, -31, 21, 3.6, 1.5, '#fffdfa', { sw: .9 }); k.rect(3, -31, 21, 3.6, 1.5, '#fffdfa', { sw: .9 });
      tub(k, 29, -13); veg(k, -22, -4, 40); k.bush(-40, -8, 17, 17); k.bush(41, -8, 13, 22); if (!k.winter) k.flowers(20, -5, 20, s.fl);
    } else {
      const F = L === 4 ? 3 : 4, fh = 34, w0 = 78, base = A.mix(s.wall, '#e9dbd6', .35), cs = [s.cloth, '#fffaf4', A.light(s.roof, .45), '#ffe3b0', '#f7c9d2']; k.wall(-39, -56, 78, 44, 5, base);
      for (let i = 0; i < F; i++) {
        const y = -56 - fh * (i + 1), w = w0 - 5 - i * 2, sd = (i + k.v) % 2; k.wall(-w / 2, y, w, fh, 4, i % 2 ? A.mix(base, '#efdce2', .5) : base); const bx = sd ? 2 : -32;
        k.win(sd ? -29 : 14, y + 7, 14, 15, { frame: s.trim, r: 4, dark: (i + k.v) % 3 === 1 }); k.door(bx + 8, y + fh - 3, 12, 25, s.trim, { square: 1 }); wash(k, bx + 14, bx + 31, y + 9, [cs[(i + k.v) % 5], cs[(i * 2 + 1) % 5]], y + 30); rail(k, bx - 1, y + 22, 34); if (i % 2) k.pot(bx + 3, y + 31, '#d08a62', s.fl); k.band(-w / 2 - 3, y + fh - 3, w + 6, 6);
      }
      const ty = -56 - fh * F; pipe(k, 37, ty + 6, -14);
      if (L === 4) { k.rect(18, ty - 38, 10, 18, 2, '#e3b9a2', { sw: 1 }); k.rect(16, ty - 40, 14, 5, 2, '#fffdfa', { sw: 1 }); k.roof(-38, ty - 26, 76, 28, s.roof); k.win(-22, ty - 19, 14, 11, { r: 5, mull: 'v', frame: '#fffdfa' }); }
      else {
        k.band(-39, ty - 4, 78, 8); k.wall(-20, ty - 26, 40, 24, 5, base); k.win(-14, ty - 20, 28, 13, { frame: s.trim, mull: 'v', warm: 1 }); k.dome(0, ty - 25, 24, 22, s.roof); k.band(-25, ty - 28, 50, 6); k.line(`M0 ${ty - 46}V${ty - 58}`, '#d9a562', 1.8); k.path(`M0 ${ty - 66}l2 5.6 5.6 2 -5.6 2 -2 5.6 -2 -5.6 -5.6 -2 5.6 -2Z`, k.lit('#ffd06a', '#ffe9a0'), { s: '#b98443', sw: 1 });
        k.line(`M24 ${ty - 4}v-9M34 ${ty - 4}v-9`, '#8a7a72', 1.6); k.rect(22, ty - 28, 14, 16, 3, k.lh('#a9745a', '#d7a684', '#a9745a'), { sw: 1 }); k.path(`M20.6 ${ty - 27}L29 ${ty - 34}L37.4 ${ty - 27}Z`, s.trim, { sw: 1 }); k.bush(-30, ty - 2, 18, 19); if (!k.winter) k.flowers(-39, ty - 6, 18, s.fl);
      }
      ivy(k, -36, -13, 15, 62); k.win(-24, -46, 17, 18, { frame: s.trim, r: 4, warm: 1 }); k.win(-2, -46, 17, 18, { frame: s.trim, r: 4, dark: k.v % 2 }); k.rect(-26, -27, 43, 3.6, 1.5, '#fffdfa', { sw: .9 }); k.rect(20, -40, 14, 27, 2, '#8c93ab', { s: '#5a6484', sw: 1.2, so: .8 }); k.line('M23 -34h8M23 -30h8', '#dfe4f0', 1.1);
      tub(k, 27, -10); veg(k, -26, -4, 42); k.bush(-41, -8, 15, 19); k.bush(42, -8, 13, 24); if (!k.winter) k.flowers(20, -4, 20, s.fl);
    }
  }

  const FLAT = -122, flat = (k, s, w) => {
    k.wall(-15, FLAT - 22, 26, 20, 3, w); k.rect(-18, FLAT - 25, 32, 5, 2.4, s.roof, { sw: 1.1 }); k.band(-42, FLAT - 5, 84, 8, s.roof); k.rect(-40, FLAT - 9.5, 80, 5, 2, k.winter ? '#ffffff' : '#fffdfa', { sw: 1 });
  };
  function low(k, s) {
    const fh = 32; k.base(2, 2, k.winter ? '#f8fbff' : '#eef3dc'); flat(k, s, s.wall); k.line(`M-32 ${FLAT - 9}v-9M-21 ${FLAT - 9}v-9`, '#8a7a72', 1.5); k.rect(-34, FLAT - 31, 15, 15, 3, k.lh('#a9745a', '#d7a684', '#a9745a'), { sw: 1 }); k.path(`M-35.6 ${FLAT - 30}L-26.5 ${FLAT - 37}L-17.4 ${FLAT - 30}Z`, s.trim, { sw: 1 }); k.door(-2, FLAT - 6, 10, 14, s.trim, { square: 1, glass: false });
    k.bush(26, FLAT - 9, 19, 12); if (!k.winter) k.flowers(17, FLAT - 13, 18, s.fl);
    k.wall(-39, -56, 78, 44, 4, s.wall); const aw = [s.cloth, A.light(s.roof, .25), A.light(s.trim, .35), s.door];
    for (let i = 0; i < 2; i++) {
      const y = -56 - fh * (i + 1); k.wall(-38, y, 76, fh, 3, i ? s.wall : A.mix(s.wall, '#f3e3ea', .5));
      for (const u of [0, 1]) {
        const x = u ? 3 : -35, n = i * 2 + u, c = aw[(n + k.v) % 4]; k.win(x + 3, y + 8, 11, 21, { frame: s.trim, r: 2.6, warm: (n + k.v) % 3 === 0, dark: (n + k.v) % 3 === 1 }); k.win(x + 17, y + 8, 12, 12, { frame: s.trim, r: 2.6, warm: (n + k.v) % 3 === 2 }); k.awning(x + 1, y + 5, 30, 6, c, 5);
        if ((n + k.v) % 2) flowersBox(k, x + 16, y + 22, 14, s); else { k.rect(x + 18, y + 17, 5, 7, 1, s.cloth, { sw: .8 }); k.rect(x + 24, y + 17, 5, 8, 1, '#fffaf4', { sw: .8 }); } rail(k, x, y + 20.5, 32);
      } k.band(-41, y + fh - 3, 82, 6);
    }

    k.win(-34, -44, 17, 20, { frame: s.trim, r: 4, warm: 1 }); k.rect(-14, -50, 28, 38, 3, '#fffdfa', { sw: 1.1 }); k.door(-6, -12, 12, 30, s.door, { square: 1 }); k.door(6, -12, 12, 30, s.door, { square: 1 }); k.awning(-17, -50, 34, 8, s.roof, 6); k.steps(0, -11, 28);
    for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) { k.rect(17.5 + c * 6.4, -41 + r * 8.6, 5.6, 7.4, 1.2, [s.cloth, A.light(s.trim, .3), '#fff1c4', A.light(s.roof, .3), '#f7c9d2', '#cfe6da'][(r * 3 + c + k.v) % 6], { s: '#5a6484', sw: .9, so: .8 }); k.line(`M${19 + c * 6.4} ${-38.4 + r * 8.6}h2.6`, '#5a6484', .9); }
    k.lantern(-17.5, -34, .7); k.bush(-29, -9, 24, 13); k.bush(29, -9, 24, 12); if (!k.winter) { k.flowers(-38, -12, 18, s.fl); k.flowers(20, -12, 18, s.fl); }
  }
  function lowBack(k, s) {
    const fh = 32, w = A.mix(s.wall, '#e9dbd6', .35), cs = [s.cloth, '#fffaf4', A.light(s.roof, .45), '#ffe3b0', '#f7c9d2']; k.base(2, 2, k.winter ? '#f8fbff' : '#e6efcf'); flat(k, s, w); k.line(`M32 ${FLAT - 9}v-9M21 ${FLAT - 9}v-9`, '#8a7a72', 1.5); k.rect(19, FLAT - 31, 15, 15, 3, k.lh('#a9745a', '#d7a684', '#a9745a'), { sw: 1 }); k.path(`M17.4 ${FLAT - 30}L26.5 ${FLAT - 37}L35.6 ${FLAT - 30}Z`, s.trim, { sw: 1 }); k.win(-7, FLAT - 17, 11, 9, { frame: s.trim, r: 2, mull: 'v' });
    k.wall(-39, -56, 78, 44, 4, w);
    for (let i = 0; i < 2; i++) {
      const y = -56 - fh * (i + 1); k.wall(-38, y, 76, fh, 3, i ? w : A.mix(w, '#efdce2', .5));
      for (const u of [0, 1]) { const x = u ? 5 : -33, n = i * 2 + u; k.door(x + 6, y + fh - 3, 10, 22, s.trim, { square: 1 }); k.win(x + 15, y + 7, 12, 11, { frame: s.trim, r: 2.6, dark: (n + k.v) % 2 }); wash(k, x + 13, x + 28, y + 8, [cs[(n + k.v) % 5], cs[(n * 2 + 1 + k.v) % 5]], y + 27); rail(k, x - 1, y + 20.5, 31); } k.band(-41, y + fh - 3, 82, 6);
    }
    pipe(k, 0, FLAT + 4, -14); k.win(-34, -44, 15, 13, { frame: s.trim, r: 3, warm: 1 }); k.win(19, -44, 15, 13, { frame: s.trim, r: 3, dark: k.v % 2 }); k.door(-10, -12, 13, 28, s.trim, { square: 1, glass: false }); k.rect(-19, -44, 18, 4, 1.6, s.roof, { sw: 1 }); k.steps(-10, -11, 17);
    for (const [x, c] of [[12, '#9fb0c9'], [22, '#a8c3ae']]) { k.rect(x - 4, -25, 9, 14, 1.8, c, { s: '#5a6484', sw: 1, so: .8 }); k.rect(x - 5, -27.6, 11, 3.6, 1.6, A.light(c, .3), { s: '#5a6484', sw: 1, so: .8 }); } veg(k, -40, -3, 24); k.bush(39, -8, 15, 16); if (!k.winter) k.flowers(4, -4, 24, s.fl);
  }
  A.def('home', {
    w: 2, h: 2, boxOf: o => [-58, -(80 + TOP[o.lv || 1]), 116, 80 + TOP[o.lv || 1] + 12],
    draw(k) {
      const s = SKIN[k.v % 4], L = k.lv; if (k.stage) return back(k, s, L); k.base(2, 2, k.winter ? '#f8fbff' : L > 2 ? '#eef3dc' : '#e9f0d2');
      if (L === 1) {
        k.wall(-27, -52, 54, 38, 5, '#f3dcc0'); k.line('M-25 -44H25M-25 -36H25M-25 -28H25M-25 -20H25', '#c79d78', 1, { so: .5 });
        k.gable(-29, -82, 58, 30, s.roof, '#f6e3ca'); k.win(-6, -67, 12, 11, { r: 6, mull: 'v', frame: '#9a7150' });
        k.door(-9, -13, 15, 27, s.door); k.win(6, -41, 16, 15, { frame: '#9a7150' }); k.steps(-9, -12, 18);
        k.rect(20, -84, 7, 14, 1.5, '#d9a88c', { sw: 1 }); k.bush(-31, -10, 18, 12); k.bush(29, -9, 20, 13); if (!k.winter) k.flowers(20, -13, 16, s.fl);
        k.line('M31 -40V-14M46 -40V-14M31 -38Q38 -34 46 -38', '#a08a78', 1.2); k.rect(33, -36, 5, 8, 1, s.cloth, { sw: .8 }); k.rect(40, -36, 4, 7, 1, '#fffaf4', { sw: .8 });
      } else if (L === 2) {
        k.wall(-37, -62, 74, 50, 6, s.wall); k.roof(-41, -96, 82, 36, s.roof);
        k.path('M-17 -58Q0 -86 17 -58V-12H-17Z', s.wall); k.path('M-20 -55Q0 -92 20 -55', 'none', { s: s.trim, sw: 4.6, so: 1 });
        k.door(0, -12, 17, 31, s.door); k.win(-33, -48, 14, 20, { frame: s.trim, r: 5 }); k.win(19, -48, 14, 20, { frame: s.trim, r: 5 });
        flowersBox(k, -35, -25, 18, s); flowersBox(k, 17, -25, 18, s); k.steps(0, -11, 21); k.bush(-38, -8, 17, 14); k.bush(39, -8, 16, 13); k.lantern(-13, -36, .8); k.lantern(13, -36, .8);
      } else if (L === 3) {
        k.wall(-37, -60, 74, 48, 5, s.wall); k.wall(-34, -98, 68, 38, 5, s.wall); k.roof(-39, -128, 78, 32, s.roof); k.band(-40, -64, 80, 6);
        k.rect(18, -140, 9, 17, 2, '#e3b9a2', { sw: 1 }); k.rect(16, -142, 13, 5, 2, '#fffdfa', { sw: 1 });
        for (const x of [-28, -7, 14]) k.win(x, -91, 14, 17, { frame: s.trim, r: 4, dark: x === -7 && k.v % 2 });
        rail(k, -31, -74, 62); flowersBox(k, -29, -72, 17, s); flowersBox(k, 13, -72, 17, s);
        k.win(-32, -51, 19, 26, { frame: s.trim, r: 7, warm: 1 }); k.win(13, -51, 19, 26, { frame: s.trim, r: 7 }); k.door(0, -12, 18, 34, s.door); k.steps(0, -11, 22);
        k.bush(-28, -9, 26, 15); k.bush(28, -9, 26, 15); if (!k.winter) { k.flowers(-38, -13, 20, s.fl); k.flowers(18, -13, 20, s.fl); } k.bush(-42, -12, 11, 26); k.bush(42, -12, 11, 26);
      } else {
        const F = L === 4 ? 3 : 4, fh = 34, w0 = 78; k.wall(-39, -56, 78, 44, 5, s.wall);
        for (let i = 0; i < F; i++) { const y = -56 - fh * (i + 1), w = w0 - 5 - i * 2; k.wall(-w / 2, y, w, fh, 4, i % 2 ? A.mix(s.wall, '#f3e3ea', .5) : s.wall); for (let j = 0; j < 3; j++) { const x = -29 + j * 22; k.win(x, y + 6, 15, 17, { frame: s.trim, r: 4, dark: (i * 3 + j + k.v) % 4 === 1 }); } rail(k, -w / 2 + 4, y + 22, w - 8); if ((i + k.v) % 2 === 0) flowersBox(k, -30, y + 25, 16, s); else flowersBox(k, 14, y + 25, 16, s); k.band(-w / 2 - 3, y + fh - 3, w + 6, 6); }
        const ty = -56 - fh * F;
        if (L === 4) { k.roof(-38, ty - 26, 76, 28, s.roof); k.gable(-13, ty - 30, 26, 18, s.trim, s.wall); k.win(-4.5, ty - 21, 9, 9, { r: 5, mull: 'none', frame: s.trim }); }
        else {
          k.band(-39, ty - 4, 78, 8); k.wall(-20, ty - 26, 40, 24, 5, s.wall); k.win(-15, ty - 21, 12, 17, { frame: s.trim, warm: 1 }); k.win(3, ty - 21, 12, 17, { frame: s.trim, warm: 1 });
          k.dome(0, ty - 25, 24, 22, s.roof); k.band(-25, ty - 28, 50, 6); k.line(`M0 ${ty - 46}V${ty - 58}`, '#d9a562', 1.8); k.path(`M0 ${ty - 66}l2 5.6 5.6 2 -5.6 2 -2 5.6 -2 -5.6 -5.6 -2 5.6 -2Z`, k.lit('#ffd06a', '#ffe9a0'), { s: '#b98443', sw: 1 });
          k.bush(-30, ty - 2, 18, 17); k.bush(30, ty - 2, 18, 15); if (!k.winter) { k.flowers(-38, ty - 6, 16, s.fl); k.flowers(22, ty - 6, 16, s.fl); }
        }
        k.win(-34, -46, 20, 25, { frame: s.trim, r: 7, warm: 1 }); k.win(14, -46, 20, 25, { frame: s.trim, r: 7, warm: 1 });
        k.path('M-14 -52Q0 -66 14 -52V-12H-14Z', '#fffdfa'); k.door(0, -12, 19, 34, s.trim); k.sign(0, -57, 6.5, q => q.path('M0 -9l2.6 6.4 6.4 2.6 -6.4 2.6 -2.6 6.4 -2.6 -6.4 -6.4 -2.6 6.4 -2.6Z', '#f0b553', { s: 0 })); k.steps(0, -11, 24);
        k.bush(-28, -9, 26, 14); k.bush(28, -9, 26, 14); if (!k.winter) { k.flowers(-38, -12, 20, s.fl); k.flowers(18, -12, 20, s.fl); } k.bush(-43, -12, 12, 30); k.bush(43, -12, 12, 30); k.lantern(-14, -36, .8); k.lantern(14, -36, .8);
      }
    }
  });
  A.HOME_SKINS = SKIN;
  A.def('apt', { w: 2, h: 2, boxOf: o => [-58, -(80 + TOP[o.lv || 3]), 116, 80 + TOP[o.lv || 3] + 12], draw: k => { if (k.lv > 3) return A.defs.home.draw(k); const s = SKIN[k.v % 4]; k.stage ? lowBack(k, s) : low(k, s); } });
})(window.SKY);
;

(function (S) {
  'use strict';
  const A = S.ART, INK = A.INK, WOOD = '#8a6a50';
  const n1 = n => Math.round(n * 10) / 10;

  const rnd = i => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };

  const sym = (k, fn) => { const id = 's' + (k.n++), keep = k.out; k.out = []; fn(k); k.df.push(`<g id="${id}">${k.out.join('')}</g>`); k.out = keep; return id; };
  const put = (k, id, x, y, t) => k.raw(t ? `<use href="#${id}" transform="translate(${n1(x)} ${n1(y)}) ${t}"/>` : `<use href="#${id}" x="${n1(x)}" y="${n1(y)}"/>`);

  const glow = (k, x, y, r, c, o) => { if (!k.night) return; const id = 'h' + (k.n++), q = k.lit(c, c); k.df.push(`<radialGradient id="${id}"><stop stop-color="${q}" stop-opacity="${o || .6}"/><stop offset="1" stop-color="${q}" stop-opacity="0"/></radialGradient>`); k.ell(x, y, r, r, `url(#${id})`, { s: 0 }); };
  const STAR = r => { let d = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .5 : r; d += (i ? 'L' : 'M') + n1(Math.cos(a) * q) + ' ' + n1(Math.sin(a) * q); } return d + 'Z'; };
  const SPARK = r => `M0 ${-r}L${n1(r * .28)} ${n1(-r * .28)}L${r} 0L${n1(r * .28)} ${n1(r * .28)}L0 ${r}L${n1(-r * .28)} ${n1(r * .28)}L${-r} 0L${n1(-r * .28)} ${n1(-r * .28)}Z`;

  const grass = k => k.winter ? k.lg('#ffffff', '#eaf1fa') : k.season === 2 ? k.lg('#ece6ae', '#d6cd8e') : k.season === 1 ? k.lg('#d3e9a4', '#b9d98d') : k.lg('#deefb2', '#c5e098');

  function plot(k, w, h, top) {
    const W = w * 48 - 6, H = h * 40 - 6; k.rect(-W / 2 + 2, -H + 4, W, H, 13, '#5b5f95', { s: 0, o: .15 });
    k.rect(-W / 2, -H - 1, W, H, 13, k.lh('#a87f62', '#d0a680', '#ad8366')); k.rect(-W / 2, -H - 6, W, H, 13, top || grass(k), { s: '#6f7f5c', so: .5 });
  }

  const POST = (x, y, h) => `M${n1(x - 1.8)} ${n1(y)}v${-h}q1.8 -2.4 3.6 0v${h}Z`;
  function fenceH(k, x0, x1, y, h) {
    h = h || 9; const n = Math.max(1, Math.round((x1 - x0) / 13)); let p = ''; for (let i = 0; i <= n; i++) p += POST(x0 + (x1 - x0) * i / n, y, h);
    const r = `M${x0} ${y - h * .72}H${x1}M${x0} ${y - h * .3}H${x1}`; k.line(r, WOOD, 3, { so: .75 }); k.line(r, '#ecd0a8', 1.6); k.path(p, k.winter ? '#fbf3ea' : '#f0d8b4', { s: WOOD, sw: 1, so: .8 });
  }
  function fenceV(k, x, y0, y1, h) {
    h = h || 9; const n = Math.max(1, Math.round((y1 - y0) / 17)); let p = ''; for (let i = 0; i <= n; i++) p += POST(x, y0 + (y1 - y0) * i / n, h);
    const r = `M${x} ${y0 - h * .55}V${y1 - h * .55}`; k.line(r, WOOD, 3.4, { so: .75 }); k.line(r, '#ecd0a8', 2); k.path(p, k.winter ? '#fbf3ea' : '#f0d8b4', { s: WOOD, sw: 1, so: .8 });
  }

  function bed(k, x, y, w, h, n) {
    const W = k.winter, ys = []; for (let i = 0; i < n; i++) ys.push(n1(y + h * (i + .56) / n));
    k.rect(x, y, w, h, 6, W ? '#dfe3f0' : '#b1825f', { s: '#7c5a45', so: .55 });
    const d = ys.map(v => `M${x + 5} ${v}H${x + w - 5}`).join('');
    k.line(d, W ? '#a99aa6' : '#8d6349', 7, { t: 'translate(0 1.6)' }); k.line(d, W ? '#fbfdff' : '#cf9f78', 5.6); if (!W) k.line(d, '#e6bf98', 1.4, { t: 'translate(0 -1.4)', dash: '7 5' }); return ys;
  }

  const sprouts = (k, x0, x1, y, step, s, c) => { let d = ''; for (let x = x0, i = 0; x <= x1; x += step, i++) d += `M${n1(x)} ${y}q${n1(-.4 * s)} ${n1(-3.6 * s)} ${n1(-3 * s)} ${n1(-4.8 * s)}M${n1(x)} ${y}q${n1(.4 * s)} ${n1(-4 * s)} ${n1(2.8 * s)} ${n1(-5.8 * s)}`; k.line(d, '#4a7d55', 3.2, { so: .7 }); k.line(d, c || '#b4e080', 1.9); };

  const snowRow = (k, x0, x1, y) => { let d = `M${x0} ${y + 2}`; for (let x = x0, i = 0; x < x1 - 1; x += 9, i++) { const e = Math.min(x + 9, x1); d += `Q${n1((x + e) / 2)} ${n1(y - 6 - (i % 2) * 2)} ${n1(e)} ${n1(y - 1.6)}`; } k.path(d + `L${x1} ${y + 2}Z`, '#ffffff', { s: '#8fa3c6', sw: .9, so: .45 }); };
  const blades = (k, x0, x1, y, h, step, fill, stroke, seed) => { let d = `M${x0} ${y}`, i = 0; step = (x1 - x0) / Math.round((x1 - x0) / step); for (let x = x0; x < x1 - .1; x += step, i++) { const q = h * (.78 + rnd(i + seed * 17) * .34); d += `L${n1(x + step * .5 + (rnd(i * 3 + seed) - .5) * 1.6)} ${n1(y - q)}L${n1(x + step)} ${n1(y - h * .38)}`; } k.path(d + `L${x1} ${y}Z`, fill, { s: stroke, sw: 1, so: .6 }); };

  const crate = (k, x, y, w, h, c, o) => { c = c || '#d6a872'; const q = o && o.lit ? v => k.lit(v, v) : v => v; k.rect(x, y - h, w, h, 2, k.lg(q(A.light(c, .2)), q(A.dark(c, .06))), { s: '#7d5a40', so: .8 }); k.line(`M${x + 1} ${n1(y - h * .7)}H${x + w - 1}M${x + 1} ${n1(y - h * .3)}H${x + w - 1}`, '#7d5a40', 1, { so: .4 }); k.line(`M${x + 2.5} ${y - h + 1}V${y - 1}M${x + w - 2.5} ${y - h + 1}V${y - 1}`, q(A.light(c, .35)), 1.6); };
  const sack = (k, x, y, s) => k.path(`M${n1(x - 5 * s)} ${y}q${-2 * s} ${-7 * s} ${3 * s} ${-9 * s}l${-1 * s} ${-3 * s}h${6 * s}l${-1 * s} ${3 * s}q${5 * s} ${2 * s} ${3 * s} ${9 * s}Z`, k.lg('#f8e8c8', '#dcbc8c'), { s: '#8f6f52', sw: 1 });
  const barrel = (k, x, y) => { k.rect(x - 5, y - 13, 10, 13, 3.4, k.lh('#a8744f', '#dba677', '#a8744f'), { s: '#6f4c38', sw: 1 }); k.line(`M${x - 5} ${y - 9.5}h10M${x - 5} ${y - 3.5}h10`, '#7a87a0', 1.4); };


  A.def('wheat', {
    w: 3, h: 3, top: 28,
    draw(k) {
      plot(k, 3, 3); const g = k.stage, W = k.winter, tint = c => W ? A.mix(c, '#ffffff', .38) : c;
      fenceH(k, -64, 64, -111, 7); fenceV(k, 65, -104, -16, 7); fenceV(k, -65, -52, -16, 7);
      const green = k.lg(tint('#b5d985'), tint('#6fa45f')), gold = k.lg(tint('#f9d06c'), tint('#d79a44')), ear = k.lg('#ffeaa0', tint('#edaf44'));
      [[-6, -104, 65, 44, 4], [-59, -55, 56, 44, 4], [3, -55, 56, 44, 4]].forEach(([x, y, w, h, n], b) => bed(k, x, y, w, h, n).forEach((v, r) => {
        const s = b * 5 + r, x0 = x + 5, x1 = x + w - 5;
        if (g === 1) sprouts(k, x0 + 3, x1 - 2, v, 10, W ? .8 : 1);
        else if (g === 2) blades(k, x0 - 2, x1 + 1, v + 1.6, W ? 9.5 : 12, 4.4, green, '#3f6f4c', s);
        else if (g >= 3) {
          blades(k, x0 - 2, x1 + 1, v + 1.6, 11, 4.4, gold, '#8f5f2c', s); let d = '', i = 0;
          const es = (x1 - x0) / Math.round((x1 - x0) / 5.3); for (let q = x0; q <= x1 + .1; q += es, i++) { const t = n1(v - 6 - rnd(s * 9 + i) * 2.6); d += `M${n1(q)} ${t}c-3 -2.4 -2.6 -6.4 .6 -8.6c2.8 2.8 2.6 6.4 -.6 8.6Z`; } k.path(d, ear, { s: '#a06c2c', sw: .9, so: .75 });
        }
        if (W && g) snowRow(k, x0 - 3, x1 + 2, v + 1.4);
      }));
      if (g === 0 && !W) { k.line('M44 -58L54 -78', '#a9735a', 2.2); k.path('M50 -77l8 2.4 -1 3.4 -7.6 -3Z', '#aab4c8', { sw: 1 }); }

      k.ell(-37, -62, 25, 5, '#5b5f95', { s: 0, o: .16 }); k.path('M-54 -62L-49 -106H-25L-20 -62Z', k.lh('#e9d5cd', '#fff6ea', '#fff6ea', '#dcc6c4')); k.line('M-52 -76H-22', '#d9a58c', 2.4);
      k.dome(-37, -104, 15, 18, '#cf8372'); k.band(-54, -107, 34, 5); k.door(-37, -62, 13, 21, '#b9744f'); k.win(-42, -98, 10, 10, { r: 5, mull: 'none', frame: '#a9735a' });
      k.g('translate(-37 -112) rotate(18)', q => { for (let a = 0; a < 4; a++) q.g(`rotate(${a * 90})`, z => { z.line('M0 0V-26', '#8f6248', 2); z.rect(.6, -26, 7.4, 19, 1.6, '#fffaf0', { s: '#8f6248', sw: 1.1, so: .9 }); z.line('M4.3 -25V-8M1 -19.6H7.6M1 -13.4H7.6', '#c99f84', .9); }); q.ell(0, 0, 3.4, 3.4, '#f0b553', { s: '#8f6248', sw: 1.2, so: 1 }); });
      sack(k, -57, -60, .8); sack(k, -16, -61, .9); k.bush(-61, -77, 9, 14);
    }
  });


  const CROWN = 'M-15 -16a10 10 0 0 1 -5 -15a11 11 0 0 1 13 -15a12 12 0 0 1 18 1a11 11 0 0 1 10 15a10 10 0 0 1 -6 14a11 11 0 0 1 -15 4a11 11 0 0 1 -15 -4Z';
  A.def('orchard', {
    w: 3, h: 3, top: 14,
    draw(k) {
      plot(k, 3, 3); const g = k.stage, W = k.winter;
      if (!W) k.line('M-62 -92H62M-62 -44H62', '#ffffff', 10, { so: .22 });
      fenceH(k, -64, 64, -110, 7); fenceV(k, 65, -100, -16, 7); fenceV(k, -65, -100, -16, 7);
      const petal = sym(k, q => { let d = ''; for (let a = 0; a < 5; a++) { const t = a * 1.2566 - 1.57; d += `M${n1(Math.cos(t) * 2)} ${n1(Math.sin(t) * 2)}m-1.8 0a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0 -3.6 0`; } q.path(d, '#ffffff', { s: '#d9899c', sw: .5, so: .7 }); q.ell(0, 0, 1.2, 1.2, '#f2a94f', { s: 0 }); });
      const fruit = [['#ffb27c', '#ea6a4c'], ['#ffd084', '#f08f3c']].map(c => sym(k, q => { q.ell(0, 0, 3.7, 3.5, q.rg(c[0], c[1], A.dark(c[1], .15)), { s: '#96442f', sw: .9, so: .8 }); q.line('M0 -3.2q.6 -2 2.4 -2.4', '#5d8a55', 1.3); }));
      const tree = sym(k, q => {
        q.ell(0, 0, 15, 5, W ? '#d5dbea' : '#b88f6b', { s: 0, o: .55 }); q.path('M-3.4 0C-2.6 -8 -3 -14 -7 -20H7C3 -14 2.6 -8 3.8 0Q0 2 -3.4 0Z', q.lh('#a8795c', '#c79874', '#94674f'), { s: '#6b4a3c', sw: 1.1, so: .7 });
        q.path(CROWN, g === 1 && !W ? q.rg('#fff6f3', '#f8cdd6', '#cf9bb0') : q.leaf(), { s: g === 1 && !W ? '#9a5f7a' : '#385947', so: .55 });
        q.line('M-13 -26q3 5 8 3M2 -40q6 -1 7 4M4 -20q6 1 8 -4M-9 -38q1 -4 5 -4', W ? '#ffffff' : g === 1 ? '#ffffff' : '#eef6c0', 1.5, { so: .65 });
      });
      const SP = [[-12, -30], [-3, -39], [9, -37], [2, -27], [14, -26], [-7, -20], [7, -17]];
      const one = (x, y, i) => {
        put(k, tree, x, y); const t = SP.map(p => [x + p[0] * (i % 2 ? -1 : 1), y + p[1]]);
        if (g === 1) t.forEach((p, j) => (!W || j % 2) && put(k, petal, p[0], p[1])); if (g >= 2) t.forEach((p, j) => (!W || j % 2 === 0) && put(k, fruit[(j + i) % 2], p[0], p[1]));
      };
      [-44, 0, 44].forEach((x, i) => one(x, -66, i)); [-44, 0, 44].forEach((x, i) => one(x, -19, i + 1));
      k.line('M-22 -56V-80', '#8a6a50', 2.6); k.lantern(-22, -82, 1.1); glow(k, -22, -82, 26, '#ffd57a'); k.line('M22 -56V-80', '#8a6a50', 2.6); k.lantern(22, -82, 1.1); glow(k, 22, -82, 26, '#ffd57a');

      k.line('M15 -12L29 -50M23 -10L36 -48', '#7d5a40', 3.6); k.line('M15 -12L29 -50M23 -10L36 -48', '#e2b98a', 2); k.line('M17.4 -18l7.8 1.8M20.2 -25.6l7.6 1.8M23 -33.2l7.4 1.8M25.8 -40.8l7.2 1.8', '#c48f62', 2);
      if (g >= 2) for (const [x, y] of [[-26, -21], [-20, -22], [-23, -24.5]]) put(k, fruit[x % 2 ? 0 : 1], x, y);
      k.path('M-31 -20H-15L-17.4 -10H-28.6Z', k.lg('#e0ae74', '#b98050'), { s: '#7d5a40', sw: 1.1, so: .85 }); k.line('M-30.4 -16.6h14.8M-29.4 -13.2h12.8', '#f3d3a0', 1); k.line('M-30 -20Q-23 -33 -16 -20', '#a8744f', 1.6);
      if (!W) k.flowers(50, -11, 14, ['#ffffff', '#ffd98a']);
    }
  });

  A.def('teafield', {
    w: 3, h: 3, top: 22,
    draw(k) {
      plot(k, 3, 3); const g = Math.min(2, k.stage), W = k.winter, cx = 36, cy = -92;

      let d = '', tips = []; for (let r = 40; r < 160; r += 13.7) {
        let a0 = null, a1 = null; for (let a = 0; a <= 200; a += 1) { const t = a * Math.PI / 180, x = cx + r * Math.cos(t), y = cy + r * .8 * Math.sin(t); if (x > -60 && x < 60 && y < -15 && y > -103) { if (a0 === null) a0 = t; a1 = t; } }
        if (a0 === null || (a1 - a0) * r < 12) continue; const P = t => `${n1(cx + r * Math.cos(t))} ${n1(cy + r * .8 * Math.sin(t))}`; d += `M${P(a0)}A${r} ${n1(r * .8)} 0 0 1 ${P(a1)}`;
        const m = Math.max(1, Math.round((a1 - a0) * r / (g > 1 ? 11 : 15))); for (let i = 0; i < m; i++) { const t = a0 + (a1 - a0) * (i + .5) / m; tips.push([cx + r * Math.cos(t), cy + r * .8 * Math.sin(t)]); }
      }
      const w = [6, 8.4, 11][g]; k.line(d, W ? '#d3d9e8' : '#c39a70', 12, { so: .75 }); k.line(d, '#4c6f58', w, { t: 'translate(0 2.6)', so: .4 });
      const dash = `.1 ${n1(w * .62)}`; k.line(d, '#4b7a59', w + 2.4, { dash }); k.line(d, W ? '#a9c3b4' : ['#a5cc7c', '#86b96f', '#6ca866'][g], w, { dash }); const up = q => `translate(0 ${n1(-w * q)})`;
      k.line(d, W ? '#ffffff' : ['#b9da8c', '#9fcd7e', '#8bc272'][g], n1(w * .68), { t: up(.14) }); if (g && !W) { const tip = sym(k, q => { q.path('M0 1.6C-3.4 1.4 -4.8 -.8 -4.8 -3.2C-2 -3.2 -.4 -1.6 0 1.6C.4 -1.6 2 -3.2 4.8 -3.2C4.8 -.8 3.4 1.4 0 1.6ZM0 .6C-1.6 -1.6 -1.2 -4 0 -5.6C1.2 -4 1.6 -1.6 0 .6Z', g > 1 ? '#e4f5a4' : '#cdeb98', { s: '#4b7a59', sw: .8, so: .7 }); }); tips.sort((a, b) => a[1] - b[1]).forEach(p => put(k, tip, p[0], p[1] - w * .2, g > 1 ? '' : 'scale(.8)')); } else if (!W) k.line(d, '#dcefab', 1.6, { dash: '.1 7', t: up(.2) });
      fenceH(k, -64, 8, -110, 7);

      k.ell(cx, -78, 27, 9, '#5b5f95', { s: 0, o: .14 }); k.rect(cx - 24, -83, 48, 9, 3, '#e8c9a2', { s: '#8a6a50', so: .7 }); k.rect(cx - 17, -103, 34, 21, 2, k.lit('#fbeccb', '#ffcf7a'), { s: 0 });
      k.path(`M${cx - 6} -83v-8h12v8Z`, '#c08a62', { sw: 1 }); k.ell(cx, -94, 4, 3, '#fffdfa', { sw: 1 }); k.line(`M${cx + 4} -95q3 0 1.6 2.4`, INK, 1);
      for (const x of [-20, 16]) k.rect(cx + x, -105, 4, 24, 1.6, '#c07a5c', { s: '#7d4f40', sw: 1, so: .7 });
      k.path(`M${cx - 31} -103Q${cx - 14} -110 ${cx - 6} -124Q${cx} -130 ${cx + 6} -124Q${cx + 14} -110 ${cx + 31} -103Q${cx + 32} -99 ${cx + 27} -100H${cx - 27}Q${cx - 32} -99 ${cx - 31} -103Z`, k.lg('#a3c6ab', '#7ba58b', '#5d8570')); k.line(`M${cx - 3} -124Q${cx - 7} -110 ${cx - 14} -102M${cx + 3} -124Q${cx + 7} -110 ${cx + 14} -102`, '#cfe3d0', 1, { so: .7 });
      if (W) k.path(`M${cx - 22} -108Q${cx - 11} -114 ${cx - 5} -126Q${cx} -131 ${cx + 5} -126Q${cx + 11} -114 ${cx + 22} -108Q${cx + 14} -104 ${cx + 8} -109Q${cx} -104 ${cx - 8} -109Q${cx - 14} -104 ${cx - 22} -108Z`, '#ffffff', { so: .28 });
      k.ell(cx, -129, 3, 3, '#f0b553', { s: '#8f6248', sw: 1 }); k.lantern(cx - 22, -94, .9); k.lantern(cx + 22, -94, .9); glow(k, cx, -92, 26, '#ffd57a', .45);

      k.path('M-3 -88h12l-2 11h-8Z', k.lg('#dcae78', '#b88254'), { s: '#7d5a40', sw: 1 }); k.bush(3, -87, 13, 6);
    }
  });

  const BLOOM = ['#f58fab', '#ffd257', '#ffffff', '#b79be6', '#ff9a78'];
  A.def('flowerfarm', {
    w: 3, h: 2, top: 26,
    draw(k) {
      plot(k, 3, 2); const g = Math.min(2, k.stage), W = k.winter;
      fenceH(k, -18, 64, -73, 7); fenceV(k, 65, -64, -15, 7);
      const ys = bed(k, -16, -72, 76, 24, 2).map(y => [y, -11, 56]).concat(bed(k, -60, -45, 120, 35, 3).map(y => [y, -55, 56]));
      const fl = BLOOM.map(c => sym(k, q => { let d = ''; for (let a = 0; a < 5; a++) { const t = a * 1.2566 - 1.57; d += `M${n1(Math.cos(t) * 2.5)} ${n1(Math.sin(t) * 2.2)}m-2.2 0a2.2 2.1 0 1 0 4.4 0a2.2 2.1 0 1 0 -4.4 0`; } q.path(d, W ? A.mix(c, '#ffffff', .25) : c, { s: A.dark(c, .45), sw: .7, so: .55 }); q.ell(0, 0, 1.6, 1.5, c === '#ffd257' ? '#e0904a' : '#ffd76e', { s: 0 }); }));
      const bud = BLOOM.map(c => sym(k, q => { q.path('M-2 0C-3 -4 -1 -6 0 -6.6C1 -6 3 -4 2 0Q0 1.4 -2 0Z', c, { s: A.dark(c, .45), sw: .8, so: .6 }); }));
      const leaf = k.lg(W ? '#e4efe8' : '#b9dd8c', W ? '#9db8ab' : '#6da564');
      ys.forEach(([y, x0, x1], r) => {
        if (g === 0) { sprouts(k, x0 + 3, x1 - 1, y, 10.4, W ? .8 : .95); if (W) snowRow(k, x0 - 3, x1 + 3, y + 1.4); return; } blades(k, x0 - 3, x1 + 3, y + 1.5, g === 1 ? 7.5 : 8, 4.2, leaf, '#3f6f4c', r);
        const step = g === 1 ? 9.6 : 8.2; for (let x = x0 + 1, i = 0; x <= x1 + .5; x += step, i++) { if (W && i % 2) continue; g === 1 ? put(k, bud[r], x, y - 4 - (i % 2) * 1.6) : put(k, fl[r], x, y - 5.6 - (i % 2) * 2.4); }
        if (W) snowRow(k, x0 - 3, x1 + 3, y + 2);
      });

      k.ell(-41, -47, 22, 4, '#5b5f95', { s: 0, o: .16 }); k.wall(-57, -76, 32, 29, 4, '#f6e2c6'); k.line('M-55 -69H-27M-55 -61H-27M-55 -53H-27', '#c79d78', 1, { so: .5 }); k.gable(-60, -96, 38, 21, '#8f86bd', '#f9ead2');
      k.door(-47, -47, 12, 21, '#6f9a86'); k.win(-38, -68, 10, 10, { frame: '#9a7150' }); k.flower(-41, -81, 5, '#f58fab');
      k.line('M-24 -48L-19 -68', '#a9735a', 2); k.path('M-21.6 -67l5 1.4 -1 7 -4.4 -1.2Z', '#a9b4c9', { sw: 1 });
      k.path('M-62 -47v-8h9v8Z', '#8fb7c9', { sw: 1 }); k.line('M-62 -53l-4 -3M-53 -54q4 1 1 5', '#6f93a8', 1.6);
    }
  });


  const HERB = [['#8fbf7a', '#5f9468', '#b79be6'], ['#a9cf9a', '#6da58a', '#ffffff'], ['#b7cf7c', '#7d9f58', '#ffd257']];
  A.def('herbfarm', {
    w: 3, h: 2, top: 30,
    draw(k) {
      plot(k, 3, 2); const g = Math.min(2, k.stage), W = k.winter, tint = c => W ? A.mix(c, '#ffffff', .34) : c; fenceH(k, -4, 64, -74, 7); fenceV(k, 65, -66, -15, 7);

      const x0 = -62, x1 = -16, y0 = -46; k.ell(-39, y0 + 1, 27, 4.4, '#5b5f95', { s: 0, o: .16 }); for (const x of [x0 + 3, x1 - 3]) { k.line(`M${x} ${y0}V-88`, WOOD, 4.6); k.line(`M${x} ${y0}V-88`, '#e0b483', 2.6); } for (const y of [-86, -67]) { k.line(`M${x0} ${y}H${x1}`, WOOD, 4.6); k.line(`M${x0} ${y}H${x1}`, '#ecc594', 2.6); }
      k.path(`M${x0 - 5} -91L-39 -104L${x1 + 5} -91Q${x1 + 6} -88 ${x1 + 2} -88H${x0 - 2}Q${x0 - 6} -88 ${x0 - 5} -91Z`, k.lg('#8fb59c', '#6b957c'), { s: '#4f6f5c', sw: 1.2, so: .8 }); if (W) k.path(`M${x0 - 3} -93L-39 -107L${x1 + 3} -93Q-28 -92 -32 -96Q-39 -92 -46 -96Q-52 -92 ${x0 - 3} -93Z`, '#ffffff', { so: .3 });
      const hang = (x, y, c, f) => { k.path(`M${x} ${y}q-4 4 -4.4 10l2.4 -1.4l2 4l2 -4l2.4 1.4q-.4 -6 -4.4 -10Z`, tint(c), { s: '#41644f', sw: .9, so: .75 }); if (f) k.line(`M${x - 2.4} ${y + 8}h.01M${x + 2.4} ${y + 7.4}h.01M${x} ${y + 10}h.01`, f, 2.2); k.line(`M${x - 1.4} ${y + 1.6}h2.8`, '#c98a5c', 1.6); };
      [[-54, '#8fb878', '#c9a0e2'], [-44, '#c3b878'], [-34, '#6f9f78', '#ffffff'], [-24, '#a9c47c', '#f5a9b8']].forEach(q => hang(q[0], -84, q[1], q[2])); [[-49, '#6f9f78', '#ffd98a'], [-39, '#a9c47c'], [-29, '#c3b878', '#c9a0e2']].forEach(q => hang(q[0], -65, q[1], q[2]));

      const box = (x, y, w, h) => { k.ell(x + w / 2, y + 7, w / 2 + 2, 4, '#5b5f95', { s: 0, o: .16 }); k.rect(x, y - h, w, h, 3, W ? '#dfe3f0' : '#a3755a', { s: WOOD, sw: 1, so: .8 }); k.rect(x - 1.5, y - 2, w + 3, 8, 2, k.lg('#eec79a', '#c79463'), { s: WOOD, sw: 1.1, so: .85 }); k.line(`M${x + 1} ${y + 2}h${w - 2}`, WOOD, .8, { so: .4 }); for (const q of [x + 3, x + w - 3]) k.line(`M${q} ${y - .6}h.01M${q} ${y + 4.4}h.01`, WOOD, 1.6); };
      [[-7, -52, 66, 13], [-60, -30, 57, 12], [3, -30, 57, 12], [-60, -7, 120, 13]].forEach(([x, y, w, h], r) => {
        box(x, y, w, h); const c = HERB[r % 3], a = x + 5, b = x + w - 5; if (g === 0) { sprouts(k, a + 2, b - 1, y - 3, 9.4, W ? .8 : .95, c[0]); } else { const H = g === 1 ? 9 : 14; blades(k, a - 2, b + 2, y - 2, H, 5, k.lg(tint(c[0]), tint(c[1])), '#3f6f4c', r + 3); if (g > 1) { const st = 8.6; let d = '', f = ''; for (let X = a + 2, i = 0; X <= b; X += st, i++) { if (W && i % 2) continue; const Y = y - H - 4 - (i % 2) * 3; d += `M${n1(X)} ${y - 6}V${n1(Y + 2)}`; f += `M${n1(X)} ${n1(Y)}v5`; } k.line(d, '#5f9468', 1.4); k.line(f, '#6a5a80', 5, { so: .5 }); k.line(f, tint(c[2]), 3.6); } }
        if (W) snowRow(k, x + 1, x + w - 1, y - 1);
      });
      k.path('M-8 -58v-7h8v7Z', '#8fb7c9', { sw: 1 }); k.line('M-8 -63l-4 -3M0 -64q4 1 1 5', '#6f93a8', 1.5);
    }
  });

  A.def('pasture', {
    w: 3, h: 3, top: 14, pen: [-46, -58, 47, -22],
    draw(k) {
      plot(k, 3, 3); const W = k.winter;
      const tuft = k.lg('#a8cf7c', '#83b56b'); let t = ''; for (const [x, y] of [[-44, -44], [-8, -30], [30, -52], [46, -30], [6, -66], [-26, -60], [16, -40]]) t += `M${x} ${y}q-1 -4 -3.4 -5M${x} ${y}v-6M${x} ${y}q1 -4 3.4 -5`; k.line(t, W ? '#b9c3b0' : '#86b56c', 1.5);
      if (W) { k.ell(20, -46, 30, 9, '#ffffff', { s: 0 }); k.ell(-30, -32, 24, 6, '#ffffff', { s: 0 }); }
      fenceH(k, -64, 64, -108); fenceV(k, 65, -97, -21); fenceV(k, -65, -60, -21);

      k.ell(-36, -73, 30, 5, '#5b5f95', { s: 0, o: .18 }); k.wall(-61, -102, 50, 29, 3, '#d3725f'); k.path('M-61 -100L-54 -116L-36 -126L-18 -116L-11 -100Z', '#d3725f', { s: 0 }); k.line('M-54 -100V-74M-18 -100V-74M-47 -110V-100M-25 -110V-100', '#b45a4c', 1, { so: .6 });
      const rf = 'M-65 -99L-56 -117L-36 -128L-16 -117L-7 -99'; k.line(rf, INK, 8.4, { so: .55 }); k.line(rf, W ? '#ffffff' : '#7f90ad', 6); if (!W) k.line(rf, '#b3c0d6', 1.4, { t: 'translate(0 -1.6)' });
      k.rect(-47, -95, 22, 22, 2, '#a84f45', { s: '#fff6ec', sw: 2, so: 1 }); k.line('M-36 -94V-74M-46 -94L-37 -74M-26 -94L-35 -74M-46 -74L-37 -94M-26 -74L-35 -94', '#fff6ec', 1.5); k.win(-41, -115, 10, 10, { r: 5, mull: 'cross', frame: '#fff6ec' });
      k.lantern(-54, -88, .9); glow(k, -54, -88, 15, '#ffd57a'); k.lantern(-18, -88, .9); glow(k, -18, -88, 15, '#ffd57a');

      const hay = (x, y, r) => { k.ell(x, y - r * .92, r, r * .92, k.rg('#ffeeb0', '#f0c868', '#c99443'), { s: '#97692f', sw: 1.1, so: .75 }); k.line(`M${n1(x - r * .6)} ${n1(y - r)}a${n1(r * .6)} ${n1(r * .55)} 0 1 1 ${n1(r * .7)} ${n1(r * .5)}q${n1(-r * .4)} ${n1(-r * .1)} ${n1(-r * .3)} ${n1(-r * .5)}`, '#b98338', 1.1, { so: .8 }); if (W) k.path(`M${n1(x - r * .75)} ${n1(y - r * 1.4)}Q${x} ${n1(y - r * 2.35)} ${n1(x + r * .75)} ${n1(y - r * 1.4)}Q${n1(x + r * .3)} ${n1(y - r * 1.2)} ${x} ${n1(y - r * 1.45)}Q${n1(-r * .3 + x)} ${n1(y - r * 1.2)} ${n1(x - r * .75)} ${n1(y - r * 1.4)}Z`, '#ffffff', { so: .28 }); };
      hay(8, -76, 9); hay(24, -76, 9); hay(16, -88, 9); k.rect(38, -86, 22, 8, 3, '#b58560', { sw: 1.1 }); k.ell(49, -85, 9, 2.6, k.winter ? '#e6f3fb' : '#a5d6ea', { sw: 1 });

      fenceH(k, -64, -16, -10); fenceH(k, 16, 64, -10); k.rect(-14, -21, 28, 11, 2, '#f0d8b4', { s: WOOD, sw: 1.1, so: .8 }); k.line('M-13 -11L13 -20M-13 -15.5H13', WOOD, 1.2, { so: .7 });
      if (!W) { k.flowers(-58, -8, 14, ['#ffffff', '#ffd98a']); k.flowers(44, -8, 14, ['#ffffff', '#f3a8bd']); }
    }
  });

  A.def('lumber', {
    w: 2, h: 2, top: 48, chimney: [-31, -106],
    draw(k) {
      const W = k.winter; k.base(2, 2, W ? '#f8fbff' : '#efe2cb'); if (!W) k.line('M-30 -13l4 1M-4 -10l4 -1M30 -11l3 1.4M8 -14l3 1', '#d9b484', 2);
      k.rect(-37, -106, 12, 40, 2, k.lh('#cbbcc8', '#ebe0e8', '#b9a9ba')); k.rect(-39, -109, 16, 5.6, 2, '#fffdfa');

      const x0 = -41, x1 = 13; for (let i = 0; i < 6; i++) k.rect(x0 - 2, -20 - i * 7, x1 - x0 + 4, 7.4, 3.6, k.lg('#e3b588', '#bd8a62'), { s: '#7d5a40', sw: 1, so: .7 });
      k.gable(-45, -98, 62, 40, '#6f8f7c', '#dcae82'); k.line('M-31 -68H3M-24 -75H-4M-18 -82H-10', '#a97a58', 1, { so: .6 });
      k.door(-24, -13, 15, 28, '#8f5f48'); k.win(-9, -46, 17, 17, { frame: '#7d5a40', warm: 1 }); k.steps(-24, -12, 18);

      let d = ''; for (let i = 0; i < 14; i++) { const a = i / 14 * 6.2832, b = (i + .72) / 14 * 6.2832; d += `${i ? 'L' : 'M'}${n1(Math.cos(a) * 11)} ${n1(Math.sin(a) * 11)}L${n1(Math.cos(b) * 14.4)} ${n1(Math.sin(b) * 14.4)}`; }
      k.g('translate(-14 -72)', q => { q.path(d + 'Z', q.rg('#ffffff', '#cdd8e8', '#97a6c0'), { so: .9 }); q.ell(0, 0, 7.4, 7.4, 'none', { s: '#8b9ab6', sw: 1, so: .7 }); q.ell(0, 0, 3, 3, '#e0a552', { so: .9 }); });

      const log = sym(k, q => { q.ell(0, 0, 6.6, 6.4, q.rg('#fff0d0', '#f0cc98', '#d9a56e'), { s: '#7a523c', sw: 1.8, so: 1 }); q.ell(0, 0, 3.6, 3.4, 'none', { s: '#b98256', sw: 1, so: .9 }); q.ell(0, 0, 1.1, 1.1, '#b98256', { s: 0 }); });
      k.line('M15 -10V-34M46.5 -10V-34', '#8a6a50', 2.4); for (const [x, y] of [[21.6, -16], [35, -16], [28.3, -27.4], [41.4, -27.4], [15.4, -27.4], [21.6, -38.8], [35, -38.8], [28.3, -50]]) put(k, log, x + 2.4, y); if (W) k.path('M23 -52Q31 -64 39 -52Q35 -49 31 -52Q27 -49 23 -52Z', '#ffffff', { so: .28 });

      k.path('M-2 -8V-17H12V-8Q5 -5 -2 -8Z', k.lh('#a8744f', '#c79068', '#94634a'), { s: '#6f4c38', sw: 1.1 }); k.ell(5, -17, 7, 3, '#f3d3a0', { s: '#7a523c', sw: 1.1 }); k.line('M5 -18L14 -31', '#a9735a', 2.4); k.path('M1.6 -19.6l5 -4 3.4 4 -5.4 4.4Z', '#c3cede', { so: .9 });
      k.bush(-41, -8, 14, 13);
    }
  });


  const stone = (k, x, y, w, h, d) => {
    d = d || 7; const c = Math.min(5, w * .2), t = y - h - d; k.path(`M${x} ${y - 2}V${t + 3}q0 -3 3 -3H${n1(x + w - c)}L${x + w} ${n1(t + c * .8)}V${y - 2}q0 2 -2 2H${x + 2}q-2 0 -2 -2Z`, k.lg('#f4f0fa', '#dbd4ea', '#c3bad8'), { s: '#6d6a92', so: .75 });
    k.path(`M${x} ${y - h}V${t + 3}q0 -3 3 -3H${n1(x + w - c)}L${x + w} ${n1(t + c * .8)}V${n1(y - h)}Q${n1(x + w * .55)} ${n1(y - h + 2.4)} ${x} ${n1(y - h)}Z`, '#ffffff', { s: '#6d6a92', sw: 1, so: .5 }); if (h > 12) k.line(`M${n1(x + w * .3)} ${n1(y - h * .62)}l3 ${n1(h * .14)}l-2 ${n1(h * .14)}M${n1(x + w * .62)} ${n1(y - h * .22)}h${n1(w * .2)}`, '#a79fc8', 1, { so: .7 });
  };
  A.def('quarry', {
    w: 2, h: 2, top: 44,
    draw(k) {
      const W = k.winter; k.base(2, 2, W ? '#f8fbff' : '#efe6dc');

      stone(k, -44, -46, 28, 42, 8); stone(k, -17, -46, 24, 30, 8); stone(k, 6, -46, 24, 16, 8); stone(k, -44, -29, 21, 27, 8); stone(k, -24, -27, 25, 13, 8);
      if (!W) { k.bush(-32, -94, 15, 8); k.bush(18, -68, 13, 7); }

      const beam = (d, w) => { k.line(d, '#7a523c', w + 1.6); k.line(d, '#e0b07c', w - .4); };
      beam('M16 -20L27 -98M38 -20L27 -98', 4); beam('M20 -46H34', 3); beam('M29 -72L-9 -112', 4.6); k.line('M27 -99L-9 -112', '#7d6a72', 1.4); k.line('M27 -99Q42 -70 40 -24', '#7d6a72', 1.2);
      k.line('M-9 -111V-93M-9 -94L-17 -86M-9 -94L-1 -86', '#6f6274', 1.5); k.ell(-9, -111, 3.4, 3.4, '#f0b553', { s: '#8f6248', sw: 1.2, so: 1 }); k.ell(27, -98, 3.6, 3.6, '#f0b553', { s: '#8f6248', sw: 1.2, so: 1 }); stone(k, -18, -74, 18, 10, 4);
      k.path('M27 -101V-116L41 -111L27 -106', '#e58a72', { sw: 1 });

      stone(k, 11, -21, 10, 6, 3); stone(k, 20, -21, 11, 9, 4); k.path('M5 -24H34L29 -11H12Z', k.lg('#8fb0c9', '#66889f'), { so: .8 }); k.line('M33 -23L44 -27', '#7a523c', 3); k.ell(18, -9, 5, 5, '#fdf3e0', { s: '#7a523c', sw: 2, so: 1 }); k.ell(18, -9, 1.3, 1.3, '#7a523c', { s: 0 }); k.line('M31 -12v6', '#7a523c', 2.2);
      k.line('M-32 -9L-22 -26', '#a9735a', 2.2); k.path('M-31 -26Q-22 -32 -13 -23Q-22 -26 -31 -26Z', '#aebace', { so: .8 }); k.ell(-6, -11, 5, 3.4, '#efeaf8', { sw: 1 }); k.ell(-12, -9.6, 3.4, 2.4, '#dcd5ec', { sw: 1 }); k.lantern(27, -52, 1); glow(k, 27, -52, 16, '#ffd57a');
    }
  });

  const CRY = [['#c4f1f6', '#74cbe0', '#a8fbff', '#4fd6f2'], ['#e6d6fb', '#ab8fe2', '#f0d9ff', '#b98bff'], ['#ffd9e6', '#f09ab9', '#ffdcee', '#ff94c4']];
  const crystal = (k, x, y, s, rot, c) => k.g(`translate(${x} ${y}) rotate(${rot}) scale(${s})`, q => { const C = CRY[c]; q.path('M-5 0L-6 -14L0 -23L6 -14L5 0Z', q.lit(C[1], C[3]), { s: k.lit(A.dark(C[1], .4), A.dark(C[3], .2)), sw: 1.2, so: .8 }); q.path('M-5 0L-6 -14L0 -23L-.6 -12L-1 0Z', q.lit(C[0], C[2]), { s: 0 }); q.line('M3 -13V-4', '#ffffff', 1.1, { so: .55 }); });
  A.def('crystalmine', {
    w: 2, h: 2, top: 48,
    draw(k) {
      const W = k.winter; k.base(2, 2, W ? '#f8fbff' : '#e6e2f3'); glow(k, -2, -62, 62, '#b9a2ff', .55);
      crystal(k, -24, -72, 1.35, -20, 1); crystal(k, 18, -78, 1.5, 14, 0); crystal(k, -3, -84, 1.7, -3, 2);
      k.path('M-43 -14C-46 -34 -38 -40 -36 -52C-34 -68 -24 -70 -18 -80C-10 -90 8 -90 15 -80C24 -76 30 -68 32 -56C40 -48 46 -34 43 -14Q0 -8 -43 -14Z', k.lg('#d9d2ea', '#b4abd0', '#9088b4')); k.path('M-34 -50L-22 -58L-26 -72M22 -72L18 -60L31 -52M-40 -30L-28 -34M33 -40L38 -26M-8 -84L-4 -76L8 -78', 'none', { s: '#fbf8ff', sw: 1.6, so: .6 });
      if (W) k.path('M-30 -64Q-22 -72 -18 -80C-10 -90 8 -90 15 -80Q26 -74 30 -62Q22 -60 18 -68Q10 -62 4 -72Q-6 -62 -12 -70Q-20 -58 -30 -64Z', '#ffffff', { so: .28 });

      k.path('M-21 -15V-38Q-21 -54 -3 -54Q15 -54 15 -38V-15Z', k.lg('#4d4a7a', '#7a6ca6'), { s: 0 }); glow(k, -3, -30, 20, '#8fe9ff', .7); for (const [x, y, c] of [[-12, -30, 0], [6, -36, 2], [2, -24, 1]]) k.path(SPARK(3.4), k.lit(CRY[c][0], CRY[c][2]), { s: 0, t: `translate(${x} ${y})` });
      for (const x of [-25, 13]) k.rect(x, -46, 7, 33, 2, k.lh('#c79468', '#e2b588', '#b07e56'), { s: '#7a523c', so: .85 }); k.rect(-29, -53, 52, 9, 3, k.lg('#e6bb90', '#bb8860'), { s: '#7a523c', so: .85 }); k.path(STAR(5.4), k.lit('#ffd06a', '#ffeaa0'), { s: '#a8742f', sw: 1.1, t: 'translate(-3 -49)' });

      k.line('M-16 -9H12M-14.6 -13H9.6M-13 -17H8', '#a87a58', 2.6); k.line('M-11 -19L-14 -6M5 -19L10 -6', '#8b9ab6', 2);
      glow(k, 25, -28, 22, '#ffe08a', .6); k.path('M12 -27Q17 -37 25 -36Q33 -38 39 -27Z', k.lit('#ffe9a8', '#fff3b8'), { s: k.lit('#b98443', '#d9a552'), sw: 1.1 }); for (const [x, y, r, c] of [[20, -31, 3.4, 0], [30, -31.5, 3.8, 2], [25, -36, 3, 1]]) k.path(SPARK(r), k.lit(CRY[c][1], CRY[c][2]), { s: '#ffffff', sw: .7, t: `translate(${x} ${y})` });
      k.path('M10 -28H41L38 -13H13Z', k.lg('#93a8c8', '#677d9f'), { so: .85 }); k.line('M10.6 -25H40.4', '#c9d6e8', 1.6); k.line('M20 -24l1 10M31 -24l-1 10', '#5b6f92', 1.1, { so: .6 }); for (const x of [18, 33]) { k.ell(x, -11, 4, 4, '#5f6f90', { so: .9 }); k.ell(x, -11, 1.4, 1.4, '#dfe6f2', { s: 0 }); }
      crystal(k, -37, -11, .85, -14, 0); crystal(k, -30, -9, .6, 12, 2); crystal(k, 40, -34, .8, 24, 1); k.lantern(-29, -36, .95); glow(k, -29, -36, 13, '#ffd57a');
    }
  });


  const puff = (k, x, y, w, o) => k.path(`M${n1(x - w / 2)} ${y}a${n1(w * .14)} ${n1(w * .13)} 0 0 1 ${n1(w * .16)} ${n1(-w * .14)}a${n1(w * .18)} ${n1(w * .17)} 0 0 1 ${n1(w * .34)} ${n1(-w * .04)}a${n1(w * .15)} ${n1(w * .14)} 0 0 1 ${n1(w * .3)} ${n1(w * .06)}a${n1(w * .11)} ${n1(w * .1)} 0 0 1 ${n1(w * .2)} ${n1(w * .12)}Z`, k.lg('#ffffff', '#e3ecf9'), { s: '#8fa3c6', sw: 1, so: .4, o: o || 1 });

  const cloudfish = (q, c) => { q.path('M7 0C5 -5 -5 -6 -8 0C-5 6 5 5 7 0Z', q.lg('#ffffff', c), { s: '#6f86ad', sw: 1, so: .85 }); q.path('M6 0L12 -4Q10.6 0 12 4Z', c, { s: '#6f86ad', sw: 1, so: .85 }); q.ell(-4.4, -.8, .9, .9, '#4a587c', { s: 0 }); q.line('M-1 -2.4q1.6 2.4 0 4.8', '#8fa3c6', 1); };
  A.def('fishpier', {
    w: 2, h: 2, top: 42,
    draw(k) {
      const W = k.winter; puff(k, -22, -4, 60, .9); puff(k, 26, 0, 54, .9);
      for (const x of [-38, -13, 13, 38]) k.rect(x - 3.4, -26, 6.8, 26, 2.6, k.lh('#a8795c', '#cf9f78', '#94674f'), { s: '#6b4a3c', sw: 1.1, so: .75 }); k.line('M-38 -6L-13 -18M13 -18L38 -6', '#a8795c', 2.4);
      k.rect(-45, -74, 90, 58, 6, '#a77c5c', { s: '#6b4a3c', so: .7 }); k.rect(-45, -78, 90, 56, 6, W ? k.lg('#ffffff', '#eef2fa') : k.lg('#f0d3a6', '#e0b885'), { s: '#7d5a40', so: .7 }); let p = ''; for (let i = 1; i < 7; i++) p += `M-44 ${-78 + i * 8}H44`; p += 'M-20 -38v8M12 -46v8M30 -30v7M4 -30v7M34 -54v8M20 -70v8'; k.line(p, W ? '#c9c3d6' : '#b98d66', 1, { so: .7 });

      k.line('M9 -52V-86M42 -52V-86', '#8a6a50', 3); k.line('M5 -84H46', '#a97a58', 3); const f = [sym(k, q => cloudfish(q, '#b9d8f0')), sym(k, q => cloudfish(q, '#d3c6ef'))]; [16, 25.5, 35].forEach((x, i) => { k.line(`M${x} -84v5`, '#7d6a72', 1.1); put(k, f[i % 2], x, -70, 'rotate(90)'); });

      k.wall(-42, -70, 44, 28, 4, '#fff6ec'); k.gable(-46, -98, 52, 29, '#6f93b4', '#fff6ec'); k.door(-9, -42, 13, 23, '#c07a52'); k.win(-37, -63, 17, 14, { frame: '#5d7f9f', warm: 1 }); k.g('translate(-20 -80) scale(.9)', q => cloudfish(q, '#8fc3e6'));
      for (const x of [-42, 42]) { k.rect(x - 3, -33, 6, 13, 2, k.lh('#c79468', '#e2b588', '#b07e56'), { s: '#7a523c', sw: 1.1, so: .85 }); k.rect(x - 4, -35, 8, 3.6, 1.8, '#fffaf4', { sw: 1 }); }

      glow(k, -27, -46, 24, '#ffb36b', .75); k.path('M-31 -36L-29.4 -43H-24.6L-23 -36Z', '#8b9ab6', { sw: 1.1 }); k.ell(-27, -30, 9, 8, k.rg('#ffb49c', '#e9785f', '#c45a4a'), { so: .8 }); k.path('M-35.8 -31.4Q-27 -27 -18.2 -31.4L-18.6 -27Q-27 -22.6 -35.4 -27Z', '#fffaf4', { sw: .9 }); k.rect(-30.6, -51, 7.2, 8.4, 3, k.lit('#ffe6a0', '#fff0a8'), { s: '#7a6a72', sw: 1.2, so: .9 }); k.band(-31.8, -53, 9.6, 3.4, '#7f90ad');

      k.path('M-8 -36h13l-1.8 11h-9.4Z', k.lg('#a9cfe0', '#7ba6c0'), { so: .8 }); k.ell(-1.5, -36, 6.4, 2.2, '#dff2fa', { sw: 1 }); k.path('M0 -37q1 -7 5 -8q0 4 -2 8Z', '#c6d9f2', { sw: 1 });
      k.rect(12, -33, 15, 9, 2, k.lg('#a9cfc4', '#76a898'), { so: .8 }); k.line('M12.6 -29.6h13.8', '#fffaf4', 1.2); k.path('M16 -33q0 -3 3.5 -3t3.5 3', 'none', { sw: 1.4, so: .9 }); k.line('M33 -24Q38 -54 53 -72', '#7a523c', 3.4); k.line('M33 -24Q38 -54 53 -72', '#e2ab70', 1.7); k.line('M33 -24L34.4 -33', '#5b6f92', 3.6); k.ell(38, -37, 3, 3, '#c3cede', { so: .9 }); k.line('M53 -72V-9', '#8fa0bd', 1); k.ell(53, -8, 3.4, 3.6, '#fffaf4', { sw: 1 }); k.path('M49.6 -8a3.4 3.6 0 0 1 6.8 0Z', '#e9785f', { sw: 1 });
      puff(k, 43, 5, 28, .95); puff(k, -40, 6, 30, .95);
    }
  });

  A.def('dock', {
    w: 4, h: 3, top: 24,
    draw(k) {
      const W = k.winter; k.base(4, 3, W ? '#f9fbff' : '#fffdfa'); k.line('M-90 -92H90M-90 -64H90M-90 -36H90M-62 -119V-8M-31 -119V-8M0 -119V-8M31 -119V-8M62 -119V-8', '#d9d5ea', 1.1, { so: .8 });

      k.ell(52, -66, 34, 23, '#cfe0f3', { so: .5 }); k.ell(52, -66, 28, 18.6, '#eef5fc', { s: '#9fb8d8', sw: 1.2, so: 1 }); k.path(SPARK(19), '#f6cd7c', { s: '#c4934a', sw: 1, so: .8, t: 'translate(52 -66) scale(1.25 .82)' }); k.path(SPARK(9), '#fff1c8', { s: 0, t: 'translate(52 -66) scale(1.25 .82) rotate(45)' });

      k.rect(28, -121, 66, 21, 5, W ? '#f4f1f6' : k.lg('#efd2a6', '#dcb383'), { s: '#7d5a40', so: .7 }); k.line('M38 -120V-101M48 -120V-101M58 -120V-101M68 -120V-101M78 -120V-101M87 -120V-101', '#b98d66', 1, { so: .65 });
      k.line('M40 -112Q52 -102 64 -112Q75 -102 86 -112', '#8f6f52', 3); k.line('M40 -112Q52 -102 64 -112Q75 -102 86 -112', '#e8cb98', 1.6); const bol = sym(k, q => { q.ell(0, 0, 7, 2.6, '#5b5f95', { s: 0, o: .18 }); q.rect(-4.4, -13, 8.8, 13, 2.6, q.lh('#7d92b4', '#b4c4dc', '#6f84a8')); q.rect(-6.2, -17, 12.4, 5.6, 2.8, '#f0b96a', { s: '#a8742f', sw: 1.1, so: .8 }); }); for (const x of [40, 64, 86]) put(k, bol, x, -103);

      k.ell(-73, -13, 17, 4, '#5b5f95', { s: 0, o: .16 }); k.wall(-89, -58, 32, 45, 5, '#fff3e6'); k.rect(-85, -44, 24, 16, 4, k.lg(k.lit('#ffe3a4', '#ffb857'), k.lit('#fff6d8', '#ffeeb0')), { s: '#5d7f9f', sw: 1.7, so: 1 }); k.rect(-88, -29, 30, 5, 2, '#d9a070', { so: .8 }); k.path('M-79 -40h12v3q-2 1 0 3v3h-12v-3q2 -1 0 -3Z', k.lit('#ee8f7c', '#e9785f'), { s: k.lit('#a9584a', '#8a4a50'), sw: .9 });
      k.awning(-91, -58, 36, 14, '#6f93b4', 5); k.path('M-94 -61Q-78 -68 -73 -84Q-68 -68 -52 -61Q-52 -57 -57 -58H-89Q-94 -57 -94 -61Z', k.lg('#9dbbd4', '#6f93b4', '#54779a')); if (W) k.path('M-86 -67Q-76 -73 -73 -85Q-70 -73 -60 -67Q-66 -63 -73 -68Q-80 -63 -86 -67Z', '#ffffff', { so: .28 }); k.ell(-73, -86, 3, 3, '#f0b553', { s: '#8f6248', sw: 1 });

      const cx = -12; for (const x of [-32, 32]) k.ell(cx + x, -10, 15, 4, '#5b5f95', { s: 0, o: .14 });
      k.path(`M${cx - 40} -62Q${cx - 40} -112 ${cx} -112Q${cx + 40} -112 ${cx + 40} -62H${cx + 25}Q${cx + 25} -94 ${cx} -94Q${cx - 25} -94 ${cx - 25} -62Z`, k.lg('#fffdfa', '#efe9f4')); k.path(`M${cx - 34} -64Q${cx - 34} -106 ${cx} -106Q${cx + 34} -106 ${cx + 34} -64`, 'none', { s: '#8fb0d0', sw: 2.6, so: 1 });
      for (const x of [cx - 40, cx + 25]) { k.wall(x, -64, 15, 49, 3, '#fffaf4'); k.rect(x - 2.5, -67, 20, 6.5, 3, '#fffdfa'); k.rect(x - 2.5, -18, 20, 8, 3, '#f1ecf6'); k.rect(x + 4, -54, 7, 24, 3.4, '#a9c5de', { so: .5 }); k.lantern(x + 7.5, -46, 1.1); glow(k, x + 7.5, -46, 16, '#ffd57a'); }
      for (const m of [-1, 1]) k.g(`translate(${cx} -108) scale(${m} 1)`, q => q.path('M10 -2C18 -16 34 -20 44 -17C42 -12 39 -10 36 -9.6C38 -7 34 -4 30 -4C30 0 22 4 10 5Z', q.lg('#ffffff', '#cfdcf0'), { so: .7 }));
      glow(k, cx, -110, 34, '#ffe08a', .7); k.sign(cx, -110, 15.5, q => q.path(STAR(9.6), k.lit('#ffcb5e', '#ffdf83'), { s: '#b98443', sw: 1.2, so: .9 }));
      if (W) k.path(`M${cx - 36} -84Q${cx - 30} -104 ${cx - 16} -110Q${cx - 14} -104 ${cx - 20} -101Q${cx - 28} -96 ${cx - 30} -86Z M${cx + 36} -84Q${cx + 30} -104 ${cx + 16} -110Q${cx + 14} -104 ${cx + 20} -101Q${cx + 28} -96 ${cx + 30} -86Z`, '#ffffff', { so: .28 });
      for (const x of [cx - 32, cx + 32]) { k.bush(x, -8, 21, 11); if (!W) k.flowers(x - 8, -10, 17, ['#ffffff', '#ffd98a', '#f3a8bd']); }

      k.rect(46, -24, 22, 15, 3, k.lg('#dc9a76', '#b8704f'), { s: '#7d4f3c', so: .85 }); k.line('M51 -24V-9M63 -24V-9', '#f0c99a', 2); k.path('M53 -24q0 -4 4 -4t4 4', 'none', { s: '#7d4f3c', sw: 1.6, so: 1 }); k.rect(49, -37, 16, 11, 2.6, k.lg('#a9cfc4', '#76a898'), { so: .8 }); k.path('M54 -37q0 -3 3 -3t3 3', 'none', { sw: 1.5, so: 1 }); k.ell(38, -12, 7, 3.6, '#c3a4dc', { sw: 1.1 }); k.rect(31, -21, 14, 9, 2, k.lg('#e3cdf0', '#c3a4dc'), { sw: 1.1 }); k.ell(38, -21, 7.6, 2.8, '#f2e4fa', { sw: 1.1 });

      k.rect(77.4, -20, 13, 8, 3, '#f1ecf6'); k.rect(82, -58, 4, 40, 1.6, '#8b9ab6'); k.rect(77, -74, 14, 26, 6, '#6f84a8', { so: .85 }); k.ell(84, -67, 4.2, 4.2, k.lit('#f4a08c', '#8a5a78'), { sw: 1 }); k.ell(84, -56, 4.2, 4.2, k.lit('#a5e8b0', '#a8ffb8'), { sw: 1 }); glow(k, 84, -56, 17, '#8dffb0', .75);
    }
  });

  const flag = (k, x, y, h, c, s) => { k.line(`M${x} ${y}V${y - h}`, '#8a7a88', 1.8); k.path(`M${x + .6} ${y - h}q${6 * s} -3 ${12 * s} 0q${-3 * s} 3.6 0 7.4q${-6 * s} -2.6 ${-12 * s} 0Z`, c, { sw: 1 }); k.ell(x, y - h - 1, 1.6, 1.6, '#f0b553', { s: 0 }); };
  A.def('harbor', {
    w: 3, h: 3, top: 42,
    draw(k) {
      const W = k.winter; k.base(3, 3, W ? '#f9fbff' : '#fdf8ee'); k.line('M-66 -44H66M-66 -26H66M-34 -50V-8M0 -50V-8M34 -50V-8', '#ded6e4', 1.1, { so: .8 });
      flag(k, -56, -120, 27, '#f4b860', 1); flag(k, -36, -126, 27, '#ef8f7c', 1); flag(k, -16, -126, 24, '#8fb8dc', 1);

      k.ell(-22, -50, 50, 6, '#5b5f95', { s: 0, o: .16 }); k.wall(-66, -96, 88, 46, 4, '#fff3e2'); k.path('M-70 -92Q-68 -128 -40 -128H-4Q24 -128 26 -92Z', k.lg('#a9cdca', '#74a3a4', '#5a8488')); let rb = ''; for (let i = 1; i < 8; i++) { const t = i / 8; rb += `M${n1(-52 + 60 * t)} -126Q${n1(-66 + 88 * t)} -112 ${n1(-70 + 96 * t)} -94`; } k.line(rb, '#d5ebe6', 1.2, { so: .7 }); if (W) k.snowcap(-60, -131, 76, 20); k.band(-73, -96, 102, 7);
      k.path('M-46 -50V-70Q-46 -84 -22 -84Q2 -84 2 -70V-50Z', k.lg(k.lit('#d9a878', '#f3a24c'), k.lit('#fbe0ae', '#ffe49a')), { s: '#8a6a50', sw: 2, so: 1 }); k.rect(-55, -84, 10, 34, 2, '#7fa9a6'); k.rect(1, -84, 10, 34, 2, '#7fa9a6'); k.line('M-54 -82L-46 -52M10 -82L2 -52', '#cfe6e2', 1.2, { so: .7 });
      crate(k, -40, -50, 14, 13, '#d6a872', { lit: 1 }); crate(k, -25, -50, 14, 13, '#c99a80', { lit: 1 }); crate(k, -33, -63, 14, 12, '#dcb684', { lit: 1 }); barrel(k, -4, -50); k.sign(-22, -108, 13, q => { q.line('M0 -7V8M-7 2Q-6 9 0 9Q6 9 7 2M-4 -3H4', '#4f7f8c', 2.4); q.ell(0, -8, 2, 2, 'none', { s: '#4f7f8c', sw: 1.8, so: 1 }); }); k.lantern(-60, -72, 1); k.lantern(16, -72, 1);

      const c1 = '#eab257', c2 = '#8f6230'; k.rect(36, -46, 26, 10, 3, '#c4c9de'); k.line('M41 -46V-132M57 -46V-132', c2, 4.4); k.line('M41 -46V-132M57 -46V-132', c1, 2.6); k.line('M41 -48L57 -62L41 -76L57 -90L41 -104', c2, 2.6, { so: .8 }); k.line('M41 -48L57 -62L41 -76L57 -90L41 -104', '#f3cd86', 1.3);
      k.path('M12 -139L49 -157L66 -139Z', 'none', { s: c2, sw: 1.6, so: .9 }); k.line('M49 -157V-134M30 -147.8V-138', c2, 1.4); k.rect(7, -141, 61, 6, 2.4, c1, { s: c2, sw: 1.1, so: .9 }); k.rect(56, -138, 13, 13, 2, '#8b9ab6', { so: .85 }); k.rect(38, -132, 22, 20, 4, '#fff6e6', { so: .8 }); k.win(41, -128, 16, 11, { r: 3, mull: 'v', frame: '#8a6a50' });
      k.line('M30 -136V-86M30 -87L23 -80M30 -87L37 -80', '#6f6274', 1.4); crate(k, 22, -66, 16, 14, '#e09a80');

      crate(k, -62, -12, 19, 17, '#d6a872'); crate(k, -43, -12, 17, 15, '#a8c3b4'); crate(k, -54, -28.6, 17, 15, '#dba48c'); sack(k, -20, -11, 1); sack(k, -11, -10, .85); barrel(k, 28, -14); barrel(k, 39, -11); crate(k, 47, -12, 17, 16, '#b7a8d6'); crate(k, 48.5, -28, 14, 12, '#e2bd86');
      if (!W) { k.bush(8, -9, 16, 9); k.flowers(1, -11, 14, ['#ffffff', '#ffd98a']); }
    }
  });



  function bag(k, cx, cy, rx, ry, c1, c2) {
    const body = q => `M${n1(cx - rx)} ${cy}C${n1(cx - rx)} ${n1(cy - q * .9)} ${n1(cx - rx * .6)} ${n1(cy - q)} ${n1(cx - rx * .08)} ${n1(cy - q)}C${n1(cx + rx * .5)} ${n1(cy - q)} ${n1(cx + rx * .88)} ${n1(cy - q * .5)} ${n1(cx + rx)} ${cy}C${n1(cx + rx * .88)} ${n1(cy + q * .5)} ${n1(cx + rx * .5)} ${n1(cy + q)} ${n1(cx - rx * .08)} ${n1(cy + q)}C${n1(cx - rx * .6)} ${n1(cy + q)} ${n1(cx - rx)} ${n1(cy + q * .9)} ${n1(cx - rx)} ${cy}Z`;

    const tx = cx + rx * .72, fin = (d, c) => k.path(d, k.lg(A.light(c, .2), A.dark(c, .1))); fin(`M${n1(tx - rx * .2)} ${n1(cy - ry * .5)}Q${n1(tx + rx * .1)} ${n1(cy - ry * 1.15)} ${n1(tx + rx * .36)} ${n1(cy - ry * 1.08)}Q${n1(tx + rx * .28)} ${n1(cy - ry * .5)} ${n1(tx + rx * .24)} ${cy}Z`, c2); fin(`M${n1(tx - rx * .2)} ${n1(cy + ry * .5)}Q${n1(tx + rx * .1)} ${n1(cy + ry * 1.05)} ${n1(tx + rx * .36)} ${n1(cy + ry * .98)}Q${n1(tx + rx * .28)} ${n1(cy + ry * .45)} ${n1(tx + rx * .24)} ${cy}Z`, c2);
    k.path(body(ry), k.lg(A.light(c1, .5), c1, A.dark(c1, .12))); k.path(body(ry * .74), k.lg(A.light(c2, .28), c2), { s: 0 }); k.path(body(ry * .42), k.lg(A.light(c1, .35), c1), { s: 0 }); k.line(body(ry * .74) + body(ry * .42), INK, 1, { so: .28 });
    const cp = k.clip(body(ry)); k.path(`M${cx - rx} ${n1(cy + ry * .1)}Q${cx} ${n1(cy + ry * 1.05)} ${cx + rx} ${n1(cy + ry * .1)}V${cy + ry + 2}H${cx - rx}Z`, '#6a5f95', { s: 0, o: .16, clip: cp }); k.ell(cx - rx * .35, cy - ry * .66, rx * .3, ry * .13, '#ffffff', { s: 0, o: .7 }); k.path(body(ry), 'none');
    k.ell(cx - rx + 1, cy, rx * .045 + 1, ry * .2, A.dark(c2, .1), { sw: 1 });
    k.path(`M${n1(tx - rx * .1)} ${n1(cy - 2)}Q${n1(tx + rx * .2)} ${n1(cy - ry * .12)} ${n1(tx + rx * .38)} ${n1(cy - 3)}V${n1(cy + 4)}Q${n1(tx + rx * .2)} ${n1(cy + ry * .16)} ${n1(tx - rx * .1)} ${n1(cy + 3)}Z`, k.lg(A.light(c2, .3), A.dark(c2, .05)));
  }
  const prop = (k, x, y, r) => { k.line(`M${x - 6} ${y}H${x}`, '#7a6a72', 2.6); k.path(`M${x} ${y}C${x - 3.6} ${n1(y - r * .5)} ${x - 2.6} ${y - r} ${x} ${y - r}C${x + 2.6} ${y - r} ${x + 3.6} ${n1(y - r * .5)} ${x} ${y}C${x - 3.6} ${n1(y + r * .5)} ${x - 2.6} ${y + r} ${x} ${y + r}C${x + 2.6} ${y + r} ${x + 3.6} ${n1(y + r * .5)} ${x} ${y}Z`, k.lh('#f7dfae', '#d9a562'), { s: '#8f6248', sw: 1.1, so: .9 }); k.ell(x, y, 2.4, 2.4, '#f0b553', { s: '#8f6248', sw: 1, so: 1 }); };

  const hull = (k, x0, x1, y, h, c) => { const d = `M${x0 - 6} ${y - 5}Q${x0 + 2} ${y} ${x0 + 12} ${y}H${x1}Q${x1 + 1} ${n1(y + h * .7)} ${n1(x1 - h * .7)} ${y + h}H${n1(x0 + h * 1.1)}Q${n1(x0 + h * .1)} ${n1(y + h * .8)} ${x0 - 6} ${y - 5}Z`; k.path(d, k.lg(A.light(c, .3), c, A.dark(c, .25)), { s: A.dark(c, .5), so: .85 }); k.line(`M${x0 + 4} ${n1(y + h * .36)}H${x1 - 2}M${n1(x0 + 9)} ${n1(y + h * .7)}H${n1(x1 - h * .4)}`, A.dark(c, .3), 1, { so: .45 }); k.line(`M${x0 - 5} ${y - 4}Q${x0 + 2} ${y + .6} ${x0 + 12} ${y + .6}H${x1}`, '#fff3dc', 2.4); };
  const port = (k, x, y, r) => { k.ell(x, y, r, r, k.lg(k.lit('#a9d8ef', '#ffc05e'), k.lit('#eaf8fd', '#fff0b0')), { s: '#8a5f45', sw: 1.6, so: 1 }); };
  const ropes = (k, d) => k.line(d, '#8f7a72', 1.3, { so: .85 });

  A.def('airship', {
    box: [-88, -64, 176, 126],
    draw(k) {
      ropes(k, 'M-52 6L-38 30M-22 12L-24 30M30 12L34 30M52 2L46 30'); prop(k, 62, 38, 12);
      k.rect(-29, 13, 62, 17, 5, k.lh('#ecdfe4', '#fff9f2', '#e2d4dd')); for (let i = 0; i < 4; i++) k.win(-24 + i * 14, 19, 9, 8.6, { r: 3, mull: 'none', frame: '#8a6a50', sw: 1.3 });
      bag(k, -2, -23, 80, 36, '#fdf3e2', '#7fa3c9'); k.sign(-12, -23, 13.5, q => q.path(STAR(9.4), k.lit('#ffcb5e', '#ffdf83'), { s: '#b98443', sw: 1.2, so: .9 }));
      hull(k, -46, 52, 30, 23, '#c78a5f'); for (let i = 0; i < 5; i++) port(k, -24 + i * 14.4, 41.5, 4); k.line('M-34 30v-6M-34 24.6H-29M46 30v-6M46 24.6H33', '#fff3dc', 1.8); k.awning(-29, 12, 62, 6, '#7fa3c9', 10);
      k.line('M-50 24L-60 20', '#8a5f45', 2.4); k.lantern(-60, 25, 1.1); glow(k, -60, 25, 15, '#ffd57a'); k.path('M52 31V16L64 20L52 24', '#ef937c', { sw: 1 }); if (k.winter) k.path('M-50 -47Q-20 -62 24 -53Q34 -50 40 -46Q24 -46 10 -49Q-6 -44 -20 -49Q-36 -44 -50 -47Z', '#ffffff', { so: .2 });
    }
  });
  A.def('explorer', {
    box: [-58, -45, 116, 88],
    draw(k) {
      ropes(k, 'M-26 6L-22 20M22 6L24 20M-8 8L-8 20M8 8L8 20'); prop(k, 47, 24, 13);
      bag(k, 0, -15, 50, 25, '#fbf0dc', '#79b3a4'); k.g('translate(-6 -15)', q => { q.ell(0, 0, 8.6, 8.6, '#fffdfa', { so: .6 }); q.path('M0 -6.6L2 0L0 6.6L-2 0Z', '#e9785f', { s: 0 }); q.path('M-6.6 0L0 -2L6.6 0L0 2Z', '#7f90ad', { s: 0 }); q.ell(0, 0, 1.3, 1.3, '#f0b553', { s: 0 }); });
      hull(k, -26, 38, 20, 17, '#d98f62'); port(k, -4, 28.6, 3.6); port(k, 9, 28.6, 3.6); port(k, 22, 28.6, 3.6);

      if (k.night) { const id = 'b' + (k.n++), q = k.lit('#fff0b0', '#fff0b0'); k.df.push(`<linearGradient id="${id}" x1="1" x2="0"><stop stop-color="${q}" stop-opacity=".75"/><stop offset="1" stop-color="${q}" stop-opacity="0"/></linearGradient>`); k.path('M-38 14L-57 4V36L-38 26Z', `url(#${id})`, { s: 0 }); }
      k.line('M-31 24L-28 30', '#7a6a72', 3); k.path('M-30 13H-34Q-41 15 -41 20Q-41 25 -34 27H-30Q-25 25 -25 20Q-25 15 -30 13Z', k.lh('#f7d58c', '#d99c4e'), { s: '#8f6248', so: .9 }); k.ell(-38.4, 20, 3.6, 7, k.lit('#fff8d8', '#fffbe0'), { s: '#8f6248', sw: 1.4, so: 1 });
      k.line('M30 20V9L40 5', '#7a6a72', 2.4); k.path('M29 6l12 -4.6 1.6 4 -12 4.8Z', '#7f90ad', { sw: 1 }); k.ell(0, 20, 6, 4, '#e8c37e', { s: '#8f6248', sw: 1 }); k.rect(8, 14, 10, 7, 2, '#a9cfc4', { sw: 1 }); k.line('M-23 20.6H38', '#fff3dc', 2.4);
    }
  });
  A.def('merchant', {
    box: [-102, -69, 204, 136],
    draw(k) {
      ropes(k, 'M-66 2L-56 32M-34 10L-34 32M36 10L38 32M66 0L60 32'); prop(k, 76, 40, 14);
      crate(k, -40, 32, 18, 16, '#d6a872'); crate(k, -21, 32, 16, 14, '#a8c3b4'); sack(k, 3, 32, 1.1); crate(k, 13, 32, 18, 16, '#dba48c'); crate(k, 32, 32, 16, 13, '#b7a8d6'); barrel(k, 55, 32);
      bag(k, -2, -25, 92, 38, '#fbe9cc', '#c9745c'); k.g('translate(-14 -25)', q => { q.ell(0, 0, 14, 14, '#fffdfa', { so: .6 }); q.rect(-7.5, -7, 15, 14, 2, '#d6a872', { s: '#7d5a40', so: .9 }); q.line('M-7 -2.4H7M0 -6.6V6.6', '#fff3dc', 1.8); });
      hull(k, -62, 66, 32, 26, '#a9755a'); for (let i = 0; i < 6; i++) port(k, -34 + i * 16, 45, 4.4); k.path('M-52 37Q-44 40 -40 40V51Q-49 49 -52 37Z', '#e8b35c', { s: '#8f6248', sw: 1 });
      k.line('M-66 27L-78 22', '#8a5f45', 2.6); k.lantern(-78, 27.5, 1.2); glow(k, -78, 27, 17, '#ffd57a'); k.path('M66 33V14L82 19L66 25', '#7fa3c9', { sw: 1 });
    }
  });
  const BAL = [['#ef8f7c', '#fff3dc'], ['#7fa9d3', '#fff6e6'], ['#f3bf5f', '#fffaf0'], ['#a995d6', '#fdeef2']];
  A.def('balloon', {
    box: [-31, -46, 62, 92],
    draw(k) {
      const [c, w] = BAL[k.v % 4], d = 'M0 -44C19 -44 29 -31 29 -16C29 0 15 10 8 21H-8C-15 10 -29 0 -29 -16C-29 -31 -19 -44 0 -44Z', cp = k.clip(d);
      ropes(k, 'M-7 21L-7 33M7 21L7 33M-3 21L-4 33M3 21L4 33'); k.path(d, k.lg(A.light(c, .25), c, A.dark(c, .12))); k.path('M0 -44C-24 -40 -24 4 -6 21H-8C-15 10 -29 0 -29 -16C-29 -31 -19 -44 0 -44ZM0 -44C-10 -36 -9 4 -2.4 21H2.4C9 4 10 -36 0 -44ZM0 -44C24 -40 24 4 6 21H8C15 10 29 0 29 -16C29 -31 19 -44 0 -44Z', w, { s: 0, o: .95 }); k.line('M0 -44C-24 -40 -24 4 -6 21M0 -44C-10 -36 -9 4 -2.4 21M0 -44C10 -36 9 4 2.4 21M0 -44C24 -40 24 4 6 21', INK, 1, { so: .3 });
      k.g('', q => { q.path('M-30 -18Q0 -8 30 -18V-9Q0 1 -30 -9Z', A.dark(c, .1), { s: INK, sw: 1, so: .35, clip: cp }); for (const [x, y] of [[-20, -11.4], [-10, -9], [0, -8.4], [10, -9], [20, -11.4]]) q.path(SPARK(3.2), k.lit('#fff3c4', '#ffe9a0'), { s: 0, t: `translate(${x} ${y})` }); });
      if (k.night) k.path(d, k.lit('#ffcf7a', '#ffc36a'), { s: 0, o: .22 }); k.path('M6 -44Q30 -34 28 -12Q24 6 8 21Q20 -2 18 -18Q16 -36 6 -44Z', '#6a5f95', { s: 0, o: .13 }); k.ell(-13, -29, 4.6, 8, '#ffffff', { s: 0, o: .6, t: 'rotate(28 -13 -29)' }); k.path(d, 'none');
      k.path('M0 30C-4.4 27 -2 23.6 0 21C2 23.6 4.4 27 0 30Z', k.lit('#ffc35c', '#fff0a0'), { s: 0 }); glow(k, 0, 24, 14, '#ffd57a', .8); k.path('M-9 33H9L7 44Q0 46 -7 44Z', k.lg('#e0ae74', '#b98050'), { s: '#7d5a40', so: .85 }); k.line('M-8 37H8M-7.4 41H7.4M-3 34V44M3 34V44', '#f3d3a0', .9, { so: .8 }); k.rect(-10.4, 31.4, 20.8, 3.4, 1.7, '#a8744f', { sw: 1 });
    }
  });



  A.def('whale', {
    box: [-320, -150, 640, 300], boxOf: o => o.v === 2 ? [-170, 34, 130, 116] : [-320, -150, 640, 300], finAt: [-126, 56],
    draw(k) {
      const fin = t => k.g(`rotate(${t * -9} -112 56)`, q => { q.path('M-140 48C-136 86 -104 124 -52 136C-40 134 -38 124 -44 116C-62 96 -76 74 -84 50C-100 38 -126 36 -140 48Z', q.lg('#a9c0ea', '#8092cd'), { sw: 2, so: .55 }); q.line('M-122 60C-114 86 -92 108 -66 122M-104 58C-98 78 -84 96 -68 108', '#d5e2fb', 2, { so: .5 }); });
      if (k.v === 2) { k.g('translate(-14 0)', () => fin(0)); return; }
      const t = k.v === 1 ? 0 : [-1, 0, 1][Math.min(2, k.stage)], T = t * 9, W = k.winter, big = { sw: 2, so: .55 };
      const body = `M-284 24C-296 -34 -240 -78 -150 -82C-50 -86 60 -66 130 -34C176 -14 208 ${n1(-20 + T * .5)} 236 ${n1(-52 + T)}L258 ${n1(-34 + T)}C236 ${n1(8 + T * .5)} 186 44 122 62C40 88 -90 112 -180 98C-242 88 -278 62 -284 24Z`;
      k.raw('<g transform="translate(-14 0)">');

      k.g(`translate(0 ${n1(T)}) rotate(${t * 9} 246 -42)`, q => { q.path('M239 -44C230 -64 206 -84 180 -92C206 -110 240 -102 254 -78C262 -106 290 -122 316 -112C312 -82 286 -52 258.6 -33.4L238 -12L228 -30Z', q.lg('#8d9fd6', '#9db4e3', '#b0c7ec'), { sw: 2, so: .55 }); q.line('M246 -46C238 -68 222 -82 204 -90M256 -48C262 -74 280 -94 300 -102', '#dfeaff', 2, { so: .5 }); });
      k.path(body, k.lg('#bcd3f1', '#9db6e4', '#8496d0'), { s: 0 }); k.path(body.replace(/^(M\S+ \S+)(.*)L(\S+ \S+)C/, '$1$2M$3C').replace('Z', ''), 'none', big); const cp = k.clip(body);

      k.g('', q => { q.path('M-300 30C-250 50 -214 42 -196 34C-110 62 20 72 130 58L140 120H-300Z', q.lg('#fffaf2', '#e2def3'), { s: '#6f7fb0', sw: 1.6, so: .4, clip: cp }); q.path('M-262 58C-200 82 -80 92 40 80M-240 74C-180 96 -90 104 0 92M-190 50C-120 74 -10 80 74 71', 'none', { s: '#b5b2d8', sw: 1.8, so: .75, clip: cp }); q.path('M-300 -20C-240 -96 -60 -96 80 -62C-40 -76 -200 -74 -270 0Z', '#ffffff', { s: 0, o: .2, clip: cp }); });

      k.path('M-284 28C-254 48 -220 46 -200 36Q-190 31 -190 22', 'none', { s: '#5c6aa0', sw: 2.6, so: .85 }); k.ell(-206, 8, 7.4, 9.4, '#46507c', { s: 0 }); k.ell(-208.6, 4, 2.8, 3.4, k.lit('#ffffff', '#ffffff'), { s: 0 }); k.ell(-203.6, 11.6, 1.5, 1.8, k.lit('#dbe6ff', '#dbe6ff'), { s: 0 }); k.line('M-218 -6q10 -9 22 -4', '#6675ac', 2.2, { so: .7 }); k.ell(-182, 26, 11, 6, '#f7a9b8', { s: 0, o: .6 });

      const dot = [], pts = [[-250, -14, 6], [-236, -40, 4], [-164, -26, 9], [-128, 8, 6], [-92, -34, 7], [-52, 4, 10], [-10, -34, 6], [28, 2, 8], [66, -26, 7], [96, 10, 6], [134, -8, 8], [172, -6, 5], [204, -18, 6]];
      const sp = sym(k, q => q.path(SPARK(10), k.lit('#f4f8ff', '#fff2b0'), { s: 0 })); for (const [x, y, r] of pts) { const yy = x > 150 ? y + T * .4 : y; if (r > 5) glow(k, x, yy, r * 3, '#ffe9a0', .6); put(k, sp, x, yy, `scale(${n1(r * 1.1) / 10})`); }
      let ds = ''; for (let i = 0; i < 26; i++) { const x = -260 + i * 17, y = -40 + rnd(i + 3) * 62 + (x > 60 ? 8 : 0); if (x > 170) break; if (Math.abs(x + 200) < 30 && Math.abs(y - 8) < 26) continue; ds += `M${n1(x)} ${n1(y)}h.1`; } k.line(ds, k.lit('#e3ecff', '#fff2c0'), 3.2, { so: .85 });

      if (k.v !== 1) fin(t);

      k.path('M-196 -76C-188 -92 -160 -96 -120 -97C-70 -98 -10 -92 24 -78C34 -73 30 -64 20 -66C12 -62 4 -68 -4 -66C-14 -58 -24 -68 -36 -68C-48 -60 -58 -70 -72 -70C-86 -60 -98 -72 -112 -71C-126 -62 -138 -72 -150 -70C-162 -62 -172 -70 -182 -68C-194 -64 -200 -68 -196 -76Z', W ? k.lg('#ffffff', '#dfe9f5') : k.season === 2 ? k.lg('#f3e2a4', '#cfae6c') : k.lg('#d5eda4', '#8fbf7a'), { s: '#4a7050', sw: 1.6, so: .5 });
      const tree = (x, y, s) => k.g(`translate(${x} ${y}) scale(${s})`, q => { q.path('M-3 0L-4 -18H4L3 0Z', '#a8795c', { sw: 1 }); q.path(CROWN, q.leaf(), { s: '#385947', so: .5 }); });
      tree(-168, -88, .8); tree(-32, -90, .95); tree(2, -82, .62); k.g('translate(-122 -92)', q => { q.rect(12, -44, 7, 14, 1.5, '#d9a88c', { sw: 1 }); q.wall(-20, -26, 40, 26, 4, '#fff6ec'); q.gable(-24, -48, 48, 23, '#cf8372', '#fff6ec'); q.win(-15, -20, 11, 11, { frame: '#a9604f', warm: 1 }); q.door(8, 0, 11, 18, '#5d8a84'); });
      k.g('translate(-74 -93)', q => { q.wall(-14, -20, 28, 20, 3, '#fbf6fc'); q.roof(-17, -35, 34, 16, '#8f86bd', { r: 5 }); q.win(-10, -14, 8, 9, { frame: '#6e649c', warm: 1, mull: 'none' }); q.door(5, 0, 8, 14, '#a06a8c'); });
      if (!W) { k.flowers(-154, -80, 30, ['#ffffff', '#ffd98a', '#f3a8bd']); k.flowers(-58, -80, 24, ['#ffffff', '#f3a8bd']); } k.bush(-96, -86, 14, 9); k.bush(-146, -86, 14, 9);

      puff(k, -226, -84, 34, .95); puff(k, -240, -108, 22, .9); puff(k, -222, -124, 14, .8); k.raw('</g>');
    }
  });


  const WOOL = 'M-8 -7a4.4 4.4 0 0 1 -3 -7a4.6 4.6 0 0 1 5 -6.4a5 5 0 0 1 8 -1.6a5 5 0 0 1 7.6 2.6a4.6 4.6 0 0 1 3.4 6.4a4.2 4.2 0 0 1 -4 6a5 5 0 0 1 -8 1.6a5 5 0 0 1 -9 -1.6Z';
  A.def('sheep', {
    box: [-17, -26, 34, 29],
    draw(k) {
      const [a, b, face] = [['#ffffff', '#d5dcee', '#f3d9c8'], ['#fff0f3', '#f0b9c8', '#fbe3d8'], ['#ffffff', '#d5dcee', '#6a6484']][k.v % 3], st = k.stage % 2, leg = A.dark(face, k.v === 2 ? .3 : .35); k.ell(1, 0, 12, 2.4, '#5b5f95', { s: 0, o: .18 });
      k.line(st ? 'M-5 -7L-7.4 -1M-1 -7L1 -1M6 -7L4 -1M9 -7L11.4 -1' : 'M-6 -7V-1M-2 -7V-1.6M6 -7V-1M9.6 -7V-1.6', leg, 2.6); k.g(st ? 'translate(0 -.8)' : '', q => {
        q.path(WOOL, q.rg('#ffffff', a, b), { s: '#7683a8', sw: 1.1, so: .7 }); q.line('M-2 -15a3 3 0 1 1 3.4 3M7 -16a2.6 2.6 0 1 1 1 4.4M2 -8.6a2.4 2.4 0 0 1 4 -.6', A.dark(b, .18), 1, { so: .6 });
        q.path('M-6 -17q3.6 -1.6 5 1.4q-3 2 -5.4 .6Z', face, { s: '#5f5a78', sw: .9, so: .7 }); q.path('M-14 -10.4C-14.6 -15.4 -12.4 -18.6 -9.4 -18.6C-6 -18.6 -5 -15 -5.8 -11.4C-6.4 -8.4 -8 -7.4 -10 -7.4C-12.4 -7.4 -13.8 -8.4 -14 -10.4Z', face, { s: '#5f5a78', sw: 1, so: .7 }); q.path('M-13 -16.6a3 3 0 0 1 2.4 -4a3 3 0 0 1 4.4 .6a2.6 2.6 0 0 1 1 3.8q-3.6 1.8 -7.8 -.4Z', q.lg('#ffffff', b), { s: '#7683a8', sw: .9, so: .6 }); q.ell(-11.4, -13, 1, 1.3, k.v === 2 ? '#ffffff' : '#46405f', { s: 0 }); q.ell(-9.2, -10.6, 1.4, .9, '#f2a0ab', { s: 0, o: .7 });
      });
    }
  });
  A.def('bird', {
    box: [-11, -14, 22, 16],
    draw(k) {
      const up = k.stage % 2 === 0; k.path('M5 -5L10 -7.4L9.4 -3.4Z', '#6f93b4', { sw: .9 }); k.path('M-7 -5.4C-6 -9 1 -9 6 -5C3 -1.4 -4 -.8 -7 -5.4Z', k.lg('#cfe2f4', '#fffdfa'), { sw: 1, so: .8 }); k.path('M-6.8 -6.4L-10 -5L-6.6 -4.4Z', '#f0a24f', { s: 0 }); k.ell(-4.6, -6, .8, .8, '#3f486e', { s: 0 });
      k.path(up ? 'M-2.6 -5.6C-2 -10 1.6 -13 6 -13.4C5.6 -9.6 4 -6.4 2.6 -5Z' : 'M-2.6 -5C-1.6 -1.6 1.4 1 5.6 1.4C5.4 -1.6 4.2 -4 2.6 -5.4Z', k.lg('#8fb2d2', '#6f93b4'), { sw: 1, so: .8 });
    }
  });
  const FUR = [['#f6bd7e', '#e08f4e', '#fff3e2'], ['#6c6888', '#4f4b6c', '#ffffff'], ['#c3c9da', '#95a0ba', '#f8f8fd'], ['#fffaf2', '#e6dbe0', '#fffaf2']];
  A.def('cat', {
    box: [-14, -26, 30, 29],
    draw(k) {
      const [a, b, w] = FUR[k.v % 4], v = k.v % 4, g = k.stage, st = { s: '#5a4a5c', sw: 1, so: .7 }, fur = k.lg(A.light(a, .15), a, b), sg = A.dark(b, .12); k.ell(0, 0, g === 3 ? 11 : 9, 2.4, '#5b5f95', { s: 0, o: .18 });

      const head = (x, y) => k.g(`translate(${x} ${y})`, q => {
        q.path('M-6.4 -2C-6.8 -5 -6.6 -8 -6 -9.4Q-5.4 -10.2 -4.7 -9.4L-2.2 -6.7Q0 -7.2 2.2 -6.7L4.7 -9.4Q5.4 -10.2 6 -9.4C6.6 -8 6.8 -5 6.4 -2C6.6 3 3.6 5.4 0 5.4S-6.6 3 -6.4 -2Z', fur, st); if (v === 3) { q.path('M1.6 -6.4L2.2 -6.7L4.7 -9.4Q5.4 -10.2 6 -9.4C6.6 -8 6.8 -5 6.4 -2Q3 -2 1.6 -6.4Z', '#e59a58', { s: 0 }); q.path('M-1.6 -6.4L-2.2 -6.7L-4.7 -9.4Q-5.4 -10.2 -6 -9.4C-6.6 -8 -6.8 -5 -6.4 -2Q-3 -2.6 -1.6 -6.4Z', '#6c6480', { s: 0 }); } if (v === 0 || v === 2) q.line('M-1.6 -5.6v2.4M.4 -5.8v3M2.4 -5.6v2.4', sg, 1); q.path('M-5.2 -5.6L-5.1 -8L-3.4 -6.4ZM5.2 -5.6L5.1 -8L3.4 -6.4Z', '#f3a9a8', { s: 0 }); q.ell(-1, 2.4, 3.4, 2.4, w, { s: 0 });
        if (g === 3) q.line('M-4.4 -.2q1.2 1.2 2.4 0M1.2 -.2q1.2 1.2 2.4 0', '#4a3f5a', 1); else { q.ell(-3.4, -.6, 1.1, 1.5, '#3f3654', { s: 0 }); q.ell(2, -.6, 1.1, 1.5, '#3f3654', { s: 0 }); if (v === 1) { q.ell(-3.4, -.6, .8, 1.2, k.lit('#ffe08a', '#ffe9a0'), { s: 0 }); q.ell(2, -.6, .8, 1.2, k.lit('#ffe08a', '#ffe9a0'), { s: 0 }); } } q.ell(-.8, 1.4, .9, .7, '#ee8f96', { s: 0 });
      });
      if (g === 3) { k.path('M-10 -4C-10 -10 -4 -12.4 2 -12C9 -11.6 12 -7 11 -3C10 0 6 .4 0 .4S-9.6 0 -10 -4Z', fur, st); if (v === 3) k.path('M2 -12C9 -11.6 12 -7 11 -4Q4 -5 2 -12Z', '#e59a58', { s: 0 }); if (v === 0 || v === 2) k.line('M3 -11.4q1 3 0 5M6.6 -10.4q1.2 2.6 .4 4.6', sg, 1.3); head(-5.4, -5.4); k.line('M10.6 -4C10.6 1 3 1.6 -2 -.2', '#5a4a5c', 4.4, { so: .7 }); k.line('M10.6 -4C10.6 1 3 1.6 -2 -.2', v === 3 ? '#e59a58' : a, 3); }
      else if (g === 0) { const tl = 'M6 -2.4C12.4 -2 12.6 -8 10 -11'; k.line(tl, '#5a4a5c', 4.2, { so: .7 }); k.line(tl, v === 3 ? '#6c6480' : a, 2.8); k.path('M-6 0C-7 -7 -4.6 -13 0 -13S8 -7 7.4 0Z', fur, st); if (v === 3) k.path('M3 -12C7 -9 8 -4 7.4 0H4Q3 -6 3 -12Z', '#e59a58', { s: 0 }); if (v === 0 || v === 2) k.line('M7 -5l-3 .6M6.2 -8.4l-2.8 .8', sg, 1.3); k.path('M-4 0Q-5 -8 -1.4 -11Q2 -8 1.4 0Z', w, { s: 0 }); k.line('M-1.4 0V-3.6', '#5a4a5c', .9, { so: .5 }); head(-1, -14.6); }
      else { const one = g === 1, tl = one ? 'M8 -9C13 -10 12.6 -15 10 -17.6' : 'M8 -9C13 -9 13.4 -14 12 -17.4'; k.line(tl, '#5a4a5c', 4, { so: .7 }); k.line(tl, v === 3 ? '#6c6480' : a, 2.6); const lg = one ? 'M-4.4 -5L-7 -.8M-1.4 -5L.4 -.8M5 -5L3 -.8M7.6 -5L10 -.8' : 'M-4 -5L-3.4 -.8M-1.6 -5L-2.6 -.8M5.4 -5L6.4 -.8M7.4 -5L6 -.8'; k.line(lg, '#5a4a5c', 3.6, { so: .7 }); k.line(lg, v === 1 ? w : a, 2.2); k.path('M-7 -8C-7 -12 -2 -12.4 3 -12.2C8 -12 10 -9.6 9.4 -6.4C9 -3.8 6 -3.4 1 -3.4S-7 -4 -7 -8Z', fur, st); if (v === 3) k.path('M2 -12.2C8 -12 10 -9.6 9.4 -6.8Q4 -7 2 -12.2Z', '#e59a58', { s: 0 }); if (v === 0 || v === 2) k.line('M2 -11.6v3.4M5 -11.4v3.2', sg, 1.3); head(-6, one ? -12.4 : -11.8); }
    }
  });

  const TOTE = ['#ef9564', '#61bcb5', '#b69ae4', '#e7b255', '#f2a0b4', '#8cc58a', '#7f9bd8', '#ee7d7d'];
  A.def('tote', { box: [-23, 0, 46, 46], draw(k) { const c = TOTE[k.v % 8], o = { s: '#754c3e', so: 1, sw: 2, t: 'translate(-23 0)' }; k.path('M12 17C13 -2 31 -2 32 17', 'none', Object.assign({}, o, { sw: 4 })); k.path('M4 14H37L41 42H1Z', c, o); k.path('M35 14H40L45 42H36Z', '#965d4e', o); k.path('M5 15H34', 'none', { s: '#fff1bb', so: 1, sw: 3, t: o.t }); k.path('M20 18L23 25L30 28L23 31L20 38L17 31L10 28L17 25Z', '#fff9ce', { s: 0, t: o.t }); } });
  A.def('cart', {
    box: [-20, -15, 40, 30],
    draw(k) {
      const L = '#7a523c', wood = k.lg('#e6b684', '#bd8258'), rim = (x, w) => k.rect(x, -5, w, 3.6, 1.8, '#f3d3a0', { s: L, sw: 1, so: .85 });
      if (k.v) {
        k.ell(0, 13, 14, 2, '#5b5f95', { s: 0, o: .18 }); for (const m of [-1, 1]) { k.ell(m * 11.4, 8.4, 2.1, 4.8, '#fdf3e0', { s: L, sw: 1.8, so: 1 }); k.line(`M${m * 11.4} 5.4V11.4`, '#a8744f', 1); } k.line('M-11 8.4H11', L, 2);
        k.path('M-11 -3H11L9.4 7.4H-9.4Z', wood, { s: L, so: .85 }); k.line('M-10.4 .6H10.4M-9.8 3.9H9.8', '#8f6248', .9, { so: .5 }); rim(-12.4, 24.8);
        if (k.v === 1) k.rect(-3.4, .2, 6.8, 4.4, 1.2, '#fff3dc', { s: L, sw: .9, so: .8 }); else for (const c of [[L, 3.4], ['#e0b07c', 1.8]]) k.line('M-9 -2L-11.4 5M9 -2L11.4 5M-11.4 5H11.4', c[0], c[1]);
        return;
      }
      k.ell(3, 13, 13, 2, '#5b5f95', { s: 0, o: .18 }); for (const c of [[L, 3.4], ['#e0b07c', 1.8]]) k.line('M-4 4L-11 1.4L-17 1', c[0], c[1]);
      k.path('M-9 -3H16L13.6 7H-6.6Z', wood, { s: L, so: .85 }); k.line('M-8 .6H15M-7.2 3.8H14.2', '#8f6248', .9, { so: .5 }); rim(-10.6, 28);
      for (const x of [-2, 9.6]) { k.ell(x, 8.4, 4.8, 4.8, '#fdf3e0', { s: L, sw: 1.8, so: 1 }); k.line(`M${x} 4.4V12.4M${x - 4} 8.4H${x + 4}`, '#a8744f', 1); k.ell(x, 8.4, 1.4, 1.4, '#f0b553', { s: 0 }); }
    }
  });
  A.SHIP = { bag, prop, hull, port, ropes, glow, puff, sym, put };
})(window.SKY);
;
(function (S) {
  'use strict';
  const A = S.ART, INK = A.INK;
  const f = n => Math.round(n * 10) / 10;
  const sh = (k, cx, cy, rx, ry, o) => k.ell(cx, cy, rx, ry, '#5b5f95', { s: 0, o: o || .19 });
  const puff = (p, b) => { let d = `M${f(p[0][0])} ${f(p[0][1])}`; for (let i = 1; i <= p.length; i++) { const a = p[i - 1], c = p[i % p.length], r = f(Math.hypot(c[0] - a[0], c[1] - a[1]) * (b || .58)); d += `A${r} ${r} 0 0 1 ${f(c[0])} ${f(c[1])}`; } return d + 'Z'; };
  const bloom = (x, y, r, n) => { const p = []; n = n || 5; for (let i = 0; i < n; i++) { const t = i * 6.2832 / n - 1.2; p.push([x + Math.cos(t) * r * .62, y + Math.sin(t) * r * .62]); } return puff(p, .56); };
  const dots = (k, ps, c, sw, o) => k.line(ps.map(p => `M${f(p[0])} ${f(p[1])}h.01`).join(''), c, sw, o);
  const blooms = (k, ps, r, c, mid, o) => { k.path(ps.map(p => bloom(p[0], p[1], p[2] || r)).join(''), c, Object.assign({ s: A.dark(c, .45), sw: .6, so: .5 }, o || {})); dots(k, ps, mid || '#ffd76e', r * .62); };
  const glow = (k, cx, cy, r, c, o) => { if (!k.night) return; const id = 'g' + (k.n++), v = k.lit(c, c); k.df.push(`<radialGradient id="${id}"><stop offset="0" stop-color="${v}" stop-opacity="${o || .7}"/><stop offset="1" stop-color="${v}" stop-opacity="0"/></radialGradient>`); k.ell(cx, cy, r, r, `url(#${id})`, { s: 0 }); };
  const star = (x, y, r, q) => { let d = ''; for (let i = 0; i < 10; i++) { const t = i * .62832 - 1.5708, R = i % 2 ? r * (q || .48) : r; d += (i ? 'L' : 'M') + f(x + Math.cos(t) * R) + ' ' + f(y + Math.sin(t) * R); } return d + 'Z'; };
  const spark = (x, y, r) => `M${f(x)} ${f(y - r)}Q${f(x + r * .16)} ${f(y - r * .16)} ${f(x + r)} ${f(y)}Q${f(x + r * .16)} ${f(y + r * .16)} ${f(x)} ${f(y + r)}Q${f(x - r * .16)} ${f(y + r * .16)} ${f(x - r)} ${f(y)}Q${f(x - r * .16)} ${f(y - r * .16)} ${f(x)} ${f(y - r)}Z`;
  const GRASS = ['#7fb36a', '#5c9a63', '#b99a55', '#a9bfcf'];
  const blades = (k, x, y, s) => k.line(`M${f(x - 2)} ${y}q-.6 -3 -2.6 -4M${f(x)} ${y}q0 -3 .4 -5.4M${f(x + 2)} ${y}q.4 -2.6 2.6 -3.6`, GRASS[k.season], s || 1.3);
  const GOLD = k => k.lh(k.lit('#c98f45', '#8d7488'), k.lit('#ffe3a0', '#ecd3a2'), k.lit('#d9a552', '#a88c8e')), gd = k => k.lit('#ffdf98', '#e4ca9a');
  const STONE = k => k.lh('#dcd8ee', '#fffdfa', '#f3f0f9', '#c6c2e0');
  const LEAF = [['#eef6ae', '#b4d987', '#79b083', '#46704f', '#fbffd9'], ['#cfe58f', '#85bb74', '#4a8a70', '#2f5c4c', '#eaf6b8'],
    [['#ffe7a0', '#f2ae58', '#cb7149', '#8a4a3a', '#fff4c8'], ['#ffd09c', '#e98a5e', '#b7525a', '#7d3b48', '#ffe9c4'], ['#fff3ae', '#f4cd62', '#cf9749', '#8c6335', '#fffbdc']], ['#b9d0d0', '#86a9ae', '#5f8593', '#4d6b80', '#ffffff']];
  const pal = k => k.season === 2 ? LEAF[2][k.v % 3] : LEAF[k.season];
  const body3 = (k, P) => k.grad([P[0], P[1], P[2]], 'cx=".28" cy=".14" r=".95"', 'radialGradient');
  const clumpG = (k, P) => k.grad([A.light(P[0], .25), A.mix(P[0], P[1], .55), A.mix(P[1], P[2], .3)], 'cx=".32" cy=".1" r=".95"', 'radialGradient');
  const trunk = (k, x, y, h, w) => { k.path(`M${f(x - w * .95)} ${y}Q${f(x - w * .4)} ${y - 4} ${f(x - w * .42)} ${y - h}H${f(x + w * .42)}Q${f(x + w * .4)} ${y - 4} ${f(x + w)} ${y}Q${x} ${y + 2.4} ${f(x - w * .95)} ${y}Z`, k.lh('#a17c69', '#8a6659', '#6a4f4f'), { s: '#54414a', so: .7, sw: 1.1 }); };
  const snow = (k, p, frac) => {
    const ys = p.map(q => q[1]), cut = Math.min(...ys) + (Math.max(...ys) - Math.min(...ys)) * frac, n = p.length; let i0 = 0;
    for (let i = 0; i < n; i++) if (p[i][1] <= cut && p[(i + n - 1) % n][1] > cut) i0 = i;
    const q = []; for (let i = 0; i < n && p[(i0 + i) % n][1] <= cut; i++) q.push(p[(i0 + i) % n]);
    const a = q[0], b = q[q.length - 1], W = b[0] - a[0], m = Math.max(2, Math.round(W / 9)), dx = -W / m, dy = (a[1] - b[1]) / m;
    let d = `M${f(a[0])} ${f(a[1])}`; for (let i = 1; i < q.length; i++) { const r = f(Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]) * .58); d += `A${r} ${r} 0 0 1 ${f(q[i][0])} ${f(q[i][1])}`; }
    for (let i = 0; i < m; i++) d += `q${f(dx / 2)} ${f(dy / 2 + (i % 2 ? 4 : 8))} ${f(dx)} ${f(dy)}`;
    k.path(d + 'Z', k.lg('#ffffff', '#ffffff', '#dfeaf4'), { s: '#5f7f98', sw: .9, so: .4 });
  };
  const crown = (k, body, clumps, P, tips, low) => {
    if (!low) k.path(puff(body), '#4b3a50', { s: 0, o: .22, t: 'translate(0 3) scale(.24 1)' });
    k.path(puff(body), body3(k, P), { s: P[3], sw: 1.3, so: .62 });
    clumps.forEach((c, i) => { k.path(puff(c), clumpG(k, P), { s: P[3], sw: .8, so: .2 }); if (k.winter && i < clumps.length - 1) snow(k, c, .6); });
    if (k.winter) snow(k, body, .42); else if (tips) k.line(tips, P[4], 1.3, { so: .85 });
  };
  const twigs = (k, L, c) => { const D = w => L.filter(b => b[1] === w).map(b => b[0]).join(''); const ws = [...new Set(L.map(b => b[1]))]; for (const w of ws) k.line(D(w), '#54414a', w + 1.7); for (const w of ws) k.line(D(w), c, w); for (const w of ws) k.line(D(w), '#ffffff', Math.max(1.5, w * .62), { t: `translate(0 ${f(-w * .5 - .3)})` }); };
  const foot = (k, w) => { if (k.winter) k.path(`M${-w} -10Q${-w * .7} -14.5 0 -14Q${w * .8} -14.4 ${w} -10Q0 -7.4 ${-w} -10Z`, '#ffffff', { so: .22 }); else { blades(k, -w + 2, -10); blades(k, w - 1, -10.4); } };
  A.def('tree', {
    w: 1, h: 1, top: 52,
    draw(k) {
      const P = pal(k), v = k.v % 3; sh(k, 2, -10.5, 18, 5);
      if (v === 0) {
        trunk(k, 0, -11, 26, 5); k.line('M0 -30Q-3 -36 -9 -39M1 -31Q4 -36 10 -38', '#7a5a52', 2.6);
        crown(k, [[-15, -33], [-26, -44], [-25, -61], [-12, -74], [6, -77], [19, -68], [26, -54], [21, -40], [10, -32], [-3, -30]],
          [[[-23, -44], [-20, -52], [-10, -52], [-3, -45], [-7, -37], [-16, -36]], [[4, -47], [7, -56], [16, -59], [23, -52], [20, -43], [11, -40]], [[-20, -59], [-16, -69], [-5, -75], [8, -70], [10, -60], [0, -54], [-11, -53]]], P,
          'M-13 -66q2 -4 6 -4.6M-4 -62q2 -2 5 -1.6M-17 -47q1.6 -2.4 4.4 -2.4M10 -53q2 -2.4 5 -2');
      } else if (v === 1) {
        k.path('M-5 -11Q-2 -16 -2.4 -30Q-6 -38 -14 -42L-12.6 -45Q-5 -42 -1.4 -37L-1 -58H2.4L2.2 -34Q6 -40 13 -42L14 -39Q5 -35 3 -26Q2.6 -16 5.6 -11Q0 -8.8 -5 -11Z', k.lh('#a17c69', '#8a6659', '#6a4f4f'), { s: '#54414a', so: .7, sw: 1.1 });
        if (k.winter) {
          twigs(k, [['M.4 -42Q-1 -56 2 -80', 3], ['M-7 -40.6Q-12 -45 -16 -61', 3], ['M7 -38.6Q13 -43 18 -59', 3], ['M-11.6 -47.4Q-17 -46 -25 -50', 1.8], ['M-14 -53.4Q-12 -60 -8 -69', 1.8], ['M12.6 -45.6Q19 -45 27 -50', 1.8], ['M15.6 -52Q15 -61 21 -71', 1.8], ['M0 -51Q-4 -60 -3 -77', 1.8], ['M.2 -60Q6 -65 9 -77', 1.8]], '#8f6e62');
        } else {
          crown(k, [[4, -40], [5, -52], [16, -58], [27, -50], [25, -39], [14, -34]], [[[8, -48], [15, -55], [23, -50], [20, -43], [12, -42]]], P);
          crown(k, [[-24, -42], [-27, -53], [-17, -61], [-5, -56], [-3, -44], [-13, -37]], [[[-23, -50], [-16, -58], [-8, -54], [-8, -46], [-17, -44]]], P);
          crown(k, [[-12, -58], [-16, -70], [-7, -81], [7, -82], [17, -73], [15, -60], [2, -54]], [[[-12, -69], [-5, -78], [6, -77], [9, -68], [0, -62], [-8, -62]]], P, 'M-7 -72q2 -3 5.4 -3.4M1 -67q1.6 -1.6 4 -1.4M-19 -53q1.6 -2.4 4 -2.4M13 -50q1.6 -2 4 -1.8');
        }
      } else {
        trunk(k, 0, -11, 18, 4.4);
        k.path('M0 -78C13 -78 21 -55 21 -42C21 -31 12 -26 0 -26S-21 -31 -21 -42C-21 -55 -13 -78 0 -78Z', body3(k, P), { s: P[3], sw: 1.3, so: .62 });
        [[[3, -38], [4, -47], [12, -49], [18, -42], [14, -34], [8, -33]], [[-18, -40], [-15, -48], [-6, -48], [-1, -40], [-6, -32], [-14, -32]], [[-13, -55], [-9, -66], [0, -72], [8, -64], [9, -54], [0, -49], [-8, -49]]].forEach((c, i) => { k.path(puff(c), clumpG(k, P), { s: P[3], sw: .8, so: .2 }); if (k.winter && i < 2) snow(k, c, .6); });
        if (k.winter) k.path('M-16.4 -59C-12 -71 -6 -79 0 -79S12 -71 16.4 -59Q12 -53 7.6 -59Q3 -51 -2 -59Q-6 -53.6 -9.6 -59Q-13 -55 -16.4 -59Z', k.lg('#ffffff', '#ffffff', '#dfeaf4'), { s: '#5f7f98', sw: .9, so: .4 });
        if (!k.winter) k.line('M-7 -62q1.6 -3.4 5 -4.4M-12 -43q1.6 -2.4 4.4 -2.4M7 -43q1.6 -2 4.4 -1.8', P[4], 1.3, { so: .85 });
        if (k.season === 1) for (const [x, y] of [[-10, -37], [3, -56], [12, -39], [-5, -52]]) { k.ell(x, y, 2.5, 2.5, k.rg('#ffb39a', '#e0685c', '#b9474f'), { s: '#8a3a44', sw: .8 }); }
        if (k.season === 0) blooms(k, [[-10, -38], [3, -57], [12, -41], [-6, -51], [1, -34]], 2.6, '#fffafc');
      }
      foot(k, 11);
    }
  });
  A.def('cherry', {
    w: 1, h: 1, top: 48,
    draw(k) {
      const s = k.season, P = [['#fff6f8', '#ffd0dc', '#ee9db9', '#a65f82', '#ffffff'], ['#d9ea9f', '#93c480', '#55936f', '#35604f', '#f0f8c4'], ['#ffd59a', '#ee8f5a', '#c0544f', '#7f3d42', '#ffeccb'], ['#f3dbe6', '#c9a9c2', '#93829f', '#6b5f82', '#ffffff']][s];
      sh(k, 2, -10.5, 20, 5);
      k.path('M-5 -11Q-1 -17 -3 -26Q-6 -34 -16 -39L-14 -42Q-5 -39 -1 -33L0 -46H3L3 -33Q8 -40 17 -42L18.6 -39Q8 -34 5 -26Q3 -17 7 -11Q1 -8.6 -5 -11Z', k.lh('#94716a', '#7a5a5c', '#5e464f'), { s: '#4a3844', so: .7, sw: 1.1 });
      k.line('M-1.6 -20h3M0 -25h3', '#b8948a', 1, { so: .8 });
      if (s === 3) {
        twigs(k, [['M1 -34Q1 -46 -4 -56Q-6 -62 -5 -72', 3], ['M0 -34Q-10 -40 -20 -52', 3], ['M3 -34Q13 -39 21 -51', 3], ['M1 -42Q8 -52 10 -70', 3], ['M-10 -41.6Q-19 -42 -28 -47', 1.8], ['M-14.6 -46Q-15 -55 -12 -63', 1.8], ['M12.4 -40.6Q20 -41 29 -46', 1.8], ['M16.6 -45.4Q17 -55 22 -62', 1.8], ['M-4.6 -57Q-12 -61 -19 -66', 1.8], ['M7.6 -56Q12 -62 16 -66', 1.8]], '#7f6266');
        dots(k, [[-19.6, -54], [-27.6, -49.4], [-12, -65], [-5, -74.6], [10, -72.6], [22, -64], [28.6, -48.4], [21, -53.4], [-18.6, -68.4]], '#f0a9bf', 2.8);
      } else {
        crown(k, [[-20, -37], [-29, -46], [-27, -59], [-16, -69], [-2, -75], [13, -72], [25, -62], [29, -49], [21, -38], [9, -37], [0, -41], [-9, -36]],
          [[[7, -45], [9, -54], [18, -57], [26, -50], [21, -42], [13, -41]], [[-25, -47], [-22, -56], [-12, -56], [-6, -48], [-11, -41], [-19, -41]], [[-16, -61], [-9, -71], [4, -73], [14, -66], [11, -57], [1, -52], [-9, -53]]], P, s ? 'M-9 -65q2 -3 6 -3.4M-20 -51q2 -2.4 5 -2.4M13 -51q2 -2 5 -1.8M2 -61q2 -1.8 5 -1.4' : 0);
        if (s === 0) { blooms(k, [[-6, -65], [6, -61, 2.8], [-18, -50], [17, -50], [-1, -46, 2.6], [22, -59, 2.6], [-22, -61, 2.6], [10, -40, 2.4]], 3.1, '#fffafc', '#f08fa8', { s: '#d9789a' }); dots(k, [[-17, -9], [-11, -6.4], [13, -7], [19, -10.6], [5, -5.4]], '#ffc3d3', 2.4); }
        if (s === 1) blooms(k, [[-19, -57, 2.4], [15, -62, 2.4], [2, -45, 2.2], [23, -45, 2.2]], 2.4, '#ffc6d6', '#fff1c9');
        if (s === 2) dots(k, [[-16, -8.6], [12, -6.6], [18, -10]], '#e98a5e', 2.6);
      }
      foot(k, 11);
    }
  });
  A.def('pine', {
    w: 1, h: 1, top: 56,
    draw(k) {
      const P = [['#cfe6a4', '#7fb587', '#4d8a7c', '#345f58'], ['#a5cf8f', '#5a9a7c', '#35706c', '#274f50'], ['#dcdc98', '#93ad78', '#577f6c', '#3f5f52'], ['#a7c8c0', '#6b9c99', '#44757f', '#37586a']][k.season], slim = k.v % 2;
      sh(k, 2, -10.5, 17, 5); trunk(k, 0, -11, 14, 4);
      const T = slim ? [[-20, 17, 18], [-34, 14.5, 18], [-48, 11.5, 17], [-61, 8.5, 18]] : [[-21, 23, 23], [-38, 18, 22], [-55, 13, 25]];
      T.forEach(([y, w, h], i) => {
        const n = slim ? 4 : 5, s = 2 * w / n; let e = ''; for (let j = 0; j < n; j++) e += `q${f(-s / 2)} ${f(5.4 - Math.abs(j - (n - 1) / 2) * .5)} ${f(-s)} ${f((j - (n - 1) / 2) * -.9)}`;
        const d = `M${w} ${y}${e}Q${f(-w * .42)} ${f(y - h * .42)} -1.6 ${f(y - h)}Q0 ${f(y - h - 2)} 1.6 ${f(y - h)}Q${f(w * .42)} ${f(y - h * .42)} ${w} ${y}Z`;
        if (i) k.path(d, P[3], { s: 0, o: .28, t: 'translate(0 3.4) scale(.84 1)' });
        k.path(d, k.grad([P[0], P[1], P[2]], 'cx=".3" cy=".25" r=".85"', 'radialGradient'), { s: P[3], sw: 1.3, so: .62 });
        if (k.winter) k.path(`M${f(-w * .74)} ${f(y - 2.6)}Q${f(-w * .32)} ${f(y - h * .45)} -1.6 ${f(y - h - .4)}Q0 ${f(y - h - 2.4)} 1.6 ${f(y - h - .4)}Q${f(w * .32)} ${f(y - h * .45)} ${f(w * .74)} ${f(y - 2.6)}Q${f(w * .5)} ${f(y - 4.5)} ${f(w * .32)} ${f(y - h * .3)}Q${f(w * .08)} ${f(y - 1.5)} ${f(-w * .1)} ${f(y - h * .32)}Q${f(-w * .45)} ${f(y - 2)} ${f(-w * .74)} ${f(y - 2.6)}Z`, k.lg('#ffffff', '#e6f0f8'), { s: P[3], sw: .8, so: .22 });
        else k.line(`M${f(-w * .5)} ${f(y - 3)}q${f(w * .14)} -3 ${f(w * .26)} -4.6M${f(-w * .05)} ${f(y - 3.6)}q.6 -3 1 -4.6`, A.light(P[0], .35), 1.2, { so: .75 });
      });
      if (k.season === 2) for (const [x, y] of [[-9, -20], [8, -36], [-4, -52]]) k.ell(x, y, 1.9, 2.6, '#a9745a', { s: '#6d4a44', sw: .8 });
      if (k.season === 0) dots(k, slim ? [[-11, -19], [9, -33], [-7, -47], [0, -80]] : [[-16, -20], [2, -18], [13, -37], [-9, -54], [0, -81]], '#e3f2a8', 2.6);
      foot(k, 10);
    }
  });
  A.def('cypress', {
    w: 1, h: 1, top: 48,
    draw(k) {
      const P = [['#e6f0ac', '#a3cb86', '#6a9f80', '#41695a'], ['#c4de95', '#76ad7a', '#437f70', '#2d5650'], ['#f3e49c', '#c4bd70', '#889263', '#5e674a'], ['#b7d2cb', '#7ca7a5', '#527f89', '#3e6072']][k.season];
      sh(k, 1.5, -10.5, 13, 4.2); trunk(k, 0, -11, 8, 3.6);
      k.path('M0 -84C5 -78 11 -58 11 -40C11 -24 7 -17 0 -17S-11 -24 -11 -40C-11 -58 -5 -78 0 -84Z', k.grad([P[0], P[1], P[2]], 'cx=".22" cy=".12" r=".95"', 'radialGradient'), { s: P[3], sw: 1.3, so: .62 });
      k.path('M3 -73C8 -62 11 -50 11 -40C11 -24 7 -17 0 -17C-3 -17 -5 -18 -7 -20C2 -22 5 -44 3 -73Z', P[2], { s: 0, o: .38 });
      k.line('M-6 -28q3 -5 3 -11M0 -24q4 -6 3.6 -13M-5 -46q3 -5 3 -11M2 -44q3 -5 2.4 -12M-1 -63q2 -4 1.4 -9', P[3], 1.1, { so: .3 });
      if (k.winter) { k.path('M-6.4 -66Q-3 -78 0 -85.6Q4 -78 6.6 -65Q4 -68 2 -63Q-1 -68 -3 -62Q-4.6 -66 -6.4 -66Z', '#ffffff', { so: .22 }); k.line('M-9.4 -48Q-5 -46 -2 -50M2 -36Q6 -34 9.6 -38M-9 -30Q-5 -28 -1 -31', '#ffffff', 2.6); }
      else k.line('M-8 -38q.4 -6 1.6 -11M-4.6 -60q1 -5 2.6 -9', A.light(P[0], .4), 1.4, { so: .8 });
      foot(k, 8);
    }
  });
  A.def('bush', {
    w: 1, h: 1, top: 4,
    draw(k) {
      const P = k.season === 2 ? ['#ffe2a0', '#e8a964', '#b9714f', '#80503f', '#fff1c8'] : LEAF[k.season]; sh(k, 2, -9, 22, 5);
      crown(k, [[-19, -9], [-22, -20], [-12, -28], [0, -33], [12, -28], [21, -19], [19, -9], [7, -7.4], [-7, -7.4]], [[[3, -13], [5, -21], [13, -23], [18, -16], [13, -10]], [[-18, -14], [-15, -22], [-6, -21], [-3, -14], [-9, -10]], [[-9, -23], [-1, -31], [8, -26], [6, -19], [-3, -17]]], P, 'M-4 -26q2 -2 4.6 -1.8M-13 -17q1.6 -2 4 -1.8M9 -17q1.6 -2 4 -1.8', 1);
      if (k.season === 0) blooms(k, [[-12, -21], [2, -24], [13, -18], [-3, -13], [7, -12, 2.6]], 3, '#ffd3de');
      if (k.season === 1) blooms(k, [[-11, -19], [4, -25], [14, -15]], 3, '#fffafc');
      if (k.season > 1) dots(k, [[-13, -18], [-10.4, -15.4], [1, -26], [3.6, -23.6], [12, -17], [14.6, -14.6]], '#d8545a', 3);
      if (!k.winter) { blades(k, -21, -8); blades(k, 21, -8.6); }
    }
  });
  const stone = (k, d, top, line) => { k.path(d, k.grad(['#fffdfa', '#e6e3f0', '#b4b1d0'], 'cx=".3" cy=".12" r=".95"', 'radialGradient')); if (top) k.path(top, '#ffffff', { s: 0, o: .75 }); if (line) k.line(line, '#8f90b5', 1, { so: .5 }); };
  const moss = (k, d) => k.path(d, k.winter ? '#ffffff' : k.lg(k.season === 2 ? '#dccb86' : '#c3dc93', k.season === 2 ? '#b19a60' : '#8abb7f'), { s: k.winter ? INK : '#4f7a56', sw: .9, so: k.winter ? .22 : .45 });
  A.def('rock', {
    w: 1, h: 1, top: 8,
    draw(k) {
      const v = k.v % 3;
      if (v === 0) {
        sh(k, 2, -9, 22, 5.4);
        stone(k, 'M-19 -10C-22 -18 -17 -30 -8 -33C0 -36 8 -33 11 -26C15 -23 16 -14 14 -10Q-2 -6 -19 -10Z', 'M-15 -21C-13 -27 -8 -31 -3 -31.4C-6 -28 -10 -25 -15 -21Z', 'M3 -32Q0 -24 4 -19M4 -19Q9 -16 9 -11M4 -19L-3 -16');
        moss(k, 'M-12 -30.6C-7 -35 5 -35.4 9.6 -28.6C6 -27 5 -30 2 -28C-1 -25.6 -3 -30 -6 -28C-8 -26.6 -9 -30 -12 -30.6Z');
        stone(k, 'M9 -8C8 -14 12 -18 17 -17.6C22 -17 24 -12 22 -8Q15 -5.6 9 -8Z', 'M12 -12q2 -3.4 5 -3.6q-1 2.4 -5 3.6Z');
      } else if (v === 1) {
        sh(k, 1, -8.6, 23, 5);
        stone(k, 'M-6 -11C-8 -19 -2 -27 7 -27C16 -27 22 -19 20 -11Q8 -7 -6 -11Z', 'M-1 -18q3 -6 9 -6.6q-3 4.4 -9 6.6Z', 'M12 -26Q9 -20 13 -15');
        moss(k, 'M-.6 -24C4 -28.4 13 -28.4 17 -22C13 -20.6 12 -24 9 -22.4C6 -20.6 4 -24.6 -.6 -24Z');
        stone(k, 'M-22 -8C-23 -15 -17 -20 -10 -19C-3 -18.6 1 -13 -1 -8Q-12 -5 -22 -8Z', 'M-18 -12q2.4 -4.4 7 -4.6q-2 3 -7 4.6Z', 'M-7 -18Q-9 -14 -6 -11');
      } else {
        sh(k, 2, -9.4, 16, 5);
        stone(k, 'M-12 -10C-15 -20 -11 -38 -4 -43C1 -46 8 -43 10 -35C13 -26 14 -16 12 -10Q0 -6 -12 -10Z', 'M-9 -25C-8 -33 -5 -39 -1 -41C-2 -35 -5 -29 -9 -25Z', 'M4 -43Q1 -33 5 -26M5 -26Q9 -21 8 -13M5 -26L-1 -22');
        k.path(spark(-1, -17, 4.4), k.lit('#cfd6f5', '#ffe9a0'), { s: '#8f90b5', sw: .7 });
        moss(k, 'M-7 -39.6C-3 -45.6 6 -45 9 -37.6C6 -36.6 5 -39.6 2.4 -38C0 -36 -2 -40 -7 -39.6Z');
      }
      if (!k.winter) { blades(k, -17, -7); if (k.season === 0) blooms(k, [[15, -7]], 2.6, '#ffffff'); }
    }
  });
  const CRY = [[['#f3eeff', '#b9a8ee', '#8672cf'], ['#ffffff', '#d7ccff', '#a48df2'], '#6a5bb0', '#b9a2ff'], [['#fff3e6', '#ffb9c0', '#e67fa4'], ['#fffbe8', '#ffd3d0', '#ff9dbb'], '#a8557f', '#ffb0c4']];
  const prism = (k, x, y, w, h, a, C) => k.g(`translate(${x} ${y}) rotate(${a})`, () => {
    const c = i => k.lit(C[0][i], C[1][i]), w2 = w / 2;
    k.path(`M${-w2} 0V${f(-h * .74)}L${f(w * .06)} ${-h}L${w2} ${f(-h * .68)}V0Z`, k.lg(c(1), c(2)), { s: C[2], so: .75, sw: 1.1 });
    k.path(`M${-w2} 0V${f(-h * .74)}L${f(w * .06)} ${-h}L${f(-w * .08)} ${f(-h * .64)}V0Z`, k.lg(c(0), c(1)), { s: 0 });
    k.line(`M${-w2} ${f(-h * .74)}L${f(-w * .08)} ${f(-h * .64)}L${w2} ${f(-h * .68)}M${f(-w * .08)} ${f(-h * .64)}V-1`, k.lit('#ffffff', '#ffffff'), .9, { so: .8 });
  });
  A.def('crystal', {
    w: 1, h: 1, top: 18, light: [0, -30],
    draw(k) {
      const C = CRY[k.v % 2]; sh(k, 2, -9, 21, 5); glow(k, 0, -28, 32, C[3], .75);
      if (k.v % 2) { prism(k, 5, -11, 9, 30, 20, C); prism(k, -5, -11, 9, 26, -24, C); prism(k, 0, -10, 13, 44, -3, C); prism(k, 12, -9, 8, 17, 30, C); prism(k, -11, -9, 7, 15, -36, C); }
      else { prism(k, -7, -11, 10, 32, -20, C); prism(k, 8, -11, 9, 27, 24, C); prism(k, 1, -10, 14, 42, 4, C); prism(k, -12, -9, 8, 18, -34, C); prism(k, 13, -9, 7, 14, 32, C); }
      stone(k, 'M-20 -7C-21 -12 -15 -15 -10 -12.6C-6 -16 2 -15 4 -12C9 -15 18 -14 20 -8Q0 -3.6 -20 -7Z');
      k.path(spark(-17, -38, 3.6) + spark(19, -34, 3) + spark(9, -50, 2.4), k.lit('#fffaf0', '#fffbe0'), { s: C[2], sw: .6, so: .4 });
    }
  });
  A.def('stump', {
    w: 1, h: 1, top: 6,
    draw(k) {
      sh(k, 2, -9, 19, 5);
      k.path('M-13 -26C-12 -18 -14 -13 -19 -9.6C-14 -9 -11 -8 -8 -6.6Q-4 -9 -1 -6Q4 -8.6 8 -6.6Q12 -9 19 -9C14 -13 12 -18 13 -26Z', k.lh('#a57e66', '#c39a7b', '#9a7360', '#7a5a54'), { s: '#5b4449', so: .7 });
      k.line('M-7 -20Q-7 -13 -9 -9M0 -19V-10M7 -20Q7 -14 10 -10', '#6f5350', 1, { so: .5 });
      k.ell(0, -26, 13, 5.4, k.rg('#ffeecb', '#f0cf9f', '#d9ad7c'), { s: '#6f5350', so: .75 }); k.ell(0, -26, 8.4, 3.2, 'none', { s: '#b88a62', sw: 1, so: .8 }); k.ell(.4, -26, 3.8, 1.4, 'none', { s: '#b88a62', sw: 1, so: .8 });
      if (k.winter) k.path('M-12 -27.6Q-11 -33.4 0 -33.4Q12 -33.4 12.4 -27Q9 -24 6 -26.6Q3 -23.6 -1 -26.4Q-5 -23.6 -8 -26.4Q-10.6 -25.6 -12 -27.6Z', '#ffffff', { so: .25 });
      else {
        k.line('M-6 -27Q-7 -32 -5 -36', '#6d9f62', 1.4); k.path('M-5 -35.4Q-12 -35 -12 -40.6Q-5.6 -41 -5 -35.4ZM-5 -35.6Q-5 -42 1.6 -42Q2 -36 -5 -35.6Z', k.season === 2 ? '#efb665' : '#a9d282', { s: '#4d7a52', sw: .9 });
        k.path('M13.6 -8.6V-13h3V-8.6Z', '#fff6ea', { sw: .8 }); k.path('M10 -12.6Q11 -18 15 -18T20.4 -12.6Q15 -11 10 -12.6Z', '#e58c78', { s: '#8a4a48', sw: .9 }); blades(k, -17, -7);
      }
    }
  });
  const shroom = (k, x, y, s, c, t) => k.g(`translate(${x} ${y}) rotate(${t || 0}) scale(${s})`, () => {
    k.path('M-3.4 0C-2.4 -5 -2.6 -9 -2.6 -13H2.6C2.6 -9 2.4 -5 3.6 0Q0 1.8 -3.4 0Z', k.lh('#fffaf0', '#fff4e4', '#dccbd0'), { sw: 1 });
    k.path('M-10 -11C-11 -21 -5 -26 0 -26S11 -21 10 -11Q0 -7.6 -10 -11Z', k.rg(A.light(c, .55), c, A.dark(c, .22)), { s: A.dark(c, .5), so: .7 });
    k.path('M-8.6 -11Q0 -14 8.6 -11Q0 -8 -8.6 -11Z', '#fbe9dc', { s: 0, o: .9 }); k.ell(-4, -18.6, 2, 1.7, '#fffdf6', { s: 0 }); k.ell(3, -21.4, 1.7, 1.4, '#fffdf6', { s: 0 }); k.ell(5.4, -15.6, 1.6, 1.4, '#fffdf6', { s: 0 }); k.ell(-.4, -14.6, 1.2, 1, '#fffdf6', { s: 0 });
    if (k.winter) k.path('M-8.6 -19Q-6 -27.6 0 -27.6T8.6 -19Q5 -17 3 -20Q0 -16.6 -3 -20Q-6 -17 -8.6 -19Z', '#ffffff', { s: 0 });
  });
  A.def('mushroom', { w: 1, h: 1, top: 2, draw(k) { const c = k.v % 2 ? '#9d8fd6' : '#e27f70', d = k.v % 2 ? '#86b6e0' : '#eeb067'; sh(k, 1, -9, 20, 4.6); shroom(k, 9, -11, .78, d, 8); shroom(k, -3, -9, 1.08, c, -4); shroom(k, -14, -8, .56, d, -10); shroom(k, 15, -7, .48, c, 10); if (!k.winter) { blades(k, 3, -6.6); blades(k, -20, -6.6); } } });
  A.def('tuft', {
    box: [-10, -12, 20, 14],
    draw(k) {
      const P = [['#dceba0', '#7fb56e', '#5d9160'], ['#b4d784', '#5b9f63', '#3f7a58'], ['#f0dc98', '#c9a35a', '#94753f'], ['#ffffff', '#c3d5e2', '#8aa3b8']][k.season], v = k.v % 4;
      k.ell(.4, 0, 7, 1.7, '#5b5f95', { s: 0, o: .14 });
      const D = ['M-5 0Q-6 -5 -8.6 -7Q-3.6 -6 -2.4 -2Q-2.4 -8 -1 -11Q1.6 -7 1.4 -2Q3 -6.4 7.6 -7.6Q5 -4 5 0Q0 1.2 -5 0Z', 'M-4 0Q-4.4 -4 -7 -6Q-2.4 -5.4 -1.4 -2Q0 -7 3 -9Q2.6 -5 2.6 -2Q4 -4.6 7 -5Q5 -2.6 4.6 0Q0 1 -4 0Z', 'M-6 0Q-7 -3 -8.6 -4.4Q-4.6 -4.4 -4 -1.6Q-4 -6.6 -2.6 -9Q-.4 -6 -.6 -2Q1 -5.6 4 -7Q3.4 -3.6 3 -1.6Q5 -3.6 8 -3.6Q6 -2 6 0Q0 1.2 -6 0Z', 'M-3.6 0Q-3.6 -3.4 -5.6 -5Q-1.6 -4.6 -.8 -1.8Q.4 -5.6 2.4 -7Q2.6 -3.6 2 -1.8Q3.4 -3.2 5.6 -3.2Q4 -1.8 3.6 0Q0 .8 -3.6 0Z'][v];
      k.path(D, k.lg(P[0], P[1]), { s: P[2], sw: .8, so: .55 });
    }
  });
  const WILD = ['#ffffff', '#ffc4d2', '#ffe08a', '#c3b3ee', '#f59d86'];
  A.def('wildflower', {
    box: [-9, -14, 18, 16],
    draw(k) {
      const v = k.v % 5, s = k.season, c = s === 2 ? ['#ffe3b0', '#f0a08c', '#f2bd5a', '#b79bc9', '#e07a5c'][v] : WILD[v];
      k.ell(.4, 0, 6.6, 1.6, '#5b5f95', { s: 0, o: .14 });
      k.line('M0 0Q-1 -5 -.6 -9.6M-1.4 0Q-4 -3 -4.8 -5.6M1.4 0Q4 -3 5 -7', ['#74a964', '#4f8f5d', '#a88a4e', '#93a8b4'][s], 1.1);
      if (s === 3) { k.path('M-6.4 .4Q-4 -2.6 0 -2.4T6.4 .4Q0 1.8 -6.4 .4Z', '#ffffff', { sw: .7, so: .25 }); dots(k, [[-.6, -10], [-4.9, -6.2], [5.2, -7.6]], '#ffffff', 3); dots(k, [[-.6, -9.4], [-4.9, -5.6], [5.2, -7]], ['#b7c6d6', '#d8a3b4', '#cbb489', '#a99cc6', '#c99487'][v], 1.6); return; }
      if (v === 3) { for (const [x, y] of [[-.6, -9.6], [-4.8, -5.4], [5, -7]]) k.path(`M${x - 1.8} ${y + 2.6}Q${x - 2} ${y - 2} ${x} ${y - 3.4}Q${x + 2} ${y - 2} ${x + 1.8} ${y + 2.6}Z`, k.lg('#e3d8ff', c), { s: '#7a6ab0', sw: .7 }); }
      else blooms(k, [[-.6, -10, 3.3], [-4.8, -5.6, 2.7], [5, -7.2, 2.9]], 3, c, v === 2 ? '#e59a3f' : '#ffcf5e', { sw: .7, so: .6 });
      k.path('M-1.6 0Q-5 -.4 -6.4 -2.6Q-2.4 -3.4 -1.6 0ZM1.4 0Q4.6 -.2 6.4 -2.2Q2.6 -3.4 1.4 0Z', ['#9ccb7c', '#6caa6a', '#c4a660'][s], { s: 0 });
    }
  });
  A.def('pebble', {
    box: [-8, -8, 16, 10],
    draw(k) {
      const v = k.v % 3, p = (d, a) => { k.path(d, k.rg('#fffdfa', a || '#dedaeb', '#aeabc9'), { sw: .8 }); };
      k.ell(.6, 0, 6.8, 1.6, '#5b5f95', { s: 0, o: .15 });
      if (v === 0) { p('M-5 0C-6 -3.4 -3 -6 0 -5.6C3 -5.4 4 -2.6 3 0Q-1 1 -5 0Z'); p('M2 .4C1.6 -2 3.4 -3.4 5 -3C6.8 -2.6 7 -.8 6.2 .4Q4 1.2 2 .4Z', '#ead9d6'); }
      else if (v === 1) p('M-5.6 0C-6.4 -2.6 -3.6 -4.4 0 -4.4S6.4 -2.4 5.6 0Q0 1.4 -5.6 0Z', '#d9dcea');
      else { p('M-6.4 .2C-6.8 -2 -5 -3.4 -3.4 -3S-1.2 -1.2 -1.8 .2Q-4 1 -6.4 .2Z'); p('M-1 0C-1.8 -3 .4 -5 2.6 -4.6S6 -2.2 5.2 0Q2 1 -1 0Z', '#e6dcd3'); }
      if (k.winter) k.line(v === 2 ? 'M.6 -4.2Q2.4 -5.4 4 -3.6' : v ? 'M-3.4 -4Q0 -5.4 3.4 -4' : 'M-3 -4.8Q-.6 -6.6 1.6 -4.6', '#ffffff', 1.8);
    }
  });
  const wood = k => k.lg('#e8b98a', '#c98f63'), IRON = '#7c86a8';
  const iron = k => k.lh('#8d97ba', '#b9c1dc', '#6d769b');
  A.def('lamp', {
    w: 1, h: 1, top: 48, light: [0, -61],
    draw(k) {
      sh(k, 2, -10, 11, 3.6); glow(k, 0, -61, 26, '#ffe6a0', .8);
      k.path('M-7 -9.6Q-7 -13 -4 -14Q-2.4 -16 -2 -21H2Q2.4 -16 4 -14Q7 -13 7 -9.6Q0 -7.4 -7 -9.6Z', iron(k)); k.rect(-1.7, -50, 3.4, 32, 1.4, iron(k)); k.rect(-3, -24, 6, 3, 1.5, '#c9cfe6', { sw: 1 });
      k.line('M-2 -44Q-9 -44 -9 -49M2 -44Q9 -44 9 -49', IRON, 1.6); k.ell(-9, -50, 1.4, 1.4, gd(k), { sw: .8 }); k.ell(9, -50, 1.4, 1.4, gd(k), { sw: .8 });
      k.path('M-5.4 -52H5.4L8 -67H-8Z', k.lg(k.lit('#fff0bd', '#ffe384'), k.lit('#fffbea', '#fffbe0')), { s: '#66719a', sw: 1.3, so: 1 }); k.line('M-2 -53L-3 -66.4M2 -53L3 -66.4', '#8d97ba', 1);
      k.rect(-6.4, -53.6, 12.8, 3.6, 1.6, iron(k)); k.path('M-10 -66.6Q-5 -69 -3.4 -74Q0 -76.6 3.4 -74Q5 -69 10 -66.6Q0 -64.4 -10 -66.6Z', iron(k)); k.path(star(0, -78, 4), k.lit('#ffd877', '#fff0b0'), { s: '#a9793f', sw: .9 });
      if (k.winter) k.path('M-7.4 -68.6Q-4.6 -70.6 -3.4 -74.6Q0 -77 3.4 -74.6Q4.6 -70.6 7.4 -68.6Q5 -67.4 3.4 -70Q0 -67 -3 -70Q-5 -67.4 -7.4 -68.6Z', '#ffffff', { so: .2 });
    }
  });
  A.def('bench', {
    w: 1, h: 1, top: 6, seat: [0, -20],
    draw(k) {
      if (k.stage) return benchBack(k);
      sh(k, 1, -8.6, 23, 4.4); const slat = (x, y, w, h) => k.rect(x, y, w, h, 1.8, k.lg('#ffd9a0', '#eab06d'), { s: '#95623f', so: .75, sw: 1.1 });
      for (const x of [-17, 14]) k.path(`M${x} -20H${x + 3.6}L${x + 4} -8Q${x + 1.8} -6.8 ${x - .4} -8Z`, iron(k));
      k.line('M-18.4 -22L-20 -39M18.4 -22L20 -39', IRON, 2.6); slat(-21.4, -39.6, 42.8, 5.2); slat(-21, -33.4, 42, 5.2);
      k.rect(-20.6, -25.4, 41.2, 3, 1.2, '#b98058', { s: 0 }); slat(-21.6, -23.6, 43.2, 4); slat(-22.4, -19.8, 44.8, 4.2);
      for (const m of [-1, 1]) { k.path(`M${m * 22} -17V-26Q${m * 22} -30 ${m * 19} -30`, 'none', { s: '#6d769b', sw: 2.4, so: 1 }); k.ell(m * 22, -16.6, 1.6, 1.6, gd(k), { sw: .8 }); }
      k.path('M0 -39.4C-1.8 -41.6 -4.4 -39.4 -2.8 -37.4L0 -34.8L2.8 -37.4C4.4 -39.4 1.8 -41.6 0 -39.4Z', '#f3a3ab', { s: '#95623f', sw: .8 });
      if (k.winter) { k.path('M-21.6 -38.6Q-21 -43 -14 -42.4Q0 -44 14 -42.4Q21 -43 21.6 -38.6Q17 -36.6 13 -38.8Q7 -36 0 -38.8Q-7 -36.4 -13 -38.8Q-18 -36.6 -21.6 -38.6Z', '#ffffff', { so: .22 }); }
    }
  });
  function benchBack(k) {
    sh(k, 1, -8.6, 23, 4.4); const slat = (x, y, w, h) => k.rect(x, y, w, h, 1.8, k.lg('#f6c98c', '#d99e60'), { s: '#8a5a3a', so: .75, sw: 1.1 });
    for (const x of [-15.6, 12.8]) k.path(`M${x} -20H${x + 2.8}L${x + 3} -12.4Q${x + 1.4} -11.6 ${x - .2} -12.4Z`, iron(k));
    for (const m of [-1, 1]) { k.path(`M${m * 21.4} -20V-30Q${m * 21.4} -34 ${m * 18.6} -34`, 'none', { s: '#6d769b', sw: 2.4, so: 1 }); k.ell(m * 21.4, -20, 1.5, 1.5, gd(k), { sw: .8 }); }
    k.rect(-21.4, -27, 42.8, 3.6, 1.6, '#e2a766', { s: '#95623f', so: .6, sw: 1 }); k.rect(-21.8, -23.8, 43.6, 4.6, 1.8, k.lg('#eab06d', '#c98a50'), { s: '#95623f', so: .75, sw: 1.1 }); k.line('M-17 -14.6H17', IRON, 1.8);
    for (const x of [-18.4, 15.2]) k.path(`M${x} -35H${x + 3.2}L${x + 3.6} -7.6Q${x + 1.6} -6.4 ${x - .4} -7.6Z`, iron(k));
    slat(-21.6, -35.6, 43.2, 5.8); slat(-21.2, -28.8, 42.4, 5.8); for (const x of [-16.8, 16.8]) for (const y of [-32.7, -25.9]) k.ell(x, y, 1.1, 1.1, gd(k), { s: '#8a5a3a', sw: .6 });
    k.path('M0 -30.6C-1.8 -32.8 -4.4 -30.6 -2.8 -28.6L0 -26L2.8 -28.6C4.4 -30.6 1.8 -32.8 0 -30.6Z', '#e8939d', { s: '#8a5a3a', sw: .8, t: 'translate(0 -2.6)' });
    if (k.winter) k.path('M-21.8 -34.8Q-21 -39 -14 -38.4Q0 -40 14 -38.4Q21 -39 21.8 -34.8Q17 -32.8 13 -35Q7 -32.2 0 -35Q-7 -32.6 -13 -35Q-18 -32.8 -21.8 -34.8Z', '#ffffff', { so: .22 });
  }
  const curb = (k, x, y, w, h) => { k.rect(x, y, w, h, 7, k.lh('#c5c4e7', '#e5e1f5', '#c3c2e3')); k.rect(x, y - 4, w, h - 1, 7, '#fffdfa', { so: .5 }); k.rect(x + 3.4, y - 1.2, w - 6.8, h - 6.4, 5, k.winter ? '#f3f8fd' : k.lg('#a88270', '#8b6a60'), { s: '#6b5560', sw: .9, so: .35 }); };
  A.def('flowerbed', {
    w: 1, h: 1, top: 1,
    draw(k) {
      const v = k.v % 4, s = k.season, st = ['#7fb36a', '#5c9a63', '#97a05c', '#8fa9a8'][s];
      sh(k, 2, -10, 23, 9, .15); curb(k, -22, -25, 44, 21);
      if (s === 3) {
        k.path('M-18 -13Q-16 -24 -8 -23Q-2 -29 5 -24Q14 -26 18 -13Q0 -8 -18 -13Z', k.lg('#ffffff', '#e3edf6'), { so: .25 });
        for (const [x, y, c] of [[-11, -14, '#b99ad0'], [1, -12, '#9cc3b4'], [12, -14, '#d7a3c0']]) { k.path(bloom(x, y - 3, 6, 7), A.light(c, .5), { s: A.dark(c, .4), sw: .9, so: .6 }); k.path(bloom(x, y - 3.4, 3.6, 6), c, { s: A.dark(c, .4), sw: .7, so: .5 }); }
        dots(k, [[-5, -21], [-2.6, -19.6], [6.4, -20.6], [9, -22]], '#d8545a', 2.8); return;
      }
      k.path(puff([[-17, -12.6], [-19.4, -18], [-11, -23], [0, -21], [11, -23], [19.4, -18], [17, -12.6], [6, -11.4], [-6, -11.4]], .56), k.grad([['#e2efab', '#a9d08a', '#73a975'], ['#c8df93', '#82b877', '#4c8c69'], ['#efdf9e', '#c4b46c', '#93955e']][s], 'cx=".3" cy=".1" r="1"', 'radialGradient'), { s: '#47704f', sw: 1, so: .5 });
      const row = (g) => { [[-13, -22], [-4.4, -24], [4.4, -23], [13, -22.4]].forEach(p => g(p[0], p[1])); [[-9, -15], [0, -16], [9, -15]].forEach(p => g(p[0], p[1])); };
      if (v === 0) {
        const C = s === 2 ? ['#e88f5c', '#f3c565', '#c9605a'] : ['#f49aa9', '#ffd37a', '#f7f0f4']; let i = 0; row((x, y) => { const c = C[i++ % 3]; k.line(`M${x} ${Math.min(y + 9, -12)}V${y}`, st, 1.4); k.path(`M${x - 3.4} ${y - 5}Q${x - 1.6} ${y - 5} ${x} ${y - 7.4}Q${x + 1.6} ${y - 5} ${x + 3.4} ${y - 5}Q${x + 4} ${y + 1.4} ${x} ${y + 1.4}T${x - 3.4} ${y - 5}Z`, k.lg(A.light(c, .35), c), { s: A.dark(c, .5), sw: .9, so: .7 }); });
      } else if (v === 1) {
        const a = [], b = []; let i = 0; row((x, y) => (i++ % 2 ? a : b).push([x, y - 1])); blooms(k, a.concat([[-17, -17, 2.6], [17.6, -17, 2.6]]), 4, s === 2 ? '#ffdca6' : '#ffffff', '#f7bf4f', { s: '#8f90b5', sw: .8 }); blooms(k, b, 4, s === 2 ? '#e8a08a' : '#ffc9d6', '#f7bf4f', { sw: .8 });
      } else if (v === 2) {
        const c = s === 2 ? '#a98fc0' : '#a796e6'; row((x, y) => { k.line(`M${x} ${Math.min(y + 9, -12)}V${y}`, st, 1.4); k.path(`M${x} ${y - 9.6}Q${x + 3} ${y - 6} ${x + 2.8} ${y}Q${x} ${y + 2.4} ${x - 2.8} ${y}Q${x - 3} ${y - 6} ${x} ${y - 9.6}Z`, k.lg('#dcd2ff', c), { s: '#6656a6', sw: .9, so: .7 }); k.line(`M${x - 2} ${y - 2.6}h4M${x - 1.8} ${y - 5.4}h3.6`, '#7f6cc4', .8, { so: .6 }); });
      } else {
        row((x, y) => { k.line(`M${x} ${Math.min(y + 9, -12)}V${y}`, st, 1.6); k.path(bloom(x, y - 2.4, 5, 8), k.lg('#ffe48a', '#f6b84a'), { s: '#a86f35', sw: .8, so: .7 }); k.ell(x, y - 2.4, 2.2, 2.2, '#9a6442', { s: 0 }); });
      }
    }
  });
  A.def('hedge', {
    w: 1, h: 1, top: 1,
    draw(k) {
      const P = [['#e4f0aa', '#a8cf88', '#6fa87c', '#456d50'], ['#c9e092', '#7fb676', '#478a6c', '#2f5c4c'], ['#f3e39a', '#c8bd6a', '#8c9860', '#5f6a48'], ['#b5cfcc', '#7da5a6', '#527f89', '#456a7c']][k.season];
      sh(k, 1, -8.4, 25, 5);
      k.path('M-24 -10V-29Q-24 -36 -18 -36H18Q24 -36 24 -29V-10Q24 -7.4 21 -7.4H-21Q-24 -7.4 -24 -10Z', k.lg(P[1], P[1], P[2]), { s: P[3], sw: 1.3, so: .62 });
      k.path('M-23.4 -28Q-23.4 -35.4 -18 -35.4H18Q23.4 -35.4 23.4 -28Q20 -24 16 -26Q12 -22.6 8 -25.6Q4 -22.6 0 -25.6Q-4 -22.6 -8 -25.6Q-12 -22.6 -16 -26Q-20 -24 -23.4 -28Z', k.winter ? k.lg('#ffffff', '#e9f2f9') : k.lg(P[0], A.mix(P[0], P[1], .5)), { s: P[3], sw: .8, so: .3 });
      k.line('M-17 -17q2 2.6 4 0M-7 -13q2 2.6 4 0M-9 -20q2 2.6 4 0M3 -18q2 2.6 4 0M10 -13q2 2.6 4 0M14 -20q2 2.6 4 0', P[3], 1.1, { so: .45 });
      if (!k.winter) k.line('M-15 -31q2 -2 4.6 -1.6M-2 -31.6q2 -1.8 4.6 -1.4M11 -31q1.6 -1.8 4 -1.4', '#ffffff', 1.2, { so: .6 });
      if (k.season === 0) blooms(k, [[-13, -24], [5, -27], [16, -16], [-4, -15]], 2.8, '#fffafc');
      if (k.winter) dots(k, [[-12, -18], [-9.6, -16], [9, -17], [11.4, -19]], '#d8545a', 2.8); else { blades(k, -22, -7.4); blades(k, 21, -7.4); }
    }
  });
  A.def('lantern', {
    w: 1, h: 1, top: 38, light: [6, -45],
    draw(k) {
      sh(k, 0, -10, 13, 4); glow(k, 6, -45, 25, '#ffb877', .8);
      const w = () => k.lh('#b98867', '#d8a981', '#8f6552'), o = { s: '#5f4448', so: .75, sw: 1.1 };
      k.rect(-10.4, -66, 4.6, 57, 1.8, w(), o); k.rect(-14, -65, 28, 4.4, 2.2, w(), o); k.line('M-6 -52L3 -61', '#a0745a', 2.4); k.path('M-14.6 -65.4Q0 -72.6 15 -65.4Q0 -67.4 -14.6 -65.4Z', '#8b83c0'); k.path('M-13.4 -9Q-13 -14 -8 -14T-2.6 -9Q-8 -6.8 -13.4 -9Z', STONE(k));
      k.line('M6 -60.6V-56', '#6a5560', 1.3); k.rect(2, -57, 8, 3, 1.2, '#8a5a52', { sw: 1 });
      k.path('M1.4 -54.4C-6.6 -52 -6.6 -39 1.4 -36.4H10.6C18.6 -39 18.6 -52 10.6 -54.4Z', k.grad([k.lit('#ffd9b0', '#fff6cf'), k.lit('#f79a7c', '#ffc071'), k.lit('#dd6d62', '#f58a55')], 'cx=".42" cy=".45" r=".7"', 'radialGradient'), { s: '#9b4748', sw: 1.2, so: .8 });
      k.line('M3 -54Q-1.4 -45 3 -36.8M9 -54Q13.4 -45 9 -36.8M6 -54.4V-36.6', k.lit('#c95a55', '#e87c4c'), .9, { so: .6 }); k.path(star(6, -45, 4), k.lit('#fff1cc', '#fffbe4'), { s: 0 });
      k.rect(2, -37, 8, 3, 1.2, '#8a5a52', { sw: 1 }); k.line('M4.4 -34v5M6 -34v7M7.6 -34v5', '#e8b75f', 1.3);
      if (k.winter) k.path('M-14.6 -65.4Q-13 -71.4 0 -73Q13 -71.4 15 -65.4Q10 -63.4 6 -66.4Q0 -64 -5 -66.6Q-10 -63.8 -14.6 -65.4Z', '#ffffff', { so: .22 }); else blades(k, 1, -8);
    }
  });
  A.def('flag', {
    w: 1, h: 1, top: 52,
    draw(k) {
      const c = [['#e98b7c', '#fff6ea', '#f6cf74'], ['#7fb0d8', '#fffdfa', '#ffd9e0'], ['#a596d8', '#fff8ec', '#9fd0b4']][k.v % 3];
      sh(k, 1, -10, 11, 3.6); k.path('M-14 -9.4Q-14 -14 -8 -14.6Q-2 -14 -2 -9.4Q-8 -7 -14 -9.4Z', STONE(k)); k.rect(-9.6, -80, 3.2, 67, 1.5, k.lh('#e6e4f2', '#ffffff', '#b5b3d4')); k.ell(-8, -82, 3.2, 3.2, GOLD(k), { s: '#a9793f' });
      const D = 'M-6.4 -78C2 -83 8 -72 25 -78L19.4 -65L25 -52C8 -46 2 -57 -6.4 -52Z', cl = k.clip(D), w = (y, h, col) => k.path(`M-6.4 ${y}C2 ${y - 5} 8 ${y + 6} 25 ${y}V${y + h}C8 ${y + h + 6} 2 ${y + h - 5} -6.4 ${y + h}Z`, col, { s: 0, clip: cl });
      w(-78, 9, c[0]); w(-69.4, 9, c[1]); w(-60.8, 8.8, c[0]);
      k.path('M4 -78.6C9 -77 14 -74.6 14 -74.8V-49.4C9 -49.2 6 -51.6 4 -53Z', '#3b3a63', { s: 0, o: .1 });
      k.path(D, 'none', { so: .62 });
      k.path(star(6.6, -65, 7), k.lit(c[2], '#ffe9a0'), { s: A.dark(c[2], .45), sw: 1, so: .7 });
      k.line('M-6 -49L-1 -14', '#c9b8a8', 1); [[-5.2, -44, c[2]], [-4, -35.6, c[0]], [-2.8, -27, c[1]]].forEach(([x, y, q]) => k.path(`M${x} ${y}l1 7L${x + 6.4} ${y + 4.6}Z`, q, { sw: .9 }));
      if (!k.winter) blades(k, -15, -8);
    }
  });
  A.def('mailbox', {
    w: 1, h: 1, top: 22,
    draw(k) {
      sh(k, 1, -9.4, 14, 4); const r = ['#e27f70', '#6f9fc9', '#7bb39a'][k.v % 3], o = { s: A.dark(r, .55), so: .8, sw: 1.2 };
      k.rect(-10, -13.6, 20, 5.6, 2, iron(k)); k.rect(-8.6, -38, 17.2, 26, 2, k.lh(A.dark(r, .12), A.light(r, .3), r, A.dark(r, .22)), o); k.rect(-8.6, -20, 17.2, 3, 0, '#fffaf0', { sw: .8 });
      k.path('M-11 -37Q-10 -47 0 -47T11 -37Q0 -33.6 -11 -37Z', k.rg(A.light(r, .45), r, A.dark(r, .2)), o);
      k.path('M-6 -37L-4.4 -44.6L7 -42L5.4 -34.6Z', '#fffdf6', { sw: 1, t: 'translate(0 7)' }); k.line('M-4.2 -37L.4 -31.8L6.6 -34.8', '#b9a9b6', .9, { so: .8 });
      k.rect(-6.6, -31.4, 13.2, 3, 1.5, '#5b4458', { s: 0 }); k.path('M0 -24.4C-1.6 -26.6 -4 -24.4 -2.6 -22.6L0 -20.6L2.6 -22.6C4 -24.4 1.6 -26.6 0 -24.4Z', '#ffe9ae', { s: 0 });
      k.g('translate(4 -47)', () => { k.path('M-5 0C-7 -5 -3 -8.4 1 -7.6C3 -10.4 7.4 -9.4 7.4 -6L10 -5L7.2 -3.8C6.4 0 0 2.4 -5 0Z', k.rg('#ffffff', '#cfe6f6', '#8db9dc'), { s: '#4f7397', sw: 1 }); k.line('M-2 -4Q1 -1.6 3 -4.4', '#6a9cc4', 1); dots(k, [[5, -6.6]], '#3d4468', 1.5); k.path('M7.4 -6L10.4 -4.9L7.2 -3.9Z', '#f2ab55', { s: 0 }); });
      if (k.winter) k.path('M-10.4 -39Q-9 -48.6 -1 -48.4Q-3 -45 -1 -42Q-4 -39 -6 -41.6Q-8 -37.6 -10.4 -39Z', '#ffffff', { so: .22 }); else { blades(k, -13, -8); blades(k, 12, -8.6); }
    }
  });
  A.def('foodcart', {
    w: 1, h: 1, top: 32, light: [0, -38],
    draw(k) {
      const c = ['#e58a7a', '#7fb8b0', '#a596d8'][k.v % 3]; sh(k, 1, -8.6, 25, 5);
      for (const x of [-18.6, 16]) k.rect(x, -56, 2.6, 32, 1.2, k.lh('#ffffff', '#c9c7e2'), { sw: 1 });
      k.rect(-17, -46, 34, 18, 2, k.lg(k.lit('#ffe9bd', '#ffd27a'), k.lit('#fff7e2', '#fff0bd')), { s: '#a9793f', sw: .9, so: .5 });
      const S2 = { s: k.lit('#9a6a72', '#a9606a'), sw: .9, so: .8 };
      k.path(puff([[-14, -34], [-14, -40], [-9, -42], [-5, -38], [-7, -33]], .6), k.lit('#ffc4d6', '#ffb3cc'), S2); k.line('M-10 -33V-28', k.lit('#fffaf0', '#fff4da'), 1.8);
      k.path('M-3 -34H3L0 -27.6Z', k.lit('#e8b06a', '#eaa85c'), S2); k.path(puff([[-3.4, -34], [-3, -38.6], [0, -41], [3, -38.6], [3.4, -34]], .56), k.lit('#fff6e2', '#fff8e6'), S2);
      for (const [x, q, n] of [[8, '#9fd2ec', '#8fd0f5'], [13, '#ffe08a', '#ffe27a']]) { k.line(`M${x} -36V-28`, k.lit('#fffaf0', '#fff4da'), 1.4); k.ell(x, -37.6, 3, 3, k.lit(q, n), S2); k.line(`M${x - 1.4} -37.6a1.4 1.4 0 1 1 1.4 1.4`, k.lit('#ffffff', '#ffffff'), .9); }
      k.path('M-22 -28H22V-16Q22 -12.6 18 -12.6H-18Q-22 -12.6 -22 -16Z', k.lg('#fffaf2', '#f3e2dc')); k.rect(-24, -30, 48, 4.4, 2, '#fffdfa'); k.path('M-20.6 -22.6Q-15.4 -17 -10.3 -22.6T0 -22.6T10.3 -22.6T20.6 -22.6', 'none', { s: c, sw: 2, so: 1 });
      k.awning(-22, -58, 44, 13, c, 6); k.path(star(0, -64, 5), k.lit('#ffd877', '#fff0b0'), { s: '#a9793f', sw: 1 });
      k.line('M22 -24Q27 -25 29 -22', '#9a7361', 2.4);
      for (const x of [-12, 12]) { k.ell(x, -11.6, 6.4, 6.4, '#fff1da', { s: '#8f6552', sw: 2, so: 1 }); k.line(`M${x - 5} -11.6h10M${x} -16.6v10M${x - 3.6} -15.2l7.2 7.2M${x + 3.6} -15.2l-7.2 7.2`, '#b98867', 1); k.ell(x, -11.6, 1.8, 1.8, gd(k), { sw: .8 }); }
      if (k.winter) k.path('M-24 -61Q-22 -66 -14 -65.4Q-8 -67 -5 -64Q0 -61 5 -64Q12 -67 18 -65Q24 -65 24 -61Q18 -57.6 13 -60.6Q6 -57 0 -60.4Q-6 -57 -13 -60.6Q-19 -58 -24 -61Z', '#ffffff', { so: .22 });
    }
  });
  A.def('cafetable', {
    w: 1, h: 1, top: 34, seat: [-15, -19], seat2: [15, -19],
    draw(k) {
      const c = ['#e58a7a', '#7fb0d8', '#8fc0a0'][k.v % 3]; if (k.stage < 2) sh(k, 1, -9, 24, 5);
      const chair = m => { const X = x => f(x * m); k.line(`M${X(20.4)} -9L${X(19)} -19L${X(21.6)} -34M${X(10)} -9L${X(11)} -19`, '#7c86a8', 1.8); k.g(`rotate(${m * 7} ${m * 20} -20)`, () => k.rect(m * 20.4 - 2, -37, 4, 17, 2, wood(k), { s: '#95623f', so: .75, sw: 1.1 })); k.rect(m > 0 ? 9 : -21, -21, 12, 3.6, 1.8, A.light(c, .3), { s: A.dark(c, .5), sw: 1.1 }); };
      if (k.stage < 2) { chair(-1); chair(1); } if (k.stage === 1) return;
      k.rect(-1.2, -58, 2.4, 34, 1, k.lh('#ffffff', '#c9c7e2'), { sw: 1 });
      k.path('M-6 -9Q-2 -10.6 -1.6 -14V-24H1.6V-14Q2 -10.6 6 -9Q0 -7.2 -6 -9Z', iron(k)); k.ell(0, -23, 11.4, 3.4, '#d5d2ea'); k.ell(0, -24.6, 11.4, 3.4, '#fffdfa');
      k.path('M-7.6 -29.6H-2.4L-3 -25.4Q-5 -24.6 -7 -25.4Z', '#fffdfa', { sw: .9 }); k.line('M-2.4 -28.6q2.4 .4 .2 2.4', '#7c86a8', .9); k.path('M2.6 -25.4L3.2 -29.4Q6 -31.6 8.4 -29.4L8.8 -25.4Q5.6 -24.4 2.6 -25.4Z', '#f4b6c2', { s: '#9a5a72', sw: .9 }); dots(k, [[5.8, -31]], '#d8545a', 2.2);
      const n = 6, W = 25, y0 = -50; for (let i = 0; i < n; i++) { const a = -W + 2 * W * i / n, b = a + 2 * W / n; k.path(`M0 -69Q${f(a * .72)} -66 ${f(a)} ${y0}Q${f((a + b) / 2)} ${y0 - 3.6 + 7} ${f(b)} ${y0}Q${f(b * .72)} -66 0 -69Z`, i % 2 ? '#fffaf4' : k.lg(A.light(c, .25), c), { sw: 1.1 }); }
      k.ell(0, -70, 1.9, 1.9, gd(k), { sw: .9 });
      if (k.winter) k.path('M-15 -61Q-8 -69.4 0 -70T15 -61Q11 -57.6 8 -61Q4 -56.6 0 -61Q-4 -57 -8 -61Q-11.6 -57.6 -15 -61Z', '#ffffff', { so: .22 });
    }
  });
  A.def('signpost', {
    w: 1, h: 1, top: 30,
    draw(k) {
      sh(k, 1, -9.6, 12, 3.8); const o = { s: '#5f4448', so: .7, sw: 1.1 }; k.rect(-2.4, -61, 4.8, 52, 1.8, k.lh('#b98867', '#d8a981', '#8f6552'), o); k.path('M-3.6 -60Q-2 -65.4 0 -65.4T3.6 -60Z', '#8b83c0');
      const arrow = (m, y, w, c, t) => k.g(`translate(0 ${y}) rotate(${t}) scale(${m} 1)`, () => { k.path(`M-8 -5H${w - 6}L${w} 0L${w - 6} 5H-8Q-10 0 -8 -5Z`, k.lg(A.light(c, .3), c), { s: A.dark(c, .55), so: .75, sw: 1.2 }); dots(k, [[-5, 0]], A.dark(c, .35), 1.4); });
      arrow(1, -53, 24, '#8fc0dc', -3); arrow(-1, -41, 24, '#f3b0a4', -4); arrow(1, -29.6, 20, '#f6d38a', 3);
      k.path(star(9, -53.4, 3.6), '#fffdfa', { s: 0 }); k.path('M-9 -42C-10.4 -44 -13 -42 -11.6 -40L-9 -38L-6.4 -40C-5 -42 -7.6 -44 -9 -42Z', '#fffdfa', { s: 0 }); k.path('M5 -28v-3.6l3.4 -2.6 3.4 2.6v3.6Z', '#fffdfa', { s: 0 });
      if (k.winter) k.path('M-7.6 -59.4Q-2 -61 8 -60Q15 -61.4 17 -59.6Q8 -56 -7.6 -57Z', '#ffffff', { so: .2 }); else { k.bush(-6, -8, 13, 8); k.bush(6, -7, 11, 7); if (k.season < 2) blooms(k, [[-7, -12], [6, -11]], 2.8, '#ffffff'); }
    }
  });
  A.def('beehive', {
    w: 1, h: 1, top: 20,
    draw(k) {
      sh(k, 1, -9, 19, 4.6); const o = { s: '#5f4448', so: .7, sw: 1.1 };
      for (const x of [-13, 10]) k.rect(x, -18, 3.4, 10, 1.2, '#a57a60', o); k.rect(-17, -21, 34, 4.6, 2, wood(k), o);
      const R = [[14, -21], [14.6, -26.4], [13.6, -31.8], [11.2, -37], [7.4, -41.6]]; R.forEach(([w, y], i) => k.rect(-w, y - 5.8, 2 * w, 6.4, 3.2, k.lh('#d99a48', '#ffdf90', '#f6c566', '#c98a42'), { s: '#94602f', so: .7, sw: 1.1 }));
      k.ell(0, -48, 3, 2.4, '#ffdf90', { s: '#94602f', so: .7 }); k.path('M-4 -21.4V-25A4 4 0 0 1 4 -25V-21.4Z', '#6b4238', { s: '#94602f', so: .9 });
      k.path('M6 -31.6Q8.6 -31 8.4 -27Q8.4 -24.6 10 -24.6T11.6 -27.6L12.4 -31.6Z', '#ffb93e', { s: '#b9742f', sw: .9, so: .7 });
      const bee = (x, y, m) => k.g(`translate(${x} ${y}) scale(${m} 1)`, () => { k.ell(-.6, -2.8, 2.6, 1.9, '#eef7ff', { s: '#8aa0c4', sw: .7, t: 'rotate(-24)' }); k.ell(0, 0, 3.6, 2.6, '#ffd35e', { s: '#6b4a34', sw: .9, so: .9 }); k.line('M-.9 -2.2v4.4M1.3 -2v4', '#6b4a34', 1.1); });
      bee(-20, -38, 1); bee(20, -45, -1); bee(-9, -53, -1); k.line('M-24 -36q-3 2 -5 -1M24.6 -44q2.4 2.6 5 1', '#c79a4e', .9, { dash: '1.6 2' });
      if (k.winter) k.path('M-10 -40Q-8 -50.6 0 -51T10 -40Q7 -37 5 -41Q0 -36 -4 -41Q-7 -37 -10 -40Z', '#ffffff', { so: .22 }); else { blooms(k, [[-19, -10], [18, -9]], 3, '#ffc4d2'); blades(k, -14, -7); }
    }
  });
  A.def('archway', {
    w: 1, h: 1, top: 48,
    draw(k) {
      const s = k.season, o = { sw: 1.1 }; sh(k, -18, -9.6, 7, 3); sh(k, 19, -9.6, 7, 3);
      for (const x of [-21.4, -14.4, 11.8, 18.8]) k.rect(x, -56, 2.6, 47, 1, k.lh('#ffffff', '#cfcce6'), o);
      let d = ''; for (let i = 0; i < 5; i++) for (const x of [-19, 14.2]) d += `M${x} ${-16 - i * 8}h5`; k.line(d, '#c3c0de', 1.6);
      k.path('M-21.4 -54A21.4 21.4 0 0 1 21.4 -54H11.8A11.8 11.8 0 0 0 -11.8 -54Z', k.lg('#ffffff', '#e3e0f2'), o);
      const P = s === 2 ? ['#ffdf9c', '#ea9d5e', '#b9604f', '#82483f'] : LEAF[s], V = (p, hi) => { k.path(puff(p), body3(k, P), { s: P[3], sw: 1.2, so: .6 }); };
      V([[-26, -50], [-24, -61], [-16, -70], [-6, -76], [6, -76], [16, -70], [24, -61], [26, -50], [17, -47], [12, -55], [5, -61], [-5, -61], [-12, -55], [-17, -47]]);
      V([[-24, -34], [-26, -43], [-20, -49], [-13, -44], [-14, -35], [-19, -31]]); V([[14, -29], [13, -38], [20, -42], [26, -36], [24, -28], [19, -26]]); V([[-24, -11], [-25, -19], [-18, -23], [-11, -18], [-11, -10]]); V([[11, -10], [12, -17], [18, -20], [25, -16], [25, -10]]);
      if (s === 3) { snow(k, [[-26, -50], [-24, -61], [-16, -70], [-6, -76], [6, -76], [16, -70], [24, -61], [26, -50]], .7); dots(k, [[-20, -40], [-17.6, -38], [19, -34], [21.6, -32], [-18, -16], [18, -14], [-20, -53], [21, -52]], '#d8545a', 3); }
      else {
        const C = [['#ffb7c8', '#ffffff'], ['#f58fa6', '#fff0c4'], ['#fff0d0', '#d9605c']][s];
        blooms(k, [[-20, -56], [-3, -70, 4.2], [14, -65], [-18, -43], [21, -34], [-16, -15]], 3.8, C[0]); blooms(k, [[-12, -66], [6, -67], [22, -54], [-22, -36], [17, -30], [18, -14], [-22, -17]], 3, C[1]);
        if (s === 0) dots(k, [[-5, -8], [3, -11], [8, -7]], '#ffc3d3', 2.2);
      }
    }
  });
  A.def('well', {
    w: 1, h: 1, top: 48, light: [0, -29],
    draw(k) {
      const c = '#8f86bd', o = { s: '#5f4448', so: .7, sw: 1.1 }; sh(k, 2, -10, 21, 5.4); glow(k, 0, -31, 22, '#ffe6a0', .6);
      for (const x of [-15.4, 12]) k.rect(x, -58, 3.4, 32, 1.2, k.lh('#d8a981', '#a0745a'), o); k.rect(-17, -50, 34, 3, 1.5, wood(k), o);
      k.path('M-17 -29V-14A17 6.4 0 0 0 17 -14V-29Z', k.lh('#cfcbe6', '#fffdfa', '#efebf6', '#bcb8da')); k.line('M-16.6 -21.6A17 6.4 0 0 0 16.6 -21.6M-9 -24v6.6M3 -22.6v7M11 -24v6.8M-3 -16v7M-12.4 -17.4v6.4M8 -16.4v6.8', '#a3a1c6', 1, { so: .75 });
      k.ell(0, -29, 17.6, 6.6, '#fffdfa'); k.ell(0, -28.6, 13, 4.4, k.lg(k.lit('#5f8fc9', '#5f7fe0'), k.lit('#9fd4f0', '#ffe9a0')), { s: '#7a86ae', sw: 1 }); k.path(spark(-5, -28.4, 3.2) + spark(6, -27.4, 2.4), k.lit('#ffffff', '#fffbe0'), { s: 0 });
      k.line('M0 -47V-39', '#b99a74', 1.4); k.path('M-4.6 -39H4.6L3.6 -31Q0 -30 -3.6 -31Z', k.lh('#d8a981', '#a0745a'), o); k.line('M-4.2 -35.6H4.2', '#7c86a8', 1.2); k.line('M-4.4 -39Q0 -44 4.4 -39', '#7c86a8', 1.1);
      k.path('M-24 -56L-14 -73Q-13 -75 -10 -75H10Q13 -75 14 -73L24 -56Q12 -53.6 0 -53.6T-24 -56Z', k.lg(A.light(c, .28), c, A.dark(c, .2))); k.line('M-9 -73.6L-14 -56M0 -74V-55M9 -73.6L14 -56M-19 -64.6Q0 -62 19 -64.6', A.light(c, .5), 1, { so: .55 }); if (k.winter) k.snowcap(-16, -77, 32, 12);
      k.path(star(0, -78.4, 4.2), k.lit('#ffd877', '#fff0b0'), { s: '#a9793f', sw: .9 });
      if (!k.winter) { k.bush(-17, -8, 12, 8); if (k.season < 2) blooms(k, [[-18, -12], [18, -9]], 2.8, '#ffc4d2'); blades(k, 16, -7); } else k.bush(-17, -8, 12, 7);
    }
  });
  const water = k => k.winter ? k.lg('#c4dcf0', '#eef7fd') : k.lg('#6ea6e4', '#9fd3f3'), FALL = k => k.lit(k.winter ? '#ffffff' : '#e6f6ff', '#c9e4ff');
  A.def('fountain', {
    w: 2, h: 2, top: 26, spray: [0, -92], light: [0, -40],
    draw(k) {
      const F = FALL(k); k.ell(3, -24, 47, 21, '#5b5f95', { s: 0, o: .17 });
      k.path('M-43 -34V-26A43 20 0 0 0 43 -26V-34Z', k.lh('#bdbbe0', '#e8e5f6', '#dcd8f0', '#b9b7dc')); k.line('M-26 -16.4V-10M-9 -13V-6.6M9 -13V-6.6M26 -16.4V-10', '#a3a1c6', 1, { so: .6 });
      k.ell(0, -34, 43, 20, '#fffdfa'); k.ell(0, -33.4, 36.6, 15.6, water(k), { s: '#6f8fc4', sw: 1.2, so: .7 }); k.path('M-36.4 -34A36.6 15.6 0 0 1 36.4 -34A38 13 0 0 0 -36.4 -34Z', '#4a77bd', { s: 0, o: .35 });
      k.line('M-27 -28q5 -2.4 9 0M17 -26q5 -2.4 9 0M-14 -22q4 -2 7 0M20 -36q4 -1.6 8 0M-31 -36q4 -1.6 8 0', '#ffffff', 1.4, { so: .7 });
      k.ell(0, -31, 11, 4.4, '#dcd8ee'); k.path('M-9 -32Q-4.6 -36 -4.6 -44Q-5 -52 -11 -56H11Q5 -52 4.6 -44Q4.6 -36 9 -32Q0 -28.4 -9 -32Z', STONE(k));
      k.path('M-23 -62Q-19 -52 0 -52T23 -62Z', k.lh('#c9c6e4', '#fffdfa', '#c1bede')); k.ell(0, -62, 23, 6.6, '#fffdfa'); k.ell(0, -61.8, 18.6, 4.4, water(k), { s: '#6f8fc4', sw: 1, so: .6 });
      k.path('M-5.4 -61Q-2.6 -66 -3 -73H3Q2.6 -66 5.4 -61Q0 -59.6 -5.4 -61Z', STONE(k)); k.path('M-12.6 -78Q-10 -71.6 0 -71.6T12.6 -78Z', k.lh('#c9c6e4', '#fffdfa', '#c1bede')); k.ell(0, -78, 12.6, 3.8, '#fffdfa'); k.ell(0, -77.8, 9.4, 2.4, water(k), { s: '#6f8fc4', sw: .9, so: .6 });
      k.path('M-2.6 -78Q-1.6 -82 -1.6 -84H1.6Q1.6 -82 2.6 -78Z', STONE(k), { sw: 1 }); k.path(star(0, -90, 7), k.lit('#ffdc84', '#fff0b0'), { s: '#a9793f', sw: 1 });
      if (k.winter) {
        const ice = (L, w) => k.path(L.map(([x, y, h]) => `M${x - w} ${y}L${x} ${y + h}L${x + w} ${y}Z`).join(''), k.lg('#ffffff', '#bfe0f5'), { s: '#7fa6cf', sw: .8 }); ice([[-10, -76, 7], [-6, -74.6, 10], [6, -74.6, 9], [10.4, -76, 7]], 1.6); ice([[-20, -59, 9], [-15, -57, 14], [-9.6, -56, 9], [10, -56, 10], [15.4, -57, 14], [20, -59, 8]], 2);
        k.path('M-23 -62.6Q-20 -68 -10 -67.6L-7 -63Q-12 -58.6 -16 -62Q-19 -59.6 -23 -62.6ZM10 -67.4Q21 -67.6 23 -62.4Q18 -59.6 14 -62.4Q10 -61 10 -67.4Z', '#ffffff', { so: .22 }); k.path('M-42.6 -35Q-38 -48 -18 -52Q-12 -52 -14 -48.4Q-30 -45 -35 -36Q-39 -31 -42.6 -35ZM42.6 -34Q41 -44 26 -50Q20 -50.6 22 -47.4Q33 -43 36 -35Q39.6 -30 42.6 -34Z', '#ffffff', { so: .2 });
      } else {
        k.line('M-11.6 -77.6Q-15 -73 -15 -63M11.6 -77.6Q15 -73 15 -63M-5 -75Q-6.6 -70 -6.6 -61.6M5 -75Q6.6 -70 6.6 -61.6', F, 2, { so: .9 }); k.line('M-22 -61Q-28 -53 -28 -35M22 -61Q28 -53 28 -35M-15 -57.6Q-19 -48 -19 -28M15 -57.6Q19 -48 19 -28', F, 2.6, { so: .9 }); k.line('M-7 -56.4Q-9 -46 -9 -25M7 -56.4Q9 -46 9 -25', F, 2.2, { so: .8 });
        for (const [x, y] of [[-28, -34], [28, -34], [-19, -27], [19, -27], [-9, -24], [9, -24]]) k.ell(x, y, 4.4, 1.6, '#ffffff', { s: 0, o: .85 });
        k.line('M0 -97Q-7 -101 -10 -93M0 -97Q7 -101 10 -93M-1.6 -98Q-3 -103 -5 -103M1.6 -98Q3 -103 5 -103', F, 1.6, { so: .9 });
        if (k.season === 0) dots(k, [[-22, -39], [12, -42], [30, -31], [-3, -21]], '#ffc3d3', 2.8); if (k.season === 2) dots(k, [[-22, -39], [12, -42], [30, -31], [-3, -21]], '#ee9a5c', 3);
      }
    }
  });
  A.def('pond', {
    w: 2, h: 2, top: 4,
    draw(k) {
      const s = k.season, D = 'M-40 -36C-43 -52 -28 -65 -8 -65C6 -68 38 -66 41 -46C44 -30 34 -13 12 -13C2 -9 -36 -10 -40 -36Z';
      k.ell(2, -35, 48, 30, '#5b5f95', { s: 0, o: .13 }); k.path(D, k.winter ? '#f6faff' : ['#b9d68f', '#8dbd7b', '#d0bd7a'][s], { s: '#5c8060', sw: 7, so: k.winter ? .16 : .3 });
      k.path(D, k.winter ? k.lg('#bcd7ee', '#e6f3fb') : k.lg('#6ba3df', '#8cc6ee', '#b4e2f2'), { s: '#5f86b8', sw: 1.4, so: .7 }); k.path('M-39.6 -38C-41 -52 -27 -64 -8 -64C6 -67 37 -65 40.4 -46C32 -58 8 -61 -8 -58C-22 -58 -35 -50 -39.6 -38Z', '#3f6fb4', { s: 0, o: .3 });
      const st = L => L.forEach(([x, y, r]) => { k.ell(x, y, r, r * .68, k.rg('#fffdfa', '#e4e1f0', '#b7b4d3'), { sw: 1 }); if (k.winter) k.path(`M${f(x - r * .8)} ${f(y - r * .2)}Q${x} ${f(y - r * 1.1)} ${f(x + r * .8)} ${f(y - r * .2)}Q${x} ${f(y + r * .1)} ${f(x - r * .8)} ${f(y - r * .2)}Z`, '#ffffff', { s: 0 }); });
      st([[-39, -48, 5], [-33, -56, 4], [40, -52, 5], [35, -60, 3.8]]);
      if (!k.winter) { k.line('M-34 -26q5 -2 9 0M22 -18q5 -2 9 0M8 -26q4 -1.6 8 0M-6 -44q4 -1.6 8 0', '#ffffff', 1.3, { so: .65 }); }
      const o = { s: '#6b4a48', so: .75, sw: 1.1 }; k.ell(2, -43, 27, 4.4, '#2f5590', { s: 0, o: .24 });
      k.line('M-24 -59Q2 -78 28 -59', '#a9604f', 2.2); k.path('M-31 -46Q2 -72 35 -46L33 -39.4Q2 -61 -29 -39.4Z', k.lg('#f0b094', '#d58671'), o); let d = ''; for (let i = 1; i < 11; i++) { const t = i / 11, x = -31 + 66 * t, y = -46 - 52 * t * (1 - t); d += `M${f(x)} ${f(y + .6)}L${f(-29 + 62 * t)} ${f(-39.4 - 43.2 * t * (1 - t))}`; } k.line(d, '#a9604f', 1, { so: .7 });
      k.path('M-29 -57Q2 -80 33 -57', 'none', { s: '#8f4f48', sw: 4, so: 1 }); k.path('M-29 -57Q2 -80 33 -57', 'none', { s: '#e79a82', sw: 2.2, so: 1 }); for (const [x, y] of [[-29, -44], [-14, -52.6], [2, -55.6], [18, -52.6], [33, -44]]) { k.rect(x - 1.7, y - 15.4, 3.4, 16, 1.4, '#e08f79', o); k.ell(x, y - 16, 2, 1.8, gd(k), { sw: .9 }); }
      if (k.winter) { k.path('M-31 -58Q2 -84 35 -58Q2 -77 -31 -58Z', '#ffffff', { so: .2 }); k.line('M-20 -30l8 4l3 -3M10 -26l7 -3l8 5M-6 -20l6 -2', '#ffffff', 1.3, { so: .9 }); k.path('M-34 -26Q-28 -31 -20 -28Q-14 -24 -20 -21Q-32 -20 -34 -26ZM16 -20Q22 -24 29 -22Q32 -19 26 -17Q18 -16 16 -20Z', '#ffffff', { s: 0, o: .85 }); }
      else {
        const pad = (x, y, r, a) => { k.path(`M${x} ${y}L${f(x + r * Math.cos(a))} ${f(y + r * .5 * Math.sin(a))}A${r} ${f(r * .5)} 0 1 1 ${f(x + r * Math.cos(a + .7))} ${f(y + r * .5 * Math.sin(a + .7))}Z`.replace(' 0 1 1 ', ' 0 1 0 '), k.rg(...[['#dff0a6', '#9dcf86', '#64a476'], ['#c2e08e', '#74b374', '#3f8a69'], ['#eed98e', '#bcae62', '#87905a']][s]), { s: '#2f5c4c', sw: 1, so: .6 }); };
        pad(-21, -31, 8.4, .3); pad(-8, -22, 7, 2.4); pad(21, -29, 8, 1); pad(9, -18.6, 5.6, 3.6); pad(31, -35, 4.6, 2);
        const lotus = (x, y, r, c) => { const pt = (a, l, w, q) => { const X = x + Math.sin(a) * l, Y = y - Math.cos(a) * l * .92, nx = Math.cos(a) * w, ny = Math.sin(a) * w, mx = (x + X) / 2, my = (y + Y) / 2; k.path(`M${f(x)} ${f(y)}Q${f(mx - nx)} ${f(my - ny)} ${f(X)} ${f(Y)}Q${f(mx + nx)} ${f(my + ny)} ${f(x)} ${f(y)}Z`, q, { s: '#b55f86', sw: .9, so: .7 }); }; const g1 = k.lg(A.light(c, .55), c), g2 = k.lg('#ffffff', A.light(c, .3)); for (const a of [-1.35, 1.35, -.85, .85]) pt(a, r, r * .42, g1); for (const a of [-.42, .42, 0]) pt(a, r * 1.06, r * .44, g2); };
        lotus(-21, -31, 8.6, '#f59ab8'); lotus(21, -28.6, 9.4, '#ffb7cb'); if (s !== 2) lotus(-7, -21.6, 5.6, '#fff0f5');
        const koi = (x, y, m, c) => k.g(`translate(${x} ${y}) scale(${m} 1)`, () => { k.path('M-6 0C-4 -3 3 -3 6 0C3 2.6 -4 2.6 -6 0L-9.6 -2.4L-8.6 0L-9.6 2.4Z', '#fff6ee', { s: '#a9604f', sw: .8 }); k.path('M-3 -2Q0 1 1.6 -2ZM2.6 1.6Q4 -1 5.4 -.4Z', c, { s: 0 }); }); koi(4, -34, 1, '#ee7f55'); koi(-23, -21.6, 1, '#f2a950');
        if (s === 2) dots(k, [[-12, -36], [14, -38], [30, -23], [-2, -28]], '#ee9a5c', 3); if (s === 0) dots(k, [[-12, -36], [14, -38], [30, -23]], '#ffc3d3', 2.6);
      }
      st([[-40, -36, 5.4], [-38, -26, 4.4], [-31, -17.6, 5.4], [-21, -12.6, 4.2], [-11, -11.6, 5], [14, -12, 5.6], [24, -14.6, 4], [32, -20, 5.4], [39, -29, 4.6]]);
      k.line('M37 -38Q38 -52 36 -64M40 -38Q42 -50 43 -58M-41 -32Q-43 -44 -42 -52', ['#7fb36a', '#5c9a63', '#b99a55', '#a9b7b0'][s], 1.6); for (const [x, y] of [[36, -66], [43.2, -60], [-42, -54]]) k.rect(x - 1.8, y - 4, 3.6, 9, 1.8, '#a9745a', { s: '#6d4a44', sw: .9 });
    }
  });
  A.def('statue', {
    w: 2, h: 2, top: 76, light: [0, -126],
    draw(k) {
      const o = { sw: 1.2 }, ST = () => k.lh('#d9d5ec', '#fffdfa', '#f6f3fa', '#c9c5e2'); k.ell(2, -20, 43, 14, '#5b5f95', { s: 0, o: .17 }); glow(k, 0, -126, 29, '#ffe6a0', .75);
      k.path('M-38 -27V-20A38 12 0 0 0 38 -20V-27Z', k.lh('#bdbbe0', '#e8e5f6', '#b9b7dc')); k.ell(0, -27, 38, 12, '#fffdfa'); k.path('M-27 -35V-28A27 8 0 0 0 27 -28V-35Z', k.lh('#bdbbe0', '#e8e5f6', '#b9b7dc')); k.ell(0, -35, 27, 8, '#fffdfa');
      k.path('M-17 -36L-15 -56H15L17 -36Q0 -31 -17 -36Z', ST()); k.rect(-19, -61, 38, 6.4, 2.4, '#fffdfa'); k.ell(0, -45.6, 7, 7, '#eceafa', { s: '#a9793f', so: .7 }); k.path(star(0, -45.8, 5), k.lit('#ffd877', '#ffe9a0'), { s: '#a9793f', sw: .8 });
      k.path('M-6 -105C-15 -101 -13 -90 -17 -82C-20 -76 -16 -73 -12 -77C-8 -80 -8 -88 -5 -94ZM6 -105C14 -101 13 -92 16 -85C19 -79 15 -76 11 -80C8 -83 8 -90 5 -94Z', k.lg('#f1eef9', '#cfcbe6'), o);
      k.path('M-7 -93C-9 -84 -8 -80 -10 -74C-12 -67 -17 -64 -17 -60.6Q0 -56.6 17 -60.6C17 -64 12 -67 10 -74C8 -80 9 -84 7 -93Q0 -97 -7 -93Z', ST(), o); k.line('M-3 -80C-4 -72 -8 -66 -9 -60.6M2 -81C3 -72 1 -66 1 -60M6 -78C7 -71 10 -66 11 -61', '#b5b1d3', 1.1, { so: .8 }); k.path('M-7.6 -83Q0 -78.6 7.8 -83L8 -79.6Q0 -75.4 -8.2 -79.6Z', GOLD(k), { s: '#a9793f', sw: .9 });
      k.rect(-2, -98, 4, 6, 1.4, '#efebf6', { sw: 1 });
      const arm = m => { const d = `M${m * 6} -91Q${m * 13} -97 ${m * 9} -107Q${m * 7.6} -113 ${m * 5} -117`; k.line(d, '#8b93b4', 5.6); k.line(d, '#f8f5fb', 3.5); }; arm(-1); arm(1);
      k.ell(0, -103, 6.2, 6.8, k.rg('#ffffff', '#f6f2fa', '#d6d2e8'), o); k.path('M-6.6 -101C-8 -111 -3 -112 0 -111.6C3 -112 8 -111 6.6 -101C5 -106 3 -107.6 0 -107.8C-3 -107.6 -5 -106 -6.6 -101Z', k.lg('#f6f3fb', '#d3cfe8'), o); k.line('M-3.6 -102.4q1.2 1.2 2.4 0M1.2 -102.4q1.2 1.2 2.4 0M-1.2 -99.4q1.2 1 2.4 0', '#8b86ae', 1); k.path(star(0, -111, 2.6), k.lit('#ffd877', '#ffe9a0'), { s: '#a9793f', sw: .7 });
      k.path(star(0, -126, 12, .5), k.grad([k.lit('#fff3c0', '#fffce8'), k.lit('#ffd366', '#ffe893')], 'cx=".4" cy=".35" r=".8"', 'radialGradient'), { s: '#a9793f', sw: 1.3, so: .85 }); k.line('M-4 -130l3 -5', '#ffffff', 1.3, { so: .9 });
      if (k.winter) k.path('M-19 -61Q-18 -66 -14 -64.6Q-13 -60 -16 -58.6Q-18.6 -58 -19 -61ZM19 -61Q18.6 -66 14 -64.6Q12 -60 15 -58.4Q18.6 -57.6 19 -61ZM-37 -28Q-33 -36 -22 -37Q-24 -30 -30 -28Q-34 -24 -37 -28ZM37 -28Q34 -35 24 -36.6Q24 -30 30 -28Q34 -24 37 -28Z', '#ffffff', { so: .2 });
      for (const m of [-1, 1]) { k.bush(m * 31, -13, 21, 13); k.bush(m * 18, -9, 15, 9); } if (!k.winter) { const C = [['#ffc4d2', '#ffffff'], ['#ffffff', '#c3b3ee'], ['#f6b58f', '#ffe08a']][k.season]; blooms(k, [[-35, -20], [-19, -14], [28, -22], [16, -13]], 3, C[0]); blooms(k, [[-27, -18], [35, -18], [22, -12]], 3, C[1]); }
    }
  });
  A.def('gazebo', {
    w: 2, h: 2, top: 68, light: [0, -70],
    draw(k) {
      const back = k.stage < 2, front = k.stage !== 1, c = ['#8fa9d6', '#d99a9a', '#9a8fcb'][k.v % 3], o = { sw: 1.1 }, col = (x, y, h, w) => { k.rect(x - w / 2, y - h, w, h, 1.4, k.lh('#ffffff', '#fdfbff', '#c9c6e2'), o); k.rect(x - w / 2 - 1.4, y - 3.4, w + 2.8, 4, 1.4, '#fffdfa', o); };
      if (back) {
      k.ell(3, -23, 46, 18, '#5b5f95', { s: 0, o: .17 }); if (k.on) { k.path('M-9 -47.4L-7.6 -54.6H7.6L9 -47.4Z', '#e6e2f3', o); k.rect(-10, -57, 20, 4.4, 2, '#fffdfa', o); } k.path('M-42 -33V-25A42 17 0 0 0 42 -25V-33Z', k.lh('#bdbbe0', '#e8e5f6', '#dcd8f0', '#b9b7dc')); k.ell(0, -33, 42, 17, '#fffdfa'); k.ell(0, -33.4, 35, 13, k.lg('#e9e3f2', '#f8f4fa'), { sw: 1, so: .35 });
      col(-19, -43, 46, 3.6); col(19, -43, 46, 3.6);
      glow(k, 0, -70, 30, '#ffe6a0', .75); k.line('M0 -90V-78', '#8d97ba', 1.2); k.path('M-4 -66H4L5.4 -76H-5.4Z', k.lit('#fff0bd', '#ffe384'), { s: '#66719a', sw: 1.1, so: .9 }); k.path('M-7 -75.6Q0 -81 7 -75.6Z', iron(k), o);
      k.rect(-1.6, -44, 3.2, 12, 1, iron(k), o); k.ell(0, -32, 5, 1.8, iron(k), o); k.ell(0, -45, 11, 3.6, '#fffdfa', o); k.path('M-5 -50.6H1L.4 -46Q-2 -45 -4.4 -46Z', '#ffc4d2', { s: '#9a5a72', sw: .9 }); k.path('M3 -46.4h5l-.6 -3h-3.8Z', '#fffdfa', { sw: .8 });
      for (const m of [-1, 1]) k.path(`M${m * 13} -38H${m * 21}V-33Q${m * 17} -31.6 ${m * 13} -33Z`, wood(k), { s: '#95623f', sw: 1, so: .7 });
      } if (!front) return;
      for (const m of [-1, 1]) { const P = t => [m * (37 - 22 * t), -30 + 9.4 * t]; let d = ''; if (k.on && m > 0) for (const x of [-9, -3, 3, 9]) d += `M${x} -20V-32`; for (let i = 1; i < 6; i++) { const [x, y] = P(i / 6); d += `M${f(x)} ${f(y - 1)}V${f(y - 13)}`; } k.line(d, '#a7abc4', 1.4); k.line(`M${m * 37} -43L${m * 15} -33.6`, '#7f89a8', 4); k.line(`M${m * 37} -43L${m * 15} -33.6`, '#fffdfa', 2.6); k.line(`M${m * 37} -31L${m * 15} -21.6`, '#7f89a8', 3.4); k.line(`M${m * 37} -31L${m * 15} -21.6`, '#fffdfa', 2); }
      if (k.on) { k.line('M-15 -33.6H15', '#7f89a8', 4); k.line('M-15 -33.6H15', '#fffdfa', 2.6); k.line('M-15 -20.6H15', '#7f89a8', 3.4); k.line('M-15 -20.6H15', '#fffdfa', 2); }
      col(-37, -27, 63, 5); col(37, -27, 63, 5); col(-15, -18, 72, 5); col(15, -18, 72, 5);
      if (!k.on) { k.path('M-9 -16.6L-11 -9.6H11L9 -16.6Z', '#e6e2f3', o); k.rect(-12, -11, 24, 5, 2, '#fffdfa', o); }
      let d = 'M-42 -94V-88'; for (let i = 0; i < 9; i++) d += `q4.67 ${i > 2 && i < 6 ? 7 : 5.6} 9.33 0`; k.path(d + 'V-94Z', '#fffdfa', o); k.dome(0, -93, 43, 32, c); k.rect(-46, -97, 92, 7.4, 3.7, '#fffdfa'); k.line('M-38 -93.4H38', k.lit('#e6c17c', '#ffe08a'), 1.2, { dash: '.1 7.6', sw: 2.2 });
      k.rect(-6, -130, 12, 7, 2, '#fffdfa', o); k.dome(0, -129, 7, 7, c); k.path(star(0, -139, 5), k.lit('#ffd877', '#fff0b0'), { s: '#a9793f', sw: 1 });
      if (!k.winter) { const P = LEAF[k.season === 2 ? 2 : k.season], L = k.season === 2 ? P[0] : P; for (const p of [[[-41, -31], [-42.6, -41], [-41, -51], [-43.4, -61], [-42, -71], [-46, -80], [-40, -89], [-31, -88], [-27, -81], [-32, -73], [-31.6, -63], [-33.4, -53], [-31.6, -43], [-33, -33]], [[27, -82], [32, -89], [41, -89], [46.4, -81], [42.4, -73], [43, -63], [38, -57], [33, -63], [33.6, -73]]]) k.path(puff(p), body3(k, L), { s: L[3], sw: 1, so: .55 }); blooms(k, [[-40, -83], [-33, -80], [-38, -67], [-36, -54], [-38, -39], [34, -83], [41, -80], [38, -66]], 2.9, ['#ffc4d2', '#ffffff', '#ffe0b0'][k.season]); }
      for (const m of [-1, 1]) { k.bush(m * 34, -10, 20, 13); if (!k.winter) blooms(k, [[m * 34 - 4, -17], [m * 34 + 4, -15]], 3, m > 0 ? '#ffffff' : '#ffc4d2'); }
    }
  });
  const grassOr = (k, ps) => { if (!k.winter) ps.forEach(p => blades(k, p[0], p[1])); };
  const plinth = (k, w, y) => { k.path(`M${-w} -10L${-w + 2} ${y}H${w - 2}L${w} -10Q0 -6.4 ${-w} -10Z`, STONE(k)); k.ell(0, y, w - 2, (w - 2) * .28, '#fffdfa'); };
  A.def('curio_whale', {
    w: 1, h: 1, top: 48,
    draw(k) {
      sh(k, 1, -9.6, 15, 4.4); plinth(k, 11, -16); k.rect(-1.8, -46, 3.6, 31, 1.4, GOLD(k), { s: '#a9793f' }); k.ell(0, -24, 3.4, 2.6, GOLD(k), { s: '#a9793f' });
      k.line('M-16 -34H16', '#a9793f', 3); k.line('M-16 -34H16', gd(k), 1.4); for (const m of [-1, 1]) k.path(`M${m * 23} -34L${m * 15} -38.4L${m * 17} -34L${m * 15} -29.6Z`, GOLD(k), { s: '#a9793f', sw: 1.1 }); k.ell(0, -34, 3.6, 3.6, GOLD(k), { s: '#a9793f' }); k.ell(0, -45.6, 4.6, 2.2, GOLD(k), { s: '#a9793f', sw: 1.1 });
      k.raw('<g transform="translate(-3 0)">');
      k.path('M-25 -58C-26 -70 -14 -76 -2 -74C8 -72.6 13 -65 20 -66C22 -69 20 -73 16.6 -76C22 -77.4 25.6 -75 26.4 -71C28.6 -74.6 32 -75 33 -73C32.4 -68.6 28 -66 26 -63C23 -53 12 -46.6 0 -46.6C-15 -46.6 -24.4 -50 -25 -58Z', k.grad(['#b9def5', '#74aede', '#4a7dbb'], 'cx=".3" cy=".1" r=".95"', 'radialGradient'), { s: '#34598c', so: .75, sw: 1.3 });
      k.path('M-24.8 -56C-14 -52.6 2 -53 13 -56.6C13.6 -52 7 -46.6 0 -46.6C-14 -46.6 -23.6 -49.6 -24.8 -56Z', k.lg('#ffffff', '#dfe9f8'), { s: '#34598c', sw: .8, so: .35 }); k.line('M-15 -52.6Q-14 -50 -12.4 -48.4M-9 -52Q-8 -49.4 -6.6 -47.6M-3 -52.4Q-2.4 -49.6 -1.4 -47.6M3 -53Q3.4 -50.4 4 -48', '#9fb8da', .9);
      dots(k, [[-16.6, -60.6]], '#2f3f63', 3); dots(k, [[-17.2, -61.2]], '#ffffff', 1.1); k.line('M-22.6 -57.6Q-19 -55.6 -16 -57', '#34598c', 1.1); dots(k, [[-12.6, -58]], '#f3a9b4', 3, { so: .8 }); k.path('M-3 -58C0 -53 5 -51 9 -52.6C8.6 -57 3 -60 -3 -58Z', '#5a92cd', { s: '#34598c', sw: 1 }); k.line('M-18 -68Q-12 -72 -5 -71.4', '#ffffff', 1.5, { so: .7 });
      const F = FALL(k); k.line('M-9 -74.6Q-9 -81 -15 -80M-9 -74.6Q-9 -81 -3 -80', '#6fa6d8', 3.2); k.line('M-9 -74.6Q-9 -81 -15 -80M-9 -74.6Q-9 -81 -3 -80', F, 1.8); k.path(star(-9, -83, 3.4), k.lit('#ffd877', '#fff0b0'), { s: '#a9793f', sw: .8 });
      if (k.winter) k.path('M-17 -70.6Q-10 -76 -2 -74.4Q6 -73 10 -68.6Q5 -67 2 -70Q-2 -66 -6 -70Q-11 -67 -17 -70.6Z', '#ffffff', { so: .22 }); k.raw('</g>'); grassOr(k, [[-13, -8], [12, -8]]);
    }
  });
  A.def('curio_teapot', {
    w: 1, h: 1, top: 34,
    draw(k) {
      const o = { s: '#5a6f9c', so: .75, sw: 1.3 }; sh(k, 1, -9, 23, 5); k.path('M-10 -9.6L-8 -14H8L10 -9.6Q0 -7 -10 -9.6Z', '#e8e5f6', o);
      k.path('M17 -40C30 -45 33 -22 16 -20L15.4 -24.4C25 -26 24 -39 17 -35.6Z', k.lh('#fffdfa', '#d6dcf0'), o); k.path('M-15 -21C-22 -23 -22 -33 -28 -40L-22.6 -43.4C-17 -39 -17 -34 -13 -32.6Z', k.lh('#dfe5f5', '#fffdfa'), o); k.ell(-25.2, -42, 3.6, 1.8, '#a9bfe4', Object.assign({ t: 'rotate(-33 -25.2 -42)' }, o));
      k.path('M-12 -45C-21 -41 -21 -20 -12 -13.6Q0 -10.4 12 -13.6C21 -20 21 -41 12 -45Q0 -48 -12 -45Z', k.grad(['#ffffff', '#f7f8fd', '#c9d0ea'], 'cx=".32" cy=".2" r=".85"', 'radialGradient'), o);
      k.line('M-14.6 -41Q0 -37.6 14.6 -41M-15 -17Q0 -13 15 -17', '#6f94cf', 1.8); dots(k, [[-10, -36.8], [-5, -35.8], [0, -35.4], [5, -35.8], [10, -36.8]], '#8fb0e0', 1.8);
      k.path('M-3 -25Q-12 -22 -13 -28.6Q-7 -31 -3 -25ZM4 -25Q13 -22 14 -28.6Q8 -31 4 -25Z', '#9dbce8', { s: '#5a80c0', sw: .8 }); k.path(bloom(.4, -25.6, 7.6), '#f6b3c4', { s: '#b0607f', sw: 1, so: .7 }); k.ell(.4, -25.6, 2.5, 2.5, '#ffe08a', { s: '#b98443', sw: .8 }); k.line('M-13.6 -35Q-15.6 -30 -14.6 -24', '#ffffff', 2, { so: .9 });
      k.ell(0, -45.4, 12.6, 3.6, '#dfe5f5', o); k.ell(0, -45.4, 9.8, 2.3, '#8b6a60', { s: 0 }); const P = k.season === 2 ? LEAF[2][0] : LEAF[k.season], B = [[-11, -45], [-15, -52], [-8, -59], [0, -61], [9, -59], [15, -52], [11, -45], [0, -43.6]]; k.path(puff(B), body3(k, P), { s: P[3], sw: 1.2, so: .6 });
      if (k.winter) { snow(k, B, .6); dots(k, [[-9, -49], [-6.6, -47.4], [8, -50], [5.4, -48]], '#d8545a', 2.8); }
      else { const C = [['#ffc4d2', '#fffdfa', '#ffe08a'], ['#f59ab0', '#fffdfa', '#c3b3ee'], ['#fff0d0', '#d9605c', '#ffe08a']][k.season]; blooms(k, [[-8, -53], [9, -55]], 4.4, C[0]); blooms(k, [[1, -59], [4, -49.6]], 3.8, C[1]); blooms(k, [[-13, -47], [14, -48], [-3, -48]], 3.2, C[2], '#f0a04f'); k.path('M-16 -46C-22 -45 -20 -36 -23 -33Q-18 -34 -17.6 -40', 'none', { s: P[2], sw: 1.4, so: 1 }); }
      k.path('M12 -9.6C12 -16 24 -16 24.6 -9.6Q18 -7 12 -9.6Z', k.lh('#ffffff', '#d3daf0'), o); k.ell(18.2, -15.6, 2, 2, '#8fb0e0', o); grassOr(k, [[-17, -7]]);
    }
  });
  A.def('curio_horse', {
    w: 1, h: 1, top: 52,
    draw(k) {
      const L = '#7c84a8', leg = (d, c) => { k.line(d, L, 5.6); k.line(d, c, 3.8); }, hoof = (x, y, a) => k.g(`translate(${x} ${y}) rotate(${a})`, () => k.path('M-2.6 -1.6H2.6L3.4 3H-3.2Z', GOLD(k), { s: '#a9793f', sw: 1 }));
      sh(k, 1, -9, 22, 5); k.path('M-20 -15V-12A20 5.6 0 0 0 20 -12V-15Z', k.lh('#e79ab0', '#ffd3de', '#d98aa4'), { s: '#9a5a76', so: .7 }); k.ell(0, -15, 20, 5.6, '#fff3f5', { s: '#9a5a76', so: .6 }); dots(k, [[-15, -9.4], [-8, -7.6], [0, -7], [8, -7.6], [15, -9.4]], k.lit('#ffe6a0', '#fff0b0'), 2.4);
      leg('M12 -37Q17 -32 16 -24', '#dcd9ec'); hoof(16, -23, 6); leg('M-7 -36Q-14 -36 -17 -30', '#dcd9ec'); hoof(-17.4, -29, 24);
      k.path('M16 -46C24 -50 31 -42 27 -35C26 -31 28 -28 30 -27C24 -26 20 -30 21 -36C22 -40 19 -43 15 -42Z', k.lg('#ffc9d6', '#ee93ad'), { s: '#9a5a76', so: .75 });
      k.path('M-11 -35C-15 -40 -14 -46 -12.6 -51C-14 -50 -16.6 -49 -19 -48.4C-22.6 -47.6 -25.6 -49.6 -25 -52.6C-24.4 -55.6 -20.6 -57.6 -18.6 -61C-17 -64 -14 -66 -11.4 -66L-10 -70.6L-7 -65.6C-2.6 -61.6 -1.6 -54.6 3 -50.6C8 -49.6 12 -51 16 -48C20 -45 19.6 -39 16 -35.6C10 -31.6 -4 -30.6 -11 -35Z', k.grad(['#ffffff', '#fbf9fe', '#cfcbe4'], 'cx=".3" cy=".15" r=".95"', 'radialGradient'), { s: L, so: .9, sw: 1.3 });
      leg('M13.6 -37Q21 -35 23 -27', '#fffdfa'); hoof(23.4, -26, -14); leg('M-8.6 -36Q-17 -40 -21 -35.6Q-22 -33 -20 -29', '#fffdfa'); hoof(-19.6, -28, -18);
      k.path('M-11 -67.6C-4 -70 1 -65 -.4 -61C4 -59 4 -53.6 1 -51.6C3 -48 0 -45 -3.4 -46C-4 -50 -5.4 -53 -5.6 -56C-6.6 -60 -8.6 -63.4 -11 -67.6Z', k.lg('#ffc9d6', '#ee93ad'), { s: '#9a5a76', so: .75 }); k.path('M-11.4 -66.4C-16 -67 -18 -63.4 -17 -60C-14 -60.6 -11.6 -63 -11.4 -66.4Z', '#f7aec0', { s: '#9a5a76', so: .7, sw: 1 });
      dots(k, [[-17, -56.6]], '#3a3558', 2.4); dots(k, [[-22.6, -51.6]], '#8b86ae', 1.3); dots(k, [[-15.4, -53]], '#f7b9c4', 3); k.line('M-20.8 -57.6L-19.6 -48.6M-19.8 -55Q-13 -54.6 -8 -60', '#d9a552', 1.3); k.path(bloom(-9, -62.6, 3.2), '#ffe08a', { s: '#a9793f', sw: .8 });
      k.path('M-3 -49.4Q4 -46.6 11 -49.6L13 -38Q5 -34.4 -4 -37.6Z', k.lg('#9fc4ea', '#6c97d0'), { s: '#44659c', so: .75 }); k.line('M-3.4 -40.2Q5 -37 12.4 -40.6', '#ffe3a0', 1.6); k.path('M-1.6 -50.6Q4 -46 9.6 -50.8Q11.4 -53 9 -53Q4 -51 -.6 -53Q-3.4 -52.6 -1.6 -50.6Z', '#e8857d', { s: '#8f4450', so: .75 }); k.path(star(4.4, -43.4, 2.8), '#fff3cf', { s: 0 }); k.line('M-11.6 -41Q-7 -38 -4 -40', '#d9a552', 1.5);
      k.rect(2.4, -84, 3.2, 33, 1.4, GOLD(k), { s: '#a9793f' }); k.line('M2.6 -78l2.8 -2.4M2.6 -72l2.8 -2.4M2.6 -66l2.8 -2.4M2.6 -60l2.8 -2.4', '#a9793f', .9, { so: .7 }); k.rect(2.4, -35.4, 3.2, 20, 1.2, GOLD(k), { s: '#a9793f' }); k.ell(4, -86, 3.4, 3.4, GOLD(k), { s: '#a9793f' }); k.path('M4 -81C10 -84 14 -79 20 -82L18 -77L20.4 -73C14 -71 10 -76 4 -74Z', '#a596d8', { s: '#5f5496', so: .7, sw: 1 });
      if (k.winter) k.path('M4 -51.6Q10 -53.4 15 -49.6Q12 -46 8 -48.4ZM-19 -15.6Q-14 -20 -6 -19Q-8 -14.6 -12 -15.4Q-15 -12.6 -19 -15.6Z', '#ffffff', { so: .2 });
    }
  });
  A.def('curio_orb', {
    w: 1, h: 1, top: 48, light: [0, -44],
    draw(k) {
      sh(k, 1, -9.4, 17, 4.6); glow(k, 0, -42, 33, '#cfe0ff', .6); k.path('M-12 -9.6Q-12 -14 -8 -15.6H8Q12 -14 12 -9.6Q0 -6.6 -12 -9.6Z', GOLD(k), { s: '#8f6432' });
      const ball = (y, r, C, N) => {
        const c = i => k.lit(C[i], N[i]), o = { s: k.lit('#7a6f9c', '#8a78b8'), sw: 1, so: .75 };
        k.ell(0, y, r, r, c(0), { s: 0 }); k.path(`M0 ${f(y - r)}A${r} ${r} 0 0 0 0 ${f(y + r)}A${f(r * .5)} ${r} 0 0 1 0 ${f(y - r)}Z`, c(1), { s: 0 }); k.path(`M0 ${f(y - r)}A${r} ${r} 0 0 1 0 ${f(y + r)}A${f(r * .5)} ${r} 0 0 0 0 ${f(y - r)}Z`, c(2), { s: 0 });
        k.path(`M${f(-r * .464)} ${f(y - r * .373)}Q0 ${f(y - r * .267)} ${f(r * .464)} ${f(y - r * .373)}A${f(r * .5)} ${r} 0 0 1 ${f(r * .4)} ${f(y + r * .587)}Q0 ${f(y + r * .673)} ${f(-r * .4)} ${f(y + r * .587)}A${f(r * .5)} ${r} 0 0 1 ${f(-r * .464)} ${f(y - r * .373)}Z`, c(3), { s: 0 });
        k.path(`M0 ${f(y - r)}A${f(r * .5)} ${r} 0 0 0 0 ${f(y + r)}A${f(r * .5)} ${r} 0 0 0 0 ${f(y - r)}M${f(-r * .87)} ${f(y - r * .5)}Q0 ${f(y - r * .14)} ${f(r * .87)} ${f(y - r * .5)}M${f(-r * .92)} ${f(y + r * .4)}Q0 ${f(y + r * .86)} ${f(r * .92)} ${f(y + r * .4)}`, 'none', o);
        k.ell(0, y, r, r, 'none', { s: k.lit('#6a5f94', '#8a78c0'), sw: 1.4, so: .9 }); k.path(`M${f(-r * .66)} ${f(y - r * .12)}Q${f(-r * .62)} ${f(y - r * .66)} ${f(-r * .1)} ${f(y - r * .78)}`, 'none', { s: k.lit('#ffffff', '#ffffff'), sw: r * .15, so: .9 });
      };
      const ring = (y, w) => k.rect(-w, y - 1.8, 2 * w, 3.6, 1.8, GOLD(k), { s: '#8f6432' });
      ball(-29, 14.4, ['#a9d8f0', '#8fb6ea', '#b8a9ea', '#ffe3a8'], ['#bfeaff', '#9cc6ff', '#c9b6ff', '#fff0b8']); ring(-15.4, 7); ball(-53, 10.6, ['#ffc4cf', '#f7a3b8', '#ffd59a', '#fff3d6'], ['#ffd6de', '#ffb0c6', '#ffe0a0', '#fffbe0']); ring(-43, 5.4); ball(-70.6, 7.4, ['#d4efb8', '#a8dcc0', '#9fd2f0', '#fffbe0'], ['#e6ffc6', '#baf4d2', '#b6e6ff', '#fffff0']); ring(-63, 4);
      k.path(star(0, -81.4, 5), k.lit('#ffd877', '#fff0b0'), { s: '#a9793f', sw: 1 }); if (k.night) k.path(spark(-19, -47, 3) + spark(18, -62, 3) + spark(20, -33, 2.4) + spark(-15, -70, 2.4), k.lit('#ffffff', '#fffbe0'), { s: 0 });
      if (k.winter) k.path('M-11.6 -11Q-11 -16 -7 -16Q-6 -11.6 -9 -10Q-11 -9.4 -11.6 -11ZM11.6 -11Q11 -16 7 -16Q5 -11.6 9 -10Q11 -9.4 11.6 -11Z', '#ffffff', { so: .22 }); grassOr(k, [[-15, -7.6], [14, -7.6]]);
    }
  });
  A.def('curio_cat', {
    w: 1, h: 1, top: 20,
    draw(k) {
      const L = '#70749c', G = () => k.grad(['#f4f2fa', '#d5d2e6', '#a5a2c4'], 'cx=".32" cy=".12" r=".95"', 'radialGradient'), o = { s: L, so: .85, sw: 1.3 };
      sh(k, 1, -8.6, 26, 5.4); k.path('M-24 -11C-24 -7.4 24 -7.4 24 -11L22 -15H-22Z', STONE(k));
      k.path('M-14 -14C-18 -32 -4 -42 9 -40C22 -38 27 -26 23 -14Q4 -11 -14 -14Z', G(), o); k.line('M8 -40Q7 -36 9 -33M14 -38.6Q13.4 -34.6 15.6 -32M19.4 -35Q18.6 -31.6 21 -29.4', '#9a97bd', 1.8, { so: .8 });
      k.path('M23 -20C27 -13 20 -10.4 12 -10.8C5 -11 3 -13 4 -15C6 -17 12 -15 17 -16.4C20 -17.4 20 -20 23 -20Z', '#dedbed', o); k.line('M9.6 -15.4L9 -11.4M14 -15.6L14.4 -11.2', '#9a97bd', 1.4, { so: .8 });
      k.path('M-20.6 -28L-20.4 -38.6Q-19 -40 -17.6 -39L-11 -35.4Q-7 -36 -3 -35.2L3.4 -38.6Q5 -39.4 6 -37.8L5.8 -27.4C8 -18 0 -13 -7.4 -13S-23 -18 -20.6 -28Z', G(), o); k.path('M-18.4 -31.4V-36L-14.6 -33.8ZM4 -31V-35.4L.6 -33.4Z', '#f1b7c4', { s: 0, o: .9 }); k.line('M-9.6 -35Q-9.4 -32.4 -9.6 -31M-7 -35.2V-30.4M-4.4 -35Q-4.6 -32.4 -4.4 -31', '#9a97bd', 1.4, { so: .8 });
      k.line('M-16.4 -25Q-14 -22.4 -11.4 -25M-3.4 -25Q-1 -22.4 1.6 -25', '#4b4a72', 1.6); k.path('M-8.6 -22.4H-6.2L-7.4 -21Z', '#e58fa3', { s: '#9a5a76', sw: .7 }); k.line('M-7.4 -21Q-8.6 -18.8 -10.4 -20M-7.4 -21Q-6.2 -18.8 -4.4 -20', '#4b4a72', 1.1); k.line('M-18 -21.6L-24 -22.6M-18 -19.6L-23.6 -18.4M3.2 -21.6L9 -22.6M3.2 -19.6L8.6 -18.4', '#8b89b0', .9); dots(k, [[-16, -20.6], [1.2, -20.6]], '#f7b9c4', 3.4, { so: .8 });
      for (const x of [-13, -2.4]) { k.path(`M${x - 4.4} -11.4C${x - 5} -16.6 ${x + 5} -16.6 ${x + 4.4} -11.4Q${x} -10 ${x - 4.4} -11.4Z`, '#f1eff8', o); k.line(`M${x - 1.2} -13.4v1.8M${x + 1.4} -13.4v1.8`, '#8b89b0', .9); }
      if (k.winter) { k.path('M-1 -38Q6 -43.6 14 -41Q22 -38 23.4 -30Q20 -28 17.6 -31.6Q14 -29 11 -34Q5 -32 3 -37Z', '#ffffff', { so: .22 }); k.path('M-14 -35.6Q-12 -40 -7 -39.6Q-2 -39.8 -.6 -35.6Q-4 -33 -7 -35Q-10.6 -33 -14 -35.6Z', '#ffffff', { so: .22 }); }
      else { moss(k, 'M4 -39.6C10 -43 19 -39.6 21.6 -33.6C18 -31.4 17 -35.6 13.6 -34.4C11 -33 11 -37 8 -36.4C6 -36 5 -38 4 -39.6Z'); blooms(k, [[12, -41], [18, -37.4]], 3, '#ffffff'); k.path('M-7 -37.6C-12 -44 -15 -41 -13.6 -38C-12.6 -36.6 -9 -36.6 -7 -37.6C-5 -44 -1 -43 -1.4 -39.6C-2 -37 -5 -36.8 -7 -37.6Z', '#ffcf7a', { s: '#a96a3f', sw: .9, so: .8 }); }
      k.line('M-24 -44h4.4l-4.4 5h4.4M-30 -53h5.6l-5.6 6.4h5.6', k.lit('#8b86bd', '#cdd3ff'), 1.5); grassOr(k, [[-25, -7.4], [25, -8]]);
    }
  });
  A.def('curio_musicbox', {
    w: 1, h: 1, top: 46, light: [0, -42],
    draw(k) {
      const c = '#9a8fcb', L = '#544a86', o = { s: L, so: .8, sw: 1.3 }, gold = { s: '#a9793f', sw: 1.1 }; sh(k, 1, -8.8, 25, 5); glow(k, 0, -44, 32, '#ffe2b8', .65);
      k.path('M-21 -34L-19 -64Q-18.6 -68 -14 -68H14Q18.6 -68 19 -64L21 -34Z', k.lg(A.light(c, .25), c), o); k.path('M-17.6 -35L-16 -62Q-15.8 -64.6 -13 -64.6H13Q15.8 -64.6 16 -62L17.6 -35Z', k.lg(k.lit('#ffd3de', '#ffc6b8'), k.lit('#f7a9bd', '#ff9fae')), { s: '#a9793f', sw: 1.2, so: .8 }); k.ell(0, -51, 11, 11.6, k.lg(k.lit('#dff2fb', '#fff3cf'), k.lit('#fdfdff', '#fffdf0')), gold); k.line('M-6 -54l5 -5M-6 -49l9 -9', k.lit('#ffffff', '#ffffff'), 1.4);
      k.path('M-23 -33H23V-14Q23 -9.6 18.6 -9.6H-18.6Q-23 -9.6 -23 -14Z', k.lh(A.dark(c, .12), A.light(c, .3), c, A.dark(c, .2)), o); k.path('M-23 -33L-20 -37H20L23 -33Z', '#7d3f5a', o); k.rect(-24.4, -34.6, 48.8, 4.4, 2, GOLD(k), gold); for (const m of [-1, 1]) { k.path(`M${m * 23} -9.6H${m * 14}Q${m * 16} -16 ${m * 23} -17Z`, GOLD(k), gold); k.ell(m * 18, -8.2, 2.6, 1.8, GOLD(k), gold); }
      k.path('M0 -23.4C-3.6 -28 -9.4 -23.6 -6 -19.6L0 -14L6 -19.6C9.4 -23.6 3.6 -28 0 -23.4Z', k.rg('#ffe0e4', '#f28f9f', '#d4637a'), gold); k.ell(0, -20.6, 1.5, 1.5, L, { s: 0 }); k.path('M-.8 -20.4L-1.4 -16.8H1.4L.8 -20.4Z', L, { s: 0 });
      k.line('M23.4 -22H28.6V-29', '#a9793f', 3.6); k.line('M23.4 -22H28.6V-29', gd(k), 1.8); k.ell(28.6, -31, 2.8, 2.8, '#e8857d', { s: '#8f4450', sw: 1 });
      const S2 = { s: k.lit('#a0607e', '#a8586e'), sw: .9, so: .85 }; k.ell(0, -36, 7, 2, GOLD(k), gold); k.line('M0 -36.6V-42M.4 -42L4.6 -39.6', k.lit('#ffe3d4', '#ffe6cf'), 1.5); k.path('M-7.6 -42.4Q-4 -47 0 -47T7.6 -42.4Q5.6 -40.6 3.8 -42Q2 -40.2 0 -41.8Q-2 -40.2 -3.8 -42Q-5.6 -40.6 -7.6 -42.4Z', k.lit('#ffffff', '#ffffff'), S2); k.path('M-2 -46.6L-2.4 -51H2.4L2 -46.6Z', k.lit('#f6a5b8', '#ff9fb4'), S2); k.line('M-2 -50.6Q-7 -54 -3.4 -60M2 -50.6Q7 -54 3.4 -60', k.lit('#f7cbb8', '#ffd9c0'), 1.4); k.ell(0, -54.4, 2.7, 2.9, k.lit('#ffe6d8', '#fff0dc'), S2); k.path('M-2.8 -54.6Q-2.6 -58 0 -58T2.8 -54.6Q0 -56.6 -2.8 -54.6Z', k.lit('#8a5a4a', '#9a6450'), { s: 0 }); k.ell(0, -58.4, 1.4, 1.3, k.lit('#8a5a4a', '#9a6450'), { s: 0 });
      const note = (x, y, s, q, n, a) => k.g(`translate(${x} ${y}) rotate(${a}) scale(${s})`, () => { const v = k.lit(q, n); k.line('M1.8 0V-8.4Q5.4 -7.4 5 -3.6', v, 1.7); k.ell(0, 0, 2.5, 1.9, v, { s: 0, t: 'rotate(-20)' }); }); note(-26, -46, 1, '#7a6ec0', '#ffe9a0', -10); note(22, -72, 1.1, '#e0738c', '#ffc6d4', 10); note(-20, -73, .85, '#5f97c9', '#bfe4ff', 6); note(27, -52, .8, '#d99a45', '#fff0b0', 0);
      if (k.winter) k.path('M-19 -64.6Q-19 -71 -13 -71H13Q19 -71 19 -64.6Q15 -61.6 12 -66Q6 -61.6 0 -66Q-6 -61.6 -12 -66Q-15.4 -61.6 -19 -64.6Z', '#ffffff', { so: .22 }); grassOr(k, [[-26, -7.4]]);
    }
  });
  A.def('curio_crane', {
    w: 1, h: 1, top: 48,
    draw(k) {
      const L = '#6a6f9c', o = { s: L, so: .8, sw: 1.2 }; sh(k, 1, -9.4, 15, 4.4); plinth(k, 12, -17); k.line('M0 -18L2 -36', '#a9793f', 3.2); k.line('M0 -18L2 -36', gd(k), 1.6);
      k.path('M6 -44L28 -64L11 -36Z', '#e08aa2', o); k.path('M6 -44L28 -64L4 -50Z', '#ffc1cf', o);
      k.path('M2 -48L17 -80L15 -42Z', '#d77f9a', o); k.path('M2 -48L17 -80L6 -53Z', '#f3a3b8', o);
      k.path('M-6 -44L-21 -66L-11 -37Z', '#ffd3dc', o); k.path('M-6 -44L-21 -66L-2 -50Z', '#fff1f3', o); k.path('M-21 -66L-29.6 -57.4L-17.4 -60.8Z', '#e8857d', o); k.path('M-21 -66L-22.4 -59.4L-17.4 -60.8Z', '#f7b0a4', o);
      k.path('M-11 -38L2 -51L15 -38L2 -28Z', k.lh('#fff6f4', '#ffd9e0'), o); k.path('M2 -51L15 -38L2 -28Z', '#f2a9bb', o);
      k.path('M-9 -40L-9 -79L12 -42L2 -35Z', k.lh('#ffffff', '#ffe3e8'), o); k.path('M-9 -79L12 -42L2 -35Z', '#ffcad5', o);
      k.path([[-5.6, -46, 2.8], [-6, -58, 2.4], [-1, -51.6, 2.4], [-1.4, -42.4, 2.2]].map(p => bloom(p[0], p[1], p[2])).join(''), '#e8859c', { s: 0 }); dots(k, [[-5.6, -46], [-6, -58], [-1, -51.6], [-1.4, -42.4]], '#ffe08a', 1.5);
      const mini = (x, y, m, c) => { k.path(`M${x} ${y}l${-6 * m} -3.4l${2 * m} 4.4Z`, A.light(c, .5), { s: L, sw: .8 }); k.path(`M${x - 3 * m} ${y + 1}l${2 * m} -8l${4 * m} 7.4l${-3 * m} 2.4Z`, c, { s: L, sw: .8 }); k.path(`M${x + 2.6 * m} ${y + .4}l${5.4 * m} -4.6l${-2.6 * m} 5.6Z`, A.light(c, .3), { s: L, sw: .8 }); }; mini(-20, -34, 1, '#8fc0e6'); mini(22, -30, -1, '#f6cf74'); k.line('M-25 -29q4 3 9 2M17 -25q5 2 9 -1', '#a9aecb', .9, { dash: '1.6 2.2' });
      if (k.winter) k.path('M-11.6 -17.4Q-6 -22 0 -21Q8 -21.6 10.4 -16.6Q6 -13.4 2 -16Q-3 -12.6 -6 -15.6Q-9 -14 -11.6 -17.4Z', '#ffffff', { so: .22 }); else { blooms(k, [[-13, -9.4], [13, -9]], 3, '#ffc4d2'); grassOr(k, [[-9, -7.4], [9, -7]]); }
    }
  });
  A.def('curio_moon', {
    w: 1, h: 1, top: 50, light: [-10, -48], seat: [9, -30],
    draw(k) {
      sh(k, 1, -9.4, 21, 5); glow(k, -3, -48, 33, '#ffeeb0', .75);
      const G = () => k.grad([k.lit('#fffbe0', '#fffdf0'), k.lit('#ffe79c', '#fff0ae'), k.lit('#f3c162', '#ffd678')], 'cx=".25" cy=".25" r=".95"', 'radialGradient'), o = { s: k.lit('#a9793f', '#c98f45'), sw: 1.4, so: .85 };
      const x1 = -2, y1 = -48, R = 30, x2 = 9, y2 = -53, r = 22, dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy), a = (R * R - r * r + d * d) / (2 * d), h = Math.sqrt(R * R - a * a), mx = x1 + a * dx / d, my = y1 + a * dy / d, T = [mx + h * dy / d, my - h * dx / d], B = [mx - h * dy / d, my + h * dx / d];
      k.path(`M${f(T[0])} ${f(T[1])}A${R} ${R} 0 1 0 ${f(B[0])} ${f(B[1])}A${r} ${r} 0 1 1 ${f(T[0])} ${f(T[1])}Z`, G(), o);
      k.line('M-20.6 -50Q-18.4 -48 -16.4 -50', k.lit('#8f5f3a', '#a9704a'), 1.5); k.line('M-14.6 -41Q-12 -39.6 -10.6 -42', k.lit('#8f5f3a', '#a9704a'), 1.3); dots(k, [[-20.4, -44.4]], k.lit('#f7a99a', '#ffb7a4'), 4.4, { so: .75 }); k.line('M-26.4 -60Q-22 -69 -14 -72.6', k.lit('#ffffff', '#ffffff'), 1.8, { so: .85 });
      const tx = T[0] - 7, ty = T[1] - 1.6; k.line(`M${f(tx)} ${f(ty)}L3.4 -30M${f(tx)} ${f(ty)}L15.6 -30`, '#c79a62', 1.5); k.ell(tx, ty, 1.8, 1.8, gd(k), { s: '#a9793f', sw: .9 }); k.rect(.6, -31, 17.8, 3.6, 1.8, wood(k), { s: '#6b4a48', so: .8 }); k.path('M3 -31Q2.4 -35.6 9.4 -35.6T16 -31Z', '#b9a9ea', { s: '#5f5496', sw: 1.1 }); k.path(star(9.4, -39.6, 5.4, .55), k.lit('#fff6d0', '#fffbe0'), { s: k.lit('#a9793f', '#c98f45'), sw: 1 }); k.line('M7.6 -40v.4M11 -40v.4', '#6b4a48', 1.3);
      for (const [x, y, q] of [[5.6, -48, '#ffc4d2'], [14.8, -40, '#ffffff']]) k.path(bloom(x, y, 2.4), q, { s: '#9a5a76', sw: .7 });
      k.path(puff([[-22, -9], [-22, -15], [-13, -19], [-4, -21], [6, -20], [15, -17], [21, -13], [20, -8.6], [7, -7.6], [-8, -7.6]], .57), k.lg('#ffffff', '#f1eefa', '#cfcbe6')); k.path(spark(24, -62, 4) + spark(-28, -78, 3.4) + spark(26, -40, 2.6), k.lit('#fff3cf', '#fffbe0'), { s: k.lit('#c79a4e', '#e6b45c'), sw: .7 });
      if (k.winter) k.path('M-26 -63Q-20 -76 -5 -78.4Q1 -78.6 4 -78Q0 -73.6 -5 -75Q-9 -69 -14 -71Q-17 -64 -21 -65.4Q-23 -61 -26 -63Z', '#ffffff', { so: .22 }); grassOr(k, [[-24, -7], [23, -7]]);
    }
  });
  A.def('curio_book', {
    w: 1, h: 1, top: 44, light: [0, -42],
    draw(k) {
      const L = '#4f4688', o = { s: L, so: .8, sw: 1.3 }, V = (q, n) => k.lit(q, n); sh(k, 1, -8.8, 25, 5.2); glow(k, 0, -44, 34, '#ffe9a8', .75); k.path('M-10 -9.4Q-6 -12 -6 -18H6Q6 -12 10 -9.4Q0 -6.6 -10 -9.4Z', GOLD(k), { s: '#8f6432' });
      k.path('M-3 -28L-21 -72Q0 -80 21 -72L3 -28Z', V('#fff3c2', '#fff0b0'), { s: 0, o: k.night ? .34 : .5 }); k.path('M-2 -28L-10 -76Q0 -79 10 -76L2 -28Z', V('#fffbe6', '#fffbe0'), { s: 0, o: k.night ? .4 : .6 });
      k.path('M0 -14C-8 -20 -18 -20 -27 -17L-28 -36C-18 -39 -8 -38 0 -32C8 -38 18 -39 28 -36L27 -17C18 -20 8 -20 0 -14Z', k.lg('#9a8fcb', '#6a5fa8'), o); for (const m of [-1, 1]) { k.path(`M${m * 27} -17L${m * 27.4} -23Q${m * 23} -22 ${m * 21} -18.4Q${m * 24} -18 ${m * 27} -17Z`, GOLD(k), { s: '#a9793f', sw: 1 }); }
      k.path('M0 -17.6C-8 -23.4 -17 -23.4 -24.6 -21L-25.4 -38.6C-17 -41 -7 -40 0 -34C7 -40 17 -41 25.4 -38.6L24.6 -21C17 -23.4 8 -23.4 0 -17.6Z', k.lh(V('#f7ead2', '#ffe6b4'), V('#fffdf4', '#fff6d6'), V('#e9d9c4', '#ffd890'), V('#fffdf4', '#fff6d6'), V('#f3e4cd', '#ffe2ac')), { s: V('#a98a6a', '#c99a55'), sw: 1.1, so: .9 }); k.line('M0 -34V-17.6', V('#c3a888', '#e6b45c'), 1.2); k.line('M-24.6 -19.4C-17 -21.8 -8 -21.8 0 -16C8 -21.8 17 -21.8 24.6 -19.4', '#fffaf0', 1.1);
      k.line('M-21 -33Q-13 -35 -5.6 -31M-21 -29Q-13 -31 -5.6 -27M-21 -25Q-15 -26.6 -10 -24.8M21 -25Q14 -27 7 -23.6', V('#cdb597', '#e0ac66'), 1.2); k.path(spark(14.6, -31, 4.4), V('#a596e6', '#ff9fb4'), { s: 0 });
      const s2 = { s: V('#6f6a9c', '#a9704a'), sw: 1, so: .85 }, wall = () => k.lh(V('#ffffff', '#fffbe6'), V('#dcd8ee', '#ffe0a0'));
      for (const m of [-1, 1]) { k.rect(m * 8 - 2.6, -48, 5.2, 13, .8, wall(), s2); k.path(`M${m * 8 - 4.2} -47.4L${m * 8} -55.4L${m * 8 + 4.2} -47.4Z`, V('#f2a0b0', '#ff9fae'), s2); }
      k.path('M-5 -32V-53H5V-32Q0 -35 -5 -32Z', wall(), s2); k.path('M-7 -52.4L0 -65L7 -52.4Z', V('#8fb6e4', '#8fc0ff'), s2); k.path('M-2 -34.4V-39A2 2 0 0 1 2 -39V-34.4Z', V('#a9735a', '#d9744a'), { s: 0 }); k.ell(0, -47, 1.6, 1.8, V('#ffd98a', '#ff9f4c'), { s: 0 }); k.line('M0 -65V-69.6', V('#a9793f', '#c98f45'), 1.1); k.path('M0 -70L5 -68.2L0 -66.4Z', V('#e8857d', '#ff8f84'), { s: 0 });
      for (const [x, y, z] of [[-15.6, -36, 1], [15.6, -36, .9]]) k.path(`M${x - 4 * z} ${y}L${x} ${f(y - 11 * z)}L${x + 4 * z} ${y}Z`, V('#8fc79a', '#a6e6a0'), { s: V('#46704f', '#5f9a5c'), sw: 1, so: .8 });
      k.path(star(-17, -58, 4.6), V('#ffd877', '#fff0b0'), { s: '#a9793f', sw: .9 }); k.path('M19 -67A6 6 0 1 0 22 -57A7 7 0 0 1 19 -67Z', V('#ffe08a', '#fff0b0'), { s: '#a9793f', sw: .9 }); k.path(spark(-9, -74, 3) + spark(11, -76, 2.6) + spark(-22, -46, 2.4) + spark(24, -47, 2.4), V('#ffe9a8', '#fffbe0'), { s: V('#c79a4e', '#e6b45c'), sw: .6 });
      if (k.winter) k.path('M-27.6 -36.6Q-24 -41.6 -18 -41Q-16 -37.6 -20 -37Q-24 -34 -27.6 -36.6ZM27.6 -36.6Q24 -41.6 18 -41Q16 -37.6 20 -37Q24 -34 27.6 -36.6Z', '#ffffff', { so: .22 }); grassOr(k, [[-15, -7], [15, -7]]);
    }
  });
  A.def('curio_snow', {
    w: 1, h: 1, top: 36, light: [0, -44],
    draw(k) {
      sh(k, 1, -8.8, 23, 5); glow(k, 0, -44, 32, '#dbe9ff', .5); const cy = -45, R = 23, V = (q, n) => k.lit(q, n);
      k.ell(0, cy, R, R, k.lg(V('#8fbfe8', '#5f86d8'), V('#cfe9f8', '#a9c8f7'), V('#f1f9fd', '#d9e8ff')), { s: 0 });
      k.path(`M-19.6 -33Q-11 -39 -2 -36T20.4 -34A${R} ${R} 0 0 1 -19.6 -33Z`, k.lg(V('#ffffff', '#ffffff'), V('#dcebf7', '#c9dcff')), { s: V('#8fb4d6', '#7f9fe0'), sw: 1, so: .7 });
      const tr = (x, y, z) => { k.rect(x - 1.1 * z, y - 2, 2.2 * z, 4, .4, V('#8a6659', '#8a6659'), { s: 0 }); for (const [w, h, t] of [[6.4, 8, 0], [5, 7.4, 5], [3.6, 6.6, 9.6]]) { k.path(`M${f(x - w * z)} ${f(y - 1 - t * z)}L${x} ${f(y - 1 - (t + h) * z)}L${f(x + w * z)} ${f(y - 1 - t * z)}Q${x} ${f(y + 1 - t * z)} ${f(x - w * z)} ${f(y - 1 - t * z)}Z`, V('#6fae90', '#6fbf9a'), { s: V('#33665a', '#33665a'), sw: 1, so: .7 }); k.path(`M${f(x - w * .5 * z)} ${f(y - 1 - (t + h * .5) * z)}L${x} ${f(y - 1 - (t + h) * z)}L${f(x + w * .5 * z)} ${f(y - 1 - (t + h * .5) * z)}Q${x} ${f(y - 1 - (t + h * .2) * z)} ${f(x - w * .5 * z)} ${f(y - 1 - (t + h * .5) * z)}Z`, V('#ffffff', '#ffffff'), { s: 0 }); } };
      tr(-12.6, -34, .95); tr(14.6, -34, .72);
      const h = { s: V('#7a5a5c', '#8a5a5a'), sw: 1.1, so: .85 }; k.rect(4.6, -53, 3.4, 7, .6, V('#d9a88c', '#e0a88c'), h); k.rect(-6.6, -44, 14.6, 11.6, 1.4, V('#fff3e2', '#ffeccc'), h); k.path('M-9.6 -42.6L.7 -53L11 -42.6Q.7 -45 -9.6 -42.6Z', V('#d9826b', '#e08a74'), h); k.path('M-7.6 -44.6L.7 -53L9 -44.6Q6 -43.6 4.4 -46Q2 -43.6 -.4 -46Q-3 -43.6 -7.6 -44.6Z', V('#ffffff', '#ffffff'), { s: 0 }); k.rect(-4.6, -40.4, 4.4, 4.6, 1, V('#ffd98a', '#ffe48a'), h); k.path('M2.4 -32.6V-38A2 2 0 0 1 6.4 -38V-32.6Z', V('#a9735a', '#b9744f'), h);
      dots(k, [[-14, -57], [-6, -62], [4, -59], [12, -55], [-17, -48], [17, -46], [0, -65], [9, -64], [-10, -51.6], [14, -61]], V('#ffffff', '#ffffff'), 2.1); dots(k, [[-3, -57], [7, -54.6], [-12, -63], [18, -53]], V('#ffffff', '#ffffff'), 1.3);
      k.ell(0, cy, R, R, 'none', { s: V('#5f7fb0', '#c3d6ff'), sw: 1.5, so: .85 }); k.path('M-17.4 -52Q-14.6 -61 -6.4 -63.6', 'none', { s: V('#ffffff', '#ffffff'), sw: 3, so: .85 }); dots(k, [[-18.2, -47.6]], V('#ffffff', '#ffffff'), 2.6, { so: .85 }); k.line('M12 -28.4Q17.6 -32 19.6 -38', V('#ffffff', '#ffffff'), 1.5, { so: .7 });
      k.path('M-20 -9.4L-17 -22Q-16 -25.4 -13 -25.4H13Q16 -25.4 17 -22L20 -9.4Q0 -5.8 -20 -9.4Z', k.lh('#8a6090', '#c79ac4', '#a878aa', '#75507e'), { s: '#4f3560', so: .8, sw: 1.3 }); k.path('M-17 -26.6Q0 -20.6 17 -26.6L17.6 -23Q0 -17 -17.6 -23Z', GOLD(k), { s: '#8f6432' }); k.path(spark(0, -14, 4.6) + spark(-10, -14.6, 2.6) + spark(10, -14.6, 2.6), '#ffe3a0', { s: 0 });
      grassOr(k, [[-21, -7], [21, -7]]);
    }
  });
})(window.SKY);
; return win.SKY; })({ SKY: {} });
const AIS = (function (win) { const window = win;

(function (S) {
  'use strict';
  S.TW = 48; S.TH = 40; S.W = 112; S.H = 92;
  S.rng = seed => { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  S.hash = (x, y, s) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
  const sm = t => t * t * (3 - 2 * t);
  S.noise = (x, y, s) => { const xi = Math.floor(x), yi = Math.floor(y), u = sm(x - xi), v = sm(y - yi), h = S.hash; return (h(xi, yi, s) * (1 - u) + h(xi + 1, yi, s) * u) * (1 - v) + (h(xi, yi + 1, s) * (1 - u) + h(xi + 1, yi + 1, s) * u) * v; };
  S.clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  S.lerp = (a, b, t) => a + (b - a) * t;
  S.ease = t => 1 - Math.pow(1 - S.clamp(t, 0, 1), 3);
  S.back = t => { t = S.clamp(t, 0, 1); const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  S.pick = (a, r) => a[Math.floor((r || Math.random)() * a.length)];
  S.shuffle = (a, r) => { a = a.slice(); r = r || Math.random; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1));[a[i], a[j]] = [a[j], a[i]]; } return a; };
  S.weighted = (items, w, r) => { let t = 0; for (const i of items) t += w(i); if (t <= 0) return null; let q = (r || Math.random)() * t; for (const i of items) { q -= w(i); if (q <= 0) return i; } return items[items.length - 1]; };
  S.idx = (x, y) => y * S.W + x;
  S.inMap = (x, y) => x >= 0 && y >= 0 && x < S.W && y < S.H;
  S.fmtS = n => n < 10000 ? String(Math.floor(n)) : n < 1e5 ? (Math.floor(n / 1000) / 10) + '萬' : Math.floor(n / 1e4) + '萬';
  S.fmt = n => Math.floor(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');

  const L = {}; S.on = (n, f) => { (L[n] = L[n] || []).push(f); }; S.emit = (n, a) => { const l = L[n]; if (l) for (const f of l) f(a); };
  S.DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]];
})(typeof window === 'undefined' ? (window.SKY = window.SKY || {}) : (window.SKY = window.SKY || {}));
;


(function (S) {
  'use strict';
  const TW = 48, TH = 40, INK = '#506481';
  const ART = S.ART = { TW, TH, INK, defs: {}, def(id, o) { o.id = id; ART.defs[id] = o; }, list: () => Object.keys(ART.defs) };
  const hex2 = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const to2 = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  const rgbHex = (r, g, b) => '#' + to2(r) + to2(g) + to2(b);

  ART.nightify = h => { const [r, g, b] = hex2(h); return rgbHex(r * .57 + 12, g * .63 + 18, b * .76 + 44); };
  ART.mix = (a, b, t) => { const A = hex2(a), B = hex2(b); return rgbHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); };
  ART.light = (c, t) => ART.mix(c, '#ffffff', t);
  ART.dark = (c, t) => ART.mix(c, '#3b3a63', t);
  const f = n => Math.round(n * 100) / 100;

  class Kit {
    constructor(opt) { this.night = !!opt.night; this.season = opt.season || 0; this.winter = this.season === 3; this.v = opt.v || 0; this.lv = opt.lv || 1; this.stage = opt.stage || 0; this.on = !!opt.on; this.out = []; this.df = []; this.n = 0; this.T = [0, 0, 1]; this.dr = null; }
    raw(s) { this.out.push(s); return this; }
    lit(day, night) { const c = hex2(this.night ? night : day); return `rgb(${c[0]},${c[1]},${c[2]})`; }
    st(o) { o = o || {}; const s = o.s === undefined ? INK : o.s; let a = ''; if (s) a += ` stroke="${s}" stroke-width="${o.sw || 1.2}"` + (o.so === undefined ? ' stroke-opacity=".62"' : o.so < 1 ? ` stroke-opacity="${o.so}"` : ''); if (o.o !== undefined) a += ` opacity="${o.o}"`; if (o.t) a += ` transform="${o.t}"`; if (o.dash) a += ` stroke-dasharray="${o.dash}"`; if (o.clip) a += ` clip-path="${o.clip}"`; return a; }
    rect(x, y, w, h, r, fill, o) { return this.raw(`<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(Math.min(r, w / 2, h / 2))}" fill="${fill}"${this.st(o)}/>`); }
    ell(cx, cy, rx, ry, fill, o) { return this.raw(`<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx)}" ry="${f(ry === undefined ? rx : ry)}" fill="${fill}"${this.st(o)}/>`); }
    path(d, fill, o) { return this.raw(`<path d="${d}" fill="${fill || 'none'}"${this.st(o)}/>`); }
    line(d, stroke, sw, o) { return this.path(d, 'none', Object.assign({ s: stroke || INK, sw: sw || 1.2, so: stroke ? 1 : .62 }, o || {})); }
    g(t, fn) {
      const keep = this.T, m = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(t), z = /scale\(([-\d.]+)/.exec(t); this.T = [keep[0] + (m ? +m[1] * keep[2] : 0), keep[1] + (m ? +m[2] * keep[2] : 0), keep[2] * (z ? Math.abs(+z[1]) : 1)];
      this.out.push(`<g transform="${t}">`); fn(this); this.out.push('</g>'); this.T = keep; return this;
    }
    grad(stops, attr, tag) { const id = 'g' + (this.n++); const L = stops.length - 1; this.df.push(`<${tag || 'linearGradient'} id="${id}" ${attr}>` + stops.map((c, i) => `<stop offset="${f(i / L)}" stop-color="${c}"/>`).join('') + `</${tag || 'linearGradient'}>`); return `url(#${id})`; }
    lg(...c) { return this.grad(c, 'x2="0" y2="1"'); }
    lh(...c) { return this.grad(c, 'x2="1" y2="0"'); }
    rg(...c) { return this.grad(c, 'cx=".3" cy=".2" r=".95"', 'radialGradient'); }
    clip(d) { const id = 'c' + (this.n++); this.df.push(`<clipPath id="${id}"><path d="${d}"/></clipPath>`); return `url(#${id})`; }


    shadow(w, d, o) { return this.ell(0, -d / 2 + 5, w / 2 + 5, d / 2 + 3, '#5b5f95', { s: 0, o: o || .16 }); }

    base(w, h, ground) { const W = w * TW - 6, H = h * TH - 6, r = 13; this.rect(-W / 2 + 2, -H + 4, W, H, r, '#5b5f95', { s: 0, o: .15 }); this.rect(-W / 2, -H - 1, W, H, r, this.lh('#c5c4e7', '#dfdbf3', '#c9c9e8')); this.rect(-W / 2, -H - 6, W, H, r, ground || '#fffdfa', { so: .46 }); return this; }

    wall(x, y, w, h, r, c) { c = c || '#fff9f5'; this.rect(x, y, w, h, r === undefined ? 5 : r, this.lh(ART.mix(c, '#c9b6bd', .28), c, c, ART.mix(c, '#c3b0bb', .36))); return this; }
    band(x, y, w, h, c) { return this.rect(x, y, w, h, h / 2, c || '#fffdfa'); }

    win(x, y, w, h, o) {
      o = o || {}; const fr = o.frame || '#7a879c', on = !o.dark;
      const gl = this.lg(this.lit(o.warm ? '#ffd98c' : '#9fd2ec', on ? '#f6ac4c' : '#3a4a86'), this.lit(o.warm ? '#fff3c8' : '#e9f8fd', on ? '#ffeaa6' : '#5b6fb0'));
      if (o.arch) { const d = `M${f(x)} ${f(y + h)}V${f(y + w / 2)}A${f(w / 2)} ${f(w / 2)} 0 0 1 ${f(x + w)} ${f(y + w / 2)}V${f(y + h)}Z`; this.path(d, gl, { s: fr, sw: o.sw || 1.7, so: 1 }); }
      else this.rect(x, y, w, h, o.r === undefined ? 4 : o.r, gl, { s: fr, sw: o.sw || 1.7, so: 1 });
      const m = o.mull || 'cross', cx = x + w / 2, cy = o.arch ? y + w / 2 : y + h * .45;
      if (m === 'cross' || m === 'v') this.line(`M${f(cx)} ${f(y + 1)}V${f(y + h - 1)}`, fr, 1.1);
      if (m === 'cross' || m === 'h') this.line(`M${f(x + 1)} ${f(cy)}H${f(x + w - 1)}`, fr, 1.1);
      if (!this.night) this.line(`M${f(x + w * .18)} ${f(y + h * .32)}l${f(w * .16)} ${f(-h * .16)}M${f(x + w * .2)} ${f(y + h * .5)}l${f(w * .3)} ${f(-h * .3)}`, '#ffffff', 1.1, { so: .75 });
      return this;
    }
    door(cx, yb, w, h, c, o) {
      o = o || {}; c = c || '#b9744f'; const x = cx - w / 2, y = yb - h, [tx, ty, tz] = this.T; if (!this.dr || w * h * tz * tz > this.dr[2] * this.dr[3]) this.dr = [tx + cx * tz, ty + yb * tz, w * tz, h * tz, o.square ? 1 : 0];
      const d = o.square ? `M${f(x)} ${f(yb)}V${f(y + 3)}q0 -3 3 -3H${f(x + w - 3)}q3 0 3 3V${f(yb)}Z` : `M${f(x)} ${f(yb)}V${f(y + w / 2)}A${f(w / 2)} ${f(w / 2)} 0 0 1 ${f(x + w)} ${f(y + w / 2)}V${f(yb)}Z`;
      this.path(d, this.lg(ART.light(c, .18), c, ART.dark(c, .18)), { s: ART.dark(c, .5), sw: 1.5, so: .9 });
      if (o.glass !== false) this.rect(cx - w * .27, y + h * .24, w * .54, h * .28, w * .2, this.lit('#d9f1fa', '#ffe39a'), { s: ART.dark(c, .4), sw: 1 });
      this.ell(cx + w * .27, yb - h * .36, 1.3, 1.3, '#ffe2a0', { s: 0 }); return this;
    }
    steps(cx, yb, w) { this.rect(cx - w / 2, yb - 3, w, 5, 1.6, '#f4eef2'); this.rect(cx - w / 2 - 3, yb + 1, w + 6, 5, 1.6, '#fffdfa'); return this; }

    roof(x, y, w, h, c, o) {
      o = o || {}; const i = o.inset === undefined ? Math.min(12, w * .12) : o.inset, r = o.r === undefined ? 9 : o.r;
      const d = `M${f(x)} ${f(y + h)}L${f(x + i * .8)} ${f(y + r)}Q${f(x + i)} ${f(y)} ${f(x + i + r)} ${f(y)}H${f(x + w - i - r)}Q${f(x + w - i)} ${f(y)} ${f(x + w - i * .8)} ${f(y + r)}L${f(x + w)} ${f(y + h)}Z`;
      this.path(d, this.lg(ART.light(c, .24), c, ART.dark(c, .22)));
      const n = Math.max(3, Math.round(w / 15)); let s = ''; for (let k = 1; k < n; k++) { const t = k / n, bx = x + w * t, tx = x + i + (w - 2 * i) * t; s += `M${f(tx)} ${f(y + 3)}L${f(bx)} ${f(y + h - 2)}`; }
      this.line(s, ART.light(c, .5), 1, { so: .55 });
      if (this.winter) this.snowcap(x + i * .7, y - 2, w - i * 1.4, h * .5);
      if (o.eave !== 0) this.band(x - 4, y + h - 3, w + 8, 7); return this;
    }

    gable(x, y, w, h, c, wallc) {
      const cx = x + w / 2; if (wallc !== 0) this.path(`M${f(x + 4)} ${f(y + h)}L${f(cx)} ${f(y + 5)}L${f(x + w - 4)} ${f(y + h)}Z`, wallc || '#fff9f5', { s: 0 });
      const t = 7; const d = `M${f(x - 5)} ${f(y + h - 1)}L${f(cx - 3)} ${f(y - 1)}Q${f(cx)} ${f(y - 4)} ${f(cx + 3)} ${f(y - 1)}L${f(x + w + 5)} ${f(y + h - 1)}Q${f(x + w + 6)} ${f(y + h + 4)} ${f(x + w - 1)} ${f(y + h + 3)}L${f(cx)} ${f(y + t + 3)}L${f(x + 1)} ${f(y + h + 3)}Q${f(x - 6)} ${f(y + h + 4)} ${f(x - 5)} ${f(y + h - 1)}Z`;
      this.path(d, this.lg(ART.light(c, .22), c, ART.dark(c, .15)));
      if (this.winter) this.path(`M${f(x - 3)} ${f(y + h - 3)}L${f(cx - 3)} ${f(y - 3)}Q${f(cx)} ${f(y - 6)} ${f(cx + 3)} ${f(y - 3)}L${f(x + w + 3)} ${f(y + h - 3)}L${f(cx)} ${f(y + 2)}Z`, '#ffffff', { so: .25 }); return this;
    }
    dome(cx, yb, rx, ry, c) { this.path(`M${f(cx - rx)} ${f(yb)}C${f(cx - rx)} ${f(yb - ry * 1.32)} ${f(cx + rx)} ${f(yb - ry * 1.32)} ${f(cx + rx)} ${f(yb)}Z`, this.lh(ART.dark(c, .22), ART.light(c, .22), c, ART.dark(c, .22))); this.line(`M${f(cx)} ${f(yb)}V${f(yb - ry * .97)}M${f(cx - rx * .5)} ${f(yb)}Q${f(cx - rx * .42)} ${f(yb - ry * .7)} ${f(cx - 1)} ${f(yb - ry * .98)}M${f(cx + rx * .5)} ${f(yb)}Q${f(cx + rx * .42)} ${f(yb - ry * .7)} ${f(cx + 1)} ${f(yb - ry * .98)}`, ART.light(c, .5), 1, { so: .45 }); if (this.winter) this.path(`M${f(cx - rx * .7)} ${f(yb - ry * .72)}Q${f(cx)} ${f(yb - ry * 1.36)} ${f(cx + rx * .7)} ${f(yb - ry * .72)}Q${f(cx + rx * .35)} ${f(yb - ry * .6)} ${f(cx + rx * .1)} ${f(yb - ry * .74)}Q${f(cx - rx * .3)} ${f(yb - ry * .58)} ${f(cx - rx * .7)} ${f(yb - ry * .72)}Z`, '#ffffff', { so: .25 }); return this; }
    snowcap(x, y, w, h) { const n = Math.max(3, Math.round(w / 14)), s = w / n; let d = `M${f(x)} ${f(y + h * .7)}Q${f(x + 1)} ${f(y)} ${f(x + 9)} ${f(y)}H${f(x + w - 9)}Q${f(x + w - 1)} ${f(y)} ${f(x + w)} ${f(y + h * .7)}`; for (let k = n; k > 0; k--) d += `Q${f(x + s * (k - .5))} ${f(y + h * (k % 2 ? 1.25 : .85))} ${f(x + s * (k - 1))} ${f(y + h * .7)}`; return this.path(d + 'Z', '#ffffff', { so: .28 }); }

    awning(x, y, w, h, c, n) { n = n || Math.round(w / 13); const s = w / n; this.rect(x - 2, y - 5, w + 4, 9, 4, ART.dark(c, .06)); for (let k = 0; k < n; k++)this.path(`M${f(x + s * k)} ${f(y)}h${f(s)}v${f(h - s * .45)}q0 ${f(s * .5)} ${f(-s / 2)} ${f(s * .5)}q${f(-s / 2)} 0 ${f(-s / 2)} ${f(-s * .5)}Z`, k % 2 ? '#fffaf4' : c, { sw: 1 }); return this; }

    sign(cx, cy, r, icon, o) { o = o || {}; this.ell(cx, cy, r, r, this.lit('#fffdfa', '#fff3cf'), { sw: 1.4 }); this.ell(cx, cy, r - 2.6, r - 2.6, 'none', { s: this.lit('#d9a562', '#e6a94c'), sw: 1.3, so: 1 }); return this.g(`translate(${f(cx)} ${f(cy)}) scale(${f(r / 14)})`, icon); }

    leaf() { return this.winter ? this.rg('#ffffff', '#dfe9f2', '#a9bfcf') : this.season === 2 ? this.rg('#f6dfa0', '#d9b56c', '#a98350') : this.rg('#e8f0b4', '#a9cc92', '#6d9b82'); }
    bush(x, y, w, h) { h = h || w * .62; this.path(`M${f(x - w / 2)} ${f(y)}C${f(x - w * .56)} ${f(y - h * .75)} ${f(x - w * .26)} ${f(y - h * .95)} ${f(x - w * .14)} ${f(y - h * .78)}C${f(x - w * .05)} ${f(y - h * 1.25)} ${f(x + w * .24)} ${f(y - h * 1.15)} ${f(x + w * .22)} ${f(y - h * .72)}C${f(x + w * .42)} ${f(y - h * .9)} ${f(x + w * .55)} ${f(y - h * .5)} ${f(x + w / 2)} ${f(y)}Z`, this.leaf(), { s: '#385947', so: .5, sw: 1 }); return this; }
    flower(x, y, r, c) { for (let a = 0; a < 5; a++) { const t = a * 1.2566 - 1.57; this.ell(x + Math.cos(t) * r * .62, y + Math.sin(t) * r * .62, r * .5, r * .5, c, { s: 0 }); } this.ell(x, y, r * .36, r * .36, '#ffd76e', { s: 0 }); return this; }
    flowers(x, y, w, cols) { const n = Math.max(2, Math.round(w / 8)); for (let i = 0; i < n; i++)this.flower(x + w * (i + .5) / n, y - (i % 2 ? 2.6 : 0), 3, cols[i % cols.length]); return this; }
    pot(x, y, c, fl) { this.bush(x, y - 6, 11, 9); if (fl) this.flowers(x - 5, y - 10, 10, fl); this.path(`M${f(x - 5)} ${f(y - 8)}h10l-1.6 8h-6.8Z`, c || '#d08a62', { sw: 1 }); return this; }
    lantern(x, y, s) { s = s || 1; this.rect(x - 2.4 * s, y - 4 * s, 4.8 * s, 8 * s, 1.6 * s, this.lit('#fff1c4', '#ffe48f'), { s: '#8a6a42', sw: 1, so: .9 }); return this; }
    smoke() { return this; }
    svg(box) { let body = `<defs>${this.df.join('')}</defs>` + this.out.join(''); if (this.night) body = body.replace(/#[0-9a-fA-F]{6}\b/g, this.dusk || ART.nightify); const [x, y, w, h] = box; return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w}" height="${h}" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`; }
  }
  ART.Kit = Kit;

  ART.box = d => d.box || [-(d.w * TW / 2 + 10), -(d.h * TH + (d.top || 60)), d.w * TW + 20, d.h * TH + (d.top || 60) + 12];
  ART.svg = (id, opt) => { const d = ART.defs[id]; if (!d) throw Error('沒有這張圖 ' + id); const k = new Kit(opt || {}); if (k.stage && ART.BACK && ART.BACK[id]) ART.rear(k, id);  else d.draw(k); const b = d.boxOf ? d.boxOf(opt || {}) : ART.box(d); return { svg: k.svg(b), box: b, door: k.dr }; };
})(window.SKY = window.SKY || {});
;
(function (S) {
  'use strict';
  const A = S.ART, n1 = v => Math.round(v * 10) / 10, WOOD = '#b48a68', STONE = '#ece8ee', SLATE = '#92a5c6', RED = '#d69283', MOSS = '#9cb890', GOLD = '#e3b45c';
  const stone = (k, x, y, w, h, r, c) => { c = c || STONE; k.wall(x, y, w, h, r === undefined ? 4 : r, c); let d = ''; const row = 9; for (let j = 0; j * row < h - 6; j++) for (let i = 0; i < w / 15; i++) { const q = S.hash(i + x | 0, j + y | 0, 31); if (q > .42) continue; const a = x + 3 + i * 15 + (j % 2 ? 6 : 0), b = y + 4 + j * row; if (a + 11 > x + w - 2 || b + 6 > y + h - 1) continue; d += `M${n1(a)} ${n1(b + 6)}h${q < .2 ? 11 : 8}v-5.4`; } k.line(d, A.mix(c, '#7f7fa6', .42), 1, { so: .7 }); };
  const frame = (k, x, y, w, h, n, c) => { c = c || WOOD; let d = `M${x + 1.5} ${y}V${y + h}M${x + w - 1.5} ${y}V${y + h}M${x} ${y + 1.6}H${x + w}M${x} ${y + h - 1.6}H${x + w}`; for (let i = 1; i < n; i++) d += `M${n1(x + w * i / n)} ${y}V${y + h}`; k.line(d, A.dark(c, .25), 4.4, { so: .55 }); k.line(d, c, 3); };
  const brace = (k, pts, c) => { const d = pts.map(p => `M${p[0]} ${p[1]}L${p[2]} ${p[3]}`).join(''); k.line(d, A.dark(c || WOOD, .25), 4, { so: .5 }); k.line(d, c || WOOD, 2.6); };
  const chim = (k, x, y, w, h) => { stone(k, x, y, w, h, 2, '#ddd6e0'); k.rect(x - 2, y - 3, w + 4, 6, 2, '#f7f3f6', { sw: 1 }); };
  const cone = (k, cx, yb, w, h, c) => { const d = `M${n1(cx - w / 2 - 4)} ${yb}C${n1(cx - w * .26)} ${n1(yb - h * .34)} ${n1(cx - w * .1)} ${n1(yb - h * .72)} ${cx} ${yb - h}C${n1(cx + w * .1)} ${n1(yb - h * .72)} ${n1(cx + w * .26)} ${n1(yb - h * .34)} ${n1(cx + w / 2 + 4)} ${yb}Q${cx} ${yb + 9} ${n1(cx - w / 2 - 4)} ${yb}Z`; k.path(d, k.lh(A.dark(c, .16), A.light(c, .3), c, A.dark(c, .2))); k.line(`M${n1(cx - w * .2)} ${yb + 2}Q${n1(cx - w * .08)} ${n1(yb - h * .5)} ${cx} ${yb - h + 4}M${n1(cx + w * .2)} ${yb + 2}Q${n1(cx + w * .08)} ${n1(yb - h * .5)} ${cx} ${yb - h + 4}`, A.light(c, .5), 1, { so: .5 }); if (k.winter) k.path(`M${n1(cx - w * .22)} ${n1(yb - h * .42)}C${n1(cx - w * .1)} ${n1(yb - h * .7)} ${cx} ${yb - h} ${cx} ${yb - h - 1}C${cx} ${yb - h} ${n1(cx + w * .1)} ${n1(yb - h * .7)} ${n1(cx + w * .22)} ${n1(yb - h * .42)}Q${n1(cx + w * .1)} ${n1(yb - h * .3)} ${cx} ${n1(yb - h * .42)}Q${n1(cx - w * .1)} ${n1(yb - h * .3)} ${n1(cx - w * .22)} ${n1(yb - h * .42)}Z`, '#ffffff', { so: .25 }); };
  const pennon = (k, x, y, c, f) => { k.line(`M${x} ${y}v-15`, '#8a7a72', 1.5); k.path(`M${x} ${y - 15}q${7 * f} -3 ${14 * f} 1q${-4 * f} 2.4 ${-3 * f} 5q${-6 * f} -2 ${-11 * f} 1Z`, c, { sw: 1 }); };
  const batt = (k, x, y, w, n, c) => { const s = w / (n * 2 - 1); let d = `M${x} ${y + 9}V${y - 6}`; for (let i = 0; i < n; i++) d += `H${n1(x + s * (i * 2 + 1))}${i < n - 1 ? `V${y}H${n1(x + s * (i * 2 + 2))}V${y - 6}` : ''}`; k.path(d + `V${y + 9}Z`, k.lh(A.dark(c, .06), A.light(c, .35), c, A.dark(c, .1))); };
  const hang = (k, x, y, icon, c) => { k.line(`M${x} ${y - 9}h12`, '#6d6a80', 1.8); k.line(`M${x + 8} ${y - 9}v4`, '#6d6a80', 1.2); k.g(`translate(${x + 8} ${y + 4})`, q => { q.path('M-8.5 -9H8.5V4Q0 12 -8.5 4Z', c || '#fffaf0', { sw: 1.2 }); q.g('scale(.62)', icon); }); };
  const barrel = (k, x, y, s) => k.g(`translate(${x} ${y}) scale(${s || 1})`, q => { q.path('M-6 0C-8 -5 -8 -10 -6 -15H6C8 -10 8 -5 6 0Z', q.lh('#a9745a', '#d7a684', '#a9745a'), { sw: 1 }); q.line('M-7.2 -4.4h14.4M-7.2 -10.8h14.4', '#7d6a62', 1.2); q.ell(0, -15, 6, 1.9, '#c79a78', { sw: 1 }); });
  const SK = [{ r: SLATE, w: '#fff8ee', t: '#b48a68', d: '#c07a52', f: ['#ffffff', '#ffd3dc'] }, { r: RED, w: '#fff5e8', t: '#a9836c', d: '#5d8a84', f: ['#ffe08a', '#ffffff'] }, { r: MOSS, w: '#fffaf0', t: '#b08d62', d: '#a06a8c', f: ['#f3a8bd', '#fff1f4'] }, { r: '#a99cc9', w: '#fbf6fc', t: '#a08670', d: '#b98a4e', f: ['#f6b58f', '#ffffff'] }];
  const home = (k, L, back) => {
    const s = SK[k.v % 4], W = (x, y, w, h, o) => k.win(x, y, w, h, Object.assign({ frame: '#8b6b57', r: 2.5, warm: k.v % 2 }, o || {})), box = (x, y, w) => { k.rect(x, y, w, 4.4, 1.6, '#c98a5c', { sw: .9 }); if (!k.winter) k.flowers(x, y - 1, w, s.f); };
    k.base(2, 2, k.winter ? '#f8fbff' : '#e8eed0'); chim(k, back ? -28 : 19, [0, -106, -112, -152][L], 11, 26);
    if (L === 1) { stone(k, -31, -24, 62, 13, 3); k.wall(-30, -56, 60, 33, 3, s.w); frame(k, -30, -56, 60, 33, 3, s.t); k.gable(-34, -92, 68, 38, s.r, s.w); k.line('M-14 -57V-70M14 -57V-70M-20 -66H20', s.t, 2.6); W(-5, -76, 10, 10, { r: 5, mull: 'none' }); }
    else { const y = L === 3 ? -98 : -62; stone(k, -36, -40, 72, 28, 3); if (L === 3) { k.wall(-37, -68, 74, 30, 3, s.w); frame(k, -37, -68, 74, 30, 4, s.t); } k.wall(-39, y, 78, L === 3 ? 31 : 24, 3, s.w); frame(k, -39, y, 78, L === 3 ? 31 : 24, 4, s.t); if (L === 3) brace(k, [[-37, y + 28, -21, y + 3], [37, y + 28, 21, y + 3]], s.t); k.gable(-43, y - 42, 86, 44, s.r, s.w); brace(k, [[-13, y, -13, y - 16], [13, y, 13, y - 16], [-22, y - 13, 22, y - 13]], s.t); W(-6, y - 28, 12, 12, { r: 6, mull: 'v' }); W(-31, y + 5, 15, L === 3 ? 17 : 14); W(16, y + 5, 15, L === 3 ? 17 : 14); if (L === 3) { W(-6.5, y + 5, 13, 17, { dark: 1 }); W(-31, -62, 14, 16); W(17, -62, 14, 16); box(-32, -45, 16); box(16, -45, 16); } }
    if (back) { W(-22, L === 1 ? -47 : -33, 14, 14, { dark: 1 }); k.door(16, -12, 13, L === 1 ? 24 : 23, A.dark(s.d, .1), { square: 1, glass: false }); for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) k.ell(-32 + i * 6.8 + r * 3.4, -14 - r * 5.8, 3.4, 3.4, '#f0d2a6', { s: '#8a6248', sw: 1, so: .9 }); barrel(k, 34, -9, .8); }
    else { k.door(L === 1 ? -10 : 0, -12, 17, L === 1 ? 30 : 27, s.d); k.steps(L === 1 ? -10 : 0, -11, 20); if (L === 1) W(9, -46, 15, 16); else { W(-30, -34, 15, 14); W(16, -34, 15, 14); } k.bush(-34, -8, 16, 14); k.bush(36, -8, 14, 13); if (!k.winter) k.flowers(-41, -7, 14, s.f); k.lantern(L === 1 ? 4 : 14, -32); }
  };
  A.def('home', { w: 2, h: 2, top: 90, draw: k => home(k, Math.max(1, Math.min(3, k.lv)), k.stage) });
  A.def('bakery', { w: 3, h: 2, top: 66, chimney: [44, -136], draw(k) {
    k.base(3, 2); chim(k, 36, -132, 17, 46); stone(k, -62, -48, 124, 34, 5); k.wall(-60, -78, 84, 32, 4, '#fff3e2'); frame(k, -60, -78, 84, 32, 4); k.gable(-66, -122, 96, 46, RED, '#fff3e2'); brace(k, [[-32, -78, -32, -96], [-4, -78, -4, -96], [-44, -92, 8, -92]]); k.win(-26, -110, 16, 15, { r: 7, frame: '#8b6b57', warm: 1 });
    k.path('M20 -14V-62C20 -84 62 -84 62 -62V-14Z', k.lh('#e2d8df', '#f7f2f5', '#d9cfda')); k.line('M24 -60q6 -12 17 -13M58 -52v8M26 -40h9M50 -30h9', '#a79cb4', 1); k.path('M29 -16V-34C29 -48 53 -48 53 -34V-16Z', k.lit('#8b6a68', '#6a4a58')); k.path('M32 -16C31 -26 37 -28 38 -36C44 -31 43 -28 46 -31C51 -26 51 -20 49 -16Z', k.lit('#ffb866', '#ffc04f'), { s: 0 }); k.path('M37 -16C36 -22 40 -23 41 -28C45 -24 46 -20 44 -16Z', k.lit('#ffe9a8', '#fff2b4'), { s: 0 }); k.rect(24, -17, 34, 5, 2, '#f4eef2', { sw: 1 });
    k.win(-54, -40, 24, 22, { frame: '#8b6b57', mull: 'none', warm: 1, r: 3 }); for (const [x, y] of [[-47, -23], [-38, -23], [-46, -32], [-37, -32]]) k.ell(x, y, 4.6, 3, k.lit('#dba061', '#e59a4e'), { s: k.lit('#8f5a34', '#8a4a2c'), sw: .8 }); k.door(-14, -13, 20, 32, '#b9694f'); k.steps(-14, -12, 24);
    hang(k, 2, -52, q => { q.path('M-9 5C-13 -4 -6 -9 0 -9S13 -4 9 5Q0 9 -9 5Z', '#e3a964', { s: '#8f5a34', sw: 1.6 }); q.line('M-4 -5l2 5M2 -6l2 5', '#fff3d6', 1.8); }); k.pot(-62, -7, '#d08a62', ['#ffffff', '#ffd98a']); barrel(k, -2, -7, .7);
  } });
  A.def('smith', { w: 3, h: 2, top: 58, chimney: [-42, -132], draw(k) {
    k.base(3, 2, '#f3eee8'); chim(k, -52, -128, 20, 60); stone(k, -62, -74, 72, 60, 5, '#e6e2ec'); k.gable(-68, -110, 84, 40, SLATE, '#eee9f0'); k.win(-34, -98, 14, 13, { r: 6, frame: '#6d6a80' }); k.door(-40, -13, 20, 34, '#7b8399', { square: 1 }); k.win(-22, -46, 22, 20, { frame: '#6d6a80', warm: 1, r: 3 });
    k.rect(8, -60, 54, 46, 3, k.lg('#d8cfd6', '#efe8ec'), { sw: 1 }); k.path('M32 -16V-38C32 -48 58 -48 58 -38V-16Z', '#c9bfcb'); k.path('M36 -17V-34C36 -41 54 -41 54 -34V-17Z', k.lit('#7f6470', '#5c4358')); k.path('M39 -17C38 -25 44 -26 45 -33C51 -28 53 -22 51 -17Z', k.lit('#ff9f5c', '#ffae48'), { s: 0 }); k.path('M43 -17C42 -21 45 -23 46 -26C49 -23 49 -20 48 -17Z', k.lit('#ffe39a', '#fff0b0'), { s: 0 }); k.path('M4 -56L10 -76H60L68 -56Z', k.lg(A.light(SLATE, .3), SLATE)); k.band(1, -59, 70, 6); k.line('M8 -54V-13M63 -54V-13', A.dark(WOOD, .25), 5, { so: .5 }); k.line('M8 -54V-13M63 -54V-13', WOOD, 3.6);
    k.path('M10 -22H27Q29 -20 26 -18H22L23 -13H13L14 -18Q9 -18 10 -22Z', k.lg('#aab3c8', '#8089a4')); k.rect(12, -13, 12, 7, 1.5, '#b98558', { sw: 1 }); hang(k, 12, -86, q => { q.path('M-10 -7H4Q9 -7 11 -3H4V1H-10Z', '#9aa4bd', { sw: 1.6 }); q.line('M-3 1V11', '#b98558', 3.2); }, '#fff6e6'); k.line('M-60 -20l5 -26M-54 -20l3 -24', '#9aa4bd', 2.2); barrel(k, -58, -7, .8); k.bush(52, -6, 14, 9);
  } });
  A.def('potion', { w: 3, h: 2, top: 84, chimney: [38, -124], draw(k) {
    k.base(3, 2); chim(k, 32, -122, 12, 34); stone(k, -58, -38, 116, 25, 5); k.wall(-56, -74, 112, 38, 4, '#fbf4fb'); frame(k, -56, -74, 112, 38, 5, '#a78d9d'); const c = '#a893cf'; k.roof(-62, -106, 124, 34, c, { inset: 16, r: 12 }); cone(k, -30, -98, 40, 62, c); k.wall(-46, -102, 32, 30, 3, '#fbf4fb'); cone(k, -30, -100, 40, 60, c); k.win(-37, -94, 14, 16, { arch: 1, frame: '#7a679c' }); k.g('translate(-30 -163)', q => { q.path('M0 -6l1.8 4.4 4.4 1.6 -4.4 1.6 -1.8 4.4 -1.8 -4.4 -4.4 -1.6 4.4 -1.6Z', q.lit('#ffd87e', '#fff0a8'), { s: '#b98443', sw: .9 }); });
    k.win(-48, -56, 38, 28, { frame: '#7a679c', mull: 'none', r: 5 }); k.line('M-46 -42H-12', '#7a679c', 1.4); const flask = (x, y, c1, c2, s) => k.g(`translate(${x} ${y}) scale(${s || 1})`, q => { q.path('M-1.8 -10V-6.4C-7 -4 -6 0 0 0S7 -4 1.8 -6.4V-10Z', q.lit(c1, c2), { s: q.lit('#6b5b8c', '#5b4a86'), sw: 1 }); q.rect(-2.6, -12, 5.2, 2.6, 1, '#c79a78', { sw: .8 }); }); flask(-42, -30, '#f6a7c2', '#ff9fc6'); flask(-31, -30, '#a5dcc0', '#8ff0c4'); flask(-20, -30, '#a9c8f2', '#9cc6ff'); flask(-37, -43, '#ffd98a', '#ffe08a', .8); flask(-25, -43, '#cdb6f2', '#d4b8ff', .8);
    k.door(14, -13, 21, 36, '#8f7ab8'); k.steps(14, -12, 26); k.win(32, -52, 16, 20, { frame: '#7a679c', arch: 1 }); hang(k, 27, -58, q => { q.path('M-2.6 -10V-4C-10 0 -8 9 0 9S10 0 2.6 -4V-10Z', '#cdb6f2', { s: '#6b5b8c', sw: 1.7 }); q.line('M-4 -10H4', '#6b5b8c', 2.4); });
    k.path('M42 -8C38 -20 58 -20 54 -8Z', '#7f86a0'); k.ell(48, -16, 7, 2.4, k.lit('#a5e6c4', '#8ff5c8'), { sw: 1 }); k.pot(-60, -7, '#a893cf', ['#f3a8bd', '#ffffff']); k.bush(-42, -7, 15, 9);
  }, steam: [48, -20] });
  A.def('inn', { w: 3, h: 2, top: 92, chimney: [-44, -164], draw(k) {
    k.base(3, 2); chim(k, -51, -160, 14, 42); stone(k, -60, -44, 120, 31, 5); k.wall(-62, -80, 124, 38, 4, '#fff1d8'); frame(k, -62, -80, 124, 38, 6); brace(k, [[-60, -44, -44, -78], [60, -44, 44, -78]]); k.wall(-58, -110, 116, 31, 4, '#fff1d8'); frame(k, -58, -110, 116, 31, 6); k.roof(-66, -142, 132, 34, MOSS, { inset: 14, r: 12 }); k.gable(-22, -154, 44, 34, MOSS, '#fff1d8'); k.win(-7, -140, 14, 14, { r: 7, frame: '#8b6b57', warm: 1 });
    for (const x of [-52, -32, 18, 38]) k.win(x, -104, 13, 18, { frame: '#8b6b57', warm: 1, r: 3 }); for (const x of [-54, -34, 20, 40]) k.win(x, -72, 14, 20, { frame: '#8b6b57', warm: 1, r: 3 }); k.win(-52, -36, 26, 16, { frame: '#8b6b57', warm: 1, r: 3 }); k.win(26, -36, 26, 16, { frame: '#8b6b57', warm: 1, r: 3 }); k.door(0, -13, 25, 40, '#a9704e'); k.steps(0, -12, 32); k.lantern(-17, -44, 1.1); k.lantern(17, -44, 1.1);
    k.g('translate(0 -90)', q => { q.path('M-21 -11H21Q24 0 21 11H-21Q-24 0 -21 -11Z', '#c99468', { sw: 1.3 }); q.path('M-10 6C-14 -4 -4 -10 4 -8C10 -8 14 -4 13 0C10 2 6 1 4 4C0 8 -6 8 -10 6Z', '#f0b99c', { sw: 1.1 }); q.ell(8, -3.4, 1.2, 1.4, '#5a3b46', { s: 0 }); q.path('M-4 -7C-8 -13 -14 -12 -16 -8Z', '#fff5e2', { sw: 1 }); }); barrel(k, -56, -6); barrel(k, -43, -5, .84); k.pot(58, -7, '#d08a62', ['#ffd98a', '#ffffff']);
  } });
  A.def('magetower', { w: 2, h: 2, top: 152, draw(k) {
    k.base(2, 2, k.winter ? '#f8fbff' : '#e6ecd6'); const c = '#8a92cc'; stone(k, -24, -132, 48, 119, 7, '#efecf4'); k.path('M-31 -13C-28 -24 -26 -34 -25 -44H25C26 -34 28 -24 31 -13Z', k.lh('#d9d4e2', '#f6f3f8', '#d2cddd')); k.band(-29, -92, 58, 7, '#fffdfa'); stone(k, -29, -154, 58, 26, 5, '#f4f1f8'); k.band(-32, -131, 64, 7, '#fffdfa'); cone(k, 0, -152, 62, 66, c); for (const [x, y, r] of [[-12, -168, 3.4], [8, -178, 2.8], [2, -162, 2.4], [16, -160, 2.6]]) k.g(`translate(${x} ${y}) scale(${r / 5})`, q => q.path('M0 -6l1.6 4.4 4.4 1.6 -4.4 1.6 -1.6 4.4 -1.6 -4.4 -4.4 -1.6 4.4 -1.6Z', q.lit('#fff3c4', '#fff6b8'), { s: 0 }));
    k.line('M0 -216v-8', GOLD, 1.8); k.path('M4 -236A8 8 0 1 0 6 -224A6.4 6.4 0 1 1 4 -236Z', k.lit('#ffd87e', '#fff0a8'), { s: '#b98443', sw: 1 }); k.win(-9, -148, 18, 15, { r: 7, frame: '#6a6ea6', mull: 'v' }); k.win(-7, -120, 14, 20, { arch: 1, frame: '#6a6ea6' }); k.win(-19, -74, 11, 16, { arch: 1, frame: '#6a6ea6' }); k.win(8, -62, 11, 16, { arch: 1, frame: '#6a6ea6' }); k.door(0, -12, 18, 30, '#7f78b4'); k.steps(0, -11, 24);
    k.g('translate(26 -140) rotate(-24)', q => { q.rect(-6, -4, 26, 8, 3, q.lg('#f5d79a', '#d9a85c'), { sw: 1.1 }); q.rect(17, -5.4, 6, 11, 2, '#c98f4a', { sw: 1 }); }); k.bush(-34, -8, 15, 14); k.bush(36, -8, 13, 11); if (!k.winter) k.flowers(-42, -7, 16, ['#cdb6f2', '#ffffff']);
  } });
  A.def('dgtower', { w: 2, h: 2, top: 84, draw(k) {
    k.base(2, 2, k.winter ? '#f8fbff' : '#e6ecd2'); const c = '#e9e4ec'; k.path('M-38 -12C-35 -26 -33 -40 -32 -54H32C33 -40 35 -26 38 -12Z', k.lh('#d2ccda', '#f4f0f5', '#cfc8d6')); stone(k, -31, -128, 62, 118, 5, c); k.band(-35, -72, 70, 7); k.path('M-31 -124L-40 -138H40L31 -124Z', k.lh('#cfc8d6', '#ece7ef', '#c9c2d1')); k.rect(-42, -146, 84, 13, 3, k.lh('#d9d3e0', '#f8f5f9', '#d4cedc')); k.door(0, -12, 20, 32, '#a9836c'); k.steps(0, -11, 26);
    k.win(-6, -112, 12, 20, { arch: 1, frame: '#7f7a92' }); k.win(-21, -60, 10, 15, { arch: 1, frame: '#7f7a92' }); k.win(12, -60, 10, 15, { arch: 1, frame: '#7f7a92' });
    for (const x of [-26, 26]) { k.path(`M${x - 6} -92H${x + 6}V-66L${x} -72L${x - 6} -66Z`, RED, { sw: 1 }); k.ell(x, -82, 2.6, 2.6, '#ffe7b0', { s: 0 }); } k.line('M-31 -40q10 4 14 14M-31 -34q4 6 5 14', '#8fb37e', 2.4); if (!k.winter) k.flowers(-34, -26, 12, ['#ffffff']); k.bush(-34, -8, 16, 15); k.bush(36, -8, 13, 11);
  } });
  A.def('dgtower_f', { box: [-50, -160, 100, 34], draw(k) { batt(k, -42, -143, 84, 5, '#ece7ef'); k.band(-44, -136, 88, 5); } });
  const rock = (k, x, y, w, h, c, m) => { k.path(`M${x - w / 2} ${y}C${n1(x - w * .56)} ${n1(y - h * .7)} ${n1(x - w * .3)} ${n1(y - h)} ${n1(x - w * .04)} ${n1(y - h)}C${n1(x + w * .34)} ${n1(y - h * 1.02)} ${n1(x + w * .56)} ${n1(y - h * .6)} ${x + w / 2} ${y}Q${x} ${y + 3} ${x - w / 2} ${y}Z`, k.lg('#f4f1f6', c || '#d3cedd')); if (m) k.path(`M${n1(x - w * .36)} ${n1(y - h * .66)}C${n1(x - w * .24)} ${n1(y - h * 1.12)} ${n1(x + w * .24)} ${n1(y - h * 1.12)} ${n1(x + w * .38)} ${n1(y - h * .62)}C${n1(x + w * .2)} ${n1(y - h * .74)} ${n1(x + w * .06)} ${n1(y - h * .5)} ${n1(x - w * .08)} ${n1(y - h * .7)}C${n1(x - w * .2)} ${n1(y - h * .56)} ${n1(x - w * .3)} ${n1(y - h * .56)} ${n1(x - w * .36)} ${n1(y - h * .66)}Z`, k.leaf(), { s: '#385947', so: .45, sw: 1 }); };
  A.def('dgnest', { w: 3, h: 2, top: 14, draw(k) {
    k.ell(0, -34, 70, 34, '#5b5f95', { s: 0, o: .14 }); k.ell(0, -38, 66, 31, k.winter ? '#eef4f8' : '#c6d9a8', { sw: 1.1 }); for (const [x, y, w, h, m] of [[-46, -52, 30, 26, 1], [-20, -62, 32, 30, 0], [12, -64, 34, 32, 1], [42, -54, 30, 27, 0]]) rock(k, x, y, w, h, 0, m); k.ell(0, -36, 52, 21, k.lg('#e2cfa2', '#cdb27f'), { sw: 1 }); let d = ''; for (let i = 0; i < 26; i++) { const a = S.hash(i, 3, 5) * 6.28, r = .3 + S.hash(i, 4, 5) * .6, x = Math.cos(a) * 48 * r, y = -36 + Math.sin(a) * 18 * r; d += `M${n1(x)} ${n1(y)}l${n1(S.hash(i, 5, 5) * 12 - 6)} ${n1(S.hash(i, 6, 5) * 5 - 2)}`; } k.line(d, '#a98b56', 1.1, { so: .6 });
  } });
  A.def('dgnest_f', { box: [-80, -44, 160, 50], draw(k) { for (const [x, y, w, h, m] of [[-60, -26, 28, 22, 0], [60, -26, 28, 22, 1], [-40, -11, 32, 22, 1], [-8, -6, 34, 19, 0], [26, -7, 34, 21, 1], [50, -13, 24, 17, 0]]) rock(k, x, y, w, h, 0, m); if (!k.winter) { k.flowers(-54, -30, 16, ['#ffffff', '#ffe08a']); k.flowers(18, -24, 18, ['#ffd3dc', '#ffffff']); } k.bush(-22, -4, 14, 8); } });
  A.def('dgpool', { w: 3, h: 2, top: 16, draw(k) {
    k.ell(0, -34, 70, 34, '#5b5f95', { s: 0, o: .14 }); k.ell(0, -37, 68, 33, k.lh('#d3cedd', '#efebf2', '#cfc9d9'), { sw: 1.2 }); k.ell(0, -38, 57, 25, k.lg(k.lit('#8fd6e0', '#6fa8e0'), k.lit('#c4f0ee', '#a5d6f4')), { s: '#ffffff', sw: 1.8, so: .8 }); for (const [x, y, w, h] of [[-52, -52, 24, 18], [-28, -64, 26, 18], [2, -68, 28, 19], [32, -63, 26, 18], [54, -50, 22, 17]]) rock(k, x, y + 4, w, h, 0, x < 0 && x > -40); k.line('M-34 -40q6 -3 12 0M10 -48q7 -3 14 0M-6 -30q6 -3 12 0', '#ffffff', 1.6, { so: .75 });
  }, steam: [0, -44] });
  A.def('dgpool_f', { box: [-80, -50, 160, 56], draw(k) { const c = k.clip('M-57 -38A57 25 0 0 0 57 -38V-42H-57Z'); k.path('M-57 -34Q-30 -40 0 -34T57 -36V-8H-57Z', k.lg(k.lit('#bfeef0', '#93cbf0'), k.lit('#a9e4ea', '#86bfea')), { s: 0, o: .86, clip: c }); k.line('M-40 -31q8 -4 16 0M4 -27q8 -4 16 0M-14 -19q6 -3 12 0', '#ffffff', 1.6, { so: .8 }); for (const [x, y, w, h] of [[-62, -26, 22, 16], [-46, -13, 26, 17], [-18, -5, 28, 16], [14, -4, 30, 17], [44, -12, 26, 17], [63, -26, 20, 16]]) rock(k, x, y, w, h, 0, x === 14 || x === -46); } });
  A.def('gems', { w: 1, h: 1, top: 12, draw(k) { k.ell(0, -9, 21, 8, '#5b5f95', { s: 0, o: .15 }); k.path('M-20 -7C-18 -16 -8 -21 0 -22C10 -21 18 -16 20 -7C10 -2 -10 -2 -20 -7Z', k.lg('#ffe6a4', '#eac06c')); k.line('M-13 -9q3 -3 6 0M-3 -7q3 -3 6 0M7 -9q3 -3 6 0M-7 -14q3 -3 6 0M4 -15q3 -3 6 0', '#b98443', 1, { so: .7 }); const gem = (x, y, s, a, b) => k.g(`translate(${x} ${y}) scale(${s})`, q => { q.path('M-6 -5L-3 -9H3L6 -5L0 4Z', q.lg(q.lit(a, b), q.lit(b, a)), { sw: 1.1 }); q.line('M-6 -5H6M-2 -5L0 4L2 -5', '#ffffff', .9, { so: .75 }); }); gem(-8, -18, 1, '#f9b6c6', '#f08aa6'); gem(7, -20, 1.15, '#b5e2f6', '#7fc0ea'); gem(0, -27, .9, '#d6c4f8', '#b49bea'); gem(14, -10, .8, '#c0ecd2', '#8bd6ac'); } });
  const PK = [{ h: 236, l: [[-132, 0], [-104, -44], [-84, -62], [-62, -116], [-46, -128], [-24, -186], [-6, -236]], r: [[16, -204], [30, -166], [52, -146], [70, -96], [92, -76], [112, -34], [132, 0]], e: [[4, -200], [-8, -168], [10, -128], [-4, -88], [14, -46], [2, 0]] }, { h: 186, l: [[-132, 0], [-110, -30], [-92, -72], [-74, -88], [-52, -140], [-38, -186]], r: [[-20, -152], [-2, -134], [18, -164], [36, -132], [58, -92], [84, -66], [108, -28], [132, 0]], e: [[-30, -152], [-40, -122], [-22, -86], [-34, -44], [-20, 0]] }, { h: 212, l: [[-132, 0], [-112, -38], [-90, -54], [-68, -96], [-44, -112], [-18, -160], [12, -212]], r: [[30, -176], [44, -156], [58, -112], [80, -88], [98, -44], [132, 0]], e: [[20, -176], [6, -142], [24, -104], [8, -66], [22, -30], [12, 0]] }];
  const pine = (k, x, y, s) => k.g(`translate(${x} ${y}) scale(${s})`, q => { q.rect(-2, -6, 4, 7, 1, '#a8795c', { sw: .9 }); for (const [w, b] of [[13, -5], [10.5, -14], [7.5, -23]]) q.path(`M${-w} ${b}Q0 ${b + 4} ${w} ${b}Q3 ${b - 7} 0 ${b - 15}Q-3 ${b - 7} ${-w} ${b}Z`, q.winter ? '#e4edf3' : q.lg('#a5c9a4', '#7fab8d'), { s: '#456456', so: .5, sw: 1 }); });
  A.def('peak', { box: [-140, -246, 280, 260], draw(k) {
    const m = PK[k.v % 3], pt = l => l.map(p => p.join(' ')).join('L'), top = m.l[m.l.length - 1], d = `M${pt(m.l)}L${pt(m.r)}Q0 12 -132 0Z`; k.path(d, k.lh('#e2e1ee', '#d3d5e8'), { sw: 1.4 }); const c = k.clip(d);
    k.path(`M${top.join(' ')}L${pt(m.e)}L140 8V-250H${top[0]}Z`, k.lg('#b4bbd9', '#a3acd0'), { s: 0, clip: c }); let r = ''; for (const [x, y, w] of [[-86, -40, 16], [-58, -74, 13], [-40, -40, 15], [-24, -98, 11], [40, -88, -13], [62, -52, -15], [84, -34, -12], [34, -44, -12]]) r += `M${x} ${y}l${w} ${-Math.abs(w) * 1.3}`; k.line(r, '#7f8ab4', 1.4, { so: .42, clip: c });
    const lim = -m.h * .5, z = []; for (let i = 0; i <= 12; i++) z.push([n1(110 - i * 18), n1(lim + (i % 2 ? 24 : -8) + S.hash(i, m.h, 4) * 18)]); k.path(`M-140 -260H140V${n1(lim)}L${pt(z)}Z`, '#ffffff', { s: 0, clip: c }); k.path(`M${top.join(' ')}L${pt(m.e.slice(0, 3))}L${pt(z.filter(p => p[0] > m.e[2][0]).reverse())}V-260Z`, '#dfe7f6', { s: 0, clip: c });
    k.path('M-136 4C-112 -26 -84 -18 -62 -26C-36 -16 -10 -26 14 -20C44 -28 92 -26 136 4Q0 16 -136 4Z', k.winter ? '#eef3f8' : k.season === 2 ? '#d9cf9c' : '#c3dba9', { s: 0, clip: c }); k.path(d, 'none', { sw: 1.4 });
    for (const [x, y, s] of [[-106, -4, .85], [-88, -12, .75], [-70, -2, .95], [-48, -10, .7], [-28, -2, .85], [6, -8, .7], [30, -1, .9], [52, -11, .75], [72, -3, .95], [94, -9, .8], [110, -2, .75]]) pine(k, x + k.v % 3 * 4 - 4, y, s);
  } });
  A.def('boulder', { w: 2, h: 2, top: 8, draw(k) { k.ell(0, -22, 46, 20, '#5b5f95', { s: 0, o: .18 }); rock(k, 0, -9, 82, 62, '#bdb9cf', 1); k.path('M-6 -58C-10 -42 2 -34 -4 -12M20 -52C16 -40 26 -32 22 -18', 'none', { s: '#8d8bab', sw: 1.6, so: .6 }); rock(k, -36, -8, 24, 18, '#cfcada', 0); rock(k, 36, -7, 22, 15, '#cfcada', 1); if (!k.winter) k.flowers(-22, -7, 20, ['#ffffff', '#ffe08a']); } });
  A.def('fall', { w: 2, h: 1, box: [-64, -30, 128, 128], draw(k) { k.path('M-40 -24C-44 0 -40 30 -44 76H44C40 30 44 0 40 -24Z', k.lh('#a8d8ea', '#e2f6fb', '#b4e0ee', '#e6f8fc', '#a4d4e8'), { s: 0 }); k.line('M-28 -20C-32 10 -28 40 -32 74M-10 -20C-12 10 -8 44 -12 76M10 -20C12 14 8 40 12 76M28 -20C32 10 28 40 32 74', '#ffffff', 2.4, { so: .7 }); for (const [x, w] of [[-50, 24], [50, 22]]) { rock(k, x, 4, w, 24, 0, 1); rock(k, x * .98, 34, w * .8, 20, '#c3bed0', 0); } for (const [x, y, r] of [[-40, 78, 13], [-20, 82, 16], [2, 80, 17], [24, 83, 15], [42, 78, 12]]) k.ell(x, y, r, r * .62, '#ffffff', { s: 0, o: .92 }); } });
  S.AIS = { n1, WOOD, STONE, SLATE, RED, MOSS, GOLD, stone, frame, brace, chim, cone, pennon, batt, hang, barrel, rock, pine };
  A.def('dock', { w: 4, h: 3, top: 60, draw(k) {
    k.rect(-92, -106, 184, 98, 12, k.lh('#cdc7d6', '#efebf2', '#cac3d3')); k.rect(-90, -112, 180, 96, 11, '#f3eff3', { so: .5 }); let d = ''; for (let j = 0; j < 6; j++) for (let i = 0; i < 9; i++) if (S.hash(i, j, 12) < .5) d += `M${-84 + i * 19 + (j % 2) * 8} ${-100 + j * 15}h13v9`; k.line(d, '#bdb6c8', 1, { so: .7 });
    stone(k, 22, -128, 20, 74, 3, '#ebe6ee'); stone(k, 64, -128, 20, 74, 3, '#ebe6ee'); k.path('M40 -112H66V-84C66 -98 40 -98 40 -84Z', '#ebe6ee'); batt(k, 38, -114, 30, 3, '#f0ecf2'); cone(k, 32, -126, 24, 30, SLATE); cone(k, 74, -126, 24, 30, SLATE); pennon(k, 32, -154, RED, 1); pennon(k, 74, -154, RED, 1); k.win(28, -106, 8, 12, { arch: 1, frame: '#7f7a92' }); k.win(70, -106, 8, 12, { arch: 1, frame: '#7f7a92' });
    k.wall(-34, -92, 44, 32, 3, '#fff5e8'); frame(k, -34, -92, 44, 32, 3); k.gable(-39, -120, 54, 30, SLATE, '#fff5e8'); k.door(-22, -60, 13, 23, '#c07a52'); k.win(-8, -84, 12, 12, { frame: '#8b6b57', warm: 1 }); barrel(k, -52, -58); barrel(k, -64, -52, .9); k.rect(-60, -88, 18, 14, 2, '#d9ae82', { sw: 1 }); k.line('M-60 -81h18M-51 -88v14', '#a97f58', 1); for (const x of [-84, -84]) { k.rect(x - 4, -40, 8, 20, 2, WOOD, { sw: 1 }); k.rect(x - 4, -92, 8, 20, 2, WOOD, { sw: 1 }); } k.lantern(-84, -96, 1.2); k.lantern(-84, -44, 1.2);
  } });
  A.def('airship', { box: [-70, -112, 140, 134], draw(k) { k.ell(0, 14, 62, 6, '#ffffff', { s: 0, o: .6 }); k.line('M2 -8V-104', '#a07a5c', 3.4); k.path('M6 -98C30 -84 44 -58 46 -24C32 -30 18 -30 6 -26Z', k.lh('#fffaf0', '#f3e2cc'), { sw: 1.2 }); k.path('M-2 -96C-22 -78 -36 -54 -42 -26C-28 -30 -14 -30 -2 -26Z', k.lh('#f0c9ba', '#e6aa9a'), { sw: 1.2 }); k.line('M10 -74q14 0 24 4M10 -50q18 -2 32 4', '#d9c3a8', 1.1); pennon(k, 2, -98, SLATE, 1); k.path('M-60 -14C-40 -8 34 -8 62 -20C60 2 46 14 30 15H-34C-50 14 -58 2 -60 -14Z', k.lg('#d9a985', '#b9805e')); k.line('M-56 -5C-36 0 34 0 59 -10', '#fff3e2', 2.4); k.path('M52 -18C60 -24 66 -30 64 -38C70 -34 72 -24 62 -16Z', '#c98f6c', { sw: 1.1 }); } });
  const O = '#4a5878', I = (id, fn) => A.def('i_' + id, { box: [0, 0, 32, 32], draw: fn }), o = (w, x) => Object.assign({ s: O, sw: w || 1.6, so: .9 }, x || {});
  I('ware', k => { k.path('M4 14H22V20C22 25 19 27 13 27S4 25 4 20Z', '#aab6cf', o()); k.line('M22 16h7', O, 4.4); k.line('M22 16h7', '#c98f5c', 2.2); k.ell(13, 14, 9, 2.6, '#e3e9f4', o(1.4)); k.line('M9 9q-2 -3 0 -5M15 9q-2 -3 0 -5', '#a9b6cf', 1.8); });
  I('potion', k => { k.path('M12.6 5V12C5 15 5 28 16 28S27 15 19.4 12V5Z', '#f4f0fb', o()); k.path('M7.6 19C11 17 20 21 24.4 18.6C25 25 21 27.4 16 27.4S7.4 25 7.6 19Z', '#cdb6f2', { s: 0 }); k.path('M12.6 5V12C5 15 5 28 16 28S27 15 19.4 12V5', 'none', o()); k.rect(11, 2.6, 10, 4, 1.6, '#c98f5c', o(1.4)); k.ell(13, 22, 1.4, 1.4, '#ffffff', { s: 0 }); k.ell(18, 24, 1, 1, '#ffffff', { s: 0 }); });
  I('stew', k => { k.line('M10 9q-2 -3 0 -6M16 8q-2 -3 0 -6M22 9q-2 -3 0 -6', '#a9b6cf', 1.8); k.path('M3 14H29C29 22 24 28 16 28S3 22 3 14Z', '#d9a884', o()); k.ell(16, 14, 13, 3.8, '#c9775f', o(1.4)); k.ell(12, 13.6, 2.4, 1.3, '#ffd98a', { s: 0 }); k.ell(19, 14.4, 2.6, 1.3, '#a9cc82', { s: 0 }); });
  I('gem', k => { k.path('M4 12L10 5H22L28 12L16 28Z', k.lg('#c6e6f8', '#8cc4ec'), o()); k.line('M4 12H28M11 12L16 28L21 12L16 5L11 12', '#ffffff', 1.3, { so: .85 }); k.path('M4 12L10 5H22L28 12L16 28Z', 'none', o()); });
})(window.SKY);
; return win.SKY; })({ SKY: {} });
const A = SKY.ART, B = AIS.ART;
root.OUTDOOR = { svg: (id, o) => A.svg(id, o || {}), has: id => !!A.defs[id], list: () => A.list(), def: (id, o) => A.def(id, o), ART: A, INK: A.INK, nightify: A.nightify, mix: A.mix, light: A.light, dark: A.dark, TW: A.TW, TH: A.TH,
pal: { grass: ['#d3e8aa', '#bfe09a', '#e6da9c', '#f1f5fa'], grassDark: ['#bcd79c', '#a9cf8c', '#d6c98a', '#dfe7f0'], lake: [['#a9e4ea', '#6fbfdc'], ['#9fe2e6', '#58b4d6'], ['#a6d8e0', '#6aaccb'], ['#d8eef8', '#a9cfe8']],
    road: [['#fff6e6', '#dcbf96', '#f3e4cb'], ['#fff6e2', '#dcbd8e', '#f3e2c4'], ['#fff1dc', '#d6b184', '#f0dabc'], ['#e3d6cb', '#9d92a8', '#cbbcb4']],
    shadow: '#5b5f95', shadowO: .19, night: ['#7888d2', '#7488d2', '#6f82d6', '#7f90da'], sky: { day: ['#aedeff', '#e9f7ff'], dusk: ['#f6cebe', '#b0aad4'], night: ['#2c4680', '#4f6bb0'] } } };
(function () {
  'use strict';
  const INK = A.INK, WOOD = '#8a6a50', RED = '#d69283', SLATE = '#92a5c6', n1 = n => Math.round(n * 10) / 10, HOME = [{ r: '#d8806f', w: '#d3725f', d: '#a84f45', b: '#b45a4c' }, { r: '#7f97c4', w: '#86a5c2', d: '#5f7fa3', b: '#6b8bab' }];
  const big = (k, s, fn, x, y) => { const n = k.out.length; k.g(`translate(${x || 0} ${y || 0}) scale(${s})`, fn); for (let i = n; i < k.out.length; i++) k.out[i] = k.out[i].replace(/stroke-width="([\d.]+)"/g, (m, w) => +w <= 1.5 ? `stroke-width="${n1(w / s * 10) / 10}"` : m); return k; };
  const borrow = (k, def) => { const b = k.base; k.base = () => k; def.draw(k); k.base = b; }, away = k => { if (k.night && !k.on) k.lit = d => A.mix(d, '#7f97d0', .6); };
  const sym = (k, fn) => { const id = 's' + (k.n++), keep = k.out; k.out = []; fn(k); k.df.push(`<g id="${id}">${k.out.join('')}</g>`); k.out = keep; return id; }, put = (k, id, x, y, s) => k.raw(`<use href="#${id}" transform="translate(${n1(x)} ${n1(y)})${s ? ` scale(${s})` : ''}"/>`);
  const glow = (k, x, y, r, c, o) => { if (!k.night) return; const id = 'h' + (k.n++), q = k.lit(c, c); k.df.push(`<radialGradient id="${id}"><stop stop-color="${q}" stop-opacity="${o || .6}"/><stop offset="1" stop-color="${q}" stop-opacity="0"/></radialGradient>`); k.ell(x, y, r, r, `url(#${id})`, { s: 0 }); };
  const sh = (k, x, y, w, h, o) => k.ell(x, y, w, h || w * .2, '#5b5f95', { s: 0, o: o || .17 }), wood = k => k.lg('#eec79a', '#c79463'), wd = { s: WOOD, sw: 1.1, so: .85 }, snow = (k, x, y, w, h) => k.winter && k.snowcap(x, y, w, h || 6);
  const apple = k => sym(k, q => { q.ell(0, -3.4, 3.7, 3.5, q.rg('#ffb27c', '#ea6a4c', '#c9503f'), { s: '#96442f', sw: .9, so: .8 }); q.line('M0 -6.6q.6 -2 2.4 -2.4', '#5d8a55', 1.3); }), green = k => sym(k, q => { q.path('M0 0C-6 0 -7 -5 -4.4 -8C-3 -11 3 -11 4.4 -8C7 -5 6 0 0 0Z', q.lg('#cfe79a', '#8fc07a'), { s: '#46704f', sw: 1, so: .7 }); q.line('M0 -1V-8M0 -4L-3 -7M0 -4L3 -7', '#f0f8c8', .9); });
  const crate = (k, x, y, w, h, c) => { c = c || '#d6a872'; k.rect(x, y - h, w, h, 2, k.lg(A.light(c, .2), A.dark(c, .06)), { s: '#7d5a40', so: .8 }); k.line(`M${x + 1} ${n1(y - h * .7)}H${x + w - 1}M${x + 1} ${n1(y - h * .3)}H${x + w - 1}`, '#7d5a40', 1, { so: .4 }); k.line(`M${x + 2.5} ${y - h + 1}V${y - 1}M${x + w - 2.5} ${y - h + 1}V${y - 1}`, A.light(c, .35), 1.6); };
  const def = (n, box, draw, o) => OUTDOOR.def('y_' + n, Object.assign({ box, draw }, o || {}));
  def('house_dan', [-74, -144, 148, 150], k => {
    const W = k.winter; k.base(3, 2, W ? '#f8fbff' : ['#e8eed0', '#dfeabf', '#efe6c4'][k.season]); away(k); k.v = 1; k.rect(22.4, -106, 13.8, 26, 2, k.lh('#cbbcc8', '#ebe4ea', '#c3b4c2')); big(k, 1.28, q => borrow(q, B.defs.home), -2, 4); const fl = ['#f3a8bd', '#ffffff', '#ffd98a'];
    k.rect(8, -33, 22, 5.6, 1.8, '#c98a5c', { sw: 1 }); if (W) k.rect(7.5, -36, 23, 4, 2, '#ffffff', { so: .3 }); else { k.line('M10 -33.6q1.5 -3 3 0M17 -33.6q1.5 -3 3 0M24 -33.6q1.5 -3 3 0', '#7fb36a', 2); k.flowers(8, -34.6, 22, fl); }
    k.rect(-66, -20, 22, 9, 3, k.lg('#fffdfa', '#dcd8ee')); if (W) k.path('M-65 -19Q-62 -27 -55 -26Q-48 -27 -45 -19Z', '#ffffff', { so: .3 }); else { k.bush(-60, -19, 12, 9); k.bush(-50, -19, 12, 10); k.flowers(-65, -23, 20, ['#f58fab', '#ffffff', '#ffe08a']); }
    k.line('M51 -46V-14M66 -46V-14M51 -44Q58.5 -39 66 -44', '#a08a78', 1.4); k.rect(53, -42, 5.4, 9, 1, '#8fc0b4', { sw: .9 }); k.rect(60, -41.6, 4.6, 8, 1, '#fffaf4', { sw: .9 }); k.pot(60, -5, '#d08a62', W ? 0 : ['#ffffff', '#ffd98a']);
  });
  def('house_aluo', [-74, -138, 148, 144], k => { away(k); B.defs.smith.draw(k); });
  const barn = (k, s, H) => {
    k.g('translate(36 73)', () => { const W = k.winter; k.wall(-61, -102, 50, 29, 3, H.w); k.path('M-61 -100L-54 -116L-36 -126L-18 -116L-11 -100Z', H.w, { s: 0 }); k.line('M-54 -100V-74M-18 -100V-74M-47 -110V-100M-25 -110V-100', H.b, 1, { so: .6 });
      const rf = 'M-65 -99L-56 -117L-36 -128L-16 -117L-7 -99'; k.line(rf, INK, 6 + 2.4 / s, { so: .55 }); k.line(rf, W ? '#ffffff' : H.r, 6); if (!W) k.line(rf, A.light(H.r, .4), 1.4, { t: 'translate(0 -1.6)', sw: 1.6 });
      k.rect(-47, -95, 22, 22, 2, H.d, { s: '#fff6ec', sw: 2, so: 1 }); k.line('M-36 -94V-74M-46 -94L-37 -74M-26 -94L-35 -74M-46 -74L-37 -94M-26 -74L-35 -94', '#fff6ec', 1.6); k.win(-41, -115, 10, 10, { r: 5, mull: 'cross', frame: '#fff6ec' }); k.lantern(-54, -88, .9); glow(k, -54, -88, 15, '#ffd57a'); k.lantern(-18, -88, .9); glow(k, -18, -88, 15, '#ffd57a'); });
  };
  const silo = (k, x, w, h, H) => { sh(k, x + 2, -1, w * .6, 4); k.wall(x - w / 2, -h, w, h, 3, '#f4efe9'); for (let i = 1; i * 15 < h - 6; i++) k.band(x - w / 2 - 1.4, -i * 15 - 2, w + 2.8, 3.4, '#e3dfee'); k.dome(x, -h + 1, w / 2 + 3, w * .62, H.r); k.band(x - w / 2 - 4, -h - 2, w + 8, 5.6); k.ell(x, -h - w * .62, 2, 2, '#ffe2a0', { sw: .9 }); k.rect(x - 4, -13, 8, 13, 2, H.d, { s: '#fff6ec', sw: 1.6, so: 1 }); };
  def('barn', [-104, -146, 212, 153], k => {
    const H = HOME[k.v], L = k.lv; if (L > 2) silo(k, 65, 25, 86, H); sh(k, 0, -1, 60, 6); if (L > 1) { sh(k, -74, -1, 24, 5); k.wall(-94, -38, 44, 38, 3, H.w); k.line('M-86 -36V-1M-58 -36V-1', H.b, 1, { so: .6 }); k.path('M-98 -36L-88 -58H-46V-36Z', k.lg(A.light(H.r, .24), H.r, A.dark(H.r, .15))); if (k.winter) k.snowcap(-93, -61, 44, 12); k.band(-100, -39, 52, 6); k.rect(-84, -26, 24, 26, 2, H.d, { s: '#fff6ec', sw: 2, so: 1 }); k.line('M-83 -13H-61M-72 -25V-1', '#fff6ec', 1.6); }
    big(k, 2.1, q => barn(q, 2.1, H)); if (L > 3) silo(k, 90, 20, 64, H);
    if (L > 4) { k.line('M0 -115V-132M-7 -126H7', '#7a87a0', 1.8); k.path('M0 -139l1.6 3.6 3.8 .4 -2.8 2.6 .8 3.8 -3.4 -2 -3.4 2 .8 -3.8 -2.8 -2.6 3.8 -.4Z', k.lit('#ffd877', '#fff0b0'), { s: '#a9793f', sw: 1 }); const c = ['#f3a8bd', '#ffe08a', '#a9d6e8', '#c3b3ee', '#b9e0a5']; k.line('M-52 -58Q0 -46 52 -58', '#a08a78', 1.2); for (let i = 0; i < 9; i++) { const x = -44 + i * 11, y = -52 + 5 * (1 - Math.pow(x / 52, 2)) - 3; k.path(`M${x - 3.4} ${n1(y)}h6.8l-3.4 7Z`, c[i % 5], { sw: .9 }); } }
    if (!k.winter) { k.bush(-50, 1, 14, 10); k.bush(51, 1, 13, 9); k.flowers(-57, -2, 14, ['#ffffff', '#ffd98a']); }
  });
  def('shed', [-46, -94, 92, 100], k => { away(k); sh(k, 2, -1, 40, 5); big(k, 1.75, q => q.g('translate(41 47)', () => { q.wall(-57, -76, 32, 29, 4, '#f6e2c6'); q.line('M-55 -69H-27M-55 -61H-27M-55 -53H-27', '#c79d78', 1, { so: .5 }); q.gable(-60, -96, 38, 21, HOME[q.v].r, '#f9ead2'); q.door(-47, -47, 12, 21, q.v ? '#d9a552' : '#6f9a86'); q.win(-38, -68, 10, 10, { frame: '#9a7150' }); if (!q.winter) q.flower(-41, -81, 4.4, '#f58fab'); }));
    k.line('M31 -2L36 -34', '#a9735a', 2.6); k.path('M32.6 -33l7 2 -1.4 10 -6.4 -1.8Z', '#a9b4c9', { sw: 1.1 }); k.path('M12 0v-11h13v11Z', '#8fb7c9', { sw: 1.1 }); k.line('M12 -8l-6 -4.4M25 -9q6 1.400 1.400 7.400', '#6f93a8', 2); crate(k, -41, 1, 15, 11); const g = green(k); if (!k.winter) { put(k, g, -37, -9); put(k, g, -30, -9); } });
  const tub = (k, w, h, fill) => { sh(k, 1, 0, w / 2 + 2, 4); for (const x of [-w / 2 + 5, w / 2 - 8]) k.rect(x, -4, 4, 5, 1, '#8f6248', { sw: 1 }); k.rect(-w / 2, -h - 3, w, h + 1, 3, k.lg('#c89a74', '#a8785a'), { sw: 1.2 }); k.line(`M${-w / 2 + 3} ${n1(-h * .45 - 2)}H${w / 2 - 3}`, '#8f6248', 1, { so: .45 }); k.ell(0, -h - 2, w / 2 - 2, 4.6, '#8a6350', { sw: 1.1 }); if (fill) k.ell(0, -h - 1.4, w / 2 - 4, 3.6, fill, { s: 0 }); };
  def('trough', [-31, -26, 62, 30], k => { tub(k, 56, 13); if (k.on) { const d = k.lg('#ffeeb0', '#e8bd62'); k.path('M-23 -14C-22 -21 -14 -23 -9 -20C-5 -25 5 -25 8 -20C13 -23 21 -21 23 -14Q0 -10 -23 -14Z', d, { s: '#97692f', sw: 1.1, so: .75 }); k.line('M-15 -19l4 3M-3 -21l3 4M9 -19l-3 4M17 -18l-4 3', '#b98338', 1, { so: .8 }); } snow(k, -27, -18, 54, 0); });
  def('water', [-31, -22, 62, 26], k => { const ice = k.winter; tub(k, 56, 13, k.lv > 1 ? ice ? '#e6f3fb' : '#a5d6ea' : 0); if (k.lv > 2) { k.ell(0, -15.6, 25, 4, ice ? '#e6f3fb' : k.lg('#8cc6ee', '#c5e9f5'), { s: 0 }); k.line('M-14 -16q4 -1.400 8 0M4 -15q4 -1.400 8 0', '#ffffff', 1.2, { so: .8 }); } else if (k.lv > 1) k.ell(0, -14, 16, 2.4, ice ? '#ffffff' : '#c5e9f5', { s: 0 }); });
  const hay = (k, x, y, r) => { k.ell(x, y - r * .92, r, r * .92, k.rg('#ffeeb0', '#f0c868', '#c99443'), { s: '#97692f', sw: 1.1, so: .75 }); k.line(`M${n1(x - r * .6)} ${n1(y - r)}a${n1(r * .6)} ${n1(r * .55)} 0 1 1 ${n1(r * .7)} ${n1(r * .5)}q${n1(-r * .4)} ${n1(-r * .1)} ${n1(-r * .3)} ${n1(-r * .5)}`, '#b98338', 1.2, { so: .8 }); if (k.winter) k.path(`M${n1(x - r * .75)} ${n1(y - r * 1.4)}Q${x} ${n1(y - r * 2.35)} ${n1(x + r * .75)} ${n1(y - r * 1.4)}Q${n1(x + r * .3)} ${n1(y - r * 1.2)} ${x} ${n1(y - r * 1.45)}Q${n1(-r * .3 + x)} ${n1(y - r * 1.2)} ${n1(x - r * .75)} ${n1(y - r * 1.4)}Z`, '#ffffff', { so: .28 }); };
  def('hay', [-37, -60, 74, 65], k => { const P = [[[-17, 0], [2, 0]], [[-22, 0], [0, 0], [22, 0], [-11, -18]], [[-22, 0], [0, 0], [22, 0], [-11, -18], [11, -18], [0, -35.4]]][k.lv - 1], r = 11.4; sh(k, 1, 0, k.lv > 1 ? 36 : 28, 5); P.forEach(p => hay(k, p[0], p[1] * .9, r)); if (k.lv < 2) k.line('M16 0l9 -2M20 -3l8 3M12 -1l6 1', '#d7a64e', 1.6); });
  def('doghouse', [-38, -54, 76, 60], k => { const H = HOME[k.v]; sh(k, -8, 0, 26, 5); k.wall(-28, -26, 40, 27, 4, '#f6e2c6'); k.line('M-26 -18H10M-26 -9H10', '#c79d78', 1, { so: .5 }); k.gable(-32, -48, 48, 25, H.r, '#f9ead2'); k.path('M-17 1V-13A9 9 0 0 1 1 -13V1Z', '#6b4a48', { s: '#8f6248', sw: 1.6, so: .9 }); k.path('M-10 -30c-2.600 -3.400 -6 -.4 -3.600 2.600l3.600 3.200l3.600 -3.200c2.400 -3 -1 -6 -3.600 -2.600Z', '#fff6ec', { sw: .9 }); sh(k, 25, 1, 10, 2.6); k.path('M15 -5H35L32.600 1.600Q25 3.400 17.400 1.600Z', k.lh('#9fb6d6', '#dbe6f4', '#9fb6d6')); k.ell(25, -5, 10, 2.8, k.on ? '#c58a5c' : '#eef3fa', { sw: 1.1 }); if (k.on) k.line('M20 -5.600h.01M24 -4.800h.01M28 -5.800h.01', '#f0c890', 2.2); if (!k.winter) k.bush(-30, 1, 10, 7); });
  def('plot', [-50, -52, 102, 58], k => {
    const W = k.winter, st = k.stage, F = k.v ? k.lg('#dfb68a', '#b5835a') : k.lg('#f3d0a4', '#cf9c6b');
    if (st === 3) { const P = [[-42, -3], [42, -3], [-42, -36], [42, -36]]; k.rect(-43, -38, 86, 37, 9, W ? '#ffffff' : ['#b5d28d', '#a3c983', '#d3c183'][k.season], { s: 0, o: .7 }); k.line('M-42 -9H42M-42 -42H42M-42 -9V-42M42 -9V-42', '#fff6e6', 1.6, { dash: '5 4' }); const t = ['#7fb36a', '#5c9a63', '#b99a55', '#a9bfcf'][k.season]; k.line([[-30, -30], [-8, -12], [12, -33], [31, -26], [-34, -12], [22, -9], [2, -22]].map(([x, y]) => `M${x} ${y}q-1 -4 -3.400 -5M${x} ${y}v-6.400M${x} ${y}q1 -4 3.400 -5`).join(''), t, 1.6);
      for (const [x, y, r] of [[-17, -23, 7], [-8, -20, 4.4], [28, -14, 5.4]]) { sh(k, x + 1, y + 1, r + 1, 2.4); k.path(`M${x - r} ${y}C${x - r - 1} ${n1(y - r)} ${n1(x - r * .4)} ${n1(y - r * 1.3)} ${n1(x + r * .2)} ${n1(y - r * 1.2)}C${x + r} ${n1(y - r)} ${x + r + 1} ${n1(y - r * .5)} ${x + r} ${y}Q${x} ${y + 2} ${x - r} ${y}Z`, k.rg('#fffdfa', '#e6e3f0', '#b4b1d0')); }
      P.forEach(([x, y]) => k.path(`M${x - 2} ${y}v-9q2 -2.600 4 0v9Z`, '#f0d8b4', { s: WOOD, sw: 1, so: .8 })); return; }
    k.rect(-44, -40, 92, 42, 7, '#5b5f95', { s: 0, o: .15 }); k.rect(-46, -43, 92, 44, 5, F, wd);
    if (st === 2) { k.rect(-41, -39, 82, 32, 5, W ? k.lg('#bcd7ee', '#e6f3fb') : k.lg('#6ba3df', '#8cc6ee', '#b4e2f2'), { s: '#5f86b8', sw: 1.3, so: .7 }); k.line('M-33 -31q5 -2 9 0M-8 -22q5 -2 9 0M20 -33q5 -2 9 0M-28 -14q5 -2 9 0M22 -15q5 -2 9 0', '#ffffff', 1.3, { so: .7 }); }
    else { const wet = st === 1; k.rect(-41, -39, 82, 32, 4, wet ? '#8f6a52' : W ? '#cfc4cc' : '#b1825f', { s: '#7c5a45', so: .6 }); const d = 'M-35 -29.600H35M-35 -13.600H35'; k.line(d, wet ? '#6e4f3f' : W ? '#a99aa6' : '#8d6349', 11, { t: 'translate(0 1.800)' }); k.line(d, wet ? '#a37a5e' : W ? '#eef0f7' : '#cf9f78', 9.4); k.line(d, wet ? '#bd9474' : W ? '#ffffff' : '#e6bf98', 1.6, { t: 'translate(0 -3)', dash: '8 6' }); }
    k.rect(-47.500, -7, 95, 9, 2.4, F, wd); k.line('M-45 -2.400H45', WOOD, .9, { so: .35 }); for (const x of [-42, 42]) k.line(`M${x} -4.600h.01M${x} -.4h.01`, WOOD, 1.7); if (W) k.path('M-46 -41Q-46 -46 -40 -45.600H40Q46 -46 46 -41Q30 -39.600 20 -41.400Q8 -39.400 -4 -41.400Q-20 -39.400 -46 -41Z', '#ffffff', { so: .28 });
  });
  def('bin', [-25, -36, 50, 41], k => { sh(k, 1, 0, 23, 4); k.rect(-21, -24, 42, 12, 2.4, '#8a6350', { s: WOOD, sw: 1.1 }); if (k.on) { const a = apple(k), g = green(k); [[-14, -14], [-6, -15], [-10, -18.400]].forEach(p => put(k, a, p[0], p[1], 1.15)); [[5, -14], [14, -14.400], [9.600, -18]].forEach(p => put(k, g, p[0], p[1], 1.1)); }
    crate(k, -22, 1, 44, 17, k.v ? '#c4925f' : '#dcb07c'); k.rect(-10, -12, 20, 9, 2, '#fffaf0', { sw: 1 }); k.path('M0 -4.600c-3.400 -2.600 -4 -5.400 -1.900 -6c1 -.3 1.600 .3 1.900 1c.3 -.7 .9 -1.300 1.900 -1c2.100 .6 1.500 3.400 -1.900 6Z', k.v ? '#7f97c4' : '#e27f70', { s: 0 }); if (k.winter && !k.on) k.path('M-20 -14Q-10 -20 0 -17T20 -14Z', '#ffffff', { so: .28 }); });
  def('crates', [-25, -44, 50, 49], k => { const a = apple(k), g = green(k); sh(k, 1, 0, 22, 4); crate(k, -20, -14, 17, 13, '#e2bd8c'); put(k, g, -15, -26); put(k, g, -8, -26); crate(k, -21, 1, 20, 15); [[5, -11], [13, -11], [9, -14.500]].forEach(p => put(k, a, p[0], p[1])); crate(k, 0, 1, 19, 13, '#e2bd8c'); if (k.winter) k.path('M-20 -26Q-12 -32 -3 -26Z', '#ffffff', { so: .28 }); });
  def('cart', [-32, -40, 64, 46], k => { const g = green(k); k.g('translate(0 -14)', () => big(k, 1.3, q => { [[-7, -4], [0, -5], [7, -4]].forEach(p => put(q, g, p[0], p[1], .95)); A.defs.cart.draw(Object.assign(q, { v: 0 })); })); });
  def('logs', [-26, -50, 52, 55], k => { sh(k, 0, 0, 24, 4); const log = sym(k, q => { q.ell(0, 0, 6.6, 6.4, q.rg('#fff0d0', '#f0cc98', '#d9a56e'), { s: '#7a523c', sw: 1.8, so: 1 }); q.ell(0, 0, 3.6, 3.4, 'none', { s: '#b98256', sw: 1, so: .9 }); q.ell(0, 0, 1.1, 1.1, '#b98256', { s: 0 }); }); k.line('M-16.500 0V-26M16.500 0V-26', '#8a6a50', 2.6); [[-13.400, -6], [0, -6], [13.400, -6], [-6.700, -17.400], [6.700, -17.400], [0, -28.800]].forEach(p => put(k, log, p[0], p[1])); if (k.winter) k.path('M-8 -30Q0 -42 8 -30Q4 -27 0 -30Q-4 -27 -8 -30Z', '#ffffff', { so: .28 }); });
  def('workbench', [-29, -36, 58, 41], K0 => big(K0, .86, k => { sh(k, 1, 0, 30, 4); for (const x of [-26, 22]) k.rect(x, -18, 4.4, 19, 1.4, '#c08f6a', wd); k.rect(-24, -9, 48, 3.6, 1.4, '#d8ac80', wd); k.rect(-30, -22, 60, 6, 2, wood(k), wd); k.rect(-23, -26, 24, 4, 1.4, '#f3dcb8', wd); k.path('M4 -22.400V-29H20V-22.400Z', k.lg('#d98a7a', '#c06a5c'), { sw: 1.1 }); k.path('M8 -29v-3h8v3', 'none', { s: '#7a87a0', sw: 1.6, so: 1 }); k.line('M-20 -27l14 -4.600', '#aab4c8', 2.6); k.line('M-6 -31.600l4 -1.400', '#a9735a', 3); if (k.winter) k.path('M-29 -22Q-24 -26.500 -18 -23Z', '#ffffff', { so: .28 }); }));
  def('fire', [-27, -36, 54, 43], k => { sh(k, 0, -6, 24, 8); const st = L => L.forEach(([x, y, r]) => k.ell(x, y, r, r * .72, k.rg('#fffdfa', '#e4e1f0', '#b7b4d3'), { sw: 1.1 })); st([[-12, -14, 5], [0, -16, 5.4], [12, -14, 5]]); k.line('M-11 -5L9 -12M11 -5L-9 -12', '#7a523c', 5.4, { so: .8 }); k.line('M-11 -5L9 -12M11 -5L-9 -12', '#c08a62', 3.6);
    if (k.on) { k.path('M-9 -7C-10 -18 -3 -19 -2 -29C5 -23 9 -15 7 -7Z', k.lit('#ff9f5c', '#ffae48'), { s: 0 }); k.path('M-4 -7C-5 -13 -1 -15 0 -20C4 -16 5 -11 3 -7Z', k.lit('#ffe39a', '#fff0b0'), { s: 0 }); } st([[-18, -7, 5], [18, -7, 5], [-9, -1, 5.4], [2, 0, 5.2], [12, -1.600, 4.8]]); });
  def('sign', [-29, -34, 58, 39], k => { sh(k, 1, 0, 24, 3.4); for (const x of [-20, 16]) k.rect(x, -27, 4, 28, 1.4, k.lh('#b98867', '#d8a981', '#8f6552'), wd); k.rect(-26, -27, 52, 18, 4, wood(k), wd); k.rect(-22.600, -24, 45.200, 12, 2.6, '#fffaf0', { s: WOOD, sw: .9, so: .5 }); if (k.winter) k.snowcap(-25, -31, 50, 8); else { k.bush(-22, 1, 12, 8); k.flowers(12, 0, 14, [k.v ? '#b9c8f2' : '#f58fab', '#ffffff']); } });
  def('arch', [-36, -96, 72, 100], k => big(k, k.lv > 1 ? 1.2 : 1, q => A.defs.archway.draw(q), 0, 8));
  def('table', [-43, -88, 86, 94], k => { k.v = k.v ? 1 : 0; const st = k.stage || 0; big(k, 1.2, q => {
    if (st < 2) { const c = ['#e58a7a', '#7fb0d8'][q.v]; sh(q, 1, -9, 28, 5); for (const m of [-1, 1]) q.g(`translate(${m * 5} 0)`, () => { const X = x => n1(x * m); q.line(`M${X(20.4)} -9L${X(19)} -19L${X(21.6)} -34M${X(10)} -9L${X(11)} -19`, '#7c86a8', 1.8); q.g(`rotate(${m * 7} ${m * 20} -20)`, () => q.rect(m * 20.4 - 2, -37, 4, 17, 2, wood(q), { s: '#95623f', so: .75, sw: 1.1 })); q.rect(m > 0 ? 9 : -21, -21, 12, 3.6, 1.8, A.light(c, .3), { s: A.dark(c, .5), sw: 1.1 }); }); }
    if (st !== 1) { q.stage = 2; A.defs.cafetable.draw(q); q.stage = st; } }, 0, 9); });
  def('stump', [-18, -30, 36, 34], k => big(k, .8, q => A.defs.stump.draw(q), 0, 7));
  const POST = (x, y, h) => `M${n1(x - 2)} ${n1(y)}v${-h}q2 -2.800 4 0v${h}Z`, FC = k => k.winter ? ['#fbf3ea', '#ecd0a8', WOOD] : k.v ? ['#dcb68c', '#cfa070', '#7f5d45'] : ['#f6e3c4', '#ecd0a8', WOOD];
  def('fenceh', 0, k => { const w = k.lv, c = FC(k), h = 12, n = Math.max(1, Math.round(w / 13)); let p = ''; for (let i = 0; i <= n; i++) p += POST(-w / 2 + w * i / n, 0, h); sh(k, 1, 1, w / 2 + 2, 1.8, .12); const r = `M${-w / 2} ${-h * .72}H${w / 2}M${-w / 2} ${-h * .3}H${w / 2}`; k.line(r, c[2], 3.4, { so: .75 }); k.line(r, c[1], 1.9); k.path(p, c[0], { s: c[2], sw: 1.1, so: .8 }); if (k.winter) { let d = ''; for (let i = 0; i <= n; i++) d += `M${n1(-w / 2 + w * i / n - 1.4)} ${-h}h2.800`; k.line(d, '#ffffff', 2.4); } }, { boxOf: o => [-o.lv / 2 - 5, -18, o.lv + 10, 23] });
  def('fencev', 0, k => { const w = k.lv, c = FC(k), h = 12, n = Math.max(1, Math.round(w / 17)); let p = ''; for (let i = 0; i <= n; i++) p += POST(0, -w + w * i / n, h); const r = `M0 ${-w - h * .55}V${-h * .55}`; k.line(r, c[2], 3.8, { so: .75 }); k.line(r, c[1], 2.2); k.path(p, c[0], { s: c[2], sw: 1.1, so: .8 }); }, { boxOf: o => [-6, -o.lv - 18, 12, o.lv + 22] });
  def('stall', [-38, -104, 76, 108], k => big(k, 1.45, q => {
    const c = '#7fb8a0'; q.g('translate(0 6)', () => { sh(q, 1, -8.6, 25, 5); for (const x of [-18.600, 16]) q.rect(x, -56, 2.6, 32, 1.2, q.lh('#ffffff', '#c9c7e2'), { sw: 1 }); q.rect(-17, -46, 34, 18, 2, q.lg(q.lit('#ffe9bd', '#ffd27a'), q.lit('#fff7e2', '#fff0bd')), { s: '#a9793f', sw: .9, so: .5 });
      [['#f3a8a0', '#e8776a'], ['#b9dca0', '#7fb56e'], ['#ffe08a', '#e8b04a'], ['#cdbdf0', '#9a86d2']].forEach(([a, b], i) => { const x = -15 + i * 7.700; q.path(`M${x} -28V-37l1 -1.600h5l1 1.600V-28Z`, q.lit(a, a), { s: q.lit(b, b), sw: .9, so: 1 }); q.path(`M${x + 3.500} -30.400c-2.600 -1.400 -2.600 -4 0 -5.400c2.600 1.400 2.600 4 0 5.400Z`, q.lit('#fffaf0', '#fffaf0'), { s: 0 }); });
      q.path('M-22 -28H22V-16Q22 -12.600 18 -12.600H-18Q-22 -12.600 -22 -16Z', q.lg('#fffaf2', '#f3e2dc')); q.rect(-24, -30, 48, 4.4, 2, '#fffdfa'); q.path('M-20.600 -22.600Q-15.400 -17 -10.300 -22.600T0 -22.600T10.300 -22.600T20.600 -22.600', 'none', { s: c, sw: 2, so: 1 }); q.awning(-22, -58, 44, 13, c, 6); q.path('M0 -60C-1 -64 -5 -66 -7 -65C-6 -61 -3 -59.500 0 -60C.6 -64 4 -68 8 -67.600C8 -63 4 -60 0 -60Z', q.lg('#cfe79a', '#7fb56e'), { s: '#46704f', sw: 1 }); q.line('M22 -24Q27 -25 29 -22', '#9a7361', 2.4);
      for (const x of [-12, 12]) { q.ell(x, -11.600, 6.4, 6.4, '#fff1da', { s: '#8f6552', sw: 2, so: 1 }); q.line(`M${x - 5} -11.600h10M${x} -16.600v10M${x - 3.600} -15.200l7.200 7.200M${x + 3.600} -15.200l-7.200 7.200`, '#b98867', 1); q.ell(x, -11.600, 1.8, 1.8, '#ffdf98', { sw: .8 }); }
      if (q.winter) q.path('M-24 -61Q-22 -66 -14 -65.400Q-8 -67 -5 -64Q0 -61 5 -64Q12 -67 18 -65Q24 -65 24 -61Q18 -57.600 13 -60.600Q6 -57 0 -60.400Q-6 -57 -13 -60.600Q-19 -58 -24 -61Z', '#ffffff', { so: .22 }); });
  }));
  def('van', [-44, -48, 88, 54], k => { sh(k, 1, 0, 40, 5); const c = '#7fb8b0'; crate(k, -34, -18, 17, 13, '#e2bd8c'); hay(k, -5, -17, 8.6); const a = apple(k); put(k, a, -30, -30); put(k, a, -23, -30);
    k.path('M10 -8V-38Q10 -42 14 -42H25Q29 -42 31 -38L36 -25Q40 -24 40 -20V-8Z', k.lg(A.light(c, .3), c, A.dark(c, .1))); k.path('M16 -26V-35Q16 -37 18 -37H24Q26.500 -37 27.500 -35L31 -26Z', k.lg(k.lit('#9fd2ec', '#f6ac4c'), k.lit('#e9f8fd', '#ffeaa6')), { s: '#5f8a86', sw: 1.4, so: 1 }); k.band(8, -44, 24, 4.6); k.rect(-40, -20, 50, 14, 3, wood(k), wd); k.line('M-38 -13H8', WOOD, 1, { so: .5 }); k.rect(-41, -9, 82, 5, 2.4, '#e9e4ee'); k.ell(38.500, -15, 2.2, 2.6, k.lit('#fff1c4', '#ffe48f'), { s: '#a9793f', sw: 1 }); k.path('M22 -20c-1.600 -2.200 -4 0 -2.600 1.800l2.600 2.200 2.600 -2.200c1.400 -1.800 -1 -4 -2.600 -1.800Z', '#fffaf0', { s: 0 });
    for (const x of [-24, 24]) { k.ell(x, -5, 7.4, 7.4, '#6d769b', { sw: 1.4 }); k.ell(x, -5, 4, 4, '#f4f1f8', { sw: 1 }); k.ell(x, -5, 1.4, 1.4, '#ffdf98', { sw: .8 }); } });
})();
})(window);
