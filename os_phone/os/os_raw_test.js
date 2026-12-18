// ----------------------------------------------------------------
// [檔案] os_raw_test.js（素顏企劃・測試用的捷徑，整支獨立）
//   封面右上多一顆燒瓶：把存檔直接改到某個進度，不用真的玩到那裡才看得到錄音室、公演、辦公室升級；
//   還有一格存檔點（存在這台裝置的 localStorage，key rawa_test_snap），有成功失敗的事先存、不想要就回去。
//   掛法：OS_RAW_UI.addTool（畫面那支只負責畫按鈕，不知道這支在做什麼）。
//   正式上線前拿掉＝刪這支檔＋ index.js、index.html、sw.js 各一行登記，別的檔不用動。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const R = () => win.OS_RAW || window.OS_RAW;
    const up = (o, k, v) => { o[k] = Math.max(Number(o[k]) || 0, v); };

    function demoDone(st) {
        st.stage = Math.max(st.stage, 2);
        Object.assign(st.demo, { unlocked: true, finished: true, doneDays: st.demo.needDays || 6, quality: Math.max(st.demo.quality || 0, 80), grade: 'A', final: '', song: null });
    }
    // 每一顆：名字、改了什麼（畫面上照寫）、怎麼改存檔
    const PRESETS = [
        { k: 'full', name: '一鍵填滿', desc: '錢、粉絲、能力、體力心情、熟度全滿；月考算過、Demo 錄完還沒做歌（去錄音室做一首定稿，公演就能開）',
          run(st) {
              up(st, 'money', 200000); up(st, 'fans', 800); up(st, 'rep', 90);
              demoDone(st);
              (st.members || []).forEach(m => { ['vocal', 'dance', 'charm'].forEach(k => up(m, k, 70)); m.sta = 100; m.mood = 100; up(m, 'trust', 90); });
              Object.values(st.bond || {}).forEach(b => up(b, 'v', 80));
              (st.people || []).forEach(p => up(p, 'v', 80));
          } },
        { k: 'rec', name: 'Demo 錄到一半', desc: '月考算過、Demo 錄了 3/6 天：課表看得到「錄 Demo」',
          run(st) { st.stage = Math.max(st.stage, 2); Object.assign(st.demo, { unlocked: true, finished: false, doneDays: 3, quality: 40, grade: '', final: '' }); } },
        { k: 'demo', name: 'Demo 錄完', desc: 'Demo 錄完、還沒做歌：錄音室從頭開始（抽靈感卡、調音台、寫詞、進棚）',
          run(st) { demoDone(st); } },
        { k: 'lv2', name: '辦公室 2 級', desc: '算出道了、粉絲 1,000',
          run(st) { demoDone(st); st.demo.final = st.demo.final || 'clean'; st.stage = 3; st.fans = Math.max(1000, Math.min(st.fans, 4999)); } },
        { k: 'lv3', name: '辦公室 3 級', desc: '算出道了、粉絲 6,000',
          run(st) { demoDone(st); st.demo.final = st.demo.final || 'clean'; st.stage = 3; up(st, 'fans', 6000); } },
        { k: 'money', name: '加錢', desc: '現金 +ℛ50,000',
          run(st) { st.money += 50000; } },
    ];

    function nowText(st) {
        const d = st.demo;
        const demo = d.finished ? (d.final ? `Demo 定稿（${d.final === 'stage' ? '舞台版' : '清唱版'}）` : 'Demo 錄完、還沒定稿') : d.unlocked ? `Demo 錄製中 ${d.doneDays}/${d.needDays}` : 'Demo 還沒解鎖';
        return `第 ${st.week} 週・階段 ${st.stage}・粉絲 ${st.fans}・ℛ${st.money.toLocaleString()}・${demo}・練習生 ${st.members.length} 人`;
    }

    // 樣式也跟著這支走，拿掉時不用回頭改 css/os_raw_agency.css
    function style() {
        const doc = document;
        if (doc.getElementById('rawa-test-style')) return;
        const el = doc.createElement('style');
        el.id = 'rawa-test-style';
        el.textContent = `.rawa-test-list { display: grid; gap: 8px; margin-top: 10px; }
.rawa .rawa-test-btn { white-space: normal; display: flex; flex-direction: column; align-items: flex-start; gap: 2px; text-align: left; padding: 10px 14px; min-height: 44px; }
.rawa-test-btn span { font-size: 13px; opacity: .75; }`;
        doc.head.appendChild(el);
    }

    // 存檔點：試鏡、公演、事件這種有成功失敗的，先存一份，結果不想要就回去。只存一格，存在這台裝置
    const snapKey = () => 'rawa_test_snap::' + R().owner;
    function snapRead() { try { return JSON.parse(localStorage.getItem(snapKey()) || 'null'); } catch (e) { return null; } }
    function snapSave(st) {
        const rec = { at: Date.now(), week: st.week, data: JSON.parse(JSON.stringify(st)) };
        const A = win.AUI || window.AUI, txt = JSON.stringify(rec);
        return A && A.lsSet ? A.lsSet(snapKey(), txt, '素顏企劃測試存檔點') !== false : (localStorage.setItem(snapKey(), txt), true);
    }
    function snapLoad(st) {
        const rec = snapRead();
        if (!rec || !rec.data) return false;
        Object.keys(st).forEach(k => { delete st[k]; });   // 規則層拿著同一個物件：換內容、不換物件
        Object.assign(st, JSON.parse(JSON.stringify(rec.data)));
        return true;
    }
    const hhmm = (t) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

    function open(api) {
        style();
        const st = R() && R().get();
        if (!st || st.phase !== 'play') { api.toast('先選團開局'); return; }
        const body = api.sheet('測試捷徑', `<p class="rawa-note">直接改存檔，只給測試用。現在：${nowText(st)}</p>
<p class="rawa-sec">存檔點</p>
<div class="rawa-row"><button type="button" class="rawa-btn" data-rsnap="save">存在這裡</button><button type="button" class="rawa-btn" data-rsnap="load" ${snapRead() ? '' : 'disabled'}>回到存檔點${snapRead() ? `（第 ${snapRead().week} 週・${hhmm(snapRead().at)} 存的）` : '（還沒存）'}</button></div>
<p class="rawa-sec">跳到某個進度</p>
<div class="rawa-test-list">${PRESETS.map(p => `<button type="button" class="rawa-btn rawa-test-btn" data-rtest="${p.k}"><b>${p.name}</b><span>${p.desc}</span></button>`).join('')}</div>`);
        body.addEventListener('click', (e) => {
            const sn = e.target.closest && e.target.closest('[data-rsnap]');
            if (sn && !sn.disabled) {
                const cur = R().get();
                if (sn.dataset.rsnap === 'save') { if (snapSave(cur)) { api.closeSheet(); api.toast(`存好了：第 ${cur.week} 週`, 'good'); } return; }
                if (snapLoad(cur)) { R().save(); R().emit(); api.closeSheet(); api.renderAll(); api.toast(`回到存檔點：第 ${cur.week} 週`, 'good'); }
                return;
            }
            const b = e.target.closest && e.target.closest('[data-rtest]');
            if (!b) return;
            const p = PRESETS.find(x => x.k === b.dataset.rtest), cur = R().get();
            if (!p || !cur) return;
            p.run(cur);
            R().save(); R().emit();
            api.closeSheet();
            api.toast('測試：' + p.name, 'good');
        });
    }

    let tries = 0;
    (function hook() {
        const U = win.OS_RAW_UI || window.OS_RAW_UI;
        if (U && U.addTool) U.addTool({ icon: 'fa-flask', name: '測試捷徑', run: open });
        else if (++tries < 40) setTimeout(hook, 500);
    })();
})();
