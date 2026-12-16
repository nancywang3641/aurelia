// 序章與手環共用同一套投影及方塊材質。
(function () {
    'use strict';
    const doc = (window.parent || window).document || document;
    // 三階方塊以正交投影畫三個獨立轉層。從底層往上疊，轉到一半會露出黑色內面。
    function drawCube(cv, spin = 0, top = 0, bottom = 0, pitch = .45) {
        const g = cv.getContext('2d'), size = cv.width, unit = size / 5.4;
        const up = Math.cos(pitch), depth = Math.sin(pitch);
        g.resetTransform();
        g.clearRect(0, 0, size, size);
        // 每面以一格為單位，中心嵌笑貓章，外圈是發光方鍵與電路刻線。
        function tile(x, y, row, face) {
            const logo = row === 1 && x === 1;
            const code = (row * 3 + x + face * 2) % 5;
            const lime = code === 0 || code === 3;
            const dark = logo || code === 1;
            const c = lime ? '#baff24' : '#1effac';
            g.save();
            g.translate(x, y);
            const fill = g.createLinearGradient(.2, .07, .68, .94);
            fill.addColorStop(0, dark ? '#164345' : lime ? '#ebff8c' : '#9dffcd');
            fill.addColorStop(.26, dark ? '#10212f' : c);
            fill.addColorStop(1, dark ? '#050a15' : lime ? '#40b525' : '#008878');
            g.beginPath(); g.roundRect(.078, .078, .844, .844, .135);
            g.fillStyle = fill; g.fill();
            g.strokeStyle = logo ? '#d4ff82' : c; g.lineWidth = .042; g.stroke();
            if (logo) {
                g.fillStyle = '#b5ff22';
                g.fill(new Path2D('M.16 .18 L.4 .34 L.28 .37 Z M.84 .18 L.6 .34 L.72 .37 Z M.17 .42 Q.35 .4 .435 .535 Q.24 .56 .17 .42 M.83 .42 Q.65 .4 .565 .535 Q.76 .56 .83 .42'));
                g.fillStyle = '#e1ffa9';
                g.fill(new Path2D('M.16 .575 Q.5 .781 .84 .575 Q.52 1.04 .16 .575'));
            } else {
                g.strokeStyle = dark ? c : '#09373396'; g.lineWidth = .041;
                g.beginPath(); g.moveTo(.2, .7); g.lineTo(.2, .49); g.lineTo(.48, .21); g.lineTo(.68, .21); g.stroke();
                g.fillStyle = dark ? c : '#efffeb'; g.fillRect(.6, .6, .16, .16);
            }
            g.restore();
        }
        for (let row = 2; row >= 0; row--) {
            const a = .55 + spin + [top, 0, bottom][row], c = Math.cos(a), s = Math.sin(a);
            const corners = [[-1.5, 1.5], [1.5, 1.5], [1.5, -1.5], [-1.5, -1.5]].map(([x, z]) =>
                [x * c - z * s, (row - 1.5) * up + (x * s + z * c) * depth]);
            function plane(i, dx, dy, vx, vy, h) {
                const [x, y] = corners[i];
                g.setTransform(unit * dx, unit * dy, unit * vx, unit * vy, size / 2 + unit * x, size / 2 + unit * y);
                g.beginPath(); g.roundRect(0, 0, 3, h, .105);
                g.fillStyle = '#08101b'; g.fill();
                g.lineWidth = .065; g.strokeStyle = '#020812'; g.stroke();
            }
            for (let i = 0; i < 4; i++) {
                const [x, y] = corners[i], [x1, y1] = corners[(i + 1) % 4];
                if (x1 - x < .01) continue;
                plane(i, (x1 - x) / 3, (y1 - y) / 3, 0, up, 1);
                for (let j = 0; j < 3; j++) tile(j, 0, row, i);
                if (y1 < y) { g.fillStyle = 'rgba(5,13,43,.32)'; g.fillRect(0, 0, 3, 1); }
            }
            plane(3, c, s * depth, -s, c * depth, 3);
            if (!row) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) tile(j, i, i, 4);
        }
    }
    function makeCube(n) {
        const cv = doc.createElement('canvas');
        cv.className = 'li-cube';
        cv.width = cv.height = 192;
        cv.style.width = cv.style.height = n.h * .35 + 'px';
        drawCube(cv);
        return cv;
    }
    window.LobbyCube = { drawCube, makeCube };
})();
