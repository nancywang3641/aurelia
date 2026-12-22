// 地圖場所的正俯視平面圖（b）。產生的檔，別手改：圖稿改好重跑本機 tmp/place_plan/build.cjs。點進場所才載（os_phone/map/place_view.js）。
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


const pink='#ff83ac',cyan='#7fe2f3',violet='#b598ff',coal='#222333',cream='#ffeac2',navy='#242f46',slate='#53637a';
defs+=grad('steelB','#8294a2','#455567',true)+grad('nightB','#172139','#523959',true)+grad('floorB','#434053','#272d42',true)+grad('matB','#516182','#34405e',true)+grad('redB','#da675b','#912f41',true)+grad('mintB','#79b6b0','#457378',true);
const day=a=>'<g class="dayOnly">'+a+'</g>';
const ring=(x,y,r,c,width=2,ry=r)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+r+'" ry="'+ry+'" fill="none" stroke="'+c+'" stroke-width="'+width+'"/>';
const neon=(d,c,t=3)=>stroke(d,c+'30',t+10)+stroke(d,c+'75',t+4)+stroke(d,c,t);
const city=(x,y,l,h)=>g(x,y,rect(0,0,l,h,'url(#nightB)')+rep(Math.ceil(l/42),i=>{
 let top=rnd()*h*.65;return rect(42*i,top,39,h-top,'#23263e')+rep(4,j=>rep(Math.floor((h-top)/10),k=>rect(42*i+4+j*9,top+k*10+4,5,4,rnd()>.6?'#f9c28a':'#536080')))})+later(light(l*.65,h/2,210,'rose',h)));
const audioBox=(x,y,a=0)=>lift(x,y,rect(-20,-31,40,62,'#181c2b',5,'#717484',2)+dot(0,-15,10,'#41425a')+dot(0,-15,6,'#202333')+dot(0,11,16,'#495064')+dot(0,11,12,'#242437')+dot(0,11,5,'#101522'),a);
const mixer=(x,y,n=8,a=0)=>lift(x,y,rect(-n*6-6,-29,n*12+12,58,'#1d2635',5,'#72858e',2)+rep(n,i=>g((i-(n-1)/2)*12,0,dot(0,-19,3,[cyan,pink,cream][i%3])+rect(-2,-9,4,32,'#0b1324')+rect(-5,-8+rnd()*22,10,6,'#b8c0cd',2))),a);
const keys=(x,y,n=14,a=0)=>lift(x,y,rect(-6*n-7,-27,n*12+14,54,'#302d38',5)+rep(n,i=>rect(-6*n+12*i,-20,11.5,40,'#faf1df',1))+rep(n-1,i=>[2,6].includes(i%7)?'':rect(-6*n+9+12*i,-20,7,24,'#27222d',1)),a);
const guitar=(x,y,c,a)=>lift(x,y,dot(0,30,24,c,25)+dot(0,6,18,c,16)+rect(-6,-56,12,78,br,3)+rect(-8,-73,16,22,oak,3)+dot(0,25,10,'#352630')+rect(-13,39,26,5,br)+rep(3,i=>rect(i*3-3,-62,1,104,'#f3d897')),a);
const mic=(x,y,a=0)=>g(x,y,dot(0,0,13,'#222536')+stroke('M-3 0l6 -25','#c4c2c9',4)+rect(-4,-34,14,19,'#161b26',6,'#aeafbf',2),a);
const deco=(x,y,l,h,c)=>lift(x,y,rect(-l/2,-h/2,l,h,c,5,'#2b293e',3)+rect(-l/2+4,-h/2+3,l-8,2,'#ffffff40',1));
const glowSign=(x,y,s,c=cyan)=>lift(x,y,rect(-s.length*10-14,-17,s.length*20+28,34,'#202136',7,c,2)+label(0,7,s,c,20));
const strip=(x,y,n,step,c,a=0)=>g(x,y,rep(n,i=>dot(i*step,0,6,c+'33')+dot(i*step,0,3,c)),a);
const couch=(x,y,n,c,a=0)=>lift(x,y,rect(-31*n-6,-31,62*n+12,62,c,11,'#242637',2)+rep(n,i=>rect(-31*n+i*62+2,-15,58,42,c,8,'#24263760',2))+rect(-31*n+3,-28,n*62-6,15,'#ffffff23',7)+rep(2,i=>rect((i?31:-31)*n-6,-27,12,52,c,5,'#24263780')),a);
const bowl=(x,y,c)=>lift(x,y,dot(0,0,17,w)+dot(0,0,14,c)+rep(5,i=>dot(rnd()*16-8,rnd()*16-8,3,i%2?'#79b35e':'#fddb92')));


