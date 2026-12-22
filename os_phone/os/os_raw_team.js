// ----------------------------------------------------------------
// [檔案] os_phone/os/os_raw_team.js
// 職責：素顏企劃「團的事」——團名、代表色這一類整團的設定：規則（存在 OS_RAW 那份存檔裡）＋資料夾裡那一頁。
//   規則層 os_raw_agency.js 和畫面 os_raw_agency_ui.js 都會問這裡，要排在規則層後面、畫面前面。
//   不叫模型、不開計時器。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const R = () => win.OS_RAW || window.OS_RAW;
    const S = () => R().get();
    const PROJECT = '素顏企劃 RAW', NAME_MAX = 16;

    // 代表色：en 給生圖的封面描述用
    const COLORS = [
        { id: 'rose', name: '玫瑰粉', hex: '#e58ba0', en: 'soft rose pink' }, { id: 'red', name: '正紅', hex: '#d6394a', en: 'vivid red' },
        { id: 'orange', name: '夕橙', hex: '#ee8a4a', en: 'sunset orange' }, { id: 'yellow', name: '奶油黃', hex: '#f0cf6a', en: 'creamy yellow' },
        { id: 'green', name: '薄荷綠', hex: '#6fc3a1', en: 'mint green' }, { id: 'teal', name: '湖水藍', hex: '#4fb3c4', en: 'teal blue' },
        { id: 'blue', name: '深海藍', hex: '#4a72c8', en: 'deep ocean blue' }, { id: 'violet', name: '紫羅蘭', hex: '#9a78d0', en: 'violet purple' },
        { id: 'silver', name: '月銀', hex: '#c3cad6', en: 'moonlight silver' }, { id: 'champagne', name: '香檳金', hex: '#d9b679', en: 'champagne gold' },
    ];

    function named() { return String((S() && S().teamName) || '').trim(); }
    function name() { return named() || PROJECT; }
    function setName(v) {
        S().teamName = String(v || '').replace(/[\r\n\t<>\[\]|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
        R().save(); R().emit();
        return S().teamName;
    }
    function color() { return COLORS.find(c => c.id === (S() && S().teamColor)) || null; }
    function setColor(id) { S().teamColor = COLORS.some(c => c.id === id) ? id : ''; R().save(); R().emit(); return color(); }
    // 給寫劇情的那幾通：取過團名才多這一句
    function line(s) { s = s || S(); const n = String((s && s.teamName) || '').trim(); return n ? `團名：${n}（企劃名稱是${PROJECT}）。` : ''; }

    // ── 資料夾裡「團的事」那一頁。body 是空的內容格；o：{ esc, fa, toast, tab, record（公演紀錄那段 HTML）, redraw(tab) }
    const TABS = [['name', '團名'], ['lineup', '名單'], ['pos', '定位'], ['record', '履歷']];
    function tabsOf(o) { return TABS.filter(t => t[0] !== 'record' || o.record); }
    function paint(body, o) {
        const { esc, fa } = o, tabs = tabsOf(o), on = tabs.some(t => t[0] === o.tab) ? o.tab : 'name';
        const view = on === 'record' ? `<div class="rtm-rec">${o.record}</div>` : on === 'lineup' ? lineupHtml(o) : on === 'pos' ? posHtml(o) : nameHtml(o);
        body.innerHTML = `<nav class="rtm-tabs" aria-label="團的事">${tabs.length > 1 ? tabs.map(([k, n]) => `<button type="button" class="rtm-tab${k === on ? ' is-on' : ''}" data-rtm-tab="${k}">${esc(n)}</button>`).join('') : ''}</nav><div class="rtm-view" data-view="${on}">${view}</div>`;
        if (o.face) body.querySelectorAll('[data-rtm-face]').forEach(el => { const m = S().members.concat(R().staff()).find(x => x.id === el.dataset.rtmFace); if (m) Promise.resolve(o.face(m)).then(h => { if (h && el.isConnected) el.innerHTML = h; }).catch(() => {}); });
        body.onclick = (e) => {
            const t = e.target.closest('[data-rtm-tab]'); if (t) { o.redraw(t.dataset.rtmTab); return; }
            const c = e.target.closest('[data-rtm-color]'); if (c) { setColor(c.dataset.rtmColor); paint(body, Object.assign({}, o, { tab: on, draft: (body.querySelector('[data-rtm-name]') || {}).value })); return; }
            const pk = e.target.closest('[data-rtm-pick]'); if (pk) { const r = R().lineupToggle(pk.dataset.rtmPick); if (!r.ok && r.why) o.toast(r.why); keep(body, () => paint(body, Object.assign({}, o, { tab: on }))); return; }
            const again = () => keep(body, () => paint(body, Object.assign({}, o, { tab: on })));
            const sl = e.target.closest('[data-rtm-slot]'); if (sl) { posSel = sl.dataset.rtmSlot; again(); return; }
            const pt = e.target.closest('[data-rtm-put]'); if (pt) { R().posSet(posSel, pt.dataset.rtmPut); again(); return; }
            if (e.target.closest('[data-rtm-auto]')) { R().posAuto(); o.toast('照能力排好了', 'good'); again(); return; }
            const sy = e.target.closest('[data-rtm-stay]'); if (sy) { stayId = sy.dataset.rtmStay; stayBack = false; again(); return; }
            if (e.target.closest('[data-rtm-backstage]')) { stayBack = true; again(); return; }
            const sf = e.target.closest('[data-rtm-staff]');
            if (sf) { const m = S().members.find(x => x.id === stayId); if (m && R().toStaff(stayId, sf.dataset.rtmStaff)) o.toast(`${m.name}轉到幕後了`, 'good'); stayId = ''; stayBack = false; o.redraw(on); return; }
            const rt = e.target.closest('[data-rtm-return]');
            if (rt) { if (R().fromStaff(rt.dataset.rtmReturn)) { o.redraw(on); o.toast('回來練習了', 'good'); } else o.toast('公司已經滿 10 個人了'); return; }
            if (e.target.closest('[data-rtm-back]')) { stayId = ''; stayBack = false; again(); return; }
            const wy = e.target.closest('[data-rtm-way]');
            if (wy) {
                const m = S().members.find(x => x.id === stayId), k = wy.dataset.rtmWay;
                if (m && R().stayDo(stayId, k)) o.toast(k === 'talk' ? `${m.name}說他會再待一陣子`.replace('他', he()) : k === 'promise' ? `${m.name}願意等到下一次` : `去課表把通告排給${m.name}`, 'good');
                if (k !== 'solo') stayId = '';
                again(); return;
            }
            const jn = e.target.closest('[data-rtm-join]'); if (jn) { const m = S().members.find(x => x.id === jn.dataset.rtmJoin); if (R().joinTeam(jn.dataset.rtmJoin)) o.toast(`${m.name}加入了`, 'good'); keep(body, () => paint(body, Object.assign({}, o, { tab: on }))); return; }
            if (e.target.closest('[data-rtm-save]')) saveName(body, o, on);
        };
        body.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing && e.target.matches && e.target.matches('[data-rtm-name]')) { e.preventDefault(); saveName(body, o, on); } };
    }
    function saveName(body, o, on) {
        const v = setName((body.querySelector('[data-rtm-name]') || {}).value);
        o.toast(v ? `團名：${v}` : '先用企劃的名字');
        paint(body, Object.assign({}, o, { tab: on, draft: undefined }));
    }
    // 重畫以後清單停在原本捲到的地方
    function keep(body, fn) { const a = body.querySelector('.rtm-list'), y = a ? a.scrollTop : 0; fn(); const b = body.querySelector('.rtm-list'); if (b) b.scrollTop = y; }
    // 名單：公演前挑誰上台；出道以後看誰在團裡、誰還在練習，準備下一張時可以加人
    let stayId = '', stayBack = false;   // 正在看哪位練習生那一層；stayBack＝看轉幕後那三張
    function lineupHtml(o) {
        const { esc, fa } = o, r = R(), st = S(), deb = r.debuted(), ms = st.members;
        const sm = ms.find(m => m.id === stayId);
        if (sm && !stayBack && r.wantsOut(sm)) return stayHtml(sm, o);
        if (sm && r.ageNear(sm)) return backHtml(sm, o);
        stayId = ''; stayBack = false;
        const face = (m) => `<span class="rtm-face" data-rtm-face="${esc(m.id)}">${esc(m.name.slice(-1))}</span>`;
        const who = (m) => `<span class="rtm-who"><b>${esc(m.name)}</b><small class="rtm-stat"><i>${esc(m.bench && m.bench.promise ? `等${r.workName(m.bench.promise)}` : r.roleOf(m))}</i><span>唱 ${m.vocal}　跳 ${m.dance}　魅 ${m.charm}</span></small></span>`;
        if (!deb) {
            const on = r.lineup(), lock = !!st.showcase, min = r.lineupMin();
            const tip = ms.length < r.LINEUP_MIN ? '人還不多，全部一起上。' : `挑 ${min}～${r.LINEUP_MAX} 個人上台。沒上台的會留下來當練習生，之後準備新單曲時還能加進來。`;
            return `<div class="rtm-lineup"><p class="rtm-head"><b>出道公演上台　${on.length} 人</b><span>${tip}</span></p>
<div class="rtm-list">${ms.map(m => { const y = on.includes(m.id); return `<button type="button" class="rtm-mem${y ? ' is-on' : ''}" data-rtm-act data-rtm-pick="${esc(m.id)}" aria-pressed="${y}"${lock ? ' disabled' : ''}>${face(m)}${who(m)}<em>${y ? fa('fa-check') + '上台' : '這次不上'}</em></button>`; }).join('')}</div></div>`;
        }
        const T = r.team(), B = r.trainees(), open = r.joinOpen(), full = T.length >= r.LINEUP_MAX;
        const tip = !B.length ? '現在大家都在團裡。之後簽的人會先當練習生。' : full ? `團裡已經 ${r.LINEUP_MAX} 個人了。` : open ? `正在準備${r.workName()}，可以把練習生加進來。` : '準備下一張單曲的時候，可以把練習生加進團裡。';
        const row = (m, right, sub) => `<div class="rtm-mem${m.bench ? '' : ' is-on'}">${face(m)}${sub ? `<span class="rtm-who"><b>${esc(m.name)}</b><small>${esc(sub)}</small></span>` : who(m)}${right}</div>`;
        return `<div class="rtm-lineup"><p class="rtm-head"><b>出道組 ${T.length} 人${B.length ? `　練習生 ${B.length} 人` : ''}</b><span>${tip}</span></p>
<div class="rtm-list">${B.filter(r.wantsOut).map(m => `<button type="button" class="rtm-mem is-out" data-rtm-stay="${esc(m.id)}">${face(m)}<span class="rtm-who"><b>${esc(m.name)}</b><small>在想要不要走，還有 ${m.bench.leave.left} 週</small></span><em>${he()}的事${fa('fa-chevron-right')}</em></button>`).join('')}${T.map(m => row(m, '<em>出道組</em>')).join('')}${B.filter(m => !r.wantsOut(m)).map(m => r.ageNear(m) ? ageRow(m, o, open && !full) : row(m, open && !full ? `<button type="button" class="rawa-btn is-rose" data-rtm-act data-rtm-join="${esc(m.id)}">${fa('fa-plus')}加進團</button>` : '<em>練習生</em>')).join('')}${r.staff().map(m => row(m, `<button type="button" class="rawa-btn" data-rtm-act data-rtm-return="${esc(m.id)}">回來練習</button>`, `幕後・${(r.STAFF.find(x => x.k === m.job) || {}).name || ''}`)).join('')}</div></div>`;
    }
    function ageRow(m, o, canJoin) {
        const { esc, fa } = o;
        return `<div class="rtm-mem is-age"><button type="button" class="rtm-open" data-rtm-stay="${esc(m.id)}"><span class="rtm-face" data-rtm-face="${esc(m.id)}">${esc(m.name.slice(-1))}</span><span class="rtm-who"><b>${esc(m.name)}</b><small>${m.bench.promise ? `等${esc(R().workName(m.bench.promise))}・` : ''}${esc(R().ageText(m))}</small></span></button>${canJoin ? `<button type="button" class="rawa-btn is-rose" data-rtm-act data-rtm-join="${esc(m.id)}">${fa('fa-plus')}加進團</button>` : `<em>練習生${fa('fa-chevron-right')}</em>`}</div>`;
    }
    function backHtml(m, o) {
        const { esc, fa } = o, r = R(), IC = { choreo: 'fa-shoe-prints', mentor: 'fa-people-arrows', producer: 'fa-sliders' };
        return `<div class="rtm-lineup"><div class="rtm-stay-head"><button type="button" class="rawa-btn" data-rtm-back>${fa('fa-chevron-left')}名單</button><span class="rtm-face" data-rtm-face="${esc(m.id)}">${esc(m.name.slice(-1))}</span><p class="rtm-head"><b>${esc(m.name)}可以轉到幕後</b><span>${esc(r.ageText(m))}。想讓${he()}繼續等也可以，沒有期限；轉了之後隨時能回來練習。</span></p></div>
<div class="rtm-stay">${r.STAFF.map(x => `<button type="button" class="rtm-way" data-rtm-act data-rtm-staff="${x.k}"><b>${fa(IC[x.k])}${esc(x.name)}</b><span>${esc(x.text)}</span></button>`).join('')}</div></div>`;
    }
    const he = () => S().team === 'girl' ? '她' : '他';
    function stayHtml(m, o) {
        const { esc, fa } = o, r = R(), IC = { talk: 'fa-comments', promise: 'fa-handshake', solo: 'fa-clipboard-list' };
        const jn = r.joinOpen() && r.team().length < r.LINEUP_MAX;
        return `<div class="rtm-lineup"><div class="rtm-stay-head"><button type="button" class="rawa-btn" data-rtm-back>${fa('fa-chevron-left')}名單</button><span class="rtm-face" data-rtm-face="${esc(m.id)}">${esc(m.name.slice(-1))}</span><p class="rtm-head"><b>${esc(m.name)}在想要不要走</b><span>還有 ${m.bench.leave.left} 週可以留${he()}，哪一種都有用。</span></p></div>
<div class="rtm-stay">${r.stayOptions(m.id).map(x => `<button type="button" class="rtm-way" data-rtm-act data-rtm-way="${x.k}"${x.on ? '' : ' disabled'}><b>${fa(IC[x.k])}${esc(x.name)}</b><span>${esc(x.text)}</span></button>`).join('')}</div>
${jn || r.ageNear(m) ? `<div class="rtm-stay-foot">${r.ageNear(m) ? '<button type="button" class="rawa-btn" data-rtm-backstage>轉到幕後</button>' : ''}${jn ? `<button type="button" class="rawa-btn is-rose" data-rtm-act data-rtm-join="${esc(m.id)}">${fa('fa-plus')}現在就加進團</button>` : ''}</div>` : ''}</div>`;
    }
    // 定位：上面點一格，下面點人放進去；同一個人再點一次＝拿掉
    let posSel = 'mv';
    function posHtml(o) {
        const { esc, fa } = o, r = R(), ms = r.posTeam(), all = r.POS.concat(r.TITLES), sel = all.find(p => p.k === posSel) || all[0], hog = r.titleHog();
        const nameOf = (id) => (ms.find(m => m.id === id) || {}).name || '';
        const slot = (p) => { const id = r.posOf(p.k); return `<button type="button" class="rtm-slot${p.k === sel.k ? ' is-sel' : ''}${id ? ' is-on' : ''}" data-rtm-slot="${p.k}" aria-pressed="${p.k === sel.k}"><small>${esc(p.name)}</small><b>${id ? esc(nameOf(id)) : '還沒排'}</b></button>`; };
        const SN = { vocal: '唱', dance: '跳', charm: '魅', rap: 'RAP', all: '平均' }, cur = r.posOf(sel.k);
        const ppl = ms.slice().sort((a, b) => r.posStat(b, sel.stat) - r.posStat(a, sel.stat));
        return `<div class="rtm-pos"><div class="rtm-pos-h"><b>位置</b><button type="button" class="rawa-btn" data-rtm-act data-rtm-auto>${fa('fa-wand-magic-sparkles')}照能力排</button></div>
<div class="rtm-slots">${r.POS.map(slot).join('')}</div><div class="rtm-pos-h"><b>招牌</b>${hog ? `<span class="is-warn">大多在${esc(hog.name)}身上，別人的大粉會吵</span>` : '<span>可以都給同一個人</span>'}</div><div class="rtm-slots is-title">${r.TITLES.map(slot).join('')}</div>
<div class="rtm-pick"><p>${esc(sel.name)}給誰</p><div class="rtm-chips">${ppl.map(m => `<button type="button" class="rtm-chip${m.id === cur ? ' is-on' : ''}" data-rtm-act data-rtm-put="${esc(m.id)}" aria-pressed="${m.id === cur}"><b>${esc(m.name)}</b><small>${SN[sel.stat]} ${r.posStat(m, sel.stat)}</small></button>`).join('')}</div></div></div>`;
    }
    function nameHtml(o) {
        const { esc, fa } = o, c = color(), n = o.draft !== undefined ? o.draft : named();
        return `<div class="rtm-name"${c ? ` style="--rtm:${c.hex}"` : ''}>
<div class="rtm-flag" aria-hidden="true"><b>${esc(named() || PROJECT)}</b><small>${c ? esc(c.name) : '還沒選顏色'}</small></div>
<div class="rtm-form"><label class="rtm-lab" for="rtm-name">團名</label>
<div class="rtm-row"><input id="rtm-name" type="text" data-rtm-name maxlength="${NAME_MAX}" value="${esc(n || '')}" placeholder="${esc(PROJECT)}" autocomplete="off"><button type="button" class="rawa-btn is-rose" data-rtm-act data-rtm-save>${fa('fa-check')}用這個</button></div>
<span class="rtm-lab">代表色</span>
<div class="rtm-colors"><button type="button" class="rtm-color is-none${c ? '' : ' is-on'}" data-rtm-act data-rtm-color="" aria-label="不選" title="不選">${fa('fa-ban')}</button>${COLORS.map(x => `<button type="button" class="rtm-color${c && c.id === x.id ? ' is-on' : ''}" data-rtm-act data-rtm-color="${x.id}" style="--c:${x.hex}" aria-label="${esc(x.name)}" title="${esc(x.name)}"></button>`).join('')}</div></div></div>`;
    }

    // ── 走出去的那一下：站著、低頭、轉身走出排練室（衣櫥現成的 idle 和 walk，表情 tired、teary；沒有「收東西」「邊哭邊走」的動作）。
    //   點一下直接走完；走完自己停，不留計時器。o：{ title, note, people, charOf, asleep, esc, fa, still, btn（每個人底下那顆的字）, onScene(m), close（收掉的字）, onClose }
    const EXIT = { stand: 2.6, gap: 0.55, walk: 3.4 };
    function exitScene(host, o) {
        const { esc, fa } = o, ppl = o.people.slice(0, 6), n = ppl.length;
        const el = document.createElement('div');
        el.className = 'rtm-exit';
        el.style.setProperty('--n', String(Math.max(1, n)));
        el.innerHTML = `<div class="rtm-exit-stage"><div class="rtm-exit-cap"><b>${esc(o.title)}</b><span>${esc(o.note || '')}</span></div>${ppl.map((m, i) => `<div class="rtm-exit-doll" style="left:${(i + 0.5) / n * 100}%"><span class="rtm-exit-fb">${esc(m.name.slice(-1))}</span></div>`).join('')}</div>
<div class="rtm-exit-foot">${ppl.map(m => `<button type="button" class="rawa-btn is-dark" data-rtm-act data-rtm-scene="${esc(m.id)}">${esc(o.btn(m))}</button>`).join('')}<button type="button" class="rawa-btn is-rose rtm-exit-close" data-rtm-close>${fa('fa-house')}${esc(o.close || '回公司')}</button></div>`;
        host.appendChild(el);
        const dolls = [...el.querySelectorAll('.rtm-exit-doll')].map((d, i) => ({ d, m: ppl[i], c: null, x0: (i + 0.5) / n * 100, at: EXIT.stand + i * EXIT.gap, gone: false }));
        dolls.forEach(s => { Promise.resolve(o.charOf(s.m)).then(c => { s.c = c; }).catch(() => {}); });
        let t0 = 0, last = 0, held = 0, raf = 0, dead = false;
        const end = Math.max(...dolls.map(s => s.at)) + EXIT.walk;
        const draw = (s, t) => {
            const k = Math.max(0, Math.min(1, (t - s.at) / EXIT.walk)), going = t >= s.at;
            const left = (s.x0 - k * (s.x0 + 14)) + '%';
            if (k >= 1) { s.gone = true; s.d.style.visibility = 'hidden'; return true; }
            if (!s.c) { s.d.style.left = left; return true; }
            if (o.asleep && o.asleep()) return false;
            let svg = '';
            try { svg = s.c.frame(going ? { view: 'side', motion: 'walk', expr: 'teary', t } : { view: 'front', motion: 'idle', expr: t < 1.1 ? 'tired' : 'teary', t }); } catch (e) { return false; }
            if (!svg) return false;
            const fb = s.d.querySelector('.rtm-exit-fb'); if (fb) fb.remove();
            s.d.style.left = left; s.d.innerHTML = svg;
            return true;
        };
        const step = (now) => {
            if (dead || !el.isConnected) return;
            // 角色還在做的時候先等（最多 6 秒），免得人還沒出現就走完了
            if (!t0) { if (dolls.every(s => s.c) || now - born > 6000) t0 = now; else { raf = requestAnimationFrame(step); return; } }
            const t = (now - t0) / 1000;
            if (now - last >= 50 || t >= end) {
                // 這一格畫不出來（衣櫥睡著、側面還沒備好）就停在原地等，時鐘跟著停，最多等 5 秒；不等的話人會用正面那格滑出去
                const okAll = dolls.map(s => s.gone || draw(s, t)).every(Boolean), dt = last ? Math.min(400, now - last) : 0;
                last = now;
                if (!okAll && t < end && held < 5000) { held += dt; t0 += dt; }
            }
            if (t < end) raf = requestAnimationFrame(step); else finish();
        };
        const born = performance.now();
        function finish() { dead = true; cancelAnimationFrame(raf); el.classList.add('is-done'); }
        function close() { dead = true; cancelAnimationFrame(raf); el.remove(); }
        if (o.still) { dolls.forEach(s => Promise.resolve(o.charOf(s.m)).then(async c => { s.c = c; if (o.asleep) await o.asleep(); if (el.isConnected) draw(s, 1.5); }).catch(() => {})); el.classList.add('is-done'); }
        else raf = requestAnimationFrame(step);
        el.onclick = (e) => {
            const sc = e.target.closest('[data-rtm-scene]');
            if (sc) { const m = ppl.find(x => x.id === sc.dataset.rtmScene); if (m && !sc.disabled) { sc.disabled = true; Promise.resolve(o.onScene(m)).then(ok => { if (!el.isConnected) return; if (ok === 'kept') sc.textContent = '會寫進劇情'; else sc.disabled = false; }); } return; }
            if (e.target.closest('[data-rtm-close]')) { close(); if (o.onClose) o.onClose(); return; }
            if (!dead && t0) { t0 = performance.now() - end * 1000; }
        };
        return { el, close };
    }

    win.OS_RAW_TEAM = window.OS_RAW_TEAM = { PROJECT, COLORS, named, name, setName, color, setColor, line, paint, exitScene, EXIT };
})();
