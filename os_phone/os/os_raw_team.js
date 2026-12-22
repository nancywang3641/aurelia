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
    const TABS = [['name', '團名'], ['record', '履歷']];
    function tabsOf(o) { return TABS.filter(t => t[0] !== 'record' || o.record); }
    function paint(body, o) {
        const { esc, fa } = o, tabs = tabsOf(o), on = tabs.some(t => t[0] === o.tab) ? o.tab : 'name';
        const view = on === 'record' ? `<div class="rtm-rec">${o.record}</div>` : nameHtml(o);
        body.innerHTML = `<nav class="rtm-tabs" aria-label="團的事">${tabs.length > 1 ? tabs.map(([k, n]) => `<button type="button" class="rtm-tab${k === on ? ' is-on' : ''}" data-rtm-tab="${k}">${esc(n)}</button>`).join('') : ''}</nav><div class="rtm-view" data-view="${on}">${view}</div>`;
        body.onclick = (e) => {
            const t = e.target.closest('[data-rtm-tab]'); if (t) { o.redraw(t.dataset.rtmTab); return; }
            const c = e.target.closest('[data-rtm-color]'); if (c) { setColor(c.dataset.rtmColor); paint(body, Object.assign({}, o, { tab: on, draft: (body.querySelector('[data-rtm-name]') || {}).value })); return; }
            if (e.target.closest('[data-rtm-save]')) saveName(body, o, on);
        };
        body.onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing && e.target.matches && e.target.matches('[data-rtm-name]')) { e.preventDefault(); saveName(body, o, on); } };
    }
    function saveName(body, o, on) {
        const v = setName((body.querySelector('[data-rtm-name]') || {}).value);
        o.toast(v ? `團名：${v}` : '先用企劃的名字');
        paint(body, Object.assign({}, o, { tab: on, draft: undefined }));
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

    win.OS_RAW_TEAM = window.OS_RAW_TEAM = { PROJECT, COLORS, named, name, setName, color, setColor, line, paint };
})();