function dome(){
 let a=floorMat('#101523')+dot(410,310,400,'#495169',304)+dot(410,311,386,'#171e31',292)+ring(410,312,379,'#8389a3',3,285);
 // Curved seating banks have six radial aisles leading to the inner floor.
 const field=[],led=[];
 for(let row=0;row<6;row++){
  const r=263+20*row,h=182+18*row,n=80+row*6;
  for(let i=0;i<n;i++){
   let t=i/n*Math.PI*2,deg=t*180/Math.PI;
   if((deg>218&&deg<322)||Math.abs(deg%45-22.5)<3)continue;
   const x=410+r*Math.cos(t),y=307+h*Math.sin(t);
   field.push(g(x,y,rect(-7,-6,14,12,row<3?'#526081':'#564f78',3)+rect(-7,-6,14,3,'#9395b965',1),deg-90));
   if(rnd()>.24)led.push(g(x,y,rect(-2,-6,4,12,[cyan,pink,cream,violet][i%4],2),deg+20*rnd()));
  }
 }
 a+=field.join('')+ring(410,305,244,'#929bb2',3,162)+dot(410,305,237,'url(#floorB)',153);
 a+=rep(2,k=>g(k?495:205,279,rep(5,j=>rep(7,i=>rect(i*18,j*19,14,13,'#61627a',3)))));
 a+=deco(410,83,323,99,'#232539')+rep(2,i=>deco(199+422*i,121,72,83,slate)+rep(4,j=>rect(176+i*422,94+17*j,46,10,'#252b3e',2)))+deco(410,182,345,142,'#37364c');
 a+=rect(366,228,88,173,'#38374f')+dot(410,364,71,'#494761')+ring(410,364,70,'#979bbd',3)+stroke('M244 190v52h121v65M576 190v52H455v65','#8d9ac3',4);
 a+=rep(2,i=>audioBox(269+282*i,179)+strip(308,123+105*i,14,16,cream))+keys(350,171,7)+mic(457,188,32)+mixer(410,462,10);
 a+=day(rep(2,i=>deco(348+117*i,75,71,45,'url(#steelB)')+rect(327+117*i,68,41,13,coal,3))+stroke('M285 193q17 36 30 18t52 18','#0e131f',3));
 a+=later(floorMat('#12162d68')+led.join('')+light(410,180,290,'iris')+light(414,354,200,'rose')+neon('M244 190v52h121v65M576 190v52H455v65',cyan)+ring(410,364,69,pink,5)+ring(410,364,61,'#ffc2e6',2)+path('M265 117L329 389L444 359Z','#a2ecff32')+path('M562 120L380 360L474 392Z','#ffb2d633')+rep(2,i=>light(257+i*305,141,98,'aqua'))+rep(18,i=>dot(274+i*16,116,4,i%2?pink:w)));
 return a+glowSign(411,33,'後台')+glowSign(410,251,'LUXA 主舞台',pink)+sign(409,508,'控台')+glowSign(410,602,'散場出口',cream)+sign(116,300,'看台')+sign(704,300,'看台')
}

