// ============================================================
// os_cafe_rare.js — 書咖書櫃的「珍藏本」：每週來一本貴的，買下放在書櫃最上層
// ------------------------------------------------------------
//   LIST               十六本（書名、作者、說明都是編的），排在前面的不代表先來
//   offer(rares, day)  這一週來的是哪一本：照週次輪，跳過已經有的；這週買過了、或全都有了＝null
//   purchase(o, id)    買一本：能不能買、買了各格變成什麼（純函式）
//   hot(rares, day)    那天有沒有剛入藏的那本（入藏起 HOT 天）：常客會為了看它多來，os_cafe.js 的 _evVisit 問這裡
//   look(o)            坐下的常客有沒有走過去看：每人每本最多一次，留一句話（os_cafe_books.js 的 step 叫）
//   cover(b)           燙金封面（行內 SVG，尺寸跟一般封面一樣 180×270）
// 存檔 app_data book_cafe 的 rares：[{ id, day, t, paid, seen:[{ key, who, day, line }] }]，新的在前。
// 這週來哪一本不存：同一週怎麼算都是同一本，沒買就輪到下一本，過一輪會再來。
// 這支只有資料和純函式，不碰存檔、不叫模型、不開計時器；讀寫和畫面在 os_cafe_books.js，要排在它前面。
// ============================================================
(function () {
    'use strict';
    const win = window.parent || window;
    const HOT = 7;             // 入藏起幾天，常客會為了看它多來
    const LOOK = 0.5;          // 這幾天來店坐下的常客，走過去看的機率
    const VISIT = 0.1;         // 這幾天常客來店的機會多多少（跟讀書會包場一樣）

    const LIST = [
        { id: 'rare_tide', title: '潮汐手抄本', cut: ['潮汐', '手抄本'], author: '燈塔看守人', price: 1500, pic: 'tide', bg: '#123a4a', a: '#7fc4c0', note: '看燈塔的人一天抄一頁，抄了三十一年。' },
        { id: 'rare_star', title: '夜航星圖', author: '舵手無名', price: 2400, pic: 'star', bg: '#16204a', a: '#8ea6e0', note: '拿到燈下照，每一頁都會多出幾顆星。' },
        { id: 'rare_clock', title: '鐘錶匠的備忘錄', cut: ['鐘錶匠的', '備忘錄'], author: '銅擺', price: 3800, pic: 'clock', bg: '#4a2a1c', a: '#d59a5e', note: '書背裡藏了一顆機芯，到現在還在走。' },
        { id: 'rare_rain', title: '一百種雨', author: '傘下人', price: 2000, pic: 'rain', bg: '#2d4256', a: '#a9cbe0', note: '紙會跟著濕度變色，下雨天最好看。' },
        { id: 'rare_cake', title: '王后的點心單', cut: ['王后的', '點心單'], author: '宮廷甜點房', price: 3000, pic: 'cake', bg: '#7a2f46', a: '#f3bcc4', note: '封面的糖霜是真的，請不要舔。' },
        { id: 'rare_fern', title: '溫室標本冊', author: '陶瓦盆', price: 3200, pic: 'fern', bg: '#1f4a38', a: '#8fc48c', note: '裡面夾了四十二片葉子，每片都是真的。' },
        { id: 'rare_snow', title: '雪國車票', author: '鐵道邊人', price: 1700, pic: 'snow', bg: '#24506b', a: '#e6f3f8', note: '一頁一張舊車票，剪過的不能再搭。' },
        { id: 'rare_flask', title: '煉金術士的廚房', cut: ['煉金術士的', '廚房'], author: '不具名', price: 5200, pic: 'flask', bg: '#2f2748', a: '#7fd0a8', note: '第七章被撕掉了，據說照著做會爆炸。' },
        { id: 'rare_whale', title: '鯨魚寫的信', author: '海岸郵差', price: 2600, pic: 'whale', bg: '#0f3f52', a: '#8cc9dc', note: '一封信要讀二十分鐘，牠講話很慢。' },
        { id: 'rare_stage', title: '影子劇場全集', cut: ['影子劇場', '全集'], author: '幕後那位', price: 4500, pic: 'stage', bg: '#5c1b26', a: '#c4454f', note: '把書立起來翻開，就是一座小舞台。' },
        { id: 'rare_chess', title: '無字棋譜', author: '過河卒', price: 2200, pic: 'chess', bg: '#26332e', a: '#e9dcc0', note: '整本沒有一個字，下棋的人卻看到流眼淚。' },
        { id: 'rare_globe', title: '世界最後一本百科', cut: ['世界最後', '一本百科'], author: '編輯部全體', price: 6000, pic: 'globe', bg: '#1b1b26', a: '#6fa7a0', note: '重到要兩個人才搬得動，所以沒人借走過。' },
        { id: 'rare_bean', title: '失傳的咖啡地圖', cut: ['失傳的', '咖啡地圖'], author: '駱駝商隊', price: 2800, pic: 'bean', bg: '#3d2417', a: '#b9793f', note: '每個產地都標了座標，還沒有人找到過。' },
        { id: 'rare_cat', title: '貓的王朝', author: '史官三花', price: 3600, pic: 'cat', bg: '#6b3a1d', a: '#f0b268', note: '每一任店貓都在最後一頁蓋過掌印。' },
        { id: 'rare_moon', title: '月光裝訂', author: '夜班裝訂師', price: 4200, pic: 'moon', bg: '#2a2f55', a: '#dfe6f4', note: '整本用銀線縫的，關了燈才看得清楚。' },
        { id: 'rare_hat', title: '末代魔術師筆記', cut: ['末代魔術師', '筆記'], author: '空帽子', price: 4800, pic: 'hat', bg: '#3a1838', a: '#d98bb0', note: '翻到哪一頁，哪一頁就不見了。' },
    ];
    const BY = Object.fromEntries(LIST.map(b => [b.id, b]));

    // 走過去看的常客說的話
    const SAY = [
        '聽說進了一本稀罕的，特地繞過來看。', '我可以摸一下封面嗎？一下就好。', '這本我找了好幾年，原來在你這裡。', '站在那裡看，看到咖啡都涼了。',
        '可以拍照嗎？我不開閃光燈。', '我朋友不信你們有這本，下次帶他來。', '翻頁的時候我都不敢呼吸。', '放這麼高，是怕我借走吧。',
        '比我想的還漂亮，值得跑這一趟。', '這種紙的味道，現在聞不到了。', '我就看看，不借，真的。', '你賣嗎？算了，當我沒問。',
        '上次路過沒看到它，今天補看。', '我洗過手了，可以翻了嗎？', '看到一半有人擠過來，下次早點來。', '書角一點都沒折，你有好好收。',
    ];

    // ── 規則（純函式）──
    const weekOf = (day) => Math.floor((day + 3) / 7);      // 週一起算，跟 os_cafe.js 的 _wk 同一個算法
    const weekEnd = (day) => weekOf(day) * 7 + 3;           // 這週的週日是哪天
    const at = (day, t) => day * 1440 + (t || 0);
    const clean = (rares) => (Array.isArray(rares) ? rares : []).filter(r => r && BY[r.id]);
    function offer(rares, day) {
        const mine = clean(rares), wk = weekOf(day), n = LIST.length;
        if (mine.some(r => weekOf(r.day) === wk)) return null;
        for (let i = 0; i < n; i++) { const b = LIST[(((wk + i) % n) + n) % n]; if (!mine.some(r => r.id === b.id)) return b; }
        return null;
    }
    function purchase(o, id) {
        const mine = clean(o.rares), b = BY[id];
        if (!b) return { ok: false, why: '找不到這本書了' };
        if (mine.some(r => r.id === id)) return { ok: false, why: '這本已經在最上層了' };
        const now = offer(mine, o.now.day);
        if (!now || now.id !== id) return { ok: false, why: '這本這週已經收走了' };
        if (!(o.coins >= b.price)) return { ok: false, why: '還差 ' + Math.round(b.price - (o.coins || 0)).toLocaleString('en-US') + ' 元' };
        return { ok: true, book: b, cost: b.price, rares: [{ id, day: o.now.day, t: o.now.t, paid: b.price, seen: [] }].concat(mine) };
    }
    const hot = (rares, day) => clean(rares).find(r => day >= r.day && day < r.day + HOT) || null;
    const visit = (rares, day) => hot(rares, day) ? VISIT : 0;
    // 一位坐下的常客：要看就回 { rare, line }，並記在那本身上。o = { rares, guest:{ key, name, day, t }, rand, said }
    function look(o) {
        const g = o.guest, r = clean(o.rares).find(x => g.day < x.day + HOT && at(g.day, g.t) >= at(x.day, x.t));
        if (!r) return null;
        const seen = Array.isArray(r.seen) ? r.seen : (r.seen = []);
        if (seen.some(x => x.key === g.key) || o.rand() >= LOOK) return null;
        const left = SAY.filter(s => !seen.some(x => x.line === s) && !(o.said && o.said.has(s))), pool = left.length ? left : SAY;
        const line = pool[Math.min(pool.length - 1, Math.floor(o.rand() * pool.length))];
        seen.unshift({ key: g.key, who: g.name, day: g.day, line });
        return { rare: r, book: BY[r.id], line };
    }
    // 畫面用的一份：書的資料＋入藏的資料
    const shape = (rares) => clean(rares).map(r => Object.assign({}, BY[r.id], { isRare: true, own: true, day: r.day, t: r.t, paid: r.paid, seen: Array.isArray(r.seen) ? r.seen : [] }));

    // ── 封面 ──
    const seq = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
    const spin = (n, d, off) => seq(n, i => '<path transform="rotate(' + ((off || 0) + i * 360 / n) + ')" d="' + d + '"/>');
    // 中間的圖：畫在以 (0,0) 為中心、半徑約 40 的圓裡。g＝燙金、a＝這本的顏色、k＝底色
    const PIC = {
        tide: (g, a, k) => '<path d="M-6-24L-37-34V-14ZM6-24L37-34V-14Z" fill="' + g + '" opacity=".38" stroke="none"/><path d="M-8 16L-5-18H5L8 16Z" fill="#f6ead0"/><path d="M-6.9 6H6.9L7.6 12H-7.6ZM-5.7-7H5.7L6.3-1H-6.3Z" fill="#b2492f" stroke="none"/><path d="M-5-18V-29H5V-18ZM0-36L7-29H-7Z" fill="' + g + '"/>' + seq(3, i => '<path d="M-' + (36 - i * 6) + ' ' + (18 + i * 7) + 'q4.5-6 9 0t9 0 9 0 9 0 9 0' + (i < 1 ? ' 9 0 9 0 9 0' : i < 2 ? ' 9 0 6.6 0' : ' 3 0') + '" stroke="' + a + '" stroke-width="2.2"/>'),
        star: (g, a, k) => '<circle r="36" stroke-dasharray="1.4 4"/><circle r="28"/>' + spin(4, 'M0-22L4.5-4.5 0 0-4.5-4.5Z', 45).replace(/<path/g, '<path fill="' + a + '"') + spin(4, 'M0-36L6-6 0 0Z').replace(/<path/g, '<path fill="' + g + '"') + spin(4, 'M0-36L-6-6 0 0Z').replace(/<path/g, '<path fill="' + k + '"') + '<circle r="3.4" fill="' + g + '"/>',
        clock: (g, a, k) => spin(16, 'M-3.4-31L-2.4-38.5H2.4L3.4-31Z').replace(/<path/g, '<path fill="' + g + '"') + '<circle r="31.5" fill="' + g + '"/><circle r="26" fill="#f8ecd2" stroke="' + k + '"/>' + spin(12, 'M0-24V-20.5').replace(/<path/g, '<path stroke="' + k + '" stroke-width="1.8"') + '<circle cx="8" cy="9" r="6.5" fill="none" stroke="' + a + '" stroke-width="2.6" stroke-dasharray="2.2 1.9"/><path d="M0 0L-9-9.5M0 0L4-19" stroke="' + k + '" stroke-width="2.6"/><circle r="2.8" fill="#a8402f" stroke="none"/>',
        rain: (g, a, k) => '<path d="M0 3V26q0 7.5 7 7.5t7-7" stroke-width="3"/><path d="M-33 5Q-31-26 0-27Q31-26 33 5Q24.700-3 16.500 5Q8.200-3 0 5Q-8.200-3-16.500 5Q-24.700-3-33 5Z" fill="' + a + '"/><path d="M0-27Q-15-14-16.500 5M0-27Q15-14 16.500 5M0-27V-33"/>' + [[-27, -29], [26, -30], [-14, -37], [13, -38], [-30, 18], [-19, 26], [27, 17], [31, 30], [-32, 33]].map(p => '<path transform="translate(' + p + ')" d="M0-4.500Q3.400 0 0 2.400Q-3.400 0 0-4.500Z" fill="' + g + '" stroke="none"/>').join(''),
        cake: (g, a, k) => '<path d="M-31 34H31" stroke-width="2.6"/><path d="M-27 33V18H27V33Z" fill="#fbf0dc"/><path d="M-27 18H27V23Q22 30 18 23.500Q13.500 31 9 23.500Q4.500 30 0 23.500Q-4.500 31-9 23.500Q-13.500 30-18 23.500Q-22 31-27 23Z" fill="' + a + '"/><path d="M-18 17V3H18V17Z" fill="#fbf0dc"/><path d="M-18 3H18V7Q13.500 14 9 8Q4.500 14.500 0 8Q-4.500 14-9 8Q-13.500 14.500-18 7Z" fill="' + a + '"/><path d="M-15 0L-19-22-8.500-13 0-30 8.500-13 19-22 15 0Z" fill="' + g + '"/><path d="M-15-5H15" stroke="' + k + '"/><circle cx="-19" cy="-24" r="2.600" fill="' + g + '"/><circle cx="19" cy="-24" r="2.600" fill="' + g + '"/><circle cy="-32.500" r="3" fill="#c8415a"/>',
        fern: (g, a, k) => '<path d="M-10 38Q-4 6 12-34" stroke-width="2.200"/>' + seq(8, i => { const t = i / 8, x = -8 + 18.500 * t, y = 27 - 57 * t, s = (1 - t * .62) * 1.1; return [-1, 1].map(d => '<path transform="translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ') rotate(' + (18 + d * 62) + ') scale(' + s.toFixed(2) + ')" d="M0 0Q-6.500-13 0-25Q6.500-13 0 0Z" fill="' + (d > 0 ? a : '#5f9c6d') + '"/>').join(''); }) + '<path d="M12-34q1-5 5-6" stroke-width="2"/>',
        snow: (g, a, k) => '<g stroke="' + a + '" stroke-width="2.800">' + spin(6, 'M0 0V-36M0-14L-8-21M0-14L8-21M0-24L-7-31M0-24L7-31') + '</g><g stroke="' + g + '" stroke-width="1.800">' + spin(6, 'M0-9L5-13M0-9L-5-13', 0) + spin(6, 'M0-12L4-19 0-26-4-19Z', 30) + '</g><circle r="4.200" fill="' + g + '"/>',
        flask: (g, a, k) => '<path d="M-6-35H6M-4.500-35V-14Q-24-7-24 11A24 23 0 0 0 24 11Q24-7 4.500-14V-35" fill="#f4eedd" fill-opacity=".17" stroke-width="2.600"/><path d="M-22 7Q-12 1 0 7T22 7Q22 32 0 32Q-22 32-22 7Z" fill="' + a + '" stroke="none"/>' + [[-9, 18, 3.400], [6, 23, 2.600], [11, 13, 2], [-2, 12, 1.700], [1, -4, 2.400], [-3, -20, 1.900]].map(c => '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="' + c[2] + '" fill="#f7f3e2" stroke="none" opacity=".85"/>').join('') + '<path d="M-15 1Q-19 5-19 13" stroke="#fff" stroke-width="2" opacity=".6"/><path d="M-34-18l2.500-6 2.500 6 6 2.500-6 2.500-2.500 6-2.500-6-6-2.500ZM27-26l1.800-4.500 1.800 4.500 4.500 1.800-4.500 1.800-1.800 4.500-1.800-4.500-4.500-1.800Z" fill="' + g + '" stroke="none"/>',
        whale: (g, a, k) => '<path d="M-35 6Q-33-15-9-15Q12-15 20-1Q24 5 29-3Q22-11 27-19Q32-16 34-11Q38-16 43-15Q43-4 35 0Q33 23 7 24Q-32 25-35 6Z" fill="' + a + '"/><path d="M-34 10Q-14 17 4 11Q-2 22 4 24Q-28 24-34 10Z" fill="#f6efdd"/><path d="M-28 15Q-16 20-3 18M-23 19Q-14 22-3 21.500" stroke-width="1"/><circle cx="-21" cy="1" r="2" fill="' + k + '" stroke="none"/><path d="M4 12Q12 14 13 24Q4 22 1 15Z" fill="' + a + '"/><path d="M-10-17V-25M-10-25Q-11-34-19-32M-10-25Q-9-34-1-32" stroke-width="2.200"/><path d="M-36 32q4-4 8 0t8 0 8 0 8 0 8 0 8 0 8 0 8 0 8 0" stroke-width="1.600"/>',
        stage: (g, a, k) => '<path d="M-31 30V-10A31 27 0 0 1 31-10V30Z" fill="#f6d998"/><circle cx="7" cy="-9" r="11" fill="#fff4d2" stroke="none"/><path d="M-9 30Q-10 17-5 9L-7-3-2 2Q3 0 6 4Q10 9 7 13Q12 18 10 30Z" fill="' + k + '" stroke="none"/><path d="M-31 30V-10A31 27 0 0 1-4-36Q-9-4-22 6Q-19 18-20 30Z" fill="' + a + '"/><path d="M31 30V-10A31 27 0 0 0 4-36Q9-4 22 6Q19 18 20 30Z" fill="' + a + '"/><path d="M-27 6Q-28 18-26 30M-13-29Q-16-8-27 4M27 6Q28 18 26 30M13-29Q16-8 27 4" stroke-width="1"/><path d="M-28 5L-18 8M28 5L18 8" stroke-width="2.800"/><path d="M-36 31H36V36H-36Z" fill="' + g + '"/>',
        chess: (g, a, k) => '<path d="M-21 36V30Q-14 27-13 20H13Q14 27 21 30V36Z" fill="' + g + '"/><path d="M-13 20Q-13 7-2-2Q-8-1-14 4Q-18 7-21 3Q-23-1-19-6L-9-20Q-7-26-9-34Q-2-32 2-27Q19-22 18 1Q17 11 13 20Z" fill="' + a + '"/><path d="M4-23Q14-14 12 6M-3-26Q3-22 5-15" stroke="' + k + '" stroke-width="1.600"/><circle cx="-5.500" cy="-14" r="1.900" fill="' + k + '" stroke="none"/><path d="M-19 0L-16-1.500" stroke="' + k + '" stroke-width="1.600"/>',
        globe: (g, a, k) => '<circle r="26" cy="-7" fill="' + a + '"/><path d="M-26-7H26M0-33V19M-22.500-20H22.500M-22.500 6H22.500" stroke-width="1.200"/><ellipse cy="-7" rx="13" ry="26" stroke-width="1.200"/><path d="M-15-21Q-7-29 2-24Q0-16-6-15Q-9-7-15-11ZM5-9Q15-14 20-6Q18 4 10 9Q7 1 5-9ZM-12 3Q-5 2-4 8Q-8 14-11 11Z" fill="' + g + '" stroke="none"/><path d="M-21-32A33 33 0 1 0 21 19" stroke-width="3" transform="rotate(-8 0 -7)"/><path d="M0 26V31M-14 37Q-12 31 0 31T14 37Z" fill="' + g + '" stroke-width="2.600"/>',
        bean: (g, a, k) => '<path d="M-37-24L-13-31 13-23 37-30V24L13 31-13 23-37 30Z" fill="#ecd6a8"/><path d="M-13-31V23M13-23V31" stroke="#a98352" stroke-width="1.200"/><path d="M-30 18Q-26 4-18 6T-6-6T8-13T26-17" stroke="#a8402f" stroke-width="2" stroke-dasharray="3.600 3"/><path d="M22-22L30-13M30-22L22-13" stroke="#a8402f" stroke-width="2.800"/><g transform="translate(5 11) rotate(-32)"><ellipse rx="10" ry="14" fill="' + a + '" stroke="' + k + '"/><path d="M2-13Q-5-5 0 0T-2 13" stroke="' + k + '" stroke-width="2.200"/></g><g transform="translate(-22-13) rotate(38) scale(.55)"><ellipse rx="10" ry="14" fill="' + a + '" stroke="' + k + '" stroke-width="2.400"/><path d="M2-13Q-5-5 0 0T-2 13" stroke="' + k + '" stroke-width="3"/></g>',
        cat: (g, a, k) => '<path d="M-27 9Q-30-9-25-27L-11-17Q0-20 11-17L25-27Q30-9 27 9Q22 30 0 31Q-22 30-27 9Z" fill="' + a + '"/><path d="M-22-19L-14-13Q-19-10-22-5ZM22-19L14-13Q19-10 22-5Z" fill="#c4614f" stroke="none"/><path d="M-11-17Q-6-7-13-1Q-21 0-26-5L-25-12M4-19Q6-10 12-8" fill="none" stroke="' + k + '" stroke-width="2.600"/><path d="M-16 6Q-11 0-6 6M6 6Q11 0 16 6" stroke="' + k + '" stroke-width="2.600"/><path d="M-3 13H3L0 16.500Z" fill="' + k + '" stroke="' + k + '"/><path d="M0 16.500Q-3 22-8 20M0 16.500Q3 22 8 20" stroke="' + k + '" stroke-width="1.800"/><path d="M-20 14L-37 11M-20 18L-36 21M20 14L37 11M20 18L36 21" stroke-width="1.500"/><path d="M-12-19L-15-37-6-29 0-40 6-29 15-37 12-19Q0-23-12-19Z" fill="' + g + '" stroke="' + k + '" stroke-width="1.200"/><circle cy="-27" r="2.200" fill="#a8402f" stroke="none"/>',
        moon: (g, a, k) => '<path d="M9-31A31 31 0 1 0 31 10A25 25 0 0 1 9-31Z" fill="' + a + '"/><path d="M3-24A24.500 24.500 0 1 0 22 14" stroke="' + k + '" stroke-width="1.500" stroke-dasharray="4 3.200"/><path d="M20-24l2.600-7 2.600 7 7 2.600-7 2.600-2.600 7-2.600-7-7-2.600Z" fill="' + g + '" stroke="none"/><path d="M15-1l1.500-4 1.500 4 4 1.500-4 1.500-1.500 4-1.500-4-4-1.500ZM-31-25l1.300-3.500 1.300 3.500 3.500 1.300-3.500 1.300-1.300 3.500-1.300-3.500-3.500-1.300Z" fill="' + g + '" stroke="none"/><path d="M-36 34L18 22" stroke-width="2"/><path d="M18 22Q25 18 23 25Q21 28 18 22" stroke-width="1.600"/>',
        hat: (g, a, k) => '<path d="M-9-8Q-17-35-9-37Q-2-36-3-9M9-8Q17-35 9-37Q2-36 3-9" fill="#f8f0e2"/><path d="M-8-14Q-12-30-9-32Q-6-30-6-14M8-14Q12-30 9-32Q6-30 6-14" fill="' + a + '" stroke="none"/><path d="M-20-6L-17 25Q0 31 17 25L20-6Z" fill="#17131c"/><path d="M-19 9L-18 17Q0 23 18 17L19 9Q0 15-19 9Z" fill="' + a + '"/><ellipse cy="-6" rx="31" ry="7" fill="#17131c"/><ellipse cy="-6" rx="19.500" ry="3.600" fill="' + k + '" stroke="none"/><g transform="translate(28 21) rotate(20)"><rect x="-8" y="-11" width="16" height="22" rx="2" fill="#fbf4e4"/><path d="M0-5Q5-10 5-3Q4 2 0 6Q-4 2-5-3Q-5-10 0-5Z" fill="#b2384a" stroke="none"/></g><path d="M-31 13l1.800-4.800 1.800 4.800 4.800 1.800-4.800 1.800-1.800 4.800-1.800-4.800-4.800-1.800ZM26-27l1.500-4 1.500 4 4 1.500-4 1.500-1.500 4-1.500-4-4-1.500Z" fill="' + g + '" stroke="none"/>',
    };
    const CORNER = '<path d="M0 34V8Q0 0 8 0H34M6 26V13Q6 6 13 6H26M6 26Q14 25 14 17Q14 11 9 12M26 6Q25 14 17 14Q11 14 12 9"/><circle cx="11" cy="11" r="1.900" fill="currentColor" stroke="none"/>';
    let _n = 0;
    function cover(b) {
        const id = 'ocbr' + (++_n), g = 'url(#' + id + ')', lines = b.cut || [b.title], two = lines.length > 1, long = Math.max(...lines.map(s => s.length)), fs = Math.min(two ? 23.5 : 26, 118 / long);
        const corners = [[17, 13, 1, 1], [171, 13, -1, 1], [17, 257, 1, -1], [171, 257, -1, -1]].map(c => '<g transform="translate(' + c[0] + ' ' + c[1] + ') scale(' + c[2] + ' ' + c[3] + ')">' + CORNER + '</g>').join('');
        return '<span class="ocb-cover is-rare"><svg viewBox="0 0 180 270" aria-hidden="true"><defs><linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="20" y1="0" x2="165" y2="270"><stop offset="0" stop-color="#fff0be"/><stop offset=".28" stop-color="#d9a550"/><stop offset=".5" stop-color="#ffeeb4"/><stop offset=".74" stop-color="#c28a38"/><stop offset="1" stop-color="#f6d58c"/></linearGradient>' +
            '<linearGradient id="' + id + 'i" gradientUnits="userSpaceOnUse" x1="-36" y1="-36" x2="36" y2="36"><stop offset="0" stop-color="#ffefba"/><stop offset=".5" stop-color="#dda850"/><stop offset="1" stop-color="#f3cd7e"/></linearGradient>' +
            '<pattern id="' + id + 'p" width="12" height="16" patternUnits="userSpaceOnUse"><path d="M6 1L11 8 6 15 1 8Z" fill="none" stroke="#fff" stroke-opacity=".09"/></pattern></defs>' +
            '<rect width="180" height="270" fill="' + b.bg + '"/><rect width="180" height="270" fill="url(#' + id + 'p)"/>' +
            '<g fill="none" stroke="' + g + '" color="#e9c274" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round">' + corners + '<path d="M55 13H133M55 257H133M17 51V219M171 51V219" /><path d="M58 18H130M58 252H130M22 56V214M166 56V214" stroke-width=".8"/>' +
            '<circle cx="94" cy="104" r="54" stroke-width="2.200" fill="#000" fill-opacity=".16"/><circle cx="94" cy="104" r="49.500" stroke-width=".9"/>' + seq(24, i => '<circle cx="' + (94 + 51.8 * Math.cos(i * Math.PI / 12)).toFixed(1) + '" cy="' + (104 + 51.8 * Math.sin(i * Math.PI / 12)).toFixed(1) + '" r="1" fill="' + g + '" stroke="none"/>') +
            '<path d="M94 38l4 6-4 6-4-6ZM84 44H66M104 44H122" fill="' + g + '" stroke-width="1.200"/></g>' +
            '<g transform="translate(94 104) scale(1.06)" fill="none" stroke="url(#' + id + 'i)" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round">' + PIC[b.pic]('url(#' + id + 'i)', b.a, b.bg) + '</g>' +
            '<g class="ocb-ctext" text-anchor="middle" fill="' + g + '">' + lines.map((s, i) => '<text x="94" y="' + (two ? 188 + i * (fs * 1.2) : 203).toFixed(1) + '" font-size="' + fs.toFixed(1) + '" letter-spacing="1.500">' + s + '</text>').join('') + '</g>' +
            '<g transform="translate(94 239)"><path d="M-46 0H-22M22 0H46" stroke="' + g + '" stroke-width="1.200"/><text class="ocb-rtag" text-anchor="middle" y="4.500" font-size="13" letter-spacing="3" fill="' + g + '">珍藏</text></g></svg></span>';
    }

    const OS_CAFE_RARE = { LIST, HOT, VISIT, weekOf, weekEnd, offer, purchase, hot, visit, look, shape, cover, _pure: { SAY, LOOK, PIC } };
    win.OS_CAFE_RARE = OS_CAFE_RARE;
    if (win !== window) { try { window.OS_CAFE_RARE = OS_CAFE_RARE; } catch (e) {} }
})();
