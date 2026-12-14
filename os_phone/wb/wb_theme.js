// ----------------------------------------------------------------
// [微博] wb_theme.js (V3.1 - Loading UI Support)
// 功能：定義微博的樣式，新增 Loading 狀態樣式
// ----------------------------------------------------------------
(function() {
    window.WB_THEME = {
        css: `
            /* === 全局容器 === */
            /* 🚨 標頭那幾條限定在 .wb-shell：世界書的標頭也叫 .wb-header，不限定會被這裡的置中＋45px 蓋掉 */
            .wb-shell { width: 100%; height: 100%; background: #eef2fa; display: flex; flex-direction: column; font-family: sans-serif; overflow: hidden; position: relative; }
            .wb-shell .wb-header { background: #fff; height: calc(45px + env(safe-area-inset-top, 0px)); display: flex; align-items: center; justify-content: center; border-bottom: 1px solid #e6e6e6; flex-shrink: 0; position: relative; z-index: 10; padding-top: env(safe-area-inset-top, 0px); }
            .wb-shell .wb-header-title { font-weight: bold; font-size: 17px; color: #23315e; }
            /* 首頁標頭的名字：Orbit＋小字軌道，前面一圈金色的軌道環（金＝全站同一個 #f4c06a） */
            .wb-shell .wb-orbit-mark { display: flex; align-items: center; gap: 6px; letter-spacing: .06em; }
            .wb-shell .wb-orbit-mark::before { content: ""; width: 11px; height: 11px; border: 2px solid #f4c06a; border-radius: 50%; box-shadow: 0 0 6px rgba(244,192,106,.55); }
            .wb-shell .wb-orbit-mark span { font-size: 11px; font-weight: 500; letter-spacing: .2em; color: #6a7fa6; }
            .wb-dark .wb-orbit-mark span { color: #9fb3d8; }
            .wb-shell .wb-header-btn { position: absolute; left: 15px; font-size: 24px; cursor: pointer; display: flex; align-items: center; justify-content: center; width: 30px; height: 100%; color: #23315e; }
            .wb-content { flex: 1; overflow-y: auto; padding: 0; -webkit-overflow-scrolling: touch; }
            
            /* === Loading 狀態條 (新增) === */
            .wb-loader-box { padding: 15px; display: flex; align-items: center; justify-content: center; gap: 10px; background: #fff; border-bottom: 1px solid #f0f0f0; color: #2f5fc4; font-size: 13px; font-weight: bold; animation: wbFadeIn 0.3s; }
            .wb-spinner { width: 18px; height: 18px; border: 2px solid #dbe5f8; border-top-color: #2f5fc4; border-radius: 50%; animation: wbSpin 0.8s linear infinite; }
            @keyframes wbSpin { to { transform: rotate(360deg); } }
            @keyframes wbFadeIn { from { opacity: 0; transform: translateY(-10px); } to { opacity: 1; transform: translateY(0); } }

            /* === 微博卡片 === */
            .wb-card { background: #fff; margin-bottom: 10px; padding: 15px; border-bottom: 1px solid #eee; }
            .wb-user-row { display: flex; align-items: center; margin-bottom: 10px; }
            .wb-avatar { width: 40px; height: 40px; border-radius: 50%; background-size: cover; margin-right: 10px; border: 1px solid #eee; flex-shrink: 0; background-color: #eee; }
            .wb-user-info { flex: 1; display: flex; flex-direction: column; }
            .wb-username { font-weight: bold; font-size: 15px; color: #23315e; display: flex; align-items: center; gap: 4px; }
            .wb-verified { color: #d9a03a; font-size: 13px; }
            .wb-me-badge { font-size: 10px; color: #2f5fc4; border: 1px solid #2f5fc4; padding: 1px 4px; border-radius: 4px; }
            .wb-time { font-size: 11px; color: #939393; }
            .wb-text { font-size: 15px; line-height: 1.6; color: #23315e; margin-bottom: 10px; white-space: pre-wrap; word-break: break-word; }
            
            /* 媒體樣式 */
            .wb-img-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; margin-bottom: 10px; border-radius: 8px; overflow: hidden; max-width: 100%; }
            .wb-img-item { aspect-ratio: 1/1; background-size: cover; background-position: center; background-color: #f0f0f0; cursor: pointer; }
            .wb-video-card { width: 100%; aspect-ratio: 16/9; background: #000; border-radius: 8px; position: relative; overflow: hidden; margin-bottom: 10px; display: flex; align-items: center; justify-content: center; cursor: pointer; }
            .wb-video-overlay { position: absolute; top:0; left:0; width:100%; height:100%; background: rgba(0,0,0,0.3); }
            .wb-play-icon { width: 50px; height: 50px; background: rgba(0,0,0,0.6); border-radius: 50%; border: 2px solid #fff; display: flex; align-items: center; justify-content: center; z-index: 2; }
            .wb-play-arrow { width: 0; height: 0; border-top: 8px solid transparent; border-bottom: 8px solid transparent; border-left: 14px solid #fff; margin-left: 4px; }
            .wb-video-tag { position: absolute; bottom: 8px; right: 8px; background: rgba(0,0,0,0.6); color: #fff; font-size: 10px; padding: 2px 6px; border-radius: 4px; z-index: 2; }
            .wb-video-caption { position: absolute; left: 10px; right: 10px; bottom: 10px; color: #fff; z-index: 2; text-shadow: 0 1px 2px rgba(0,0,0,0.5); }
            .wb-video-title { font-size: 12px; font-weight: bold; margin-bottom: 3px; }
            .wb-video-desc { font-size: 10px; opacity: 0.9; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
            .wb-video-card--open .wb-video-desc { white-space: normal; }
            .wb-loc-card { display: flex; align-items: center; gap: 10px; background: #f8f8f8; border: 1px solid #eee; border-radius: 8px; padding: 10px 12px; margin-bottom: 10px; }
            .wb-loc-card i { color: #2f5fc4; font-size: 18px; }
            .wb-loc-name { font-size: 13px; font-weight: bold; color: #23315e; }
            .wb-loc-desc { font-size: 11px; color: #999; margin-top: 2px; }

            /* 投票卡片 */
            .wb-vote-card { background: #f8f8f8; border-radius: 8px; padding: 12px; margin-bottom: 10px; border: 1px solid #eee; }
            .wb-vote-title { display: flex; align-items: center; gap: 6px; font-weight: bold; font-size: 14px; margin-bottom: 10px; color: #23315e; }
            .wb-vote-icon { background: #eaf0fb; color: #2f5fc4; padding: 2px 6px; font-size: 10px; border-radius: 4px; }
            .wb-vote-option { margin-bottom: 8px; position: relative; cursor: pointer; }
            .wb-vote-bar-bg { height: 30px; background: #fff; border: 1px solid #e0e0e0; border-radius: 4px; position: relative; overflow: hidden; display: flex; align-items: center; padding: 0 10px; }
            .wb-vote-bar-fill { position: absolute; left: 0; top: 0; height: 100%; background: #eaf0fb; z-index: 0; width: 0%; transition: width 0.5s; }
            .wb-vote-txt { position: relative; z-index: 1; font-size: 13px; color: #23315e; flex: 1; }
            .wb-vote-count { position: relative; z-index: 1; font-size: 12px; color: #999; }

            /* 列表頁底部按鈕 */
            .wb-actions { display: flex; justify-content: space-between; border-top: 1px solid #f2f2f2; padding-top: 10px; margin-top: 5px; }
            .wb-act-btn { display: flex; align-items: center; gap: 5px; font-size: 13px; color: #666; cursor: pointer; padding: 5px; }
            .wb-act-btn:hover { color: #2f5fc4; }

            /* 詳情頁專用 */
            .wb-detail-page { position: absolute; top: 0; left: 0; width: 100%; height: 100%; background: #fff; z-index: 100; display: flex; flex-direction: column; animation: slideInRight 0.25s cubic-bezier(0.165, 0.84, 0.44, 1); }
            @keyframes slideInRight { from { transform: translateX(100%); } to { transform: translateX(0); } }
            .wb-detail-content { flex: 1; overflow-y: auto; padding-bottom: 60px; background: #fff; }
            .wb-detail-card { padding: 15px; background: #fff; } 
            .wb-comment-sec { border-top: 8px solid #f2f2f2; background: #fff; min-height: 200px; }
            .wb-comment-header { padding: 12px 15px; font-weight: bold; font-size: 14px; border-bottom: 1px solid #f0f0f0; color: #23315e; }
            .wb-comment-item { padding: 15px; border-bottom: 1px solid #eef2fa; display: flex; gap: 10px; }
            .wb-cmt-avatar { width: 34px; height: 34px; border-radius: 50%; background-color: #ddd; flex-shrink: 0; background-size: cover; }
            .wb-cmt-body { flex: 1; }
            .wb-cmt-user { color: #666; font-weight: bold; font-size: 13px; margin-bottom: 4px; display:flex; justify-content:space-between;}
            .wb-cmt-content { font-size: 14px; line-height: 1.5; color: #23315e; word-break: break-word; }
            .wb-cmt-time { font-size: 11px; color: #999; margin-top: 6px; }
            .wb-cmt-del { color: #ccc; font-size: 11px; cursor: pointer; margin-left: 10px; }
            .wb-cmt-del:hover { color: #ff4444; }
            .wb-cmt-reply { color: #2f5fc4; font-size: 11px; cursor: pointer; margin-left: 10px; }
            .wb-cmt-reply:hover { opacity: 0.7; }
            .wb-dark .wb-cmt-reply { color: #9fc6ff; }
            .wb-cmt-to { color: #888; }
            .wb-cmt-to b { color: #2f5fc4; font-weight: 500; }
            .wb-dark .wb-cmt-to b { color: #9fc6ff; }

            /* 底部固定輸入框 */
            .wb-input-bar { position: absolute; bottom: 0; left: 0; width: 100%; height: 50px; background: #fff; border-top: 1px solid #e6e6e6; display: flex; align-items: center; padding: 0 10px; box-sizing: border-box; box-shadow: 0 -2px 5px rgba(0,0,0,0.03); z-index: 101; }
            .wb-input-wrapper { flex: 1; background: #f0f2f5; border-radius: 18px; padding: 0 12px; display: flex; align-items: center; height: 36px; margin-right: 10px; }
            .wb-input { border: none; background: transparent; width: 100%; font-size: 14px; outline: none; }
            .wb-send-btn { color: #2f5fc4; font-weight: bold; font-size: 15px; padding: 5px 10px; cursor: pointer; white-space: nowrap; opacity: 0.5; pointer-events: none; transition: 0.2s; }
            .wb-send-btn.active { opacity: 1; pointer-events: auto; }

            /* 底部導航 & FAB */
            /* 🚨 微博不跟手機主題走：它跟聊天那支一樣，是世界裡的一支 app，有自己的身分。
               我一度把這條分頁列接上主題那組格子，換主題連它的選中色都被換掉——微博不可以被影響。
               底部橫槓那塊由手機殼那條總規矩讓，這裡不用自己算。 */
            .wb-tab-bar { height: 50px; background: #fff; border-top: 1px solid #dcdcdc; display: flex; align-items: center; justify-content: space-around; flex-shrink: 0; }
            .wb-tab { display: flex; flex-direction: column; align-items: center; gap: 3px; cursor: pointer; color: #6f6f6f; transition: color 0.15s; }   /* #999 配白底 10px 字只有 2.8（樣式體檢 12-03） */
            .wb-tab.active { color: #2f5fc4; }
            .wb-tab-icon { font-size: 19px; line-height: 1; }
            .wb-tab-label { font-size: 10px; letter-spacing: 0.5px; }
            .wb-fab { position: absolute; bottom: 70px; right: 20px; width: 50px; height: 50px; background: linear-gradient(135deg, #5f84c4, #2f5fc4); border-radius: 50%; display: flex; align-items: center; justify-content: center; color: #fff; font-size: 28px; box-shadow: 0 4px 10px rgba(47, 95, 196, 0.4); cursor: pointer; z-index: 10; transition: transform 0.2s; }
            .wb-fab:active { transform: scale(0.9); }
            
            /* 空狀態 */
            .wb-empty { text-align: center; color: #6f6f6f; padding: 40px; font-size: 13px; }

            /* Hashtag 標籤 */
            .wb-tags { display: flex; flex-wrap: wrap; gap: 5px; margin: 2px 0 8px 0; }
            .wb-tag { display: inline-block; color: #2f5fc4; background: rgba(47,95,196,0.08); font-size: 12px; padding: 2px 7px; border-radius: 4px; font-weight: 500; }
            .wb-dark .wb-tag { background: rgba(47,95,196,0.14); }

            /* 載入更多評論按鈕 */
            .wb-load-more { display: block; margin: 0; padding: 11px; text-align: center; font-size: 13px; color: #2f5fc4; cursor: pointer; border-top: 1px solid #f0f0f0; border-bottom: 6px solid #eef2fa; letter-spacing: 0.5px; }
            .wb-load-more:active { background: #eef2fa; }
            .wb-load-more-loading { color: #2f5fc4 !important; cursor: default !important; }
            .wb-lm-spinner { display: inline-block; width: 12px; height: 12px; border: 2px solid rgba(47,95,196,0.25); border-top-color: #2f5fc4; border-radius: 50%; animation: wbSpin 0.8s linear infinite; vertical-align: middle; margin-right: 5px; }
            .wb-dark .wb-load-more { color: #9fc6ff; border-top-color: #22305a; border-bottom-color: #0a1226; background: #121d3a; }
            .wb-dark .wb-load-more:active { background: #1a2748; }

            /* === Toast 通知 === */

            /* === 標頭右鈕（刷新世界）、圖標 === */
            .wb-shell .wb-header-btn--right { left: auto; right: 15px; font-size: 18px; }
            .wb-shell .wb-header-btn i { font-size: 18px; }
            .wb-spinning i { animation: wbSpin 1s linear infinite; }
            .wb-fab i { font-size: 20px; }
            .wb-act-btn i { font-size: 14px; margin-right: 4px; }
            .wb-act-btn.wb-liked { color: #2f5fc4; }
            .wb-cell-icon { width: 22px; text-align: center; font-size: 17px; color: #2f5fc4; }
            .wb-load-more i { margin-right: 4px; }

            /* === 發文卡 === */
            .wb-compose-mask { position: absolute; inset: 0; z-index: 300; background: rgba(0,0,0,0.45); display: flex; align-items: flex-end; justify-content: center; padding: 12px; animation: wbFadeIn 0.15s; }
            .wb-compose-card { width: 100%; background: #fff; border-radius: 14px; padding: 14px 14px 12px; box-shadow: 0 8px 30px rgba(0,0,0,0.25); display: flex; flex-direction: column; gap: 10px; }
            .wb-compose-text { width: 100%; box-sizing: border-box; border: none; outline: none; resize: none; font-size: 16px; line-height: 1.6; color: #23315e; background: #f7f7f7; border-radius: 10px; padding: 12px 14px; font-family: inherit; height: 42vh; min-height: 200px; }
            .wb-compose-tools { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 38px; }
            .wb-compose-attach { flex: 1; min-width: 0; display: flex; align-items: center; }
            .wb-compose-photo { width: 38px; height: 38px; border-radius: 50%; background: #f7f7f7; color: #2f5fc4; display: flex; align-items: center; justify-content: center; font-size: 16px; cursor: pointer; flex-shrink: 0; }
            .wb-compose-photo:active { opacity: 0.7; }
            .wb-compose-chip { display: inline-flex; align-items: center; gap: 8px; max-width: 100%; background: #eef3fc; color: #2853ad; border-radius: 999px; padding: 7px 10px 7px 12px; font-size: 13px; cursor: pointer; }
            .wb-compose-chip-text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
            .wb-compose-chip-x { color: #6a7fa6; padding: 2px 2px 2px 4px; }
            .wb-compose-preview { position: relative; width: 72px; height: 72px; border-radius: 10px; overflow: hidden; background: #eee; }
            .wb-compose-preview img { width: 100%; height: 100%; object-fit: cover; display: block; }
            .wb-compose-preview-x { position: absolute; top: 4px; right: 4px; width: 22px; height: 22px; border-radius: 50%; background: rgba(0,0,0,0.55); color: #fff; display: flex; align-items: center; justify-content: center; font-size: 12px; cursor: pointer; }
            .wb-compose-btns { display: flex; gap: 10px; }
            .wb-compose-btn { flex: 1; text-align: center; padding: 11px 0; border-radius: 10px; font-size: 15px; cursor: pointer; user-select: none; }
            .wb-compose-cancel { background: #f2f2f2; color: #23315e; }
            .wb-compose-send { background: linear-gradient(135deg, #5f84c4, #2f5fc4); color: #fff; font-weight: bold; }
            .wb-compose-btn:active { opacity: 0.75; }

            /* === 上拉單選 === */
            .wb-sheet-mask { position: absolute; inset: 0; z-index: 320; background: rgba(0,0,0,0.35); display: flex; align-items: flex-end; justify-content: center; padding: 12px; animation: wbFadeIn 0.15s; }
            .wb-sheet { width: 100%; background: #fff; border-radius: 14px; overflow: hidden; box-shadow: 0 8px 30px rgba(0,0,0,0.25); }
            .wb-sheet-item { display: flex; align-items: center; gap: 14px; padding: 15px 18px; border-bottom: 1px solid #f0f0f0; cursor: pointer; }
            .wb-sheet-item:active { background: #f7f7f7; }
            .wb-sheet-item i { width: 22px; text-align: center; font-size: 18px; color: #2f5fc4; }
            .wb-sheet-label { font-size: 15px; color: #23315e; }
            .wb-sheet-hint { font-size: 12px; color: #999; margin-top: 2px; }
            .wb-sheet-cancel { text-align: center; padding: 13px; font-size: 15px; color: #666; cursor: pointer; }
            .wb-sheet-cancel:active { background: #f7f7f7; }

            /* === 單行輸入小視窗 === */
            .wb-prompt-mask { position: absolute; inset: 0; z-index: 330; background: rgba(0,0,0,0.45); display: flex; align-items: center; justify-content: center; padding: 24px; animation: wbFadeIn 0.15s; }
            .wb-prompt-card { width: 100%; background: #fff; border-radius: 14px; padding: 18px 16px 12px; box-shadow: 0 8px 30px rgba(0,0,0,0.25); display: flex; flex-direction: column; gap: 12px; }
            .wb-prompt-title { font-size: 15px; font-weight: bold; color: #23315e; text-align: center; }
            .wb-prompt-field { display: flex; flex-direction: column; gap: 5px; }
            .wb-prompt-label { font-size: 12px; color: #888; padding-left: 2px; }
            .wb-prompt-input { width: 100%; box-sizing: border-box; border: none; outline: none; font-size: 15px; color: #23315e; background: #f7f7f7; border-radius: 10px; padding: 11px 12px; font-family: inherit; }
            .wb-prompt-ok { background: linear-gradient(135deg, #5f84c4, #2f5fc4); color: #fff; font-weight: bold; }

            /* === 確認視窗（刪除／清空） === */
            .wb-ask-mask { position: absolute; inset: 0; z-index: 300; background: rgba(0,0,0,0.45); display: flex; align-items: flex-end; justify-content: center; padding: 16px; animation: wbFadeIn 0.15s; }
            .wb-ask-card { width: 100%; background: #fff; border-radius: 14px; padding: 18px 16px 12px; box-shadow: 0 8px 30px rgba(0,0,0,0.25); }
            .wb-ask-text { font-size: 15px; color: #23315e; text-align: center; line-height: 1.5; margin-bottom: 14px; }
            .wb-ask-btns { display: flex; gap: 10px; }
            .wb-ask-btn { flex: 1; text-align: center; padding: 11px 0; border-radius: 10px; font-size: 15px; cursor: pointer; user-select: none; }
            .wb-ask-cancel { background: #f2f2f2; color: #23315e; }
            .wb-ask-ok { background: #ff4444; color: #fff; font-weight: bold; }
            .wb-ask-btn:active { opacity: 0.75; }
            /* 關注列表：開在 .wb-shell 裡（手機殼裡就在手機螢幕裡），層級在確認卡片(300)之下 */
            .wb-follow-mask { position: absolute; inset: 0; z-index: 290; background: rgba(0,0,0,0.45); display: flex; align-items: center; justify-content: center; padding: 16px; animation: wbFadeIn 0.15s; }
            .wb-follow-card { width: 100%; max-height: 100%; background: #fff; border-radius: 14px; overflow: hidden; display: flex; flex-direction: column; box-shadow: 0 8px 30px rgba(0,0,0,0.25); }
            .wb-follow-hd { display: flex; align-items: center; justify-content: space-between; padding: 10px 8px 10px 15px; background: linear-gradient(to bottom, #5f84c4, #2f5fc4); color: #fff; flex-shrink: 0; }
            .wb-follow-title { font-weight: bold; font-size: 16px; }
            .wb-follow-x { background: none; border: 0; color: #fff; font-size: 18px; width: 36px; height: 36px; cursor: pointer; }
            .wb-follow-bar { display: flex; align-items: center; justify-content: space-between; padding: 10px 15px; background: #f8f8f8; border-bottom: 1px solid #eee; flex-shrink: 0; }
            .wb-follow-all { display: flex; align-items: center; gap: 6px; font-size: 13px; color: #666; cursor: pointer; }
            .wb-follow-all input, .wb-follow-chk { width: 17px; height: 17px; margin: 0; accent-color: #2f5fc4; flex-shrink: 0; cursor: pointer; }
            .wb-follow-off { background: #ff4444; color: #fff; border: 0; padding: 6px 14px; border-radius: 6px; font-size: 13px; font-weight: bold; cursor: pointer; }
            .wb-follow-list { overflow-y: auto; flex: 1; min-height: 0; }
            .wb-follow-row { display: flex; align-items: center; gap: 10px; padding: 12px; border-bottom: 1px solid #f0f0f0; cursor: pointer; }
            .wb-follow-av { width: 44px; height: 44px; border-radius: 50%; overflow: hidden; background: linear-gradient(135deg, #667eea, #764ba2); color: #fff; font-weight: bold; font-size: 16px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
            .wb-follow-av img { width: 100%; height: 100%; object-fit: cover; display: block; }
            .wb-follow-info { flex: 1; min-width: 0; }
            .wb-follow-name { font-weight: bold; font-size: 14px; color: #23315e; }
            .wb-follow-bio { font-size: 11px; color: #666; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
            .wb-follow-fans { font-size: 10px; color: #999; margin-top: 1px; }
            .wb-follow-empty { padding: 40px 20px; text-align: center; color: #999; font-size: 13px; line-height: 1.6; }

            /* === 黑夜模式 === */
            .wb-dark { background: #0b1328 !important; }
            .wb-dark .wb-ask-card, .wb-dark .wb-compose-card, .wb-dark .wb-sheet, .wb-dark .wb-prompt-card { background: #232326; box-shadow: 0 8px 30px rgba(0,0,0,0.5), 0 0 0 1px rgba(255,255,255,0.08); }
            .wb-dark .wb-compose-text, .wb-dark .wb-compose-photo, .wb-dark .wb-prompt-input { background: #22305a; color: #f0f0f0; }
            .wb-dark .wb-compose-cancel { background: #22305a; color: #ddd; }
            .wb-dark .wb-compose-chip { background: #1f2f57; color: #9fc6ff; }
            .wb-dark .wb-compose-chip-x { color: #6a7fa6; }
            .wb-dark .wb-sheet-item { border-bottom-color: #2f2f32; }
            .wb-dark .wb-sheet-item:active, .wb-dark .wb-sheet-cancel:active { background: #22305a; }
            .wb-dark .wb-sheet-label, .wb-dark .wb-prompt-title { color: #f0f0f0; }
            .wb-dark .wb-loc-card { background: #121d3a; border-color: #22305a; }
            .wb-dark .wb-loc-name { color: #f0f0f0; }
            .wb-dark .wb-sheet-cancel { color: #aaa; }
            .wb-dark .wb-ask-text { color: #f0f0f0; }
            .wb-dark .wb-follow-card { background: #121d3a; box-shadow: 0 8px 30px rgba(0,0,0,0.5), 0 0 0 1px rgba(255,255,255,0.08); }
            .wb-dark .wb-follow-bar { background: #1a2748; border-bottom-color: #2b3b66; }
            .wb-dark .wb-follow-row { border-bottom-color: #22305a; }
            .wb-dark .wb-follow-name { color: #f0f0f0; }
            .wb-dark .wb-follow-bio, .wb-dark .wb-follow-all { color: #888; }
            .wb-dark .wb-follow-fans, .wb-dark .wb-follow-empty { color: #666; }
            .wb-dark .wb-ask-cancel { background: #22305a; color: #ddd; }
            .wb-dark .wb-header { background: #121d3a !important; border-bottom-color: #22305a !important; }
            .wb-dark .wb-header-title { color: #f0f0f0; }
            .wb-dark .wb-header-btn { color: #f0f0f0; }
            .wb-dark .wb-content { background: #0b1328; }
            .wb-dark .wb-card { background: #121d3a !important; border-bottom-color: #22305a !important; }
            .wb-dark .wb-username { color: #f0f0f0 !important; }
            .wb-dark .wb-time { color: #555 !important; }
            .wb-dark .wb-text { color: #d4d4d4 !important; }
            .wb-dark .wb-actions { border-top-color: #22305a !important; }
            .wb-dark .wb-act-btn { color: #777 !important; }
            .wb-dark .wb-act-btn:hover { color: #2f5fc4 !important; }
            .wb-dark .wb-tab-bar { background: #121d3a !important; border-top-color: #22305a !important; }
            .wb-dark .wb-tab { color: #777 !important; }
            .wb-dark .wb-tab.active { color: #9fc6ff !important; }
            .wb-dark .wb-loader-box { background: #121d3a !important; border-bottom-color: #22305a !important; color: #2f5fc4; }
            .wb-dark .wb-spinner { border-color: #2b3b66 !important; border-top-color: #2f5fc4 !important; }
            .wb-dark .wb-detail-page { background: #0b1328 !important; }
            .wb-dark .wb-detail-content { background: #0b1328 !important; }
            .wb-dark .wb-detail-card { background: #121d3a !important; }
            .wb-dark .wb-comment-sec { background: #121d3a !important; border-top-color: #22305a !important; }
            .wb-dark .wb-comment-header { color: #f0f0f0 !important; border-bottom-color: #22305a !important; background: #121d3a !important; }
            .wb-dark .wb-comment-item { border-bottom-color: #22305a !important; background: #121d3a !important; }
            .wb-dark .wb-cmt-user { color: #aaa !important; }
            .wb-dark .wb-cmt-content { color: #d4d4d4 !important; }
            .wb-dark .wb-cmt-time { color: #555 !important; }
            .wb-dark .wb-cmt-del { color: #444 !important; }
            .wb-dark .wb-cmt-del:hover { color: #ff4444 !important; }
            .wb-dark .wb-input-bar { background: #121d3a !important; border-top-color: #22305a !important; }
            .wb-dark .wb-input-wrapper { background: #22305a !important; }
            .wb-dark .wb-input { color: #f0f0f0 !important; }
            .wb-dark .wb-vote-card { background: #1a2748 !important; border-color: #2b3b66 !important; }
            .wb-dark .wb-vote-title { color: #f0f0f0 !important; }
            .wb-dark .wb-vote-bar-bg { background: #121d3a !important; border-color: #2b3b66 !important; }
            .wb-dark .wb-vote-bar-fill { background: #2d3a4a !important; }
            .wb-dark .wb-vote-txt { color: #d4d4d4 !important; }
            .wb-dark .wb-vote-count { color: #555 !important; }
            .wb-dark .wb-img-item { background-color: #1a2748 !important; }
            .wb-dark .wb-empty { color: #555 !important; }
            .wb-dark .wb-verified { color: #f4c06a; }
        `,
        inject: function(doc) {
            if (doc.getElementById('wb-theme-style')) {
                 doc.getElementById('wb-theme-style').innerHTML = this.css;
                 return;
            }
            const s = doc.createElement('style');
            s.id = 'wb-theme-style';
            s.innerHTML = this.css;
            doc.head.appendChild(s);
        }
    };
})();