function nova(){
 let a=floorMat('#20293d')+rect(11,12,798,610,'#9ab4bc',154)+rect(20,20,780,594,'#e4e2d9',145)+rect(24,24,772,586,'none',140,'#fff5d2',5);
 a+=rect(67,63,686,508,'#c7d7d7',143)+rect(116,110,588,414,'#e2e8e8',131)+rect(165,158,490,318,'#cad7df',129)+rect(219,188,382,258,'#f8efdd',117);
 a+=lift(410,317,rect(-175,-111,350,222,'#47718a',108,'#ede2b5',8)+rep(3,i=>rect(-159+i*20,-98+i*17,318-i*40,196-i*34,'#233957',85-i*16,'#639aaa',5))+light(0,0,152,'aqua')+dot(0,0,42,'#32476a')+ring(0,0,40,cyan,3)+path('M-25 7L-13 -20L5 9L23 -16L16 19L-3 -5L-11 13Z',cream));
 a+=rep(2,j=>g(410,317,rep(2,k=>g(-136,40*k-19,rect(-83,-17,166,34,'#425568',8)+rep(17,i=>rect(-72+i*9,-12,7,24,steel))+entry(k?60:-60,0,k?-90:90))),180*j));
 const tablet=(x,y,rot)=>lift(x,y,rect(-16,-20,32,40,navy,4)+rect(-13,-16,26,32,'url(#pool)',2)+stroke('M-9 8l7 -10l6 5l6 -13',cyan,3),rot);
 const headset=(x,y)=>lift(x,y,stroke('M-19 9v-9a19 19 0 0 1 38 0v9','#2a3744',6)+rep(2,i=>rect(i*36-24,-1,12,21,slate,5,'#99d7df',2)));
 const drone=(x,y)=>g(x,y,rep(4,i=>g(0,0,rect(-3,0,6,23,navy)+dot(0,22,12,'#486378')+ring(0,22,10,'#a0eeee')+rect(-8,21,16,2,w),45+90*i))+dot(0,0,11,cream));
 a+=rep(2,i=>g(410,317,desk(0,-252,345,72,'#f9f8ee')+rep(5,k=>i?headset(-126+k*63,-251):tablet(-126+k*63,-250,11)),i*180));
 a+=desk(91,317,108,297,'#f0f1e9')+rep(3,i=>drone(91,213+i*104));
 a+=desk(733,315,99,283,navy)+rep(3,i=>g(735,218+94*i,rect(-31,-26,62,52,'#47536f',9)+rect(-24,-16,48,32,'#142639',10)+rect(-18,-12,36,24,'url(#glass)',8)+dot(-10,0,7,navy)+dot(10,0,7,navy)));
 a+=green(139,107,30)+green(670,533,30)+green(140,530,30)+green(665,107,30);
 a+=later(floorMat('#1e295268')+rep(2,i=>light(410,62+505*i,242,'aqua',87))+light(720,316,150,'iris',208)+light(75,307,111,'aqua',199)+rect(226,198,368,236,'none',118,cyan,4)+strip(280,112,14,20,cream)+strip(280,522,14,20,cream));
 return a+glowSign(412,396,'NOVA 4F')+sign(410,121,'數位試用')+sign(412,522,'耳機')+glowSign(89,149,'飛行器',cream)+glowSign(724,152,'沉浸體驗',violet)
}

