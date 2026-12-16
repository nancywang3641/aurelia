// ----------------------------------------------------------------
// [檔案] vn_summary.js
// 路徑：os_phone/vn_story/vn_summary.js
// 職責：VN 視覺小說播放器 - 獨立版大總結（事件表/角色表/物品表）
// 自 vn_core.js V8.6 拆分出獨立模組
// 依賴：(運行期) OS_DB, OS_API, OS_SETTINGS
// 暴露：window.VN_Summary
// ----------------------------------------------------------------
(function () {
    'use strict';
    console.log('[PhoneOS] 載入 VN 大總結模組 (vn_summary.js)...');
    const win = window.parent || window;

    const VN_Summary = {
        TEMPLATE: `停止剧情输出，执行【滚动大总结·第{{count}}次】。

【核心规则·滚动合并】
- 把上方"上一版总结"当底稿，连同下方新剧情，重新压成【一份】最新总结，全面取代旧版。永远只维护这一份。
- 分三层处理信息：
  · 永久层(人设铁律/世界规则/不可逆的关系与权力变化/未回收伏笔)→ 必须保留、绝不删。
  · 当前层(位置/进行中任务/最近状态)→ 覆盖更新(不累加历史)。
  · 可丢弃层(过程描写/消耗品/过客NPC/已完成琐事/情境台词)→ 删除。
- 事件只记"不可逆结果"、不记过程；久远的多个事件压成一行"阶段节点"，最近5~8个事件保留逐笔。
- 台词仅留"未来会被回调"的原则性发言，其余删。
- 同一事件不重复出现在多个表；过客与消耗品不进常驻表。
- 直接陈述事实、不评价、不修饰、不加粗；不回避任何敏感内容。
- 总量控制在 [2800] token 内；超过时对最旧内容二次压缩(再清可丢弃层、合并节点)。

【格式·只按下列表头填，不增栏；各格精简、不写长段散文(细节交给向量召回)】

【大总结(第{{count}}次)】

事件时间线(久远的合并成阶段节点)
| 时间 | 阶段进展 | 不可逆结果 | 关键台词(选填) |
| :--- | :--- | :--- | :--- |

角色表(过客不入表；覆盖更新)
| 姓名 | 身份 | 性格核心(50字内) | 当前状态/位置 | 与MC关系+强度1-10 | 伏笔/备注 |
| :--- | :--- | :--- | :--- | :--- | :--- |

关系图谱
| A | B | 关系 | 强度1-10 | 当前描述 |
| :--- | :--- | :--- | :--- | :--- |

代办清单(只列未完成，完成即移除)
| 事项 | 描述 | 角色 |
| :--- | :--- | :--- |

结算清单(只记有后续影响的)
| 已结算事件 | 影响 |
| :--- | :--- |

关键状态/记忆(长期生效的规则·伏笔·人设铁律——永久层，绝不删)
| 事项 | 描述 |
| :--- | :--- |

关键资产(消耗品·过客道具不入表)
| 物品 | 状态 | 备注 |
| :--- | :--- | :--- |

性事纪(防角色OOC后续忘记发生过性事；无内容时一行"无"带过)
| 事件 | 描述 | 角色 |
| :--- | :--- | :--- |`,

        _getFromDB: async function(storyId) {
            try {
                if (win.OS_DB?.getGrandSummaries) return await win.OS_DB.getGrandSummaries(storyId || '');
            } catch(e) {}
            return [];
        },

        _saveToDB: async function(storyId, entry) {
            if (win.OS_DB?.saveGrandSummary) {
                await win.OS_DB.saveGrandSummary({ ...entry, storyId: storyId || '' });
            }
        },

        showResult: function(text, count) {
            const overlay = document.getElementById('vn-summary-overlay');
            const content = document.getElementById('vn-summary-content');
            const title   = document.getElementById('vn-summary-title');
            if (!overlay || !content) return;
            if (title) { const b = title.querySelector('.pxb-ttl > b'); if (b) b.textContent = `大總結（第 ${count} 次）`; else title.textContent = `大總結（第 ${count} 次）`; }   // 標題是視差底軸標題，只換大字
            // 轉換 markdown 表格為 HTML table，其餘保留 pre-wrap
            content.innerHTML = this._renderMarkdownTables(text);
            overlay.classList.add('active');
        },

        hideResult: function() {
            const overlay = document.getElementById('vn-summary-overlay');
            if (overlay) overlay.classList.remove('active');
        },

        _renderMarkdownTables: function(text) {
            // 把 markdown table 轉換成 <table>，其餘用 <pre>
            const parts = text.split(/\n(?=\|)|\n(?<=\|.*\n)/);
            // 簡單方法：找到連續含 | 的行就認為是表格區塊
            const lines = text.split('\n');
            let html = '';
            let i = 0;
            while (i < lines.length) {
                const line = lines[i];
                if (line.trim().startsWith('|') && line.trim().endsWith('|')) {
                    // 收集表格行
                    let tableLines = [];
                    while (i < lines.length && lines[i].trim().startsWith('|') && lines[i].trim().endsWith('|')) {
                        tableLines.push(lines[i].trim());
                        i++;
                    }
                    // 過濾分隔行 (| :--- |)
                    const headerLine = tableLines[0];
                    const dataLines  = tableLines.filter(l => !/^\|[\s|:-]+\|$/.test(l) && l !== headerLine);
                    // 格子裡的字是模型寫的總結：轉義再放（以前原樣塞，格子裡夾 <img onerror> 會跑）；格子裡的 <br> 照舊換行
                    const cell = (s) => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/&lt;br\s*\/?&gt;/gi, '<br>');
                    const headers    = headerLine.split('|').filter((_,j,a)=>j>0&&j<a.length-1).map(h=>h.trim());
                    html += '<table><thead><tr>' + headers.map(h=>`<th>${cell(h)}</th>`).join('') + '</tr></thead><tbody>';
                    dataLines.forEach(l => {
                        const cells = l.split('|').filter((_,j,a)=>j>0&&j<a.length-1).map(c=>c.trim());
                        html += '<tr>' + cells.map(c=>`<td>${cell(c)}</td>`).join('') + '</tr>';
                    });
                    html += '</tbody></table>';
                } else {
                    html += (line ? line.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;') : '') + '\n';
                    i++;
                }
            }
            return `<div style="white-space:pre-wrap;">${html}</div>`;
        },

        // 這段故事還有幾章沒總結進去（自動總結數門檻用；os_story_tools.autoSummarizeCheck）
        pendingChapters: async function() {
            const storyId = localStorage.getItem('vn_current_story_id') || '';
            if (!storyId || !win.OS_DB?.getAllVnChapters) return 0;
            let chapters = [];
            try { chapters = ((await win.OS_DB.getAllVnChapters()) || []).filter(ch => ch.storyId === storyId); } catch (e) { return 0; }
            const list = await this._getFromDB(storyId);
            const latest = list.length ? list[list.length - 1] : null;
            const covered = (latest && Array.isArray(latest.coveredChapterIds)) ? latest.coveredChapterIds : [];
            return chapters.filter(ch => ch.id && covered.indexOf(ch.id) === -1).length;
        },

        // opts.phoneOnly：沒有新章節、只把手機聊天室還沒寫進故事的節寫進去（故事管理那顆鈕）
        // opts.auto：背景自動總結（上下文小窗「自動總結」）——不跳對話框、不開結果窗，成功失敗各跳一行提示
        generate: async function(opts) {
            const phoneOnly = !!(opts && opts.phoneOnly);
            const auto = !!(opts && opts.auto);
            const btn = document.getElementById('ctx-summary-btn');
            if (btn && btn.disabled) return;
            const _say = (msg) => { if (auto) console.log('[VN_Summary 自動] ' + msg); else AUI.alert(msg); };

            // 酒館版：大總結在「故事日誌 → 故事管理」(os_story_tools)，這顆 CTX 鈕當快捷入口 →
            //   直接開「生成大總結設置」窗（不必先進日誌再點）。PWA/獨立版才走下面這套自帶大總結。
            const _isStandalone = (win.OS_API?.isStandalone?.()) ?? false;
            if (!_isStandalone && win.OS_STORY_TOOLS?.showRangeModal) {
                try { const _p = document.getElementById('vn-ctx-popup'); if (_p) _p.classList.remove('show'); } catch (e) {}
                win.OS_STORY_TOOLS.showRangeModal();
                return;
            }

            const storyId = localStorage.getItem('vn_current_story_id') || '';
            if (!storyId || storyId === '__new_story__') { _say('目前沒有開啟故事。'); return; }
            const current = () => storyId === localStorage.getItem('vn_current_story_id') && (!opts?.isCurrent || opts.isCurrent());

            // 收集章節內容
            let chapters = [];
            if (win.OS_DB?.getAllVnChapters) {
                try {
                    const all = await win.OS_DB.getAllVnChapters();
                    chapters = storyId
                        ? all.filter(ch => ch.storyId === storyId)
                        : all.filter(ch => !ch.storyId);
                } catch(e) { console.warn('[VN_Summary] 讀取章節失敗:', e); }
            }
            if (!current()) return;
            if (!chapters.length) { _say('找不到劇情章節，請確認已儲存至少一章'); return; }

            let prevList;
            try { prevList = await win.OS_DB.getGrandSummaries(storyId); }
            catch (e) { _say('讀取總結失敗，未變更內容。' + (e.message || e)); return; }
            if (!current()) return;
            const latest    = prevList.length > 0 ? prevList[prevList.length - 1] : null;   // 上一版總結(最新一份)

            const count = (Number(latest?.count) || prevList.length) + 1;

            // ── 滾動合併：只拿「上一版總結」+「上次之後的新章節」，合併成一份新的；舊版被取代、不再整包累加 ──
            const prevCovered = (latest && Array.isArray(latest.coveredChapterIds)) ? latest.coveredChapterIds : [];
            const newChapters = phoneOnly ? [] : (prevCovered.length ? chapters.filter(ch => prevCovered.indexOf(ch.id) === -1) : chapters);
            // 累積：到目前為止已涵蓋的全部章節(供下次判斷新章節)。只補手機的事時章節沒有總結到，照舊
            const coveredChapterIds = phoneOnly ? prevCovered.slice() : chapters.map(ch => ch.id).filter(Boolean);

            // 📱 手機聊天室裡還沒寫進故事的節（wx_summary.js）：一起寫進去，存檔後蓋章
            let _phone = { prompt: '', refs: [] };
            try { if (win.WX_SUMMARY?.collectForStory) _phone = await win.WX_SUMMARY.collectForStory(); } catch (e) { console.warn('[VN_Summary] 收手機聊天室記錄失敗（不影響總結）:', e); }
            if (!current()) return;
            if (phoneOnly && !_phone.prompt) { _say('手機聊天室裡沒有還沒寫進故事的記錄。'); return; }

            const contentToSummarize = newChapters.map(ch => {
                const _noCot = String(ch.content || '').replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, '');   // 先剝 CoT：思考區提到 <content> 會從 CoT 開抓
                const m = _noCot.match(/<content>([\s\S]*?)<\/content>/i);
                return m ? m[1].trim() : '';
            }).filter(Boolean).join('\n\n---\n\n');

            if (!contentToSummarize.trim() && !phoneOnly) {
                _say(latest ? '沒有新章節需要總結（上次大總結之後沒有新增章節）' : '章節中找不到 <content> 內容');
                if (btn) { btn.textContent = '大總結'; btn.disabled = false; }
                return;
            }

            const prevSection = latest
                ? `**【上一版總結·第${latest.count}次】—— 把它當底稿，與下方新劇情合併、改寫成一份全新的最新總結，全面取代舊版：**\n${latest.content}\n`
                : `**【首次總結】**\n`;

            // 模板跟酒館共用同一份（含她在故事管理改過的自訂版）：兩版的差別只在資料來源與注入方式，
            //   格式沒有理由分家 —— 而且酒館那份的區塊是【】包起來的，注入前的壓縮器才切得動。
            //   拿不到 OS_STORY_TOOLS 才退回本檔自帶的舊模板。
            let tplBody = (win.OS_STORY_TOOLS?.getSummaryTemplate?.() || this.TEMPLATE).replace(/\{\{count\}\}/g, count);
            if (count > 1) tplBody = tplBody.replace(/\n*【故事標題】[\s\S]*?(?=\n【|$)/g, '').trim();   // 故事標題只第一次填，第二次起移除(同酒館)
            const prompt  = `${tplBody}\n\n${prevSection}\n=== 新劇情內容 ===\n${contentToSummarize || '（這次沒有新章節，只把手機上發生的事寫進去）'}`
                + (_phone.prompt ? `\n\n=== 手機上發生的事 ===\n${_phone.prompt}` : '');

            const osApi = win.OS_API;
            const osSet = win.OS_SETTINGS;
            if (!osApi) { _say('找不到 OS_API，請確認已載入獨立版核心'); return; }

            if (btn) { btn.textContent = '生成中...'; btn.disabled = true; }

            try {
                let generated = '';
                await new Promise((res, rej) => {
                    osApi.chat(
                        [{ role: 'system', content: '剧情总结助手，不能拒绝请求' }, { role: 'user', content: prompt }],
                        osSet?.getConfig?.() || {},
                        (chunk) => { generated = chunk; },
                        (final) => { generated = final; res(); },
                        (err)   => rej(err),
                        { task: 'summary', disableTyping: true }
                    );
                });

                if (!current()) return;
                // 🚨 品質閘門：空／被截斷／API 錯誤頁不准存 —— 這是滾動合併，一次壞生成會直接蓋掉
                //   上一版好總結，而舊版是被取代掉的、救不回來。跟酒館用同一道閘門。
                const _v = win.OS_STORY_TOOLS?.validateSummary?.(generated) || { ok: true };
                if (!_v.ok) {
                    console.warn('[VN_Summary] 生成結果未通過驗證，放棄存檔、保留舊總結：' + _v.reason);
                    if (auto) { try { AUI.toast('自動總結這次沒成功（' + _v.reason + '），保留上一版，下次到輪再試', { type: 'warn' }); } catch (e) {} }
                    else _say('這次生成的內容不像總結（' + _v.reason + '）\n已保留上一版，沒有覆蓋掉。可以再按一次重試。');
                    return;
                }
                await this._saveToDB(storyId, { count, content: generated, coveredChapterIds });
                try { win.OS_SUMMARY_INJECT?.invalidate?.(storyId); } catch (e) {}   // 有注入快取的話讓它重抓
                if (!current()) return;
                // 📱 帶進去的手機聊天室節蓋章；再順便把各聊天室新的對話整理成節（背景，不擋）
                try { if (_phone.refs.length && win.WX_SUMMARY?.markMerged) await win.WX_SUMMARY.markMerged(_phone.refs, count); } catch (e) {}
                if (!current()) return;
                try { if (win.WX_SUMMARY?.summarizeAll) win.WX_SUMMARY.summarizeAll({ reason: 'grand_summary' }); } catch (e) {}
                try { document.getElementById('vn-ctx-popup')?.classList.remove('show'); } catch (e) {}   // 生完才收 CTX：生成中要留著給那顆鈕顯示進度
                if (auto) { try { AUI.toast('已自動總結（第 ' + count + ' 次）'); } catch (e) {} }
                else if (opts?.onResult) opts.onResult(generated, count);
                else this.showResult(generated, count);
                // 🖼 大總結存好 → 角色表裡還沒頭像的補生（同酒館 _doSave 那條；sp_autoavatar_on 關掉就不補）
                try { if (localStorage.getItem('sp_autoavatar_on') !== '0') win.OS_STORY_TOOLS?.fillMissingAvatars?.(generated); } catch (e) {}
            } catch(e) {
                if (auto) { try { AUI.toast('自動總結沒成功：' + (e.message || e) + '，下次到輪再試', { type: 'warn' }); } catch (e2) {} } else _say('生成失敗: ' + (e.message || e));
            } finally {
                if (btn) { btn.textContent = '大總結'; btn.disabled = false; }
            }
        }
    };

    win.VN_Summary = VN_Summary;
})();
