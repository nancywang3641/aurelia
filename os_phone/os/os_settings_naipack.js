// ----------------------------------------------------------------
// [檔案] os_settings_naipack.js — 設置 → 圖片 → NovelAI 的「預設包」（自 os_settings.js 拆出）
// 職責：設置頁上那張「使用中」卡片、預設包牆（新增／套用／多選／匯入匯出）、編輯頁（預覽圖＋底詞／負詞＋參數）。
// 依賴：ctx = { imgConfig, container, list, storageKey, lsSet, flushThumbs, onChange }，由 os_settings.js launchApp 組好傳入；
//       圖片讀詞＝NAI_RECIPE（nai_recipe.js），縮圖＝OS_DB 的 *NaiThumb，生預覽＝OS_IMAGE_MANAGER._genNovelAI。
// 資料：清單 novelai.naiPresets、使用中的那包 novelai.packId。生圖程式讀的還是 novelai 底下那幾欄（charBasePrompt…ucPreset、cfgRescale、noiseSchedule、skipCfg），
//       套用或改到使用中的那包時照抄一份過去；設置頁底部「儲存所有設定」讀的是頁上的隱藏欄位，所以三份一起寫。
// 🚨 這裡的動作當場就存，不等底部儲存：用途表的列會指到包（nai:<id>、nai@<節點>:<id>），清單沒存那一列就落空。
// 🚨 刪除可以復原，縮圖要等復原時限過了才真的從圖庫刪。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const FIELDS = { charBasePrompt: '#img-nai-char-base', charNegPrompt: '#img-nai-char-neg', itemBasePrompt: '#img-nai-item-base', itemNegPrompt: '#img-nai-item-neg', sampler: '#img-nai-sampler', scale: '#img-nai-scale', steps: '#img-nai-steps', ucPreset: '#img-nai-uc-preset' };
    const BLANK = { charBasePrompt: '', charNegPrompt: '', itemBasePrompt: '', itemNegPrompt: '', sampler: 'k_euler_ancestral', scale: 5, steps: 28, ucPreset: 1, cfgRescale: 0.6, noiseSchedule: 'karras', skipCfg: 83.3 };
    const SAMPLERS = ['k_euler_ancestral', 'k_euler', 'k_dpmpp_2m', 'k_dpmpp_2s_ancestral', 'k_dpmpp_sde', 'k_dpmpp_2m_sde', 'ddim_v3'];
    const NOISE = ['karras', 'exponential', 'polyexponential', 'native'];
    const UC = ['輕量', '標準', '人形強化'];
    const PREVIEW_SUBJECT = '1girl, solo, upper body, looking at viewer, outdoors, street, daylight';
    const HAS_FIGURE = /(^|[\s,{\[(:])(solo|\d\+?(girl|boy|person|people|other)s?)\b/i;
    const UNDO_MS = 7000;
    const ASK_LEAVE = '尚有未儲存的修改，確定要離開？', ASK_OPT = { okText: '放棄修改', cancelText: '繼續編輯' };

    function wire(ctx) {
        const { imgConfig, container, list, storageKey, lsSet, flushThumbs, onChange } = ctx;
        const doc = container.ownerDocument || document;
        const A = window.AUI || win.AUI;
        const DB = () => win.OS_DB || window.OS_DB;
        const IM = () => win.OS_IMAGE_MANAGER || window.OS_IMAGE_MANAGER;
        const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        const clone = o => JSON.parse(JSON.stringify(o));
        const newId = () => 'np_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
        const num = (v, d) => { const n = parseFloat(v); return isNaN(n) ? d : n; };
        const nai = imgConfig.novelai;
        const byId = id => list.find(p => p && p.id === id);
        const fieldsOf = p => { const o = {}; Object.keys(BLANK).forEach(k => { const v = p && p[k]; o[k] = typeof BLANK[k] === 'number' ? num(v, BLANK[k]) : (v == null ? BLANK[k] : String(v)); }); return o; };
        const same = (a, b) => Object.keys(BLANK).every(k => String(a[k]).trim() === String(b[k]).trim());

        // ── 存 ──
        function paintInputs() { Object.keys(FIELDS).forEach(k => { const el = container.querySelector(FIELDS[k]); if (el) el.value = nai[k]; }); }
        function persist() {
            const patch = Object.assign({ naiPresets: list, packId: nai.packId }, fieldsOf(nai));
            let cfg = {};
            try { cfg = JSON.parse(localStorage.getItem(storageKey) || '{}') || {}; } catch (e) {}
            cfg.novelai = Object.assign({}, cfg.novelai || {}, patch);
            if (!lsSet(storageKey, JSON.stringify(cfg), '預設包')) return false;
            const M = IM();
            if (M && M.config) M.config.novelai = Object.assign({}, M.config.novelai || {}, patch);
            return true;
        }
        const snap = () => ({ list: clone(list), packId: nai.packId, cur: fieldsOf(nai), routes: clone((IM() && IM().getRoutes && IM().getRoutes()) || {}) });
        function restore(s) {
            list.splice(0, list.length, ...s.list); nai.packId = s.packId; Object.assign(nai, s.cur); paintInputs();
            const M = IM();
            if (M && M.USES && M.setRoute) { const now = M.getRoutes(); M.USES.forEach(u => { const was = s.routes[u.id] || {}, r = now[u.id] || {}, d = {}; ['conn', 'nsfwConn'].forEach(k => { if ((was[k] || '') !== (r[k] || '')) d[k] = was[k] || ''; }); if (Object.keys(d).length) M.setRoute(u.id, d); }); }
        }
        // 改清單一律走這裡：存不進去（空間滿，lsSet 已經提示）就整份退回
        function change(fn) { const s = snap(); fn(); if (persist()) { paintInputs(); paintNow(); try { onChange && onChange(); } catch (e) {} return s; } restore(s); paintNow(); return null; }
        const applyFields = p => { nai.packId = p ? p.id : ''; Object.assign(nai, fieldsOf(p)); };

        // ── 哪些地方用這包 ──
        function usedBy(id) {
            const M = IM(), out = [];
            if (M && M.USES) {
                const R = M.getRoutes(), hit = c => { c = String(c || ''); if (!/^nai(@|:|$)/.test(c)) return false; const j = c.indexOf(':'); return j < 0 ? id === nai.packId : c.slice(j + 1) === id; };
                M.USES.forEach(u => { const r = R[u.id] || {}; if (r.conn ? hit(r.conn) : (M.legacyServiceOf(u.id) === 'novelai' && id === nai.packId)) out.push(u.name); if (u.id === 'scene' && M.serviceForUse('scene') === 'custom_api' && hit(r.nsfwConn)) out.push('插圖（NSFW 畫面）'); });
            }
            const has = k => { try { return (localStorage.getItem(k) || '').indexOf('"' + id + '"') >= 0; } catch (e) { return false; } };
            if (has('lstage_dress_gen_v1')) out.push('大廳小人');
            if (has('wg_sprite_pack_v1')) out.push('世界門旅人');
            return out;
        }
        const few = (L, n) => L.length > n ? L.slice(0, n).concat('其他 ' + (L.length - n) + ' 項') : L;
        // 刪掉的包還有列指著它：那一列留在原本的接口，改用「使用中」的那包
        function unlink(ids) {
            const M = IM(); if (!M || !M.USES || !M.setRoute) return; const R = M.getRoutes();
            M.USES.forEach(u => { const r = R[u.id] || {}, d = {}; ['conn', 'nsfwConn'].forEach(k => { const c = String(r[k] || ''), j = c.indexOf(':'); if (/^nai(@|:)/.test(c) && j > 0 && ids.includes(c.slice(j + 1))) d[k] = c.slice(0, j); }); if (Object.keys(d).length) M.setRoute(u.id, d); });
        }

        // ── 圖 ──
        const cache = new Map();   // 牆開著時的縮圖；關掉就清
        const thumbOf = async id => { if (!id) return ''; if (cache.has(id)) return cache.get(id); let u = ''; try { u = (await DB().getNaiThumb(id)) || ''; } catch (e) {} if (page) cache.set(id, u); return u; };
        function shrink(blob) {
            return createImageBitmap(blob).then(b => { const k = Math.min(1, 512 / Math.max(b.width, b.height)), c = doc.createElement('canvas'); c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k)); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height); if (b.close) b.close(); return c.toDataURL('image/jpeg', 0.8); }).catch(() => '');
        }
        async function saveThumb(url) { if (!url || !DB() || !DB().saveNaiThumb) return ''; const id = newId(); try { await DB().saveNaiThumb(id, url); return id; } catch (e) { A.toastr.warning('無法儲存預覽圖'); return ''; } }
        async function readImage(file) {
            const R = win.NAI_RECIPE || window.NAI_RECIPE; let r = null;
            try { const q = R && R.parseFile ? await R.parseFile(file) : null; if (q && q.ok) r = q.recipe; } catch (e) {}
            return { img: await shrink(file), r };
        }
        const fillRecipe = (p, r) => { p.charBasePrompt = r.prompt || ''; p.charNegPrompt = r.neg || ''; p.sampler = r.sampler || 'k_euler'; p.scale = r.scale != null ? r.scale : 5; p.steps = r.steps != null ? r.steps : 28; p.ucPreset = 1; p.cfgRescale = num(r.rescale, BLANK.cfgRescale); p.noiseSchedule = r.noise || 'karras'; p.skipCfg = num(r.skipCfg, r.source === 'NovelAI' ? 0 : BLANK.skipCfg); p.chars = clone(r.chars || []); p.useCoords = !!r.useCoords; if (r.width) p.width = r.width; if (r.height) p.height = r.height; p.model = r.model || ''; };
        function suggestName(p, file) {
            const t = p.charBasePrompt || '', m = t.match(/::\s*([^:,\n]+?)\s*::/); let n = m ? m[1] : (t.split(/[,\n]/).map(s => s.trim()).filter(Boolean)[0] || '');
            n = n.replace(/^\d+(\.\d+)?::/, '').replace(/[{}\[\]]/g, '').trim(); if (!n && file && file.name) n = file.name.replace(/\.[^.]+$/, ''); return (n || '未命名').slice(0, 24);
        }

        // ── 設置頁那張卡片 ──
        const now = container.querySelector('#img-nai-pack-now');
        const ic = n => '<i class="fa-solid fa-' + n + '" aria-hidden="true"></i>';
        const btn = (a, t, i, c, off) => '<button type="button" class="npk-b ' + (c || '') + '" data-npk="' + a + '"' + (off ? ' disabled' : '') + '>' + (i ? ic(i) : '') + '<span>' + t + '</span></button>';
        const picIn = (p, n) => '<span class="npk-words">' + esc((p && p.charBasePrompt) || (p && p.itemBasePrompt) || n || '') + '</span>';
        async function fillPic(el, id) { const u = await thumbOf(id); if (!u || !el.isConnected) return; const im = doc.createElement('img'); im.alt = ''; im.draggable = false; im.src = u; el.replaceChildren(im); }
        function paintNow() {
            if (!now) return; const p = byId(nai.packId);
            now.innerHTML = p
                ? '<span class="npk-pic">' + picIn(p, '尚無預覽圖') + '</span><div class="npk-now-tx"><div class="npk-now-name">' + esc(p.name || '未命名') + '</div><div class="npk-now-words">' + esc(p.charBasePrompt || p.itemBasePrompt || '未填寫底詞') + '</div><div class="npk-chips">' + few(usedBy(p.id), 6).map(u => '<span>' + esc(u) + '</span>').join('') + '</div><div class="npk-acts">' + btn('wall', '更換', 'table-cells-large', 'is-main') + btn('editNow', '修改', 'pen') + '</div></div>'
                : '<div class="npk-now-tx"><div class="npk-now-name">尚未選擇預設包</div><div class="npk-acts">' + btn('wall', '選擇預設包', 'table-cells-large', 'is-main') + '</div></div>';
            if (p && p.thumbId) fillPic(now.querySelector('.npk-pic'), p.thumbId);
        }

        // ── 整頁：牆／編輯 ──
        let page = null, view = 'wall', sel = null, ed = null, tab = 'char', undo = null, undoT = 0, msgT = 0, io = null, seen = null, busy = false, held = false;
        const $ = s => page && page.querySelector(s);
        function openPage(v) {
            if (!page) {
                const setc = container.closest('.set-container') || container.querySelector('.set-container') || container, host = setc.parentElement || container;
                if (getComputedStyle(host).position === 'static') host.classList.add('vncfg-lp-host');
                host.querySelectorAll(':scope > .npk-page').forEach(e => e.remove());
                page = doc.createElement('div'); page.className = 'vncfg-lp npk-page'; host.appendChild(page); bind(); doc.defaultView.addEventListener('keydown', onEsc, true); doc.defaultView.addEventListener('click', onLeave, true);
                const v = container.querySelector('#view-img'); if (v) { seen = new MutationObserver(() => { if (page) page.hidden = !v.classList.contains('active'); }); seen.observe(v, { attributes: true, attributeFilter: ['class'] }); }   // 切到別的分類：整頁跟著收起來，切回圖片還在原處
            }
            view = v; draw();
        }
        // Esc 先退這一層。設置窗在 document 的捕捉階段就接走 Esc 把整個窗關掉，所以掛在更前面的 window；在輸入框裡按只離開輸入框
        function onEsc(e) {
            if (!page || !page.isConnected) { doc.defaultView.removeEventListener('keydown', onEsc, true); return; }
            if (e.key !== 'Escape' || e.repeat || e.isComposing || e.defaultPrevented || page.hidden || doc.querySelector('.aud-mask.on')) return;
            e.preventDefault(); e.stopPropagation(); const t = e.target; if (t && t.closest && t.closest('input, textarea, select')) { t.blur(); return; } back();
        }
        // 改到一半按設置窗的關閉、返回、窗外：先問，不然沒存的字直接不見
        let leaving = false;
        async function onLeave(e) {
            if (!page || !page.isConnected) { doc.defaultView.removeEventListener('click', onLeave, true); return; }
            const t = e.target && e.target.closest && e.target.closest('.asw-root [data-act="close"], .asw-scrim'); if (!t || leaving || view !== 'edit' || !dirty()) return;
            e.preventDefault(); e.stopPropagation(); leaving = true; const yes = await A.confirm(ASK_LEAVE, ASK_OPT); if (yes) { ed = null; closePage(); t.click(); } leaving = false;
        }
        function closePage() { if (!page) return; finishUndo(); if (seen) seen.disconnect(); seen = null; doc.defaultView.removeEventListener('click', onLeave, true); if (io) io.disconnect(); io = null; doc.defaultView.removeEventListener('keydown', onEsc, true); page.remove(); page = null; sel = null; ed = null; cache.clear(); paintNow(); }
        const headHtml = (t, acts) => '<div class="npk-head"><button type="button" class="npk-ib" data-npk="back" aria-label="返回">' + ic('arrow-left') + '</button><div class="npk-title">' + t + '</div>' + (acts || '') + '</div>';
        const dropHtml = t => '<div class="npk-drop">' + ic('image') + '<span>' + t + '</span></div><div class="npk-msg" hidden><span></span><button type="button" data-npk="undo">復原刪除</button></div><input type="file" class="npk-file" accept="image/*" multiple hidden><input type="file" class="npk-json" accept="application/json,.json" hidden>';

        function draw() {
            if (io) { io.disconnect(); io = null; }
            if (view === 'edit') drawEdit(); else drawWall(); undoBar();
        }
        function drawWall() {
            const old = $('.npk-wall'), y = old ? old.scrollTop : 0;
            page.innerHTML = headHtml('預設包<span class="npk-n">' + list.length + '</span>' + ((A && A.helpBtn) ? A.helpBtn('ss_nai_pack') : ''), sel ? btn('pick', '取消') : btn('import', '匯入', 'download', 'is-ico') + btn('pick', '選取', 'check', '', !list.length))
                + '<div class="npk-wall">' + (sel ? '' : '<div class="npk-add"><button type="button" data-npk="add">' + ic('image') + '<span class="npk-wide">拖曳或選擇圖片</span><span class="npk-narrow">選擇圖片</span></button><button type="button" data-npk="blank">' + ic('pen') + '<span>輸入文字</span></button></div>')
                + (list.length || sel ? '' : '<div class="npk-none">尚無預設包。加入 NAI 原圖會自動填入提示詞與參數。</div>')
                + list.map(p => '<div class="npk-c" data-id="' + esc(p.id) + '"><button type="button" class="npk-pic" data-npk="card" aria-label="' + esc(p.name || '未命名') + '">' + picIn(p, '尚無預覽圖') + '</button><span class="npk-tag">使用中</span><span class="npk-ck">' + ic('check') + '</span><div class="npk-nm"><b>' + esc(p.name || '未命名') + '</b><button type="button" data-npk="edit" aria-label="修改">' + ic('pen') + '</button></div></div>').join('') + '</div>'
                + (sel ? '<div class="npk-foot"><b class="npk-wide"></b><span class="npk-sp npk-wide"></span>' + btn('all', '全選') + btn('export', '匯出', 'upload') + btn('del', '刪除', 'trash-can', 'is-bad') + btn('clear', '清空全部', '', 'is-bad') + '</div>' : '')
                + dropHtml('放開以加入預設包');
            page.classList.toggle('is-pick', !!sel); marks();
            const w = $('.npk-wall'); w.scrollTop = y;
            const load = c => { const p = byId(c.dataset.id); if (p && p.thumbId) fillPic(c.querySelector('.npk-pic'), p.thumbId); };
            io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { io && io.unobserve(e.target); load(e.target); } }), { root: w, rootMargin: '200px' }); w.querySelectorAll('.npk-c').forEach(c => io.observe(c));
        }
        // 套用、勾選只換記號，不重畫整面（重畫會閃、也會把滑到一半的位置弄掉）
        function marks() {
            page.querySelectorAll('.npk-c').forEach(c => { c.classList.toggle('is-on', c.dataset.id === nai.packId); c.classList.toggle('is-sel', !!sel && sel.has(c.dataset.id)); });
            if (!sel) return; const f = $('.npk-foot'), n = sel.size; f.querySelector('b').textContent = '已選 ' + n; f.querySelector('[data-npk=all] span').textContent = n === list.length ? '取消全選' : '全選'; f.querySelector('[data-npk=del] span').textContent = '刪除' + (n ? ' ' + n : ''); ['del', 'export'].forEach(k => { f.querySelector('[data-npk=' + k + ']').disabled = !n; });
        }
        function drawEdit() {
            const ta = (k, t) => '<div class="npk-t"><span>' + t + '</span><button type="button" data-npk="wipe" data-k="' + k + '">清空</button></div><textarea class="npk-f" data-k="' + k + '" aria-label="' + t + '" spellcheck="false">' + esc(ed[k]) + '</textarea>';
            page.classList.remove('is-pick');
            page.innerHTML = headHtml(ed._new ? '新增預設包' : '修改預設包')
                + '<div class="npk-ed"><div class="npk-l"><button type="button" class="npk-pic" data-npk="repic" aria-label="更換預覽圖"><span class="npk-words">尚無預覽圖</span></button><div class="npk-two">' + btn('repic', '更換圖片', 'image') + btn('paint', '生成預覽', 'wand-magic-sparkles') + '</div></div>'
                + '<div class="npk-r"><input class="npk-f npk-name" data-k="name" aria-label="名稱" placeholder="名稱" value="' + esc(ed.name) + '"><div class="npk-tabs">' + [['char', '角色'], ['item', '物品'], ['args', '參數']].concat((ed.chars || []).length ? [['folk', '圖中人物']] : []).map(t => '<button type="button" data-npk="tab" data-t="' + t[0] + '"' + (tab === t[0] ? ' class="is-on"' : '') + '>' + t[1] + '</button>').join('') + '</div>'
                + (tab === 'args'
                    ? '<div class="npk-folk"><div class="npk-g"><label><span>採樣器</span><select class="npk-f" data-k="sampler">' + [...new Set(SAMPLERS.concat(ed.sampler))].map(o => '<option' + (o === ed.sampler ? ' selected' : '') + '>' + esc(o) + '</option>').join('') + '</select></label><label><span>CFG</span><input class="npk-f" type="number" min="1" max="20" step="0.1" data-k="scale" value="' + esc(ed.scale) + '"></label><label><span>步數</span><input class="npk-f" type="number" min="1" max="50" step="1" data-k="steps" value="' + esc(ed.steps) + '"></label><label><span>內建負詞</span><select class="npk-f" data-k="ucPreset">' + UC.map((t, i) => '<option value="' + i + '"' + (+ed.ucPreset === i ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></label><label><span>CFG Rescale</span><input class="npk-f" type="number" min="0" max="1" step="0.02" data-k="cfgRescale" value="' + esc(ed.cfgRescale) + '"></label><label><span>噪點排程</span><select class="npk-f" data-k="noiseSchedule">' + [...new Set(NOISE.concat(ed.noiseSchedule))].map(o => '<option' + (o === ed.noiseSchedule ? ' selected' : '') + '>' + esc(o) + '</option>').join('') + '</select></label><label><span>多樣化</span><select class="npk-f" data-k="skipOn"><option value="1"' + (ed.skipCfg > 0 ? ' selected' : '') + '>開啟</option><option value="0"' + (ed.skipCfg > 0 ? '' : ' selected') + '>關閉</option></select></label></div>' + (ed.model ? '<div class="npk-from">原圖模型：' + esc(ed.model) + '</div>' : '') + '</div>'
                    : tab === 'folk' ? '<div class="npk-folk"><div class="npk-from">僅用於生成預覽，不會加入劇情插圖。</div>' + ed.chars.map((q, i) => '<div class="npk-t"><span>人物 ' + (i + 1) + '</span><button type="button" data-npk="dropFolk" data-i="' + i + '">移除</button></div><textarea class="npk-f" data-folk="' + i + '" aria-label="人物 ' + (i + 1) + '" spellcheck="false">' + esc(q.p) + '</textarea>').join('') + '</div>'
                    : ta(tab + 'BasePrompt', '底詞') + ta(tab + 'NegPrompt', '負詞')) + '</div></div>'
                + '<div class="npk-foot">' + (ed._new ? '' : btn('delOne', '刪除', 'trash-can', 'is-bad is-ico') + btn('dup', '複製', 'copy', 'is-ico')) + '<span class="npk-sp npk-wide"></span>' + (ed.id === nai.packId ? btn('save', '儲存', 'check', 'is-main') : btn('save', '儲存') + btn('saveUse', '儲存並套用', 'check', 'is-main')) + '</div>'
                + dropHtml('放開以更換圖片');
            const el = $('.npk-l .npk-pic'); if (ed._img) { const im = doc.createElement('img'); im.alt = ''; im.src = ed._img; el.replaceChildren(im); } else if (ed.thumbId) fillPic(el, ed.thumbId);
            if (busy) setBusy(true);
        }
        function startEdit(p, from) { ed = Object.assign({ name: '' }, clone(p || {}), fieldsOf(p), { _new: !p || !byId(p.id), _img: '', _from: from || 'wall' }); if (!ed.id) ed.id = newId(); ed._was = JSON.stringify(ed); tab = (!ed.charBasePrompt && ed.itemBasePrompt) ? 'item' : 'char'; openPage('edit'); }
        function grab() { page.querySelectorAll('[data-k]').forEach(e => { if (!e.matches('input,textarea,select')) return; const k = e.dataset.k; ed[k] = k === 'scale' ? num(e.value, 5) : k === 'steps' ? Math.round(num(e.value, 28)) : k === 'ucPreset' ? parseInt(e.value) : k === 'cfgRescale' ? Math.max(0, Math.min(1, num(e.value, BLANK.cfgRescale))) : e.value; if (k === 'skipOn') { delete ed.skipOn; ed.skipCfg = e.value === '1' ? (ed.skipCfg > 0 ? ed.skipCfg : BLANK.skipCfg) : 0; } }); page.querySelectorAll('[data-folk]').forEach(e => { const q = ed.chars[+e.dataset.folk]; if (q) q.p = e.value; }); }
        const dirty = () => { grab(); return JSON.stringify(Object.assign({}, ed, { _was: undefined })) !== JSON.stringify(Object.assign(JSON.parse(ed._was), { _was: undefined })); };
        // 存編輯中的那包；回存好的那包（存不進去＝null）
        async function commit(use) {
            grab(); const me = ed, p = {}; Object.keys(me).forEach(k => { if (k[0] !== '_') p[k] = typeof me[k] === 'string' ? me[k].trim() : me[k]; });
            p.name = p.name || suggestName(p); const oldThumb = p.thumbId; if (me._img) { const t = await saveThumb(me._img); if (t) { p.thumbId = t; p.fromImage = true; } }
            const ok = change(() => { const i = list.findIndex(q => q.id === p.id); if (i < 0) list.unshift(p); else list[i] = p; if (use || p.id === nai.packId) applyFields(p); });
            if (!ok) return null; if (oldThumb && oldThumb !== p.thumbId) dropThumbs([oldThumb]); return p;
        }
        // 圖庫裡的縮圖：清單上已經沒人用才刪（複製出來的兩包會共用同一張）
        const dropThumbs = ids => { try { flushThumbs(ids.filter(t => t && !list.some(p => p.thumbId === t))); } catch (e) {} };

        // ── 提示條＋復原刪除 ──
        // 復原只把刪掉的那幾包放回去，不整份倒帶：刪完又套用、又加圖，那些照留。時限內提示條換了別的字，「復原刪除」也還在
        function msg(t) { const m = $('.npk-msg'); clearTimeout(msgT); if (!m) return; m.firstChild.textContent = t; m.lastChild.hidden = !undo || view !== 'wall'; m.hidden = false; msgT = setTimeout(undoBar, 3200); }
        function undoBar() { clearTimeout(msgT); const m = $('.npk-msg'); if (!m) return; const on = undo && view === 'wall'; m.hidden = !on; if (on) { m.firstChild.textContent = undo.text; m.lastChild.hidden = false; } }
        function finishUndo() { clearTimeout(undoT); const u = undo; undo = null; if (u) { dropThumbs(u.gone.map(q => q[1].thumbId)); undoBar(); } }
        function removeNow(ids, text) {
            finishUndo(); const was = { packId: nai.packId, routes: clone((IM() && IM().getRoutes && IM().getRoutes()) || {}) }, gone = list.map((p, i) => [i, p]).filter(q => ids.includes(q[1].id));
            if (!change(() => { unlink(ids); for (let i = list.length - 1; i >= 0; i--) if (ids.includes(list[i].id)) list.splice(i, 1); if (!byId(nai.packId)) applyFields(null); })) return false;
            undo = { gone, was, after: clone((IM() && IM().getRoutes && IM().getRoutes()) || {}), text }; undoT = setTimeout(finishUndo, UNDO_MS); return true;
        }
        function undoRemove() {
            const u = undo; if (!u) return; const M = IM();
            if (!change(() => {
                u.gone.forEach(q => { if (!byId(q[1].id)) list.splice(Math.min(q[0], list.length), 0, q[1]); }); if (!byId(nai.packId) && byId(u.was.packId)) applyFields(byId(u.was.packId));
                if (M && M.USES && M.setRoute) { const now = M.getRoutes(); M.USES.forEach(x => { const a = u.was.routes[x.id] || {}, b = u.after[x.id] || {}, n = now[x.id] || {}, d = {}; ['conn', 'nsfwConn'].forEach(k => { if ((a[k] || '') !== (b[k] || '') && (n[k] || '') === (b[k] || '')) d[k] = a[k] || ''; }); if (Object.keys(d).length) M.setRoute(x.id, d); }); }
            })) return;
            clearTimeout(undoT); undo = null; draw();
        }
        async function remove(ids) {
            const used = ids.map(byId).filter(Boolean).map(p => [p, usedBy(p.id)]).filter(q => q[1].length);
            if (used.length && !await A.confirm('以下預設包仍在使用：\n' + used.map(q => '「' + (q[0].name || '未命名') + '」：' + few(q[1], 5).join('、')).join('\n') + '\n\n確定要刪除？', { danger: true, okText: '刪除' })) return;
            if (!removeNow(ids, '已刪除 ' + ids.length + ' 個預設包') || !page) return; sel = null; ed = null; openPage('wall');
        }
        const use = id => { const p = byId(id); if (!p || !change(() => applyFields(p))) return; if (view === 'wall') marks(); msg('已套用「' + (p.name || '未命名') + '」'); };

        // ── 加圖 ──
        async function takeImages(files) {
            const L = Array.from(files || []).filter(f => /^image\//.test(f.type) || /\.(png|webp|jpe?g)$/i.test(f.name || '')); if (!L.length) { msg('請選擇圖片檔案'); return; }
            if (view === 'edit') {
                grab(); const me = ed, q = await readImage(L[0]); if (ed !== me || !page) return; if (!q.img) { msg('無法讀取圖片'); return; }
                const empty = same(fieldsOf(ed), BLANK), fill = q.r && (empty || await A.confirm('這張圖片包含提示詞與參數，是否一併取代目前內容？', { okText: '一併取代', cancelText: '僅更換圖片', danger: false, dismissible: false })); if (ed !== me || !page) return;
                grab(); ed._img = q.img; if (fill) { fillRecipe(ed, q.r); if (!ed.name.trim()) ed.name = suggestName(ed, L[0]); tab = 'char'; } drawEdit(); msg(q.r ? '已更換圖片，儲存後生效' : '已更換預覽圖，圖片未含提示詞'); return;
            }
            const add = []; let no = 0; for (let i = 0; i < L.length; i++) { if (L.length > 1) msg('讀取中 ' + (i + 1) + '/' + L.length); const q = await readImage(L[i]); if (!q.img) { no++; continue; } const p = Object.assign({ id: newId(), name: '' }, BLANK); if (q.r) fillRecipe(p, q.r); p.name = suggestName(p, L[i]); add.push({ p, q }); }
            if (!add.length) { msg('無法讀取圖片'); return; }
            if (add.length === 1 && !add[0].q.r) { startEdit(add[0].p, 'wall'); ed._img = add[0].q.img; drawEdit(); msg('圖片未含提示詞，已設為預覽圖'); return; }
            for (const a of add) { const t = await saveThumb(a.q.img); if (t) { a.p.thumbId = t; a.p.fromImage = true; } }
            if (!change(() => { list.unshift(...add.map(a => a.p)); })) return; if (!page) return;
            const bare = add.filter(a => !a.q.r).length; openPage('wall'); $('.npk-wall').scrollTop = 0; msg('已加入 ' + add.length + ' 個預設包' + (bare ? '，' + bare + ' 張圖片未含提示詞' : '') + (no ? '，' + no + ' 張無法讀取' : ''));
        }
        // 用編輯中的內容畫一張當預覽圖：走 NAI 那條真的生圖，不動存好的設定
        const setBusy = on => { busy = on; const e = $('.npk-l .npk-pic'), b = $('[data-npk=paint]'); if (e) e.classList.toggle('is-busy', on); if (b) b.disabled = on; };
        async function paint() {
            if (busy) return; grab(); const me = ed, M = IM(), v = s => (container.querySelector(s) || {}).value, item = tab === 'item'; if (!M || !M._genNovelAI) return;
            setBusy(true); msg('正在生成預覽圖');
            try {
                const cfg = Object.assign({}, M.config.novelai, fieldsOf(ed), { token: (v('#img-nai-token') || '').trim(), url: (v('#img-nai-url') || '').trim(), model: v('#img-nai-model') || (M.config.novelai || {}).model });
                // 底詞裡已經寫了人、或圖中有分開寫的人物：照原樣送，不再補一個示範人物
                const folk = item ? [] : (ed.chars || []).filter(q => q.p.trim()), own = folk.length || HAS_FIGURE.test(ed.charBasePrompt), wide = ed.width > ed.height * 1.15, tall = ed.height > ed.width * 1.15;
                const opt = { _naiCfg: cfg, width: wide ? 1216 : tall ? 832 : 768, height: wide ? 832 : tall ? 1216 : 768 }; if (own) Object.assign(opt, { raw: true, negativePrompt: ed.charNegPrompt, _naiChars: folk, _naiCoords: ed.useCoords });
                const url = await M._genNovelAI(item ? 'a ceramic cup' : own ? ed.charBasePrompt : PREVIEW_SUBJECT, item ? 'item' : 'char', opt);
                const img = url ? await shrink(await (await fetch(url)).blob()) : ''; if (ed !== me || !page) return;
                if (!img) { msg('未能生成預覽圖，請檢查節點與 Token'); return; } grab(); ed._img = img; busy = false; drawEdit(); msg('已生成預覽圖，儲存後生效');
            } catch (e) { if (page) msg('未能生成預覽圖：' + String((e && e.message) || e).slice(0, 80)); } finally { if (ed === me && page) setBusy(false); else busy = false; }
        }

        // ── 匯入、匯出（檔案格式照舊：aurelia_nai_presets v1，預覽圖一起放進去）──
        async function exportPacks(L) {
            const out = []; for (const p of L) { let pv = ''; if (p.thumbId) pv = await thumbOf(p.thumbId); out.push(Object.assign({ name: p.name }, fieldsOf(p), { model: p.model || '', chars: p.chars, useCoords: p.useCoords, width: p.width, height: p.height, preview: pv || '' })); }
            const a = doc.createElement('a'), d = new Date(); a.href = URL.createObjectURL(new Blob([JSON.stringify({ type: 'aurelia_nai_presets', version: 1, presets: out }, null, 2)], { type: 'application/json' })); a.download = 'NAI預設包_' + d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0') + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); msg('已匯出 ' + out.length + ' 個預設包');
        }
        async function importFile(file) {
            let arr = null; try { const j = JSON.parse((await file.text()).replace(/^\uFEFF/, '')); arr = Array.isArray(j) ? j : j.presets; } catch (e) {}
            arr = (Array.isArray(arr) ? arr : []).filter(p => p && typeof p === 'object' && String(p.name || '').trim()); if (!arr.length) { msg('檔案中沒有預設包'); return; }
            const nm = s => String(s || '').trim(), dup = arr.filter(p => list.some(q => nm(q.name) === nm(p.name))).length, over = dup > 0 && await A.confirm('有 ' + dup + ' 個預設包與現有名稱相同。', { okText: '覆蓋同名', cancelText: '保留兩份', danger: false, dismissible: false }), add = [], gone = [];
            for (const r of arr) { const p = { id: newId(), name: nm(r.name).slice(0, 60) }, t = k => String(r[k] == null ? '' : r[k]).trim(); ['charBasePrompt', 'charNegPrompt', 'itemBasePrompt', 'itemNegPrompt', 'model'].forEach(k => { p[k] = t(k); }); p.sampler = t('sampler') || BLANK.sampler; p.scale = num(r.scale, 5); p.steps = Math.round(num(r.steps, 28)); p.ucPreset = Math.max(0, Math.min(2, Math.round(num(r.ucPreset, 1)))); p.cfgRescale = Math.max(0, Math.min(1, num(r.cfgRescale, BLANK.cfgRescale))); p.noiseSchedule = NOISE.includes(r.noiseSchedule) ? r.noiseSchedule : 'karras'; p.skipCfg = num(r.skipCfg, BLANK.skipCfg); if (Array.isArray(r.chars)) { p.chars = r.chars.filter(q => q && typeof q.p === 'string').slice(0, 6).map(q => ({ p: q.p, n: String(q.n || ''), x: num(q.x, 0.5), y: num(q.y, 0.5) })); p.useCoords = !!r.useCoords; } if (num(r.width, 0)) p.width = num(r.width, 0); if (num(r.height, 0)) p.height = num(r.height, 0); if (typeof r.preview === 'string' && /^data:image\//.test(r.preview)) { const i = await saveThumb(r.preview); if (i) { p.thumbId = i; p.fromImage = true; } } add.push(p); }
            if (!change(() => add.forEach(p => { const i = over ? list.findIndex(q => nm(q.name) === p.name) : -1; if (i >= 0) { gone.push(list[i].thumbId); p.id = list[i].id; list[i] = p; if (p.id === nai.packId) applyFields(p); return; } let n = 2; const base = p.name; while (list.some(q => nm(q.name) === p.name)) p.name = base + ' ' + (n++); list.push(p); }))) return;
            dropThumbs(gone); if (!page) return; openPage('wall'); msg('已匯入 ' + add.length + ' 個預設包');
        }

        // ── 動作 ──
        async function back() {
            if (!page) return;
            if (view === 'edit') { if (dirty() && !await A.confirm(ASK_LEAVE, ASK_OPT)) return; const f = ed._from; ed = null; if (f === 'now') closePage(); else openPage('wall'); return; }
            if (sel) { sel = null; draw(); return; } closePage();
        }
        const ACT = {
            back, wall: () => { sel = null; openPage('wall'); }, editNow: () => { const p = byId(nai.packId); if (p) startEdit(p, 'now'); },
            pick: () => { sel = sel ? null : new Set(); draw(); }, all: () => { sel = sel.size === list.length ? new Set() : new Set(list.map(p => p.id)); marks(); }, del: () => remove([...sel]), export: () => exportPacks(list.filter(p => sel.has(p.id))),
clear: async () => { const n = list.length; if (!await A.confirm('確定要清空全部 ' + n + ' 個預設包？', { danger: true, okText: '清空全部' })) return; if (removeNow(list.map(p => p.id), '已清空 ' + n + ' 個預設包') && page) { sel = null; draw(); } },
            card: id => { if (!sel) { use(id); return; } if (sel.has(id)) sel.delete(id); else sel.add(id); marks(); }, edit: id => startEdit(byId(id), 'wall'),
            add: () => { const f = $('.npk-file'); f.multiple = true; f.click(); }, repic: () => { const f = $('.npk-file'); f.multiple = false; f.click(); }, blank: () => { startEdit(null, 'wall'); const e = $('.npk-name'); if (e && !(A.isTouchKeyboard && A.isTouchKeyboard())) e.focus({ preventScroll: true }); }, import: () => $('.npk-json').click(),
            dropFolk: (id, b) => { grab(); ed.chars.splice(+b.dataset.i, 1); if (!ed.chars.length) tab = 'char'; drawEdit(); },
            tab: (id, b) => { grab(); tab = b.dataset.t; drawEdit(); }, wipe: (id, b) => { const t = $('textarea[data-k="' + b.dataset.k + '"]'); if (t) t.value = ''; }, paint,
            save: async () => { const f = ed._from, p = await commit(false); if (!p || !page) return; ed = null; if (f === 'now') { closePage(); A.toastr.success('已儲存「' + p.name + '」'); } else { openPage('wall'); msg('已儲存「' + p.name + '」'); } },
            saveUse: async () => { const p = await commit(true); if (!p) return; ed = null; closePage(); A.toastr.success('已套用「' + p.name + '」'); },
// 複本先不存、原本那包也不動：按了儲存才進清單
            dup: () => { grab(); const n = clone(ed), img = ed._img; Object.keys(n).forEach(k => { if (k[0] === '_') delete n[k]; }); n.id = newId(); n.name = (n.name || '未命名') + ' 2'; startEdit(n, 'wall'); ed._img = img; ed._was = '{}'; drawEdit(); msg('目前編輯的是複本，儲存後加入'); }, delOne: () => remove([ed.id]),
            undo: undoRemove
        };
        let acting = false;
        const onAct = async e => {
            const b = e.target.closest('[data-npk]'); if (!b || b.disabled) return; if (held) { held = false; return; } const f = ACT[b.dataset.npk], c = b.closest('[data-id]'); if (!f || acting) return; if (f === paint) { paint(); return; }   // 等圖的時候其他鈕照常能按
            acting = true; try { await f(c && c.dataset.id, b); } catch (err) { console.warn('[預設包]', err); } finally { acting = false; }
        };
        if (now) now.addEventListener('click', onAct);
        function bind() {
            page.addEventListener('click', onAct);
            page.addEventListener('change', e => { const t = e.target; if (!t.matches('.npk-file, .npk-json')) return; const L = Array.from(t.files || []), js = t.matches('.npk-json'); t.value = ''; if (L.length) (js ? importFile(L[0]) : takeImages(L)); });
            // 長按卡片＝開始選取
            page.addEventListener('pointerdown', e => { held = false; const c = e.target.closest('.npk-c .npk-pic'); if (!c || sel) return; const id = c.closest('[data-id]').dataset.id, x = e.clientX, y = e.clientY; let t = 0; const off = () => { clearTimeout(t); ['pointermove', 'pointerup', 'pointercancel'].forEach(k => doc.removeEventListener(k, k === 'pointermove' ? mv : off)); }, mv = q => { if (Math.hypot(q.clientX - x, q.clientY - y) > 8) off(); }; t = setTimeout(() => { off(); if (!page || view !== 'wall') return; held = true; sel = new Set([id]); draw(); setTimeout(() => { held = false; }, 600); }, 480); doc.addEventListener('pointermove', mv); doc.addEventListener('pointerup', off); doc.addEventListener('pointercancel', off); });
            page.addEventListener('contextmenu', e => { if (e.target.closest('.npk-pic')) e.preventDefault(); });
            let n = 0; const files = e => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files'), drag = on => page && page.classList.toggle('is-drag', on);
            page.addEventListener('dragenter', e => { if (!files(e) || sel) return; e.preventDefault(); n++; drag(true); }); page.addEventListener('dragover', e => { if (files(e)) e.preventDefault(); }); page.addEventListener('dragleave', () => { if (--n <= 0) { n = 0; drag(false); } });
            page.addEventListener('drop', e => { if (!files(e)) return; e.preventDefault(); n = 0; drag(false); if (sel) return; const L = Array.from(e.dataTransfer.files), j = L.find(f => /\.json$/i.test(f.name)); if (j && view === 'edit') msg('請返回預設包頁面再匯入檔案'); else if (j) importFile(j); else takeImages(L); });
        }

        // ── 第一次打開新版：原本填在頁面上的底詞、負詞、參數收成一包 ──
        list.forEach(p => { if (p && !p.id) p.id = newId(); });
        if (nai.packId === undefined) {
            const cur = fieldsOf(nai), hit = list.find(p => same(fieldsOf(p), cur)), used = !!nai.token || list.length > 0 || ['charBasePrompt', 'charNegPrompt', 'itemBasePrompt', 'itemNegPrompt'].some(k => String(cur[k]).trim());
            if (hit) nai.packId = hit.id; else if (used) { const p = Object.assign({ id: newId(), name: '原本的設定' }, cur); list.unshift(p); nai.packId = p.id; } else nai.packId = '';
            if (used && !persist()) nai.packId = nai.packId || '';
        }
        paintNow();
        window._naiPackNow = paintNow;   // 用途表改了分配：卡片上的「用在哪」跟著換
    }

    const api = { wire };
    window.OS_SETTINGS_NAIPACK = api;
    try { win.OS_SETTINGS_NAIPACK = api; } catch (e) {}
})();