function art(){
 let a=floorMat('#998e8c')+grid(0,0,820,634,31,'#e6d5c829')+inside(14,15,351,228,board)+inside(455,15,350,228,'#50445f')+rect(0,257,820,102,'#5b5468');
 a+=desk(161,96,195,79)+rep(5,i=>g(88+i*33,90,rect(-14,-26,29,57,['#f5dea5','#387f92','#ce635d','#504167','#88b08a'][i],3)+rect(-8,-23,3,50,'#ffffff46'),-8+i*5))+papers(231,103)+stool(160,165,'#97615c');
 a+=rep(6,i=>rect(284+9*i,41,16,114,['#415664','#f1c38f','#905266'][i%3],5))+rect(275,49,76,6,steel)+green(47,192,21)+rect(208,231,85,24,board)+doors(251,242,77);
 a+=rect(504,29,253,66,'#9a5261',20)+rect(534,35,193,50,'#3e354f',14)+rep(3,i=>rep(8,j=>rect(499+33*j,117+i*35,29,22,'#bf6563',6,'#3c263d',2)))+rect(589,231,85,24,'#50445f')+doors(632,242,79);
 a+=rep(14,i=>rect(2+i*60,267,53,81,'#282f42',4,'#93828d',2));
 const beat='M0 313L45 310L65 288L98 336L141 296L180 319L220 299L270 311L297 274L334 339L390 306L430 320L470 287L512 326L560 309L578 280L621 341L664 299L718 330L747 291L782 311H820';
 a+=stroke(beat,'#a37891',9)+day(stroke(beat,'#ffd39e',3))+rep(2,j=>g(8+581*j,472,rect(0,0,221,155,'#3f3452',6)+rep(5,i=>g(i*44,0,path('M0 0l39 5l-5 44l-18 -21l10 112l-19 -4Z',[pink,'#37bec1',gold,violet,'#e76d42'][i]),0))+stroke('M5 95Q51 12 115 77T209 18',cream,6)));
 a+=day(rep(3,i=>g(292+116*i,547,stroke('M-29 37L0 -37L30 37',br,7)+deco(0,0,74,66,'#f6efdc')+path('M-27 22l12 -38l20 21l15 -26l9 43Z',[teal,'#d36955','#5670a2'][i])+dot(-8,-17,8,gold)))+bike(122,408,-7)+bike(693,412,8));
 a+=later(floorMat('url(#dusk)')+neon(beat,cyan,4)+light(189,326,161,'iris')+light(598,328,200,'rose')+light(636,72,157,'rose')+rect(266,478,284,136,'#4f3a5a',19,pink,4)+light(407,545,194,'iris')+audioBox(297,533)+audioBox(521,534)+mic(428,521)+guitar(348,565,'#ca8257',38)+rep(6,i=>lamp(183+90*i,380)));
 return a+glowSign(108,241,'服裝工作室',cream)+glowSign(721,241,'小劇院',pink)+glowSign(409,307,'脈衝牆',cyan)+day(sign(415,601,'露天畫展'))+later(glowSign(414,602,'街頭演出',cream))
}

function bazaar(){
 let a=floorMat('#53404c')+grid(0,0,820,634,32,'#291c303d')+rect(149,0,522,634,'#725457')+grid(149,0,522,634,53,'#d6a27038');
 function booth(x,y,c,type,rot=0){
  let z=rect(-88,-66,176,132,'#352338',6,'#bf9366',3)+rect(-82,-61,164,116,oak,4);
  if(type===0)z+=rect(-74,-30,148,72,'#473739',6)+rep(8,i=>g(-62+18*i,6,stroke('M0 -30v69','#e9ba77',3)+rep(3,j=>rect(-7,-23+16*j,14,14,j===1?'#e4893f':'#b3532e',4,'#f4ca71')),5));
  if(type===1)z+=rep(3,i=>bowl(-51+52*i,13,'#a94d32'))+rep(4,i=>stroke('M'+(-69+i*44)+' -22q11 -7 2 -13t1 -12','#ffffff80',3));
  if(type===2)z+=rep(2,j=>rep(5,i=>g(-59+30*i,-15+j*34,dot(0,0,13,'#fff2ce')+dot(0,0,11,[pink,'#8dd4a0','#ffad51'][i%3])+dot(1,-3,4,'#fcecd3')+stroke('M3 0l6 -13',w,2))));
  if(type===3)z+=rep(3,i=>rep(2,j=>g(-48+48*i,-14+39*j,rect(-18,-16,36,30,navy,5)+dot(0,0,11,[cyan,pink,cream][i])+dot(0,0,6,navy))));
  return g(x,y,z+rep(10,i=>rect(-90+18*i,-67,18,38,i%2?c:cream,4))+rect(-90,-69,180,7,c,3)+rep(5,i=>dot(-73+i*36,55,5,cream)),rot)
 }
 for(let j=0;j<3;j++){
  a+=booth(78,105+210*j,['#ba4c45','#338476','#ad4873'][j],j, -90);
  a+=booth(744,105+210*j,['#d3943c','#a74551','#556ca0'][j],(j+2)%4,90)
 }
 a+=desk(410,148,188,68,oak)+desk(410,480,188,68,oak)+rep(2,j=>rep(3,i=>stool(349+61*i,85+331*j,'#993e44')+stool(349+61*i,208+331*j,'#993e44')+bowl(347+62*i,145+334*j,'#bc662f')));
 a+=day(rep(2,i=>g(66+680*i,308,rect(-49,-87,98,174,'#756678',6)+rep(8,j=>rect(-44,-81+j*21,88,3,'#aca3a1')))));
 a+=later(floorMat('#20133a54')+rep(2,j=>rep(3,i=>light(113+600*j,113+203*i,154,i===2?'rose':'fire')))+light(409,324,225,'sun'));
 for(let y of [25,270,560]){
  a+=stroke('M135 '+y+'q275 59 550 0','#271d33',4);
  a+=rep(10,i=>g(152+i*57,y+9+28*Math.sin(i*Math.PI/9),rect(-7,-6,14,25,coal,3)+dot(0,7,12,i%3?'#cd4540':'#f6ae51',14)+later(light(0,9,52,'fire')+dot(0,7,6,'#ffdb7d',10))))
 }
 return a+sign(85,107,'烤串')+sign(85,319,'湯麵')+sign(740,107,'冰飲')+sign(742,318,'小物')+glowSign(410,304,'夜市口',cream)+sign(410,604,'往 24 號街')
}

