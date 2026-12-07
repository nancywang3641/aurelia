// ----------------------------------------------------------------
// [檔案] os_raw_test.js（素顏企劃・測試用的捷徑，整支獨立）
//   封面右上多一顆燒瓶：把存檔直接改到某個進度，不用真的玩到那裡才看得到錄音室、公演、辦公室升級。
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
        Object.assign(st.demo, { unlocked: true, finished: true, doneDays: st.demo.needDays || 6, quality: Math.max(st.demo.quality || 0, 80), grade: 'A', final: '' });
    }
    // 每一顆：名字、改了什麼（畫面上照寫）、怎麼改存檔
    const PRESETS = [
        { k: 'full', name: '一鍵填滿', desc: '錢、粉絲、能力、體力心情、熟度全滿；月考算過、Demo 錄完還沒定稿（去錄音室選一版，公演就能開）',
          run(st) {
              up(st, 'money', 200000); up(st, 'fans', 800); up(st, 'rep', 90);
              demoDone(st);
              (st.members || []).forEach(m => { ['vocal', 'dance', 'charm'].forEach(k => up(m, k, 70)); m.sta = 100; m.mood = 100; up(m, 'trust', 90); });
              Object.values(st.bond || {}).forEach(b => up(b, 'v', 80));
              (st.people || []).forEach(p => up(p, 'v', 80));
          } },
        { k: 'rec', name: 'Demo 錄到一半', desc: '月考算過、Demo 錄了 3/6 天：課表看得到「錄 Demo」',
          run(st) { st.stage = Math.max(st.stage, 2); Object.assign(st.demo, { unlocked: true, finished: false, doneDays: 3, quality: 40, grade: '', final: '' }); } },
        { k: 'demo', name: 'Demo 錄完', desc: 'Demo 錄完、還沒定稿：錄音室可以試聽兩版、選一版',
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

    function open(api) {
        style();
        const st = R() && R().get();
        if (!st || st.phase !== 'play') { api.toast('先選團開局'); return; }
        const body = api.sheet('測試捷徑', `<p class="rawa-note">直接改存檔，只給測試用。現在：${nowText(st)}</p>
<div class="rawa-test-list">${PRESETS.map(p => `<button type="button" class="rawa-btn rawa-test-btn" data-rtest="${p.k}"><b>${p.name}</b><span>${p.desc}</span></button>`).join('')}</div>`);
        body.addEventListener('click', (e) => {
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
