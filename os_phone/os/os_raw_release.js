// ----------------------------------------------------------------
// [檔案] os_raw_release.js（素顏企劃：首張單曲做實體 CD）
//   錄音室抽屜「首張單曲」那行「做 CD」開這支，蓋在錄音室上面一層。
//   畫面和互動照 Nova 的錄音室控音台小樣（D:/Vproject/RAW_PANEL_LAB/raw_v2.html）原樣搬：定價（三種壓製規格＋價格拉桿＋市場反應錶）→
//   驗貨（3D CD 盒拖曳旋轉、成員小卡翻面、禮盒內容）→ 發行（首週宣傳方案、蓋章發售）→ 首週戰報。錄音、封面兩步遊戲錄音室已經有，沒搬。
//   搬過來改的地方：class／id 前綴 rawa→rrl（遊戲本體也用 rawa-）、假團員換成真的團員和小卡、封面換主打封面、曲目換主打＋B 面、
//   銷量交給規則層 OS_RAW.cdForecast／releaseCd（照小樣的公式再加粉絲數、主打分數、MV 評級、通路抽成），
//   滑鼠視差的監聽關掉時拆掉；提示走遊戲的 toast；小樣的合成音效沒搬。
//   open(host, o) → { close }。o：{ R, members, center, cover（網址）, cardPic(m)→Promise<html>, albumPic(k 'group'|'theme')→Promise<html>（拍過專輯視覺照才給）, noteOf(m)→{ text, sign }|null, esc, fa, toast, onDone(res), onClose }
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const STEP_ORDER = ['pricing', 'inspect', 'release'];
    const STEP_META = { pricing: { name: '定價' }, inspect: { name: '驗貨' }, release: { name: '發行' } };
    const PACK_LOOK = { jewel: 'is-jewel', photobook: 'is-photobook', holo: 'is-holo' };
    const BOX_ITEMS = [
        { name: '印刷 CD＋壓克力盒', desc: '封面同步盤面印刷、內含側標與封底曲目表', minTier: 1, badge: '全版本' },
        { name: '摺疊歌詞手記', desc: '收錄成員手寫副歌註記與錄音室幕後紀錄', minTier: 1, badge: '全版本' },
        { name: '成員小卡組', desc: '平裝隨機 1 張／精裝隨機 2 張／禮盒全員整套附雷射膜', minTier: 1, badge: '全員' },
        { name: '64P 概念寫真冊', desc: '排練室與深夜錄音棚實拍寫真，硬殼精裝裝幀', minTier: 2, badge: '精裝以上' },
        { name: '摺疊海報＋貼紙組', desc: 'A2 折疊概念海報配成員塗鴉手繪貼紙', minTier: 2, badge: '精裝以上' },
        { name: '磁吸禮盒＋壓克力立牌', desc: '燙金磁吸收藏外箱、全員小立牌與預購雙人拍立得', minTier: 3, badge: '禮盒限定' },
    ];
    // 專輯視覺照（12-13，錄音室小卡桌拍的）：拍過才收進精裝、禮盒，格子裡放那張照片（o.albumPic(k)）
    const AL_ITEMS = [
        { k: 'group', name: '團體明信片', desc: '全員穿定裝的團體照，背面全員親簽＋一句團體的話', minTier: 2, badge: '精裝以上' },
        { k: 'theme', name: '主題視覺照', desc: '照主打意境拍的概念照，背面印一句歌詞', minTier: 2, badge: '精裝以上' },
    ];
    const ROLE_EN = { 主唱: 'MAIN VOCAL', 主舞: 'MAIN DANCER', 門面: 'VISUAL', Rap: 'RAPPER' };
    const ROTS = ['-5deg', '-1.8deg', '1.8deg', '5deg', '-3deg', '3deg', '-4deg', '4deg'];

    function open(host, o) {
        const R = o.R, esc = o.esc || (x => String(x == null ? '' : x)), fa = o.fa || (n => `<i class="fa-solid ${n}" aria-hidden="true"></i>`);
        const st = R.get(), main = st.demo.song, sg = R.single ? R.single() : { main, b: [] };
        const title = (main && main.title) || '首張單曲';
        const members = (o.members || st.members).slice(0, 8), n = members.length;
        const center = members.find(m => m.id === o.center) || members[0];
        const done = R.releaseOf ? R.releaseOf() : null;
        const state = { desk: done ? 'release' : 'pricing', packId: (done && done.pack) || 'photobook', price: (done && done.price) || 180, promoId: (done && done.promo) || 'poster', inspectMode: 'cd', caseOpened: false, rotX: -10, rotY: 24, cdZoom: 1 };
        const cover = o.cover || '';
        const T = win.OS_RAW_TEAM || window.OS_RAW_TEAM, group = T ? T.name() : '素顏企劃 RAW', tc = T && T.color();
        const tracks = [title].concat((sg.b || []).map(x => x.title || '')).filter(Boolean);
        const img = (id, cls) => cover ? `<img id="${id}" class="${cls} is-filter-0" src="${esc(cover)}" alt="" draggable="false" />` : `<span id="${id}" class="${cls} rrl-noart" aria-hidden="true"></span>`;

        const wrap = document.createElement('div');
        wrap.className = 'rrl-host' + (tc ? ' has-team' : '');
        if (tc) wrap.style.setProperty('--rtm', tc.hex);
        wrap.innerHTML = `<div id="rrlRoot" class="rrl" data-scene="${state.desk}">
  <header class="rrl-top">
    <button type="button" class="rrl-back" data-rrl="close" aria-label="回抽屜">${fa('fa-arrow-left')}<span>回抽屜</span></button>
    <div class="rrl-plaque">
      <p class="rrl-plaque-t">${fa('fa-compact-disc')}實體 CD《${esc(title)}》${center && n > 1 ? '・中心位 ' + esc(center.name) : ''}</p>
      <nav class="rrl-steps" aria-label="實體 CD 流程">
        <span class="rrl-steps-ink" aria-hidden="true"></span>
        ${STEP_ORDER.map((d, k) => `${k ? '<i class="rrl-step-line" aria-hidden="true"></i>' : ''}<button type="button" data-desk="${d}" class="rrl-tab-btn"><span class="rrl-tab-inner"><b class="rrl-tab-no">${k + 1}</b><span class="rrl-tab-name">${STEP_META[d].name}</span></span></button>`).join('')}
      </nav>
    </div>
  </header>
  <div class="rrl-viewport">
    <div class="rrl-bgvec" aria-hidden="true">
      <div class="rrl-bgvec-far"><div class="rrl-diag-track"><span class="rrl-diag-band is-plum"></span><span class="rrl-diag-band is-silver"></span><span class="rrl-diag-band is-gold"></span><span class="rrl-diag-band is-rose"></span></div></div>
      <div class="rrl-bgvec-near"><div class="rrl-diag-accent"></div></div>
    </div>
    <main class="rrl-stage">
      <div class="rrl-cd-hero">
        <div class="rrl-cd-carrier">
          <div id="cdStage" class="rrl-cd-stage">
            <div id="cdCase3d" class="rrl-cd-case">
              <div class="rrl-cd-wall-t"></div><div class="rrl-cd-wall-b"></div><div class="rrl-cd-wall-r"></div>
              <div class="rrl-cd-wall-l"><span class="rrl-cd-wall-label">RAW-01 // ${esc(title)}</span></div>
              <div class="rrl-cd-back">
                <div class="rrl-cd-back-head">RAW-01 // DEBUT SINGLE</div>
                <div class="rrl-cd-back-tracks">${tracks.map((t, i) => `${String(i + 1).padStart(2, '0')}. ${esc(t)}${i === 0 ? '（Title）' : ''}`).join('<br />')}</div>
                <div class="rrl-cd-back-foot"><span>${esc(group)}</span><span class="rrl-cd-barcode" aria-hidden="true"></span></div>
              </div>
              <div class="rrl-cd-tray">
                <div class="rrl-cd-spine"><span class="rrl-cd-spine-text">RAW-01 // ${esc(title)}</span></div>
                <div class="rrl-cd-well"><div class="rrl-cd-disc">${img('cdDiscImg', 'rrl-cd-disc-art')}<div class="rrl-cd-disc-holo"></div><div class="rrl-cd-disc-ring"><div class="rrl-cd-spindle"></div></div></div></div>
              </div>
              <div class="rrl-cd-lid">
                <div class="rrl-cd-lid-front">
                  <div class="rrl-cd-spine"><span class="rrl-cd-spine-text">${esc(group)}</span></div>
                  ${img('cdCoverImg', 'rrl-cd-cover')}
                  <div class="rrl-cd-caption"><div class="rrl-cd-sub">1ST SINGLE</div><div class="rrl-cd-title">${esc(title)}</div></div>
                  <div class="rrl-cd-sheen"></div>
                </div>
                <div class="rrl-cd-lid-back">
                  <div class="rrl-cd-liner-head">《${esc(title)}》製作手記</div>
                  <div class="rrl-cd-liner-body">錄於儲藏室改建的小錄音間。<br />${esc(members.map(m => m.name).join('、'))}，<br />還有唱到第三遍終於打開的副歌。</div>
                  <div class="rrl-cd-liner-foot">PRODUCED BY RAW AGENCY</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <section id="viewCdFull" class="rrl-cd-full" hidden>
        <div class="rrl-cd-topbar rrl-enter" data-i="0">
          <div class="rrl-step-badge"><span>成品驗貨・拖曳旋轉把玩</span><span id="cdSpecSummary" class="rrl-step-summary"></span></div>
          <div class="rrl-inspect-tabs" role="tablist" aria-label="驗貨項目">
            <button type="button" data-imode="cd" class="rrl-inspect-tab is-active">CD 實體</button>
            <button type="button" data-imode="cards" class="rrl-inspect-tab">成員小卡 (${n})</button>
            <button type="button" data-imode="box" class="rrl-inspect-tab">禮盒配置</button>
          </div>
          <div id="cdMatTools" class="rrl-mat-tools">
            <button id="btnOpenCase" type="button" class="rrl-mini-btn">${fa('fa-compact-disc')}<span id="openCaseText">打開 CD 盒</span></button>
            <button id="btnResetAngle" type="button" class="rrl-mini-btn" aria-label="回正角度與倍率">${fa('fa-rotate-left')}</button>
          </div>
        </div>
        <div id="pcStage" class="rrl-pc-stage" hidden><div id="pcRuleBadge" class="rrl-pc-rule"></div><div id="pcFan" class="rrl-pc-fan"></div></div>
        <div id="boxStage" class="rrl-box-stage" hidden><div id="boxRuleBadge" class="rrl-pc-rule"></div><div id="boxGrid" class="rrl-box-grid"></div></div>
        <div class="rrl-inspect-dock rrl-enter" data-i="2">
          <button type="button" class="rrl-dock-btn" data-go="pricing">${fa('fa-arrow-left')}<span>改定價</span></button>
          <button type="button" class="rrl-dock-btn is-gold" data-go="release"><span>確認無誤・前往發行</span>${fa('fa-arrow-right')}</button>
        </div>
      </section>
      <section id="viewPricing" class="rrl-price-scene" hidden>
        <div class="rrl-scene-head rrl-enter" data-i="0"><div><div class="rrl-scene-title"><span>壓製規格與定價</span></div></div></div>
        <div class="rrl-price-grid">
          <div class="rrl-pack-shelf rrl-enter" data-i="1"><div class="rrl-shelf-label">挑一種壓製規格</div><div id="packGrid" class="rrl-pack-row has-pick"></div></div>
          <div class="rrl-price-board rrl-enter" data-i="2">
            <div id="priceTag" class="rrl-tag"><span class="rrl-tag-hole" aria-hidden="true"></span><span class="rrl-tag-cap">單張定價</span><span id="priceDisplay" class="rrl-tag-price">ℛ ${state.price}</span></div>
            <div class="rrl-rail">
              <input id="sliderPrice" type="range" min="${R.CD_PRICE[0]}" max="${R.CD_PRICE[1]}" step="10" value="${state.price}" class="rrl-rail-input" aria-label="單張定價" />
              <div class="rrl-rail-scale"><span>ℛ ${R.CD_PRICE[0]}</span><span>ℛ ${R.CD_PRICE[1]}</span></div>
            </div>
            <div class="rrl-gauge">
              <div class="rrl-gauge-face" aria-hidden="true"><div id="demandNeedle" class="rrl-gauge-needle"></div><span class="rrl-gauge-hub"></span></div>
              <div class="rrl-gauge-read"><span class="rrl-gauge-cap">市場反應</span><span id="demandHint" class="rrl-demand is-good">定價親民</span><span id="costMarginText" class="rrl-receipt"></span></div>
            </div>
          </div>
        </div>
        <div class="rrl-scene-nav rrl-enter" data-i="3">
          <button type="button" class="rrl-slant-btn" data-rrl="close"><span>${fa('fa-arrow-left')}回抽屜</span></button>
          <button type="button" class="rrl-slant-btn is-go" data-go="inspect"><span>下一步：全屏驗貨${fa('fa-arrow-right')}</span></button>
        </div>
      </section>
      <section id="viewRelease" class="rrl-step-center" hidden>
        <div id="releaseSetup" class="rrl-sheet rrl-step-card rrl-enter" data-i="0">
          <h2 class="rrl-sheet-title">首週宣傳與發售</h2>
          <div class="rrl-release-card">
            <div class="rrl-release-top"><span>發片總覽</span><span class="rrl-status-pill is-ready">${fa('fa-circle-check')}<span>母帶已壓製</span></span></div>
            <div class="rrl-release-hero">
              ${img('releaseThumb', 'rrl-release-thumb')}
              <div class="rrl-release-info">
                <div class="rrl-release-name">《${esc(title)}》</div>
                <div class="rrl-release-meta">${T && T.named() ? esc(group) + '｜' : ''}${esc(members.map(m => m.name).join('・'))}</div>
                <div class="rrl-chip-row"><span id="releasePackChip" class="rrl-chip"></span><span id="releasePriceChip" class="rrl-chip"></span><span id="releaseBonusSummary" class="rrl-chip"></span></div>
              </div>
            </div>
          </div>
          <div><span class="rrl-field-label">選擇首週宣傳方案</span><div id="promoGrid" class="rrl-promo-list"></div></div>
          <div class="rrl-step-nav">
            <button type="button" class="rrl-paper-btn" data-go="inspect">${fa('fa-arrow-left')}<span>回驗貨</span></button>
            <button id="btnPublish" type="button" class="rrl-paper-btn is-primary">${fa('fa-stamp')}<span>蓋章正式發售</span></button>
          </div>
        </div>
        <div id="resultCard" class="rrl-report rrl-step-card" hidden>
          <div class="rrl-report-head"><div><div class="rrl-report-sub">FIRST WEEK REPORT // 唱片行戰報</div><div class="rrl-report-title">《${esc(title)}》</div></div><div id="resGrade" class="rrl-grade-stamp"></div></div>
          <div class="rrl-kpi-grid">
            <div class="rrl-kpi"><div class="rrl-kpi-l">首週銷量</div><div id="resSales" class="rrl-kpi-v"></div></div>
            <div class="rrl-kpi"><div class="rrl-kpi-l">公司實拿</div><div id="resNet" class="rrl-kpi-v"></div></div>
            <div class="rrl-kpi"><div class="rrl-kpi-l">新增粉絲</div><div id="resFans" class="rrl-kpi-v"></div></div>
          </div>
          <p id="resSummary" class="rrl-report-note"></p>
          <button type="button" class="rrl-paper-btn is-ink" data-rrl="close">回抽屜</button>
        </div>
      </section>
    </main>
  </div>
</div>`;
        host.appendChild(wrap);
        const root = wrap.firstElementChild, $ = (id) => root.querySelector('#' + id);
        root.querySelectorAll('[data-i]').forEach(e => e.style.setProperty('--i', e.dataset.i));   // 小樣的進場錯開（原本寫在 style 屬性）
        let alive = true, cdInertiaRaf = null, parallaxRaf = null, lastPriceShown = state.price, tagSwingAt = 0;
        const raf = (f) => requestAnimationFrame((t) => { if (alive) f(t); });

        const reduceMotion = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        const canAnimate = () => !!Element.prototype.animate && !reduceMotion();
        function rollNumber(el, from, to, fmt, ms) {
            if (!canAnimate()) { el.textContent = fmt(to); return; }
            const t0 = performance.now();
            const step = (now) => { const k = Math.min(1, (now - t0) / (ms || 420)), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(Math.round(from + (to - from) * e)); if (k < 1) raf(step); };
            raf(step);
        }
        function punch(el, scale, ms) { if (el && canAnimate()) el.animate([{ transform: `scale(${scale || 1.12})` }, { transform: 'none' }], { duration: ms || 320, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' }); }
        function positionInk() {
            const active = root.querySelector('.rrl-tab-btn.is-active'), ink = root.querySelector('.rrl-steps-ink');
            if (!active || !ink) return;
            ink.style.setProperty('--ix', `${active.offsetLeft}px`); ink.style.setProperty('--iw', `${active.offsetWidth}px`);
        }
        const pack = () => R.CD_PACKS.find(p => p.id === state.packId) || R.CD_PACKS[1];
        const unit = (p) => R.cdUnitCost ? R.cdUnitCost(p) : p.cost;   // 每盒成本＝規格＋小卡材質（錄音室小卡頁挑的）
        const matNote = () => { const c = R.cardsOf && R.cardsOf(), m = c && R.cardMat ? R.cardMat() : null; return m ? `・小卡${m.name}${m.cost ? ' +ℛ ' + m.cost : ''}` : ''; };

        // ── 驗貨：成員小卡（照小樣的牌組，照片換成錄音室做好的小卡；沒做過就用封面）、禮盒內容
        function renderPhotocards() {
            const p = pack();
            $('pcStage').classList.toggle('is-holo-edition', p.id === 'holo');
            $('pcRuleBadge').textContent = p.id === 'holo' ? `${p.name}：附雷射膜全員 ${n} 張整套收錄・點擊翻面看親簽` : `${p.name}：${n} 款成員小卡隨機封入 ${p.cards} 張・點擊翻面看親簽`;
            const fan = $('pcFan');
            fan.innerHTML = members.map((m, i) => {
                const no = `${String(i + 1).padStart(2, '0')}/${String(n).padStart(2, '0')}`, role = m.id === (center && center.id) && n > 1 ? 'CENTER' : (ROLE_EN[m.role] || 'MEMBER');
                const own = o.noteOf ? o.noteOf(m) : null;   // 錄音室小卡背面寫好的話優先
                const msg = (own && own.text) || (m.profile && m.profile.tagline) || `「《${title}》是我們第一張自己的 CD，謝謝你帶它回家。」`;
                return `<button type="button" class="rrl-pc-card" data-pcm="${esc(m.id)}" data-rot="${ROTS[i % ROTS.length]}">
  <div class="rrl-pc-face rrl-pc-front"><div class="rrl-pc-photo is-tint-${i % 4}"><span class="rrl-pc-pic">${cover ? `<img src="${esc(cover)}" alt="" draggable="false" />` : ''}</span><div class="rrl-pc-holo"></div><span class="rrl-pc-no">${no}</span></div>
  <div class="rrl-pc-foot"><span class="rrl-pc-member">${esc(m.name)}</span><span class="rrl-pc-role">${role}</span></div></div>
  <div class="rrl-pc-face rrl-pc-back"><div class="rrl-pc-back-top">RAW-01 // ${no}</div><p class="rrl-pc-msg">${esc(/^「/.test(msg) ? msg : '「' + msg + '」')}</p><div class="rrl-pc-sign">${esc((own && own.sign) || m.name)}</div></div>
</button>`;
            }).join('');
            fan.querySelectorAll('[data-rot]').forEach(b => b.style.setProperty('--pc-rot', b.dataset.rot));
            if (o.cardPic) members.forEach(m => Promise.resolve(o.cardPic(m)).then(html => {
                const el = fan.querySelector(`[data-pcm="${CSS.escape(m.id)}"] .rrl-pc-pic`);
                if (el && html && alive) { el.innerHTML = html; el.classList.add('is-own'); }
            }).catch(() => {}));
        }
        function renderBoxInclusions() {
            const p = pack();
            $('boxRuleBadge').textContent = `目前版本：${p.name}（單張成本 ℛ ${unit(p)}${matNote()}・話題加成 ×${p.hype.toFixed(2)}）`;
            const items = BOX_ITEMS.concat(o.albumPic ? AL_ITEMS : []);
            $('boxGrid').innerHTML = items.map(item => {
                const inc = p.tier >= item.minTier;
                return `<div class="rrl-box-item${inc ? '' : ' is-locked'}${item.k ? ' is-al' : ''}"${item.k ? ` data-al="${item.k}"` : ''}><div class="rrl-box-item-head"><span>${item.name}</span><span class="rrl-box-tag">${inc ? '已收錄' : item.badge}</span></div>${item.k ? '<div class="rrl-box-al"></div>' : ''}<div class="rrl-box-desc">${item.desc}</div></div>`;
            }).join('');
            if (o.albumPic) AL_ITEMS.forEach(it => Promise.resolve(o.albumPic(it.k)).then(html => {
                const el = $('boxGrid').querySelector(`[data-al="${it.k}"] .rrl-box-al`);
                if (el && html && alive) el.innerHTML = html;
            }).catch(() => {}));
        }
        function setInspectMode(mode) {
            state.inspectMode = mode;
            const inI = state.desk === 'inspect', sub = inI && mode !== 'cd';
            root.classList.toggle('is-inspect-sub', sub);
            $('pcStage').hidden = !(inI && mode === 'cards');
            $('boxStage').hidden = !(inI && mode === 'box');
            $('cdMatTools').hidden = sub;
            root.querySelectorAll('.rrl-inspect-tab').forEach(b => b.classList.toggle('is-active', b.dataset.imode === mode));
            if (inI && mode === 'cards') renderPhotocards();
            if (inI && mode === 'box') renderBoxInclusions();
        }

        // ── 換步驟：3D CD 盒跟著轉到那一步的角度（照小樣）
        function applyDesk(desk) {
            stopCdInertia();
            state.desk = desk;
            root.dataset.scene = desk;
            const cdFull = $('viewCdFull');
            cdFull.hidden = desk !== 'inspect';
            cdFull.classList.toggle('is-inspect', desk === 'inspect');
            if (desk === 'inspect') { $('cdSpecSummary').textContent = `《${title}》・${pack().name}・ℛ ${state.price}`; setInspectMode(state.inspectMode || 'cd'); }
            else { root.classList.remove('is-inspect-sub'); $('pcStage').hidden = true; $('boxStage').hidden = true; }
            $('viewPricing').hidden = desk !== 'pricing';
            $('viewRelease').hidden = desk !== 'release';
            const idx = STEP_ORDER.indexOf(desk);
            root.querySelectorAll('.rrl-tab-btn').forEach(b => { const i = STEP_ORDER.indexOf(b.dataset.desk); b.classList.toggle('is-active', i === idx); b.classList.toggle('is-done', i < idx); });
            positionInk();
            if (desk === 'release') updateReleaseOverview();
        }
        const VIEW_OF = { pricing: 'viewPricing', inspect: 'viewCdFull', release: 'viewRelease' };
        function enterView(desk, dir) {
            const view = $(VIEW_OF[desk]);
            if (!view || reduceMotion()) return;
            view.classList.remove('is-entering', 'is-from-back'); void view.offsetWidth;
            view.classList.add('is-entering'); if (dir < 0) view.classList.add('is-from-back');
            clearTimeout(view._enterTimer); view._enterTimer = setTimeout(() => view.classList.remove('is-entering', 'is-from-back'), 1300);
        }
        const ANGLE = { pricing: [-10, 24], inspect: [-6, -14], release: [-8, 28] };
        function switchDesk(desk) {
            if (!STEP_META[desk]) return;
            if (done && desk !== 'release') return;   // 發行過了：只看戰報
            if (desk === state.desk) { enterView(desk, 1); return; }
            const dir = STEP_ORDER.indexOf(desk) >= STEP_ORDER.indexOf(state.desk) ? 1 : -1;
            applyDesk(desk); enterView(desk, dir);
            if (canAnimate()) { $('cdCase3d').classList.add('is-resetting'); [state.rotX, state.rotY] = ANGLE[desk]; updateCaseTransform(); }
        }

        // ── 3D CD 盒：拖曳旋轉、慣性、滾輪和雙指縮放、雙擊拉近（照小樣）
        function stopCdInertia() { if (cdInertiaRaf) { cancelAnimationFrame(cdInertiaRaf); cdInertiaRaf = null; } }
        function updateCaseTransform() {
            const el = $('cdCase3d');
            el.style.setProperty('--rx', `${state.rotX.toFixed(2)}deg`); el.style.setProperty('--ry', `${state.rotY.toFixed(2)}deg`); el.style.setProperty('--cd-z', state.cdZoom.toFixed(3));
        }
        function initCdDrag() {
            const stage = $('cdStage'), box = $('cdCase3d'), pointers = new Map();
            let dragging = false, activePointer = null, lastX = 0, lastY = 0, velX = 0, velY = 0, pinchStartDist = 0, pinchStartZoom = 1;
            const pinch = () => { const p = Array.from(pointers.values()); return p.length < 2 ? 0 : Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); };
            const inertia = () => {
                stopCdInertia();
                const step = () => {
                    velX *= 0.92; velY *= 0.92;
                    if (!alive || (Math.abs(velX) < 0.05 && Math.abs(velY) < 0.05)) { cdInertiaRaf = null; return; }
                    state.rotY += velY; state.rotX = Math.max(-45, Math.min(45, state.rotX + velX)); updateCaseTransform();
                    cdInertiaRaf = requestAnimationFrame(step);
                };
                cdInertiaRaf = requestAnimationFrame(step);
            };
            stage.addEventListener('pointerdown', (e) => {
                e.preventDefault(); stopCdInertia(); box.classList.remove('is-resetting');
                pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
                try { stage.setPointerCapture(e.pointerId); } catch (x) {}
                if (pointers.size === 2) { dragging = false; pinchStartDist = pinch(); pinchStartZoom = state.cdZoom; return; }
                stage.classList.add('is-dragging'); dragging = true; activePointer = e.pointerId; lastX = e.clientX; lastY = e.clientY; velX = 0; velY = 0;
            });
            stage.addEventListener('pointermove', (e) => {
                if (!pointers.has(e.pointerId)) return;
                pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
                if (pointers.size === 2 && pinchStartDist > 0) { state.cdZoom = Math.max(0.65, Math.min(2.2, pinchStartZoom * (pinch() / pinchStartDist))); updateCaseTransform(); return; }
                if (!dragging || e.pointerId !== activePointer) return;
                const dx = e.clientX - lastX, dy = e.clientY - lastY; lastX = e.clientX; lastY = e.clientY;
                velY = dx * 0.55; velX = -dy * 0.42;
                state.rotY += velY; state.rotX = Math.max(-45, Math.min(45, state.rotX + velX)); updateCaseTransform();
            });
            const end = (e) => {
                if (e) pointers.delete(e.pointerId);
                if (pointers.size < 2) pinchStartDist = 0;
                if (!dragging || (e && e.pointerId !== activePointer)) return;
                dragging = false; activePointer = null; stage.classList.remove('is-dragging');
                if (Math.abs(velX) > 0.25 || Math.abs(velY) > 0.25) inertia();
            };
            stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);
            stage.addEventListener('wheel', (e) => { e.preventDefault(); box.classList.remove('is-resetting'); state.cdZoom = Math.max(0.65, Math.min(2.2, state.cdZoom * (e.deltaY < 0 ? 1.09 : 0.92))); updateCaseTransform(); }, { passive: false });
            stage.addEventListener('dblclick', () => { box.classList.add('is-resetting'); state.cdZoom = state.cdZoom > 1.25 ? 1 : 1.48; updateCaseTransform(); });
        }

        // ── 定價（照小樣）：三種規格、拉桿、市場反應錶；預覽銷量交給規則層
        function renderPackaging(animatePick) {
            const grid = $('packGrid');
            grid.innerHTML = R.CD_PACKS.map(p => `<button type="button" class="rrl-pack-opt${state.packId === p.id ? ' is-active' : ''}" data-pack="${p.id}">
  <span class="rrl-pack-badge">PICK</span><span class="rrl-spec ${PACK_LOOK[p.id]}" aria-hidden="true"></span><span class="rrl-pack-name">${p.name}</span>
  <span class="rrl-pack-incl">${p.incl}</span><span class="rrl-pack-meta"><span>成本 ℛ ${unit(p)}</span><span>話題 ×${p.hype.toFixed(2)}</span></span></button>`).join('');
            if (animatePick && canAnimate()) {
                const picked = grid.querySelector('.rrl-pack-opt.is-active');
                if (picked) picked.animate([{ transform: 'rotate(-8deg) translateY(-26px) scale(1.18)' }, { transform: 'rotate(-2deg) translateY(-12px) scale(1.04)' }], { duration: 420, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' });
            }
            updatePricing();
        }
        function priceToDeg(price, cost) { const r = price / Math.max(1, cost), c = Math.max(0.8, Math.min(3.6, r)); return -85 + ((c - 0.8) / 2.8) * 170; }
        function updatePricing() {
            const p = pack(), cost = unit(p), margin = state.price - cost, priceEl = $('priceDisplay');
            if (state.price !== lastPriceShown) {
                rollNumber(priceEl, lastPriceShown, state.price, v => `ℛ ${v}`, 220); lastPriceShown = state.price;
                const now = performance.now();
                if (canAnimate() && now - tagSwingAt > 140) { tagSwingAt = now; $('priceTag').animate([{ transform: 'rotate(-5deg)' }, { transform: 'rotate(3deg)' }, { transform: 'rotate(-1deg)' }, { transform: 'none' }], { duration: 560, easing: 'ease-out' }); }
            } else priceEl.textContent = `ℛ ${state.price}`;
            $('costMarginText').textContent = `成本 ℛ ${cost} ・ 毛利 ${margin >= 0 ? '+ℛ ' + margin : '-ℛ ' + Math.abs(margin)}`;
            $('demandNeedle').style.setProperty('--deg', `${priceToDeg(state.price, cost).toFixed(1)}deg`);
            const hint = $('demandHint'), prev = hint.textContent;
            if (margin <= 0) { hint.textContent = '賠本倒貼'; hint.className = 'rrl-demand is-bad'; }
            else if (state.price <= cost * 1.9) { hint.textContent = '定價親民・好賣'; hint.className = 'rrl-demand is-good'; }
            else if (state.price <= cost * 2.8) { hint.textContent = '利潤均衡'; hint.className = 'rrl-demand is-mid'; }
            else { hint.textContent = '偏貴・靠死忠粉'; hint.className = 'rrl-demand is-bad'; }
            if (prev && prev !== hint.textContent) punch(hint, 1.25, 360);
        }
        // ── 發行（照小樣）：總覽、宣傳方案、蓋章；發行過的直接看戰報
        function updateReleaseOverview() {
            const p = pack(), f = R.cdForecast(state.packId, state.price, state.promoId);
            $('releasePackChip').textContent = p.name;
            $('releasePriceChip').textContent = `售價 ℛ ${state.price}`;
            $('releaseBonusSummary').textContent = `作品品質 ×${f.qualityMult.toFixed(2)}${f.mvB ? '・MV 加成' : ''}`;
            renderPromos();
        }
        function renderPromos() {
            const money = R.get().money;
            $('promoGrid').innerHTML = R.CD_PROMOS.map(p => `<button type="button" class="rrl-promo-opt${state.promoId === p.id ? ' is-active' : ''}" data-promo="${p.id}"${p.cost > money ? ' disabled' : ''}>
  <div><div class="rrl-promo-title">${p.name}</div><div class="rrl-promo-desc">${p.desc}${p.cost > money ? '（帳上不夠）' : ''}</div></div><span class="rrl-promo-cost">${p.cost === 0 ? '免費' : 'ℛ ' + p.cost}</span></button>`).join('');
        }
        function showResult(r, f) {
            $('releaseSetup').hidden = true; $('resultCard').hidden = false;
            $('resGrade').textContent = r.grade;
            const sales = $('resSales'), net = $('resNet'), fans = $('resFans');
            rollNumber(sales, 0, r.sales, v => `${v.toLocaleString()} 張`, 900);
            rollNumber(net, 0, r.net, v => `${v >= 0 ? '+ℛ ' : '-ℛ '}${Math.abs(v).toLocaleString()}`, 900);
            rollNumber(fans, 0, r.fans, v => `+${v.toLocaleString()}`, 900);
            const P = R.CD_PACKS.find(x => x.id === r.pack) || pack(), M = R.CD_PROMOS.find(x => x.id === r.promo) || R.CD_PROMOS[0];
            $('resSummary').textContent = `「${P.name}」搭配「${M.name}」，首週賣出 ${r.sales.toLocaleString()} 張；唱片行和通路抽成 ${Math.round(R.CD_CHANNEL_CUT * 100)}%，公司實拿已結算進帳本。${r.cardsPrinted ? `盒裡一共塞了 ${r.cardsPrinted.toLocaleString()} 張${(R.CARD_MATS.find(x => x.id === r.mat) || {}).name || ''}小卡。` : ''}`;
            punch($('resGrade'), 1.35, 520);
        }
        function publishSingle() {
            const r = R.releaseCd(state.packId, state.price, state.promoId);
            if (!r.ok) { if (o.toast) o.toast(r.why, 'bad'); return; }
            showResult(r.release, r.forecast);
            root.querySelectorAll('.rrl-tab-btn').forEach(b => { b.disabled = b.dataset.desk !== 'release'; });
            if (o.toast) o.toast('首張單曲正式上架', 'good');
            if (o.onDone) o.onDone(r);
        }

        // ── 滑鼠空間視差（照小樣；監聽掛在 window，關掉時拆）
        let pTX = 0, pTY = 0, pCX = 0, pCY = 0;
        function stepParallax() {
            if (!alive || !canAnimate()) { parallaxRaf = null; return; }
            pCX += (pTX - pCX) * 0.085; pCY += (pTY - pCY) * 0.085;
            const vp = root.querySelector('.rrl-viewport');
            if (vp) { vp.style.setProperty('--px', pCX.toFixed(4)); vp.style.setProperty('--py', pCY.toFixed(4)); }
            parallaxRaf = (Math.abs(pTX - pCX) > 0.001 || Math.abs(pTY - pCY) > 0.001) ? requestAnimationFrame(stepParallax) : null;
        }
        const onMove = (e) => {
            if (e.pointerType === 'touch') return;
            const r = wrap.getBoundingClientRect(), w = r.width || 1, h = r.height || 1;
            pTX = Math.max(-1, Math.min(1, ((e.clientX - r.left) / w - 0.5) * 2)); pTY = Math.max(-1, Math.min(1, ((e.clientY - r.top) / h - 0.5) * 2));
            if (!parallaxRaf && canAnimate()) parallaxRaf = requestAnimationFrame(stepParallax);
        };
        window.addEventListener('pointermove', onMove, { passive: true });
        const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => positionInk()) : null;
        if (ro) ro.observe(wrap);

        // ── 事件
        root.addEventListener('click', (e) => {
            const t = e.target;
            if (t.closest('[data-rrl="close"]')) { close(); return; }
            const tab = t.closest('.rrl-tab-btn'); if (tab) { switchDesk(tab.dataset.desk); return; }
            const go = t.closest('[data-go]'); if (go) { switchDesk(go.dataset.go); return; }
            const pk = t.closest('[data-pack]'); if (pk && state.packId !== pk.dataset.pack) { state.packId = pk.dataset.pack; renderPackaging(true); return; }
            const pr = t.closest('[data-promo]'); if (pr && !pr.disabled) { state.promoId = pr.dataset.promo; renderPromos(); return; }
            const im = t.closest('[data-imode]'); if (im) { setInspectMode(im.dataset.imode); return; }
            const pc = t.closest('.rrl-pc-card'); if (pc) { pc.classList.toggle('is-flipped'); return; }
            if (t.closest('#btnOpenCase')) { state.caseOpened = !state.caseOpened; $('cdCase3d').classList.toggle('is-open', state.caseOpened); $('openCaseText').textContent = state.caseOpened ? '闔上 CD 盒' : '打開 CD 盒'; return; }
            if (t.closest('#btnResetAngle')) { stopCdInertia(); $('cdCase3d').classList.add('is-resetting'); state.rotX = -8; state.rotY = -18; state.cdZoom = 1; updateCaseTransform(); return; }
            if (t.closest('#btnPublish')) { publishSingle(); return; }
        });
        $('sliderPrice').addEventListener('input', (e) => { state.price = Number(e.target.value); updatePricing(); });

        renderPackaging();
        initCdDrag();
        [state.rotX, state.rotY] = ANGLE[state.desk];
        updateCaseTransform();
        applyDesk(state.desk);
        enterView(state.desk, 1);
        if (done) { showResult(done, null); root.querySelectorAll('.rrl-tab-btn').forEach(b => { b.disabled = b.dataset.desk !== 'release'; }); }
        requestAnimationFrame(positionInk);

        function close() {
            if (!alive) return;
            alive = false;
            stopCdInertia(); if (parallaxRaf) cancelAnimationFrame(parallaxRaf);
            window.removeEventListener('pointermove', onMove);
            if (ro) ro.disconnect();
            wrap.remove();
            if (o.onClose) o.onClose();
        }
        return { close, switchDesk, get state() { return Object.assign({}, state); } };
    }

    win.OS_RAW_RELEASE = { open };
    if (win !== window) window.OS_RAW_RELEASE = win.OS_RAW_RELEASE;
})();
