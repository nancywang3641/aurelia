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
    RF.installAction = installAction;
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
