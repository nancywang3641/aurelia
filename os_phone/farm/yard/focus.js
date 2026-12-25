// ----------------------------------------------------------------
// 小窗貼在點到的東西旁邊（人、動物、田、東西）；後院不壓暗，旁邊的人照樣看得到。
//   ui.js 開卡片時給 F.at＝{ key, a: 人或動物 } ／ { key, r: [左, 上, 右, 下]（地圖座標） } ／ { btn: 按鈕 }（從按鈕底下掉出來）。
//   手機沒有旁邊的空位：小窗照舊從底下出來。
// ----------------------------------------------------------------
(function (root) {
  'use strict';
  const F = root.FOCUS = { at: null }, P = root.PAINT, $ = s => document.querySelector(s), GAP = 16, SIDE = 80, wide = () => innerWidth >= 900, lim = (v, lo, hi) => Math.max(lo, Math.min(Math.max(lo, hi), v));
  let box = null, size = [0, 0], held = null;

  const rectOf = T => { if (T.a) { const h = T.a.top || 90; return [T.a.x - h * .6, T.a.y - h, T.a.x + h * .6, T.a.y + h * .2]; } return T.r; };
  const px = (r, c) => { const w = innerWidth / 2, h = innerHeight / 2; return [(r[0] - c.x) * c.z + w, (r[1] - c.y) * c.z + h, (r[2] - c.x) * c.z + w, (r[3] - c.y) * c.z + h]; };

  // ── 小窗的位置：直接開在鏡頭停下來之後的地方；他走動時鏡頭跟著他，所以小窗停著不晃，差太多才重放
  F.init = () => { box = $('#card'); new ResizeObserver(() => { size = [box.offsetWidth, box.offsetHeight]; F.place(); }).observe(box); };
  F.place = function () {
    if (!box) return; const T = F.at, big = wide(); box.classList.toggle('near', !!(T && big)); box.classList.toggle('drop', !!(T && big && T.btn)); if (!T) { held = null; return; } if (!big) { box.style.translate = ''; held = null; return; }
    const w = size[0] || 312, h = size[1], W = innerWidth, H = innerHeight; let x, y, left = false;
    if (T.btn) { const b = $(T.btn); if (!b) return; const q = b.getBoundingClientRect(), m = q.left + q.width / 2; x = lim(m - w / 2, 12, W - SIDE - w); y = 62; box.style.setProperty('--ax', Math.round(lim(m - x, 24, w - 24)) + 'px'); }
    else {
      const r = px(rectOf(T), T.a && P.follow === T.a ? P.aim(T.a) : P.dest()); x = r[2] + GAP; if (x + w > W - SIDE && r[0] - GAP - w >= 12) { x = r[0] - GAP - w; left = true; } x = lim(x, 12, W - SIDE - w); y = lim(r[1] + (r[3] - r[1]) * .12 - 20, 62, H - 12 - h); const ay = lim(r[1] + (r[3] - r[1]) * .5 - y, 60, h - 24);
      if (T.a && held && held.key === T.key && held.h === h && held.W === W + H && held.left === left && Math.hypot(held.x - x, held.y - y) < 60) return; box.style.setProperty('--ay', Math.round(ay) + 'px');
    }
    held = { key: T.key, x, y, h, W: W + H, left }; box.style.translate = Math.round(x) + 'px ' + Math.round(y) + 'px'; box.classList.toggle('lt', left);
  };
})(window);