function arena(){
 let a=floorMat('#1d2230')+rect(13,14,794,606,'#464455',18,'#707289',5)+grid(16,16,790,604,41,'#1719253d');
 a+=rect(28,29,186,575,'#272e3b',12)+rect(609,29,180,575,'#262f39',12);
 a+=rep(4,i=>lift(81,105+i*115,dot(0,0,39,'#162032')+dot(0,0,32,'url(#redB)')+ring(0,0,27,'#802636',3)+rep(4,k=>g(0,0,rect(-4,-25,8,18,coal,2),k*90))+dot(0,0,9,steel)))+bench(122,558);
 a+=rep(6,i=>g(730,83+i*86,rect(-49,-32,98,65,'#414d59',6)+rep(2,k=>g(0,22*k-12,rect(-35,-3,70,6,steel)+rep(2,j=>rect(-33+54*j,-10,12,20,coal,3))))));
 a+=rep(2,k=>rep(2,j=>rep(7,i=>g(264+i*49,54+k*472+j*44,rect(-20,-17,40,36,'#242536',5)+rect(-16,-12,32,26,k?'#715463':'#455971',5)+rect(-17,-14,34,6,'#ffffff36',3),180*k))));
 a+=deco(408,308,356,346,'#171e31')+rect(248,154,320,308,'url(#matB)',4,'#b8b4bb',4)+ring(408,308,80,'#bcc5d855',6)+ring(408,308,69,'#bcc5d844',2)+path('M360 338l28 -71l55 53l17 -50l-25 78l-47 -48Z','#d9dcdf55');
 a+=rep(3,i=>rect(250+i*7,156+i*7,316-i*14,304-i*14,'none',2,['#e4625e',w,'#638ed3'][i],4))+rep(4,i=>g(408,308,rect(-172,-165,33,32,[w,'#c33546',w,'#3f7dbd'][i],5,'#302c3b',3),90*i));
 a+=rect(565,253,50,105,'#232536',5)+rep(4,i=>rect(569+i*12,258,9,94,steel,2));
 a+=day(rep(2,i=>g(398+i*46,298+29*i,dot(0,0,18,'url(#redB)')+rect(-12,7,24,18,'#c24644',4)+rect(-12,19,24,6,w),i?42:-20)));
 a+=later(floorMat('#11142a77')+light(411,305,254,'ice',240)+light(268,174,133,'rose')+light(551,442,113,'aqua')+neon('M236 125H582M236 490H582',cream,2)+strip(245,134,19,18,cyan)+strip(245,484,19,18,pink));
 return a+glowSign(409,198,'擂台',cream)+sign(114,596,'沙袋區')+sign(701,591,'重訓區')+glowSign(410,606,'後排看台',pink)
}

