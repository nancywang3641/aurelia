// ============================================================
// ranch_draw.js — 牧場動物用程式畫
// ------------------------------------------------------------
// FarmAnimalDraw.svg({ kind }) → '<svg …>'，一律面朝右（往左走時外層水平翻過來），腳底在畫面 92% 的高度。
//   kind：chicken 雞 / chick 小雞（小的雞用這張）/ sheep 羊 / cow 牛 / cat 貓 / dog 狗
// 10-11 照阿洛那張 Q 版參考表重畫：頭大腳短、大眼睛兩點高光、腮紅、暖棕描線。
//   羊毛照 09-29 挑定的棉花糖（邊幾乎平滑）；狗是垂耳、離臉一點。
// 動作掛在外層（.ranch-animal）的 class，一次只掛一個：
//   ra-idle 站著（呼吸、眨眼、抬頭看看）／ra-walk 走路／ra-run 跑／ra-eat 低頭吃
//   ra-happy 開心（蹦、瞇眼、冒愛心）／ra-sleep 睡覺（腳收起來趴著、閉眼、冒 z）
// 🚨 給 CSS 動的那個元素本身不能有 transform 屬性（會被 CSS 蓋掉）：愛心、zzz 外面包一層 g 放位置就是為這個。
// 另外：產出（蛋／毛／奶）、地上的雜草糞便、飼料槽的乾草、狗屋、野狼來過的痕跡。
// ============================================================
(function (root) {
    'use strict';

    var uid = 0;
    var OL = '#5b3c2c';      // 描線：暖深棕
    var EYE = '#2a1912';

    var CSS = [
        '.ra-animal .ra-leg-a,.ra-animal .ra-leg-b{transform-box:fill-box;transform-origin:50% 0;}',
        '.ra-animal .ra-all,.ra-animal .ra-body{transform-box:view-box;transform-origin:50% 92%;}',
        '.ra-animal .ra-shadow{transform-box:fill-box;transform-origin:50% 50%;}',
        '.ra-animal .ra-head{transform-box:fill-box;transform-origin:var(--ho,30% 90%);}',
        '.ra-animal .ra-tail{transform-box:fill-box;transform-origin:var(--to,90% 20%);}',
        '.ra-animal .ra-eo{transform-box:fill-box;transform-origin:50% 50%;}',
        '.ra-animal .ra-fx-heart,.ra-animal .ra-fx-z{transform-box:fill-box;transform-origin:50% 50%;}',
        '.ra-animal .ra-eh,.ra-animal .ra-es,.ra-animal .ra-fx-heart,.ra-animal .ra-fx-z{display:none;}',
        // 站著：呼吸、眨眼、偶爾抬頭看看
        '.ra-idle .ra-animal .ra-body{animation:ra-breathe 2.4s ease-in-out infinite;}',
        '.ra-idle .ra-animal .ra-head{animation:ra-look 6.5s ease-in-out infinite;}',
        '.ra-idle .ra-animal .ra-tail{animation:ra-wag 2.4s ease-in-out infinite;}',
        '.ra-idle .ra-animal .ra-eo,.ra-walk .ra-animal .ra-eo,.ra-eat .ra-animal .ra-eo,.ra-run .ra-animal .ra-eo{animation:ra-blink 4.6s infinite;}',
        // 走路：腳交替、身體一顛一顛
        '.ra-walk .ra-animal .ra-leg-a{animation:ra-step .36s ease-in-out infinite alternate;}',
        '.ra-walk .ra-animal .ra-leg-b{animation:ra-step .36s ease-in-out infinite alternate-reverse;}',
        '.ra-walk .ra-animal .ra-body{animation:ra-bob .18s ease-in-out infinite alternate;}',
        '.ra-walk .ra-animal .ra-tail{animation:ra-wag .6s ease-in-out infinite;}',
        // 跑：腳甩更開、身體往前傾
        '.ra-run .ra-animal .ra-leg-a{animation:ra-stride .2s linear infinite alternate;}',
        '.ra-run .ra-animal .ra-leg-b{animation:ra-stride .2s linear infinite alternate-reverse;}',
        '.ra-run .ra-animal .ra-all{animation:ra-gallop .2s ease-in-out infinite alternate;}',
        '.ra-run .ra-animal .ra-tail{animation:ra-wag .3s ease-in-out infinite;}',
        // 吃：低頭啃幾口
        '.ra-eat .ra-animal .ra-head{animation:ra-eat var(--eatd,1.4s) ease-in-out infinite;}',
        '.ra-eat .ra-animal .ra-body{animation:ra-breathe 2.4s ease-in-out infinite;}',
        '.ra-eat .ra-animal .ra-tail{animation:ra-wag 1.2s ease-in-out infinite;}',
        // 開心：原地蹦、瞇眼、冒愛心
        '.ra-happy .ra-animal .ra-all{animation:ra-hop .6s ease-in-out infinite;}',
        '.ra-happy .ra-animal .ra-shadow{animation:ra-shadow .6s ease-in-out infinite;}',
        '.ra-happy .ra-animal .ra-tail{animation:ra-wag .3s ease-in-out infinite;}',
        '.ra-happy .ra-animal .ra-eo,.ra-sleep .ra-animal .ra-eo{display:none;}',
        '.ra-happy .ra-animal .ra-eh{display:inline;}',
        '.ra-happy .ra-animal .ra-fx-heart{display:inline;animation:ra-float 1.2s ease-out infinite;}',
        // 睡覺：腳收起來趴著、閉眼、慢慢呼吸、冒 z
        '.ra-sleep .ra-animal .ra-leg-a,.ra-sleep .ra-animal .ra-leg-b{transform:scaleY(.22);}',
        '.ra-sleep .ra-animal .ra-all{transform:translateY(var(--sit,4px));}',
        '.ra-sleep .ra-animal .ra-body{animation:ra-breathe 3.2s ease-in-out infinite;}',
        '.ra-sleep .ra-animal .ra-head{transform:rotate(var(--nod,6deg));}',
        '.ra-sleep .ra-animal .ra-es{display:inline;}',
        '.ra-sleep .ra-animal .ra-fx-z{display:inline;animation:ra-z 2.4s ease-out infinite;}',
        '.ra-sleep .ra-animal .ra-fx-z.z2{animation-delay:.8s;}',
        '.ra-sleep .ra-animal .ra-fx-z.z3{animation-delay:1.6s;}',
        '.ra-sleep .ra-animal .ra-shadow{transform:scale(1.08,.9);}',
        // 狗尾巴：醒著就一直搖
        '.ra-animal .ra-wag-fast{animation:ra-wagf .3s ease-in-out infinite alternate!important;}',
        '.ra-sleep .ra-animal .ra-wag-fast{animation:none!important;}',
        '@keyframes ra-breathe{0%,100%{transform:scale(1,1)}50%{transform:scale(1.012,1.03)}}',
        '@keyframes ra-blink{0%,93%,100%{transform:scaleY(1)}95.5%{transform:scaleY(.08)}}',
        '@keyframes ra-look{0%,40%,100%{transform:rotate(0)}48%,68%{transform:rotate(-6deg)}76%{transform:rotate(3deg)}84%{transform:rotate(0)}}',
        '@keyframes ra-step{from{transform:rotate(-22deg)}to{transform:rotate(22deg)}}',
        '@keyframes ra-stride{from{transform:rotate(-36deg)}to{transform:rotate(36deg)}}',
        '@keyframes ra-bob{from{transform:translateY(0)}to{transform:translateY(calc(var(--bob,1.5px) * -1))}}',
        '@keyframes ra-gallop{from{transform:translateY(0) rotate(0)}to{transform:translateY(calc(var(--bob,1.5px) * -2.2)) rotate(5deg)}}',
        '@keyframes ra-wag{0%,100%{transform:rotate(0)}50%{transform:rotate(-12deg)}}',
        '@keyframes ra-wagf{from{transform:rotate(-16deg)}to{transform:rotate(14deg)}}',
        '@keyframes ra-eat{0%,100%{transform:rotate(0)}22%,78%{transform:rotate(var(--eat,24deg))}36%,64%{transform:rotate(calc(var(--eat,24deg) - 6deg))}50%{transform:rotate(var(--eat,24deg))}}',
        '@keyframes ra-hop{0%,100%{transform:translateY(0) scale(1.05,.94)}15%{transform:translateY(0) scale(1,1)}45%{transform:translateY(calc(var(--jump,8px) * -1)) scale(.97,1.04)}75%{transform:translateY(0) scale(1.04,.95)}}',
        '@keyframes ra-shadow{0%,15%,75%,100%{transform:scale(1);opacity:1}45%{transform:scale(.72);opacity:.6}}',
        '@keyframes ra-float{0%{transform:translateY(0) scale(.4);opacity:0}25%{transform:translateY(-3px) scale(1.12);opacity:1}100%{transform:translateY(-13px) scale(1);opacity:0}}',
        '@keyframes ra-z{0%{transform:translate(0,0) scale(.5);opacity:0}30%{opacity:1}100%{transform:translate(6px,-11px) scale(1.15);opacity:0}}',
        '@media (prefers-reduced-motion:reduce){.ra-animal *{animation:none!important;}}'
    ].join('');

    function ensureCss(doc) {
        doc = doc || (typeof document !== 'undefined' ? document : null);
        if (!doc || doc.getElementById('ra-style')) return;
        var st = doc.createElement('style');
        st.id = 'ra-style';
        st.textContent = CSS;
        (doc.head || doc.documentElement).appendChild(st);
    }

    function n(v) { return Math.round(v * 100) / 100; }
    // 有描線的形狀
    function o(sw) { return ' class="o" stroke="' + OL + '" stroke-width="' + sw + '" stroke-linejoin="round" stroke-linecap="round"'; }
    function lg(id, a, b) {
        return '<linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + a + '"/><stop offset="1" stop-color="' + b + '"/></linearGradient>';
    }
    // 產出圖示用的圓形漸層（亮面在左上）
    function grad(id, a, b) {
        return '<radialGradient id="' + id + '" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="' + a + '"/><stop offset="1" stop-color="' + b + '"/></radialGradient>';
    }
    // 好幾塊疊成一隻（頭＋身體）：先畫一層加粗的描線色、再蓋一層填色＝只有外圍一圈線，接縫看不到
    function merge(shapes, fill, sw) {
        return '<g class="ra-ol" fill="' + OL + '" stroke="' + OL + '" stroke-width="' + (sw * 2) + '" stroke-linejoin="round">' + shapes + '</g>' +
            '<g fill="' + fill + '">' + shapes + '</g>';
    }
    // 眼睛：睜開（兩點高光）／開心瞇眼 ∩／睡著 ∪
    function eyes(list, sw, col, shut) {
        col = col || EYE;
        shut = shut || col;
        var open = '', happy = '', sleep = '';
        list.forEach(function (e) {
            var x = e[0], y = e[1], rx = e[2], ry = e[3];
            open += '<ellipse cx="' + x + '" cy="' + y + '" rx="' + rx + '" ry="' + ry + '" fill="' + col + '"/>' +
                '<ellipse cx="' + n(x + rx * .28) + '" cy="' + n(y - ry * .36) + '" rx="' + n(rx * .44) + '" ry="' + n(ry * .37) + '" fill="#fff"/>' +
                '<circle cx="' + n(x - rx * .32) + '" cy="' + n(y + ry * .44) + '" r="' + n(rx * .19) + '" fill="#fff" opacity=".85"/>';
            happy += '<path d="M' + n(x - rx * 1.05) + ' ' + n(y + ry * .3) + 'Q' + x + ' ' + n(y - ry * 1.05) + ' ' + n(x + rx * 1.05) + ' ' + n(y + ry * .3) + '"/>';
            sleep += '<path d="M' + n(x - rx * 1.05) + ' ' + n(y - ry * .05) + 'Q' + x + ' ' + n(y + ry * .85) + ' ' + n(x + rx * 1.05) + ' ' + n(y - ry * .05) + '"/>';
        });
        var st = ' fill="none" stroke="' + shut + '" stroke-width="' + n(sw * 1.25) + '" stroke-linecap="round"';
        return '<g class="ra-eo">' + open + '</g><g class="ra-eh"' + st + '>' + happy + '</g><g class="ra-es"' + st + '>' + sleep + '</g>';
    }
    function blush(list) {
        return list.map(function (b) {
            return '<ellipse cx="' + b[0] + '" cy="' + b[1] + '" rx="' + b[2] + '" ry="' + b[3] + '" fill="#ff8a8a" opacity=".5"/>';
        }).join('');
    }
    // 頭頂冒的東西：愛心、zzz（外面包一層 g 放位置，裡面那個才給 CSS 動，不然 transform 會被蓋掉）
    function fx(x, y, s) {
        return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">' +
            '<path class="ra-fx-heart" d="M0 3.2C-1.6 -.6 -6.4 -.4 -6.4 3.4C-6.4 6.6 -2.6 8.6 0 11C2.6 8.6 6.4 6.6 6.4 3.4C6.4 -.4 1.6 -.6 0 3.2Z" fill="#ff6f86" stroke="#c43c56" stroke-width=".9"/>' +
            '<g font-family="Arial Rounded MT Bold,Arial,sans-serif" font-weight="900" fill="#8193d6" stroke="#fff" stroke-width="1.2" paint-order="stroke">' +
            '<text class="ra-fx-z z1" x="-2" y="8" font-size="7">z</text>' +
            '<text class="ra-fx-z z2" x="3" y="3" font-size="8.5">z</text>' +
            '<text class="ra-fx-z z3" x="8.5" y="-3" font-size="10">Z</text></g></g>';
    }
    function leg(x, y1, y2, w, fill, foot, sw, cls) {
        return '<g class="' + cls + '"><rect x="' + n(x - w / 2) + '" y="' + y1 + '" width="' + w + '" height="' + n(y2 - y1) + '" rx="' + n(w / 2) + '" fill="' + fill + '"' + o(sw) + '/>' +
            (foot ? '<path d="M' + n(x - w / 2 + sw / 2) + ' ' + n(y2 - w * .55) + 'h' + n(w - sw) + 'v' + n(w * .3) + 'a' + n(w / 2 - sw / 2) + ' ' + n(w * .25) + ' 0 0 1 -' + n(w - sw) + ' 0z" fill="' + foot + '"/>' : '') + '</g>';
    }
    // 羊毛的外形：沿著橢圓繞一圈、每段往外拱一點（09-29 挑定的棉花糖：邊幾乎平滑，裡面不畫一圈一圈的線）
    function cloudPath(cx, cy, rx, ry, segs, amp, seed) {
        var s = seed || 1;
        var rnd = function () { s = (s * 9301 + 49297) % 233280; return s / 233280; };
        var ph = -Math.PI / 2 + .3;
        var at = function (t, grow) { return [cx + (rx + grow) * Math.cos(t), cy + (ry + grow) * Math.sin(t)]; };
        var f = function (p) { return p[0].toFixed(2) + ' ' + p[1].toFixed(2); };
        var d = 'M' + f(at(ph, 0));
        for (var i = 0; i < segs; i++) {
            var t0 = ph + i / segs * Math.PI * 2, t1 = ph + (i + 1) / segs * Math.PI * 2;
            var p0 = at(t0, 0), p1 = at(t1, 0), top = at((t0 + t1) / 2, amp * (.65 + .7 * rnd()));
            d += 'Q' + f([2 * top[0] - (p0[0] + p1[0]) / 2, 2 * top[1] - (p0[1] + p1[1]) / 2]) + ' ' + f(p1);
        }
        return d + 'Z';
    }

    var DRAW = {};

    // ── 雞：白色圓滾滾一團、紅冠三顆、黃嘴、紅肉垂、一隻大眼睛 ──
    DRAW.chicken = function (id) {
        var sw = 1.5;
        var blob = '<circle cx="40" cy="21" r="12.5"/><ellipse cx="31" cy="39.5" rx="18.5" ry="14.5"/>';
        var comb = '<circle cx="34.6" cy="10.4" r="3.5"/><circle cx="39.6" cy="8" r="4"/><circle cx="45" cy="10" r="3.4"/>';
        return {
            vb: '0 0 64 64', vars: '--ho:50% 95%;--to:80% 90%;--bob:1.6px;--jump:7px;--sit:4.6px;--eat:30deg;--eatd:.9s;--nod:8deg',
            defs: lg(id + 'b', '#ffffff', '#ece4d8') + lg(id + 'c', '#ff6a5e', '#de3d3a'),
            shadow: '<ellipse class="ra-shadow" cx="31" cy="59" rx="15" ry="3.2" fill="rgba(52,64,24,.26)"/>',
            legs:
                '<g class="ra-leg-a"><path d="M27 51.5V57.5M27 57.5l-3.2 1.4M27 57.5l3.4 1.2" stroke="#e48c1f" stroke-width="2.3" stroke-linecap="round" fill="none"/></g>' +
                '<g class="ra-leg-b"><path d="M35 51.5V57.5M35 57.5l-3.2 1.4M35 57.5l3.4 1.2" stroke="#e48c1f" stroke-width="2.3" stroke-linecap="round" fill="none"/></g>',
            body:
                '<g class="ra-tail"><path d="M15 36C8 32 6 23 9.5 17C12.5 20.5 15 22.5 18 24C16 18 18 13 22.5 10.5C23.5 17 24.5 21.5 27 25.5Z" fill="url(#' + id + 'b)"' + o(sw) + '/></g>' +
                '<g class="ra-head">' +
                merge(comb, 'url(#' + id + 'c)', sw) +
                merge(blob, 'url(#' + id + 'b)', sw) +
                '<path d="M21 37.5C25.5 33.5 34.5 33.5 38.5 38.5C37.5 44.5 32.5 48 27 47.2C24 46.8 22.6 44.6 24.4 42.6C21.4 42.4 20 40 21 37.5Z" fill="#f2ebe1"' + o(sw * .8) + '/>' +
                '<path d="M27 40.5q4 1.6 7.5 -.2M26.6 43.6q3.4 1.2 6 0" stroke="#d9cfc0" stroke-width="1" fill="none" stroke-linecap="round"/>' +
                '<ellipse cx="51.6" cy="27.6" rx="2.3" ry="3.1" fill="url(#' + id + 'c)"' + o(sw * .8) + '/>' +
                '<path d="M51.2 18.4Q58 20.2 59 22Q58 24 51.2 25Z" fill="#f7b02e"' + o(sw * .85) + '/>' +
                '<path d="M52.4 22h5.2" stroke="#d98a1a" stroke-width=".8" stroke-linecap="round"/>' +
                eyes([[45.6, 18.4, 2.6, 3.2]], sw) +
                blush([[46.4, 24.6, 3, 1.7]]) +
                '</g>' +
                fx(50, 1, .9)
        };
    };

    // ── 小雞：一顆黃色毛球、頭頂兩根毛 ──
    DRAW.chick = function (id) {
        var sw = 1.3;
        var blob = '<circle cx="27" cy="19.5" r="9.5"/><ellipse cx="23" cy="29" rx="12.5" ry="11"/>';
        return {
            vb: '0 0 48 48', vars: '--ho:50% 95%;--to:80% 90%;--bob:1.4px;--jump:6px;--sit:2.4px;--eat:28deg;--eatd:.8s;--nod:8deg',
            defs: lg(id + 'y', '#ffe680', '#f6c331'),
            shadow: '<ellipse class="ra-shadow" cx="23" cy="44.2" rx="11" ry="2.6" fill="rgba(52,64,24,.26)"/>',
            legs:
                '<g class="ra-leg-a"><path d="M20.5 39.5V43.2M20.5 43.2l-2.4 1M20.5 43.2l2.6 .9" stroke="#e48c1f" stroke-width="1.9" stroke-linecap="round" fill="none"/></g>' +
                '<g class="ra-leg-b"><path d="M26.5 39.5V43.2M26.5 43.2l-2.4 1M26.5 43.2l2.6 .9" stroke="#e48c1f" stroke-width="1.9" stroke-linecap="round" fill="none"/></g>',
            body:
                '<g class="ra-tail"><path d="M11.5 27.5C8 25.5 7.4 21.6 9 19.4C10.5 21.6 12.4 22.6 14.4 23Z" fill="url(#' + id + 'y)"' + o(sw) + '/></g>' +
                '<g class="ra-head">' +
                '<path d="M26 10.5C25 7 26.5 5.2 28.5 5M27.4 10.2C28.4 7.6 30.6 6.8 32 7.4" stroke="' + OL + '" stroke-width="' + sw + '" fill="none" stroke-linecap="round" class="o"/>' +
                merge(blob, 'url(#' + id + 'y)', sw) +
                '<path d="M14.5 28.5C17.5 25.8 23.5 26 26 29.6C25 33.6 21.2 35.6 17.6 34.6C15.4 33.8 14 31.4 14.5 28.5Z" fill="#ffd650"' + o(sw * .8) + '/>' +
                '<path d="M35.6 17.6Q40.6 19 41.2 20.2Q40.6 21.6 35.6 22.4Z" fill="#f79b22"' + o(sw * .85) + '/>' +
                eyes([[31.4, 16.6, 2.2, 2.7]], sw) +
                blush([[32.4, 22, 2.6, 1.5]]) +
                '</g>' +
                fx(33, 0, .8)
        };
    };

    // ── 羊：棉花糖一大團、臉黑黑的朝前、頭頂一撮毛、耳朵往兩邊 ──
    DRAW.sheep = function (id) {
        var sw = 1.6;
        var W = 'url(#' + id + 'w)';
        var wool = cloudPath(40, 38, 27, 18.5, 18, 1.4, 5);
        var face = '#4b4240';
        return {
            vb: '0 0 92 72', vars: '--ho:20% 80%;--to:80% 50%;--bob:1.8px;--jump:8px;--sit:9.5px;--eat:22deg;--eatd:1.6s;--nod:7deg',
            defs: lg(id + 'w', '#fffbf2', '#eadcc2') + lg(id + 'f', '#5a504d', '#3a3230') +
                '<linearGradient id="' + id + 'ws" x1="0" y1="0" x2="0" y2="1"><stop offset=".55" stop-color="#e2d4b8" stop-opacity="0"/><stop offset="1" stop-color="#d2c09f" stop-opacity=".95"/></linearGradient>',
            shadow: '<ellipse class="ra-shadow" cx="44" cy="66.2" rx="29" ry="4.4" fill="rgba(52,64,24,.26)"/>',
            legs:
                leg(25, 50, 66, 6, '#45393a', '#2a2221', sw, 'ra-leg-a') + leg(34, 51, 66, 6, '#45393a', '#2a2221', sw, 'ra-leg-b') +
                leg(50, 51, 66, 6, '#45393a', '#2a2221', sw, 'ra-leg-b') + leg(59, 50, 66, 6, '#45393a', '#2a2221', sw, 'ra-leg-a'),
            body:
                '<g class="ra-tail"><path d="' + cloudPath(13.5, 33, 5.4, 4.8, 6, .9, 3) + '" fill="' + W + '"' + o(sw) + '/></g>' +
                '<path d="' + wool + '" fill="' + W + '"' + o(sw) + '/><path d="' + wool + '" fill="url(#' + id + 'ws)"/>' +
                '<ellipse cx="31" cy="28" rx="13" ry="5.4" transform="rotate(-8 31 28)" fill="#fff" opacity=".65"/>' +
                '<g class="ra-head">' +
                '<ellipse cx="55.5" cy="33.5" rx="7" ry="3.4" transform="rotate(-22 55.5 33.5)" fill="' + face + '"' + o(sw) + '/>' +
                '<ellipse cx="55.2" cy="33.8" rx="4" ry="1.5" transform="rotate(-22 55.2 33.8)" fill="#e9a3a0"/>' +
                '<ellipse cx="85.5" cy="33.5" rx="7" ry="3.4" transform="rotate(22 85.5 33.5)" fill="' + face + '"' + o(sw) + '/>' +
                '<ellipse cx="85.8" cy="33.8" rx="4" ry="1.5" transform="rotate(22 85.8 33.8)" fill="#e9a3a0"/>' +
                '<ellipse cx="70.5" cy="39" rx="13" ry="13.6" fill="url(#' + id + 'f)"' + o(sw) + '/>' +
                '<path d="' + cloudPath(70.5, 26.5, 10.5, 6, 7, 1.1, 9) + '" fill="' + W + '"' + o(sw) + '/>' +
                '<ellipse cx="67" cy="24.6" rx="4.6" ry="2" fill="#fff" opacity=".7"/>' +
                eyes([[65.4, 38.4, 2.7, 3.3], [75.6, 38.4, 2.7, 3.3]], sw, '#120c0a', '#f1e6dd') +
                blush([[62, 44, 2.8, 1.5], [79, 44, 2.8, 1.5]]) +
                '<path d="M70.5 44.2v1.6M68.4 46.6q2.1 1.6 4.2 0" stroke="#8d7b77" stroke-width="1" fill="none" stroke-linecap="round"/>' +
                '</g>' +
                fx(80, 10, 1.1)
        };
    };

    // ── 牛：白底咖啡斑、大頭朝前、粉鼻子、奶油色小角、紅項圈金鈴鐺 ──
    DRAW.cow = function (id) {
        var sw = 1.7;
        var BR = '#9a6240';
        return {
            vb: '0 0 112 86', vars: '--ho:25% 85%;--to:90% 8%;--bob:1.8px;--jump:9px;--sit:12px;--eat:22deg;--eatd:1.8s;--nod:6deg',
            defs: lg(id + 'h', '#ffffff', '#eee4d6') + lg(id + 'm', '#ffc4bd', '#f29a95') + lg(id + 'g', '#ffe27a', '#e7ad2a') +
                '<clipPath id="' + id + 'c"><rect x="15" y="36" width="66" height="32" rx="16"/></clipPath>' +
                '<clipPath id="' + id + 'hc"><ellipse cx="84" cy="37" rx="17" ry="16"/></clipPath>',
            shadow: '<ellipse class="ra-shadow" cx="52" cy="79.2" rx="38" ry="5" fill="rgba(52,64,24,.26)"/>',
            legs:
                leg(27, 61, 79, 8, 'url(#' + id + 'h)', '#7a5543', sw, 'ra-leg-a') + leg(38, 62, 79, 8, 'url(#' + id + 'h)', '#7a5543', sw, 'ra-leg-b') +
                leg(59, 62, 79, 8, 'url(#' + id + 'h)', '#7a5543', sw, 'ra-leg-b') + leg(70, 61, 79, 8, 'url(#' + id + 'h)', '#7a5543', sw, 'ra-leg-a'),
            body:
                '<g class="ra-tail">' +
                '<path d="M17 43C11 47 9 54 10.5 61" stroke="' + OL + '" stroke-width="' + (2.4 + sw * 2) + '" fill="none" stroke-linecap="round" class="o"/>' +
                '<path d="M17 43C11 47 9 54 10.5 61" stroke="#f6f1e8" stroke-width="2.4" fill="none" stroke-linecap="round"/>' +
                '<ellipse cx="10.8" cy="63" rx="3" ry="4" fill="' + BR + '"' + o(sw) + '/></g>' +
                '<rect x="15" y="36" width="66" height="32" rx="16" fill="url(#' + id + 'h)"' + o(sw) + '/>' +
                '<ellipse cx="40" cy="40.6" rx="14" ry="2.6" fill="#fff" opacity=".7"/>' +
                '<g clip-path="url(#' + id + 'c)" fill="' + BR + '">' +
                '<path d="M24 33C38 32 43 45 35 52C29 57 20 51 17 44Z"/>' +
                '<path d="M50 41C58 37 67 42 63.5 49C60 54.5 51.5 52 49.5 47Z"/>' +
                '<ellipse cx="40" cy="69" rx="8" ry="4"/></g>' +
                                '<ellipse cx="50" cy="68.4" rx="5.4" ry="2.8" fill="url(#' + id + 'm)"' + o(sw * .8) + '/>' +
                '<path d="M66 51Q76 59 90 54" stroke="' + OL + '" stroke-width="' + (3.8 + sw * 2) + '" fill="none" stroke-linecap="round" class="o"/>' +
                '<path d="M66 51Q76 59 90 54" stroke="#e04a48" stroke-width="3.8" fill="none" stroke-linecap="round"/>' +
                '<g class="ra-head">' +
                '<ellipse cx="66.5" cy="31" rx="7.6" ry="3.8" transform="rotate(-18 66.5 31)" fill="' + BR + '"' + o(sw) + '/>' +
                '<ellipse cx="67" cy="31.3" rx="4.4" ry="1.7" transform="rotate(-18 67 31.3)" fill="#f2aaa5"/>' +
                '<ellipse cx="101.5" cy="31" rx="7.6" ry="3.8" transform="rotate(18 101.5 31)" fill="' + BR + '"' + o(sw) + '/>' +
                '<ellipse cx="101" cy="31.3" rx="4.4" ry="1.7" transform="rotate(18 101 31.3)" fill="#f2aaa5"/>' +
                '<ellipse cx="76.5" cy="20.5" rx="2.6" ry="4.2" transform="rotate(-22 76.5 20.5)" fill="#f7e7bf"' + o(sw) + '/>' +
                '<ellipse cx="91.5" cy="20.5" rx="2.6" ry="4.2" transform="rotate(22 91.5 20.5)" fill="#f7e7bf"' + o(sw) + '/>' +
                '<ellipse cx="84" cy="37" rx="17" ry="16" fill="url(#' + id + 'h)"' + o(sw) + '/>' +
                '<g clip-path="url(#' + id + 'hc)"><path d="M66 31C67 21 78 18 84 24C83 30 76 34 68 34Z" fill="' + BR + '"/></g>' +
                '<path d="M81 22.5c1.5-3 4.5-3.2 5.6-.8c-1.6-.6-2.8 0-3 1.6" fill="' + BR + '"' + o(sw * .7) + '/>' +
                '<ellipse cx="84" cy="46.5" rx="12.6" ry="8" fill="url(#' + id + 'm)"' + o(sw) + '/>' +
                '<ellipse cx="79.6" cy="46" rx="1.5" ry="2.1" fill="#c96d69"/><ellipse cx="88.4" cy="46" rx="1.5" ry="2.1" fill="#c96d69"/>' +
                '<path d="M81.4 50.4Q84 52.4 86.6 50.4" stroke="#b7605d" stroke-width="1.1" fill="none" stroke-linecap="round"/>' +
                '<ellipse cx="80" cy="42" rx="4" ry="1.4" fill="#fff" opacity=".5"/>' +
                eyes([[77, 34.6, 2.9, 3.5], [91, 34.6, 2.9, 3.5]], sw) +
                blush([[72.4, 41, 3.1, 1.6], [95.6, 41, 3.1, 1.6]]) +
                '</g>' +
                '<circle cx="77" cy="59" r="3.8" fill="url(#' + id + 'g)"' + o(sw * .9) + '/>' +
                '<path d="M75.2 59.6h3.6M77 60.2v1.8" stroke="#9c6a12" stroke-width=".9" stroke-linecap="round"/>' +
                fx(98, 8, 1.2)
        };
    };

    // ── 貓：橘色虎斑、白口鼻、大頭三分之二朝前、尾巴豎起來捲一下 ──
    DRAW.cat = function (id) {
        var sw = 1.4;
        var OR = '#e9853a', ST = '#cf6a24';
        return {
            vb: '0 0 70 58', vars: '--ho:30% 88%;--to:85% 95%;--bob:1.4px;--jump:7px;--sit:6px;--eat:20deg;--eatd:1.4s;--nod:8deg',
            defs: lg(id + 'f', '#ffbf6e', '#ee8c3a') +
                '<clipPath id="' + id + 'b"><ellipse cx="34" cy="40" rx="17" ry="10"/></clipPath>',
            shadow: '<ellipse class="ra-shadow" cx="35" cy="53.4" rx="19" ry="3.2" fill="rgba(52,64,24,.26)"/>',
            legs:
                leg(23.5, 42, 53.4, 5.2, 'url(#' + id + 'f)', '#fff6ea', sw, 'ra-leg-a') + leg(29.5, 43, 53.4, 5.2, 'url(#' + id + 'f)', '#fff6ea', sw, 'ra-leg-b') +
                leg(40, 43, 53.4, 5.2, 'url(#' + id + 'f)', '#fff6ea', sw, 'ra-leg-b') + leg(46, 42, 53.4, 5.2, 'url(#' + id + 'f)', '#fff6ea', sw, 'ra-leg-a'),
            body:
                '<g class="ra-tail">' +
                '<path d="M19 38C10 35 6.5 25 10 17.5C11.6 14 15.6 13.8 16.4 16.6" stroke="' + OL + '" stroke-width="' + (5.4 + sw * 2) + '" fill="none" stroke-linecap="round" class="o"/>' +
                '<path d="M19 38C10 35 6.5 25 10 17.5C11.6 14 15.6 13.8 16.4 16.6" stroke="' + OR + '" stroke-width="5.4" fill="none" stroke-linecap="round"/>' +
                '<path d="M8.2 26.5l4.2.4M8.6 21.4l3.8 1.2" stroke="' + ST + '" stroke-width="1.5" stroke-linecap="round"/></g>' +
                '<ellipse cx="34" cy="40" rx="17" ry="10" fill="url(#' + id + 'f)"' + o(sw) + '/>' +
                '<g clip-path="url(#' + id + 'b)"><ellipse cx="46" cy="45" rx="7" ry="7" fill="#fff6ea"/>' +
                '<path d="M25 30.5v5.5M30.5 30v6M36 30.5v5.5" stroke="' + ST + '" stroke-width="1.6" stroke-linecap="round"/></g>' +
                '<g class="ra-head">' +
                '<path d="M40.5 19.5L41.6 6.2L50.4 14Z" fill="url(#' + id + 'f)"' + o(sw) + '/>' +
                '<path d="M43 14.6L43.6 9.6L47.4 13.2Z" fill="#ffb1a4"/>' +
                '<path d="M54 14L62.4 6.4L63.4 19.5Z" fill="url(#' + id + 'f)"' + o(sw) + '/>' +
                '<path d="M57 13.2L60.8 9.8L61.2 14.6Z" fill="#ffb1a4"/>' +
                '<ellipse cx="52" cy="25" rx="14.2" ry="12.6" fill="url(#' + id + 'f)"' + o(sw) + '/>' +
                '<path d="M48 13.8l.4 3.6M52 13.2v3.8M56 13.8l-.4 3.6" stroke="' + ST + '" stroke-width="1.4" stroke-linecap="round"/>' +
                '<ellipse cx="52.4" cy="31" rx="6.6" ry="4.6" fill="#fff6ea"/>' +
                eyes([[46.4, 25.4, 2.5, 3.1], [58, 25.4, 2.5, 3.1]], sw) +
                blush([[43.2, 30, 2.6, 1.4], [61.4, 30, 2.6, 1.4]]) +
                '<path d="M51.2 28.6h2.4l-1.2 1.3z" fill="#f2737c" stroke="#c4505a" stroke-width=".5" stroke-linejoin="round"/>' +
                '<path d="M50 31.2Q51.2 32.9 52.4 31.4Q53.6 32.9 54.8 31.2" stroke="#8a4a2a" stroke-width=".9" fill="none" stroke-linecap="round"/>' +
                '<path d="M44.5 31l-4.4-.6M44.6 32.6l-4.2.9M60.4 31l4.4-.6M60.3 32.6l4.2.9" stroke="#8a4a2a" stroke-width=".55" opacity=".7" stroke-linecap="round"/>' +
                '</g>' +
                fx(60, 2, .9)
        };
    };

    // ── 狗：咖啡色、米白口鼻、深色垂耳（離開臉一點，不貼頭皮）、紅項圈金牌、吐舌頭 ──
    DRAW.dog = function (id) {
        var sw = 1.4;
        var BR = '#c98a52', EAR = '#8a5533', CR = '#fff1dc';
        return {
            vb: '0 0 76 62', vars: '--ho:28% 88%;--to:85% 90%;--bob:1.6px;--jump:8px;--sit:6.5px;--eat:22deg;--eatd:1.2s;--nod:8deg',
            defs: lg(id + 'd', '#dca36b', '#b87742') +
                '<clipPath id="' + id + 'b"><ellipse cx="36" cy="42" rx="19" ry="11"/></clipPath>',
            shadow: '<ellipse class="ra-shadow" cx="38" cy="57" rx="21" ry="3.4" fill="rgba(52,64,24,.26)"/>',
            legs:
                leg(24.5, 45, 57, 5.8, 'url(#' + id + 'd)', CR, sw, 'ra-leg-a') + leg(31, 46, 57, 5.8, 'url(#' + id + 'd)', CR, sw, 'ra-leg-b') +
                leg(43, 46, 57, 5.8, 'url(#' + id + 'd)', CR, sw, 'ra-leg-b') + leg(49.5, 45, 57, 5.8, 'url(#' + id + 'd)', CR, sw, 'ra-leg-a'),
            body:
                '<g class="ra-tail ra-wag-fast">' +
                '<path d="M19.5 38C12 35 9.5 26 12 19.5" stroke="' + OL + '" stroke-width="' + (5 + sw * 2) + '" fill="none" stroke-linecap="round" class="o"/>' +
                '<path d="M19.5 38C12 35 9.5 26 12 19.5" stroke="' + BR + '" stroke-width="5" fill="none" stroke-linecap="round"/>' +
                '<path d="M11 24.5C10.6 22.4 11 20.8 12 19.5" stroke="' + CR + '" stroke-width="5" fill="none" stroke-linecap="round"/></g>' +
                '<ellipse cx="36" cy="42" rx="19" ry="11" fill="url(#' + id + 'd)"' + o(sw) + '/>' +
                '<g clip-path="url(#' + id + 'b)"><ellipse cx="42" cy="51.5" rx="13" ry="5" fill="' + CR + '"/><ellipse cx="49" cy="44" rx="6" ry="8" fill="' + CR + '"/></g>' +
                '<g class="ra-head">' +
                '<path d="M64.5 16C69 17 70.5 23 69 28C67 28.6 65.4 25 64 21Z" fill="' + EAR + '"' + o(sw) + '/>' +
                '<path d="M44 37.5Q51.5 43 60 40" stroke="' + OL + '" stroke-width="' + (3.4 + sw * 2) + '" fill="none" stroke-linecap="round" class="o"/>' +
                '<path d="M44 37.5Q51.5 43 60 40" stroke="#e04a48" stroke-width="3.4" fill="none" stroke-linecap="round"/>' +
                '<circle cx="51.6" cy="43.6" r="2.7" fill="#ffd257" stroke="#a87418" stroke-width=".8"/>' +
                '<ellipse cx="54.5" cy="26.5" rx="14" ry="13" fill="url(#' + id + 'd)"' + o(sw) + '/>' +
                '<path d="M54 14.2C56.4 18 56.6 22.4 56 26.5L52.5 26.5C52.4 22 52.5 17.6 54 14.2Z" fill="' + CR + '"/>' +
                '<ellipse cx="60.5" cy="32" rx="9.4" ry="6.6" fill="' + CR + '"' + o(sw) + '/>' +
                '<ellipse cx="66.6" cy="29.2" rx="3" ry="2.2" fill="#3a2620"/><ellipse cx="65.8" cy="28.4" rx="1" ry=".6" fill="#fff" opacity=".8"/>' +
                '<path d="M62.4 35.8Q63 40.8 65.4 40.4Q67 39.6 66 35.2Z" fill="#ff8e9b" stroke="#c9505f" stroke-width=".8" stroke-linejoin="round"/>' +
                '<path d="M60 34.4Q63.2 37.4 67.4 34" stroke="#6b3f2a" stroke-width="1" fill="none" stroke-linecap="round"/>' +
                eyes([[50.6, 24.8, 2.5, 3.1], [60.2, 23.8, 2.5, 3.1]], sw) +
                blush([[47.4, 30.6, 2.6, 1.4]]) +
                '<path d="M46.5 14.5C40 14.8 37.4 22.5 38.6 30C39.2 33.8 43 34.6 44.6 31.4C46.2 27.6 47.6 21 49.6 16.4Z" fill="' + EAR + '"' + o(sw) + '/>' +
                '</g>' +
                fx(64, 3, 1)
        };
    };

    // ── 十種狗的外觀（12-21）───────────────────────────────
    //   以下到「狗的外觀到這裡」是局外小樣的繪圖片段原樣放進來（德牧、邊牧、柯基、黃金獵犬、六犬、牧羊犬背面），
    //   順序有講究：背面那段要排在德牧和邊牧之後。要改畫法回小樣那邊改好再整段換，別在這裡手改。
    //   規則上牠們都是 dog（好感、飯碗、守夜照舊），這裡只管長相；farm_ranch.js 的 lookOf 決定畫哪一種。
    //   多兩個動作 class：ra-rear（背面走路；垂耳狗沒有）、ra-special（招牌動作；只有六犬有）。

    // 德國牧羊犬。放入 ranch_draw.js 的 DRAW.dog 後，沿用同一套動作。
    DRAW.shepherd = function (id) {
        var sw = 1.38, ink = '#392e30', sand = '#ffcf88';
        var coat = 'url(#' + id + 'tan)', black = 'url(#' + id + 'back)';
        var flank = 'M17.6 42C17.6 33.7 24 30.8 33 30.5Q40 30.5 45.8 27.6L54.2 35C59 46 51.8 52.1 43 52.1H30C22 52.1 17.6 48.3 17.6 42Z';
        // 耳廓和臉頰共用外輪廓，縮小時不會多兩道耳根線。
        var head = 'M38.7 27Q38.7 22.4 41.3 19.4C38.2 14.1 38.6 5.8 40 4.3C41.2 3.1 47.4 8.5 50.1 13Q55 11.7 59.3 13.1C61.7 8.6 65.3 4.1 66.4 4.7C68.1 5.6 68.2 15 65.5 19.4Q68.1 23.2 67.7 28L70 31C69.6 36.4 63.6 40.7 54.2 40.7C46.1 40.6 40.1 38.9 36.6 34L39.1 33.4Q36.9 32.2 35.7 29.5Z';
        return {
            vb: '0 0 76 62',
            vars: '--ho:34% 88%;--to:88% 41%;--bob:1.6px;--jump:7px;--sit:5px;--eat:29deg;--eatd:1.2s;--nod:17deg',
            defs: lg(id + 'tan', '#ffcb75', '#df8a44') + lg(id + 'back', '#54474a', '#302a30') +
                '<clipPath id="' + id + 'side"><path d="' + flank + '"/></clipPath>' +
                '<clipPath id="' + id + 'face"><path d="' + head + '"/></clipPath>' +
                '<style>.rk-shepherd .gs-paws,.ra-sleep .rk-shepherd .gs-tongue{display:none}.ra-sleep .rk-shepherd .gs-paws{display:inline}</style>',
            shadow: '<ellipse class="ra-shadow" cx="37" cy="57" rx="22" ry="3.4" fill="rgba(52,64,24,.26)"/>',
            legs: leg(31, 45, 56, 6.1, '#bd6f39', '#e9a75c', sw, 'ra-leg-b') +
                leg(49.6, 44.5, 56, 6.1, '#bd6f39', '#e9a75c', sw, 'ra-leg-a') +
                leg(23.5, 44.3, 57, 7, coat, sand, sw, 'ra-leg-a') +
                leg(42.4, 45, 57, 7, coat, sand, sw, 'ra-leg-b'),
            body:
                '<g class="ra-tail ra-wag-fast">' +
                '<path d="M22.8 35.5C15.8 34.8 12.9 43.5 4 37.1C3.5 43.5 7.9 49.1 14.3 48.5L13 50Q23.6 49.6 25 40Z" fill="' + black + '"' + o(sw) + '/>' +
                '<path d="M6.6 42.4Q10.8 46.5 18.4 42L19.8 46.3Q10.9 50 6.6 42.4" fill="#e59b50"/></g>' +
                '<path d="' + flank + '" fill="' + coat + '"' + o(sw) + '/>' +
                '<g clip-path="url(#' + id + 'side)">' +
                '<path d="M16 40Q22 33.7 27.6 40Q33 46.6 39.1 41.4L47.6 31V26H16Z" fill="' + black + '"/>' +
                '<path d="M23.9 33.8Q29 30.8 39.3 31.8Q34.3 35.5 23.9 33.8" fill="#847071" opacity=".6"/>' +
                '<path d="M28 53Q34 48.3 40 48.9L38.3 46.8L43.1 47Q40.9 45.2 41 41L57 41V54Z" fill="' + sand + '"/></g>' +
                '<g class="gs-paws"><path d="M46 46H58C63 46 63 52 59 52H46" fill="#de8e44"' + o(sw) + '/>' +
                '<path d="M41 47Q45 49 50 48C55 48 55 53 51 53H42Q39 53 38 51" fill="' + sand + '"' + o(sw) + '/></g>' +
                '<g class="ra-head">' +
                '<path d="M41.4 36.1Q47.7 43.7 59.1 40" stroke="' + OL + '" stroke-width="6" stroke-linecap="round" fill="none" class="o"/>' +
                '<path d="M41.4 36.1Q47.7 43.7 59.1 40" stroke="#ec5050" stroke-width="3.5" stroke-linecap="round" fill="none"/>' +
                '<circle cx="52.2" cy="44" r="2.9" fill="#ffcc43" stroke="#99591c" stroke-width=".9"/>' +
                '<circle cx="51.6" cy="43.1" r=".85" fill="#fff3aa"/>' +
                '<path d="' + head + '" fill="' + black + '"' + o(sw) + '/>' +
                '<path d="M42.5 18.8Q40.7 14 41.3 8Q44.6 10 47.8 15.3L45 14.5L45.8 16Z M60.8 15Q62.8 10.9 65.7 8.4Q66 13 64.3 18L62 16.2L63 14.8Z" fill="#ecaa70"/>' +
                '<path d="M42.7 16.4L42.3 11.4L45.2 14.2L43.8 14L44.2 15.1Z M63.4 14.1L64.8 11.5L64.3 16L63.2 15.4L64 14.4Z" fill="#c67062"/>' +
                '<g clip-path="url(#' + id + 'face)">' +
                '<path d="M34 27L41.5 25.2C41.6 20.7 45.3 18.7 49.2 19.5Q54 20.5 56.4 26.6C57.4 23.4 58.6 20 62.4 19.2Q65.6 18.4 68.2 24L73 30V43H34Z" fill="' + coat + '"/>' +
                '<path d="M37 34L41 33.4L40.2 32Q46.2 34.6 53 33.4L62 39L59 43H37Z" fill="' + sand + '"/></g>' +
                '<path d="M45.6 18.2Q48.2 15.6 51 18.4L52.5 20.6Q49.7 19.4 45.6 18.2 M59 19.9Q60.9 15.6 63.9 17.3Q61.9 18.2 59 19.9" fill="#ffc675"/>' +
                blush([[44.7, 30.7, 3, 1.65], [66.1, 28.4, 1.45, 1]]) +
                '<g class="ra-eo">' +
                '<path d="M45.9 24Q49.5 22.1 53.2 24.8Q52.9 28.6 49.8 28.6Q46.3 28.6 45.9 24 M58.4 24.4Q61.2 21.5 64.7 22.7Q64.9 27.3 61.7 27.5Q59.1 27.7 58.4 24.4" fill="#291e20"/>' +
                '<path d="M47.3 25.7Q49.9 28.1 52.2 25.6Q51.9 27.9 49.7 27.9Q47.9 27.7 47.3 25.7 M59.5 25.1Q62.1 26.7 64 24.1Q63.5 26.7 61.7 26.8Q60 26.9 59.5 25.1" fill="#c97b31"/>' +
                '<path d="M44.9 23.3Q49 21.8 53.2 24.5L53.7 25.5Q49.3 23.2 46.7 24.9Z M58 25L58.5 23.9Q61.6 21.2 65.3 22L64.3 23.4Q61.2 22.8 58 25" fill="#291e20"/>' +
                '<g fill="#fff7db"><circle cx="50.9" cy="24.95" r=".92"/><circle cx="62.5" cy="23.75" r=".84"/></g></g>' +
                '<g fill="none" stroke="' + ink + '" stroke-width="1.75" stroke-linecap="round">' +
                '<path class="ra-eh" d="M46.4 26.7Q49.5 22.2 52.7 26.5 M59 25.8Q61.5 21.6 64.3 25.3"/>' +
                '<path class="ra-es" d="M46.4 25.1Q49.5 28.6 52.5 25.3 M59.1 24.4Q61.9 27.4 64.3 23.8"/></g>' +
                '<path d="M51 32.9Q51.7 30.4 54.5 29.4Q56.8 26.4 59.5 27.9L67.5 28.6C74.8 29 72 38 64.1 39.6C57 41 50.6 38.1 51 32.9Z" fill="' + black + '"/>' +
                '<g class="gs-tongue"><path d="M58.6 35.6L65.7 35.5Q66.2 41.8 62.6 42Q59 42 58.6 35.6" fill="#ff8a98" stroke="#6a3541" stroke-width=".85"/>' +
                '<path d="M62 36.6L62.3 39" stroke="#d95770" stroke-width=".7" stroke-linecap="round"/></g>' +
                '<path d="M56.2 33.8Q61.4 38.5 66.3 34.2" stroke="#1d161b" stroke-width="1.1" fill="none" stroke-linecap="round"/>' +
                '<path d="M64.5 29C65 27 71.6 26.7 72 28.9Q72 31.4 68.5 32.2Q64.7 31.8 64.5 29" fill="#211c22"/>' +
                '<ellipse cx="67.2" cy="28.9" rx="1.45" ry=".59" fill="#fff" opacity=".83"/></g>' +
                fx(73, 1, .93)
        };
    };

    // 黑白邊境牧羊犬。依賴 ranch_draw.js 的原生動作、漸層與四肢。
    DRAW.collie = function (id) {
        var sw = 1.34, white = '#fffdf3', shade = '#d4dbe4', line = '#403237';
        var fur = 'url(#' + id + 'fur)', bib = 'url(#' + id + 'bib)';
        var face = 'M38.1 26.8C37 19 43 13 50.1 12.7L48.4 10.7Q52.1 10 54.9 12L54.3 10.1Q57.1 10.4 59 13.3C65.1 14.7 68.8 20.8 68 27L70.7 29.8L68.7 30.1Q70.7 32.7 68.3 35.3C64.1 40.8 50 42.8 42.5 38.3L42.9 40.1Q37.2 38.2 35.3 33.6L37.6 33.4Q35.4 32 34.4 29.6Q37.1 29 38.1 26.8Z';
        var tail = 'M24 37C15.6 32.6 13.2 39.9 5.2 29.5Q2.6 31.9 4.3 36L2.8 35Q2.9 42.4 10 44.7L8.4 45.6Q17.7 48.7 24 41Z';
        function outline(d, color, width) {
            return '<path d="' + d + '" fill="' + color + '" stroke="' + line + '" stroke-width="' + (width || sw) + '" stroke-linecap="round" stroke-linejoin="round"/>';
        }
        function eye(x, y, sx) {
            return '<g transform="translate(' + x + ' ' + y + ') scale(' + sx + ' 1)">' +
                '<path d="M-3.9 -2.1Q-1.1 -3.9 2.2 -2Q3.8 -.8 2.6 1.7C.9 4.5 -3.3 3.2 -3.3 -.7Z" fill="#211a20" stroke="#19171c" stroke-width=".55"/>' +
                '<path d="M-2.5 -.3Q-.3 2.7 2.4 -.8Q2.6 2.3 .3 2.5Q-2.3 2.8 -2.5 -.3" fill="#d99140"/>' +
                '<path d="M-1.3 1.7Q-.5 2.1 .6 1.8" fill="none" stroke="#ffda7b" stroke-linecap="round" stroke-width=".58"/>' +
                '<circle cx=".9" cy="-1.45" r="1" fill="#fff"/><circle cx="-1.6" cy=".35" r=".42" fill="#fff"/></g>';
        }
        return {
            vb: '0 0 76 62',
            vars: '--ho:38% 87%;--to:88% 60%;--bob:1.65px;--jump:7px;--sit:5px;--eat:30deg;--eatd:1.2s;--nod:16deg',
            defs: lg(id + 'fur', '#454858', '#242534') + lg(id + 'bib', '#fffef7', '#e4e5eb') +
                '<clipPath id="' + id + 'mask"><path d="' + face + '"/></clipPath>' +
                '<clipPath id="' + id + 'brush"><path d="' + tail + '"/></clipPath>' +
                '<style>.rk-collie .bc-feet,.ra-sleep .rk-collie .bc-tongue{display:none}.ra-sleep .rk-collie .bc-feet{display:inline}' +
                '.rk-collie .bc-ear{transform-box:fill-box;transform-origin:70% 84%}.ra-sleep .rk-collie .bc-ear{transform:rotate(-23deg)}' +
                '@media(prefers-reduced-motion:no-preference){.ra-idle .rk-collie .bc-ear{animation:bc-listen 6.5s ease-in-out infinite}}' +
                '@keyframes bc-listen{0%,34%,56%,100%{transform:rotate(0)}40%,49%{transform:rotate(15deg)}45%{transform:rotate(7deg)}}</style>',
            shadow: '<ellipse class="ra-shadow" cx="37" cy="57" rx="22" ry="3.3" fill="rgba(52,64,24,.26)"/>',
            legs: leg(30.7, 44, 56, 6.4, shade, '#edf1f4', sw, 'ra-leg-b') +
                leg(49.6, 44, 56, 6.2, shade, '#edf1f4', sw, 'ra-leg-a') +
                leg(23.1, 44, 57, 7.4, white, '', sw, 'ra-leg-a') +
                leg(42.3, 44.6, 57, 7.1, white, '', sw, 'ra-leg-b'),
            body:
                '<g class="ra-tail ra-wag-fast">' + outline(tail, fur) +
                '<g clip-path="url(#' + id + 'brush)"><path d="M1 27H12L10 36L13 35.7L10.6 39.2L13 38.8L9.8 44.3L12 48H0Z" fill="' + white + '"/></g>' +
                outline(tail, 'none') + '</g>' +
                outline('M18 39C20.6 29.1 31.8 32.5 42.8 28.5L53.2 32.5Q59 41 51.1 49.3Q43.5 54 29.3 51.3L29.8 52.7Q21 52.4 17.3 46.5L18.6 46.8L16.1 44Z',fur) +
                '<path d="M21.8 36.1Q25.6 31.4 36.7 32.2Q35.6 34.9 29 34.5L30 35.4Q25.5 34.7 21.8 36.1" fill="#636779"/>' +
                '<path d="M24.7 48.8Q30 47.1 34.4 47.9L32.8 46.1L43.6 47L44.7 51.1Q33.7 52.8 24.7 48.8" fill="' + shade + '"/>' +
                outline('M39.4 28Q34 31.6 32.5 37L34.6 36.3Q31.8 40.8 35.1 45.4L35.7 43.2Q37 48.8 42.4 51.8L41.4 49.6Q47 53.4 51.7 52.5L50.3 50.9Q55.2 50.5 57.5 46.3L55.6 46.4Q58.7 42.7 56.2 36.7Z',bib,1.05) +
                '<g class="bc-feet">' + outline('M46 47H58C63 47 63 52 59 52H47', shade) +
                outline('M40 46Q43 48 50 47.7C55 47.7 55 53 51 53H43Q39 53 38 50',white) + '</g>' +
                '<g class="ra-head">' +
                outline('M58.2 16C60.3 11.2 64.4 6.7 67 7.5Q70.2 8.2 68.3 15.7L67.1 14.6L65.9 22Z',fur) +
                '<path d="M61 15.9Q64.4 10.9 66.8 10Q67 12.8 65.4 17.6Z" fill="#d99893"/>' +
                outline('M39.2 37.1Q33.8 34.7 29 38.6Q32.2 39.6 35.5 39.7L31.7 43.2Q36.4 43.5 40.3 40.4Z','#46baa9',1) +
                outline('M38.6 35.3Q47.3 40.9 59.5 37.5Q57.1 44.3 51.3 47.6Q43.1 45.4 38.6 39.6Z','#309e99',1.14) +
                '<path d="M41.8 40.1Q47.8 43.9 51 45.2L55.8 41" stroke="#abeee0" stroke-width=".85" fill="none" stroke-linecap="round"/>' +
                '<circle cx="51.3" cy="43.3" r="1.85" fill="#ffcd52" stroke="#8d5526" stroke-width=".64"/>' +
                outline(face, fur) +
                '<g clip-path="url(#' + id + 'mask)">' +
                '<path d="M48.8 9Q53.7 15.2 53.6 21.5Q54 28.1 49.4 30L50.4 28.4Q43.5 32.9 35.1 30.8L31 36L52 44L73 39L72.9 29Q66.5 31.5 61.6 28.1L62.7 29.7C56.1 27.5 56.4 19.2 59 9Z" fill="' + white + '"/>' +
                '<path d="M36 33.9Q38.9 34.9 41.7 34.3L40.1 35.7Q47.4 39.5 55.4 37.6L62.6 41L38.5 42Z" fill="#e1e2e7"/></g>' +
                outline(face,'none') + '<g class="bc-ear">' +
                outline('M47.9 16.3C45.1 13.1 40.1 6.4 36.1 9.3Q31.6 13 32.4 21.9Q35.7 21.5 39.3 18.6L40.7 22.3',fur) +
                '<path d="M35.7 16.7Q36.9 11.7 39.4 11.3Q42.1 11.5 44.8 15.2L40.9 13.7Z" fill="#737586"/>' +
                '<path d="M38.2 18.6Q39.1 14.9 41.1 14.2L43.3 16L40.7 16.3L41.8 17.4Z" fill="#cc8680"/></g>' +
                '<path d="M44.2 21Q46.2 17.7 50.2 20.3Q46.9 19.8 44.2 21 M59.6 19.1Q63 16.6 65 19.9Q62.5 18.9 59.6 19.1" fill="#9496a1"/>' +
                '<g class="ra-eo">' + eye(48.2,25.3,1.04) + eye(62.1,24.6,.9) + '</g>' +
                '<g fill="none" stroke="#fff6de" stroke-width="1.65" stroke-linecap="round">' +
                '<path class="ra-eh" d="M44.8 26Q48 21.4 51 26 M59.5 25.4Q62 21.1 64.9 25.1"/>' +
                '<path class="ra-es" d="M44.8 24.9Q48.2 28.6 51 25 M59.5 24.3Q62.4 27.7 64.9 24"/></g>' +
                blush([[43.9,30.8,3.1,1.42],[66.4,28.8,1.9,1.1]]) +
                '<path d="M51.5 32.8Q53 27.9 58.9 28L67.6 28.9Q73.6 29.7 70.2 35Q65.3 41.4 56.2 38.7Q51.5 37.2 51.5 32.8" fill="' + white + '"/>' +
                '<path d="M69.4 29.1Q73.3 30.4 70.6 34.8Q67.5 39 61.4 39.4" stroke="' + line + '" stroke-width="1.22" fill="none" stroke-linecap="round"/>' +
                '<g class="bc-tongue">' + outline('M58.2 35.6L65.2 35Q65.4 41.6 61.9 41.6Q58.5 41.6 58.2 35.6','#f88591',.88) +
                '<path d="M61.7 36.6L61.9 38.8" stroke="#d75a69" stroke-width=".7" stroke-linecap="round"/></g>' +
                '<path d="M55.5 33.7Q60.2 38.2 66 33.5" fill="none" stroke="' + line + '" stroke-width="1.16" stroke-linecap="round"/>' +
                '<path d="M63.2 28.7C63.7 26.4 70.9 26.3 71.2 28.6Q71.5 30.9 67.6 32Q63.3 31 63.2 28.7" fill="#201e28"/>' +
                '<ellipse cx="66.1" cy="28.3" rx="1.43" ry=".58" fill="#fff" opacity=".89"/></g>' +
                fx(73, 3, .94)
        };
    };

    // 放在 ranch_draw.js 的 DRAW.dog 後。ra-rear 是額外的背面走路視角。
    DRAW.corgi = function (id) {
        var sw = 1.34, cream = '#fff9e7', ivory = '#fffdf6', shade = '#f4dec0';
        var fur = 'url(#' + id + 'honey)', biscuit = 'url(#' + id + 'toast)';
        function p(d, fill, w, line) {
            return '<path d="' + d + '" fill="' + fill + '"' + (w ? ' stroke="' + (line || OL) + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"' : '') + '/>';
        }
        function dot(x, y, r, fill) { return '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + fill + '"/>'; }
        function ear(reflect) {
            return '<g' + (reflect ? ' transform="translate(107 0) scale(-1 1)"' : '') + '>' +
                p('M39.3 27C33 23 30.7 10.5 33.3 7.5C36.2 4.3 45.8 11.2 49.8 18.7Z',fur,sw) +
                p('M39.6 24.1Q34.5 20.4 35.1 10.7Q39.6 11.3 45.2 18.2L41.7 17.3L43 20.7L39.1 19Z','#de7052') +
                p('M39.6 24.1Q35.6 20.6 35.3 12.8Q39.4 13.1 42.3 18.2L40.5 17.5L41 20.4L38.5 19Z','#ffb096') + '</g>';
        }
        function eye(x, y, s) {
            return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ' 1)">' +
                p('M-3.55 -.9C-3 -4.8 2.7 -4.7 3 -1C3.5 4.6 -3.2 5.4 -3.55 -.9Z','#36201f') +
                p('M-2.5 .3Q-.1 2.6 2.1 .2C1.8 3.2 -2 3.5 -2.5 .3','#ba5a23') +
                dot(.9,-1.56,1.1,'white') + dot(-1.32,1.18,.51,'#ffe5b9') + '</g>';
        }
        var face = 'M36.8 28.8C37.4 21.6 43.4 16.2 50.7 15.9L49.1 14Q52 13.4 54.3 15.5L55.3 13.7L57.4 16.2Q66.6 17.4 68.8 27.9L71.4 30.8Q71.4 34 69.4 35.6L70.7 35.7C67 43.8 45 46 37.5 38L38.9 37.5Q35 36.5 33.9 31.8Z';
        var style = '.rk-corgi .cg-rear,.rk-corgi .cg-paws,.ra-sleep .rk-corgi .cg-tongue,.ra-rear .rk-corgi .cg-side,.ra-rear .rk-corgi .cg-sidelegs{display:none}' +
            '.ra-sleep .rk-corgi .cg-paws,.ra-rear .rk-corgi .cg-rear{display:inline}' +
            '.rk-corgi .cg-hip,.rk-corgi .cg-loaf,.rk-corgi .cg-nub,.rk-corgi .cg-neck,.rk-corgi .cg-foot{transform-box:fill-box;transform-origin:50% 50%}' +
            '.rk-corgi .cg-nub{transform-origin:50% 88%}.rk-corgi .cg-hip{transform-origin:77% 58%}' +
            '@media(prefers-reduced-motion:no-preference){' +
            '.ra-walk .rk-corgi .cg-hip,.ra-run .rk-corgi .cg-hip{animation:cg-bounce .72s ease-in-out infinite}' +
            '.ra-run .rk-corgi .cg-hip{animation-duration:.4s}' +
            '.ra-rear .rk-corgi .cg-loaf{animation:cg-wiggle .8s ease-in-out infinite}' +
            '.ra-rear .rk-corgi .cg-neck{animation:cg-peek .8s ease-in-out infinite}' +
            '.ra-rear .rk-corgi .cg-nub{animation:cg-wag .4s ease-in-out infinite}' +
            '.ra-rear .rk-corgi .cg-foot{animation:cg-trot .8s ease-in-out -.2s infinite}' +
            '.ra-rear .rk-corgi .cg-r{animation-delay:-.6s}}' +
            '@keyframes cg-bounce{0%,100%{transform:rotate(-7deg) translateX(-.9px)}25%,75%{transform:translateY(-1px)}50%{transform:rotate(6deg) translateX(1px)}}' +
            '@keyframes cg-wiggle{0%,100%{transform:translate(-3.4px,0) rotate(-9deg)}25%,75%{transform:translate(0,-1.45px)}50%{transform:translate(3.4px,0) rotate(9deg)}}' +
            '@keyframes cg-peek{0%,100%{transform:translate(1.5px,0) rotate(4deg)}25%,75%{transform:translate(0,-1.3px)}50%{transform:translate(-1.5px,0) rotate(-4deg)}}' +
            '@keyframes cg-wag{0%,100%{transform:rotate(-28deg)}50%{transform:rotate(28deg)}}' +
            '@keyframes cg-trot{0%,49%,100%{transform:translate(0,0)}74%{transform:translate(-.45px,-4.8px) rotate(-12deg)}}';
        var rear = '<g class="cg-rear"><g class="cg-neck">' +
            p('M24 27C15 24 12.7 7.3 17 6C20.5 4.8 26.3 10 30.6 15.6Q38 12.7 45.4 15.6C49.7 10 55.5 4.8 59 6C63.3 7.3 61 24 52 27Q39 38 24 27Z',fur,sw) +
            p('M17.6 9.5Q19.8 9 23.8 13M52.2 13Q56.2 9 58.4 9.5','none',1.5,'#ffc874') +
            p('M20 27Q23 15.4 35.6 14.2L34.3 12.5Q37.6 12.2 39.8 14L41.3 12.9L43.5 15Q53 16.1 56 27L58 30Q55 34 50 34H26Q21 34 18 30Z',fur,sw) +
            p('M20.4 29.4Q26 25 35 26L33.5 24.3Q44 24.7 55.6 29.4L51 36H25Z',cream) +
            p('M23.4 29Q38 24.6 52.6 29L52 33.4Q38 29.3 24 33.4Z','#27988f',1) +
            p('M35.6 29Q27.7 23.4 29 31Q29.4 35 37.2 30.8Q45.9 35.2 46.3 30Q46.8 23.7 39.1 29Z','#53c4b1',1) +
            dot(37.7,29.5,2,'#ffce50') + '</g>' +
            '<g class="cg-foot">' + p('M24.3 44H33V53C33 58 24 59 24 52Z',ivory,sw) + '</g>' +
            '<g class="cg-foot cg-r">' + p('M43 44H51.7L52 52C52 59 43 58 43 53Z',ivory,sw) + '</g>' +
            '<g class="cg-loaf">' +
            p('M38 30C50 29.8 59.3 34 58.2 44.5C57.4 54.5 44.3 56.4 38 51.8C31.7 56.4 18.6 54.5 17.8 44.5C16.7 34 26 29.8 38 30Z',biscuit,sw) +
            p('M38 51C31.2 56.1 19.8 52.7 19.1 45C18.2 37.3 30 35.3 38 42.2C46 35.3 57.8 37.3 56.9 45C56.2 52.7 44.8 56.1 38 51Z',cream) +
            p('M38 51.6Q36.7 49.7 38 47.8','none',.95,'#e8bc87') +
            '<g class="cg-nub">' + p('M34.3 38.1C30.6 33.6 33.6 29.5 37.2 30L38.1 28.4Q45.9 30.2 42.3 37.6C40.6 40 36.7 40.2 34.3 38.1Z',ivory,1.24) +
            p('M33.8 35.3Q37.2 37.7 42.3 34.7C42.5 39.7 34 40.3 33.8 35.3',shade) + '</g></g></g>';
        return {
            vb:'0 0 76 62',vars:'--ho:37% 88%;--to:82% 79%;--bob:1.3px;--jump:7px;--sit:4px;--eat:27deg;--eatd:1.25s;--nod:17deg',
            defs:lg(id+'honey','#ffbf56','#e87c26')+lg(id+'toast','#ffb849','#e78429')+
                '<clipPath id="'+id+'face"><path d="'+face+'"/></clipPath><style>'+style+'</style>',
            shadow:'<ellipse class="ra-shadow" cx="38" cy="57" rx="22" ry="3.2" fill="rgba(51,54,23,.24)"/>',
            legs:'<g class="cg-sidelegs">'+leg(23.5,48,56,6.7,shade,'',sw,'ra-leg-b') + leg(50,47,56,6.5,shade,'',sw,'ra-leg-a') +
                leg(15.7,47,57,7.5,ivory,'',sw,'ra-leg-a') + leg(42.4,47,57,7.5,ivory,'',sw,'ra-leg-b')+'</g>',
            body:'<g class="cg-side">' +
                p('M11 43Q11 33 23 33L43.8 32.4Q57 33 55 44Q55 53.5 41 53H21Q10 52 11 43Z',biscuit,sw) +
                p('M17 48.1Q27.1 48.5 36.6 46L35 44Q40 44 43 38L54.4 41Q54 53 41 52.4H21Z',cream) +
                '<g class="cg-hip"><g class="ra-tail ra-wag-fast">' +
                p('M12.3 42.5C5 43 2 36.7 6 33.1L5.4 31.7Q14 30.5 14 39Z',ivory,sw) +
                p('M5.3 37.1Q6 40 12 38.3L11 41.4Q6 41.9 5.3 37.1',shade)+'</g>'+
                p('M25.4 33.9C10 30.8 6.2 41.6 10.6 48Q14 53.8 23 51.3Q26.8 49 27 43.8',fur) +
                p('M23.3 33.5C9.8 31.8 6.2 41.6 10.6 48Q14 53.8 21.3 51.9','none',sw) +
                p('M10.5 46.6Q11.2 42.2 15.2 42.3L14.4 43.8Q18 43.2 19.8 45Q14.1 45.1 15.4 50.6Q12 49.9 10.5 46.6',cream) +
                p('M14.3 37.1Q16.5 35 20.5 35.3','none',1.2,'#ffd782') + '</g>' +
                p('M37 34Q32 39 34.7 45L35.8 43.6Q39.3 52 48 52.8L46.9 51.3Q55.2 52 57.8 44.8L56 45.3L56 37Z',cream,1.12) +
                '<g class="cg-paws">'+p('M45 47H58C63.2 47 63.2 53 58 53H45',shade,sw)+p('M39 48Q42 49 49 48C55 48 55 53.6 50 53.6H42Q39 53.6 37 51',ivory,sw)+'</g>' +
                '<g class="ra-head">' +
                p('M38 37Q45 43 58.8 40L58 44.5Q44 47.5 37 40.6Z','#299a8e',1.16) +
                '<circle cx="51.3" cy="45.8" r="2.7" fill="#ffce42" stroke="#955522" stroke-width=".9"/>' +
                p('M50.3 45Q51 44.3 52 44.8','none',.8,ivory) +
                ear(false)+ear(true) +
                p(face,fur) + '<g clip-path="url(#'+id+'face)">' +
                p('M51 12Q55 16.6 54 24.4Q53.2 30.7 47.6 32.7Q42 34 32 31L37.4 46H74V29Q69.7 32.6 62.2 31.3Q55.9 30.5 56.8 24.4Q57.8 18.5 60.4 12Z',ivory) +
                p('M34.7 34Q41 38 46 37.8L44.1 39Q50 41 58 40.6L52 46H35Z',cream) + '</g>' +
                p(face,'none',sw) +
                p('M43.4 24Q45.2 20.2 49.4 22Q46 22.4 43.4 24M59.7 21.1Q63.6 19.8 65.1 23.2Q62 21.7 59.7 21.1',cream) +
                '<g class="ra-eo">'+eye(47.7,27.5,1)+eye(62,25.9,.89)+'</g>' +
                '<g fill="none" stroke="#402219" stroke-width="1.8" stroke-linecap="round"><path class="ra-eh" d="M44.4 28.7Q47.6 24.1 50.9 28.6 M59.1 27.7Q62 23.7 64.7 27.4"/><path class="ra-es" d="M44.4 27.2Q47.6 31.5 50.9 27.4 M59.1 26.6Q62 30.2 64.7 26.1"/></g>' +
                blush([[42.3,32.6,3.2,1.6],[66.5,30.9,2.1,1.2]]) +
                p('M51 34Q56 29 60.7 30L69 30.9C74.7 32.1 71.4 39.9 63.6 41.2L55.2 40.2Z',ivory) +
                p('M69.6 31Q74.4 32.6 70.3 37.8Q68 40.6 62.8 41.4','none',1.28) +
                '<g class="cg-tongue">'+p('M55.2 36.2L65.4 35.7Q64.9 43.2 60.9 43.2Q56.2 43.1 55.2 36.2','#773027',.9)+
                p('M57.4 40.8Q60 38.6 63.7 39Q64.2 44.3 60.6 44.1Q58.2 44 57.4 40.8','#ff8895',.7,'#ac4d4b')+'</g>'+
                p('M53.1 34.8Q57.9 39.6 65.9 35.1','none',1.24) +
                p('M60.6 31.9C60.8 29.6 68.4 29.1 68.7 31.4Q68.6 33.9 65 34.9Q61.2 34.5 60.6 31.9','#35201c') +
                '<ellipse cx="63.7" cy="31.5" rx="1.43" ry=".64" fill="#fff" opacity=".88"/></g>' + fx(74,4,.9)+'</g>'+rear
        };
    };

    // 黃金獵犬。沿用牧場六個動作及 ra-rear，散步和奔跑時叼樹枝。
    DRAW.golden = function (id) {
        var sw = 1.36, honey = 'url(#' + id + 'sun)', caramel = 'url(#' + id + 'ear)';
        var cream = 'url(#' + id + 'cream)', light = '#fff2c4', shade = '#ecaa4f', blue = '#3986b6';
        function p(d, fill, width, stroke) {
            return '<path d="' + d + '" fill="' + fill + '"' + (width ? ' stroke="' + (stroke || OL) + '" stroke-width="' + width + '" stroke-linejoin="round" stroke-linecap="round"' : '') + '/>';
        }
        function pair(shape) { return shape + '<g transform="translate(76 0) scale(-1 1)">' + shape + '</g>'; }
        function dot(x,y,r,c) { return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>'; }
        function eye(x,y,xs) {
            return '<g transform="translate('+x+' '+y+') scale('+xs+' 1)">' +
                p('M-3.9 -1.1Q-1.7 -4.7 1.9 -2.6C4.2 -.6 2.7 3.3 -.1 3.3Q-3.3 3.2 -3.3 -.4Z','#35201b') +
                p('M-2.6 .1Q-.2 2.6 2.2 .1C1.6 3.4 -1.8 3.4 -2.6 .1','#b45b24') +
                dot(.8,-1.2,1.02,'#fff') + dot(-1.44,1.17,.48,'#ffedb9') + '</g>';
        }
        var style = '<style>' +
            '.rk-golden .gr-rear,.rk-golden .gr-rest,.rk-golden .gr-stick,.ra-rear .rk-golden .gr-side,.ra-sleep .rk-golden .gr-tongue{display:none}' +
            '.ra-rear .rk-golden .gr-rear,.ra-sleep .rk-golden .gr-rest,:is(.ra-walk,.ra-run,.ra-carry) .rk-golden .gr-stick{display:inline}' +
            ':is(.ra-walk,.ra-run,.ra-carry) .rk-golden .gr-tongue{display:none}' +
            '.rk-golden .gr-ear{transform-box:fill-box;transform-origin:60% 9%}' +
            '.rk-golden .gr-feet{transform-box:fill-box;transform-origin:50% 10%}' +
            '.rk-golden .gr-brush{transform-origin:38px 39px}.rk-golden .gr-back{transform-origin:38px 38px}.rk-golden .gr-nape{transform-origin:38px 30px}' +
            '@media(prefers-reduced-motion:no-preference){' +
            '.ra-walk .rk-golden .gr-ear{animation:gr-flop .36s ease-in-out infinite}' +
            '.ra-run .rk-golden .gr-ear{animation:gr-flop .2s ease-in-out infinite}' +
            '.ra-happy .rk-golden .gr-ear{animation:gr-cheer .6s ease-in-out infinite}' +
            '.ra-rear .rk-golden .gr-ear{animation:gr-flop .44s ease-in-out infinite}' +
            '.ra-rear .rk-golden .gr-feet{animation:gr-step .88s ease-in-out infinite}' +
            '.ra-rear .rk-golden .gr-offset{animation-delay:-.44s}' +
            '.ra-rear .rk-golden .gr-brush{animation:gr-wave .88s ease-in-out infinite}' +
            '.ra-rear .rk-golden .gr-back{animation:gr-bounce .88s ease-in-out infinite}' +
            '.ra-rear .rk-golden .gr-nape{animation:gr-head .88s ease-in-out infinite}}' +
            '@keyframes gr-flop{0%,100%{transform:rotate(-2deg)}55%{transform:rotate(11deg)}}' +
            '@keyframes gr-cheer{0%,100%{transform:rotate(0)}44%{transform:rotate(29deg)}}' +
            '@keyframes gr-step{0%,24%,76%,100%{transform:none}50%{transform:translateY(-3.55px) rotate(9deg)}}' +
            '@keyframes gr-wave{0%,100%{transform:rotate(-22deg)}50%{transform:rotate(15deg)}}' +
            '@keyframes gr-bounce{0%,100%{transform:translateX(-1.55px) rotate(-4deg)}25%,75%{transform:translateY(-1.3px)}50%{transform:translateX(1.55px) rotate(4deg)}}' +
            '@keyframes gr-head{0%,100%{transform:rotate(3deg)}25%,75%{transform:translateY(-1.25px)}50%{transform:rotate(-3deg)}}</style>';
        var sprig = '<g class="gr-stick">' +
            p('M48.4 39.7L55 37.2L50.4 35.6L51 34L58.3 36.3L70.5 34.1L72.6 30.6L73.9 31.3L73.2 33.9L77.1 33.4L77.6 36.3L61.7 38.4L49.3 42.5Z','#a66732',.88) +
            p('M49.4 40.3L55 38.5M68 35.5L76.4 34.35','none',.64,'#eeb26b') +
            p('M72.4 32Q69 28 72.6 24.9Q76.4 29.4 72.4 32Z','#a7ce54',.79,'#48602e') +
            p('M72.5 32.2Q75 26 81.3 28.3Q79.8 33.3 72.5 32.2Z','#72b550',.91,'#405d30') +
            p('M73.2 31.8L77.9 29.8','none',.6,'#d7ee87') + '</g>';
        var face='M37.4 28C37 20 42.2 13.3 49.2 12.6L47.5 10.5Q52 9.8 55.1 12.1L56.1 10.1Q59 10.7 60.5 13.7C67.1 15.4 69.2 21.4 68.5 27.3L70.7 31C71.3 37.6 65.1 41.6 55.5 41.5Q43.1 42.2 37 35.6L38.3 35.1L35.1 32.4Z';
        var frontEar = '<g class="gr-ear">' +
            p('M46 15.5Q39.7 13.7 36.1 20.8C32 28.9 36.1 30.9 31.5 34.7L34.1 34.1Q35 38.9 40 37.3Q44 36.3 45.1 30L46.2 31.3Q48.4 23.4 46 18.5',caramel,sw) +
            p('M36.5 29Q36 19 43.5 17.1Q39.4 19.4 38.7 25L38.1 22.9Z','#ffcf74') +
            p('M38.1 33.9Q42 32.6 42.4 27.9','none',.91,'#c8752e')+'</g>';
        var rearEar = '<g class="gr-ear">' +
            p('M27.4 15.8Q21.1 14 18.2 19.6C14.4 26.1 17 29.5 14 32L16.3 31.9Q17.7 35.6 22.2 34Q26.5 32.4 26.3 25.8L27.4 26.6Q28.7 21.5 27.4 18.3',caramel,sw) +
            p('M18.3 26.5Q18.6 18.1 24.4 17.9Q20.7 20 20.2 24.4L19.6 22.8Z','#ffcf74') +
            p('M19.3 31.5Q23 30 23.1 26','none',1,'#bd712b')+'</g>';
        var hind=p('M24.7 44H32.8L32.5 53C32.5 58.4 24.7 58.4 24.7 53Z',honey,sw)+p('M25.4 52Q28.6 50.6 31.9 52Q32 56.25 28.6 56.35Q25.3 56.3 25.4 52',light);
        var rear='<g class="gr-rear"><g class="gr-nape">' +
            p('M21.6 27.4Q19.6 13.3 34.2 12L32.7 9.9L38.2 11.5L40.6 9.6L42.7 12.2Q56.8 13.7 54.4 27.4L56.6 31.8L54.1 31.1L54.8 33.5Q38 39.8 21.2 33.5L21.9 31.1L19.4 31.8Z',honey,sw) +
            p('M28.3 17.2Q34 12.8 42.6 14.8L39.7 15.5L40.5 16.1Q34 15.1 28.3 17.2',light) +
            p('M21.4 30.4Q28 31 32 27.3L31.1 29.8Q37.8 30 40.6 25.9L41.1 28.1Q46.3 27.2 51.1 30.6L50.8 35.4H23Z',cream) +
            p('M23.3 30.8Q38 33.2 52.7 30.8L52.1 35.4Q38 37.5 23.9 35.4Z',blue,1.2) +
            p('M35.7 32H40.3V36H35.7Z','#ffda65',.8,'#905018')+pair(rearEar)+'</g>' +
            '<g class="gr-feet">'+hind+'</g><g transform="translate(76 0) scale(-1 1)"><g class="gr-feet gr-offset">'+hind+'</g></g>' +
            '<g class="gr-back">' +
            p('M38 34Q23 33.4 21 41.2L19.3 44.4L21.3 44.1Q20.4 47.3 24.4 50L24.1 48.4Q27 52.6 38 51.3Q49 52.6 51.9 48.4L51.6 50Q55.6 47.3 54.7 44.1L56.7 44.4L55 41.2Q53 33.4 38 34Z',honey,sw) +
            pair(p('M22.6 43.3Q24.4 45 26.1 44.5L25.7 42.4Q31.6 41.4 38 47V50.7Q30.3 51.6 27.4 49.9L29.4 49Q25.1 48.3 22.6 43.3',cream)) +
            '<g class="gr-brush">' +
            p('M34.3 39.1C39.6 33.8 47.9 40.5 52 39.6Q59.2 39.6 62.2 33.1Q66.2 38 62.1 43.1L64.2 42.5Q61.7 48.4 54 48.8L56.2 50Q49.5 52.4 42.8 47.5L43.1 49.1Q36 46.8 34.3 42.6',honey,1.25) +
            p('M38.5 42.5Q48 46.4 55 43.4Q60.6 41.6 62.2 36.7Q61.8 42.8 57.9 45.7L61.2 44.7Q58.3 48 50.5 47.6L53.4 49.4Q47.6 49.6 38.5 42.5',cream) +
            p('M38 39Q40.3 37.9 44.1 39.6','none',1.1,light)+'</g></g></g>';
        return {
            vb:'0 0 76 62',vars:'--ho:36% 86%;--to:90% 81%;--bob:1.7px;--jump:7px;--sit:5px;--eat:28deg;--eatd:1.2s;--nod:17deg',
            defs:lg(id+'sun','#ffda7b','#eda13d')+lg(id+'ear','#f6b14c','#d7802a')+lg(id+'cream','#fff4c3','#ffda8b')+
                '<clipPath id="'+id+'mask"><path d="'+face+'"/></clipPath>'+style,
            shadow:'<ellipse class="ra-shadow" cx="37" cy="57" rx="22" ry="3.2" fill="rgba(52,64,24,.25)"/>',
            legs:'<g class="gr-side">'+leg(30,44,56,6.65,'#cf8136','#f8c568',sw,'ra-leg-b')+leg(49,43,56,6.65,'#cf8136','#f8c568',sw,'ra-leg-a')+
                leg(22.6,44,57,7.35,honey,light,sw,'ra-leg-a')+leg(41.5,44,57,7.35,honey,light,sw,'ra-leg-b')+'</g>',
            body:'<g class="gr-side">' +
                '<g class="ra-tail ra-wag-fast">' +
                p('M22.1 37.1C15 35.5 7.6 33.9 6.5 24.7Q1.2 27.8 3.8 34L2 33.1Q2.6 39.1 8.5 41L6.4 41.8Q14.6 47.1 22 41Z',honey,sw) +
                p('M5.6 29.7Q5.3 35 10.4 37.6Q13.6 39 18.6 39.5L16 42.4L9.1 42L11.6 40.8Q5.2 39.6 3.8 35.2L6.2 36.3Q4.5 32.9 5.6 29.7',cream)+'</g>' +
                p('M17.5 36.9Q21 30.5 31 31.5L43 29.9Q58.6 33.8 53 47.3Q49 53 39 51.4L31 51.2L31.9 52.6Q24 52.6 20.5 49.7L20.8 51.5Q15 48 16 43.8L14.4 44.4Z',honey,sw) +
                p('M21 36Q25.2 32.2 35.2 33.5Q32.1 35.9 27.4 35L28.4 36.1Z','#ffeb9f') +
                p('M26 48.2Q33 48.1 36.5 44.6L45.8 47.3L39 51Q30 51.3 26 48.2',cream) +
                p('M37.4 31.2Q34 34.3 33.3 39L35.5 38Q32.9 44 37.9 47.8L37.7 45.3Q41.2 50.5 47 52.9L46.5 50.6Q53.8 52.7 56.3 46.1L54.6 46.8L57.6 41.1L53.5 35.2Z',cream,1.1) +
                '<g class="gr-rest">'+p('M46 46H58C63 46 63 52 59 52H46',shade,sw)+p('M39 47Q42 49 49 48C55 48 55 53 51 53H42Q39 53 38 51',light,sw)+'</g>'+
                '<g class="ra-head">' +
                p('M59 15.3Q68.2 11.8 71.2 23Q71.7 27.6 73.1 29.9L71.8 29.5Q72.8 35.6 65.2 34.2Z',caramel,sw) +
                p('M38.4 35.5Q46.4 42.7 59 38.8L58 43.2Q46 47 37.7 40Z',blue,1.09) +
                p('M48.4 43Q46 41.2 45.5 43.2L46 44.3Q44.4 46.7 47.8 46.5L48.4 45.9L53.5 46.2Q56.4 48.1 56.4 45.5L55.7 44.5Q57 41.5 53.6 43.1Z','#ffdc64',.81,'#95531e') +
                p(face,honey,sw) +
                '<g clip-path="url(#'+id+'mask)">'+p('M37.3 33Q44.1 34.7 50.1 31.3Q53.7 28.3 57 28.8L63 29Q67.4 32.1 71.5 29.7L72 42L44 44Z',cream)+
                p('M45.9 16.4Q48.7 13.2 56.5 14.3Q51.3 14.6 49.1 16.4L49.5 15.6Z','#ffeaa0')+'</g>'+
                p('M46.8 21Q49.5 17.9 52 21Q49.4 20.1 46.8 21M59.3 20.1Q62.1 17.2 64.2 20.6Q61.6 19.4 59.3 20.1','#fff0b8') +
                '<g class="ra-eo">'+eye(50.4,25.6,1)+eye(62,24.8,.9)+'</g>' +
                '<g fill="none" stroke="#492515" stroke-width="1.7" stroke-linecap="round"><path class="ra-eh" d="M47.2 26.7Q50.3 22.5 53.2 26.5 M59.4 25.9Q62 21.9 64.8 25.6"/><path class="ra-es" d="M47.2 25.1Q50.3 28.8 53.2 25.3 M59.4 24.4Q62 27.8 64.8 24.1"/></g>' +
                blush([[47.3,30.5,3.1,1.52],[66.5,29.1,1.9,1.25]]) +
                p('M51.3 33.8Q53.4 28.5 59.2 28.5L68 29.4C75.8 29.6 72.1 41 60.2 41Z',light) +
                p('M69.6 29.6C75.2 31.5 71.3 40.8 60.8 41','none',1.28) +
                '<g class="gr-tongue">'+p('M54 34.5Q58 38 66.3 34.3Q64.8 42.3 60.1 41.8Q55.8 41 54 34.5','#723027',.9) +
                p('M57.3 39.1Q60.4 37 64.2 37.9Q65 43.6 61.6 43.4Q58.5 43.2 57.3 39.1','#ff8d99',.7,'#a84543')+p('M61 38.7L61.6 40.7','none',.63,'#dd5666')+'</g>'+
                sprig+p('M52.7 33.6Q58.8 39.2 66.7 34.1','none',1.25) +
                p('M61.2 29.6C61.6 27.5 69.5 27.4 69.7 29.4Q69.9 32.3 65.7 33.2Q61.7 32.6 61.2 29.6','#37221e') +
                '<ellipse cx="64.1" cy="29.2" rx="1.36" ry=".61" fill="#fff" opacity=".91"/><g transform="translate(-1.5 0)">'+frontEar+'</g></g>'+fx(70,2,.93)+'</g>'+rear
        };
    };

    // 後院六犬。放進 ranch_draw.js 的 DRAW 宣告之後，與現有犬種共用動作。
    (function () {
        var ink = '#53392e', white = '#fffdf5', milk = '#fff1d2', pink = '#f6a49c';
        function path(d,c,w,s) {
            return '<path d="'+d+'" fill="'+c+'"'+(w?' stroke="'+(s||ink)+'" stroke-width="'+w+'" stroke-linejoin="round" stroke-linecap="round"':'')+'/>';
        }
        function P(d,c) { return path(d,c,1.35); }
        function L(d,c,w) { return path(d,'none',w||1,c); }
        function F(d,c) { return path(d,c); }
        function E(x,y,a,b,c) {return '<ellipse cx="'+x+'" cy="'+y+'" rx="'+a+'" ry="'+b+'" fill="'+c+'"/>';}
        function G(k,art){return '<g class="'+k+'">'+art+'</g>';}
        function T(tr,art){return '<g transform="'+tr+'">'+art+'</g>';}
        function move(x,y,art){return T('translate('+x+' '+y+')',art);}
        function mirror(art){return art+T('translate(76 0) scale(-1 1)',art);}
        function iris(x,y,w,h) {
            return T('translate('+x+' '+y+') scale('+w+' '+h+')',F('M-3.4 -.5Q-3 -3.9 .4 -3.2C4 -2.8 3.8 3.3 .1 3.3Q-2.9 3.4 -3.4 -.5','#2d1c1b')+
                F('M-2.4 .3Q.2 2.2 2.3 -.1Q1.7 2.6 0 2.6Q-1.9 2.6 -2.4 .3','#aa5527')+E(.85,-1.3,1.05,1.02,'white')+E(-1.3,1,.46,.46,'#ffe3aa'));
        }
        function gaze(a,b,y,s,h,tint,custom) {
            var k=tint||'#38231d';
            return G('ra-eo',custom||iris(a,y,s,h)+iris(b,y-.7,s*.93,h))+
                G('ra-eh',L('M'+(a-3)+' '+(y+1)+'q3 -4.9 6 0M'+(b-2.7)+' '+(y+.3)+'q2.7 -4.5 5.4 0',k,1.7))+
                G('ra-es',L('M'+(a-3)+' '+(y-.3)+'q3 3.3 6 .1M'+(b-2.7)+' '+(y-.9)+'q2.7 3.1 5.4 -.1',k,1.7));
        }
        function nose(x,y,s) {
            return T('translate('+x+' '+y+') scale('+s+')',F('M-4 -.3C-4 -2.9 3.5 -3.2 4 -.8Q4 1.6 .2 2.9Q-3.7 2 -4 -.3','#2b2021')+E(-1,-.95,1.37,.6,'#fff'));
        }
        function grin(x,y,w) {
            return T('translate('+x+' '+y+') scale('+w+')',
                G('py-mouth',path('M-5.5 -1Q-1 2 5.9 -1Q4.8 5 -.5 5Q-4.5 4.8 -5.5 -1','#702e29',.8)+
                path('M-2 3.1Q1 .9 4 2Q4.7 7 1.5 7.3Q-1.4 7 -2 3.1','#ff8e9b',.75,'#aa4a4e')+L('M1.1 2.8l.3 1.9','#d8586b',.6))+
                L('M-6.4 -2.1Q-.8 2.2 6.4 -1.7','#482525',1.21));
        }
        function collar(c,tag) {
            return path('M36.8 35Q46 41.6 58.9 39L58.7 43.1Q45.6 46.9 36 39Z',c,1.23)+
                L('M39.2 38.6Q42 40.6 46.4 41.2','#ffffff99',.84)+
                (tag||path('M48.3 42.8Q51.2 41.6 54 43L53.6 46.3L51.2 47.7L48.5 46.2Z','#ffd15a',.85,'#914e16')+E(50.3,44,1,.58,white));
        }
        function curl(c,inner,outline) {
            return path('M22.1 40.5C10.8 47 1.6 39.8 3.2 30.9C4.4 23 14.1 21.2 18.4 26.8C22.2 32 17.3 38 12.4 35.1Q10 33.4 11.4 31.2Q9 33.1 11.8 35.5Q16 38 21 33.4Z',c,1.35,outline)+
                F('M5 29.1Q10.3 21.6 16.7 26Q10 25.2 8.6 30Q6 37.6 16 40Q2.2 39 5 29.1',inner);
        }
        function ruff(c) {
            return path('M38 30Q32 34 31.5 39L34.3 38.1Q31 42 35.3 47L35.7 44.6Q38.3 49.6 44 52.1L43.1 49.6Q47.8 52.8 51.9 52.5L50.7 50.2Q55.9 50.6 57.4 45.1L55.8 45.8L57.6 39Z',c,1.09);
        }
        function waveBack(c,hi) {
            return path('M34.4 41.5C38 34.7 48.2 40.5 54 38.3Q59 37 62 31Q66 37.7 61.1 42.4L63.6 42Q61 47.9 53.4 48.8L55.2 50.2Q42 52 34.4 44',c,1.25)+
                F('M42 44Q57 47 62.4 35.3Q62.4 41 56 44.1L59.9 44.1Q54 48.5 46 47Z',hi);
        }
        var style = '<style>'+
        '.py-rear,.py-front,.py-paws,.py-soil,.ra-rear .py-side,.ra-sleep .py-mouth,.ra-sleep .py-moving{display:none}'+
        '.ra-rear .py-rear,.ra-sleep .py-paws{display:inline}'+
        '.py-hip,.py-neck,.py-backtail,.py-chest,.py-fringe,.py-heavy,.py-long,.py-side .py-tail{transform-box:view-box;transform-origin:38px 38px}'+
        '.py-neck{transform-origin:38px 31px}.py-backtail{transform-origin:38px 40px}.py-heavy{transform-origin:38px 53px}'+
        '.py-hind,.py-ear,.py-fore,.py-leaf{transform-box:fill-box;transform-origin:50% 8%}'+
        '.py-chest{transform-origin:44px 35px}.py-fringe{transform-origin:50px 17px}'+
        '.ra-special .rk-westie .py-soil{display:inline}.ra-special .rk-westie .ra-head{transform:rotate(16deg)}'+
        '.py-seated{display:none}.ra-special .rk-shiba .py-seated{display:inline}.ra-special .rk-shiba .py-hocks{display:none}.ra-special .rk-shiba .py-heavy{transform:translateY(1px)}'+
        '.ra-special .rk-bernese .py-heavy{transform:translateY(4.2px)}.ra-special .rk-bernese .py-paws{display:inline}.ra-special .rk-bernese .py-legs{display:none}'+
        '.ra-special .rk-bernese .ra-head{transform:rotate(19deg) translateY(2px)}.ra-special .rk-bernese .py-mouth{display:none}'+
        '.ra-special .rk-sheltie .ra-head{transform:rotate(-13deg)}'+
        '@media(prefers-reduced-motion:no-preference){'+
        '.ra-rear .py-hip{animation:py-shift var(--py-speed) ease-in-out infinite}.ra-rear .py-neck{animation:py-counter var(--py-speed) ease-in-out infinite}'+
        '.ra-rear .py-hind{animation:py-step var(--py-speed) ease-in-out infinite}.ra-rear .py-hind.py-right{animation-delay:calc(var(--py-speed)*-.5)}'+
        '.ra-rear .py-backtail{animation:py-sweep var(--py-speed) ease-in-out infinite}'+
        '.ra-walk .py-ear,.ra-walk .py-fringe{animation:py-flop .36s ease-in-out infinite}.ra-run .py-ear,.ra-run .py-fringe{animation:py-flop .2s ease-in-out infinite}'+
        '.ra-rear .py-ear{animation:py-flop calc(var(--py-speed)*.5) ease-in-out infinite}'+
        '.ra-special .rk-samoyed .py-side{animation:py-spin 1.6s steps(1) infinite}.ra-special .rk-samoyed .py-front,.ra-special .rk-samoyed .py-rear{display:inline}'+
        '.ra-special .rk-samoyed .py-front{animation:py-front 1.6s steps(1) infinite}.ra-special .rk-samoyed .py-rear{animation:py-rear 1.6s steps(1) infinite}'+
        '.ra-special .rk-samoyed .ra-all{animation:py-hop .4s ease-in-out infinite}'+
        '.ra-special .rk-shiba .ra-head{animation:py-snub 2.4s ease-in-out infinite}'+
        '.ra-special .rk-westie .py-fore{animation:py-dig .42s ease-in-out infinite}.ra-special .rk-westie .py-fore.py-right{animation-delay:-.21s}'+
        '.ra-special .rk-westie .py-soil{animation:py-soil .42s ease-out infinite}.ra-special .rk-westie .ra-body{animation:ra-bob .21s ease-in-out infinite alternate}'+
        '.ra-special .rk-bernese .ra-body{animation:ra-breathe 3s ease-in-out infinite}.ra-special .rk-bernese .ra-eo{animation:ra-blink 3.4s infinite}'+
        '.ra-special .rk-sheltie .py-chest,.ra-special .rk-sheltie .py-ear{animation:py-breeze 1.1s ease-in-out infinite}.ra-special .rk-sheltie .ra-tail{animation:ra-wag .78s ease-in-out infinite}'+
        '.ra-special .rk-bobtail .ra-all{animation:py-hop .65s ease-in-out infinite}.ra-special .rk-bobtail .py-fringe{animation:py-fluff .65s ease-in-out infinite}.ra-special .rk-bobtail .py-ear{animation:py-flop .65s ease-in-out infinite}'+
        '@keyframes py-shift{0%,100%{transform:translateX(-1.4px) rotate(-4deg)}25%,75%{transform:translateY(-1.1px)}50%{transform:translateX(1.4px) rotate(4deg)}}'+
        '@keyframes py-counter{0%,100%{transform:rotate(3deg)}25%,75%{transform:translateY(-1.4px)}50%{transform:rotate(-3deg)}}'+
        '@keyframes py-step{0%,22%,78%,100%{transform:none}50%{transform:translateY(-3.3px) rotate(9deg)}}'+
        '@keyframes py-sweep{0%,100%{transform:rotate(var(--py-tail1))}50%{transform:rotate(var(--py-tail2))}}'+
        '@keyframes py-flop{0%,100%{transform:rotate(-3deg)}55%{transform:rotate(10deg)}}'+
        '@keyframes py-hop{0%,100%{transform:translateY(0)}50%{transform:translateY(-4.5px)}}'+
        '@keyframes py-spin{0%,100%{opacity:1;transform:none}25%,75%{opacity:0}50%{opacity:1;transform:translateX(76px) scaleX(-1)}}'+
        '@keyframes py-front{0%,50%,100%{opacity:0}25%{opacity:1}}@keyframes py-rear{0%,100%{opacity:0}75%{opacity:1}}'+
        '@keyframes py-snub{0%,18%,100%{transform:rotate(-3deg)}32%,76%{transform:rotate(-14deg)}}'+
        '@keyframes py-dig{0%,100%{transform:translate(2px,-2px) rotate(-39deg)}40%{transform:translate(2px,1px) rotate(-18deg)}73%{transform:translate(-2px,1px) rotate(40deg)}}'+
        '@keyframes py-soil{0%{transform:translate(6px,0);opacity:0}25%{opacity:1}60%{transform:translate(-4px,-6px)}100%{transform:translate(-10px,1px);opacity:0}}'+
        '@keyframes py-breeze{0%,100%{transform:rotate(3deg)}45%{transform:rotate(20deg) skewX(-6deg)}70%{transform:rotate(9deg)}}'+
        '@keyframes py-fluff{0%,100%{transform:translateY(0)}57%{transform:translateY(-3.5px) rotate(-4deg)}80%{transform:translateY(1.1px)}}'+
        '}</style>';
        function animal(id,o) {
            var legs=G('py-hocks',leg(30,44,56,6.4,o.far,o.socks,1.3,'ra-leg-b')+leg(22.6,44,57,7.2,o.paw,o.socks,1.3,'ra-leg-a'))+
                G('py-fore py-right',leg(50,44,56,6.3,o.far,o.socks,1.3,'ra-leg-a'))+G('py-fore',leg(42,44,57,7.1,o.paw,o.socks,1.3,'ra-leg-b'));
            var foot=P('M25.1 44H32.7V53C32.7 58.5 25.1 58.5 25.1 53Z',o.paw)+F('M25.8 52Q28.9 51 32 52V53C32 57.4 25.8 57.4 25.8 53Z',o.socks);
            var backs=G('py-hind',foot)+T('translate(76 0) scale(-1 1)',G('py-hind py-right',foot));
            var rest=G('py-paws',P('M44 47H58C63 47 63 52.3 58 52.3H44',o.far)+P('M38.3 47Q42 49 50 48C55.7 48 55.7 53.1 50 53.1H42Q38 53.1 37.7 50.7',o.socks));
            return {vb:'0 0 76 62',vars:'--ho:35% 86%;--to:'+(o.root||'88% 78%')+';--bob:1.55px;--jump:7px;--sit:5px;--eat:28deg;--eatd:1.2s;--nod:15deg;--py-speed:'+o.speed+'ms;--py-tail1:'+(o.a||-16)+'deg;--py-tail2:'+(o.b||14)+'deg',
                defs:o.defs+style,shadow:'<ellipse class="ra-shadow" cx="37" cy="57" rx="22" ry="3.2" fill="rgba(51,54,23,.25)"/>',
                legs:G('py-side',G('py-legs',legs)),
                body:G('py-side',G('py-heavy',G('ra-tail',o.tail)+o.body+(o.seated||'')+G('py-chest',o.bib||'')+rest+G('ra-head',o.head))+(o.soil||'')+fx(71,3,.9))+
                    G('py-rear',G('py-neck',o.backHead)+backs+G('py-hip',o.rump+G('py-backtail',o.backTail)))+
                    (o.front?G('py-front',backs+o.front):'')};
        }
        function coat(id){return 'url(#'+id+'coat)';}
        function rump(c) {return P('M38 31.5C50 31.5 55 37.3 54.7 44.2Q54 54 38 51Q22 54 21.3 44.2C21 37.3 26 31.5 38 31.5Z',c);}
        function torso(c) {return P('M16.8 42.2Q17.4 30.3 31 31.2L44 29.2Q57.2 31 55 44.4Q54 51.6 44 51.7L27 51.7Q16.5 51 16.8 42.2Z',c);}
        function band(c){return path('M23.8 29Q38 32 52.2 29L52 33.6Q38 36.4 24 33.6Z',c,1.13)+path('M35.9 30.7H40.1V34.6H35.9Z','#ffd15b',.73,'#a66425');}
        function puff(x,y,rx,ry,n,c,r) {
            var a=-Math.PI/2,step=2*Math.PI/n;
            function pt(u,d) {return (x+(rx+d)*Math.cos(u)).toFixed(2)+' '+(y+(ry+d)*Math.sin(u)).toFixed(2);}
            var d='M'+pt(a,0);
            for(var i=0;i<n;i++,a+=step)d+='Q'+pt(a+step*.5,r+(i%3)*.45)+' '+pt(a+step,0);
            return P(d+'Z',c);
        }

        DRAW.samoyed=function(id) {
            var c=coat(id),shade='#dce5f4',sky='#61bad4';
            var ears=P('M37.1 23Q33 6 36.5 5.3Q41.3 5.6 47.3 15L61 15Q66.6 4.5 69.3 5.9Q72.4 11.1 67.7 24Z',white)+
                F('M38 17.3L37.6 9.1L44.1 15.7L41.6 15.4L41.8 17.6Z M63.2 16.1L68.1 9.5L67.6 18Z',pink);
            var round=puff(53.4,26.1,17,13.9,15,c,2.45);
            var smile=F('M44 25.8Q46.1 19.9 51 23.9Q48.7 28.6 44 25.8M59 23.6Q63 19.1 65.4 24.3Q62 27.8 59 23.6','#352429')+E(48.3,23.8,.87,.8,'white')+E(62.7,23,.76,.71,'white');
            var earBack=mirror(P('M22 23Q18.8 7 21.4 5.3Q24.6 4.8 32.7 16Z',c)+L('M22.5 9.4L24 15.8','#d0d7ed',1.2));
            return animal(id,{speed:800,defs:lg(id+'coat','#fffefb','#e8effa'),paw:c,far:shade,socks:white,
                tail:P('M20 40C-1 45 -1 23 10.2 21Q18 18 23.2 25L20.6 24.8Q25.6 28 22.1 34Q21 30.7 16 30Q12 30 12.4 33Q15.2 36 22 33Z',c)+
                    F('M8 25C2 35 14 41 19 38Q10 37 10 31Q10 26.5 16 25L12.5 24.5L13 23Q10.5 23 8 25',shade),
                body:puff(35,41.7,18.9,9.9,14,c,2.5)+F('M20 44Q25 49 38 47L37 50Q24 51 20 44',shade),
                bib:puff(44,40.5,12.9,11,12,white,2.1),
                head:collar(sky)+ears+round+F('M37 29Q41 38 54 37Q63 40 69 32Q65 41 49 40Q40 39 37 29',shade)+
                    gaze(47.8,62,24.4,1,1,ink,smile)+
                    blush([[43.6,29.1,3,1.6],[66.5,27.4,2.45,1.4]])+E(58.8,32.1,10.1,6.6,'#fffefa')+
                    L('M49.6 30.8Q52 35 59.3 34.3Q64 34 66.7 30.6',ink,1.2)+grin(58.3,34.3,1.02)+nose(60.4,28.2,1.12),
                backHead:earBack+puff(38,24,16.9,12.5,14,c,2.6)+band(sky),
                rump:puff(38,41.7,16.5,9.7,13,c,2.4),
                backTail:P('M35 43Q44 45 46 36Q47 30 38 30Q31 30 31 35L33 33.8Q32 38 36 39Q27 40 27 33C27 22 45 18 51.6 29Q58 39 47.4 46L49.6 46.2Q42 50 35 45Z',white)+
                    F('M30 34Q29 24 41 25Q32 26.6 30 34M49.4 29Q54 41 39.2 45.6Q49 40 49.4 29',shade),
                front:puff(38,41,14,10,12,c,2.4)+band(sky)+earBack+puff(38,25.8,17,13.6,14,c,2.45)+L('M27 26Q30 21.3 33 26M43 26Q46 21.3 49 26',ink,1.8)+
                    blush([[25,30,2.8,1.5],[51,30,2.8,1.5]])+nose(38,28.9,1.04)+grin(38,34,1)});
        };
        DRAW.shiba=function(id){
            var c=coat(id),sand='#ffeecf',red='#c84234';
            var face=P('M37 26Q34.9 9.2 38.6 6.7Q41.5 5.6 48.2 14.2Q53.5 12.6 59.3 14Q65.6 6.2 68.1 7.5Q70.5 8.6 68.7 23.4L71.4 31Q71.8 39.8 55.3 41.3Q39.6 41.1 34.9 32.2Z',c)+
                F('M39.3 20.1Q37.5 15 39.2 10.5L45 16.3Z M62.3 15.5L66.8 11.2L66.4 19.3Z','#974728')+
                F('M40 18L39.9 12.9L43.5 16.1Z M64 15.7L66.2 13.4L65.7 17.6Z','#ffae84')+
                F('M35.7 31.4Q42 34 51.6 29.9Q56.7 27.6 62.8 29.1L70.5 29.7Q72.3 38.4 56 40.6Q41 40.5 35.7 31.4',sand)+
                F('M44.4 21.3Q46 17.3 50 20.1Q48.6 22.5 44.4 21.3M59.2 20Q62.3 16.9 64.1 20.5Q60.9 21.6 59.2 20',milk);
            var sleepy=F('M42.7 23.7Q47.5 23.5 51.4 26.5Q45 29.6 42.7 23.7M58.9 25.5Q62 22.2 65.7 22.8Q63.6 28.2 58.9 25.5','#3a2018')+E(48.1,25.6,.69,.62,white)+E(62.9,24.6,.61,.6,white);
            return animal(id,{speed:760,defs:lg(id+'coat','#f4a043','#cf6227'),paw:c,far:'#c15e2c',socks:sand,a:-9,b:10,
              tail:curl(c,sand),body:torso(c)+F('M22 46Q30 49 36 43L46 39L51 48Q42 53 25 50Z',sand),
              seated:G('py-seated',path('M18 40Q14 43 15.8 51Q17 56 22 56H32Q35 53 29 51Q33 45 27.5 42',c,1.35)+P('M23.5 56Q22 51 26 51H33C38 51 38 56 34 56Z',sand)),
              bib:P('M39.7 33Q33.9 38 37 45L37.7 44Q40.3 52 50.4 51.2L49.7 49.6L55.2 46.6L56.4 40Z',sand),
              head:collar(red,E(51.3,44.2,2.6,2.6,'#ffd449')+L('M49.9 44H52.5M51.2 44.2V46','#9c5520',.73))+
                face+gaze(47.7,62.3,25.2,1,1,ink,sleepy)+blush([[43.1,30.1,2.6,1.35],[66.6,28.2,2,1]])+
                E(60,33,9,6,sand)+nose(64,29.6,.97)+L('M54 34Q58.7 38.3 65 33.8',ink,1.13)+G('py-mouth',F('M58 35.6Q61 39.7 63.2 35Z','#af4630')),
              backHead:P('M22.3 24Q20.1 7.7 23 6.8Q25.4 6.2 32 14Q38 12.5 44 14Q50.6 6.2 53 6.8Q55.9 7.7 53.7 24Q57.4 34.7 38 35Q18.6 34.7 22.3 24Z',c)+
                mirror(F('M23.5 9.5L28.8 14.9L24.1 17.4Z','#a44925')+F('M22.9 27Q31 28.8 38 31V34L26 33Z',sand))+band(red),
              rump:rump(c)+mirror(F('M38 49Q31 52 25.8 48.7C22 42.1 31.5 39.1 38 45Z',sand)),
              backTail:move(21,5,curl(c,sand))});
        };
        DRAW.westie=function(id) {
            var c=coat(id),f='#e4e0d1',berry='#ca4550';
            var whisk=P('M38 22Q35 13.2 37.9 7.6L45.1 15L48.4 12L49 13L53 10.1L53.3 12.4L57 10.7L59.7 14.2L66.8 6.9Q69 12 67.1 21L70.8 24L69.3 24.4L72.5 29L70.4 29.1Q73.2 33.7 69 38.1L68.3 36.8L63.3 41.2L63 39.7L57 42.5L56 41.4L49 42.8L49.9 41L42.2 40L42.7 38.5Q38.3 38.6 34.1 35.4L36.2 34.3L32 30.7L34.7 30.7L32.8 26.9L36 27L34.6 24Z',c);
            var tartan=path('M37 36L59 39L52 48.8Q43 46 37 40Z',berry,1.2)+L('M40 40L52 46M43.7 39.4L54 44.1M49 40L45.5 42.2M53.5 41L49.2 44.5','#ffbc8c',.8);
            return animal(id,{speed:640,defs:lg(id+'coat','#fff','#f2eee3'),paw:c,far:'#d3cfc3',socks:white,
              tail:P('M23 40C12 40 10 30 11.3 20.7Q13.3 17.4 15.2 23.8L17.6 26.1L16.6 27.2L22 34.5Z',c),
              body:P('M16.1 39Q18 32 25 32L26.9 30.8L28 32.2L39.1 30.8Q55 30 55 44L51 51L48 49.9L43 52.7L41.3 51L33 52.5L31 50.5L24.6 52.7L24.3 51.1L18.8 52.3L19 50.6L15 49L16 47L14.5 43L16.6 43Z',c)+
                F('M17.6 44L22.8 47.4L22 45.6L31 49.7L26.6 48.9L21 50Z',f),
              head:tartan+whisk+F('M38.4 11.3L42.5 16.1L38.5 18.4Z M62.6 15L66 10.7L66 18.1Z',pink)+
                F('M35.9 26.8L42.7 24.5L40.7 27L47 26L42 29.7L36.3 29.2Z M46 20.3L52 15.8L51 18L57 16L54.8 21L53 19.2L50 21.1Z',f)+
                gaze(48,62.6,24.6,.89,1.02)+blush([[42.5,30.2,3,1.45],[66.6,28.9,2,1.3]])+
                F('M42.5 34.2L53 29.3L61 30.4L69.8 33L67.4 33.5L68.9 35.4L64 34.3L63 37.9L53 38.8L48.9 36.7L49.4 35Z','#e1dbcb')+
                F('M44 33.7Q55.8 26 60 29.2L69.6 32.8L66.6 33L67.4 34.6L63.2 33.7Q60.1 36.1 56 33.7L47.4 35.2L49.8 33Z',white)+
                grin(58.6,34.7,.8)+nose(59.4,29.6,1.18),
              backHead:P('M22.8 20L22.4 7.7L30 14.1L32.9 11.7L34 13L39 10L39.6 12.1L43.8 11.3L46.7 14.8L53.8 7.6L53 20L57.2 23.1L55.9 24.1L58 28L55.1 28L56.4 31.8L51.1 31L49 35H26L23.8 31.6L19.7 32.5L20.6 28.5L17.5 27.1L20.5 24L18.7 23.3Z',c)+
                mirror(F('M22 26L28 27L27 25L34 28L32.4 28.1L38 30.1L24 30Z',f))+band(berry),
              rump:P('M24 35Q37 31.2 52 35L55 42L53.5 42L55 49L51 48L50 51L45 50L42 52L38 51L32 52L29 50L25 51L24 49L21 50L22.2 42L20.6 42Z',c),
              backTail:path('M34.3 43C33 39.2 35.6 23.4 38.3 22.3Q41 23 41.6 41.2L40.1 43.9',white,1.25),
              soil:move(8,2,G('py-soil',E(35,56,2.1,1.5,'#84482c')+E(39,53,1.3,1.2,'#b87440')+E(31,54.3,1,1,'#905637')+E(37,51.1,.9,.88,'#9c6030')))});
        };

        DRAW.bernese=function(id) {
            var c=coat(id),rust='#c56d39',w='#fff9eb',leather='#974733';
            var ear=P('M60.1 15Q66.6 10.5 70.1 18.3Q74.6 26 70.7 33Q68.9 35 66.6 31Z',c);
            var near=G('py-ear',path('M45.6 15.5Q38.2 11.7 33.5 20.8Q29.4 26.8 32.1 34.5Q34.5 38.3 38.7 35L41.1 32L41.5 33.4Q45.1 29.8 44.8 20.1',c,1.33,'#31252a')+L('M34.1 27Q34.8 20.2 39.4 18.2','#646071',1.28));
            var blaze=F('M51.8 12.4Q56 12 58.6 13Q55.9 21 59 27.4L67 29L69.3 34Q63 41.9 49.2 39.2L42 35.7L48.8 33.4Q54.7 28.4 51.8 12.4',w);
            var face=P('M37.2 25.3Q37.5 12.4 51.8 11.5Q65.1 10.7 67.9 21L69.9 33Q67.5 43 50 40.8L42 40L42.8 38.7Q34 38.2 35.3 29.4Z',c)+
                F('M37.9 28Q44.1 26.2 51.9 30L53 34L43.3 37.1L37.2 35.3Z M62 28L68.1 25L69 33L63.7 33Z',rust)+blaze+
                F('M44.6 20.1Q46.2 15.6 50.7 18.6Q49.1 21.4 44.6 20.1M59.3 18.4Q63.3 15.7 64.9 19.5Q61.7 21 59.3 18.4','#f0a456')+
                E(48,25.3,3.6,3.86,'#955732')+E(62,24.6,3.15,3.7,'#955732')+
                gaze(48.2,62.1,25.4,.94,1,'#ffdeb2')+blush([[44,30.6,2.4,1.35],[66.1,29.5,1.6,.9]])+
                E(58.8,33.6,10.8,6.9,w)+L('M66.7 29.3C74 29.8 72.5 39.6 62 40.7',ink,1.2)+
                grin(59.4,35,.93)+nose(63.1,29.9,1.18)+near;
            var backEar=pairEar();
            function pairEar(){return mirror(G('py-ear',P('M26.7 15.2Q19 12.6 15 20.2C12.1 26.6 13.2 35.9 18.7 35Q25.2 34 25.5 23.8L26.7 24.5Z',c)+L('M16.4 25.7Q17.5 19 21.5 18.1','#656477',1.15)));}
            return animal(id,{speed:1040,defs:lg(id+'coat','#454352','#242333'),paw:rust,far:'#994421',socks:w,
              tail:P('M22 38Q14 37 6.6 44L3.3 43.4Q2.4 49.7 9.2 50.3Q17.4 51.8 23.4 43Z',c)+F('M4 44.4L8.9 44Q7.8 47.5 12.4 49.7Q4 50.6 4 44.4',w),
              body:P('M14.1 41Q13 29 29 29.8L47 29.3Q58 31 56.1 44.4Q55.6 53.6 38.7 52.2L28 51.7L28.5 52.9Q18.1 51.8 15.5 47.5L14 48.4Z',c)+
                F('M15.2 43.5Q20.4 40 26.5 45L25 45.4L29 50.1Q17 50.3 15.2 43.5',rust)+L('M19 34.2Q24 31.3 31.7 32.3','#5d5a6d',1.06),
              bib:ruff(w),head:collar(leather,path('M48.9 42.5H54.2V46.8H48.9Z','#e2b561',.8,'#8b561f'))+ear+face,
              backHead:P('M20.8 23C20 7.6 56 6.6 55.2 23L53.7 33.7H22.3Z',c)+F('M34 28Q38 29.5 43 26L42.7 28L50 32H29Z',w)+band(leather)+backEar,
              rump:rump(c)+mirror(F('M22.1 44Q26.4 40.8 32 44L31 44.8L37 49.9Q24 54.3 22.1 44',rust)),
              backTail:path('M34 39.7Q38.3 36 42 40Q44 47 39.5 52.3L40 53.4Q33.5 57.7 27.9 53.8Q33.8 51.5 34 39.7',c,1.2)+F('M34 50.1L38 52Q36.7 55.6 29.8 53.8L33 52.3Z',w),a:-38,b:31});
        };
        DRAW.sheltie=function(id){
            var c=coat(id),rus='#b05a2a',w='#fffaf0',sable='#503033',coral='#a64568';
            var hair=P('M36.3 17Q40.2 11.1 48.8 12.8L47.4 10.6L52.2 11.5L51 9.6Q56.3 9.7 58.3 13Q68.8 14.8 67.6 25.9L72.4 30.2Q73.7 34.6 66 38.4L61.1 40.8L60.5 39L52 42.1L48 40.8L45 42.8L43.6 40.3Q37.3 40.1 32.2 36.1L35.6 36.3L30.4 31L33.3 31.3L30.9 25.8L33.6 26.1Z',c);
            var mask=F('M38 17Q41.8 13 48.2 13.6L47 14.7L51 14.1L53.8 20.5L52.9 24Q44.8 16.1 38.1 25.7L39.5 22L36 24Z M58 15Q64.8 14.6 66.8 22.2L63.9 20.3L63.8 22L59 20.2Z',sable);
            var snow=F('M51.7 10.6L55.4 12Q54.8 21.8 60.1 26.3Q64 30.8 72 30.5Q73.2 35 65 37.8L60.6 39.7L60 38.3L52 41.2L48.5 39.6L45.1 41.4L44.3 39.4L37.2 37.6L40 36.5L35.6 33.1Q43.6 35.9 51.6 30.1Q56 26 51.7 10.6',w);
            var sear=G('py-ear',path('M46.1 17Q42 7 35.5 6.1Q31 7 32.4 14.7L34.8 12.8Q34.9 19.6 39.9 22L39.2 19.6L43.8 21.1',sable,1.19)+
                F('M35.8 11.5Q38.2 9.9 42.7 17L39.7 15.5L40 18.6Q36 16.3 35.8 11.5','#e29a65')+L('M33.4 13.7L36 10.1L39.3 10.9','#36242a',1.13));
            return animal(id,{speed:760,defs:lg(id+'coat','#eb9e42','#b7612c'),paw:c,far:'#c88d5c',socks:w,
              tail:P('M25 37C15 36 11 29.4 3.3 30.6Q7.5 33.4 4.6 38L3.7 36.4Q1.7 43.6 10.6 44.6L9.4 46Q16.8 47 24 41.2Z',rus)+
                F('M5.2 31.5Q12.8 32.6 14.7 36L11.5 35.6L14 39.6L10.6 38.4L11 42Q6.7 43 4.5 39.7Q7.2 36.6 5.2 31.5',w),
              body:torso(c)+F('M19 36Q24 30 34 32.2L36 40.9L32 38.1L33 40L28 37L27.6 38.7L24.1 36Z',sable)+F('M24 49L32 47L29.6 46.6L35 43L48 50L36 51Z',milk),
              bib:P('M38 25Q31 28 27.3 35L30 34.6L25 41L29 40L26.5 45.4L31.9 43.6L30 48.5L36.6 46.2L35 49L41.1 48.9L42.1 52.2L46 50.4L49 53L50.1 50L54.2 50.4L53.6 47.5L58 47.5L56.9 42.7Z',w)+
                F('M36 36L30.6 41.6L34.9 40.6L33 44.3L37.5 42L42 46L39 38Z','#ece1d7'),
              head:collar(coral)+P('M57 16Q62 4 66 5.8Q69 7.3 67.6 13.8L65.7 12.4L64.1 19Z',sable)+hair+mask+snow+sear+
                gaze(47.5,61.4,25,.9,.91)+blush([[42,29.5,2.7,1.21],[65.1,28,1.65,.89]])+
                F('M54 31L61 28L71 29.3Q74 34 65 37L56 37Z',w)+grin(61.7,34.5,.84)+nose(69.3,29.5,.91),
              backHead:P('M23.8 22Q24 12 33.3 12.4L31 10.6L37 11.7L37.9 9.4L42.5 12.6Q50.1 12.8 52.2 22L57 27L54 27L58 32L51 32.4L53 34H23L25 32L18 32.3L22 27L19 26.9Z',c)+
                mirror(move(-12,-.4,sear))+F('M23 23L30 26L29 24L36 26L40 24L44 26L50 24L49 26L55 25.8L51 29.5L53 31H23L25 29Z',w)+band(coral),
              rump:rump(c)+path('M22 41L20.3 38L24.3 38.4L22 36L28 35L27 33.3L38 32L49 33.3L48 35L54 36L51.7 38.4L55.7 38L54 41L48 39L49 40.8L41 38L38 39L29 38L27 40.8L28 39Z',w,1),
              backTail:waveBack(rus,milk)+F('M61.6 33.5Q64 39 59 43L61.3 42.9L55.1 47.4L54.8 44.2L51 43.8L53 41L49.2 40L54 38.7Q59.6 38 61.6 33.5',w)});
        };
        DRAW.bobtail=function(id){
            var c=coat(id),gray='#8c95aa',w='#fffefa',slate='#657084',bow='#d95167';
            var ear=G('py-ear',puff(38,27.5,6.4,9.3,9,gray,1.55));
            var fringe=G('py-fringe',path('M36.6 23Q32.8 16.6 40 15.5Q39.2 10.4 46.4 11.9Q49 6.3 55 10Q61.3 7.5 63.2 13Q70.3 12.9 69.2 20.1Q73 25.2 66.9 26.9Q64.7 28.4 62.9 24.1Q60.2 30.5 55.1 26.4L54.7 23.7Q51.8 30.1 47 27.2L46.6 24.5Q40.3 30.8 36.6 23Z',w,1.14)+
                F('M39.8 19.8Q39.9 25.3 45 22.2Q41 27.1 39.8 19.8M49.5 21.6Q49 26.8 53.6 23.6Q49.4 29.6 49.5 21.6M56.5 22Q57 26.9 61.5 24.1Q57.3 29.2 56.5 22','#dae2ed')+
                F('M59 10Q64 9.8 63.2 13.6Q68.4 13.2 68.7 18.1Q61 21.3 59 10',gray));
            var ribbon=path('M49.8 42.9Q40 36.8 42.7 44L42.1 48Q45 50 50 46L55.7 48.4Q58.1 45.9 57.1 40.4Q54.8 39.7 49.8 42.9Z',bow,1.12)+E(50,44.1,2.1,2.3,'#ffaf91');
            return animal(id,{speed:920,defs:lg(id+'coat','#fcfcff','#e1e5f2'),paw:c,far:'#adb3c1',socks:w,
              tail:puff(16.1,37.2,6.4,5.1,9,c,1.4),root:'80% 58%',
              body:puff(32.7,40.6,18.8,10.7,13,gray,3.36)+F('M16.1 43Q20 48 24 46Q28 49 39 47L40 50L30 51Q18 53 16.1 43',slate)+
                F('M21 36Q23.2 30.8 29 33Q32 30 37 33L35 35Q29 34.3 25.8 37Z','#bac1d3'),
              bib:puff(44.4,40.5,12.6,11.2,12,c,2.4),
              head:ribbon+puff(66,25.6,5.6,8.8,9,gray,1.5)+puff(53,26.2,16.3,14.7,13,c,2.79)+ear+
                E(50,26.3,2.1,2.2,ink)+E(62.1,25.9,1.96,2,ink)+E(50.6,25.5,.7,.7,w)+E(62.7,25.2,.6,.6,w)+
                E(57.3,33,11.2,7.5,w)+fringe+blush([[44,32.1,2.75,1.6],[66.1,30.7,1.93,1.2]])+grin(57.7,35.8,.89)+nose(60.6,30.4,1.19),
              backHead:puff(38,22.7,15.8,12.4,12,w,3.3)+mirror(move(-16,-1.4,ear))+
                F('M40.2 12.5Q49 10.4 50 17.6Q45.2 20.6 40.2 12.5',gray)+F('M28.3 23Q32 28.5 36.3 24Q41 29 46 23Q44 31 36.5 26.6Q30 30.2 28.3 23','#e3e6ef')+band(bow),
              rump:puff(38,41.2,17.3,10.5,12,gray,2.86)+mirror(F('M21.1 41.3Q23 47.5 29 45.8Q31 48.9 38 47.4V51Q33 53.3 28 50Q22.5 50.5 21.1 41.3',slate)),
              backTail:puff(38,39,6.6,5.8,8,w,1.65),a:-22,b:20});
        };

    })();

    // 放在 DRAW.shepherd、DRAW.collie 之後。沿用外層的 ra-rear，保留原本的六個動作。
    (function () {
        var css = '<style>' +
            '.hd-back,.ra-rear .hd-normal{display:none}.ra-rear .hd-back{display:inline}' +
            '.rk-shepherd .hd-back{--hd-cycle:.96s;--hd-rise:-1.1px;--hd-swing:1.05px;--hd-roll:2.7deg;--hd-step:-2.8px}' +
            '.rk-collie .hd-back{--hd-cycle:.72s;--hd-rise:-1.85px;--hd-swing:1.6px;--hd-roll:4.3deg;--hd-step:-3.4px}' +
            '.hd-back .hd-rump{transform-box:view-box;transform-origin:38px 38px}' +
            '.hd-back .hd-neck{transform-origin:38px 31px}.hd-back .hd-fold{transform-origin:27px 17px}' +
            '.hd-back .hd-foot{transform-box:fill-box;transform-origin:50% 15%}' +
            '.hd-back .hd-flag{transform-origin:38px 39px}.hd-back .hd-knot{transform-origin:28px 32px}' +
            '@media(prefers-reduced-motion:no-preference){' +
            '.ra-rear .hd-neck{animation:hd-nod var(--hd-cycle) ease-in-out infinite}' +
            '.ra-rear .hd-rump{animation:hd-shift var(--hd-cycle) ease-in-out infinite}' +
            '.ra-rear .hd-foot{animation:hd-stride var(--hd-cycle) ease-in-out infinite}' +
            '.ra-rear .hd-back .hd-right{animation-delay:calc(var(--hd-cycle) * -.5)}' +
            '.ra-rear .hd-sweep{animation:hd-low .96s ease-in-out infinite}' +
            '.ra-rear .hd-brush{animation:hd-high .72s ease-in-out infinite}' +
            '.ra-rear .hd-fold{animation:hd-flick .36s ease-in-out infinite}' +
            '.ra-rear .hd-knot{animation:hd-scarf .36s ease-in-out infinite}}' +
            '@keyframes hd-nod{0%,100%{transform:rotate(2.5deg)}25%,75%{transform:translateY(var(--hd-rise))}50%{transform:rotate(-2.5deg)}}' +
            '@keyframes hd-shift{0%,100%{transform:translateX(calc(-1 * var(--hd-swing))) rotate(calc(-1 * var(--hd-roll)))}25%,75%{transform:translateY(var(--hd-rise))}50%{transform:translateX(var(--hd-swing)) rotate(var(--hd-roll))}}' +
            '@keyframes hd-stride{0%,24%,76%,100%{transform:none}50%{transform:translateY(var(--hd-step)) rotate(8deg)}}' +
            '@keyframes hd-low{0%,100%{transform:rotate(33deg)}50%{transform:rotate(-38deg)}}' +
            '@keyframes hd-high{0%,100%{transform:rotate(-28deg)}50%{transform:rotate(15deg)}}' +
            '@keyframes hd-flick{0%,100%{transform:rotate(-4deg)}55%{transform:rotate(8deg)}}' +
            '@keyframes hd-scarf{0%,100%{transform:rotate(8deg)}50%{transform:rotate(-9deg)}}' +
            '</style>';
        function build(id, isCollie) {
            var ink = isCollie ? '#403237' : OL;
            var black = 'url(#' + id + (isCollie ? 'fur' : 'back') + ')';
            var warm = 'url(#' + id + 'tan)', white = '#fffdf3';
            function p(d, c, sw, line) {
                return '<path d="' + d + '" fill="' + c + '"' + (sw ? ' stroke="' + (line || ink) + '" stroke-linecap="round" stroke-linejoin="round" stroke-width="' + sw + '"' : '') + '/>';
            }
            function pair(paths) { return paths + '<g transform="translate(76 0) scale(-1 1)">' + paths + '</g>'; }
            function feet(w, upper, toe) {
                var foot = p('M' + (29 - w) + ' 43H' + (29 + w) + 'V53C' + (29 + w) + ' 58.4 ' + (29 - w) + ' 58.4 ' + (29 - w) + ' 53Z', upper,1.35) +
                    p('M' + (29.7 - w) + ' 52.1Q29 50.7 ' + (28.3 + w) + ' 52.1V53C' + (28.3 + w) + ' 57.4 ' + (29.7 - w) + ' 57.4 ' + (29.7 - w) + ' 53Z',toe);
                return '<g class="hd-foot">' + foot + '</g><g transform="translate(76 0) scale(-1 1)"><g class="hd-foot hd-right">' + foot + '</g></g>';
            }
            var neck, rump, tail;
            if (!isCollie) {
                neck = p('M23.1 26Q22.3 22.4 24.4 18.6C21.8 12.5 21.6 4.1 23.6 3.6C25.2 3.1 31.3 9.7 32.7 12.8Q38 11.7 43.3 12.8C44.7 9.7 50.8 3.1 52.4 3.6C54.4 4.1 54.2 12.5 51.6 18.6Q53.7 22.4 52.9 26L56.6 29.3L53.4 30L55.8 32.3Q51.5 36.6 38 36.7Q24.5 36.6 20.2 32.3L22.6 30L19.4 29.3Z',black,1.4) +
                    pair(p('M24.3 6.6Q26.5 8.4 29.5 12.7Q27 13.1 25 15.5Q24.1 11.3 24.3 6.6','#665459') +
                         p('M23.2 28.1Q25.7 27.1 27.6 23.4Q28 26 32 29.4L30.9 27.1Q34.5 30.3 38 31.6V35Q27.9 35 22.7 32L25.7 31.5L24 30.2L26.6 30.4Z',warm)) +
                    p('M30 16.3Q37.8 12.3 46 16.3Q37.5 15.1 30 16.3','#706064') +
                    p('M24 31.4Q38 35.6 52 31.4L51.3 35.6Q38 39.5 24.7 35.6Z','#e34c49',1.15) +
                    p('M27.1 33.1L33.3 34.2','none',.76,'#ff9480') +
                    p('M35.7 33.7H40.3V37.8H35.7Z','#ffcb43',.74,'#8a521c');
                rump = p('M38 35.3C47.9 35.2 53.6 37 53.4 44.2Q52.9 53.4 44.3 52Q38 51 31.7 52Q23.1 53.4 22.6 44.2C22.4 37 28.1 35.2 38 35.3Z',warm,1.38) +
                    p('M23.7 42.5C24.5 37 31 34.7 38 35C45 34.7 51.5 37 52.3 42.5Q46.8 39.9 43.4 44.7L44.1 42.7Q41.4 46 38 46.8Q34.6 46 31.9 42.7L32.6 44.7Q29.2 39.9 23.7 42.5',black) +
                    pair(p('M25 46Q26.1 51.3 31.8 50.7L30.5 49.1L32.7 49.8Q28.2 45.8 25 46','#ffd086'));
                tail = '<g class="hd-flag hd-sweep">' +
                    p('M34.1 39.5Q38 36.6 41.7 39.9C44 43.2 43.4 48 41 50L42.1 49.9Q39.7 54 34.6 54.8C37.6 48.4 32.5 44 34.1 39.5Z',black,1.1) +
                    p('M35.3 41.7Q36.3 45.1 39 46.5L38.8 45.2Q40.9 48.9 36.6 52.3Q37.2 49.6 35.3 41.7','#e99748') +
                    p('M35.5 40.5Q37.7 39.2 40.8 41.1','none',.81,'#786467') + '</g>';
            } else {
                neck = p('M23.4 25.5Q23.1 13 34.1 12.6L32.6 10.7L38.5 12L39.9 10.3L43 12.7C46 11 51.6 5.5 53.7 7.4Q57.7 10.9 54.2 19L53.1 17.6Q54.6 22 53.4 25.1L57.6 29.3L54.4 29.5L56.6 32.2Q51 37 38 37.2Q24 37 19.7 32.1L22 29.9L18.4 29.7Z',black,1.36) +
                    p('M47.2 14.8Q51 10.3 53 10Q54.1 12.8 52.7 16.5L50.9 14L50.1 15.3Z','#777784') +
                    p('M33.6 11.8Q37 15.7 36.4 20.6L37.3 19.7Q37.5 22.6 34.9 25.4Q27.4 27.1 22.1 29.1L25.1 29.7L21.5 32Q28 35.6 38 36.5Q48 35.6 54.7 32.1L51 29.4L54.5 29.1Q47.4 25.5 41.9 25.4Q39.1 23.1 40.2 18.8L41.1 20Q40 15.7 42 13L40.1 11L38.5 13.1Z',white) +
                    '<g class="hd-fold">' + p('M31.5 15.5C27.9 10.2 21.4 6.7 18.9 9.3Q15 13.6 16.3 22.1Q21.8 21.4 25.6 17.7L26.9 20.3',black,1.32) +
                    p('M18.4 17.7Q19.3 7 27 13.3L22.8 12.9Z','#666b80') + '</g>' +
                    p('M23 30.3Q38 27.2 53 30.3L52 34.4Q38 31.4 24 34.4Z','#299b91',1.16) +
                    p('M27 31Q33 29.4 45 30.2','none',.81,'#a2efdc') +
                    '<g class="hd-knot">' + p('M27 30Q19 28 15.5 33L21 33.6L17.8 38.1Q24.9 37.6 28.5 33.6Z','#46baa9',1.13) +
                    p('M24.3 31Q26.3 28.6 29.3 30.1L30.1 33.6Q28.1 35 25.5 34Z','#5ccfb9',1.02) + '</g>';
                rump = p('M38 32.5Q52 32.5 53.8 40.5L56 43.7L54.1 43.4Q55.1 48 50.5 50.9L50.8 49.3Q46.7 53.3 38 51.5Q29.3 53.3 25.2 49.3L25.5 50.9Q20.9 48 21.9 43.4L20 43.7L22.2 40.5Q24 32.5 38 32.5Z',black,1.36) +
                    p('M26 37.9Q33 32 46.8 35.9L42 36.2L43.5 37.2Q36 35.3 26 37.9','#626678') +
                    p('M23 45.7L25.5 46.3L24.7 43.7Q28 46 31.5 45L30.7 44.2Q34.7 44 38 47Q41.3 44 45.3 44.2L44.5 45Q48 46 51.3 43.7L50.5 46.3L53 45.7Q50.3 49.4 45.8 50.9L46.6 49.4Q41.2 51.8 38 50.5Q34.8 51.8 29.4 49.4L30.2 50.9Q25.7 49.6 23 45.7Z',white);
                tail = '<g class="hd-flag hd-brush">' +
                    p('M35 39.4C38.8 36.1 45.6 40.7 50.9 40.8Q55.1 41.5 60.7 35.1L61.2 37.8L63.5 35.1Q66.1 43 57.4 47L59.7 47.4C49.7 53.2 40.5 49 35.4 44.2Z',black,1.26) +
                    p('M50.2 41.5Q54.5 42.1 60.2 36.9L60.4 39.8L63.1 36.9Q64.2 43.4 54.1 47.5L56.9 47.9Q53.8 49.3 51.3 49L53.3 46.5L50 46.6L52.1 44.3Z',white) +
                    p('M38.5 40.5Q42.5 40 47 42.9','none',1,'#74778a') + '</g>';
            }
            return '<g class="hd-back"><g class="hd-neck">' + neck + '</g>' +
                feet(isCollie ? 3.7 : 3.6, isCollie ? '#d9dce2' : '#e3924a', isCollie ? white : '#ffcf88') +
                '<g class="hd-rump">' + rump + tail + '</g></g>';
        }
        ['shepherd','collie'].forEach(function (kind) {
            var side = DRAW[kind];
            DRAW[kind] = function (id) {
                var d = side(id);
                d.defs += css;
                d.legs = '<g class="hd-normal">' + d.legs + '</g>';
                d.body = '<g class="hd-normal">' + d.body + '</g>' + build(id, kind === 'collie');
                return d;
            };
        });
    })();

    // 狗的外觀到這裡。哪些代號是狗、哪些有招牌動作、背面一輪幾毫秒（進狗屋那段用）
    var DOG_LOOKS = ['dog', 'shepherd', 'collie', 'corgi', 'golden', 'samoyed', 'shiba', 'westie', 'bernese', 'sheltie', 'bobtail'];
    var DOG_NAMES = { dog: '垂耳狗', shepherd: '德國牧羊犬', collie: '邊境牧羊犬', corgi: '柯基', golden: '黃金獵犬', samoyed: '薩摩耶', shiba: '柴犬', westie: '西高地白梗', bernese: '伯恩山犬', sheltie: '喜樂蒂', bobtail: '古代牧羊犬' };
    var DOG_SPECIAL = { samoyed: 3200, shiba: 4800, westie: 2500, bernese: 6000, sheltie: 3300, bobtail: 2600 };
    var DOG_REAR = { shepherd: 960, collie: 720, corgi: 800, golden: 880, samoyed: 800, shiba: 760, westie: 640, bernese: 1040, sheltie: 760, bobtail: 920 };

    function svg(opts) {
        opts = opts || {};
        ensureCss(opts.doc);
        var id = 'ra' + (++uid) + '_';
        var kind = DRAW[opts.kind] ? opts.kind : 'chicken';
        var d = DRAW[kind](id);
        return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + d.vb + '" class="ra-animal rk-' + kind + '" style="' + d.vars + '" aria-hidden="true">' +
            '<defs>' + d.defs + '</defs>' + d.shadow + '<g class="ra-all">' + d.legs + '<g class="ra-body">' + d.body + '</g></g></svg>';
    }

    // ── 產出：雞蛋／羊毛／牛奶。上等的多一顆金色小星星、顏色暖一點 ──
    function sparkle(x, y, r) {
        return '<path d="M' + x + ' ' + (y - r) + 'Q' + x + ' ' + y + ' ' + (x + r) + ' ' + y + 'Q' + x + ' ' + y + ' ' + x + ' ' + (y + r) +
            'Q' + x + ' ' + y + ' ' + (x - r) + ' ' + y + 'Q' + x + ' ' + y + ' ' + x + ' ' + (y - r) + 'Z" fill="#ffd54a" stroke="#c9921a" stroke-width=".6"/>';
    }
    var PRODUCT = {
        egg: function (id, good) {
            return grad(id + 'e', good ? '#fff6dc' : '#ffffff', good ? '#f0d49a' : '#e6ddcf') +
                '<ellipse cx="32" cy="58" rx="13" ry="3" fill="rgba(40,50,25,.25)"/>' +
                '<path d="M32 18C43 18 48 36 46 46C44 55 38 58 32 58C26 58 20 55 18 46C16 36 21 18 32 18Z" fill="url(#' + id + 'e)" stroke="' + (good ? '#c9a45c' : '#bfb4a2') + '" stroke-width="1.6"/>' +
                '<ellipse cx="26" cy="32" rx="3.5" ry="6" transform="rotate(-18 26 32)" fill="#fff" opacity=".8"/>';
        },
        // 羊毛團：跟羊身上同一種棉花糖畫法（邊幾乎平滑、一塊高光），不再是一堆小圓泡泡
        wool: function (id, good) {
            var d = cloudPath(32, 43, 17, 12, 12, 1, 4);
            return grad(id + 'w', '#ffffff', good ? '#f3e6c4' : '#e8dfcb') +
                '<ellipse cx="33" cy="58" rx="18" ry="3" fill="rgba(40,50,25,.25)"/>' +
                '<path d="' + d + '" fill="url(#' + id + 'w)" stroke="' + (good ? '#d9c79c' : '#d6ccb8') + '" stroke-width="1.2"/>' +
                '<ellipse cx="27" cy="37" rx="7.5" ry="3.4" transform="rotate(-10 27 37)" fill="#fff" opacity=".7"/>';
        },
        milk: function (id, good) {
            return '<ellipse cx="32" cy="59" rx="12" ry="2.8" fill="rgba(40,50,25,.25)"/>' +
                '<path d="M26 16H38V22C38 24 44 28 44 34V54C44 57 42 58 40 58H24C22 58 20 57 20 54V34C20 28 26 24 26 22Z" fill="#dff1fb" stroke="#7fa6bd" stroke-width="1.4" opacity=".95"/>' +
                '<path d="M21.5 36H42.5V54C42.5 56 41 56.6 40 56.6H24C23 56.6 21.5 56 21.5 54Z" fill="#fffdf6"/>' +
                '<rect x="25" y="10" width="14" height="7" rx="2" fill="' + (good ? '#e8b53a' : '#5a9bd4') + '" stroke="' + (good ? '#a8761a' : '#2f6a9e') + '" stroke-width="1"/>' +
                '<path d="M25 30v20" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".85"/>';
        },
        // 蜂蜜（10-11 蜂箱）：玻璃罐裝琥珀色的蜜，布蓋綁繩、罐口流下一滴、標籤上一格蜂巢
        honey: function (id, good) {
            return '<ellipse cx="32" cy="59" rx="14" ry="3" fill="rgba(40,50,25,.25)"/>' +
                '<path d="M19 26C19 23 21 22 23 22H41C43 22 45 23 45 26V53C45 56 43 57 41 57H23C21 57 19 56 19 53Z" fill="#fbe7b4" stroke="#b07a2a" stroke-width="1.5"/>' +
                '<path d="M20.5 31H43.5V53C43.5 55 42.4 55.6 41 55.6H23C21.6 55.6 20.5 55 20.5 53Z" fill="' + (good ? '#f5a623' : '#eda733') + '"/>' +
                '<path d="M20.5 31H43.5V35C36 37 28 33 20.5 36Z" fill="#f7c35a" opacity=".8"/>' +
                '<path d="M23.5 34v17" stroke="#fff6dc" stroke-width="2.4" stroke-linecap="round" opacity=".8"/>' +
                '<path d="M17 21C17 16 22 14 32 14S47 16 47 21C47 23 45 24 43 24H21C19 24 17 23 17 21Z" fill="#e8d2a6" stroke="#a87a44" stroke-width="1.3"/>' +
                '<path d="M19 22.5C24 25 40 25 45 22.5" stroke="#b0783a" stroke-width="1.8" fill="none" stroke-linecap="round"/>' +
                '<path d="M40 24C40 27 41.5 28 41.5 30C41.5 31.5 40 32 39.2 31C38.6 30 39 28 40 24Z" fill="#eda733" stroke="#b07a2a" stroke-width=".8"/>' +
                '<rect x="26" y="39" width="12" height="10" rx="2.2" fill="#fffaf0" stroke="#b07a2a" stroke-width="1"/>' +
                '<path d="M32 41.2L34.3 42.5V45.1L32 46.4L29.7 45.1V42.5Z" fill="#eda733" stroke="#a8761a" stroke-width=".8"/>';
        }
    };
    // 蜜蜂（蜂箱旁邊飛來飛去的那幾隻）：圓滾滾黃身體兩條黑紋、兩片透明翅膀
    function beeSvg() {
        return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 20" class="ra-bee" aria-hidden="true">' +
            '<ellipse cx="9" cy="6" rx="5" ry="4" fill="rgba(235,248,255,.85)" stroke="#7fa6bd" stroke-width=".8"/>' +
            '<ellipse cx="14" cy="5.5" rx="4" ry="3.4" fill="rgba(235,248,255,.85)" stroke="#7fa6bd" stroke-width=".8"/>' +
            '<ellipse cx="12" cy="12.5" rx="7.5" ry="5.5" fill="#f6c443" stroke="#4a3418" stroke-width="1.3"/>' +
            '<path d="M10 7.6Q8.6 12.5 10 17.4M14 7.4Q15.4 12.5 14 17.6" stroke="#3a2a14" stroke-width="2.2" fill="none"/>' +
            '<circle cx="18.2" cy="11.4" r="1.1" fill="#3a2a14"/></svg>';
    }
    function productSvg(product, quality) {
        var id = 'rp' + (++uid) + '_';
        var good = quality === 'good';
        var body = (PRODUCT[product] || PRODUCT.egg)(id, good);
        var defs = '';
        body = body.replace(/<radialGradient[\s\S]*?<\/radialGradient>/g, function (m) { defs += m; return ''; });
        return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" class="ra-product" aria-hidden="true"><defs>' + defs + '</defs>' +
            body + (good ? sparkle(48, 16, 7) + sparkle(14, 26, 4) : '') + '</svg>';
    }

    // ── 地上的雜物：雜草一叢、糞便一坨（圓滾滾的，不要畫得噁心）──
    var LITTER = {
        weed: function () {
            var blades = [[-22, 22], [-10, 26], [2, 28], [14, 25], [26, 21], [-30, 16], [34, 15]].map(function (b, i) {
                return '<path d="M32 54Q' + (32 + b[0] * 0.3) + ' ' + (54 - b[1] * 0.6) + ' ' + (32 + b[0] * 0.55) + ' ' + (54 - b[1]) + '" stroke="' + (i % 2 ? '#4f8a2e' : '#6aa83a') + '" stroke-width="3.2" fill="none" stroke-linecap="round"/>';
            }).join('');
            return '<ellipse cx="32" cy="55" rx="16" ry="3.2" fill="rgba(40,50,25,.25)"/>' + blades +
                '<circle cx="24" cy="30" r="2.6" fill="#fff4b0"/><circle cx="24" cy="30" r="1.1" fill="#e8b53a"/>' +
                '<circle cx="42" cy="34" r="2.2" fill="#fff"/><circle cx="42" cy="34" r=".9" fill="#e8b53a"/>';
        },
        poop: function () {
            return '<ellipse cx="32" cy="55" rx="15" ry="3.2" fill="rgba(40,50,25,.25)"/>' +
                '<path d="M17 52C15 46 21 43 25 44C23 39 28 35 32 37C31 32 35 29 38 31C42 33 41 38 39 40C44 40 47 45 45 49C49 50 48 55 43 55H21C18 55 17 54 17 52Z" fill="#8a5a36" stroke="#5e3b20" stroke-width="1.4" stroke-linejoin="round"/>' +
                '<path d="M24 47q8 3 16 -1M28 41q5 2 9 -1" stroke="#6e4527" stroke-width="1.3" fill="none" stroke-linecap="round"/>' +
                '<ellipse cx="29" cy="45" rx="2.4" ry="1.2" fill="#b07a4e" opacity=".8"/>' +
                '<path d="M40 22q2 -3 4 0M22 26q2 -3 4 0" stroke="#7a8a5a" stroke-width="1.2" fill="none" stroke-linecap="round" opacity=".7"/>';
        }
    };
    function litterSvg(kind) {
        return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" class="ra-litter ra-litter-' + kind + '" aria-hidden="true">' +
            (LITTER[kind] || LITTER.weed)() + '</svg>';
    }

    // ── 飼料槽裡的乾草 ─────────────────────────────
    // 疊在阿洛那張空飼料槽（ranch_obj_trough_v1.png，768×768）正上方，座標就是那張圖的像素。
    // amount 0～1：0＝空槽；少＝槽底散幾撮；多＝堆高，蓋過後面那片槽壁、冒出槽口一點。
    // 草只畫在槽口裡面（clipPath），不會蓋到前面那片木板。同一個 amount 每次長一樣（固定亂數）。
    var TROUGH = {
        FL: [244, 497], FR: [656, 284],        // 前面那片木板的上緣（草不能超過這條線往下）
        BBL: [138, 437], BBR: [563, 235],      // 後面槽壁跟槽底的交界
        BTL: [122, 405], BTR: [546, 150]       // 後面槽壁上緣再高一點（堆滿時冒出槽口）
    };
    function lerp(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }
    function troughHaySvg(amount) {
        var a = Math.max(0, Math.min(1, Number(amount) || 0));
        var out = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 768 768" class="ra-trough-hay" aria-hidden="true">';
        if (a <= 0) return out + '</svg>';
        var T = TROUGH;
        var seed = 7;
        var rnd = function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
        // 草堆的上緣：從槽底那條往上升到槽口上面
        var h = .12 + a * .88;
        var L = lerp(T.BBL, T.BTL, h), R = lerp(T.BBR, T.BTR, h);
        // 只擋前面那片木板與左邊那片端板（離我們近的兩面）；後壁、右端的內側會被草堆蓋住
        var clip = 'M' + [T.FL, T.FR, [T.BTR[0] + 30, T.BTR[1] - 40], [T.BTL[0] + 16, T.BTL[1] - 26]].map(function (p) { return p.join(' '); }).join('L') + 'Z';
        out += '<defs><clipPath id="raTroughClip"><path d="' + clip + '"/></clipPath>' +
            '<linearGradient id="raHayG" gradientUnits="userSpaceOnUse" x1="0" y1="150" x2="0" y2="500"><stop offset="0" stop-color="#efd489"/><stop offset=".55" stop-color="#d4aa55"/><stop offset="1" stop-color="#a87a36"/></linearGradient></defs>' +
            '<g clip-path="url(#raTroughClip)">';
        var P = function (q) { return q[0].toFixed(1) + ' ' + q[1].toFixed(1); };
        // 草堆底色：沒有描邊的一整片，上緣用一小段一小段往上拱的弧，毛毛的
        var topPts = [];
        if (a > .25) {
            var N = 16, d = 'M' + P(T.FL) + 'L' + P(T.FR) + 'L' + P(R);
            for (var i = 1; i <= N; i++) {
                var p0 = lerp(R, L, (i - 1) / N), p1 = lerp(R, L, i / N);
                var lift = (6 + rnd() * 12) * (.5 + a);
                var mid = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2 - lift];
                d += 'Q' + P(mid) + ' ' + P(p1);
                topPts.push(mid);
            }
            out += '<path d="' + d + 'Z" fill="url(#raHayG)"/>';
        }
        // 草絲：三層——底下暗的、中間的、上面亮的；方向大多順著槽子（往右上 27 度），亂一點
        var AX = Math.atan2(T.FR[1] - T.FL[1], T.FR[0] - T.FL[0]);
        function spot(lowOnly) {
            var u = rnd(), v = rnd();
            var f = lerp(T.FL, T.FR, u);
            var t = a <= .25 || lowOnly ? lerp(T.BBL, T.BBR, u) : lerp(L, R, u);
            if (a <= .25) v = .1 + v * .8;
            return [f[0] + (t[0] - f[0]) * v, f[1] + (t[1] - f[1]) * v, v];
        }
        function strand(x, y, ang, len, col, w) {
            var x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
            var bend = (rnd() - .5) * len * .35;
            return '<path d="M' + x.toFixed(1) + ' ' + y.toFixed(1) + 'Q' + ((x + x2) / 2 - Math.sin(ang) * bend).toFixed(1) + ' ' + ((y + y2) / 2 + Math.cos(ang) * bend).toFixed(1) + ' ' + x2.toFixed(1) + ' ' + y2.toFixed(1) +
                '" stroke="' + col + '" stroke-width="' + w.toFixed(1) + '"/>';
        }
        var LAYERS = [
            { n: 30 + a * 150, col: ['#9e6f2e', '#b0823a', '#8f6327'], w: 2.6, len: [18, 38], spread: .9 },
            { n: 20 + a * 220, col: ['#d1a54f', '#dcb35e', '#c7963f'], w: 2.3, len: [20, 44], spread: .8 },
            { n: 10 + a * 150, col: ['#f3dc96', '#fbecbc', '#ead08a'], w: 2, len: [16, 36], spread: .7, high: true }
        ];
        var strands = '';
        LAYERS.forEach(function (Ly) {
            for (var k = 0; k < Math.round(Ly.n); k++) {
                var s0 = spot();
                if (Ly.high && s0[2] < .35 && a > .25) s0 = spot();   // 亮的多落在上面
                var ang = AX + (rnd() - .5) * Math.PI * Ly.spread;
                strands += strand(s0[0], s0[1], ang, Ly.len[0] + rnd() * (Ly.len[1] - Ly.len[0]), Ly.col[Math.floor(rnd() * Ly.col.length)], Ly.w + rnd() * .8);
            }
        });
        // 上緣亂翹的草：從草堆頂往上戳
        topPts.forEach(function (q) {
            for (var j = 0; j < 3; j++) {
                var ang2 = -Math.PI / 2 + (rnd() - .5) * 1.8;
                strands += strand(q[0] + (rnd() - .5) * 20, q[1] + 4, ang2, 12 + rnd() * 18, ['#e6c46a', '#f3dc96', '#d1a54f'][j], 1.9);
            }
        });
        out += '<g fill="none" stroke-linecap="round">' + strands + '</g>';
        // 靠前緣一條陰影，看起來草是塞在槽裡
        out += '<path d="M' + P(T.FL) + 'L' + P(T.FR) + '" stroke="rgba(92,58,24,.4)" stroke-width="9"/>';
        return out + '</g></svg>';
    }

    // ── 狗屋：紅屋頂、木牆、拱門、門牌一個腳印，門口右邊一個飯碗（bowl＝今天裝過了，裡面有飼料）──
    // 腳底在 viewBox 的 y 88（92%）。夜裡狗睡在門口、貓睡在屋頂（位置在 farm_ranch.js）
    function doghouseSvg(opts) {
        opts = opts || {};
        var id = 'rh' + (++uid) + '_', sw = 1.6;
        var kib = opts.bowl ? [[92.6, 80.4], [96, 79.6], [99.6, 80.2], [97.8, 81.6], [94.4, 81.8], [101.4, 81.4]].map(function (k) {
            return '<circle cx="' + k[0] + '" cy="' + k[1] + '" r="1.6" fill="#c7854c" stroke="#7a4a28" stroke-width=".6"/>';
        }).join('') : '';
        return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 110 96" class="ra-doghouse" aria-hidden="true"><defs>' +
            lg(id + 'w', '#f7d6a0', '#dca566') + lg(id + 'r', '#f27667', '#d6463d') + lg(id + 'b', '#ff8173', '#d9443c') + '</defs>' +
            '<ellipse cx="54" cy="88.4" rx="47" ry="5.4" fill="rgba(52,64,24,.26)"/>' +
            '<rect x="17" y="44" width="66" height="44.4" rx="4" fill="url(#' + id + 'w)"' + o(sw) + '/>' +
            '<path d="M18.5 66H81.5M18.5 77.5H81.5" stroke="#c48a4e" stroke-width="1.2" opacity=".75"/>' +
            '<path d="M29 54.5v11.5M71 54.5v11.5M33 66.5v11M67 66.5v11M27 78v10M73 78v10" stroke="#c48a4e" stroke-width="1" opacity=".55"/>' +
            '<path d="M38 88.4V74Q38 64 50 64Q62 64 62 74V88.4Z" fill="#4b3024"' + o(sw) + '/>' +
            '<path d="M41.6 87V74.4Q41.6 67.6 50 67.6" stroke="#6e4838" stroke-width="2" fill="none" stroke-linecap="round" opacity=".7"/>' +
            '<rect x="42.5" y="55.6" width="15" height="6.8" rx="2.2" fill="#fff6e4"' + o(sw * .8) + '/>' +
            '<g fill="#c48a4e"><ellipse cx="50" cy="60.2" rx="1.9" ry="1.4"/><circle cx="47.8" cy="58.2" r=".8"/><circle cx="49.3" cy="57.4" r=".8"/><circle cx="50.7" cy="57.4" r=".8"/><circle cx="52.2" cy="58.2" r=".8"/></g>' +
            '<path d="M5.6 49L50 12.6L94.4 49Q96 53.6 91.4 54.2H8.6Q4 53.6 5.6 49Z" fill="url(#' + id + 'r)"' + o(sw) + '/>' +
            '<path d="M20.5 42.4H79.5M32.5 32.6H67.5M43 24H57" stroke="#bd3a32" stroke-width="1.2" opacity=".55" stroke-linecap="round"/>' +
            '<path d="M16 46.4L50 18.6" stroke="#fff" stroke-width="2.2" opacity=".35" stroke-linecap="round"/>' +
            '<circle cx="50" cy="13" r="3.1" fill="#ffd257"' + o(sw * .8) + '/>' +
            '<path d="M87 81.6H107L104.2 88.6Q103.6 90.2 102 90.2H92Q90.4 90.2 89.8 88.6Z" fill="url(#' + id + 'b)"' + o(sw) + '/>' +
            '<ellipse cx="97" cy="81.6" rx="10" ry="2.6" fill="' + (opts.bowl ? '#a5673a' : '#7d3a33') + '"' + o(sw * .8) + '/>' + kib +
            '<path d="M93 86h8" stroke="#fff" stroke-width="1.2" opacity=".5" stroke-linecap="round"/>' +
            '</svg>';
    }

    // ── 野狼來過、叼走了雞：一撮雞毛＋一串腳印往圍欄去（那一天才擺）──
    function wolfSignSvg() {
        var feather = function (x, y, r, s) {
            return '<g transform="translate(' + x + ' ' + y + ') rotate(' + r + ') scale(' + s + ')">' +
                '<path d="M-7 0C-3 -3.2 4 -3.4 8 0C4 3.2 -3 3 -7 0Z" fill="#fffdf8" stroke="#cfc4b4" stroke-width=".8"/>' +
                '<path d="M-8.5 .4L7 0" stroke="#d9cfc0" stroke-width=".7" stroke-linecap="round"/></g>';
        };
        var paw = function (x, y, r) {
            return '<g transform="translate(' + x + ' ' + y + ') rotate(' + r + ')" fill="rgba(92,70,48,.5)">' +
                '<ellipse cx="0" cy="1.6" rx="2.4" ry="1.9"/><ellipse cx="-2.6" cy="-1.6" rx=".9" ry="1.2"/><ellipse cx="-.9" cy="-2.7" rx=".9" ry="1.2"/>' +
                '<ellipse cx=".9" cy="-2.7" rx=".9" ry="1.2"/><ellipse cx="2.6" cy="-1.6" rx=".9" ry="1.2"/></g>';
        };
        return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 40" class="ra-wolfsign" aria-hidden="true">' +
            paw(38, 30, 70) + paw(50, 24, 64) + paw(62, 19, 70) + paw(73, 13, 64) +
            feather(12, 26, -20, 1) + feather(22, 31, 25, .85) + feather(17, 34, 160, .7) + feather(28, 25, -60, .75) + feather(8, 32, 100, .6) +
            '</svg>';
    }

    root.FarmAnimalDraw = { dogLooks: DOG_LOOKS.filter(function (k) { return !!DRAW[k]; }), dogNames: DOG_NAMES, dogSpecial: DOG_SPECIAL, dogRear: DOG_REAR, svg: svg, productSvg: productSvg, beeSvg: beeSvg, litterSvg: litterSvg, troughHaySvg: troughHaySvg, doghouseSvg: doghouseSvg, wolfSignSvg: wolfSignSvg, KINDS: ['chicken', 'chick', 'sheep', 'cow', 'cat', 'dog'] };
})(typeof window !== 'undefined' ? window : this);
