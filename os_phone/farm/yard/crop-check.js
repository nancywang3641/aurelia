// 作物資料的檢查：缺格、字認不得、數字超出範圍的不收，用白話說哪一格不對。
// CROP_CHECK.one(資料, 其他作物) → { ok, errs:[…], crop }；CROP_CHECK.fromText(文字) 讀中文表格（docs/新果實格式.md 的空白範本）。
(function (root) {
  'use strict';
  const W = {
    form: { label: '形態', map: { rosette: '葉圈', tuft: '直立葉叢', head: '葉球', stalk: '高莖', ear: '穗子', trellis: '藤架', bush: '矮灌木', tree: '小果樹', lily: '水生', root: '地底', mushroom: '蕈菇', lantern: '飄燈', cactus: '仙人柱', creeper: '蔓生' } },
    leaf: { label: '葉形', map: { round: '圓葉', broad: '寬葉', pointed: '尖葉', heart: '心葉', serrated: '齒葉', feather: '羽葉', palm: '掌葉' } },
    fruit: { label: '果實形狀', map: { round: '圓果', long: '長果', pepper: '彎椒', pod: '豆莢', cluster: '莓串', heartberry: '心莓', bell: '鈴瓜', egg: '蛋果', star: '星果', drop: '水滴', moon: '月牙', cob: '玉米棒', plume: '羽穗', tuber: '塊根', lamp: '燈籠', cap: '菇傘', bloom: '花朵', cube: '方果', core: '葉心' } },
    count: { label: '果實多少', map: { few: '少', mid: '中', many: '多' } },
    mark: { label: '花紋', map: { none: '無', dot: '斑點', stripe: '條紋', star: '星點', crack: '裂紋', frost: '霜紋', ray: '太陽紋', seedot: '籽點' } },
    ripe: { label: '成熟的小動作', map: { sway: '搖擺', bounce: '彈一彈', glow: '一亮一暗', float: '飄上飄下', drip: '滴露水', shiver: '發抖', spin: '轉圈', spark: '冒星星' } },
    season: { label: '季節', map: { all: '全年', spring: '春', summer: '夏', autumn: '秋', winter: '冬' } },
    trait: { label: '特色', map: { none: '無', rain: '喜雨', dry: '耐旱', night: '夜光', bee: '招蜂' } },
    likedBy: { label: '愛吃的動物', map: { none: '無', chicken: '雞', sheep: '羊', cow: '牛' } }
  };
  const YES = { crash: '會不會崩盤', cafe: '書咖能不能指定' };
  const NUM = { days: ['熟成要澆幾次', 3, 8], seed: ['種子價', 8, 80], sell: ['賣價', 20, 200], looks: ['畫面階段', 4, 6] };
  const COL = { leaf: '葉色', fruit: '果色', accent: '點綴色', flower: '花色', seed: '種子色' };
  const NET = [4, 12], HEX = /^#[0-9a-fA-F]{6}$/;
  const len = s => Array.from(String(s || '').trim()).length;
  function one(raw, others) {
    const errs = [], d = raw || {}, o = {}, bad = (k, m) => errs.push('「' + k + '」' + m);
    if (!/^[a-z][a-z0-9]{2,15}$/.test(d.id || '')) bad('代號', '要 3～16 個小寫英文或數字，開頭是英文，現在是「' + (d.id || '空的') + '」'); o.id = d.id;
    o.name = String(d.name || '').trim(); if (len(o.name) < 2 || len(o.name) > 5) bad('名字', '要 2～5 個字，現在 ' + len(o.name) + ' 個字');
    o.desc = String(d.desc || '').trim(); if (len(o.desc) < 6 || len(o.desc) > 30) bad('介紹', '要 6～30 個字，現在 ' + len(o.desc) + ' 個字');
    (others || []).forEach(x => { if (x.id === d.id) bad('代號', '跟' + x.name + '重複了'); if (x.name === o.name) bad('名字', '已經有一種叫' + o.name); });
    Object.keys(W).forEach(k => { const v = d[k], m = W[k].map; if (v == null || v === '') return bad(W[k].label, '沒填'); if (!m[v]) return bad(W[k].label, '認不得「' + v + '」，能填：' + Object.values(m).join('、')); o[k] = v; });
    Object.keys(YES).forEach(k => { if (typeof d[k] !== 'boolean') bad(YES[k], '要填「會」或「不會」'); else o[k] = d[k]; });
    Object.keys(NUM).forEach(k => { const [n, lo, hi] = NUM[k], v = d[k]; if (typeof v !== 'number' || !Number.isInteger(v)) return bad(n, '要填整數'); if (v < lo || v > hi) return bad(n, '要在 ' + lo + '～' + hi + ' 之間，現在是 ' + v); o[k] = v; });
    o.colors = {}; const cs = d.colors || {};
    Object.keys(COL).forEach(k => { const v = cs[k]; if (v == null || v === '') { if (k === 'flower') o.colors.flower = null; else if (k === 'seed' && HEX.test(cs.fruit || '')) o.colors.seed = cs.fruit; else bad(COL[k], '沒填'); return; } if (!HEX.test(v)) return bad(COL[k], '要寫 # 加六碼，現在是「' + v + '」'); o.colors[k] = v.toLowerCase(); });
    if (o.days && o.seed && o.sell) { const net = (o.sell - o.seed) / o.days; if (net < NET[0] || net > NET[1]) bad('賣價', '每澆一次淨賺 ' + net.toFixed(1) + '（賣價減種子價，再除以澆幾次），要在 ' + NET[0] + '～' + NET[1] + ' 之間；照現在的種子價和次數，賣價可以填 ' + (o.seed + NET[0] * o.days) + '～' + (o.seed + NET[1] * o.days)); }
    return { ok: !errs.length, errs, crop: errs.length ? null : o };
  }
  // 整批：好的收下，不好的列出來
  function all(list) { const good = [], bad = []; (list || []).forEach((d, i) => { const r = one(d, good); if (r.ok) good.push(r.crop); else bad.push({ name: (d && d.name) || '第 ' + (i + 1) + ' 筆', errs: r.errs }); }); return { good, bad }; }
  // 中文表格 → 資料。一行一格「名稱：內容」，空一行或「---」換下一種
  function fromText(text) {
    const key = { 代號: 'id', 名字: 'name', 介紹: 'desc' }; Object.keys(W).forEach(k => { key[W[k].label] = k; }); Object.keys(YES).forEach(k => { key[YES[k]] = k; }); Object.keys(NUM).forEach(k => { key[NUM[k][0]] = k; }); const ck = {}; Object.keys(COL).forEach(k => { ck[COL[k]] = k; });
    const out = [], odd = []; let cur = null;
    String(text || '').split(/\r?\n/).concat('---').forEach(line => {
      const s = line.replace(/[*`>]/g, '').replace(/^\s*[-•]\s+/, '').trim();
      if (!s || /^-{3,}$/.test(s)) { if (cur && Object.keys(cur).length > 1) out.push(cur); cur = null; return; }
      const m = /^([^：:]{1,10})[：:]\s*(.*)$/.exec(s); if (!m) return; const k = m[1].trim(), v = m[2].trim(); cur = cur || { colors: {} };
      if (ck[k]) { cur.colors[ck[k]] = v || null; return; } const id = key[k]; if (!id) { odd.push('「' + k + '」這一格認不得'); return; }
      if (W[id]) { const f = Object.keys(W[id].map).find(x => W[id].map[x] === v || x === v); cur[id] = f || v; } else if (YES[id]) cur[id] = /^(會|能|可以|是)$/.test(v) ? true : /^(不會|不能|不可以|否)$/.test(v) ? false : v; else if (NUM[id]) cur[id] = v === '' ? null : Number(v); else cur[id] = v;
    });
    return { list: out, odd };
  }
  const api = { one, all, fromText, WORDS: W, YES, NUM, COL, NET, zh: (k, v) => (W[k] && W[k].map[v]) || v };
  root.CROP_CHECK = api; if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
