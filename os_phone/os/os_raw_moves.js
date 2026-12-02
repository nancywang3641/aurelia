// ----------------------------------------------------------------
// [檔案] os_raw_moves.js（素顏企劃房間裡小人的動作：跳舞、走位）
// 🚨 這支是產生的，別手改：python -I tmp/raw_moves/make.py（從小人專案的房間檔抄動作；註解不抄）。
//   動作的關鍵格、裝進衣櫥小人的 installAction、走位檔播放 DANCE_SHOW 都是小人專案做的，這裡原樣用。
// 用法（os_raw_office.js）：
//   OS_RAW_MOVES.installAction(c, 'dance1') → 衣櫥動作名，c.inner({ motion: 名字, view: 'front', t }) 就畫得出來
//   OS_RAW_MOVES.DANCE_SHOW.build(show, from)／pose(plan, beat, i)／stepMotion(c, motion)；示範走位 OS_RAW_MOVES.DEMO_SHOW
//   座標是練習室的公尺（x 左右、z 前後，z 大＝靠鏡子）；換成畫面座標靠 LAYOUTS 的 fl（四個角對照）。
// ----------------------------------------------------------------
(function() {
    'use strict';
    const win = window.parent || window;
    var ACTIONS = {};
    var RF = {
        ACTIONS: ACTIONS
    };
    function _ease(x) {
        x = Math.max(0, Math.min(1, x));
        return x * x * (3 - 2 * x);
    }
    function _sampleOnce(keys, u, get) {
        var i = 0;
        for(var j = 0; j < keys.length; j++)if (keys[j].t <= u) i = j;
        var a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)];
        var w = b === a ? 0 : _ease((u - a.t) / (b.t - a.t));
        var va = get(a), vb = get(b);
        return va + (vb - va) * w;
    }
    function actionStir(id, t) {
        var A = ACTIONS[id], s = A && A.stir;
        if (!s) return null;
        var u = t / A.len;
        if (u < s.u0 || u > s.u1) return null;
        return (u - s.u0) / (s.u1 - s.u0) * s.turns * Math.PI * 2;
    }
    function installAction(c, id, opt) {
        var A = ACTIONS[id], M = c && c.M;
        if (!A || !M) return null;
        opt = opt || {};
        var hand = opt.hand || 1, key = 'rf_' + id + (A.keysBack ? (hand > 0 ? '_r4' : '_l4') : '');
        if (M.MOTIONS[key]) return key;
        var backKeys = A.keysBack ? A.keysBack.map(function(k) {
            var q = Object.assign({}, k);
            if (k.fists && A.backBoth) {
                q.fists = [
                    0,
                    1
                ].map(function(i) {
                    var f = k.fists[i] ? Object.assign({}, k.fists[i]) : {};
                    if (f.dx != null) f.dx = -f.dx;
                    return f;
                });
            } else if (k.fists) {
                var f0 = k.fists[0] ? Object.assign({}, k.fists[0]) : {};
                if (f0.dx != null) f0.dx = -f0.dx * hand;
                var arr = [
                    {},
                    {}
                ];
                arr[hand > 0 ? 0 : 1] = f0;
                q.fists = arr;
            }
            return q;
        }) : null;
        var n = function(o, k, d) {
            return o && isFinite(+o[k]) ? +o[k] : d;
        };
        var make = function(side) {
            return {
                name: A.name,
                len: A.len,
                at: function(t) {
                    var p = side ? M.restSide() : M.rest(), u = Math.max(0, Math.min(0.9999, t / A.len)), K = side || !backKeys ? A.keys : backKeys;
                    var V = function(path, k, d) {
                        return _sampleOnce(K, u, function(q) {
                            return n(path(q), k, d);
                        });
                    };
                    var bo = function(q) {
                        return q.body;
                    }, he = function(q) {
                        return q.head;
                    };
                    p.plant = true;
                    p.body.dy += V(bo, 'dy', 0);
                    p.body.rot = (p.body.rot || 0) + V(bo, 'rot', 0);
                    p.head.dy += V(he, 'dy', 0);
                    p.head.rot = (p.head.rot || 0) + V(he, 'rot', 0);
                    p.fists.forEach(function(f, i) {
                        var fi = function(q) {
                            return q.fists && q.fists[i];
                        };
                        f.x += V(fi, 'dx', 0);
                        f.y += V(fi, 'dy', 0);
                        f.rot = (f.rot || 0) + V(fi, 'rot', 0);
                    });
                    if (A.feet && p.feet) p.feet.forEach(function(f, i) {
                        var fo = function(q) {
                            return q.feet && q.feet[i];
                        };
                        f.dx += V(fo, 'dx', 0);
                        f.dy += V(fo, 'dy', 0);
                    });
                    if (!side && backKeys && A.foreBack && u >= A.foreBack[0] && u <= A.foreBack[1]) p.fists[hand > 0 ? 0 : 1].fore = true;
                    if (!side && backKeys && A.foreBoth && u >= A.foreBoth[0] && u <= A.foreBoth[1]) {
                        p.fists[0].fore = true;
                        p.fists[1].fore = true;
                    }
                    if (side && A.toMouth && M.mouthAt) {
                        var wM = _sampleOnce(A.toMouth, u, function(q) {
                            return q.v;
                        });
                        if (wM > 0.001) {
                            var mo = M.mouthAt('side', p), off = A.mouthOff || [
                                -30,
                                8
                            ], fM = p.fists[0];
                            fM.x += (mo.x + off[0] - fM.x) * wM;
                            fM.y += (mo.y + off[1] - fM.y) * wM;
                            fM.rot = (fM.rot || 0) * (1 - wM);
                        }
                    }
                    [
                        [
                            'rub',
                            -1
                        ],
                        [
                            'shake',
                            1
                        ]
                    ].forEach(function(rs) {
                        var R = A[rs[0]];
                        if (!R || u < R.u0 || u > R.u1) return;
                        var ramp = Math.min(1, (u - R.u0) / 0.03, (R.u1 - u) / 0.03), s = Math.sin(Math.PI * 2 * R.hz * t) * R.amp * ramp;
                        p.fists[0].y += s;
                        p.fists[1].y += s * rs[1];
                        if (rs[0] === 'rub') {
                            p.fists[0].x += s * 0.4;
                            p.fists[1].x += s * 0.4;
                        }
                    });
                    if (A.tap && u >= A.tap.u0 && u <= A.tap.u1) p.fists[0].y += Math.max(0, Math.sin(Math.PI * 2 * A.tap.hz * t)) * A.tap.amp;
                    if (A.chop && u >= A.chop.u0 && u <= A.chop.u1) {
                        var cr = Math.min(1, (u - A.chop.u0) / 0.03, (A.chop.u1 - u) / 0.03), ci = side || !backKeys ? 0 : (hand > 0 ? 0 : 1);
                        p.fists[ci].y -= Math.abs(Math.sin(Math.PI * A.chop.hz * t)) * A.chop.amp * cr;
                    }
                    if (A.move) {
                        for(var mi = 0; mi < A.move.length - 1; mi++){
                            var m0 = A.move[mi], m1 = A.move[mi + 1];
                            if (m0.v !== m1.v && u > m0.t && u < m1.t) {
                                var bob = Math.abs(Math.sin((u - m0.t) / (m1.t - m0.t) * Math.PI * 2)) * 4;
                                p.body.dy -= bob;
                                p.head.dy -= bob;
                            }
                        }
                    }
                    if (A.stir) {
                        var s = A.stir, an = actionStir(id, t);
                        if (an != null) {
                            var ramp = Math.min(1, (u - s.u0) / 0.03, (s.u1 - u) / 0.03);
                            var fi2 = side || !backKeys ? 0 : (hand > 0 ? 0 : 1), sgx = side || !backKeys ? 1 : -hand;
                            p.fists[fi2].x += sgx * s.rx * Math.cos(an) * ramp;
                            p.fists[fi2].y += s.ry * Math.sin(an) * ramp;
                        }
                    }
                    if (A.sit) {
                        var ss = _sampleOnce(A.sit, u, function(q) {
                            return q.v;
                        }), hd = A.hands ? _sampleOnce(A.hands, u, function(q) {
                            return q.v;
                        }) : 0, br = Math.sin(Math.PI * 2 * t / 2.4);
                        p.sit = ss;
                        p.body.dy += 8 * ss;
                        p.body.sy = (p.body.sy || 1) + 0.02 * br * ss;
                        p.body.sx = (p.body.sx || 1) - 0.015 * br * ss;
                        if (A.land && u >= A.land[0] && u <= A.land[1]) {
                            var ld = Math.sin(Math.PI * (u - A.land[0]) / (A.land[1] - A.land[0]));
                            p.body.sy -= 0.05 * ld;
                            p.body.sx += 0.04 * ld;
                        }
                        p.fists.forEach(function(f, i) {
                            var lx = f.x - (side ? 12 : 0) * ss, ly = f.y - 16 * ss, rr = side ? -10 : (i ? 1 : -1) * 8;
                            f.x = lx;
                            f.y = ly;
                            f.rot = (f.rot || 0) + rr * ss;
                            if (hd > 0 && M.tableSpot && M.TABLE_SPOTS) {
                                var q = M.tableSpot(side ? 'side' : 'front', M.TABLE_SPOTS.hands[side ? 1 - i : i]);
                                f.x = lx + (q.x - lx) * hd;
                                f.y = ly + (q.y + 0.4 * br - ly) * hd;
                            }
                        });
                    }
                    return p;
                }
            };
        };
        M.MOTIONS[key] = make(false);
        M.SIDE_MOTIONS[key] = make(true);
        return key;
    }
    function _f(n) {
        return Math.round(n * 100) / 100;
    }
    function shade(hex, k) {
        var n = parseInt(hex.slice(1), 16), c = [
            n >> 16 & 255,
            n >> 8 & 255,
            n & 255
        ];
        c = c.map(function(v) {
            return Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
        });
        return '#' + c.map(function(v) {
            return ('0' + v.toString(16)).slice(-2);
        }).join('');
    }
    function _grabG(src, name) {
        var idx = src.indexOf('<g data-mochi="' + name + '"');
        if (idx < 0) return '';
        var gt = src.indexOf('>', idx), dep = 1, k2 = gt + 1;
        while(dep > 0 && k2 < src.length){
            var o2 = src.indexOf('<g', k2), c2 = src.indexOf('</g>', k2);
            if (c2 < 0) break;
            if (o2 >= 0 && o2 < c2) {
                dep++;
                k2 = o2 + 2;
            } else {
                dep--;
                if (dep === 0) return src.slice(idx, c2 + 4);
                k2 = c2 + 4;
            }
        }
        return '';
    }
    function _towelInHands(svg, t, A, u) {
        var re = /<g data-mochi="fist-(left|right)" transform="translate\(([-\d.]+) ([-\d.]+)\)/g, m, pts = [];
        while((m = re.exec(svg)))pts.push([
            +m[2],
            +m[3]
        ]);
        if (!pts.length) return svg;
        var cx = pts.reduce(function(a, q) {
            return a + q[0];
        }, 0) / pts.length, cy = pts.reduce(function(a, q) {
            return a + q[1];
        }, 0) / pts.length;
        var rubbing = A.rub && u >= A.rub.u0 && u <= A.rub.u1, wob = rubbing ? Math.sin(Math.PI * 2 * A.rub.hz * t) : 0;
        var w = 62 + 6 * wob, h = 76 - 4 * Math.abs(wob), x0 = cx - w / 2, y0 = cy - 14, sk = 7 * wob;
        var col = '#c3dab4', ed = shade(col, -0.38), st = '#f6efe2';
        var d = 'M ' + _f(x0) + ' ' + _f(y0) + ' Q ' + _f(cx) + ' ' + _f(y0 - 7) + ' ' + _f(x0 + w) + ' ' + _f(y0) + ' L ' + _f(x0 + w + 3 + sk) + ' ' + _f(y0 + h - 6) + ' Q ' + _f(x0 + w + 2 + sk) + ' ' + _f(y0 + h) + ' ' + _f(x0 + w - 4 + sk) + ' ' + _f(y0 + h) + ' L ' + _f(x0 + 2 + sk) + ' ' + _f(y0 + h) + ' Q ' + _f(x0 - 3 + sk) + ' ' + _f(y0 + h) + ' ' + _f(x0 - 3 + sk) + ' ' + _f(y0 + h - 6) + ' Z';
        var g = '<g class="rf-towel-held"><path d="' + d + '" fill="' + col + '" stroke="' + ed + '" stroke-width="2.2" stroke-linejoin="round"/>';
        g += '<path d="M ' + _f(x0 - 1 + sk) + ' ' + _f(y0 + h - 16) + ' L ' + _f(x0 + w + 1 + sk) + ' ' + _f(y0 + h - 16) + '" stroke="' + st + '" stroke-width="6" stroke-linecap="round"/>';
        [
            0.36,
            0.64
        ].forEach(function(k, i) {
            var fx = x0 + w * k + sk * 0.5 + (i ? 1 : -1) * 2 * wob;
            g += '<path d="M ' + _f(fx) + ' ' + _f(y0 + 6) + ' Q ' + _f(fx + 3 * (i ? 1 : -1)) + ' ' + _f(y0 + h * 0.45) + ' ' + _f(fx + sk * 0.6) + ' ' + _f(y0 + h - 18) + '" fill="none" stroke="' + ed + '" stroke-width="1.4" stroke-linecap="round" opacity="0.55"/>';
        });
        g += '</g>';
        var at = svg.indexOf('<g data-mochi="fist-left"');
        return at < 0 ? (/<\/svg>\s*$/.test(svg) ? svg.replace(/<\/svg>\s*$/, g + '</svg>') : svg + g) : svg.slice(0, at) + g + svg.slice(at);
    }
    function _shoesInHand(svg, A, u, o) {
        var which = u >= A.carry[0][0] && u < A.carry[0][1] ? 0 : u >= A.carry[1][0] && u < A.carry[1][1] ? 1 : -1;
        if (which < 0) return svg;
        var at = svg.indexOf('<g data-mochi="fist-left"'), m = at < 0 ? null : svg.slice(at).match(/^<g data-mochi="fist-left" transform="translate\(([-\d.]+) ([-\d.]+)\)/);
        if (!m) return svg;
        var slip = (which === 0) === (o.dir === 'out'), col = slip ? (o.slipper || [
            '#7fb6e0',
            '#eef6fb'
        ]) : (o.own || [
            '#8a6a52',
            '#d8c3a0'
        ]);
        var fx = +m[1], fy = +m[2], g = '<g class="rf-shoes-held" transform="translate(' + _f(fx) + ' ' + _f(fy + 30) + ') rotate(-8) scale(1.3) translate(' + _f(-fx) + ' ' + _f(-fy - 10) + ')">';
        [
            [
                8,
                4
            ],
            [
                0,
                0
            ]
        ].forEach(function(off) {
            var x0 = fx - 26 + off[0], y0 = fy + 10 - off[1], ed = shade(col[0], -0.4), so = shade(col[1], -0.25);
            g += '<rect x="' + _f(x0) + '" y="' + _f(y0 + 16) + '" width="46" height="7" rx="3.5" fill="' + col[1] + '" stroke="' + so + '" stroke-width="1.6"/>';
            if (slip) g += '<path d="M ' + _f(x0 + 4) + ' ' + _f(y0 + 17) + ' Q ' + _f(x0 + 12) + ' ' + _f(y0 + 6) + ' ' + _f(x0 + 24) + ' ' + _f(y0 + 8) + ' L ' + _f(x0 + 24) + ' ' + _f(y0 + 17) + ' Z" fill="' + col[0] + '" stroke="' + ed + '" stroke-width="1.8" stroke-linejoin="round"/>';
            else g += '<path d="M ' + _f(x0 + 2) + ' ' + _f(y0 + 17) + ' Q ' + _f(x0 + 1) + ' ' + _f(y0 + 3) + ' ' + _f(x0 + 16) + ' ' + _f(y0 + 2) + ' L ' + _f(x0 + 30) + ' ' + _f(y0 + 2) + ' Q ' + _f(x0 + 44) + ' ' + _f(y0 + 4) + ' ' + _f(x0 + 44) + ' ' + _f(y0 + 17) + ' Z" fill="' + col[0] + '" stroke="' + ed + '" stroke-width="1.8" stroke-linejoin="round"/>';
        });
        g += '</g>';
        return svg.slice(0, at) + g + svg.slice(at);
    }
    function _remoteInHand(svg, A, u) {
        var at = svg.indexOf('<g data-mochi="fist-left"'), m = at < 0 ? null : svg.slice(at).match(/^<g data-mochi="fist-left" transform="translate\(([-\d.]+) ([-\d.]+)\)/);
        if (!m) return svg;
        var fx = +m[1], fy = +m[2], pressK = -1;
        (A.remotePress || []).forEach(function(w) {
            if (u >= w[0] && u <= w[1]) pressK = (u - w[0]) / (w[1] - w[0]);
        });
        var ang = pressK >= 0 ? 8 : (u < A.remoteHeld[0] + 0.015 || u > A.remoteHeld[1] - 0.015) ? -22 : -12;
        var g = '<g class="rf-remote" transform="translate(' + _f(fx) + ' ' + _f(fy) + ') rotate(' + ang + ')">';
        g += '<rect x="-82" y="-11" width="78" height="22" rx="9" fill="#fbf6ec" stroke="#8f897e" stroke-width="3"/>';
        g += '<circle cx="-66" cy="0" r="5" fill="#e58a8a"/>';
        g += '<circle cx="-50" cy="0" r="4" fill="#a7a3a0"/>';
        g += '<circle cx="-36" cy="0" r="4" fill="#a7a3a0"/>';
        if (pressK >= 0) {
            var op = Math.sin(Math.PI * pressK);
            g += '<g class="rf-remote-ir" opacity="' + _f(0.55 + 0.45 * op) + '">';
            g += '<circle cx="-83" cy="0" r="4.8" fill="#e58a8a"/>';
            g += '<path d="M -93 -12 Q -101 0 -93 12" fill="none" stroke="#e58a8a" stroke-width="4.2" stroke-linecap="round"/>';
            g += '<path d="M -106 -20 Q -118 0 -106 20" fill="none" stroke="#e58a8a" stroke-width="3.8" stroke-linecap="round" opacity="' + _f(0.5 + 0.5 * pressK) + '"/>';
            g += '</g>';
        }
        g += '</g>';
        return svg.slice(0, at) + g + svg.slice(at);
    }
    function _bookInHand(svg, A, u) {
        var at = svg.indexOf('<g data-mochi="fist-left"'), m = at < 0 ? null : svg.slice(at).match(/^<g data-mochi="fist-left" transform="translate\(([-\d.]+) ([-\d.]+)\)/);
        if (!m) return svg;
        var fx = +m[1], fy = +m[2], isOpen = A.bookOpen && u >= A.bookOpen[0] && u <= A.bookOpen[1];
        var flipK = -1;
        (A.pageFlip || []).forEach(function(w) {
            if (u >= w[0] && u <= w[1]) flipK = (u - w[0]) / (w[1] - w[0]);
        });
        var g = '';
        if (!isOpen) {
            g = '<g class="rf-book-held" transform="translate(' + _f(fx - 20) + ' ' + _f(fy - 10) + ') rotate(-18)">';
            g += '<rect x="-32" y="-18" width="46" height="32" rx="5" fill="#e56b76" stroke="#8f3b44" stroke-width="2.6"/>';
            g += '<rect x="-26" y="-13" width="38" height="22" rx="3" fill="#fffaf1" stroke="#c8bcab" stroke-width="1.6"/>';
            g += '<rect x="-32" y="-18" width="11" height="32" rx="4" fill="#d15561" stroke="#8f3b44" stroke-width="2.4"/>';
            g += '</g>';
        } else {
            g = '<g class="rf-book-held" transform="translate(' + _f(fx - 20) + ' ' + _f(fy - 14) + ') rotate(12)">';
            g += '<path d="M -42 -22 L -6 -8 L -14 22 L -46 8 Z" fill="#d15561" stroke="#8f3b44" stroke-width="2.6" stroke-linejoin="round"/>';
            g += '<path d="M -38 -25 Q -18 -26 -2 -8 L -10 17 Q -24 2 -42 3 Z" fill="#f7efe0" stroke="#b9ad9b" stroke-width="1.8" stroke-linejoin="round"/>';
            g += '<line x1="-31" y1="-14" x2="-14" y2="-7" stroke="#c7bcb0" stroke-width="2.1" stroke-linecap="round"/>';
            g += '<line x1="-33" y1="-6" x2="-16" y2="1" stroke="#c7bcb0" stroke-width="2.1" stroke-linecap="round"/>';
            g += '<path d="M -2 -8 Q 16 -18 32 -10 L 24 16 Q 8 10 -10 17 Z" fill="#fffaf1" stroke="#b9ad9b" stroke-width="1.8" stroke-linejoin="round"/>';
            g += '<line x1="5" y1="-6" x2="22" y2="-3" stroke="#c7bcb0" stroke-width="2.1" stroke-linecap="round"/>';
            g += '<line x1="2" y1="2" x2="19" y2="5" stroke="#c7bcb0" stroke-width="2.1" stroke-linecap="round"/>';
            g += '<path d="M -12 17 Q 8 11 26 16 L 23 23 Q 5 18 -15 24 Z" fill="#e56b76" stroke="#8f3b44" stroke-width="2.4" stroke-linejoin="round"/>';
            if (flipK >= 0) {
                var px = -30 + 52 * flipK, py = -26 - Math.sin(Math.PI * flipK) * 18;
                g += '<path class="rf-book-flip" d="M -2 -8 Q ' + _f(px * 0.5) + ' ' + _f(py) + ' ' + _f(px) + ' -14 L ' + _f(px - 6) + ' 12 Q ' + _f(px * 0.5 - 4) + ' ' + _f(py + 26) + ' -10 17 Z" fill="#ffffff" stroke="#b9ad9b" stroke-width="1.8" stroke-linejoin="round"/>';
            }
            g += '</g>';
        }
        return svg.slice(0, at) + g + svg.slice(at);
    }
    function _gamepadInHand(svg, A, u) {
        var at = svg.indexOf('<g data-mochi="fist-left"'), m = at < 0 ? null : svg.slice(at).match(/^<g data-mochi="fist-left" transform="translate\(([-\d.]+) ([-\d.]+)\)/);
        if (!m) return svg;
        var fx = +m[1], fy = +m[2], wob = Math.sin(u * 48) * 3;
        var g = '<g class="rf-gamepad" transform="translate(' + _f(fx - 22) + ' ' + _f(fy - 4) + ') rotate(' + _f(-10 + wob) + ')">';
        g += '<path d="M -30 -10 Q 0 -14 26 -8 Q 32 0 28 12 Q 20 18 12 10 L -14 10 Q -22 18 -30 12 Q -36 2 -30 -10 Z" fill="#464754" stroke="#262730" stroke-width="2.6" stroke-linejoin="round"/>';
        g += '<circle cx="-16" cy="-1" r="4.2" fill="#7de2ff"/>';
        g += '<circle cx="10" cy="-3" r="3.4" fill="#ff7d97"/>';
        g += '<circle cx="17" cy="2" r="3.4" fill="#ffe07d"/>';
        g += '</g>';
        return svg.slice(0, at) + g + svg.slice(at);
    }
    function decorateFrame(c, id, t, svg, view) {
        var A = ACTIONS[id], M = c && c.M;
        if (!A || !M) return svg;
        var u = Math.max(0, Math.min(0.9999, t / A.len));
        if (A.towelHeld && u >= A.towelHeld[0] && u <= A.towelHeld[1]) svg = _towelInHands(svg, t, A, u);
        if (A.carry) svg = _shoesInHand(svg, A, u, arguments[5] || {});
        if (view === 'side' && A.remoteHeld && u >= A.remoteHeld[0] && u <= A.remoteHeld[1]) svg = _remoteInHand(svg, A, u);
        if (view === 'side' && A.bookHeld && u >= A.bookHeld[0] && u <= A.bookHeld[1]) svg = _bookInHand(svg, A, u);
        if (view === 'side' && A.gamepadHeld && u >= A.gamepadHeld[0] && u <= A.gamepadHeld[1]) svg = _gamepadInHand(svg, A, u);
        if ((view === 'side' || view === 'back') && A.knifeHeld && u >= A.knifeHeld[0] && u <= A.knifeHeld[1]) {
            var kh = (arguments[5] || {}).hand || 1, kname = view === 'back' && kh > 0 ? 'fist-right' : 'fist-left';
            var kat = svg.indexOf('<g data-mochi="' + kname + '"'), km = kat < 0 ? null : svg.slice(kat).match(/^<g data-mochi="[\w-]+" transform="translate\(([-\d.]+) ([-\d.]+)\)/);
            if (km) {
                var kflip = view === 'back' && kh > 0 ? ' scale(-1 1)' : '';
                var kg = '<g class="rf-knife" transform="translate(' + _f(+km[1]) + ' ' + _f(+km[2]) + ')' + kflip + ' rotate(-18)">';
                kg += '<path d="M -8 -3 L -54 -5 Q -62 -4 -60 4 L -50 13 L -8 9 Z" fill="#e3eaee" stroke="#5f6b74" stroke-width="2.4" stroke-linejoin="round"/>';
                kg += '<path d="M -14 -1 L -50 -2" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" opacity="0.8"/>';
                kg += '<rect x="-10" y="-4.5" width="30" height="11" rx="5" fill="#9a6338" stroke="#5c3518" stroke-width="2.2"/>';
                kg += '</g>';
                svg = svg.slice(0, kat) + kg + svg.slice(kat);
            }
        }
        if (view === 'side' && A.penHeld && u >= A.penHeld[0] && u <= A.penHeld[1]) {
            var pat = svg.indexOf('<g data-mochi="fist-left"'), pm = pat < 0 ? null : svg.slice(pat).match(/^<g data-mochi="fist-left" transform="translate\(([-\d.]+) ([-\d.]+)\)/);
            if (pm) {
                var pfx = +pm[1], pfy = +pm[2];
                var pg = '<g class="rf-pen" transform="translate(' + _f(pfx) + ' ' + _f(pfy) + ') rotate(-42)">';
                pg += '<rect x="-36" y="-4.5" width="48" height="9" rx="4.5" fill="#e58a8a" stroke="#8f3b44" stroke-width="2.2"/>';
                pg += '<path d="M -35 -4 L -48 0 L -35 4 Z" fill="#fffaf1" stroke="#8f3b44" stroke-width="2" stroke-linejoin="round"/>';
                pg += '<circle cx="-47" cy="0" r="1.8" fill="#4a4744"/>';
                pg += '</g>';
                svg = svg.slice(0, pat) + pg + svg.slice(pat);
            }
        }
        if (view === 'side' && A.snackHeld && u >= A.snackHeld[0] && u <= A.snackHeld[1]) {
            var sat = svg.indexOf('<g data-mochi="fist-left"'), sm = sat < 0 ? null : svg.slice(sat).match(/^<g data-mochi="fist-left" transform="translate\(([-\d.]+) ([-\d.]+)\)/);
            if (sm) {
                var sfx = +sm[1], sfy = +sm[2], bitten = A.snackBite && u >= A.snackBite;
                var sg = '<g class="rf-snack-held" transform="translate(' + _f(sfx - 22) + ' ' + _f(sfy - 10) + ') rotate(-8)">';
                if (!bitten) {
                    sg += '<path d="M -22 14 L 22 14 L 22 -8 L -18 -14 Z" fill="#f5d38c" stroke="#9e6d36" stroke-width="2.4" stroke-linejoin="round"/>';
                    sg += '<path d="M -20 3 L 22 3" stroke="#f29aa8" stroke-width="5" stroke-linecap="round"/>';
                    sg += '<path d="M -20 -13 Q -6 -22 8 -14 Q 18 -18 23 -8 L 22 -4 Q 6 -10 -20 -8 Z" fill="#fffaf2" stroke="#b5a694" stroke-width="2" stroke-linejoin="round"/>';
                    sg += '<path d="M -2 -16 Q -8 -28 2 -30 Q 12 -28 6 -16 Z" fill="#e85a6b" stroke="#8f2d3a" stroke-width="2" stroke-linejoin="round"/>';
                    sg += '<path d="M -2 -29 L 2 -33 L 6 -29" fill="none" stroke="#6aa35b" stroke-width="2.4" stroke-linecap="round"/>';
                } else {
                    sg += '<path d="M -22 14 L 20 14 L 20 -2 Q 10 0 8 -8 Q 0 -6 -4 -12 L -18 -14 Z" fill="#f5d38c" stroke="#9e6d36" stroke-width="2.4" stroke-linejoin="round"/>';
                    sg += '<path d="M -20 4 L 18 4" stroke="#f29aa8" stroke-width="4.6" stroke-linecap="round"/>';
                    sg += '<path d="M -20 -13 Q -10 -20 -2 -12 L -4 -8 Q -12 -10 -20 -8 Z" fill="#fffaf2" stroke="#b5a694" stroke-width="2" stroke-linejoin="round"/>';
                    sg += '<circle cx="14" cy="-16" r="2.6" fill="#f5d38c" stroke="#9e6d36" stroke-width="1"/>';
                    sg += '<circle cx="22" cy="-10" r="2.1" fill="#fffaf2" stroke="#b5a694" stroke-width="1"/>';
                }
                sg += '</g>';
                svg = svg.slice(0, sat) + sg + svg.slice(sat);
            }
        }
        if (view === 'side' && A.dishHeld && u >= A.dishHeld[0] && u <= A.dishHeld[1]) {
            var dat = svg.indexOf('<g data-mochi="fist-left"'), dm = dat < 0 ? null : svg.slice(dat).match(/^<g data-mochi="fist-left" transform="translate\(([-\d.]+) ([-\d.]+)\)/);
            if (dm) {
                var dfx = +dm[1], dfy = +dm[2], scb = Math.sin(t * 10) * 4.5;
                var dg = '<g class="rf-dish-held" transform="translate(' + _f(dfx - 34) + ' ' + _f(dfy - 16) + ')">';
                dg += '<ellipse cx="0" cy="0" rx="28" ry="23" transform="rotate(-14)" fill="#f0f8ff" stroke="#547ca3" stroke-width="3"/>';
                dg += '<ellipse cx="0" cy="0" rx="19" ry="15" transform="rotate(-14)" fill="#ffffff" stroke="#7cb4e0" stroke-width="2.6"/>';
                dg += '<g transform="translate(' + _f(6 + scb) + ' ' + _f(-3 - scb * 0.5) + ') rotate(16)">';
                dg += '<rect x="-13" y="-8" width="26" height="15" rx="4" fill="#ffe055" stroke="#a67c14" stroke-width="2.2"/>';
                dg += '<rect x="-13" y="2.8" width="26" height="5" rx="2" fill="#6ebd6e"/>';
                dg += '</g>';
                [
                    [
                        -16,
                        -26,
                        7.2,
                        0
                    ],
                    [
                        6,
                        -34,
                        5.6,
                        0.35
                    ],
                    [
                        -6,
                        -42,
                        4.4,
                        0.7
                    ]
                ].forEach(function(bb) {
                    var by = bb[1] - ((t * 1.6 + bb[3]) % 1) * 18, bx = bb[0] + Math.sin(t * 4 + bb[3] * 6) * 3.5;
                    dg += '<circle cx="' + _f(bx) + '" cy="' + _f(by) + '" r="' + _f(bb[2]) + '" fill="#dff4ff" fill-opacity="0.85" stroke="#6db3dc" stroke-width="1.8"/>';
                    dg += '<circle cx="' + _f(bx - bb[2] * 0.32) + '" cy="' + _f(by - bb[2] * 0.32) + '" r="' + _f(bb[2] * 0.28) + '" fill="#ffffff"/>';
                });
                if (u >= 0.56) {
                    dg += '<path d="M -14 -24 Q -14 -12 -2 -12 Q -14 -12 -14 0 Q -14 -12 -26 -12 Q -14 -12 -14 -24 Z" fill="#ffe26a" stroke="#c98f1e" stroke-width="1.6"/>';
                }
                dg += '</g>';
                svg = svg.slice(0, dat) + dg + svg.slice(dat);
            }
        }
        if (view === 'side' && A.mugHeld && u >= A.mugHeld[0] && u <= A.mugHeld[1]) {
            var mat = svg.indexOf('<g data-mochi="fist-left"'), mm = mat < 0 ? null : svg.slice(mat).match(/^<g data-mochi="fist-left" transform="translate\(([-\d.]+) ([-\d.]+)\)/);
            if (mm) {
                var mfx = +mm[1], mfy = +mm[2], sw1 = Math.sin(t * 4.2) * 3.5, sw2 = Math.sin(t * 4.2 + 2.1) * 3.5;
                var mg = '<g class="rf-mug-held" transform="translate(' + _f(mfx - 28) + ' ' + _f(mfy - 8) + ')">';
                mg += '<path d="M 16 -12 Q 34 -12 34 2 Q 34 16 16 16" fill="none" stroke="#8c4f42" stroke-width="6.2" stroke-linecap="round"/>';
                mg += '<path d="M 16 -12 Q 34 -12 34 2 Q 34 16 16 16" fill="none" stroke="#e89c8a" stroke-width="3.2" stroke-linecap="round"/>';
                mg += '<rect x="-24" y="-22" width="42" height="46" rx="10" fill="#e89c8a" stroke="#8c4f42" stroke-width="2.8"/>';
                mg += '<rect x="-22" y="-3" width="38" height="12" rx="2" fill="#fbf6ec"/>';
                mg += '<ellipse cx="-3" cy="-20" rx="16" ry="5" fill="#7a482c" stroke="#5a331d" stroke-width="1.6"/>';
                mg += '<path d="M -10 -29 Q ' + _f(-10 + sw1) + ' -44 ' + _f(-10 - sw1) + ' -58" fill="none" stroke="#d9cfc0" stroke-width="4.6" stroke-linecap="round" opacity="0.55"/>';
                mg += '<path d="M -10 -29 Q ' + _f(-10 + sw1) + ' -44 ' + _f(-10 - sw1) + ' -58" fill="none" stroke="#ffffff" stroke-width="2.8" stroke-linecap="round" opacity="0.9"/>';
                mg += '<path d="M 5 -31 Q ' + _f(5 + sw2) + ' -46 ' + _f(5 - sw2) + ' -60" fill="none" stroke="#d9cfc0" stroke-width="4.2" stroke-linecap="round" opacity="0.5"/>';
                mg += '<path d="M 5 -31 Q ' + _f(5 + sw2) + ' -46 ' + _f(5 - sw2) + ' -60" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity="0.85"/>';
                mg += '</g>';
                svg = svg.slice(0, mat) + mg + svg.slice(mat);
            }
        }
        if (view === 'side' && A.bagHeld && u >= A.bagHeld[0] && u <= A.bagHeld[1]) {
            var bat = svg.indexOf('<g data-mochi="fist-left"'), bm = bat < 0 ? null : svg.slice(bat).match(/^<g data-mochi="fist-left" transform="translate\(([-\d.]+) ([-\d.]+)\)/);
            if (bm) {
                var bfx = +bm[1], bfy = +bm[2], swg = Math.sin(t * 5) * 4;
                var bg = '<g class="rf-trashbag" transform="translate(' + _f(bfx) + ' ' + _f(bfy + 8) + ') rotate(' + _f(swg) + ')">';
                bg += '<path d="M -3 -4 Q -14 -20 -4 -22 Q 2 -14 0 -4 Q 6 -20 14 -16 Q 10 -6 3 -4 Z" fill="#fbf9f3" stroke="#9e988e" stroke-width="2.2" stroke-linejoin="round"/>';
                bg += '<path d="M -8 0 Q -34 18 -30 52 Q -26 70 0 70 Q 26 70 30 52 Q 34 18 8 0 Z" fill="#fbf9f3" stroke="#9e988e" stroke-width="2.4" stroke-linejoin="round"/>';
                bg += '<path d="M -10 18 Q -14 38 -8 56" fill="none" stroke="#d4cec4" stroke-width="2" stroke-linecap="round"/>';
                bg += '<path d="M 10 18 Q 14 36 8 54" fill="none" stroke="#d4cec4" stroke-width="2" stroke-linecap="round"/>';
                bg += '</g>';
                svg = svg.slice(0, bat) + bg + svg.slice(bat);
            }
        }
        if (A.sparkle && u >= A.sparkle[0] && u <= A.sparkle[1]) {
            var sk = (u - A.sparkle[0]) / (A.sparkle[1] - A.sparkle[0]), sop = Math.sin(Math.PI * sk);
            var sp = '<g class="rf-sparkle" opacity="' + _f(0.35 + 0.65 * sop) + '">';
            [
                [
                    125,
                    255,
                    16
                ],
                [
                    260,
                    240,
                    14
                ],
                [
                    110,
                    325,
                    12
                ],
                [
                    272,
                    315,
                    15
                ],
                [
                    190,
                    200,
                    13
                ]
            ].forEach(function(q, qi) {
                var rr = q[2] * (0.65 + 0.55 * Math.sin(Math.PI * ((sk + qi * 0.17) % 1))), cx = q[0] + (qi % 2 ? 1 : -1) * sk * 14, cy = q[1] - sk * 18;
                sp += '<path d="M ' + _f(cx) + ' ' + _f(cy - rr) + ' Q ' + _f(cx) + ' ' + _f(cy) + ' ' + _f(cx + rr) + ' ' + _f(cy) + ' Q ' + _f(cx) + ' ' + _f(cy) + ' ' + _f(cx) + ' ' + _f(cy + rr) + ' Q ' + _f(cx) + ' ' + _f(cy) + ' ' + _f(cx - rr) + ' ' + _f(cy) + ' Q ' + _f(cx) + ' ' + _f(cy) + ' ' + _f(cx) + ' ' + _f(cy - rr) + ' Z" fill="#ffe68a" stroke="#d4a03c" stroke-width="1.4"/>';
            });
            sp += '</g>';
            svg = /<\/svg>\s*$/.test(svg) ? svg.replace(/<\/svg>\s*$/, sp + '</svg>') : svg + sp;
        }
        if (A.shake && u >= A.shake.u0 && u <= A.shake.u1) {
            var dz = '', k0 = (u - A.shake.u0) / (A.shake.u1 - A.shake.u0);
            (svg.match(/<g data-mochi="fist-(?:left|right)" transform="translate\(([-\d.]+) ([-\d.]+)\)/g) || []).forEach(function(s0) {
                var mm = s0.match(/translate\(([-\d.]+) ([-\d.]+)\)/), x0 = +mm[1], y0 = +mm[2];
                [
                    [
                        -1,
                        .0
                    ],
                    [
                        1,
                        .33
                    ],
                    [
                        -0.4,
                        .66
                    ],
                    [
                        0.6,
                        .15
                    ]
                ].forEach(function(q) {
                    var k = (k0 * 3 + q[1]) % 1, x = x0 + q[0] * (16 + k * 22), y = y0 - 8 + k * 30 - 22 * Math.sin(Math.PI * k);
                    dz += '<path d="M ' + _f(x) + ' ' + _f(y - 5) + ' Q ' + _f(x + 3.6) + ' ' + _f(y + 1) + ' ' + _f(x) + ' ' + _f(y + 2.4) + ' Q ' + _f(x - 3.6) + ' ' + _f(y + 1) + ' ' + _f(x) + ' ' + _f(y - 5) + ' Z" fill="#bfe6fa" stroke="#6fb3d8" stroke-width="1" opacity="' + _f(1 - k * 0.7) + '"/>';
                });
            });
            svg = /<\/svg>\s*$/.test(svg) ? svg.replace(/<\/svg>\s*$/, dz + '</svg>') : svg + dz;
        }
        if (view === 'side' && (A.phone || A.mosaic)) {
            var add = '', mo2 = null, key2 = installAction(c, id, {}), p2 = M.SIDE_MOTIONS[key2].at(t);
            if (A.phone && u >= A.phone[0] && u <= A.phone[1]) {
                var fm = svg.match(/<g data-mochi="fist-left" transform="translate\(([-\d.]+) ([-\d.]+)\)/);
                if (fm) {
                    var px = +fm[1] - 4, py = +fm[2] - 16;
                    add += '<g class="rf-phone" transform="translate(' + _f(px) + ' ' + _f(py) + ') rotate(-18) scale(1.5)">' + '<ellipse cx="7" cy="0" rx="9" ry="15" fill="#bfe6ff" opacity="0.35"/>' + '<rect x="-5" y="-15" width="10" height="30" rx="3.5" fill="#f2a7b8" stroke="#a8606f" stroke-width="1.5"/>' + '<rect x="3" y="-12.5" width="2.4" height="25" rx="1.2" fill="#e6f6ff"/>' + '<circle cx="-1.5" cy="-10" r="1.6" fill="#a8606f"/></g>';
                }
            }
            var sitV = A.sit ? _sampleOnce(A.sit, u, function(k) {
                return k.v;
            }) : 0;
            if (A.mosaic && sitV > 0.6) {
                mo2 = M.mouthAt('side', p2);
                var cx0 = mo2.x + (A.mosaicOff || [
                    55,
                    59
                ])[0], cy0 = mo2.y + (A.mosaicOff || [
                    55,
                    59
                ])[1], cs = 15, pal = [
                    '#f9c6d3',
                    '#c9e7d2',
                    '#d8cdf2',
                    '#fbe3a6',
                    '#bfe1f5'
                ], sh = Math.floor(t * 3);
                var mz = '<g class="rf-mosaic" opacity="' + _f(Math.min(1, (sitV - 0.6) * 5)) + '">';
                for(var mi = 0; mi < 4; mi++)for(var mj = 0; mj < 3; mj++){
                    mz += '<rect x="' + _f(cx0 + (mi - 2) * cs) + '" y="' + _f(cy0 + (mj - 1.5) * cs) + '" width="' + cs + '" height="' + cs + '" rx="1.6" fill="' + pal[(mi * 7 + mj * 3 + sh) % 5] + '" stroke="#ffffff" stroke-width="1.2"/>';
                }
                add = mz + '</g>' + add;
            }
            if (add) svg = /<\/svg>\s*$/.test(svg) ? svg.replace(/<\/svg>\s*$/, add + '</svg>') : svg + add;
        }
        if (!A.held || view !== 'side') return svg;
        if (u < A.held[0] || u > A.held[1]) return svg;
        var at = svg.indexOf('<g data-mochi="fist-left"'), m = svg.slice(at).match(/^<g data-mochi="fist-left" transform="translate\(([-\d.]+) ([-\d.]+)\)/);
        if (at < 0 || !m) return svg;
        var fx = +m[1], fy = +m[2], key = installAction(c, id, {}), p = M.SIDE_MOTIONS[key].at(t), mo = M.mouthAt('side', p);
        var wM = A.toMouth ? _sampleOnce(A.toMouth, u, function(k) {
            return k.v;
        }) : 0;
        var d0 = [
            -0.35,
            -0.94
        ], d1 = [
            mo.x - fx,
            mo.y - fy
        ], l1 = Math.hypot(d1[0], d1[1]) || 1;
        d1 = [
            d1[0] / l1,
            d1[1] / l1
        ];
        var dx = d0[0] + (d1[0] - d0[0]) * wM, dy = d0[1] + (d1[1] - d0[1]) * wM, dl = Math.hypot(dx, dy) || 1;
        dx /= dl;
        dy /= dl;
        var reach = 40 + (Math.max(40, l1 + 3) - 40) * wM, a = [
            fx - dx * 10,
            fy - dy * 10
        ], b = [
            fx + dx * reach,
            fy + dy * reach
        ], nx = -dy, ny = dx;
        var col = '#9cc08e', ed = shade(col, -0.4), g = '<g class="rf-held">';
        g += '<line x1="' + _f(a[0]) + '" y1="' + _f(a[1]) + '" x2="' + _f(b[0]) + '" y2="' + _f(b[1]) + '" stroke="' + ed + '" stroke-width="7" stroke-linecap="round"/>';
        g += '<line x1="' + _f(a[0]) + '" y1="' + _f(a[1]) + '" x2="' + _f(b[0]) + '" y2="' + _f(b[1]) + '" stroke="' + col + '" stroke-width="4.4" stroke-linecap="round"/>';
        var hb = [
            b[0] - dx * 11,
            b[1] - dy * 11
        ], side = ny < 0 ? 1 : -1, ox = nx * side * 5, oy = ny * side * 5;
        g += '<path d="M ' + _f(hb[0] + ox * 0.5) + ' ' + _f(hb[1] + oy * 0.5) + ' L ' + _f(b[0] + ox * 0.5) + ' ' + _f(b[1] + oy * 0.5) + ' L ' + _f(b[0] + ox * 1.6) + ' ' + _f(b[1] + oy * 1.6) + ' L ' + _f(hb[0] + ox * 1.6) + ' ' + _f(hb[1] + oy * 1.6) + ' Z" fill="#ffffff" stroke="' + ed + '" stroke-width="1.4" stroke-linejoin="round"/>';
        g += '</g>';
        var fo = A.foam ? _sampleOnce(A.foam, u, function(k) {
            return k.v;
        }) : 0, fz = '';
        if (fo > 0.02) {
            [
                [
                    -3,
                    1,
                    7.5
                ],
                [
                    5,
                    5,
                    6
                ],
                [
                    -1,
                    9,
                    5.5
                ],
                [
                    8,
                    -2,
                    5
                ],
                [
                    -9,
                    6,
                    4.5
                ],
                [
                    2,
                    -5,
                    4
                ]
            ].forEach(function(q) {
                fz += '<circle cx="' + _f(mo.x + q[0]) + '" cy="' + _f(mo.y + q[1]) + '" r="' + _f(q[2] * fo) + '" fill="#ffffff" stroke="#b9d3df" stroke-width="1.2"/>';
            });
            [
                0,
                0.5
            ].forEach(function(ph) {
                var k = (t * 0.8 + ph) % 1, bx = mo.x - 8 + Math.sin((t + ph) * 5) * 3, by = mo.y - 6 - k * 26;
                fz += '<circle cx="' + _f(bx) + '" cy="' + _f(by) + '" r="' + _f(2.4 * fo * (1 - k * 0.5)) + '" fill="#ffffff" stroke="#b9d3df" stroke-width="1" opacity="' + _f(1 - k) + '"/>';
            });
        }
        return /<\/svg>\s*$/.test(svg) ? svg.replace(/<\/svg>\s*$/, g + fz + '</svg>') : svg + g + fz;
    }
    RF.installAction = installAction;
    var _decorators = [];
    RF.addDecorator = function(fn) {
        _decorators.push(fn);
    };
    RF.decorateFrame = function(c, id, t, svg, view) {
        svg = decorateFrame.apply(null, arguments);
        for(var i = 0; i < _decorators.length; i++)svg = _decorators[i](c, id, t, svg, view, arguments[5]);
        return svg;
    };
    if (RF && RF.ACTIONS && !RF.ACTIONS.dance1) RF.ACTIONS.dance1 = (function() {
        var BEAT = 0.25, DOWN = 7, keys = [];
        var hi = {
            dx: 46,
            dy: -40,
            rot: 10
        }, lo = {
            dx: 42,
            dy: -8,
            rot: -6
        };
        var f = function(o, s) {
            return {
                dx: o.dx * s,
                dy: o.dy + DOWN,
                rot: o.rot * s
            };
        };
        for(var i = 0; i <= 4; i++){
            var odd = i % 2, sw = odd ? 2 : -2;
            keys.push({
                t: i * BEAT,
                body: {
                    dy: DOWN,
                    rot: sw
                },
                head: {
                    dy: DOWN,
                    rot: -sw * 1.5
                },
                fists: odd ? [
                    f(lo, 1),
                    f(hi, -1)
                ] : [
                    f(hi, 1),
                    f(lo, -1)
                ]
            });
            if (i < 4) keys.push({
                t: i * BEAT + BEAT * 0.5,
                body: {
                    dy: -1,
                    rot: 0
                },
                head: {
                    dy: -1,
                    rot: 0
                },
                fists: [
                    {
                        dx: 44,
                        dy: -25,
                        rot: 2
                    },
                    {
                        dx: -44,
                        dy: -25,
                        rot: -2
                    }
                ]
            });
        }
        return {
            name: '定點舞・彈拳',
            len: 2.0,
            view: 'front',
            bpm: 120,
            beats: 4,
            keys: keys
        };
    })();
    if (RF && RF.ACTIONS && !RF.ACTIONS.dance2) RF.ACTIONS.dance2 = (function() {
        var BEAT = 1 / 8, DOWN = 7, k0 = RF.ACTIONS.dance1.keys[0], keys = [
            {
                t: 0,
                body: k0.body,
                head: k0.head,
                fists: k0.fists
            }
        ];
        var C = function(dx, dy, rot) {
            return [
                {
                    dx: dx,
                    dy: dy,
                    rot: rot
                },
                {
                    dx: -dx,
                    dy: dy,
                    rot: -rot
                }
            ];
        };
        for(var i = 0; i < 4; i++){
            keys.push({
                t: i * BEAT + BEAT * 0.35,
                body: {
                    dy: DOWN
                },
                head: {
                    dy: DOWN,
                    rot: i % 2 ? 3 : -3
                },
                fists: C(72, -42 + DOWN, 18)
            });
            keys.push({
                t: i * BEAT + BEAT * 0.8,
                body: {
                    dy: -1
                },
                head: {
                    dy: -1
                },
                fists: C(34, -30, 4)
            });
        }
        var up = {
            dx: -48,
            dy: -255,
            rot: -35
        }, hip = {
            dx: 24,
            dy: -6,
            rot: 0
        };
        var P = function(left, d) {
            var a = left ? [
                up,
                hip
            ] : [
                hip,
                up
            ];
            return a.map(function(o, j) {
                var s = j ? -1 : 1;
                return {
                    dx: o.dx * s,
                    dy: o.dy + d,
                    rot: o.rot * s
                };
            });
        };
        for(var j = 0; j < 4; j++){
            var L = j % 2 === 0, lean = L ? -4 : 4;
            keys.push({
                t: 0.5 + j * BEAT + BEAT * 0.3,
                body: {
                    dy: DOWN,
                    rot: lean
                },
                head: {
                    dy: DOWN,
                    rot: lean * 1.5
                },
                fists: P(L, DOWN)
            });
            keys.push({
                t: 0.5 + j * BEAT + BEAT * 0.75,
                body: {
                    dy: 0,
                    rot: lean * 0.5
                },
                head: {
                    dy: 0,
                    rot: lean
                },
                fists: P(L, 0)
            });
        }
        keys.push({
            t: 1,
            body: k0.body,
            head: k0.head,
            fists: k0.fists
        });
        return {
            name: '定點舞・拍手指天',
            len: 4.0,
            view: 'front',
            bpm: 120,
            beats: 8,
            keys: keys
        };
    })();
    if (RF && RF.ACTIONS && !RF.ACTIONS.dance3) RF.ACTIONS.dance3 = (function() {
        var BEAT = 1 / 8, DOWN = 7, CROSS = 24, LIFT = 18, KICK = 26, k0 = RF.ACTIONS.dance1.keys[0], F0 = [
            {
                dx: 0,
                dy: 0
            },
            {
                dx: 0,
                dy: 0
            }
        ];
        var keys = [
            {
                t: 0,
                body: k0.body,
                head: k0.head,
                fists: k0.fists,
                feet: F0
            }
        ];
        var M2 = function(a, b) {
            return [
                a,
                {
                    dx: -b.dx,
                    dy: b.dy,
                    rot: -b.rot
                }
            ];
        };
        var X = M2({
            dx: 100,
            dy: -54 + DOWN,
            rot: 36
        }, {
            dx: 100,
            dy: -34 + DOWN,
            rot: 36
        });
        var OPEN = M2({
            dx: -34,
            dy: -66,
            rot: -22
        }, {
            dx: -34,
            dy: -66,
            rot: -22
        });
        for(var i = 0; i < 4; i++){
            var ft = i % 2 ? [
                {
                    dx: 0,
                    dy: 0
                },
                {
                    dx: -CROSS,
                    dy: 2
                }
            ] : [
                {
                    dx: CROSS,
                    dy: 2
                },
                {
                    dx: 0,
                    dy: 0
                }
            ];
            keys.push({
                t: i * BEAT + BEAT * 0.35,
                body: {
                    dy: DOWN,
                    rot: i % 2 ? 2 : -2
                },
                head: {
                    dy: DOWN,
                    rot: i % 2 ? -3 : 3
                },
                fists: X,
                feet: ft
            });
            keys.push({
                t: i * BEAT + BEAT * 0.8,
                body: {
                    dy: -1
                },
                head: {
                    dy: -1
                },
                fists: OPEN,
                feet: F0
            });
        }
        for(var j = 0; j < 4; j++){
            var Lf = j % 2 === 0, s = Lf ? 1 : -1;
            var lift = Lf ? [
                {
                    dx: -KICK,
                    dy: -LIFT
                },
                {
                    dx: 0,
                    dy: 0
                }
            ] : [
                {
                    dx: 0,
                    dy: 0
                },
                {
                    dx: KICK,
                    dy: -LIFT
                }
            ];
            var punch = {
                dx: -82 * s,
                dy: -16,
                rot: -20 * s
            }, fling = {
                dx: -36 * s,
                dy: -92,
                rot: -30 * s
            };
            var fs = Lf ? [
                fling,
                punch
            ] : [
                punch,
                fling
            ];
            keys.push({
                t: 0.5 + j * BEAT + BEAT * 0.35,
                body: {
                    dy: -3,
                    rot: -3 * s
                },
                head: {
                    dy: -3,
                    rot: -4 * s
                },
                fists: fs,
                feet: lift
            });
            keys.push({
                t: 0.5 + j * BEAT + BEAT * 0.85,
                body: {
                    dy: DOWN
                },
                head: {
                    dy: DOWN
                },
                fists: [
                    {
                        dx: 40,
                        dy: -30 + DOWN,
                        rot: 0
                    },
                    {
                        dx: -40,
                        dy: -30 + DOWN,
                        rot: 0
                    }
                ],
                feet: F0
            });
        }
        keys.push({
            t: 1,
            body: k0.body,
            head: k0.head,
            fists: k0.fists,
            feet: F0
        });
        return {
            name: '定點舞・交叉抬腳',
            len: 4.0,
            view: 'front',
            bpm: 120,
            beats: 8,
            feet: true,
            keys: keys
        };
    })();
    ACTIONS.openFridge = {
        name: '開冰箱',
        len: 4.6,
        view: 'side',
        keys: [
            {
                t: 0
            },
            {
                t: .12,
                head: {
                    rot: -4
                },
                fists: [
                    {},
                    {
                        dx: -70,
                        dy: -40,
                        rot: -20
                    }
                ]
            },
            {
                t: .2,
                head: {
                    rot: -4
                },
                fists: [
                    {},
                    {
                        dx: -74,
                        dy: -42,
                        rot: -20
                    }
                ]
            },
            {
                t: .34,
                body: {
                    rot: 3
                },
                head: {
                    rot: -2
                },
                fists: [
                    {},
                    {
                        dx: -8,
                        dy: -36,
                        rot: -10
                    }
                ]
            },
            {
                t: .42,
                head: {
                    rot: -4
                },
                fists: [
                    {},
                    {
                        dx: -20,
                        dy: -14
                    }
                ]
            },
            {
                t: .5,
                body: {
                    rot: -6,
                    dy: 2
                },
                head: {
                    rot: -12,
                    dy: 3
                },
                fists: [
                    {},
                    {
                        dx: -24,
                        dy: -16
                    }
                ],
                expr: 'happy'
            },
            {
                t: .64,
                body: {
                    rot: -6,
                    dy: 2
                },
                head: {
                    rot: -12,
                    dy: 3
                },
                fists: [
                    {},
                    {
                        dx: -24,
                        dy: -16
                    }
                ],
                expr: 'happy'
            },
            {
                t: .72,
                head: {
                    rot: -4
                },
                fists: [
                    {},
                    {
                        dx: -10,
                        dy: -40,
                        rot: -10
                    }
                ]
            },
            {
                t: .76,
                head: {
                    rot: -4
                },
                fists: [
                    {},
                    {
                        dx: -10,
                        dy: -40,
                        rot: -10
                    }
                ]
            },
            {
                t: .88,
                head: {
                    rot: -3
                },
                fists: [
                    {},
                    {
                        dx: -72,
                        dy: -40,
                        rot: -20
                    }
                ]
            },
            {
                t: 1
            }
        ],
        keysBack: [
            {
                t: 0
            },
            {
                t: .12,
                body: {
                    rot: 3
                },
                head: {
                    rot: 5
                },
                fists: [
                    {
                        dx: 38,
                        dy: -100,
                        rot: 15
                    },
                    {}
                ]
            },
            {
                t: .2,
                body: {
                    rot: 3
                },
                head: {
                    rot: 5
                },
                fists: [
                    {
                        dx: 40,
                        dy: -102,
                        rot: 15
                    },
                    {}
                ]
            },
            {
                t: .34,
                body: {
                    rot: 5
                },
                head: {
                    rot: 6
                },
                fists: [
                    {
                        dx: 78,
                        dy: -80,
                        rot: 10
                    },
                    {}
                ]
            },
            {
                t: .42,
                body: {
                    rot: 2
                },
                head: {
                    rot: 3
                },
                fists: [
                    {
                        dx: 12,
                        dy: -24
                    },
                    {}
                ]
            },
            {
                t: .5,
                body: {
                    dy: 2
                },
                head: {
                    dy: 4
                },
                expr: 'happy'
            },
            {
                t: .64,
                body: {
                    dy: 2
                },
                head: {
                    dy: 4
                },
                expr: 'happy'
            },
            {
                t: .72,
                body: {
                    rot: 5
                },
                head: {
                    rot: 6
                },
                fists: [
                    {
                        dx: 78,
                        dy: -80,
                        rot: 10
                    },
                    {}
                ]
            },
            {
                t: .76,
                body: {
                    rot: 5
                },
                head: {
                    rot: 6
                },
                fists: [
                    {
                        dx: 78,
                        dy: -80,
                        rot: 10
                    },
                    {}
                ]
            },
            {
                t: .88,
                body: {
                    rot: 3
                },
                head: {
                    rot: 5
                },
                fists: [
                    {
                        dx: 40,
                        dy: -100,
                        rot: 15
                    },
                    {}
                ]
            },
            {
                t: 1
            }
        ],
        door: [
            {
                t: 0,
                v: 0
            },
            {
                t: .2,
                v: 0
            },
            {
                t: .34,
                v: .7
            },
            {
                t: .42,
                v: 1
            },
            {
                t: .76,
                v: 1
            },
            {
                t: .88,
                v: 0
            },
            {
                t: 1,
                v: 0
            }
        ],
        move: [
            {
                t: 0,
                v: 0
            },
            {
                t: .42,
                v: 0
            },
            {
                t: .5,
                v: 1
            },
            {
                t: .64,
                v: 1
            },
            {
                t: .72,
                v: 0
            },
            {
                t: 1,
                v: 0
            }
        ]
    };
    ACTIONS.chopVeg = {
        name: '切菜',
        len: 6.0,
        view: 'side',
        keys: [
            {
                t: 0
            },
            {
                t: .1,
                head: {
                    rot: -4
                },
                fists: [
                    {
                        dx: -54,
                        dy: -20,
                        rot: -8
                    },
                    {}
                ]
            },
            {
                t: .17,
                body: {
                    rot: -4,
                    dy: 1
                },
                head: {
                    rot: -9,
                    dy: 2
                },
                fists: [
                    {
                        dx: -58,
                        dy: -26,
                        rot: -12
                    },
                    {
                        dx: -80,
                        dy: -22
                    }
                ],
                expr: 'calm'
            },
            {
                t: .5,
                body: {
                    rot: -4,
                    dy: 1
                },
                head: {
                    rot: -9,
                    dy: 2
                },
                fists: [
                    {
                        dx: -62,
                        dy: -26,
                        rot: -12
                    },
                    {
                        dx: -82,
                        dy: -22
                    }
                ],
                expr: 'happy'
            },
            {
                t: .84,
                body: {
                    rot: -4,
                    dy: 1
                },
                head: {
                    rot: -9,
                    dy: 2
                },
                fists: [
                    {
                        dx: -66,
                        dy: -26,
                        rot: -12
                    },
                    {
                        dx: -84,
                        dy: -22
                    }
                ],
                expr: 'happy'
            },
            {
                t: .9,
                head: {
                    rot: -4
                },
                fists: [
                    {
                        dx: -54,
                        dy: -20,
                        rot: -8
                    },
                    {}
                ]
            },
            {
                t: 1,
                expr: 'happy'
            }
        ],
        keysBack: [
            {
                t: 0
            },
            {
                t: .1,
                body: {
                    rot: 2
                },
                head: {
                    rot: 3
                },
                fists: [
                    {
                        dx: 50,
                        dy: -60
                    },
                    {}
                ]
            },
            {
                t: .17,
                body: {
                    rot: 4,
                    dy: 1
                },
                head: {
                    rot: 6,
                    dy: 2
                },
                fists: [
                    {
                        dx: 82,
                        dy: -96,
                        rot: 10
                    },
                    {}
                ]
            },
            {
                t: .84,
                body: {
                    rot: 4,
                    dy: 1
                },
                head: {
                    rot: 6,
                    dy: 2
                },
                fists: [
                    {
                        dx: 82,
                        dy: -96,
                        rot: 10
                    },
                    {}
                ]
            },
            {
                t: .9,
                body: {
                    rot: 2
                },
                head: {
                    rot: 3
                },
                fists: [
                    {
                        dx: 50,
                        dy: -60
                    },
                    {}
                ]
            },
            {
                t: 1
            }
        ],
        foreBack: [
            .08,
            .92
        ],
        chop: {
            u0: .18,
            u1: .83,
            hz: 2.6,
            amp: 10
        },
        cut: [
            {
                t: 0,
                v: 0
            },
            {
                t: .18,
                v: 0
            },
            {
                t: .83,
                v: 1
            },
            {
                t: 1,
                v: 1
            }
        ],
        knifeHeld: [
            .11,
            .89
        ]
    };
    ACTIONS.toPot = {
        name: '下鍋',
        len: 3.2,
        view: 'side',
        keys: [
            {
                t: 0,
                fists: [
                    {
                        dx: -30,
                        dy: -28,
                        rot: -10
                    },
                    {}
                ]
            },
            {
                t: .2,
                head: {
                    rot: -6
                },
                fists: [
                    {
                        dx: -86,
                        dy: -82,
                        rot: -10
                    },
                    {}
                ]
            },
            {
                t: .38,
                body: {
                    rot: -4,
                    dy: 1
                },
                head: {
                    rot: -8,
                    dy: 2
                },
                fists: [
                    {
                        dx: -88,
                        dy: -80,
                        rot: -50
                    },
                    {}
                ]
            },
            {
                t: .58,
                body: {
                    rot: -4,
                    dy: 1
                },
                head: {
                    rot: -8,
                    dy: 2
                },
                fists: [
                    {
                        dx: -88,
                        dy: -80,
                        rot: -50
                    },
                    {}
                ]
            },
            {
                t: .74,
                head: {
                    rot: -3
                },
                fists: [
                    {
                        dx: -36,
                        dy: -12
                    },
                    {}
                ],
                expr: 'happy'
            },
            {
                t: 1,
                expr: 'happy'
            }
        ],
        keysBack: [
            {
                t: 0,
                fists: [
                    {
                        dx: 20,
                        dy: -50
                    },
                    {}
                ]
            },
            {
                t: .2,
                body: {
                    rot: 4
                },
                head: {
                    rot: 6
                },
                fists: [
                    {
                        dx: 46,
                        dy: -118,
                        rot: 10
                    },
                    {}
                ]
            },
            {
                t: .58,
                body: {
                    rot: 4
                },
                head: {
                    rot: 6
                },
                fists: [
                    {
                        dx: 46,
                        dy: -118,
                        rot: 40
                    },
                    {}
                ]
            },
            {
                t: .74,
                fists: [
                    {
                        dx: 24,
                        dy: -40
                    },
                    {}
                ]
            },
            {
                t: 1
            }
        ],
        foreBack: [
            .1,
            .76
        ],
        handful: [
            0,
            .42
        ],
        drop: [
            .36,
            .6
        ],
        potVeg: [
            {
                t: 0,
                v: 0
            },
            {
                t: .4,
                v: 0
            },
            {
                t: .6,
                v: 1
            },
            {
                t: 1,
                v: 1
            }
        ]
    };
    ACTIONS.cookStir = {
        name: '煮東西',
        len: 6.0,
        view: 'side',
        keys: [
            {
                t: 0
            },
            {
                t: .08,
                head: {
                    rot: -3
                },
                fists: [
                    {
                        dx: -40,
                        dy: -10
                    },
                    {}
                ]
            },
            {
                t: .14,
                head: {
                    rot: -6
                },
                fists: [
                    {
                        dx: -92,
                        dy: -68,
                        rot: -15
                    },
                    {}
                ]
            },
            {
                t: .2,
                body: {
                    rot: -4,
                    dy: 1
                },
                head: {
                    rot: -8,
                    dy: 2
                },
                fists: [
                    {
                        dx: -92,
                        dy: -68,
                        rot: -15
                    },
                    {}
                ],
                expr: 'happy'
            },
            {
                t: .84,
                body: {
                    rot: -4,
                    dy: 1
                },
                head: {
                    rot: -8,
                    dy: 2
                },
                fists: [
                    {
                        dx: -92,
                        dy: -68,
                        rot: -15
                    },
                    {}
                ],
                expr: 'happy'
            },
            {
                t: .9,
                head: {
                    rot: -3
                },
                fists: [
                    {
                        dx: -40,
                        dy: -10
                    },
                    {}
                ]
            },
            {
                t: 1
            }
        ],
        keysBack: [
            {
                t: 0
            },
            {
                t: .08,
                body: {
                    rot: 2
                },
                head: {
                    rot: 3
                },
                fists: [
                    {
                        dx: 30,
                        dy: -40
                    },
                    {}
                ]
            },
            {
                t: .14,
                body: {
                    rot: 4
                },
                head: {
                    rot: 6
                },
                fists: [
                    {
                        dx: 46,
                        dy: -112,
                        rot: 10
                    },
                    {}
                ]
            },
            {
                t: .2,
                body: {
                    rot: 5,
                    dy: 1
                },
                head: {
                    rot: 8,
                    dy: 2
                },
                fists: [
                    {
                        dx: 46,
                        dy: -112,
                        rot: 10
                    },
                    {}
                ]
            },
            {
                t: .84,
                body: {
                    rot: 5,
                    dy: 1
                },
                head: {
                    rot: 8,
                    dy: 2
                },
                fists: [
                    {
                        dx: 46,
                        dy: -112,
                        rot: 10
                    },
                    {}
                ]
            },
            {
                t: .9,
                body: {
                    rot: 2
                },
                head: {
                    rot: 3
                },
                fists: [
                    {
                        dx: 30,
                        dy: -40
                    },
                    {}
                ]
            },
            {
                t: 1
            }
        ],
        stir: {
            u0: .2,
            u1: .84,
            turns: 5,
            rx: 9,
            ry: 5
        },
        foreBack: [
            .1,
            .92
        ],
        fire: [
            {
                t: 0,
                v: 0
            },
            {
                t: .06,
                v: 0
            },
            {
                t: .1,
                v: 1
            },
            {
                t: .9,
                v: 1
            },
            {
                t: .94,
                v: 0
            },
            {
                t: 1,
                v: 0
            }
        ]
    };
    ACTIONS.plateUp = {
        name: '盛盤',
        len: 5.6,
        view: 'side',
        keys: [
            {
                t: 0
            },
            {
                t: .1,
                head: {
                    rot: -6
                },
                fists: [
                    {
                        dx: -92,
                        dy: -68,
                        rot: -15
                    },
                    {}
                ]
            },
            {
                t: .18,
                body: {
                    rot: -3
                },
                head: {
                    rot: -8,
                    dy: 2
                },
                fists: [
                    {
                        dx: -92,
                        dy: -80,
                        rot: -10
                    },
                    {}
                ]
            },
            {
                t: .3,
                body: {
                    rot: -5
                },
                head: {
                    rot: -10,
                    dy: 2
                },
                fists: [
                    {
                        dx: -62,
                        dy: -66,
                        rot: -5
                    },
                    {}
                ]
            },
            {
                t: .38,
                body: {
                    rot: -5
                },
                head: {
                    rot: -10,
                    dy: 2
                },
                fists: [
                    {
                        dx: -62,
                        dy: -66,
                        rot: 30
                    },
                    {}
                ]
            },
            {
                t: .48,
                body: {
                    rot: -3
                },
                head: {
                    rot: -8,
                    dy: 2
                },
                fists: [
                    {
                        dx: -92,
                        dy: -80,
                        rot: -10
                    },
                    {}
                ]
            },
            {
                t: .6,
                body: {
                    rot: -5
                },
                head: {
                    rot: -10,
                    dy: 2
                },
                fists: [
                    {
                        dx: -62,
                        dy: -66,
                        rot: -5
                    },
                    {}
                ]
            },
            {
                t: .68,
                body: {
                    rot: -5
                },
                head: {
                    rot: -10,
                    dy: 2
                },
                fists: [
                    {
                        dx: -62,
                        dy: -66,
                        rot: 30
                    },
                    {}
                ]
            },
            {
                t: .8,
                head: {
                    rot: -6
                },
                fists: [
                    {
                        dx: -92,
                        dy: -68,
                        rot: -15
                    },
                    {}
                ]
            },
            {
                t: .88,
                head: {
                    rot: -2
                },
                fists: [
                    {
                        dx: -30,
                        dy: -8
                    },
                    {}
                ],
                expr: 'beam'
            },
            {
                t: 1,
                expr: 'happy'
            }
        ],
        keysBack: [
            {
                t: 0
            },
            {
                t: .1,
                body: {
                    rot: 4
                },
                head: {
                    rot: 6
                },
                fists: [
                    {
                        dx: -153,
                        dy: -112,
                        rot: 10
                    },
                    {}
                ]
            },
            {
                t: .3,
                body: {
                    rot: -3
                },
                head: {
                    rot: -4
                },
                fists: [
                    {
                        dx: 33,
                        dy: -164,
                        rot: 0
                    },
                    {}
                ]
            },
            {
                t: .38,
                body: {
                    rot: -3
                },
                head: {
                    rot: -4
                },
                fists: [
                    {
                        dx: 33,
                        dy: -164,
                        rot: -30
                    },
                    {}
                ]
            },
            {
                t: .48,
                body: {
                    rot: 4
                },
                head: {
                    rot: 6
                },
                fists: [
                    {
                        dx: -153,
                        dy: -112,
                        rot: 10
                    },
                    {}
                ]
            },
            {
                t: .6,
                body: {
                    rot: -3
                },
                head: {
                    rot: -4
                },
                fists: [
                    {
                        dx: 33,
                        dy: -164,
                        rot: 0
                    },
                    {}
                ]
            },
            {
                t: .68,
                body: {
                    rot: -3
                },
                head: {
                    rot: -4
                },
                fists: [
                    {
                        dx: 33,
                        dy: -164,
                        rot: -30
                    },
                    {}
                ]
            },
            {
                t: .8,
                body: {
                    rot: 4
                },
                head: {
                    rot: 6
                },
                fists: [
                    {
                        dx: -153,
                        dy: -112,
                        rot: 10
                    },
                    {}
                ]
            },
            {
                t: .88,
                expr: 'beam'
            },
            {
                t: 1
            }
        ],
        foreBack: [
            .06,
            .84
        ],
        ladleOut: [
            .14,
            .8
        ],
        scoop: [
            [
                .16,
                .36
            ],
            [
                .46,
                .66
            ]
        ],
        fill: [
            {
                t: 0,
                v: 0
            },
            {
                t: .34,
                v: 0
            },
            {
                t: .4,
                v: .5
            },
            {
                t: .64,
                v: .5
            },
            {
                t: .7,
                v: 1
            },
            {
                t: 1,
                v: 1
            }
        ],
        potVeg: [
            {
                t: 0,
                v: 1
            },
            {
                t: .16,
                v: 1
            },
            {
                t: .2,
                v: .55
            },
            {
                t: .46,
                v: .55
            },
            {
                t: .5,
                v: .12
            },
            {
                t: 1,
                v: .12
            }
        ]
    };
    ACTIONS.sitChair = {
        name: '坐餐椅',
        len: 7.0,
        view: 'side',
        keys: [
            {
                t: 0
            },
            {
                t: .3
            },
            {
                t: .36,
                head: {
                    rot: -3
                },
                expr: 'happy'
            },
            {
                t: .72,
                head: {
                    rot: -3
                },
                expr: 'happy'
            },
            {
                t: .78
            },
            {
                t: 1
            }
        ],
        sit: [
            {
                t: 0,
                v: 0
            },
            {
                t: .16,
                v: 0
            },
            {
                t: .25,
                v: 1
            },
            {
                t: .8,
                v: 1
            },
            {
                t: .88,
                v: 0
            },
            {
                t: 1,
                v: 0
            }
        ],
        hands: [
            {
                t: 0,
                v: 0
            },
            {
                t: .3,
                v: 0
            },
            {
                t: .36,
                v: 1
            },
            {
                t: .72,
                v: 1
            },
            {
                t: .78,
                v: 0
            },
            {
                t: 1,
                v: 0
            }
        ],
        land: [
            .25,
            .3
        ],
        move: [
            {
                t: 0,
                v: 0
            },
            {
                t: .14,
                v: 1
            },
            {
                t: .88,
                v: 1
            },
            {
                t: 1,
                v: 0
            }
        ]
    };
    ACTIONS.takeShower = {
        name: '淋浴',
        len: 10.0,
        view: 'front',
        tubSpot: 'shower',
        keys: [
            {
                t: 0
            },
            {
                t: .05,
                body: {
                    dy: 3
                },
                fists: [
                    {
                        dy: -8
                    },
                    {
                        dy: -8
                    }
                ]
            },
            {
                t: .1,
                body: {
                    dy: -3
                },
                fists: [
                    {
                        dy: -30
                    },
                    {
                        dy: -30
                    }
                ]
            },
            {
                t: .16
            },
            {
                t: .3,
                fists: [
                    {
                        dx: 40,
                        dy: -112
                    },
                    {
                        dx: -40,
                        dy: -112
                    }
                ],
                expr: 'hum'
            },
            {
                t: .66,
                fists: [
                    {
                        dx: 40,
                        dy: -112
                    },
                    {
                        dx: -40,
                        dy: -112
                    }
                ],
                expr: 'hum'
            },
            {
                t: .74,
                expr: 'beam'
            },
            {
                t: .88,
                body: {
                    dy: 3
                },
                fists: [
                    {
                        dy: -8
                    },
                    {
                        dy: -8
                    }
                ]
            },
            {
                t: .93,
                body: {
                    dy: -3
                },
                fists: [
                    {
                        dy: -30
                    },
                    {
                        dy: -30
                    }
                ]
            },
            {
                t: 1
            }
        ],
        hop: [
            {
                t: 0,
                v: 0
            },
            {
                t: .06,
                v: 0
            },
            {
                t: .16,
                v: 1
            },
            {
                t: .88,
                v: 1
            },
            {
                t: .97,
                v: 0
            },
            {
                t: 1,
                v: 0
            }
        ],
        curtain: [
            {
                t: 0,
                v: 0
            },
            {
                t: .17,
                v: 0
            },
            {
                t: .25,
                v: 1
            },
            {
                t: .78,
                v: 1
            },
            {
                t: .86,
                v: 0
            },
            {
                t: 1,
                v: 0
            }
        ],
        shower: [
            {
                t: 0,
                v: 0
            },
            {
                t: .26,
                v: 0
            },
            {
                t: .29,
                v: 1
            },
            {
                t: .74,
                v: 1
            },
            {
                t: .77,
                v: 0
            },
            {
                t: 1,
                v: 0
            }
        ],
        steam: [
            {
                t: 0,
                v: 0
            },
            {
                t: .3,
                v: 0
            },
            {
                t: .45,
                v: 1
            },
            {
                t: .8,
                v: 1
            },
            {
                t: .95,
                v: 0
            },
            {
                t: 1,
                v: 0
            }
        ],
        rub: {
            u0: .32,
            u1: .64,
            hz: 2.5,
            amp: 6
        }
    };
    function _trk(A, k, u) {
        return A[k] ? _sampleOnce(A[k], u, function(q) {
            return q.v;
        }) : 0;
    }
    function _inR(r, u) {
        return r && u >= r[0] && u <= r[1];
    }
    RF.actionToPot = function(id, t) {
        var A = ACTIONS[id];
        if (!A) return {};
        var u = Math.max(0, Math.min(1, t / A.len));
        return {
            cook: {
                fire: 0,
                stir: null,
                veg: _trk(A, 'potVeg', u)
            }
        };
    };
    RF.actionPlate = function(id, t) {
        var A = ACTIONS[id];
        if (!A) return {};
        var u = Math.max(0, Math.min(1, t / A.len));
        return {
            cook: {
                fire: 0,
                stir: null,
                veg: _trk(A, 'potVeg', u),
                ladleOut: _inR(A.ladleOut, u),
                steam: t
            },
            plate: {
                fill: _trk(A, 'fill', u),
                t: t
            }
        };
    };
    function _fistAt(svg, view, hand) {
        var nm = view === 'back' && hand > 0 ? 'fist-right' : 'fist-left', at = svg.indexOf('<g data-mochi="' + nm + '"');
        if (at < 0) return null;
        var j = svg.indexOf('translate(', at), k = svg.indexOf(')', j);
        if (j < 0 || j > at + 80) return null;
        var xy = svg.slice(j + 10, k).split(/[ ,]+/);
        return {
            at: at,
            x: +xy[0],
            y: +xy[1],
            flip: view === 'back' && hand > 0 ? ' scale(-1 1)' : ''
        };
    }
    function _slice(x, y, r) {
        return '<ellipse cx="' + _f(x) + '" cy="' + _f(y) + '" rx="' + _f(r) + '" ry="' + _f(r * 0.62) + '" fill="#f6a15a" stroke="#a5521c" stroke-width="1.8"/>';
    }
    RF.addDecorator(function(c, id, t, svg, view, extra) {
        if ((id !== 'toPot' && id !== 'plateUp') || (view !== 'side' && view !== 'back')) return svg;
        var A = ACTIONS[id], u = Math.max(0, Math.min(0.9999, t / A.len)), fa = _fistAt(svg, view, (extra || {}).hand || 1);
        if (!fa) return svg;
        var s = '';
        if (id === 'toPot') {
            if (_inR(A.handful, u)) s += [
                [
                    -8,
                    -6
                ],
                [
                    2,
                    -10
                ],
                [
                    -14,
                    2
                ],
                [
                    6,
                    -2
                ]
            ].map(function(q) {
                return _slice(q[0] - 16, q[1], 7);
            }).join('');
            if (_inR(A.drop, u) && view === 'side') {
                var dp = (u - A.drop[0]) / (A.drop[1] - A.drop[0]);
                [
                    0,
                    .18,
                    .36,
                    .54
                ].forEach(function(d0, i) {
                    var f = Math.max(0, Math.min(1, (dp - d0) / 0.45));
                    if (f > 0 && f < 1) s += _slice(-22 + i * 5, 8 + f * 46, 6.5);
                });
            }
        } else if (_inR(A.ladleOut, u)) {
            s += '<path d="M 4 -4 L -24 34" stroke="#8a5a34" stroke-width="7" stroke-linecap="round"/><path d="M 4 -4 L -24 34" stroke="#c98e58" stroke-width="3.6" stroke-linecap="round"/>';
            s += '<ellipse cx="-27" cy="40" rx="12" ry="7" fill="#f6efe2" stroke="#7b6a58" stroke-width="2.4"/>';
            if (A.scoop.some(function(r) {
                return _inR(r, u);
            })) s += '<ellipse cx="-27" cy="37" rx="9" ry="4.6" fill="#e9a04c"/>' + _slice(-30, 35, 4.6) + _slice(-23, 37, 4);
        }
        if (!s) return svg;
        return svg.slice(0, fa.at) + '<g class="rf-' + id + '-held" transform="translate(' + _f(fa.x) + ' ' + _f(fa.y) + ')' + fa.flip + '">' + s + '</g>' + svg.slice(fa.at);
    });
    function _gAttr(src, attr) {
        var idx = src.indexOf('<g ' + attr);
        if (idx < 0) return null;
        var dep = 1, k = src.indexOf('>', idx) + 1;
        while(dep > 0 && k < src.length){
            var o = src.indexOf('<g', k), cz = src.indexOf('</g>', k);
            if (cz < 0) return null;
            if (o >= 0 && o < cz) {
                dep++;
                k = o + 2;
            } else {
                dep--;
                k = cz + 4;
            }
        }
        return [
            idx,
            k
        ];
    }
    function _dishOnTray(grp) {
        var m = /\sd="([^"]+)"/.exec(grp);
        if (!m) return '';
        var n = (m[1].match(/-?\d*\.?\d+(?:e-?\d+)?/g) || []).map(Number), xs = [], ys = [];
        for(var i = 0; i + 1 < n.length; i += 2){
            xs.push(n[i]);
            ys.push(n[i + 1]);
        }
        var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
        var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2 * 1.06, ry = Math.max(4, (y1 - y0) / 2 * 1.2);
        var g = '<g data-prop="meal-plate-tray">';
        g += '<ellipse cx="' + _f(cx) + '" cy="' + _f(cy + ry * 0.35) + '" rx="' + _f(rx) + '" ry="' + _f(ry) + '" fill="#d9d2c4"/>';
        g += '<ellipse cx="' + _f(cx) + '" cy="' + _f(cy) + '" rx="' + _f(rx) + '" ry="' + _f(ry) + '" fill="#fbf8f1" stroke="#b9a98f" stroke-width="2"/>';
        g += '<ellipse cx="' + _f(cx) + '" cy="' + _f(cy) + '" rx="' + _f(rx * 0.7) + '" ry="' + _f(ry * 0.62) + '" fill="none" stroke="#7cb4e0" stroke-width="1.6" opacity="0.8"/>';
        g += '<path d="M ' + _f(cx - rx * 0.6) + ' ' + _f(cy) + ' Q ' + _f(cx - rx * 0.5) + ' ' + _f(cy - ry * 2.2) + ' ' + _f(cx) + ' ' + _f(cy - ry * 2.3) + ' Q ' + _f(cx + rx * 0.5) + ' ' + _f(cy - ry * 2.2) + ' ' + _f(cx + rx * 0.6) + ' ' + _f(cy) + ' Q ' + _f(cx) + ' ' + _f(cy + ry * 0.55) + ' ' + _f(cx - rx * 0.6) + ' ' + _f(cy) + ' Z" fill="#e9a04c" stroke="#b7742f" stroke-width="1.6"/>';
        [
            [
                -0.32,
                -0.9
            ],
            [
                0.05,
                -1.55
            ],
            [
                0.34,
                -0.8
            ],
            [
                -0.08,
                -0.45
            ],
            [
                0.2,
                -1.2
            ]
        ].forEach(function(q) {
            g += _slice(cx + q[0] * rx, cy + q[1] * ry, Math.max(4, rx * 0.15));
        });
        [
            [
                -0.18,
                -1.3
            ],
            [
                0.3,
                -0.35
            ],
            [
                -0.42,
                -0.4
            ]
        ].forEach(function(q) {
            g += '<circle cx="' + _f(cx + q[0] * rx) + '" cy="' + _f(cy + q[1] * ry) + '" r="' + _f(Math.max(1.6, rx * 0.05)) + '" fill="#6fb35a"/>';
        });
        return g + '</g>';
    }
    RF.addDecorator(function(c, id, t, svg, view, extra) {
        if (id === 'carryPlate') {
            var r = _gAttr(svg, 'data-prop="cup-saucer-');
            if (!r) return svg;
            return svg.slice(0, r[0]) + _dishOnTray(svg.slice(r[0], r[1])) + svg.slice(r[1]);
        }
        if (id === 'eatMeal') {
            var q = _gAttr(svg, 'data-prop="eat-prop-fork-cake-');
            if (!q) return svg;
            var MAP = {
                '#f6dfa7': '#f6a15a',
                '#e9cb8a': '#e0843d',
                '#fff8e7': '#ffc488',
                '#c3a475': '#a5521c'
            };
            return svg.slice(0, q[0]) + svg.slice(q[0], q[1]).replace(/#(f6dfa7|e9cb8a|fff8e7|c3a475)/gi, function(h) {
                return MAP[h.toLowerCase()];
            }) + svg.slice(q[1]);
        }
        return svg;
    });
    var SHOW_V = [
        [
            -0.85,
            1.55
        ],
        [
            -0.1,
            1.0
        ],
        [
            0.65,
            1.55
        ],
        [
            -1.5,
            2.1
        ],
        [
            1.3,
            2.1
        ]
    ];
    RF.DEMO_SHOW = {
        bpm: 120,
        loop: 0,
        steps: [
            {
                walk: 6,
                to: SHOW_V,
                dance: 'dance1',
                beats: 8
            },
            {
                walk: 4,
                to: [
                    [
                        -0.75,
                        1.45
                    ],
                    [
                        -0.1,
                        1.45
                    ],
                    [
                        0.55,
                        1.45
                    ],
                    [
                        -1.4,
                        1.45
                    ],
                    [
                        1.2,
                        1.45
                    ]
                ],
                dance: 'dance2',
                beats: 8
            },
            {
                walk: 4,
                to: [
                    [
                        -0.85,
                        1.75
                    ],
                    [
                        -0.1,
                        2.15
                    ],
                    [
                        0.65,
                        1.75
                    ],
                    [
                        -1.5,
                        1.2
                    ],
                    [
                        1.3,
                        1.2
                    ]
                ],
                center: 1,
                dance: 'dance3',
                beats: 8
            },
            {
                walk: 4,
                to: SHOW_V,
                dance: 'dance1',
                beats: 8
            },
            {
                walk: 8,
                to: [
                    [
                        -0.1,
                        1.0
                    ],
                    [
                        0.65,
                        1.55
                    ],
                    [
                        1.3,
                        2.1
                    ],
                    [
                        -0.85,
                        1.55
                    ],
                    [
                        -1.5,
                        2.1
                    ]
                ],
                dance: 'dance2',
                beats: 8
            }
        ]
    };
    var WALK_CYCLE = 0.9;
    var FACE_MAX = 1.0;
    var STEP_LIFT = 7;
    function centerOf(pos, s) {
        if (s && s.center != null) return s.center;
        var mx = pos.reduce(function(a, p) {
            return a + p[0];
        }, 0) / pos.length, best = 0;
        pos.forEach(function(p, i) {
            var q = pos[best];
            if (p[1] < q[1] - 0.05 || (Math.abs(p[1] - q[1]) <= 0.05 && Math.abs(p[0] - mx) < Math.abs(q[0] - mx))) best = i;
        });
        return best;
    }
    function segsOf(steps, from, prev, cFrom) {
        var segs = [], b = 0, pos = from.map(function(p) {
            return p.slice();
        }), cNow = cFrom;
        steps.forEach(function(s) {
            var to = s.to ? s.to.map(function(p, i) {
                return p ? p.slice() : pos[i];
            }) : pos;
            var cTo = centerOf(to, s);
            if (s.walk) {
                segs.push({
                    kind: 'walk',
                    b0: b,
                    b1: b + s.walk,
                    from: pos,
                    to: to,
                    move: s.move || 'auto',
                    step: s._i,
                    cFrom: cNow,
                    cTo: cTo,
                    prev: prev || (s.dance ? {
                        motion: s.dance,
                        done: 0
                    } : null)
                });
                b += s.walk;
            }
            pos = to;
            cNow = cTo;
            if (s.beats) {
                segs.push({
                    kind: 'dance',
                    b0: b,
                    b1: b + s.beats,
                    at: to,
                    motion: s.dance,
                    step: s._i
                });
                b += s.beats;
                prev = {
                    motion: s.dance,
                    done: s.beats
                };
            }
        });
        return {
            segs: segs,
            total: b,
            end: pos,
            last: prev,
            center: cNow
        };
    }
    function build(show, from) {
        var steps = (show.steps || []).map(function(s, i) {
            return Object.assign({
                _i: i
            }, s);
        });
        var first = segsOf(steps, from, null, null), loop = null;
        if (show.loop != null && show.loop < steps.length) {
            loop = segsOf(steps.slice(show.loop), first.end, first.last, first.center);
            if (!loop.total) loop = null;
        }
        return {
            bpm: show.bpm || 120,
            first: first,
            loop: loop,
            n: from.length
        };
    }
    function danceAtBeat(motion, beats) {
        var A = RF && RF.ACTIONS[motion];
        if (!A) return null;
        var nb = A.beats || 4;
        return (beats % nb) * A.len / nb;
    }
    function pose(plan, beat, i) {
        var part = plan.first, B = Math.max(0, beat);
        if (B >= part.total) {
            if (plan.loop) {
                B = (B - part.total) % plan.loop.total;
                part = plan.loop;
            } else {
                var e = part.end[i];
                return {
                    x: e[0],
                    z: e[1],
                    mode: 'stand',
                    step: -1
                };
            }
        }
        var sg = part.segs[0];
        for(var k = 0; k < part.segs.length; k++)if (B >= part.segs[k].b0) sg = part.segs[k];
        var u = B - sg.b0;
        if (sg.kind === 'walk') {
            var a = sg.from[i], c = sg.to[i], w = Math.min(1, u / (sg.b1 - sg.b0)), dx = c[0] - a[0], dz = c[1] - a[1], d = Math.hypot(dx, dz);
            var mv = Array.isArray(sg.move) ? sg.move[i] || 'auto' : sg.move;
            var face = mv === 'face' || (mv !== 'turn' && d <= FACE_MAX);
            if (i === sg.cTo) face = true;
            else if (i === sg.cFrom && sg.cFrom !== sg.cTo && w < 0.5) face = true;
            var pv = sg.prev, at = pv ? danceAtBeat(pv.motion, pv.done + u) : null;
            if (d < 0.02) return at != null ? {
                x: c[0],
                z: c[1],
                mode: 'dance',
                motion: pv.motion,
                at: at,
                step: sg.step
            } : {
                x: c[0],
                z: c[1],
                mode: 'stand',
                step: sg.step
            };
            var x = a[0] + dx * w, z = a[1] + dz * w;
            if (face && at != null) return {
                x: x,
                z: z,
                mode: 'step',
                dir: [
                    dx,
                    dz
                ],
                motion: pv.motion,
                at: at,
                step: sg.step
            };
            return {
                x: x,
                z: z,
                mode: 'walk',
                dir: [
                    dx,
                    dz
                ],
                walkT: u * WALK_CYCLE / 2,
                step: sg.step
            };
        }
        var p = sg.at[i], at2 = danceAtBeat(sg.motion, u);
        if (at2 == null) return {
            x: p[0],
            z: p[1],
            mode: 'stand',
            step: sg.step
        };
        return {
            x: p[0],
            z: p[1],
            mode: 'dance',
            motion: sg.motion,
            at: at2,
            step: sg.step
        };
    }
    function stepMotion(c, motion) {
        var A = RF && RF.ACTIONS[motion], key = RF && RF.installAction(c, motion, {}), M = c && c.M;
        if (!key || !M) return 'idle';
        var k2 = key + '_step';
        if (M.MOTIONS[k2]) return k2;
        var base = M.MOTIONS[key], bl = A.len / (A.beats || 4);
        M.MOTIONS[k2] = {
            name: A.name + '（邊跳邊挪）',
            len: A.len,
            at: function(t) {
                var p = base.at(t), n = Math.floor(t / bl), ph = t / bl - n;
                if (p.feet) {
                    p.feet.forEach(function(f) {
                        f.dx = 0;
                        f.dy = 0;
                    });
                    p.feet[n % 2].dy -= Math.sin(Math.PI * ph) * STEP_LIFT;
                }
                return p;
            }
        };
        return k2;
    }
    RF.DANCE_SHOW = {
        build: build,
        pose: pose,
        stepMotion: stepMotion,
        length: function(plan) {
            return plan.first.total;
        },
        FACE_MAX: FACE_MAX
    };
    win.OS_RAW_MOVES = RF;
    window.OS_RAW_MOVES = RF;
})();
