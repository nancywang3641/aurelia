// 地圖場所的正俯視平面圖（f）。產生的檔，別手改：圖稿改好重跑本機 tmp/place_plan/build.cjs。點進場所才載（os_phone/map/place_view.js）。
(function () {
const $W = window.parent || window, $BOX = $W.MAP_PLACES = $W.MAP_PLACES || {};
const rect=(x,y,w,h,c,r=0,s='none',sw=1)=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+c+'" rx="'+r+'" stroke="'+s+'" stroke-width="'+sw+'"/>';
const dot=(x,y,r,c,ry=r)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+r+'" ry="'+ry+'" fill="'+c+'"/>';
const path=(d,c='none',s='none',w=1)=>'<path d="'+d+'" fill="'+c+'" stroke="'+s+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"/>';
const g=(x,y,content,angle=0,fx='')=>'<g transform="translate('+x+' '+y+') rotate('+angle+')" '+fx+'>'+content+'</g>';
const lift=(x,y,content,a=0)=>g(x,y,content,a,'filter="url(#lift)"');
const grad=(id,a,b,vertical=false)=>'<linearGradient id="'+id+'" x2="'+(vertical?0:1)+'" y2="'+(vertical?1:0)+'"><stop stop-color="'+a+'"/><stop offset="1" stop-color="'+b+'"/></linearGradient>';
let seed=41;function rnd(){seed=seed*16807%2147483647;return seed/2147483647}
let defs=grad('wall','#635143','#483a31',true)+grad('oak','#d9ae80','#aa7653',true)+grad('sheet','#fffef9','#ddd7cc')+grad('blanket','#c6dcd8','#8eb8b8')+grad('chair','#93b5a8','#507d75',true)+grad('glass','#dceef0','#a4cbd0',true)+grad('tile','#f0eade','#ded9d0',true);
defs+='<filter id="lift" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="2" dy="4" stdDeviation="3.2" flood-color="#442916" flood-opacity=".28"/></filter><pattern id="tiles" width="42" height="42" patternUnits="userSpaceOnUse">'+rect(0,0,42,42,'#e7e4da',0,'#cdcabe',1)+rect(1,1,40,40,'none',0,'#faf9f177',1)+'</pattern>';
let wood='';
for(let i=0;i<10;i++)for(let j=-1;j<3;j++){
 const x=i*23,y=j*148+(i*57)%147;
 wood+=rect(x,y,23,148,['#dbc3a7','#d6b999','#e1c8aa','#e7cfb2','#d7bca1'][Math.floor(rnd()*5)],0,'#b99473',.56);
 for(let k=0;k<8;k++){const xx=x+2+rnd()*18,yy=y+rnd()*85;wood+=path('M'+xx+' '+yy+'q-2 27 .6 '+(10+rnd()*50),'none',k%2?'#fffdeb38':'#98643723',.7)}
}
defs+='<pattern id="wood" width="230" height="296" patternUnits="userSpaceOnUse">'+wood+'</pattern>';
const w='#fcfaf1',br='#624c39',ink='#49473e';
function green(x,y,r=20){
 let z=dot(0,0,r*.73,'#f7f1dc')+dot(0,0,r*.58,'#79573e');
 for(let j=0;j<11;j++)z+=g(0,0,path('M0 1 Q-'+r*.55+' '+(-r*.68)+' 0 '+(-r*(.62+rnd()*.52))+' Q'+r*.47+' '+(-r*.4)+' 0 1',['#47765b','#72935d','#7da36c','#527e52','#92ad60'][j%5])+path('M0 0 L0 '+(-r*.65),'none','#dbe5a459',1),j*137);
 return lift(x,y,z)
}
function chair(x,y,a=0,c='url(#chair)'){
 return lift(x,y,rect(-24,-20,48,43,'#415451',8)+rect(-23,-19,46,38,c,7)+rect(-23,-21,46,10,c,5,'#45645e',1)+path('M-19 -9H19','none','#eaf6da77',1.5)+rect(-25,-15,4,26,'#cbcfbf',2)+rect(21,-15,4,26,'#cbcfbf',2),a)
}
function papers(x,y){
 return lift(x,y,rect(-14,-17,28,34,'#915c3f',2)+rect(-12,-15,24,29,'#fffdf4',1)+rect(-6,-17,12,5,'#798985',1)+path('M-7 -6H7M-7 -1H5M-7 4H8M-7 9H1','none','#b9c5bd',1.8),10)
}
const hairs=['#544138','#412f39','#936b4b','#343647','#b87550','#745963','#756659','#515c66'];
function localHead(n){
 let hair=hairs[n%8],skin=['#ffe2c7','#f7ccab','#ffe9d2','#ffd9bb'][n%4],bg=['#f0d3ab','#d3e4f0','#c5e4d5','#f2d1cb'][n%4];
 let a=rect(0,0,100,100,bg)+dot(50,58,46,hair,n%2?51:42)+dot(12,65,8,skin)+dot(88,65,8,skin)+dot(50,62,37,skin,33);
 if(n%3===0)a+=path('M8 63Q1 18 38 13Q79 -4 95 48L91 71L82 59L78 37Q58 51 35 47L40 36Q33 46 16 51L13 69Z',hair);
 if(n%3===1)a+=path('M7 70Q-2 32 22 18L15 14Q28 8 44 13Q68 1 84 23Q99 32 91 70L81 49Q59 40 58 28Q56 45 29 52L34 43Q21 55 16 54L14 69Z',hair);
 if(n%3===2)a+=path('M5 74Q-3 11 48 8Q95 6 96 67L89 86L82 44H63L57 31L56 45L21 48L17 86Z',hair);
 a+=path('M23 31Q29 22 41 20 M46 19L51 18','none','#ffffff36',4);
 for(const x of [32,68]){
  a+=dot(x+(x<50?-5:5),76,7,'#f49c8c78',4);
  if(n%4===0)a+=path('M'+(x-6)+' 67q5 -8 12 0','none','#463435',3);
  else if(n%4===1)a+=path('M'+(x-6)+' 61l12 2','none','#483337',3)+dot(x,65,4,'#42353b',5)+dot(x-1,63,1.4,'white');
  else a+=dot(x,64,5,'#44363e',n%2?6:7)+dot(x-1,61,1.7,'white')+path('M'+(x-5)+' 58l9 -2','none','#4b3834',2.3);
  if(n%5===3)a+=path('M'+(x-12)+' 62a12 11 0 1 0 24 0a12 11 0 1 0 -24 0','none','#615b54',2);
 }
 if(n%5===3)a+=path('M44 64h12','none','#615b54',2);
 a+=path(n%4===1?'M47 79h6':'M45 78q5 5 10 0','none','#9d5850',2.3);
 return '<svg viewBox="0 0 100 100">'+a+'</svg>'
}
defs+=grad('sea','#397580','#204563')+grad('steel','#edf1e5','#8fa09f',true)+grad('pier','#ada897','#988f80',true)+'<radialGradient id="sun"><stop stop-color="#ffce73" stop-opacity=".41"/><stop offset="1" stop-color="#ffcd6f" stop-opacity="0"/></radialGradient><pattern id="danger" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(-38)">'+rect(0,0,11,22,'#e1b245')+rect(11,0,11,22,'#3d443e')+'</pattern>';
const rep=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
const label=(x,y,t,c='#faf0d5',size=17)=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+c+'" font-family="system-ui,Microsoft JhengHei" font-weight="700" text-anchor="middle">'+t+'</text>';
const floorMat=(c)=>rect(0,0,820,634,c);
const stroke=(d,c,width)=>path(d,'none',c,width);
const cut=(d,c='#75665d')=>stroke(d,'#19272c',16)+stroke(d,c,8);
const light=(x,y,r,color,ry=r)=>g(x,y,dot(0,0,r,'url(#'+color+')',ry));
const later=a=>'<g class="evening">'+a+'</g>';
for(const [id,c] of Object.entries({aqua:'#43f3fb',fire:'#ff6a2e',rose:'#ff3a94',iris:'#9f7dff',ice:'#8dceff'}))
 defs+='<radialGradient id="'+id+'"><stop stop-color="'+c+'" stop-opacity=".43"/><stop offset="1" stop-color="'+c+'" stop-opacity="0"/></radialGradient>';
const entry=(x,y,angle=0)=>g(x,y,stroke('M-15 6L0 -6L15 6','#fff3c7',5),angle);
function grid(x,y,width,height,step,c){
 return rep(Math.ceil(height/step),i=>rect(x,y+step*i,width,1,c))+rep(Math.ceil(width/step),i=>rect(x+step*i,y,1,height,c))
}
const oak='url(#oak)',board='url(#wood)',tile='url(#tiles)',steel='url(#steel)',sea='url(#glass)',leaf='#436c58',teal='#23555b',gold='#e4ae5a';
defs+=grad('grass','#94b273','#659665',true)+grad('pool','#71cfc4','#398b9c',true)+grad('dusk','#37446a65','#43254194',true);
const sign=(x,y,s,c='#203c3e')=>g(x,y,'<g class="sign">'+rect(-s.length*10-13,-15,s.length*20+26,30,c,6)+label(0,7,s,'#fff1c8',20)+'</g>');
const sill=(x,y,n,a=0)=>g(x,y,rect(-n/2,-7,n,14,'#507277',1)+rect(4-n/2,-5,n-8,10,'#abdddd')+stroke('M'+(6-n/2)+' -2h'+(n-12),'#efffff',3)+rect(-2,-6,4,12,'#537676'),a);
const doors=(x,y,n=86,a=0)=>g(x,y,rect(-n/2,-5,n,10,'#546365')+rect(-n/2,-2,n,4,'#efdcaf')+entry(0,-20),a);
const desk=(x,y,l,h,c=oak,a=0)=>lift(x,y,rect(-l/2,-h/2,l,h,c,5,'#674f414d',2)+rect(3-l/2,2-h/2,l-6,2,'#fff8db84',1),a);
const screen=(x,y,a=0)=>g(x,y,rect(-14,-10,28,15,'#8d9a99',2)+rect(-23,-12,46,8,'#22343d',3)+rect(-19,-5,38,2,'#90d8d5')+rect(-16,5,32,11,'#49616a',2)+rep(3,i=>stroke('M-12 '+(7+3*i)+'h24','#b3c3c6',1)),a);

const book=(x,y,c='#bd634d',a=0)=>lift(x,y,rect(-13,-17,26,34,c,2)+rect(-10,-16,2,32,'#45211542')+rect(-6,-10,16,6,'#f7e9c7',1),a);
const cup=(x,y)=>lift(x,y,dot(9,0,5,w)+dot(0,0,10,w)+dot(0,0,7,'#724533'));
const stool=(x,y,c='#af6c45')=>lift(x,y,dot(0,0,19,br)+dot(0,-1,18,c)+dot(0,-1,15,'none').replace('fill="none"','fill="none" stroke="#ffffff50"'));
const lamp=(x,y)=>dot(x,y,10,'#ad8352')+dot(x,y,7,'#fff6cd')+later(light(x,y,96,'sun')+dot(x,y,6,'#fffbcd'));
const turf=(x,y,l,h,r=15)=>rect(x,y,l,h,'url(#grass)',r,'#ece5bd',6)+rep(Math.floor(l*h/520),()=>dot(x+12+rnd()*(l-24),y+12+rnd()*(h-24),1+rnd()*2,'#fff3a94f'));
function tree(x,y,r=48){
 return lift(x,y,dot(3,6,r,'#385b49')+rep(16,i=>g(0,0,dot(0,-r*(.36+.35*rnd()),r*(.32+.22*rnd()),['#598451','#69984e','#80a75c','#82ac62'][i%4]),i*137))+dot(-6,-6,r*.52,'#91b967')+rep(12,i=>g(0,0,dot(0,-r*rnd()*.8,3,'#d5e28598',6),i*137)))
}
function bench(x,y,a=0){return lift(x,y,rect(-48,-16,96,32,'#445451',3)+rep(4,i=>rect(-51,-17+i*9,102,7,oak,2))+rect(-40,-18,4,35,'#57483980')+rect(36,-18,4,35,'#57483980'),a)}
const inside=(x,y,l,h,c=tile)=>rect(x,y,l,h,c,4,'#253638',15)+rect(x,y,l,h,'none',3,'#71675c',8);
const warm=(...pt)=>later(floorMat('#28305644')+pt.map(([x,y])=>light(x,y,170,'sun')).join(''));
const sunray=(x,y,l,h)=>g(x,y,path('M0 0h'+l+'l-'+h*.55+' '+h+'h-'+l+'Z','#fff5bb50'));
const bike=(x,y,a=0)=>g(x,y,rect(-43,-4,30,8,'#354249',4)+rect(14,-4,30,8,'#354249',4)+rect(-24,-3,48,6,'#ca6e3b',3)+rect(-18,-7,15,14,'#45525b',6)+rect(18,-16,4,32,'#21363d',2)+rect(-3,-10,4,20,steel),a);
const pathFloor=()=>floorMat('#cdc6ad')+grid(0,0,820,634,34,'#827d6f40');


const dawn=s=>'<g class="dayOnly">'+s+'</g>';
const circle=(x,y,r,c,t=2)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="none" stroke="'+c+'" stroke-width="'+t+'"/>';
const tag=(x,y,s,col='#ffdfa1')=>g(x,y,rect(-s.length*11-12,-17,s.length*22+24,34,'#112832eb',5,col+'b0',1.4)+label(0,8,s,col,22));
const bolt=(x,y,r=4)=>dot(x,y+1,r,'#24343e')+dot(x,y-1,r*.75,'#dfdbc3');
const stripe=(x,y,n,a=0)=>g(x,y,rect(0,0,n*22+9,12,'#27363b')+rep(n,i=>g(i*22,0,path('M0 0h12l9 12H9z','#f6bf52'))),a);
const tiny=(x,y,hue='sun')=>dot(x,y,8,'#253440')+dot(x,y,5,hue==='sun'?'#ffdc8a':'#a8f8ff')+later(light(x,y,68,hue)+dot(x,y,3,'#fffce0'));
const panel=(x,y,l,h,c)=>g(x,y,rect(0,0,l,h,c,3,'#283743',3)+stroke('M3 3H'+(l-3)+'M3 3V'+(h-3),'#ffffff66',2)+stroke('M3 '+(h-3)+'H'+(l-3)+'V3','#0003',2));
const fence=(x,y,n,a=0)=>g(x,y,stroke('M0 2h'+40*n,'#1327367a',10)+stroke('M0 0h'+40*n,'#d4dada',4)+rep(n+1,i=>dot(40*i,0,5,'#192d35')+dot(40*i,0,3,'#b9c3c7')),a);
defs+=grad('tide','#22546b','#4d9ca3',true)+grad('deep','#0c2039','#184764',true)+grad('paint','#f9c052','#c1702d',true)+grad('quay','#a5a5a0','#737f80',true)+grad('nightSea','#0d254970','#102338a3',true)+grad('beam','#f9f6b9ab','#faefb600');
defs+='<radialGradient id="fog"><stop stop-color="#d8e3ec" stop-opacity=".42"/><stop offset="1" stop-color="#a6cddd" stop-opacity="0"/></radialGradient>';
function tide(){
 return floorMat('url(#tide)')+later(floorMat('url(#deep)'))+rep(510,()=>g(rnd()*820,rnd()*634,stroke('M0 0q8 -3 15 0t'+(3+rnd()*22)+' 0',rnd()>.5?'#cdfdfc36':'#091d342c',1+rnd()*2),-6))
}
function gleam(x,y,h,c){
 return rep(44,i=>rect(x-25+rnd()*36,y+i*h/44,3+rnd()*22,1.2+rnd()*2,c,2))
}
function slab(x,y,l,h){
 return rect(x,y,l,h,'url(#quay)')+grid(x,y,l,h,82,'#2531383a')+rep(520,()=>dot(x+rnd()*l,y+rnd()*h,rnd()*1.8,'#20373829'))
}

const tins=['#b4523e','#477f88','#c29049','#738e90','#d57545','#4b6880'];
function box(x,y,k,a=0,L=102,H=41){
 const c=tins[k%6];
 return lift(x,y,panel(-L/2,-H/2,L,H,c)+rep(Math.floor((L-18)/7),i=>g(9-L/2+i*7,6-H/2,rect(0,0,4,H-12,'#0002')+rect(3,0,1.5,H-12,'#fff4')))+rect(L/2-20,5-H/2,13,7,'#ece1bc')+rep(2,i=>rect(4-L/2,(i-.5)*(H-8)-1,5,3,'#263747')),a)
}
function carrier(){
 let a=path('M47 596L34 549V165Q37 84 137 20Q236 84 240 165V549L227 596Z','#913f30','#142f39',8);
 a+=path('M52 581L43 543V166Q46 94 137 31Q228 94 231 166V543L222 581Z','#57737a','#e8dfc9',5);
 a+=rect(54,139,166,335,'#253845',4)+rep(3,i=>rep(3,j=>box(84+53*i,195+j*109,i*2+j,90,102,46)));
 a+=rep(2,i=>g(111+i*52,106,dot(0,1,16,'#293c45')+circle(0,0,10,'#adb5aa',5)+stroke('M0 0v-33','#afbab7',4)));
 a+=lift(137,523,panel(-67,-43,134,84,'#e3ded0')+panel(-83,-30,166,27,'#f2eee2')+rep(10,i=>rect(-76+i*15,-26,13,10,'#294554',1))+panel(-50,5,100,29,'#3c4e56')+rep(2,i=>dot(-25+i*50,19,12,'#bb644a')+dot(-25+i*50,19,8,'#182a32')));
 a+=rep(5,i=>tiny(44,150+95*i,'aqua')+tiny(231,150+95*i));
 return a
}
function straddle(){
 let a=rect(98,279,466,94,'#172b3960',6);
 for(let x of [309,487]){
  a+=panel(x-14,216,28,178,'#e2a53f')+rep(2,i=>panel(x-21,214+i*157,42,23,'#384048')+bolt(x,225+i*157,6));
 }
 a+=lift(93,253,rep(2,i=>panel(0,69*i,455,17,'url(#paint)'))+rep(10,i=>g(5+44*i,14,stroke('M0 0L44 58M0 58L44 0','#573e28',9)+stroke('M0 0L44 58M0 58L44 0','#e5a442',5)+bolt(0,0)+bolt(0,57)))+panel(367,-9,80,104,'#e2ab4d')+panel(374,0,67,46,'#253e47')+rep(7,i=>rect(379+i*8,6,4,34,'#81928e'))+stripe(370,73,3));
 a+=lift(211,296,panel(-30,-51,60,102,'url(#paint)')+panel(-22,-31,44,61,'#376773')+stroke('M-16 -12l23 -13M-16 5l31 -17','#b5d6d455',7)+stripe(-27,34,2));
 return a
}
function truck(x,y){
 return lift(x,y,rect(-99,-21,183,50,'#1e2d35',8)+box(-35,0,1,0,126,46)+panel(35,-27,60,54,'#dcdacf')+rect(73,-22,12,44,'#27475a',3)+rep(2,i=>rect(50,-32+i*59,22,6,'#102b3c',3)+rect(92,-22+i*37,5,8,'#feecb1'))+later(light(121,0,82,'sun',35)))
}
function cargo(){
 let a=tide()+later(gleam(251,270,335,'#ffce753a'))+rep(2,i=>stroke('M'+(91+i*101)+' 592l'+(i?27:-27)+' 66','#d9f5f54a',10));
 a+=stroke('M78 99L268 32M211 573L273 615','#cfcab7',4)+carrier();
 a+=slab(267,0,553,634)+rect(260,0,17,634,'#d9d3b9')+rep(8,i=>g(262,38+80*i,rect(-10,-19,15,38,'#192d36',4)+bolt(16,0,7)));
 a+=rep(2,i=>g(309+178*i,0,rect(-6,0,12,445,'#25333a')+rect(-3,0,5,445,'#b7c4c5')));
 a+=rect(345,17,459,169,'#f1dfae88',1)+rect(349,21,451,161,'#6e7575')+rep(4,i=>rep(3,j=>box(407+111*i,51+j*50,j*3+i)));
 a+=rect(540,205,280,180,'#22334277')+rep(2,i=>rect(541,211+167*i,280,4,'#eee0a5'))+rep(5,i=>rect(546+61*i,293,31,3,'#f9e5bb'))+entry(784,254,90)+entry(784,343,-90);
 a+=dawn(truck(656,251))+later(truck(650,338))+straddle();
 a+=rect(287,439,533,8,'#eee1b2')+panel(304,472,150,136,'#6d8786')+grid(307,475,144,130,26,'#ffffff25')+desk(381,503,123,43,'#bbc6b8')+papers(411,502)+screen(355,504)+chair(359,545)+sill(304,540,81,90);
 a+=rep(2,i=>rect(468+i*180,454,5,180,'#ffffd2'))+stripe(489,504,6)+panel(629,486,29,51,'#344851')+rect(634,493,19,9,'#f7a957')+entry(560,609);
 a+=box(743,508,0)+box(743,558,2)+rep(3,i=>g(697+i*46,608,dot(0,1,15,'#333e40')+circle(0,0,9,'#9c8365',5)));
 a+=later(floorMat('url(#nightSea)')+light(211,296,160,'sun')+light(381,500,117,'sun')+light(724,113,168,'ice')+light(636,337,125,'ice')+light(63,45,240,'fog',81));
 a+=rep(3,i=>tiny(286,34+200*i)+tiny(800,191+127*i,'aqua'))+tiny(640,511)+tiny(537,258);
 return a+tag(137,151,'貨輪')+tag(581,101,'貨櫃場')+tag(402,293,'岸橋')+tag(380,592,'海關')+tag(562,553,'通行閘')
}

function crown(x,y,k,turn,kind){
 const radar=kind==='aqua',glow=radar?'#84f0f1':'#ffd397',fill=radar?'#49818a':'#aa7046';
 let a=dot(9,18,91,'#12283973')+circle(0,0,91,'#beeee45c',3)+circle(0,0,99,'#a1dcd73b',1.5);
 a+=rep(8,i=>g(0,0,panel(-13,-90,26,39,'#394e58')+rect(-7,-86,14,7,'#daa252')+bolt(0,-76,3),45*i));
 a+=dot(0,0,81,'#192c3c')+circle(0,0,75,'#99a8a5',6)+dot(0,0,66,fill);
 a+=rep(12,i=>g(0,0,path('M-13 -65L-8 -43H8L13 -65Z',i%2?'#11405055':'#fff3')+stroke('M-15 -65L-9 -44','#21303d',3)+bolt(0,-58,3),i*30));
 a+=circle(0,0,44,'#193448',12)+circle(0,0,45,glow,4)+dot(0,0,34,'#c2cebd')+circle(0,0,26,'#445a66',8);
 a+=g(0,0,stroke('M-59 0H78','#182d37',9)+stroke('M-59 -2H78','#bbd0c9',4)+path('M25 -35Q-11 0 25 35Q-41 0 25 -35','#e4e7d6','#364451',3)+dot(17,0,9,'#ee9b46'),turn);
 a+=later(circle(0,0,70,glow,3)+light(0,0,92,kind)+g(0,0,path('M2 0L387 -73V73Z','url(#beam)'),turn)+dot(0,0,9,'#fffbe4')+light(0,0,67,'sun'));
 return g(x,y,'<g transform="scale('+k+')">'+a+'</g>')
}
function towers(){
 let a=tide()+rep(5,i=>gleam([76,231,407,590,743][i],[210,308,187,316,198][i],196,'#e4f4db42'));
 a+=later(rep(5,i=>gleam([76,231,407,590,743][i],[210,308,187,316,198][i],195,i%2?'#ffe28278':'#98f8ff78')));
 const arc='M85 170L233 257L410 133L588 257L735 170';
 a+=stroke(arc,'#112d3a',23)+stroke(arc,'#728b8f',15)+stroke(arc,'#304655',8)+stroke(arc,'#b3c6c2',2);
 a+=crown(85,170,.79,218,'aqua')+crown(735,170,.79,-13,'aqua')+crown(233,257,.96,141,'sun')+crown(588,257,.96,-56,'sun')+crown(410,133,1.27,16,'aqua');
 a+=later(light(172,173,311,'fog',72)+light(601,332,396,'fog',79)+light(514,4,342,'fog',101))+dawn(light(551,107,523,'sun',174));
 a+=rep(8,i=>g(i*128-25,392,rect(0,0,74,20,'#294353',5)+rect(5,6,65,4,'#c27656')+dot(36,7,6,'#fcdf95')))+stroke('M0 403H820','#dba56a',2);
 a+=slab(0,457,820,177)+rect(0,452,820,9,'#e0d8b7')+rep(11,i=>dot(8+i*81,473,14,'#344855')+circle(8+i*81,473,9,'#647477',4));
 a+=path('M264 630V438L319 381H501L556 438V630Z','#263e4e','#263e4e',14)+path('M264 633V438L319 381H501L556 438V633Z','#9e7855');
 a+=rep(14,i=>rect(266,444+14*i,288,12,i%2?'#b48d65':'#c49d77'))+rep(4,i=>rect(315-i*14,388+i*14,190+i*28,12,'#bf976e'));
 a+=rep(2,i=>fence(6+i*565,454,6)+bench(84+654*i,518)+green(26+765*i,548,24)+g(175+464*i,481,dot(0,0,17,'#354044')+circle(0,0,13,'#e07840',6)+rep(4,j=>g(0,0,rect(-3,-17,6,8,w),j*90))));
 a+=fence(330,381,4)+fence(268,440,2,-45)+fence(497,382,2,45)+rep(2,i=>g(337+i*146,422,dot(0,5,17,'#25323d')+panel(-8,-17,16,35,'#66868a')+rect(-12,-17,24,15,'#263d48',5),i?26:-26));
 a+=rep(2,i=>stroke('M0 '+(580+i*12)+'H251M570 '+(580+i*12)+'H820','#e8d7a2',3))+entry(411,611);
 a+=later(rect(0,450,820,190,'#17264388')+light(320,528,198,'sun')+light(411,408,146,'ice')+light(710,485,147,'sun'));
 a+=rep(2,i=>tiny(41+i*735,452)+tiny(268+i*284,442,'aqua')+tiny(268+i*284,606));
 return a+tag(410,290,'以太塔群','#adf7f3')+tag(118,403,'管制水域')+tag(410,568,'觀景台')+tag(713,599,'港濱步道')
}

const steelFrame=(d)=>stroke(d,'#1c2e37',19)+stroke(d,'#566065',10)+stroke(d,'#839195',2);
const hanger=(x,y,c)=>g(x,y,path('M-21 -7L-9 -13Q0 1 9 -13L21 -7L15 5L9 2L10 25H-10L-9 2L-15 5Z',c,'#293a45',2)+stroke('M-5 -11Q0 -17 5 -11','#e3dfc8',2));
function loft(){
 let a=tide()+later(gleam(765,40,190,'#f3cd8766'))+rep(8,i=>g(43+105*i,18,rect(-13,-26,26,70,'#2d424b',2)+rect(-9,3,18,5,'#ac875a')));
 a+=rect(15,29,790,600,'#283942',4)+slab(23,42,774,568);
 a+=rect(27,48,247,211,board)+rect(283,46,189,208,'#a99a82')+grid(285,47,183,204,29,'#827463')+rect(486,47,306,201,'#474e50');
 a+=rep(19,i=>rect(491+i*16,52,12,188,'#555e62',1))+panel(580,92,118,153,'#37444a')+panel(600,119,78,82,'#22363d')+rep(2,i=>rect(605,125+32*i,68,24,'#9cbdc0',3))+rect(663,205,8,22,'#e6c594');
 a+=steelFrame('M23 610V42H797V610H470M354 610H23M278 42V253H203M23 253H97M278 253H331M421 253H477V42M477 253H568M710 253H796');
 a+=rep(5,i=>sill(102+i*153,42,118))+sill(23,166,94,90)+sill(797,162,105,90);
 a+=rep(3,i=>green(50+i*93,73,21))+desk(136,131,141,73)+lift(137,129,rect(-42,-28,84,56,'#fff7e5')+path('M-37 15L-9 -16L5 -3L34 -20V19H-37Z','#43848c')+dot(21,7,10,'#f6ae46'),-7);
 a+=rep(4,i=>dot(76,111+13*i,5,['#8ca49f','#bd512e','#f6ca67','#244865'][i]))+stool(76,191)+green(245,216,22);
 a+=rep(2,i=>lift(332+i*86,101,panel(-34,-42,68,84,'#e5e0d2')+dot(0,1,26,'#405463')+circle(0,1,21,'#a7c9c9',4)+dot(18,-33,4,teal)));
 a+=stroke('M286 182H467','#36424b',3)+rep(4,i=>hanger(308+i*44,187,['#be693c','#536880','#f3e1b8','#829995'][i]));
 a+=rep(3,i=>rect(33,279+i*46,754,2,'#c6c6b3'))+rep(8,i=>rect(42+i*101,387,29,5,'#f3dda5'));
 a+=panel(30,413,254,188,'#716655')+rect(39,422,236,167,'url(#wood)')+bench(95,461)+bench(212,461)+green(54,556,27)+green(256,563,24)+desk(156,521,125,47)+cup(109,513)+cup(184,525);
 a+=panel(531,418,249,111,'#435662')+rep(11,i=>rect(544+20*i,424,15,97,'#949ea0',2))+stroke('M545 474H765','#37454c',6)+entry(635,466,90)+bike(722,570,-6)+bike(557,570,8);
 a+=doors(413,610,103)+entry(411,582)+rep(2,i=>g(40+i*721,327,rect(-11,-27,22,54,'#373f45',2)+stripe(-27,-6,2),90));
 a+=dawn(rep(3,i=>sunray(95+i*150,51,87,218)))+later(floorMat('#14203885')+light(116,126,154,'sun')+light(172,520,193,'sun')+light(631,230,151,'ice')+light(395,530,143,'ice'));
 a+=rep(4,i=>tiny(39+i*244,263))+tiny(416,603)+tiny(638,84,'ice');
 return a+tag(146,251,'畫室')+tag(377,250,'洗衣間')+tag(155,586,'共用露台')+tag(653,419,'樓梯')+tag(412,521,'入口')
}

defs+=grad('cement','#b7b9bb','#85888a',true)+grad('quilt','#7e8082','#535659',true)+grad('beech','#746963','#494541',true)+grad('sack','#ffbf56','#dc4928',true)+grad('portglass','#cad2d7','#6a747d',true);
const grayMark=(x,y,s)=>tag(x,y,s,'#f3f3ee');
function bai(){
 let a=floorMat('#1c262e')+rect(24,23,772,588,'url(#cement)')+grid(24,23,772,588,118,'#52565941')+rep(870,()=>dot(24+771*rnd(),26+580*rnd(),rnd()*1.6,'#45494e29'));
 a+=rep(7,i=>rep(5,j=>dot(37+i*118,36+j*118,2.7,'#40424677')));
 a+=steelFrame('M355 611H23V23H797V611H460')+rep(7,i=>g(44+104*i,23,panel(0,-9,96,18,'url(#portglass)')+rect(3,-6,90,3,'#e4eef0')))+rep(2,i=>g(796,78+162*i,panel(0,-9,142,18,'url(#portglass)'),90));
 a+=lift(146,179,rect(-83,-123,166,246,'#393b3d',6)+rect(-76,-116,152,228,'#e5e5e4',11)+rect(-60,-108,120,52,'#ababab',12)+rect(-59,-109,118,49,'#f2f1ef',12)+stroke('M-45 -97Q12 -110 49 -95','#d9d9d9',3)+rect(-77,-49,154,164,'url(#quilt)',9)+rect(-76,-48,152,26,'#919396',6)+stroke('M-73 -23H72M-62 -10Q-47 35 -68 95M68 41Q51 61 70 103M-65 102H68','#45484a80',3)+stroke('M-69 -19H69M-63 108H64','#bdc1c285',2));
 a+=lift(488,146,panel(-158,-78,316,156,'url(#beech)')+rep(41,i=>stroke('M-146 '+(i*3.5-71)+'q'+(32+rnd()*50)+' -4 132 0t157 -2',i%2?'#dcd3c327':'#1c1b1b47',1.6)));
 a+=rep(3,i=>lift(399+89*i,121,rect(-13,-8,26,31,'#3a3c3f',4)+rect(-26,16,52,7,'#272b2d',3)+panel(-44,-26,88,43,'#171d21')+rep(6,j=>rect(-37,-19+j*5,16+38*rnd(),2,'#99a4a8',1)),(i-1)*12));
 a+=panel(445,168,91,31,'#222426')+rep(3,j=>rep(11,i=>rect(449+7.6*i,172+8*j,6,6,'#909495',1)))+rect(551,170,16,25,'#b1b3b3',7)+panel(585,168,26,42,'#343638')+rect(588,172,20,31,'#858e92',1);
 a+=rep(2,i=>lift(741,324+i*46,panel(-32,-23,67,46,'#292d31')+rep(7,j=>rect(-21+j*7,-15,3,29,'#73777b'))))+lift(740,288,panel(-34,-29,70,75,'#bec2c1')+panel(-25,-12,51,40,'#212629')+dot(-3,10,12,'#dfdedb')+dot(-3,10,9,'#46413c')+rect(-21,-21,27,5,'#33373a',2));
 a+=rect(32,386,193,217,'#acafb0')+grid(32,386,193,217,25,'#777a7c')+steelFrame('M25 380H229V427M229 526V610')+doors(229,477,92,90);
 a+=panel(48,401,91,86,'#dadcdd')+dot(87,440,7,'#747677')+stroke('M49 488H144V399','#696e72',5)+rect(159,397,45,26,'#e8e8e8',4)+dot(181,439,22,'#dfdfdf',28)+dot(181,441,15,'#898d8f',20)+panel(49,526,102,59,'#e6e5e4')+rect(61,534,78,40,'#9da2a3',13)+dot(101,555,4,'#393d40');
 a+=dawn(rep(7,i=>g(57+i*104,35,path('M0 0H81L-56 354H-137Z','#ffffff23')))+path('M783 76V209L331 528H128Z','#ffffff20'));
 a+=later(floorMat('#10151c88')+light(478,173,251,'fog')+light(730,325,124,'fog')+light(140,190,115,'fog')+rep(3,i=>rect(367+87*i,114,63,3,'#f5f9f7',2))+circle(599,188,21,'#f3f2e6',2));
 a+=lift(623,479,path('M-79 -11C-76 -77 -30 -77 16 -68C70 -57 87 -19 74 30S-8 85 -54 57Q-89 37 -79 -11Z','url(#sack)','#823f2c',4)+path('M-60 3Q-45 -57 3 -45Q51 -43 57 7Q15 70 -43 34Z','#af342d6e')+stroke('M-72 -13Q-46 -77 20 -56M-53 36Q-11 71 42 36M-66 15L-42 0M43 18L70 9','#ffd68c',4)+stroke('M-52 -35L-28 -14M-19 33L-29 59M32 -52L28 -25','#ab472b',4),-19);
 a+=lift(738,518,panel(-39,-47,78,94,'#bc773e')+rect(-33,-41,66,82,'#58381f')+rep(4,i=>g(-15+30*(i%2),-20+40*Math.floor(i/2),rect(-13,-18,26,36,['#f5c447','#4bb4bc','#c63833','#fc8b34'][i],3)+dot(0,0,8,'#ffe4a9')+rect(-11,-16,22,3,'#f8edbd'),i%2?12:-9)),-6);
 a+=doors(408,610,102)+entry(408,580)+later(light(627,490,169,'sun'));
 return a+grayMark(128,497,'衛浴')+grayMark(488,68,'實木書桌')+grayMark(733,222,'咖啡機')+tag(645,586,'窗邊角落')
}
const $pic = (art, s0, own) => { seed = s0 || 41; const body = art(); return (own ? '' : '<defs>' + defs + '</defs>') + body; };
const $put = (id, views) => { $BOX[id] = { views, head: localHead }; };
 $put("F_Container_Dock", [{ art: () => $pic(cargo), times: [{"at":310,"seats":[[370,393]],"pass":[[541,473,6,"海關人員","把清單對折，等司機搖下車窗。"],[714,409,9,"碼頭安保","把識別證遞還給最後一名換班的工人。"],[315,134,11,"理貨員","對完最後一排櫃號，才發現記號筆沒蓋。"],[127,420,3,"船員","解開纏到欄杆上的繩圈，喊岸上的人接一下。"]]},{"at":1360,"seats":[],"pass":[[644,447,9,"碼頭安保","霧裡先傳來輪胎聲，過了一會才看見車燈。"],[358,531,4,"海關人員","船笛蓋過了電話聲。他把聽筒換到另一邊，重新核對櫃號。"],[324,185,1,"吊車手","交班前朝駕駛室打了個手勢。"]]}] }]);
 $put("F_Aether_Towers", [{ art: () => $pic(towers), times: [{"at":930,"seats":[],"pass":[[371,464,7,"遊客","轉好焦距，終於分清哪一座塔離岸最近。"],[214,535,5,"港口工人","在長椅旁吃完麵包，拍掉工裝上的碎屑。"],[658,518,2,"畫畫的人","照著海面上的倒影，替素描補了最後兩筆。"]]},{"at":1215,"seats":[],"pass":[[487,484,12,"夜班技工","在望遠鏡旁停了一會，等港區接駁車進站。"],[128,511,4,"街坊","聽到船笛才抬頭，霧裡只有五盞燈。"]]}] }]);
 $put("F_Harbor_Loft", [Object.assign({ art: () => $pic(loft), times: [{"at":490,"seats":[[506,340]],"pass":[[169,193,5,"畫家","把還沒乾的海景畫往窗戶那邊挪了挪。"],[318,337,4,"輪班工人","攤開手心，數洗衣機找回來的零錢。"],[236,486,9,"技術員","把咖啡放在桌上，低頭看今天的班表。"]]},{"at":1290,"seats":[[699,342]],"pass":[[149,462,11,"鄰居","把露台上最後一杯咖啡喝完才進屋。"],[406,433,8,"夜班工人","剛下樓又折回來，工作證忘在洗衣間了。"]]}] }, { name: "廊道" }),
  Object.assign({ art: () => $pic(bai), times: [{"at":490,"seats":[[654,306]],"pass":[]},{"at":1290,"seats":[[491,265],[611,465]],"pass":[]}] }, { name: "住家" })]);
})();
