// ----------------------------------------------------------------
// [檔案] os_cafe_cookie.js
// 路徑：os_phone/os/os_cafe_cookie.js
// 職責：🍪 書咖後廚的餅乾檯：拼形（底模＋配件、徒手畫、拉點）→ 畫糖霜、撒料 → 放上烤盤 → 進烤箱。
//   後廚引擎（os_cafe_kitchen.js 的 _engine）開窗時 create(E) 一份；第一次切到「餅乾」才建畫面。
//   拼形檯是「拼形餅乾 32 色」那份整套搬進來的，畫面放在自己的 shadow DOM，樣式不會跟後廚互相蓋到。
//   座標一律用工作板的 520×396。一片餅乾＝{ pieces 每塊麵團的控制點, art 一筆一筆, soft 柔光, label 名字 }；
//   一筆＝{ col, w, p }（糖霜或會流的料）或 { id, k, ps:[[x,y,種子]] }（別檯的料，一塊一塊放）。
//   送進烤箱之後換回後廚原本的烤箱、計價、試吃、上架；這裡只給 render（整盤照片）和 sum（用了什麼）。
// ----------------------------------------------------------------
(function () {
    'use strict';
    const win = window.parent || window;
    const MAX = 8;   // 一盤最多幾片
    // 前八色有自己的味道（id 對後廚的 TASTE），也能拿去別檯當醬；其他顏色算「彩色糖霜」
    const ICE = [['ic_choco', '巧克力', '#52281e'], ['ic_milk', '牛奶', '#fffcdf'], ['ic_straw', '草莓', '#ff9098'], ['ic_rasp', '覆盆莓', '#dc3d54'],
        ['ic_lemon', '檸檬', '#ffdb53'], ['ic_matcha', '抹茶', '#79b865'], ['ic_blue', '藍莓', '#66b3de'], ['ic_taro', '芋泥', '#b391de']];
    const TRAY = ICE.map(([id, name, col]) => ({ id, name, kind: 'ice', col })), INK = Object.fromEntries(ICE.map(([id, , col]) => [col, id]));
    const CSS = `*{box-sizing:border-box}.ckWork{margin:0;color:#5b3824;background-color:#975d38;background-image:repeating-linear-gradient(2deg,transparent 0 3px,#79391013 4px,transparent 6px 10px),repeating-linear-gradient(178deg,transparent 0 7px,#fff1c509 8px,transparent 12px),repeating-linear-gradient(#b77b4c 0,#c48655 2px,#b37548 40px,#ac6b42 86px,#7f472b 88px,#eab67f 90px);font-family:inherit;min-height:100vh;padding:clamp(10px,3vh,34px) 12px;display:grid;place-content:center}
button{font:inherit;color:inherit;border:0;background:none;cursor:pointer;touch-action:manipulation;transition:background .16s,transform .16s;user-select:none}
button:hover:not(:disabled){filter:brightness(1.04);transform:translateY(-1px)}button:active:not(:disabled){transform:translateY(1px)}button:focus-visible{outline:3px solid #b86429;outline-offset:2px}button:disabled{opacity:.38;cursor:default}
main{width:min(950px,calc(100vw - 24px));border:5px solid #673e27;outline:1px solid #b48150;border-radius:23px;box-shadow:0 7px 0 #4f2b1c,0 18px 35px #32160675,inset 0 0 0 2px #fff7df;background:#fff6df;overflow:hidden}
header{display:flex;align-items:center;gap:13px;padding:14px 24px;background:linear-gradient(110deg,#53321e,#79472a);color:#fff4da;border-bottom:3px solid #d9a068;position:relative}header:after{content:"";position:absolute;inset:5px;border:1px dashed #fae1a857;border-radius:14px 14px 0 0;pointer-events:none}
h1{font:900 23px Georgia,"Noto Serif TC","PMingLiU",serif;letter-spacing:3px;margin:0}header small{display:block;color:#e4ba86;font:bold 10px Georgia;letter-spacing:2px;margin-top:4px}header span{margin-left:auto;color:#fde5bf;font-size:13px;letter-spacing:1px}
.layout{display:grid;grid-template-columns:1.5fr 1fr}section{min-width:0;padding:17px 18px 12px}
.tools{display:flex;align-items:center;gap:6px;margin-bottom:12px}
.tools button{display:flex;align-items:center;justify-content:center;gap:6px;font-weight:bold;font-size:14px;height:38px;padding:0 13px;border:1px solid #d9b88b;border-radius:8px;background:#fffdf4;box-shadow:0 2px #e6c7a1}
.tools button[aria-pressed=true],.tools button.on{background:#794426;color:#fff1d5;border-color:#653620;box-shadow:0 2px #502915}
.tools #undo{margin-left:auto}.tools svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.board{border-radius:14px;background:#c68953;box-shadow:0 3px 0 #98623f,0 5px 7px #65361042;position:relative;overflow:hidden}
canvas{display:block;max-width:100%}#board{width:100%;touch-action:none;cursor:crosshair}#board.adjust{cursor:grab}#board.adjust:active{cursor:grabbing}
#hint{min-height:25px;margin:12px 0 0;text-align:center;font-size:14px;color:#88502d;line-height:1.55}
aside{position:relative;border-left:1px dashed #c9a177;background:repeating-linear-gradient(90deg,#cf764711 0 9px,transparent 9px 18px),repeating-linear-gradient(#cf764711 0 9px,transparent 9px 18px),#fff5dd;display:flex;flex-direction:column;justify-content:center;align-items:center;padding:18px 19px;gap:9px}
h2{margin:0;font:900 17px "Noto Serif TC","PMingLiU",serif;letter-spacing:2px;color:#633e25;text-align:center}
aside h2:before,aside h2:after{content:'✦';font-size:11px;margin:0 10px;color:#be8146}
#plate{width:min(100%,256px);filter:drop-shadow(1px 5px 3px #69381338)}
#moulds{display:grid;grid-template-columns:repeat(5,1fr);width:100%;gap:6px}
#moulds button{padding:5px 2px 6px;background:#fffaf0;border-radius:9px;font-size:12px;border:1px solid #d6b68c;font-weight:bold;box-shadow:0 2px 1px #ad622c28}
#moulds .active{border-color:#aa5b28;box-shadow:inset 0 0 0 1px #aa5b28;background:#ffe9bc}
#moulds canvas{width:90%;margin:0 auto 3px}
#press{margin-top:5px;font-weight:bold;background:#905028;color:white;border:1px solid #6f381b;box-shadow:0 3px #572e18,inset 0 1px #e4a568;border-radius:10px;letter-spacing:2px;font-size:16px;width:100%;padding:10px 4px}
footer{padding:12px 18px 15px;background:#f4e3c5;border-top:1px solid #d1b07d;display:flex;align-items:center;gap:16px}
footer div:first-child{flex:none}footer p{margin:6px 0 0;font-size:12px;color:#896446}
#tray{display:flex;align-items:center;gap:5px;overflow-x:auto;flex:1;padding:2px 7px;height:82px;border-radius:11px;background:linear-gradient(100deg,#e9cfa5,#ffecc8);border:3px solid #906040;box-shadow:inset 0 3px 8px #9c6a3a75,0 2px 0 #62412a}
#tray:empty::after{content:'壓好的餅乾會排在這裡';color:#956f48;font-size:13px;margin:auto}
#tray button{flex:none;width:70px;padding:1px}
@media(max-width:780px){.ckWork{padding:8px 5px;display:block}main{margin:auto;width:min(560px,100%);border-width:3px}.layout{display:block}header{padding:11px 15px}header span{font-size:11px}header small{font-size:9px}h1{font-size:19px}section{padding:10px}.tools{gap:4px;margin-bottom:9px}.tools button{font-size:13px;padding:0 6px;gap:3px;height:35px}.tools svg{width:15px}#hint{font-size:12px;min-height:19px;margin:9px 0 0}aside{display:grid;grid-template-columns:35% 1fr;grid-template-rows:auto auto;gap:6px 9px;border-left:0;border-top:1px dashed #d4ab7c;padding:10px}aside h2{grid-area:1/1;font-size:13px;letter-spacing:1px}aside h2:before,aside h2:after{margin:0 3px}#plate{grid-area:2/1;width:100%;min-height:104px;max-height:119px;object-fit:contain}#moulds{grid-area:1/2/3/3;align-self:start;margin-top:9px;gap:3px}#moulds button{font-size:11px;padding:5px 0}#press{grid-area:2/2;align-self:end;margin-bottom:5px;padding:7px;font-size:14px}footer{padding:10px;gap:7px}footer h2{font-size:14px}footer p{font-size:10px;width:70px}#tray{height:66px}#tray button{width:54px}}
@media(max-width:370px){.tools button{font-size:12px;padding:0 4px}.tools svg{display:none}header span{display:none}#moulds button{font-size:10px}#tray:empty::after{font-size:11px}}
#ice,#paint,#colors,#store,#back{display:none}
.painting .tools,.painting #moulds,.painting #press,.painting #board{display:none}
.painting #ice,.painting #colors{display:flex}.painting #paint,.painting #store,.painting #back{display:block}
#paint{touch-action:none;width:100%;cursor:crosshair}
#ice{gap:6px;align-items:center;margin-bottom:12px}
#ice button,#back{font-size:14px;font-weight:bold;border:1px solid #d9b88b;border-radius:8px;background:#fffdf4;box-shadow:0 2px #e6c7a1;height:38px;padding:0 11px}
#ice button[aria-pressed=true]{background:#734128;color:#fff8df;border-color:#734128}
#ice label{display:flex;flex:1;align-items:center;min-width:0;font-size:13px;gap:5px}
#ice input{min-width:0;width:100%;accent-color:#8b4b2a;cursor:pointer}
#tip{flex:none;width:28px;height:28px;display:grid;place-items:center}#tip:after{content:'';width:var(--size);height:var(--size);background:var(--ink);border-radius:100%;box-shadow:0 1px 2px #55311b80}
#colors{align-items:center;justify-content:space-between;gap:3px;width:100%;padding:6px 2px}
#colors button{width:12%;max-width:37px;aspect-ratio:1;border-radius:100%;background:radial-gradient(circle at 33% 26%,#ffffffb3 0 7%,transparent 11%),linear-gradient(#fff2,#0001),var(--co);border:2px solid #fff9e7;box-shadow:0 2px 3px #6d351c73,inset 0 -3px 2px #441b171f}
#colors button[aria-pressed=true]{outline:2px solid #663822;outline-offset:1px}
#store{width:100%;font-size:16px;letter-spacing:2px;padding:10px;font-weight:bold;background:#905028;color:#fff;border-radius:10px;box-shadow:0 3px #572e18}
#back{width:100%;margin-top:3px}#tray:empty:after{content:"畫好放上烤盤，就能點回來繼續畫"}
@media(max-width:780px){
#ice{gap:4px;margin-bottom:9px}#ice button{font-size:12px;padding:0 6px;height:35px}#ice label{gap:1px}#tip{width:20px}
.painting aside{grid-template-rows:auto auto auto;gap:5px 10px}.painting aside h2{grid-area:1/1}.painting #plate{grid-area:2/1/4/2}
#colors{grid-area:1/2}#store{grid-area:2/2;font-size:14px;padding:8px 2px}#back{grid-area:3/2;height:33px;font-size:13px}
}
@media(max-width:360px){#tip{display:none}#ice button{padding:0 4px}}
main{width:min(990px,calc(100vw - 24px))}
section{padding:14px 16px 10px}
.tools{gap:5px}.tools button{padding:0 10px}
aside{gap:7px;padding:12px 16px}
.ckWork:not(.painting) #plate{width:min(100%,203px)}
#actions,#shelf{display:flex;align-items:center;gap:4px}
#actions{margin-top:12px;justify-content:space-between}
#actions button,#shelf button,#finish{font-size:13px;font-weight:bold;padding:7px 9px;background:#fffaf0;border:1px solid #d8b588;border-radius:8px;color:#663b22;white-space:nowrap}
#actions #part{background:#f3e1bc;color:#67391b;min-width:78px}
#actions #remove{color:#a44328}
#shelf{width:100%;padding:3px;background:#e9d2ad;border-radius:10px}
#shelf button{flex:1;background:transparent;border-color:transparent;padding:5px}
#shelf button.on{background:#fff9e8;box-shadow:0 1px 3px #60351445}
#finish{display:none}
.painting #actions,.painting #shelf{display:none}.painting #finish{display:block;width:100%}
#hint{margin-top:8px}#moulds{gap:4px}#moulds button{min-width:0;padding:3px 0 4px}
#moulds canvas{width:90%;max-height:46px;object-fit:contain}
#tray{min-width:0}footer p{min-width:81px}#tray:empty:after{font-size:12px}
@media(min-width:781px) and (max-width:930px){.tools button,#actions button{padding-inline:5px;font-size:12px}.tools svg{display:none}}
@media(max-width:780px){
 main{width:min(560px,100%)}section{padding:9px}header{padding:9px 13px}
 .tools{gap:4px}.tools button{font-size:12px;padding:0 6px;gap:2px}.tools svg{display:none}
 #actions{gap:3px;margin-top:9px}#actions button{padding:7px 4px;font-size:12px}#actions #part{min-width:55px}
 aside{padding:8px;grid-template-columns:32% minmax(0,1fr);gap:6px 9px}
 .ckWork:not(.painting) aside{grid-template-rows:auto 1fr auto}
 .ckWork:not(.painting) #plate{grid-area:2/1;min-height:0;width:100%;align-self:center}
 #shelf{grid-area:1/2;padding:2px}#shelf button{padding:3px 1px;font-size:12px}
 #moulds{grid-area:2/2;margin:0;gap:3px}#moulds canvas{max-height:35px;margin:0 auto}#moulds button{font-size:11px;padding:1px}
 #press{grid-area:3/1/4/3;margin:0;padding:8px}
 .painting #finish{grid-area:4/1/5/3;padding:6px}#hint{font-size:12px;min-height:19px}
}
@media(max-width:370px){#actions button{font-size:11px;padding:6px 3px} #actions #part{min-width:43px}.tools button{padding:0 4px}}

#mix{display:none;width:100%;min-width:0}
.painting #mix{display:block}
.painting #colors{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:5px 4px;justify-items:center;padding:4px 1px 7px}
#colors button,#recent button,#choose i{width:100%;max-width:33px;aspect-ratio:1;border-radius:50%;border:2px solid #fff9e7;box-shadow:0 1px 3px #73442173,inset 0 -2px 3px #54190724;background:radial-gradient(circle at 31% 28%,#ffffffaf 0 8%,transparent 10%),var(--co)}
#colors button[aria-pressed=true],#recent button[aria-pressed=true]{outline:2px solid #663822;outline-offset:1px}
#customRow,#recent,#choose{display:flex;align-items:center}
#customRow{border-top:1px dashed #bc8d58;gap:9px;margin-top:3px;padding-top:7px;min-height:39px}
#choose{position:relative;border:1px solid #c39160;border-radius:8px;background:#fffbef;cursor:pointer;gap:6px;padding:4px 9px;font-size:13px;font-weight:bold;white-space:nowrap;flex:none}
#choose i{--co:#f57732;width:21px;border-width:1px}
#choose:focus-within{outline:2px solid #865132}
#custom{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
#recent{gap:6px;flex:1;min-width:0}
#recent button{max-width:27px;flex:1;min-width:0;padding:0}
#recent:empty:after{content:'最近調過的顏色';font-size:12px;color:#8b5c37}
.painting #plate{width:min(100%,205px)}
@media(max-width:780px){
 .painting aside{grid-template-columns:32% minmax(0,1fr);grid-template-rows:auto auto auto auto auto;gap:6px 9px}
 .painting aside h2{grid-area:1/1}.painting #plate{grid-area:2/1;align-self:center;min-height:0}
 .painting #mix{grid-area:1/2/3/3}
 .painting #colors{gap:4px 3px;padding:3px 1px}
 #colors button{border-width:1.5px;max-width:31px;padding:0}
 #customRow{min-height:30px;gap:6px;padding-top:5px;margin-top:4px}
 #choose{font-size:12px;gap:4px;padding:4px 6px}#choose i{width:17px}
 #recent{gap:4px}#recent button{border-width:1px;max-width:24px}
 #recent:empty:after{font-size:11px}
 .painting #finish{grid-area:3/1/4/3}
 .painting #store{grid-area:4/2;margin:0}
 .painting #back{grid-area:4/1;margin:0}
}
@media(max-width:365px){.painting aside{grid-template-columns:28% minmax(0,1fr)}.painting aside h2:after,.painting aside h2:before{display:none}.painting #back{font-size:12px;padding:0}}

:host{display:block;height:100%;overflow:auto;overscroll-behavior:contain;min-height:0;background:#a26b43}
.ckWork{min-height:100%;width:100%;padding:10px 7px 16px;display:flex;align-items:center;justify-content:center}
main{max-width:100%;margin:auto}
#sendTray,#takeOff{font-weight:bold;border-radius:10px;padding:10px 12px;white-space:nowrap}
#sendTray{background:#275748;color:#fff9df;box-shadow:0 3px #15382f}
#takeOff{border:1px solid #bf8e61;background:#fff9ed;font-size:13px}
#tray .chosen{background:#fff8df;box-shadow:inset 0 0 0 2px #275748;border-radius:12px}
footer{flex-wrap:wrap;gap:8px}
@media(min-width:781px) and (max-height:840px){
main{width:clamp(720px,97vh,950px)}
.ckWork{padding:4px 7px 9px}
header{padding:5px 18px}header svg{width:33px;height:33px}header h1{font-size:20px}
section,aside{padding:9px 12px 6px}aside{gap:5px}
.ckWork:not(.painting) #plate,.painting #plate{width:min(100%,146px)}
footer{padding:6px 12px}#tray{height:64px}#tray button{width:55px}
#colors button{max-width:25px}#colors{gap:4px}
.tools button,#actions button{padding-inline:6px;font-size:12px}
}
@media(max-width:780px){
.ckWork{padding:6px 4px 12px}header{padding:6px 12px}footer{display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px;padding:8px}
#tray{height:62px}#tray button{width:54px}#takeOff,#sendTray{display:block;font-size:13px;padding:8px}
}
@media(max-width:780px){
 .ckWork{align-items:flex-start;padding-top:3px}
 header{padding:4px 12px}header small,header span{display:none}
 header svg{width:24px;height:24px}header h1{font-size:16px}
 section{padding-top:6px;padding-bottom:3px}
 #actions{margin-top:6px} #hint{padding-top:3px}
 footer{padding:5px 8px}#tray{height:49px}#tray button{width:44px}
}
@media(max-width:780px) and (max-height:900px){header{display:none}}
/* 糖霜／撒料：同一塊地方換著看 */
#kind{display:flex;gap:4px;padding:3px;margin-bottom:5px;background:#e9d2ad;border-radius:10px}
#kind button{flex:1;padding:5px;font-size:13px;font-weight:bold;color:#663b22;border-radius:8px}
#kind button[aria-pressed=true]{background:#fff9e8;box-shadow:0 1px 3px #60351445}
#tops{display:none}
.toppings #tops{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px;grid-auto-rows:max-content;height:158px;overflow-y:auto;scrollbar-width:none;align-content:start}
#tops::-webkit-scrollbar,#tray::-webkit-scrollbar{display:none}#tray{scrollbar-width:none}
#tops button{min-width:0;padding:2px 0 3px;font-size:11px;font-weight:bold;background:#fffaf0;border:1px solid #d6b68c;border-radius:9px;color:#663b22;overflow:hidden;white-space:nowrap}
#tops button[aria-pressed=true]{border-color:#275748;box-shadow:inset 0 0 0 1px #275748;background:#ebf3e6}
#tops canvas{width:34px;height:34px;margin:0 auto;display:block}
.painting.toppings #colors,.toppings #customRow{display:none}
@media(max-width:780px){.toppings #tops{height:122px}#kind{margin-bottom:3px}#kind button{padding:3px}}
`;
    const HTML = `<div class="ckWork"><main>
<header><svg width="42" height="42" viewBox="0 0 44 44" aria-hidden="true"><path d="M40 21A18 18 0 1 1 23 4Q21 13 29 12Q28 21 40 21" fill="#efb15f" stroke="#ffd892" stroke-width="2"/><g fill="#76402a"><circle cx="14" cy="16" r="3"/><circle cx="22" cy="24" r="3.5"/><circle cx="13" cy="30" r="2"/><circle cx="30" cy="31" r="2.4"/></g><circle cx="32" cy="7" r="2.5" fill="#ffda98"/><circle cx="39" cy="13" r="2" fill="#ffda98"/></svg><div><h1>拼形餅乾</h1><small>PARALLAX CAFÉ</small></div><span>書咖後廚　·　手作工房</span></header>
<div class="layout"><section>
<div id="ice"><button id="pair" aria-pressed="false">對稱</button><label><span style="white-space:nowrap">粗細</span><input type="range" id="width" min="1" max="16" step=".5" value="5" aria-label="筆尖粗細"><span id="tip"></span></label><button id="restore">復原</button><button id="wipe">擦乾淨</button></div><div class="tools">
<button id="join">拼組</button><button id="draw"><svg viewBox="0 0 24 24"><path d="M4 15L17 2L22 7L9 20L2 22Z M14 5L19 10M4 15L9 20"/></svg>徒手畫</button>
<button id="edit"><svg viewBox="0 0 24 24"><circle cx="5" cy="17" r="3"/><circle cx="19" cy="6" r="3"/><path d="M8 17Q17 17 18 9M5 14V4H15"/></svg>拉點修形</button>
<button id="sym" aria-pressed="false"><svg viewBox="0 0 24 24"><path d="M12 2v20M8 5L2 18H8ZM16 5L22 18H16Z"/></svg>對稱</button>
<button id="undo" disabled><svg viewBox="0 0 24 24"><path d="M8 5L3 10L8 15M3 10H15C23 10 23 20 13 20"/></svg>復原</button>
</div>
<div class="board"><canvas id="paint" width="1040" height="792" aria-label="餅乾彩繪"></canvas><canvas width="1040" height="792" id="board" aria-label="餅乾壓模工作台"></canvas></div>
<div id="actions"><button id="part" title="切換選取的部件"></button><button id="sm" aria-label="縮小">縮小</button><button id="lg" aria-label="放大">放大</button><button id="spin">旋轉</button><button id="flip">翻面</button><button id="twin">鏡像複製</button><button id="remove">移除</button></div><div id="hint" role="status"></div></section>
<aside><h2>出爐預覽</h2><canvas width="520" height="520" id="plate"></canvas><nav id="shelf"><button>加配件</button><button>加形狀</button><button>換底模</button></nav><div id="moulds"></div><button id="press">壓好，畫糖霜</button><div id="mix"><nav id="kind"><button data-kind="ice">糖霜</button><button data-kind="top">撒料</button></nav><div id="tops"></div><div id="colors" aria-label="糖霜色盤"></div>
<div id="customRow"><label id="choose" title="開啟調色盤"><i></i>自訂色<input id="custom" type="color" value="#f57732" aria-label="自訂糖霜顏色"></label>
<div id="recent" aria-label="最近用過的自訂色"></div></div></div><button id="finish"></button><button id="store">放上烤盤</button><button id="back">回去拼形</button></aside></div>
<footer><div><h2>我的烤盤</h2><p>點餅乾可以接著畫</p></div><div id="tray"></div><button id="takeOff">取回末片</button><button id="sendTray">送進烤箱</button></footer>
</main></div>`;

    // 料盤上那筆糖霜的小圖（40×40）：別檯拿糖霜當醬用的時候畫
    function icon(c, t) {
        c.save(); c.translate(20, 20); c.lineCap = c.lineJoin = 'round';
        [['#722b1860', 12, .8], [t.col, 11, 0], ['#fff7da55', 2.6, -2.4]].forEach(([col, w, dy]) => { c.beginPath(); for (let i = 0; i < 13; i++) c.lineTo(i * 2 - 12, Math.sin(i * .6) * 6 + dy); c.strokeStyle = col; c.lineWidth = w; c.stroke(); });
        c.restore();
    }

    //   E：doc、root、before（擺在誰前面）、touch(ms)、tool(id)、all()＝每一檯的料、surfTool(料)、drawAny、can()＝能不能進烤箱（不能回原因）、bake()、busy()、note(字)
    function create(E) {
        const doc = E.doc, root = E.root;
        let desk = null, host = null;
        function mount() {
            if (desk) return desk;
            host = doc.createElement('div'); host.className = 'cookie-desk'; E.before.before(host);
            const view = host.attachShadow({ mode: 'open' }); view.innerHTML = '<style>' + CSS + '</style>' + HTML;
            desk = workbench(E, view); return desk;
        }
        const editing = (on) => { root.classList.toggle('cookieEditing', on); root.classList.toggle('cookieBaking', !on); };
        return {
            icon,
            init() { mount(); editing(true); desk.show(); },
            off() { root.classList.remove('cookieEditing', 'cookieBaking'); },
            stop() { if (desk) desk.free(); if (host) host.remove(); desk = host = null; },
            clear() { if (desk) desk.clear(); },
            tools() { }, tip: () => '', undo() { },
            toOven() { editing(false); E.note('一盤 ' + desk.count() + ' 片，烤到綠色那段拿出來剛剛好。'); },
            taken() { },
            render(c, baked) { if (!desk) return; if (!baked && root.classList.contains('cookieEditing')) desk.shot(c); else desk.sheet(c, baked); },
            sum: () => desk ? desk.sum() : { ink: {}, pcs: {}, key: '', m: { n: 0, iced: 0, kinds: 0, heavy: 0, hand: false, noun: '餅乾' } },
        };
    }

    function workbench(E, view) {
        const doc = E.doc, work = view.querySelector('.ckWork');
        // ── 別檯的料放到餅乾上：會流的當線畫，撒的撒一把，其他一塊一塊放 ──
        const topKind = (id) => { const t = E.surfTool(E.tool(id)); return !t ? null : t.kind === 'sauce' || t.kind === 'pipe' ? { line: true, col: t.col } : { many: t.kind === 'scatter' }; };
        const drops = (q, n, r) => Array.from({ length: n }, () => [q[0] + (Math.random() - .5) * r, q[1] + (Math.random() - .5) * r, Math.random() * 1000]);
        function topTip() { const T = topKind(topId), n = E.tool(topId).name; return n + (T.line ? '：拖著畫線。' : T.many ? '：點一下撒幾顆，拖著繼續撒。' : '：點一下放一個。'); }

const $=s=>view.getElementById(s),C=$('board'),ctx=C.getContext('2d'),pi=Math.PI;
let randSeed=9;function rand(){randSeed=randSeed*16807%2147483647;return randSeed/2147483647}
const xy=(a,r)=>[Math.cos(a)*r,Math.sin(a)*r],dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const presets={'貓咪':[[-60,-26],[-59,-74],[-46,-77],[-17,-54],[0,-56],[17,-54],[46,-77],[59,-74],[60,-26],[72,13],[51,50],[0,62],[-51,50],[-72,13]],'兔子':[[-49,-18],[-60,-68],[-48,-101],[-23,-89],[-8,-27],[8,-27],[23,-89],[48,-101],[60,-68],[49,-18],[70,21],[49,60],[0,73],[-49,60],[-70,21]],'愛心':[[0,-35],[30,-57],[63,-50],[75,-14],[53,28],[0,73],[-53,28],[-75,-14],[-63,-50],[-30,-57]],'小花':Array.from({length:18},(_,i)=>xy(pi*i/9-pi/2,i%3===0?48:73)),'星星':Array.from({length:10},(_,i)=>xy(pi*i/5-pi/2,i%2?39:84))};
function bounds(p){let x=p.map(a=>a[0]),y=p.map(a=>a[1]),x0=Math.min(...x),x1=Math.max(...x),y0=Math.min(...y),y1=Math.max(...y);return [(x0+x1)/2,(y0+y1)/2,Math.max(1,x1-x0),Math.max(1,y1-y0)]}
function fit(p,w,h=w){const [cx,cy,bw,bh]=bounds(p),z=Math.min(w/bw,h/bh);return p.map(([x,y])=>[(x-cx)*z,(y-cy)*z])}
function contour(p){
 const z=new Path2D(),n=p.length;z.moveTo(...p[0]);
 for(let i=0;i<n;i++){
  const a=p[(i+n-1)%n],b=p[i],c=p[(i+1)%n],d=p[(i+2)%n],k=Math.min(.155,dist(b,c)/Math.max(dist(a,c),dist(b,d),1)*.46);
  z.bezierCurveTo(b[0]+(c[0]-a[0])*k,b[1]+(c[1]-a[1])*k,c[0]-(d[0]-b[0])*k,c[1]-(d[1]-b[1])*k,...c)
 }z.closePath();return z;
}
function dot(c,x,y,r,f,h=r){c.beginPath();c.ellipse(x,y,r,h,0,0,pi*2);c.fillStyle=f;c.fill()}
function ramp(c,y,yy,cols){const g=c.createLinearGradient(0,y,0,yy);cols.forEach((s,i)=>g.addColorStop(i/(cols.length-1),s));return g}
function line(c,path,color,width){c.strokeStyle=color;c.lineJoin='round';c.lineWidth=width;c.stroke(path)}
function fill(c,path,col){c.fillStyle=col;c.fill(path)}
function specks(c,n,w,h,col,r){for(let i=0;i<n;i++)dot(c,(rand()-.5)*w,(rand()-.5)*h,.25+rand()*r,col)}
function round(c,x,y,w,h,r,color){c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=color;c.fill()}
function stage(){
 const base=doc.createElement('canvas');base.width=C.width;base.height=C.height;const c=base.getContext('2d');c.scale(2,2);c.translate(260,198);
 for(let i=-3;i<3;i++){const y=66*i; c.fillStyle=ramp(c,y,y+66,[i%2?'#bf8454':'#c58f5f','#dea86e','#cf955c','#bb8050']);c.fillRect(-260,y,520,66);
 for(let j=0;j<22;j++){const a=y+rand()*65;c.beginPath();c.moveTo(-260,a);c.bezierCurveTo(-100,a-9*rand(),130,a+rand()*9,260,a);c.strokeStyle='#79432019';c.lineWidth=.35+rand();c.stroke()}}
 specks(c,4900,520,396,'#fffbea40',.83);
 for(let j=0;j<12;j++){let a=j*pi/6;c.save();c.translate(Math.cos(a)*224,Math.sin(a)*168);specks(c,95,93,67,'#fffbee66',1.4);c.restore()}
 const dough=contour(Array.from({length:32},(_,i)=>[Math.cos(i*pi/16)*(220+10*rand()),Math.sin(i*pi/16)*(170+12*rand())]));
 c.shadowColor='#60341499';c.shadowBlur=16;c.shadowOffsetY=15;fill(c,dough,'#a85d29');c.shadowColor='transparent';c.translate(0,-5);line(c,dough,'#a76532',3);fill(c,dough,ramp(c,-180,180,['#f9cd82','#e9a956']));c.translate(0,-4);
 fill(c,dough,ramp(c,-172,172,['#ffe2a4','#ffda8f','#f2bc6c']));line(c,dough,'#fff0c379',2);
 c.clip(dough);specks(c,12500,480,384,'#9553281c',.5);specks(c,4800,480,386,'#fff8c84a',.85);specks(c,480,455,365,'#ab59252e',1.1);return base
}
const base=stage();
function segdist(p,a,b){let dx=b[0]-a[0],dy=b[1]-a[1],v=Math.min(1,Math.max(0,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/(dx*dx+dy*dy||1)));return dist(p,[a[0]+dx*v,a[1]+dy*v])}
function reduce(p,eps){
 let j=-1,m=eps;for(let i=1;i<p.length-1;i++){const d=segdist(p[i],p[0],p.at(-1));if(d>m){j=i;m=d}}
 return j<0?[p[0],p.at(-1)]:reduce(p.slice(0,j+1),eps).slice(0,-1).concat(reduce(p.slice(j),eps))
}
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function valid(p){
 if(p.length<3)return false;let area=0;
 for(let i=0;i<p.length;i++){
  const a=p[i],b=p[(i+1)%p.length];area+=cross([0,0],a,b);
  for(let j=i+2;j<p.length;j++){
   const c=p[j],d=p[(j+1)%p.length];
   if(cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0)return false
  }
 }return Math.abs(area)>700
}
const P=$('paint'),pc=P.getContext('2d'),swatches={'巧克力':'#52281e','牛奶':'#fffcdf','草莓':'#ff9098','覆盆莓':'#dc3d54','檸檬':'#ffdb53','抹茶':'#79b865','藍莓':'#66b3de','芋頭':'#b391de',
 '奶茶':'#d7a77a','雪白':'#ffffff','櫻花':'#ffcede','水蜜桃':'#ffb299','奶油':'#ffec99','薄荷':'#9ee6c9','冰藍':'#afe6ff','丁香':'#dfcaff',
 '焦糖':'#af5929','芝麻灰':'#93909a','桃紅':'#ed478c','蜜橘':'#ff802c','芒果':'#ffb50e','青蘋果':'#a6d846','湖水':'#16b1bb','葡萄':'#9352c6',
 '墨黑':'#211b23','海鹽':'#414657','桑葚':'#932051','櫻桃':'#b51c20','赤糖':'#7a3719','松綠':'#227551','靛藍':'#2b599e','黑醋栗':'#522a72'
};
let past=[],live=null,pen='巧克力',mirror=false,topId='',topsBuilt=false;
function penUI(){
 const w=+$('width').value;
 $('tip').style.cssText='--ink:'+swatches[pen]+';--size:'+Math.max(3,Math.min(26,w*1.9))+'px';
 for(const b of view.querySelectorAll('#colors button,#recent button'))b.setAttribute('aria-pressed',b.dataset.ink===swatches[pen]);
 $('pair').setAttribute('aria-pressed',mirror);
 $('hint').textContent=topId?topTip():(pen==='巧克力'?'巧克力筆':pen.startsWith('#')?'自訂色 '+pen.toUpperCase():pen+'糖霜筆')+(mirror?' · 畫半邊，另一半同步。':' · 點一下畫眼睛，拖動就能畫線。')
}
const names=Object.keys(swatches);
function inkButton(key,color){
 const b=doc.createElement('button');
 b.title=key;b.dataset.ink=color;b.setAttribute('aria-label',key);b.style.setProperty('--co',color);
 b.onclick=()=>{pen=key;topId='';if(key.startsWith('#'))customChip(color);penUI()};
 return b
}
for(const key of names)$('colors').appendChild(inkButton(key,swatches[key]));
function customChip(color){
 $('custom').value=color;$('choose').firstElementChild.style.setProperty('--co',color)
}
function chooseColor(){
 const color=$('custom').value;
 topId='';customChip(color);pen=names.find(n=>swatches[n]===color)||color;
 if(pen===color)swatches[color]=color;
 penUI()
}
$('custom').oninput=chooseColor;
$('custom').onchange=()=>{
 chooseColor();
 if(!pen.startsWith('#'))return;
 const list=$('recent'),prev=[...list.children].find(b=>b.dataset.ink===pen);
 list.prepend(prev||inkButton(pen,pen));
 if(list.children.length>5)list.lastElementChild.remove();
 penUI()
};
$('width').oninput=penUI;$('pair').onclick=()=>{mirror=!mirror;penUI()};
const pad=doc.createElement('canvas');pad.width=P.width;pad.height=P.height;
{
 const c=pad.getContext('2d');c.setTransform(2,0,0,2,520,396);
 c.fillStyle='#b88252';c.fillRect(-260,-198,520,396);
 for(let j=-8;j<8;j++){c.fillStyle='#ffe4a514';c.fillRect(-260,j*27,520,1)}
 c.rotate(-.035);c.shadowColor='#5c2c18a8';c.shadowBlur=14;c.shadowOffsetY=5;
 round(c,-240,-183,480,366,14,'#fff0cd');c.shadowColor='transparent';specks(c,5900,470,361,'#9f5b2914',.53);
 c.setLineDash([4,5]);c.strokeStyle='#cc9a6899';c.strokeRect(-231,-174,462,348);
 for(let i=0;i<52;i++){let a=rand()*pi*2,r=177+rand()*44;let [x,y]=xy(a,r);if(Math.abs(y)<165)dot(c,x,y,rand()*2.2+.3,'#c48140a6')}
}

// 每塊麵團都保留自己的控制點。糖霜也用工作板座標，新增部件時不會跑位。
const oval=(a,b)=>Array.from({length:16},(_,i)=>[a*Math.cos(i*pi/8),b*Math.sin(i*pi/8)]);
const shapes={...presets,圓形:oval(50,50),橢圓:oval(46,62),方塊:[[-46,-50],[46,-50],[50,-46],[50,46],[46,50],[-46,50],[-50,46],[-50,-46]],三角:[[-5,-48],[5,-48],[54,36],[49,43],[-49,43],[-54,36]],水滴:[[0,-59],[34,-13],[40,18],[26,43],[0,51],[-26,43],[-40,18],[-34,-13]],
翅膀:[[-35,-16],[-8,-23],[27,-47],[37,-40],[35,-21],[27,-10],[45,-16],[48,-6],[40,10],[26,18],[34,22],[27,35],[0,41],[-26,32],[-41,13]],
雞腳:[[-16,-26],[14,-26],[17,-6],[38,8],[39,18],[30,23],[12,16],[7,31],[-4,33],[-12,16],[-31,22],[-41,16],[-38,4],[-17,-7]],
呆毛:[[-26,26],[-35,2],[-31,-16],[-14,-6],[-9,-31],[4,-37],[13,-29],[12,-9],[28,-16],[36,-5],[29,12],[17,26]],
小嘴:[[-34,-1],[-10,-15],[9,-15],[34,-1],[7,17],[-9,16]],
熊耳:oval(30,29),兔耳:[[-12,61],[-25,5],[-24,-43],[-13,-63],[6,-67],[22,-44],[24,8],[13,63]],
貓耳:[[-40,28],[3,-45],[18,-49],[29,-36],[41,25],[27,38],[-29,38]],
肉球:[[-40,10],[-44,-9],[-33,-20],[-23,-15],[-21,-31],[-7,-39],[5,-29],[10,-17],[24,-28],[37,-23],[39,-4],[32,21],[7,34],[-23,31]],
尾巴:[[-28,41],[-12,17],[3,2],[6,-22],[-5,-32],[-21,-24],[-29,-34],[-20,-47],[6,-52],[28,-39],[35,-12],[28,14],[7,40],[-16,51]],
蝴蝶結:[[-4,-11],[-36,-32],[-56,-28],[-60,-4],[-53,24],[-35,28],[-2,12],[35,28],[55,24],[60,-4],[54,-28],[35,-32],[4,-11]]};
const extras=['翅膀','雞腳','呆毛','小嘴','熊耳','兔耳','貓耳','肉球','尾巴','蝴蝶結'],basic=['圓形','橢圓','方塊','三角','水滴','愛心','小花','星星','貓咪','兔子'];
const move=(ps,x,y)=>ps.map(([u,v])=>[u+x,v+y]);
function make(n,x,y,w,h=w,rev=false){
 const p=fit(shapes[n],w,h);return {n,p:move(p.map(([u,v])=>[rev?-u:u,v]),x,y)}
}
function sample(n){
 const bird=n==='小雞',bear=n==='小熊';
 let pieces=bird?[make('圓形',260,197,202),make('翅膀',165,205,87,87,true),make('翅膀',355,205,87),make('雞腳',220,301,57),make('雞腳',300,301,57),make('呆毛',260,92,63)]:
 bear?[make('橢圓',260,222,179,202),make('圓形',260,149,171),make('熊耳',196,86,53),make('熊耳',324,86,53),make('肉球',181,217,64),make('肉球',339,217,64,64,true),make('熊耳',209,303,66),make('熊耳',311,303,66)]:
 [make(n,260,196,278,227)];
 const a=[],pen=(col,w,...p)=>a.push({col,w,p}),choc='#52281e';
 if(bird||bear){
 for(const s of [-1,1]){
  let x=260+s*(bird?38:32),y=bird?178:140;
  pen(choc,15,[x,y]);pen('#fff9dd',4,[x-2,y-3]);
  pen('#ff9296',12,[x+s*14,y+21],[x+s*23,y+21]);
  if(bear){pen(choc,32,[260+s*84,220],[260+s*74,215]);pen(choc,37,[260+s*54,304],[260+s*46,304]);pen(choc,22,[260+s*64,86]);pen(choc,4,[260,169],[260+s*6,176],[260+s*14,171])}
 }
 if(bird){pen('#df7932',14,[249,198],[260,193],[271,198],[260,204],[249,198]);pen('#ffbc50',8,[250,197],[260,193],[270,197])}
 else pen(choc,13,[256,161],[264,161]);
 }
 return {pieces,art:a}
}
let {pieces,art}=sample('小雞'),label='小雞',sel=2,mode='join',sym=false,soft=true,op=null,tab=0,historyStack=[];
const focusPart=()=>pieces[sel];
const fitInfo=parts=>bounds(parts.flatMap(t=>t.p));
function pathOf(parts){
 const path=new Path2D();
 for(const {p} of parts){
  const area=p.reduce((sum,a,i)=>sum+cross([0,0],a,p[(i+1)%p.length]),0);
  path.addPath(contour(area>0?p:p.slice().reverse()))
 }
 return path
}
function layer(){const l=doc.createElement('canvas');l.width=1040;l.height=792;return l.getContext('2d')}
const flat=layer(),lit=layer(),shade=layer();
function stroke(c,s){
 c.lineCap=c.lineJoin='round';
 const p=s.p,a=new Path2D();a.moveTo(...p[0]);
 for(let i=1;i<p.length-1;i++)a.quadraticCurveTo(...p[i],(p[i][0]+p[i+1][0])/2,(p[i][1]+p[i+1][1])/2);
 a.lineTo(...p.at(-1));
 if(p.length===1)dot(c,...p[0],s.w/2,s.col);else line(c,a,s.col,s.w)
}
// 讓整片糖霜共享同一個外緣。沿著筆跡反覆塗也不會多出亮線。
function icingLayer(all,gloss){
 const strokes=all.filter(s=>s.p);
 flat.setTransform(2,0,0,2,0,0);flat.clearRect(0,0,520,396);
 for(const s of strokes)stroke(flat,s);
 lit.clearRect(0,0,1040,792);
 lit.drawImage(flat.canvas,0,0);
 for(const [dx,dy,color] of [[-2,-3,'rgba(61,18,9,.23)'],...(gloss?[[2,3,'rgba(255,246,212,.17)']]:[])]){
   shade.clearRect(0,0,1040,792);shade.drawImage(flat.canvas,0,0);
   shade.globalCompositeOperation='destination-out';shade.drawImage(flat.canvas,dx,dy);
   shade.globalCompositeOperation='source-in';shade.fillStyle=color;shade.fillRect(0,0,1040,792);
   shade.globalCompositeOperation='source-over';lit.drawImage(shade.canvas,0,0)
 }
 return lit.canvas
}
function layoutFor(parts,d){const [x,y,w,h]=fitInfo(parts);return [x,y,d/Math.max(w,h)]}
const crust=layer();
let crustKey='';
function outline(parts,path){
 const key=JSON.stringify(parts);
 if(crustKey!==key){
  crustKey=key;
  crust.setTransform(2,0,0,2,0,0);crust.clearRect(0,0,520,396);
  crust.fillStyle='#b4591b';crust.fillRect(0,0,520,396);
  crust.globalCompositeOperation='destination-out';crust.fill(path);
  crust.globalCompositeOperation='source-over';
  crust.shadowColor='#ac4918d9';crust.shadowBlur=16;
  crust.setTransform(1,0,0,1,0,0);crust.drawImage(crust.canvas,0,0);
  crust.shadowColor='transparent'
 }
 return crust.canvas
}
function cookie(c,parts,d,img,art){
 const [x,y,k]=layoutFor(parts,d),r=Math.max(...fitInfo(parts).slice(2))/160;
 c.save();c.scale(k,k);c.translate(-x,-y);
 const path=pathOf(parts);c.save();c.translate(0,4*r);c.shadowColor='#70341372';c.shadowBlur=8;c.shadowOffsetY=6;fill(c,path,'#9e4c1a');c.restore();
 for(let i=6;i>=0;i-=2){c.save();c.translate(0,i*r);line(c,path,i>4?'#a4541e':'#ce7325',4*r);c.restore()}
 fill(c,path,ramp(c,y-80*r,y+80*r,['#ffc96c','#e99a3b']));c.clip(path);
 // 用整體剪影往內投出烤色，重疊的輪廓不會烤成雙線。
 const outer=outline(parts,path);
 c.drawImage(outer,0,0,520,396);
 c.save();c.translate(x,y);c.scale(r,r);randSeed=25;
 specks(c,2650,185,185,'#a3451433',.62);specks(c,1850,180,180,'#fff2a765',.68);
 for(let i=0;i<80;i++){let a=(rand()-.5)*168,b=(rand()-.5)*168,v=.36+rand()*.86;dot(c,a,b+.8,v,'#ffe199a6');dot(c,a,b,v,'#ae53198a')}
 c.restore();
 if(img){c.shadowColor='#6923176b';c.shadowOffsetY=Math.max(1,d/128);c.shadowBlur=1.6;c.drawImage(img,0,0,520,396);c.shadowColor='transparent'}
 if(art)for(const s of art)if(s.ps)for(const [u,v,seed] of s.ps)E.drawAny(c,E.tool(s.id),u,v,s.k,seed,false);
 c.restore()
}
function preview(img){
 const c=$('plate').getContext('2d');c.setTransform(2,0,0,2,260,260);c.clearRect(-130,-130,260,260);
 dot(c,0,3,121,'#b39571');dot(c,0,0,121,ramp(c,-110,100,['#fffef7','#f5e9cd']));dot(c,0,0,114,'#78958a');dot(c,0,0,112,'#fffcf2');
 for(let i=0;i<64;i++)dot(c,...xy(pi*i/32,106),1.6,'#9aaa89');
 dot(c,0,0,100,'#d2c6a9');dot(c,0,0,99,ramp(c,-100,80,['#e0d4bd','#faf5e7','#fffefb']));
 cookie(c,pieces,151,img,art);
 for(let i=0;i<14;i++){let a=rand()*6.28;dot(c,...xy(a,79+rand()*16),.6+rand()*1.57,'#cb863f')}
}

const state=()=>structuredClone({pieces,sel,art,soft,label});
function save(s=state()){historyStack.push(s);if(historyStack.length>55)historyStack.shift()}
function loadShape(s){({pieces,sel,art,soft,label=label}=structuredClone(s));replaceNext=false;mode='join';sym=false;op=null}
function within(p){
 let [x,y,w,h]=bounds(p);
 if(w<12||h<12||w>468||h>352)return null;
 return move(p,Math.min(506-w/2,Math.max(14+w/2,x))-x,Math.min(380-h/2,Math.max(14+h/2,y))-y)
}
function transform(p,k,a,flip=false){
 const [x,y]=bounds(p),u=Math.cos(a)*k,v=Math.sin(a)*k;
 return p.map(([i,j])=>{let dx=(i-x)*(flip?-1:1),dy=j-y;return [x+u*dx-v*dy,y+v*dx+u*dy]})
}
function handles(p){
 const [x,y,w,h]=bounds(p);
 return [x+(x+w/2<480?1:-1)*(w/2+12),y+(y+h/2<355?1:-1)*(h/2+12)]
}
function repaint(){
 const c=ctx;c.setTransform(2,0,0,2,0,0);c.drawImage(base,0,0,520,396);
 if(sym&&mode==='draw'){c.save();c.setLineDash([5,6]);line(c,new Path2D('M260 14V380'),'#875c37a8',1.8);c.restore()}
 const path=pathOf(pieces);
 c.save();if(mode==='draw')c.globalAlpha=.48;
 c.save();c.translate(0,6);c.shadowOffsetY=6;c.shadowBlur=11;c.shadowColor='#68330999';line(c,path,'#713f26',9);c.restore();
 line(c,path,'#7c532a',7);line(c,path,'#fffee5',5);line(c,path,ramp(c,60,350,['#999e96','#fafaff','#a3b3b7','#fffef3','#a1998a']),3);
 fill(c,path,'#ffda8b');randSeed=9;
 c.save();c.clip(path);c.translate(260,198);specks(c,4500,520,396,'#b0612626',.72);specks(c,2200,520,396,'#fff8c469',.9);c.restore();
 for(const {p} of pieces)line(c,contour(p),'#b6703790',1.6);
 const p=focusPart().p;
 if(mode!=='draw'){
  const k=contour(p);fill(c,k,'#e9973560');line(c,k,'#7f431e',3);c.save();c.setLineDash([4,5]);line(c,k,'#fff5d9',1.5);c.restore()
 }
 if(mode==='join'){
  const [x,y]=handles(p);dot(c,x,y,13,'#fff5d6');dot(c,x,y,11,'#854527');c.save();c.translate(x,y);line(c,new Path2D('M-5 5L5 -5M0 -5H5V0M-5 0V5H0'),'#fff9e2',1.7);c.restore()
 }
 if(mode==='edit')p.forEach(([x,y],i)=>{dot(c,x,y,6,'#71391f');dot(c,x,y,4.5,op?.i===i?'#ff9a39':'#fffde0')});
 c.restore();
 if(op?.trace){
 for(const s of sym?[1,-1]:[1]){c.beginPath();for(const [x,y] of op.trace)c.lineTo(260+s*(x-260),y);c.strokeStyle='#79421e';c.lineCap='round';c.lineWidth=4;c.stroke()}
 dot(c,...op.trace[0],5,'white')
 }
 preview(art.length?icingLayer(art,soft):null)
}
function ui(msg){
 for(const m of ['draw','join','edit'])$(m).setAttribute('aria-pressed',m===mode);
 $('sym').setAttribute('aria-pressed',sym);$('sym').textContent=mode==='join'?'複製':'對稱';
 $('undo').disabled=!historyStack.length;$('remove').disabled=pieces.length===1;
 C.classList.toggle('adjust',mode!=='draw');
 $('part').textContent=focusPart().n+' ↻';
 $('hint').textContent=msg||(mode==='draw'?(sym?'畫半邊回到中線，自動補成一片。':'圈出新部件，放手就能拖它。'):mode==='edit'?'拖白點調整形狀，點輪廓加一個點。':'拖動部件，拉斜箭頭縮放旋轉。「鏡像複製」能拼出另一邊。');
 repaint()
}
function pick(i){replaceNext=false;sel=i;sym=false;mode='join';ui()}
function add(piece){save();pieces.push(piece);pick(pieces.length-1)}
// 以第一個落筆位置找糖霜所屬的麵團，移動和複製時套用相同變換。
function onPart(s,list,i){
 return list.findLastIndex(t=>hit.isPointInPath(contour(t.p),...(s.p||s.ps)[0].slice(0,2)))===i
}
function carry(src,dst,i,flip=false,duplicate=false){
 const a=src.pieces[i].p,b=dst.p;
 const v=a[1][0]-a[0][0],w=a[1][1]-a[0][1],den=v*v+w*w;
 if(!den)return;
 const u=b[1][0]-b[0][0],t=b[1][1]-b[0][1],k=Math.hypot(u,t)/Math.sqrt(den);
 const spot=([x,y,...z])=>{
 const dx=x-a[0][0],dy=y-a[0][1],f=(dx*v+dy*w)/den,g=(dy*v-dx*w)/den*(flip?-1:1);
 return [b[0][0]+u*f-t*g,b[0][1]+t*f+u*g,...z]
 };
 const copy=s=>s.p?{...s,w:s.w*k,p:s.p.map(spot)}:{...s,k:s.k*k,ps:s.ps.map(spot)};
 const own=s=>onPart(s,src.pieces,i);
 art=duplicate?[...src.art,...src.art.filter(own).map(copy)]:src.art.map(s=>own(s)?copy(s):s)
}
function duplicate(p,flip=false){
 const old=state(),idx=sel,next={n:focusPart().n,p};
 carry(old,next,idx,flip,true);save(old);pieces.push(next);pick(pieces.length-1)
}
function adjust(k,a,flip){const q=within(transform(focusPart().p,k,a,flip));if(q){save();focusPart().p=q;carry(historyStack.at(-1),focusPart(),sel,flip);pick(sel)}}
$('sm').onclick=()=>adjust(.86,0);$('lg').onclick=()=>adjust(1.16,0);$('spin').onclick=()=>adjust(1,pi/12);$('flip').onclick=()=>adjust(1,0,true);
$('part').onclick=()=>pick((sel+1)%pieces.length);
$('remove').onclick=()=>{save();art=art.filter(s=>!onPart(s,pieces,sel));pieces.splice(sel,1);pick(Math.max(0,sel-1))};
$('undo').onclick=()=>{loadShape(historyStack.pop());ui()};
$('twin').onclick=()=>{
 const {n,p}=focusPart(),[x,y,w]=bounds(p);
 let q=p.map(([i,j])=>[520-i,j]);
 if(Math.abs(x-260)<3)q=move(q,w*.76,0);
 duplicate(within(q)||q,true)
};
$('sym').onclick=()=>{if(mode!=='join'){sym=!sym;ui(mode==='edit'&&sym?'沿著選中部件的中線，左右一起修形。':'')}else{const {p,n}=focusPart();duplicate(within(move(p,26,20))||move(p,20,16))}};
for(const m of ['join','edit','draw'])$(m).onclick=()=>{replaceNext=false;mode=m;sym=false;ui()};
const local=(cv,e)=>{const b=cv.getBoundingClientRect();return [(e.clientX-b.left)*520/b.width,(e.clientY-b.top)*396/b.height]};
const hit=doc.createElement('canvas').getContext('2d');
function locate(q){
 if(hit.isPointInPath(contour(focusPart().p),...q)) {
  for(let i=pieces.length-1;i>sel;i--)if(hit.isPointInPath(contour(pieces[i].p),...q))return i;
  return sel
 }
 return pieces.findLastIndex(t=>hit.isPointInPath(contour(t.p),...q))
}
C.onpointerdown=e=>{
 if(op)return;const q=local(C,e);C.setPointerCapture(e.pointerId);
 const a={id:e.pointerId,q,before:state()};
 if(mode==='draw'){op={...a,trace:[q]};return}
 if(mode==='edit'){
 const p=focusPart().p;let best=16,i=-1;
 p.forEach((v,j)=>{if(dist(v,q)<best){best=dist(v,q);i=j}});
 if(i<0){let edge=-1;p.forEach((v,j)=>{const d=segdist(q,v,p[(j+1)%p.length]);if(d<best){edge=j;best=d}});
 if(edge<0)return;i=edge+1;p.splice(i,0,q);a.changed=true}
 const mid=bounds(a.before.pieces[sel].p)[0];
 let twin=-1;
 if(sym){
  const tgt=[2*mid-p[i][0],p[i][1]];
  twin=p.findIndex(v=>dist(v,tgt)<5);
  if(twin<0){let near=Infinity,j=0;p.forEach((v,k)=>{const d=segdist(tgt,v,p[(k+1)%p.length]);if(d<near){near=d;j=k}});
   if(near<12){p.splice(j+1,0,tgt);twin=j+1;if(twin<=i)i++;a.changed=true}}
 }
 op={...a,i,twin,mid};repaint();return
 }
 const turn=dist(q,handles(focusPart().p))<19;
 if(!turn){const i=locate(q);if(i<0)return;sel=i}
 op={...a,turn,p:focusPart().p,origin:bounds(focusPart().p).slice(0,2)};ui()
};
C.onpointermove=e=>{
 if(op?.id!==e.pointerId)return;
 const q=local(C,e),a=op;
 if(a.trace){if(dist(q,a.trace.at(-1))>2)a.trace.push(q);repaint();return}
 if(dist(q,a.q)<1&&!a.changed)return;
 if(a.i!=null){
 focusPart().p[a.i]=[Math.min(506,Math.max(14,q[0])),Math.min(380,Math.max(14,q[1]))]
  if(a.twin>=0){const p=focusPart().p;if(a.twin===a.i)p[a.i][0]=a.mid;else p[a.twin]=[2*a.mid-p[a.i][0],p[a.i][1]]}
 }else{
 const [x,y]=a.origin,angle=p=>Math.atan2(p[1]-y,p[0]-x);
 let p=a.turn?transform(a.p,dist(q,a.origin)/dist(a.q,a.origin),angle(q)-angle(a.q)):move(a.p,q[0]-a.q[0],q[1]-a.q[1]);
 const bounded=within(p);if(!bounded)return;focusPart().p=bounded;carry(a.before,focusPart(),sel)
 }
 a.changed=true;repaint()
};
C.onpointerup=e=>{
 if(op?.id!==e.pointerId)return;const a=op;op=null;
 if(a.trace){
 const t=a.trace;
 if(t.length<4)return ui('畫大一點，圍成一片。');
 let p;
 if(sym){const side=reduce(t.map(([x,y])=>[260+Math.abs(x-260),y]),3);const half=side.slice(1,-1).filter(q=>q[0]>264);
 p=[[260,t[0][1]],...half,[260,t.at(-1)[1]],...half.reverse().map(([x,y])=>[520-x,y])]}
 else{while(t.length>4&&dist(t[0],t.at(-1))<4)t.pop();p=reduce([...t,t[0]],3).slice(0,-1)}
 if(!valid(p)||!within(p))return ui('線條太小、交叉或超出工作板了，請再畫一圈。');
 if(replaceNext){save();pieces=[{p:within(p),n:'手繪'}];art=[];label='手作';pick(0);shelf(0)}else add({p:within(p),n:'手繪'});return
 }
 if(a.changed){
 if(a.i!=null&&!valid(focusPart().p)){loadShape(a.before);return ui('線條交叉了，已復原。')}
 save(a.before)
 }ui()
};
C.onpointercancel=e=>{if(op?.id===e.pointerId){loadShape(op.before);ui()}};
function thumb(label,parts,strokes=[],gloss=true){
 const b=doc.createElement('button'),v=doc.createElement('canvas');v.width=150;v.height=144;
 const c=v.getContext('2d');c.translate(75,68);cookie(c,parts,114,strokes.length?icingLayer(strokes,gloss):null,strokes);b.title=label;b.append(v);return b
}
function shelf(i){
 tab=i;const m=$('moulds');m.replaceChildren();
 [...$('shelf').children].forEach((b,k)=>b.classList.toggle('on',k===i));
 const names=[extras,basic,['小雞','小熊','貓咪','兔子','圓形','愛心','小花','星星','橢圓','手繪']][i];
 for(const n of names){
 const fresh=i===2&&n!=='手繪'?sample(n):null;
 const b=n==='手繪'?doc.createElement('button'):fresh?thumb(n,fresh.pieces,fresh.art):thumb(n,[make(n,260,198,115)]);
 b.append(n);b.onclick=()=>{
 if(i===2){
 if(!fresh){mode='draw';sym=false;replaceNext=true;return ui('在麵團上畫出新底模，放手就會取代整片。')}
 save();loadShape({...fresh,sel:0,soft,label:n});shelf(0);ui();return
 }
 const [x,y,w,h]=bounds(pieces[0].p);
 const [u,v,d]=({翅膀:[.46,.06,84],雞腳:[.19,.50,58],熊耳:[.36,-.37,55],兔耳:[.22,-.52,112],貓耳:[.31,-.39,70],呆毛:[0,-.5,60],小嘴:[0,.06,40],尾巴:[.5,.18,95],肉球:[.31,.24,62],蝴蝶結:[.29,-.32,71]})[n]||[.3,-.13,98];
 const piece=make(n,x+w*u,y+h*v,d);piece.p=within(piece.p);add(piece)
 };m.append(b)
 }
}
let replaceNext=false;
[...$('shelf').children].forEach((b,i)=>b.onclick=()=>shelf(i));

function icingRender(){
 pc.setTransform(1,0,0,1,0,0);pc.drawImage(pad,0,0);pc.setTransform(2,0,0,2,520,386);
 const img=icingLayer(art,soft);
 cookie(pc,pieces,310,img,art);
 if(mirror&&!live){pc.save();pc.setLineDash([4,5]);line(pc,new Path2D('M0 -168V168'),'#73412760',1);pc.restore()}
 preview(img);$('restore').disabled=!past.length;$('wipe').disabled=!art.length;
 $('finish').textContent=soft?'糖霜光澤　柔光　／　切換霧面':'糖霜光澤　霧面　／　切換柔光';
}
function startIcing(){
 work.classList.add('painting');$('plate').previousElementSibling.textContent='裝盤預覽';
 view.querySelector('h1').textContent='糖霜彩繪';mirror=false;live=null;past=art.length?[[]]:[];
 penUI();icingRender()
}
const remember=()=>{past.push(art);if(past.length>80)past.shift()};
function coord(e){
 const [x,y,k]=layoutFor(pieces,310),[u,v]=local(P,e);
 return [x+(u-260)/k,y+(v-193)/k]
}
P.onpointerdown=e=>{
 if(live)return;const q=coord(e);if(!hit.isPointInPath(pathOf(pieces),...q))return;
 P.setPointerCapture(e.pointerId);
 const [center,,k]=layoutFor(pieces,310),a={p:[q],w:+$('width').value*310/160/k,col:swatches[pen]},b=mirror?{...a,p:[[2*center-q[0],q[1]]]}:null;
 if(topId){const T=topKind(topId),unit=Math.max(...fitInfo(pieces).slice(2))/160;
  remember();
  if(T.line){a.col=T.col;a.id=topId;if(b){b.col=T.col;b.id=topId}}
  else{const s={id:topId,k:.67*unit,ps:T.many?drops(q,4,16*unit):[[...q,Math.random()*1e3]]},m=mirror?{...s,ps:s.ps.map(([x,y,z])=>[2*center-x,y,z])}:null;
   live={id:e.pointerId,top:s,twin:m,many:T.many,unit,last:q,center};art=[...art,s,...(m?[m]:[])];icingRender();return}
 }else remember();
 live={id:e.pointerId,a,b,center};art=[...art,a,...(b?[b]:[])];icingRender()
};
let frame=0;
P.onpointermove=e=>{
 if(e.pointerId!==live?.id)return;
 const q=coord(e);
 if(live.top){if(!live.many||dist(live.last,q)<8*live.unit)return;live.last=q;const more=drops(q,3,15*live.unit);live.top.ps.push(...more);if(live.twin)live.twin.ps.push(...more.map(([x,y,z])=>[2*live.center-x,y,z]))}
 else{if(dist(live.a.p.at(-1),q)<.55)return;
 live.a.p.push(q);if(live.b)live.b.p.push([2*live.center-q[0],q[1]])}
 if(!frame)frame=win.requestAnimationFrame(()=>{frame=0;icingRender()})
};
P.onpointerup=P.onpointercancel=e=>{if(live?.id===e.pointerId){live=null;icingRender()}};
$('wipe').onclick=()=>{remember();art=[];icingRender()};
$('restore').onclick=()=>{if(past.length){art=past.pop();icingRender()}};
$('finish').onclick=()=>{soft=!soft;icingRender()};
$('press').onclick=startIcing;
$('back').onclick=()=>{
 work.classList.remove('painting');view.querySelector('h1').textContent='拼形餅乾';$('plate').previousElementSibling.textContent='出爐預覽';pick(sel)
};

        function kindUI(k) {
            work.classList.toggle('toppings', k === 'top'); if (k === 'ice') topId = '';
            view.querySelectorAll('[data-kind]').forEach(b => b.setAttribute('aria-pressed', b.dataset.kind === k));
            if (k === 'top' && !topsBuilt) {   // 第一次翻到撒料才畫那幾十張小圖
                topsBuilt = true;
                E.all().filter(t => t.kind !== 'ice' && !t.farm && topKind(t.id)).forEach(t => {
                    const b = doc.createElement('button'), v = doc.createElement('canvas'), T = topKind(t.id); v.width = v.height = 80; const c = v.getContext('2d'); c.scale(2, 2);
                    if (T.line) icon(c, { col: T.col }); else if (T.many) for (let i = 0; i < 9; i++) E.drawAny(c, t, 20 + Math.cos(i * 2.4) * Math.sqrt(i) * 4.4, 21 + Math.sin(i * 2.4) * Math.sqrt(i) * 3.6, 1, i * 7 + 2, false);
                    else E.drawAny(c, t, 20, 21, Math.min(1.2, 13 / (t.r || 13)), 2, false);
                    b.type = 'button'; b.dataset.top = t.id; b.append(v, t.name); b.onclick = () => { topId = t.id; topUI(); }; $('tops').append(b);
                });
            }
            topUI();
        }
        function topUI() { $('tops').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.top === topId)); penUI(); if (work.classList.contains('toppings') && !topId) $('hint').textContent = '挑一種料，點在餅乾上。'; }
        view.querySelectorAll('[data-kind]').forEach(b => { b.onclick = () => kindUI(b.dataset.kind); });

        // ── 烤盤 ──
        const batch = [], images = new WeakMap();
        let at = -1;   // 拿回來改的是第幾片
        function baked(q, how) {   // 一片烤好的樣子，照熟度各存一張
            const m = images.get(q) || images.set(q, {}).get(q), k = how || 'good'; if (m[k]) return m[k];
            const pic = doc.createElement('canvas'); pic.width = pic.height = 500; const c = pic.getContext('2d');
            c.save(); c.translate(250, 237); cookie(c, q.pieces, 440, q.art.length ? icingLayer(q.art, q.soft) : null, q.art); c.restore();
            if (how === 'raw' || how === 'burnt') { c.globalCompositeOperation = 'source-atop'; c.globalAlpha = how === 'raw' ? .38 : .66; c.fillStyle = how === 'raw' ? '#fff0cc' : '#2c1409'; c.fillRect(0, 0, 500, 500); }
            return m[k] = pic;
        }
        function refreshTray() {
            const n = batch.length;
            $('sendTray').disabled = !n; $('sendTray').textContent = n ? '送進烤箱 · ' + n + ' 片' : '送進烤箱';
            $('takeOff').disabled = !n; $('takeOff').textContent = at < 0 ? '取回末片' : '取回這片';
            $('store').textContent = at < 0 ? (n >= MAX ? '烤盤滿了' : '放上烤盤') : '更新第 ' + (at + 1) + ' 片'; $('store').disabled = at < 0 && n >= MAX;
            Array.from($('tray').children).forEach((b, i) => b.classList.toggle('chosen', i === at));
            E.touch();
        }
        $('store').onclick = () => {
            if (at < 0 && batch.length >= MAX) return;
            const q = state(), i = at < 0 ? batch.length : at, b = thumb('第 ' + (i + 1) + ' 片', q.pieces, q.art, q.soft);
            b.onclick = () => { save(); at = batch.indexOf(q); loadShape(q); startIcing(); refreshTray(); };
            if (at < 0) { batch.push(q); $('tray').append(b); } else { batch[i] = q; $('tray').children[i].replaceWith(b); }
            at = -1; refreshTray(); const tr = $('tray'); tr.scrollLeft = b.offsetLeft - 40;
            $('hint').textContent = '第 ' + (i + 1) + ' 片收好了' + (batch.length >= MAX ? '，烤盤滿了，可以送進烤箱。' : '。可以繼續做下一片，或把整盤送進烤箱。');
        };
        $('takeOff').onclick = () => { const i = at < 0 ? batch.length - 1 : at; save(); loadShape(batch.splice(i, 1)[0]); $('tray').children[i].remove(); at = -1; startIcing(); refreshTray(); };
        $('sendTray').onclick = () => { if (E.busy() || !batch.length) return; if (at >= 0) $('store').click(); const why = E.can(); if (why) { $('hint').textContent = why; return; } E.bake(); };
        shelf(0); kindUI('ice'); ui(); refreshTray();

        const len = (s) => s.p.reduce((n, q, i) => i ? n + dist(q, s.p[i - 1]) : n, s.w);
        const area = (parts, k) => parts.reduce((n, t) => n + Math.abs(t.p.reduce((a, q, i) => a + cross([0, 0], q, t.p[(i + 1) % t.p.length]), 0)) / 2, 0) * k * k;
        return {
            show() { E.touch(); },
            count: () => batch.length,
            clear() { batch.length = 0; at = -1; $('tray').replaceChildren(); refreshTray(); work.classList.contains('painting') ? icingRender() : ui(); $('hint').textContent = '烤盤空了，剛才的造型還在工作板上。'; },
            free() { if (frame) win.cancelAnimationFrame(frame); [C, P, base, pad, flat.canvas, lit.canvas, shade.canvas, crust.canvas].forEach(v => { v.width = v.height = 0; }); },
            shot(c) { c.drawImage(work.classList.contains('painting') ? P : C, 0, -2, 400, 304); },   // 還在做：工作板上現在的樣子（做菜縮時用）
            sheet(c, how) {
                const n = batch.length; if (!n) return;
                const cols = Math.ceil(Math.sqrt(n * 1.24)), rows = Math.ceil(n / cols), w = 330 / Math.min(cols, n), h = 211 / rows;
                [[17, 34, 366, 242, 19, '#8a5436', '#633820'], [17, 27, 366, 242, 19, '#c58a52', '#844a2e'], [28, 38, 344, 220, 12, '#fff1d1', '#e5bb83']].forEach(([x, y, a, b, r, f, e]) => { round(c, x, y, a, b, r, f); c.strokeStyle = e; c.lineWidth = 2; c.stroke(); });
                batch.forEach((q, i) => { const row = Math.floor(i / cols), inRow = Math.min(cols, n - row * cols), size = Math.min(w, h) * .96; c.drawImage(baked(q, how), 200 + (i % cols - (inRow - 1) / 2) * w - size * .5, 40 + (row + .5) * h - size * .474, size, size); });
            },
            // 用了什麼：糖霜照畫了多長算（換成一片 160 格寬的長度，做大做小同一個價），別檯的料照放了幾塊
            sum() {
                const ink = {}, pcs = {}; let heavy = 0;
                batch.forEach(q => {
                    const k = 160 / Math.max(...fitInfo(q.pieces).slice(2)); let cov = 0;
                    q.art.forEach(s => { if (s.ps) { pcs[s.id] = (pcs[s.id] || 0) + s.ps.length; return; } const n = len(s) * k, id = s.id || INK[s.col] || 'ck_icing'; ink[id] = (ink[id] || 0) + n; cov += n * s.w * k; });
                    heavy = Math.max(heavy, cov / area(q.pieces, k));
                });
                const names = Array.from(new Set(batch.map(q => q.label))), sig = batch.map(q => JSON.stringify([q.pieces.map(t => t.p.map(a => a.map(Math.round))), q.art.map(s => [s.id || s.col, Math.round(s.w || s.k), (s.p || s.ps).map(a => a.slice(0, 2).map(Math.round))]), q.soft]));
                let h = 5381; const all = sig.join('|'); for (let i = 0; i < all.length; i++) h = (h * 33 ^ all.charCodeAt(i)) >>> 0;
                return { ink, pcs, key: batch.length + '_' + h.toString(36), m: { n: batch.length, iced: batch.filter(q => q.art.length).length, kinds: new Set(sig).size, heavy, hand: names.includes('手作'), noun: names.length > 1 ? '造型餅乾' : (names[0] || '') + '餅乾' } };
            },
        };
    }
    win.OS_CAFE_COOKIE = window.OS_CAFE_COOKIE = { create, TRAY, MAX, ICE };
})();