function police(){
 let a=floorMat('#233446')+inside(16,16,788,600,'#bbcaca')+grid(20,20,782,592,39,'#72889949')+rect(29,28,233,311,'#859098')+rect(545,26,245,203,'#a0b1ba')+rect(27,362,365,243,'#cfc6ad');
 a+=cut('M271 16v100m0 79v154H16M538 16v220h44m82 0h140M537 236v41m0 86v251M270 350h131v86m0 101v80','#627380');
 a+=rep(2,i=>g(0,i*155,desk(108,98,119,61,'#687b8c')+rect(52,71,112,54,'#96a3a4',4)+rect(53,72,30,50,'#d4d1c2',5)+rect(89,72,74,52,'#586c7e',4)+rect(184,45,10,127,navy,2)+rep(11,j=>rect(180,45+j*12,18,5,steel))+rect(183,115,12,12,gold,2)));
 a+=rect(22,179,170,13,'#4a5a66')+rect(263,117,16,77,steel)+rect(269,119,5,71,navy)+deco(409,71,176,73,steel)+screen(365,75,180)+screen(445,75,180)+chair(404,137,180,'#607986');
 a+=desk(669,131,143,57,'#909e98')+chair(670,68)+chair(669,194,180)+papers(629,130)+cup(715,130)+dot(657,130,9,navy)+dot(657,130,4,'#e44d42');
 a+=desk(196,415,301,66,'#485b70')+screen(121,412,180)+screen(264,412,180)+papers(187,410)+rep(3,i=>chair(80+i*65,560,180,'#778da3'))+green(352,570,27);
 a+=rep(2,i=>desk(666,334+146*i,175,55,oak)+screen(636,332+146*i,180)+papers(701,331+146*i)+chair(665,390+146*i,180,'#526981'));
 a+=sill(807,392,192,90)+sill(408,16,155)+sill(161,615,214)+rect(418,601,97,26,tile)+doors(465,616,92);
 a+=day(sunray(310,27,166,227))+later(floorMat('#19305a50')+light(415,449,236,'ice')+light(138,407,150,'iris')+light(462,639,144,'rose')+light(698,399,184,'ice')+light(664,117,92,'sun'));
 return a+sign(144,349,'拘留室')+sign(369,222,'值班台')+sign(738,236,'詢問室')+sign(196,456,'受理櫃檯')+sign(664,580,'辦公區')+glowSign(468,550,'入口')
}

