// 作物資料：一種作物一筆。畫面、種子攤、背包、出貨、小精靈都只讀這裡，加一種就是加一筆。
// 每一格的意思和能填什麼：docs/新果實格式.md；檢查在 crop-check.js。
(function (root) {
  'use strict';
  const C = (id, name, desc, form, leaf, fruit, count, mark, ripe, colors, days, seed, sell, o) => Object.assign({ id, name, desc, form, leaf, fruit, count, mark, ripe, colors, days, seed, sell, looks: 5, season: 'all', trait: 'none', likedBy: 'none', crash: true, cafe: true }, o || {});
  const c = (leaf, fruit, accent, flower, seed) => ({ leaf, fruit, accent, flower: flower || null, seed: seed || fruit });
  root.YARD_CROPS = [
    C('stardew', '星露豆', '藍色豆莢垂在葉子邊，開淡藍小花', 'rosette', 'round', 'pod', 'mid', 'none', 'glow', c('#7fc646', '#34cbe3', '#c8fcff', '#8ec8ff', '#a6ece0'), 4, 12, 28),
    C('sunroot', '曦根', '金橙色圓根從土裡露出肩膀', 'tuft', 'pointed', 'tuber', 'few', 'ray', 'bounce', c('#a9c64a', '#f59a2b', '#ffd07a', null, '#f2b33d'), 4, 15, 36),
    C('moonleaf', '月葉菜', '一層包一層的灰藍葉球', 'head', 'broad', 'core', 'few', 'none', 'sway', c('#4a79a8', '#b3cde6', '#79a6cf', null, '#c9c2e6'), 5, 24, 62, { likedBy: 'sheep' }),
    C('emberpepper', '燼火椒', '紅椒的皮裂開幾道橘色細紋', 'rosette', 'pointed', 'pepper', 'mid', 'crack', 'glow', c('#6fa23e', '#d9361f', '#ff9a4a', null, '#4a3a32'), 6, 32, 86),
    C('cloudberry', '雲莓', '粉紫小莓果一串一串', 'rosette', 'round', 'cluster', 'mid', 'none', 'sway', c('#8cc46a', '#c7a3ea', '#f1e3ff', '#f8cfe2', '#bfe3ff'), 5, 26, 72),
    C('frostbell', '霜鈴瓜', '一顆冰藍色的鈴形瓜，表皮有霜紋', 'rosette', 'heart', 'bell', 'few', 'frost', 'shiver', c('#6fa7a0', '#a8d2f5', '#eef8ff', null, '#8fc3f2'), 6, 36, 98),
    C('nightstar', '夜星茄', '深靛色茄子，身上有細細的星點', 'rosette', 'broad', 'egg', 'mid', 'star', 'spark', c('#3f6b52', '#4a3690', '#ffffff', '#b58df0', '#5a5690'), 7, 42, 118),
    C('honeycorn', '蜜光玉米', '高高一根莖，掛著金黃玉米', 'stalk', 'pointed', 'cob', 'few', 'none', 'sway', c('#8fbf3f', '#f6c64a', '#fff0a8', null, '#f2b640'), 5, 30, 82, { likedBy: 'cow' }),
    C('dawnberry', '晨露莓', '珊瑚紅的心形莓果，早上掛著露水', 'rosette', 'serrated', 'heartberry', 'mid', 'seedot', 'drip', c('#8cc35a', '#ef5448', '#ffe27a', '#fff4f0', '#f58f7f'), 4, 22, 58),
    C('silverwheat', '銀穗麥', '銀藍色的麥穗像一根根羽毛', 'ear', 'pointed', 'plume', 'many', 'none', 'sway', c('#6f9f8f', '#aac6e6', '#f2f8ff', null, '#cfdcea'), 5, 18, 45, { likedBy: 'chicken' })
  ];
})(typeof globalThis !== 'undefined' ? globalThis : this);