function loft(){
 let a=city(0,0,820,634)+inside(16,73,788,541,board)+rect(26,82,445,324,'url(#floorB)')+rect(635,87,157,180,tile);
 a+=cut('M479 73v337H367m-88 0H16M628 73v109m0 67v29h176M479 281h79M803 422H636m-107 0h-50','#6d5855');
 a+=rep(3,i=>sill(101+i*147,72,122))+sill(558,73,104)+sill(805,353,98,90)+sill(17,506,129,90)+rect(477,603,79,24,board)+doors(517,615,76);
 a+=rep(2,i=>rep(11,j=>rect(34+i*398,96+j*27,27,23,'#1e2333',3,'#656078',1)+stroke('M'+(38+i*398)+' '+(101+j*27)+'h18l-18 13h18','#3a374a',3)));
 a+=rect(85,108,322,235,'#3a2b48',15,'#936879',4)+rect(98,121,296,209,'none',10,'#c278864d',3);
 a+=deco(247,155,244,76,'#715247')+audioBox(126,151)+audioBox(368,151)+mixer(249,159,12)+rect(180,97,136,25,'#17192c',3)+rep(30,i=>rect(186+i*4,109-rnd()*8,2,4+rnd()*9,i%2?pink:cyan))+chair(247,233,180,'#584e67');
 a+=keys(94,257,9,90)+mic(370,250,15)+guitar(152,316,'#b76237',25)+guitar(217,328,'#668c97',18)+rep(2,i=>dot(392,331+i*32,15,coal)+ring(392,331+i*32,7,cream));
 a+=lift(553,188,rect(-51,-88,102,170,'#725b4a',6)+rect(-46,-82,92,160,'url(#sheet)',6)+rect(-34,-75,68,35,w,8)+rect(-46,-35,92,113,'#64758c',5)+rect(-46,-30,92,18,'#92a3b8'));
 a+=rect(649,98,67,122,w,25)+rect(657,107,51,105,sea,22)+dot(681,123,6,steel)+dot(755,136,24,w,32)+rect(731,98,48,22,steel,5)+desk(759,226,50,54,w)+dot(759,227,17,sea);
 a+=desk(731,328,78,60,oak)+dot(729,327,25,coal)+ring(729,327,18,slate)+dot(729,327,7,gold)+rep(6,i=>rect(649+6*i,316,5,35,[teal,br,w][i%3]))+desk(752,519,69,161,steel)+rect(732,539,41,48,sea,6)+dot(750,461,24,'#272736')+desk(617,488,123,61)+cup(655,479)+stool(586,552)+stool(655,552);
 const pot=lift(0,0,rect(-4,-46,9,39,coal,4)+dot(0,0,21,steel)+dot(0,0,17,'#af673d')+rep(6,i=>stroke('M-12 '+(-8+3*i)+'q6 -5 12 0t11 0','#fbe49d',2)));
 a+=day(g(750,462,pot,90)+dot(748,505,18,steel)+dot(748,505,6,coal))+later(g(587,480,pot,292)+dot(650,490,20,steel)+ring(650,490,15,w)+stroke('M636 491q9 -11 15 -3t10 -4M638 498l26 -18','#ffe99a',3));
 a+=couch(170,461,3,'#94666d')+desk(174,552,150,62)+book(134,552,teal,9)+cup(205,550)+green(49,573,27)+green(756,384,23)+desk(385,518,42,120,navy)+rect(372,471,13,89,'#121628',3)+strip(390,485,6,14,cyan,90);
 a+=day(sunray(84,84,239,148))+later(floorMat('#23173565')+light(244,143,208,'iris')+light(365,241,130,'rose')+light(97,237,140,'aqua')+light(127,545,170,'rose')+light(639,495,184,'sun')+neon('M64 378V91M428 92V378',pink,2));
 return a+glowSign(251,389,'家庭錄音室',pink)+sign(555,306,'臥室')+sign(716,278,'浴室')+sign(307,577,'客廳')+sign(660,595,'餐廚')
}
const $pic = (art, s0, own) => { seed = s0 || 41; const body = art(); return (own ? '' : '<defs>' + defs + '</defs>') + body; };
const $put = (id, views) => { $BOX[id] = { views, head: localHead }; };
 $put("B_LUXA_DOME", [{ art: () => $pic(dome), times: [{"at":930,"seats":[[420,168]],"pass":[[412,416,3,"音控師","把推桿退了半格，朝台上比了個手勢。"],[206,143,8,"場務","剛把最後一箱線材送到側台。"],[587,325,5,"燈光師","從側看台確認追光有沒有掃過第一排。"]]},{"at":1240,"seats":[[410,359]],"pass":[[393,166,6,"鍵盤手","看見台前的手勢，把間奏多彈了八小節。"],[178,211,3,"引座員","沿著走道帶兩個遲到的觀眾入座。"],[211,397,2,"歌迷","聽到前奏，立刻把手燈換成了粉色。"],[642,365,9,"攝影師","等全場的燈同時亮起來。"],[524,482,12,"場務","從耳機裡聽見安可曲的倒數。"],[340,548,4,"觀眾","隔著人群朝另一區的朋友揮手。"]]}] }]);
 $put("B_NOVA_Mall", [{ art: () => $pic(nova), times: [{"at":965,"seats":[[275,130],[172,289]],"pass":[[661,238,2,"店員","拿出一副剛清潔好的頭戴裝置。"],[560,496,7,"顧客","聽完同一首歌，猶豫要挑哪副耳機。"],[321,330,1,"旅客","剛上四樓，回頭看朋友有沒有跟上。"]]},{"at":70,"seats":[[665,336],[445,200]],"pass":[[116,400,9,"夜班店員","把飛行器一架架放回充電座。"],[325,462,6,"顧客","摘掉耳機才發現同伴已經走遠了。"]]}] }]);
 $put("B_Graffiti_Buildings", [{ art: () => $pic(art), times: [{"at":880,"seats":[[156,164],[350,443]],"pass":[[534,475,4,"畫家","把歪掉的畫架往牆面轉了一點。"],[622,170,3,"劇場技師","從最後一排檢查字幕能不能看清楚。"]]},{"at":1275,"seats":[[413,519]],"pass":[[274,414,6,"學生","拿著手機錄了一段，鏡頭裡全是發光的牆。"],[547,403,12,"觀眾","散場走出小劇院，恰好聽見熟悉的前奏。"],[689,504,7,"塗鴉作者","靠在自己的作品前跟著哼。"],[260,300,2,"攝影師","退到牆邊才拍得下整個舞台。"],[102,149,5,"助理","把明天送去拍攝的衣服裝進防塵袋。"]]}] }]);
 $put("B_Night_Market", [{ art: () => $pic(bazaar), times: [{"at":1085,"seats":[[200,135],[351,208]],"pass":[[635,404,3,"攤主","燈才掛上，第一位客人就來了。"],[562,91,7,"學生","一邊看飲料單，一邊問同學要幾分糖。"]]},{"at":1365,"seats":[[627,300],[211,345]],"pass":[[357,411,10,"歌迷","手燈還沒收，先把兩碗熱湯放穩。"],[497,208,11,"觀眾","找到了空位，正朝走道那邊招手。"],[642,150,3,"夜班店員","隔著冰桶大聲喊取餐號碼。"],[222,493,8,"路人","剛買的冰融得太快，只好站在攤前吃完。"],[554,535,12,"學生","吃完這輪，還想走去 24 號街。"]]}] }]);
 $put("B_Nocturne_Arena", [{ art: () => $pic(arena), times: [{"at":1040,"seats":[[161,226],[656,355]],"pass":[[378,413,9,"教練","彎腰壓了壓台角的墊子。"],[545,94,4,"工作人員","正在第一排貼上座位號。"]]},{"at":1290,"seats":[[331,298],[256,562],[638,220]],"pass":[[496,343,11,"拳手","沿著邊繩移動，試著找回自己的節奏。"],[399,421,2,"裁判","在兩人身後調整位置，讓開拳路。"],[515,77,7,"觀眾","跟著鈴聲從座位上站起來。"]]}] }]);
 $put("B_Nocturne_Police", [{ art: () => $pic(police), times: [{"at":910,"seats":[],"pass":[[112,496,4,"失主","把遺失物的照片一張張翻給值班員看。"],[69,381,1,"值班員","在表格上補寫最後看見錢包的時間。"],[670,394,9,"警員","正在整理上一班留下來的筆錄。"],[405,138,5,"勤務員","看了一眼時鐘，接起轉來的電話。"]]},{"at":135,"seats":[[122,105],[274,495],[428,436]],"pass":[[69,381,1,"值班員","把受理單轉過來，指了一下簽名的位置。"],[671,188,6,"當事人","在詢問室等筆錄印出來。"],[661,390,9,"警員","拿起辦公桌上剛響的電話。"]]}] }]);
 $put("B_Residential_Zone", [{ art: () => $pic(loft), times: [{"at":1010,"seats":[[250,236]],"pass":[[367,300,5,"合作樂手","站在麥克風旁，等耳機裡的倒數。"]]},{"at":35,"seats":[[578,552],[177,459]],"pass":[]}] }]);
})();
