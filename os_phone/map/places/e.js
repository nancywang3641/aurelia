// 地圖場所的正俯視平面圖（e）。產生的檔，別手改：圖稿改好重跑本機 tmp/place_plan/build.cjs。點進場所才載（os_phone/map/place_view.js）。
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


const inkE='#172831',iron='#44555b',tin='#708388',rust='#aa6343',amber='#ffc579',aqua='#94e6dc',fog='#ced7ce';
defs+=grad('corrugated','#9eabac','#515c65',true)+grad('cold','#364e5b','#152833',true)+grad('rain','#142b4244','#100f2f99',true)+grad('deep','#1a2533','#090f1c',true);
defs+='<pattern id="slab" width="111" height="86" patternUnits="userSpaceOnUse">'+rect(0,0,111,86,'#80817a',1,'#565f5b',1.6)+rect(3,3,105,80,'none',1,'#d3cab32f')+rep(32,i=>dot(rnd()*111,rnd()*86,1+rnd(),i%2?'#282e3823':'#f1e5c41d'))+'</pattern>';
const slab='url(#slab)',cold='url(#cold)',dark='url(#deep)';
const day=a=>'<g class="dayOnly">'+a+'</g>';
const ring=(x,y,r,c,width=2,ry=r)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+r+'" ry="'+ry+'" fill="none" stroke="'+c+'" stroke-width="'+width+'"/>';
const tag=(x,y,s,c=amber,b=inkE)=>lift(x,y,rect(-s.length*10-13,-16,s.length*20+26,32,b,5,c,1.4)+label(0,7,s,c,20));
const rail=(d,c=rust)=>stroke(d,'#111e27',12)+stroke(d,c,7)+stroke(d,'#ffdfbb50',2);
const block=(x,y,l,h,c=slab)=>rect(x,y,l,h,c,4,'#172730',13)+rect(x,y,l,h,'none',3,'#887566',6);
const pillar=(x,y)=>lift(x,y,rect(-17,-17,34,34,iron,2,'#283333',4)+rect(-13,-13,26,26,'#b1a899',2)+rect(-16,11,32,6,'url(#danger)'));
const lampLine=(x,y,n,step,a=0)=>g(x,y,stroke('M0 0q'+(n-1)*step/2+' 34 '+(n-1)*step+' 0',inkE,3)+rep(n,i=>g(step*i,17*Math.sin(Math.PI*i/(n-1)),rect(-3,-1,6,11,inkE,2)+dot(0,10,6,amber)+later(light(0,13,70,'sun')+dot(0,9,4,w)))),a);
const evening=(...pts)=>later(floorMat('url(#rain)')+pts.map(([x,y,r=154,c='sun'])=>light(x,y,r,c)).join(''));
const puddle=(x,y,r)=>g(x,y,dot(0,0,r,'#96cbdb42',r*.28)+rep(5,i=>rect(-r*.72+r*rnd(),r*.32*rnd()-r*.16,r*(.15+.35*rnd()),2,'#e3fbff86',2)),-9);
const rain=(x,y,l,h)=>rep(Math.floor(l*h/2850),i=>g(x+rnd()*l,y+rnd()*h,stroke('M0 0l-5 14','#b9d9e14a',1.6)));
const sheet=(x,y,l,h,c)=>g(x,y,rect(0,0,l,h,c,3,'#343338',2)+rep(Math.floor(l/13),i=>rect(i*13+4,0,4,h,'#1e263542')+rect(i*13+8,1,2,h-2,'#ffffff40'))+rep(4,i=>dot(i%2?l-7:7,i<2?6:h-6,2,inkE)));
const box=(x,y,c=rust,angle=0)=>lift(x,y,rect(-23,-20,46,40,c,3,'#493e32',2)+rect(-19,-16,38,32,'none',2,'#ffdda179',2)+stroke('M-17 -14l34 28m-34 0l34 -28','#50392282',4),angle);
const meal=(x,y)=>lift(x,y,dot(0,0,19,'#9b3f35')+dot(0,0,17,w)+dot(0,0,14,'#bb7042')+rep(4,i=>stroke('M-9 '+(-5+i*4)+'q4 -5 9 0t9 0','#ffe6ac',2))+dot(4,-4,5,w)+dot(5,-4,3,gold)+stroke('M7 8l19 -26M12 11l18 -24','#69382a',2));
const can=(x,y,c,a=0)=>lift(x,y,rect(-7,-13,14,26,c,3)+rect(-7,-13,14,4,steel,2)+rect(-7,10,14,3,steel,2)+path('M3 -7L-5 2H0L-2 8L5 -2H1Z',ivE),a);
const ivE='#ffebcb';
const blanketBed=(x,y,c,angle=0)=>lift(x,y,rect(-40,-76,80,152,'#373736',6,'#222c2d',3)+rect(-36,-70,72,141,'url(#sheet)',6)+rect(-29,-66,58,30,'#e0dbcc',9,'#b0ac9c')+rect(-36,-29,72,96,c,4)+rect(-36,-31,72,12,'#ffffff52',4)+rep(3,i=>stroke('M-28 '+(41+i*6)+'h56','#d8c89d70',2)),angle);
function rotor(x,y,r,c=iron){
 return lift(x,y,dot(0,0,r,inkE)+ring(0,0,r*.94,c,5)+rep(10,i=>g(0,0,path('M0 0Q-'+r*.5+' -'+r*.22+' -'+r*.33+' -'+r*.78+'L0 -'+r*.84+'Q-'+r*.27+' -'+r*.3+' 0 0Z',c,'#e5e4d859',1),36*i))+dot(0,0,r*.24,steel)+dot(0,0,r*.13,inkE))
}
const panel=(x,y,a=0,c=aqua)=>lift(x,y,rect(-40,-22,80,44,inkE,4,'#839da4',2)+rect(-36,-18,72,36,'#14232c',3)+rep(5,j=>rect(-31,-13+6*j,12+40*rnd(),2,j%3?c:amber))+rect(-23,25,46,12,iron,2)+rep(3,i=>stroke('M-19 '+(28+3*i)+'h38','#a4b2ad',1)),a);
const pot=(x,y,r=25)=>lift(x,y,rect(-r-8,-5,r*2+16,10,iron,3)+dot(0,0,r,steel)+dot(0,0,r-4,'#9a4f29')+rep(10,i=>dot((rnd()-.5)*r*1.22,(rnd()-.5)*r*1.2,4,i%2?'#f4cc7e':'#93a951')));
const lineWash=(x,y,n,a=0)=>g(x,y,stroke('M0 0h'+n*46,inkE,3)+rep(n,i=>g(23+i*46,2,path('M-8 0h16l13 9l-6 9l-4 -3v25h-22v-25l-4 3l-6 -9Z',['#e0c690','#627c9b','#b46854','#97b2a5'][i%4],inkE,1)+rect(-5,-3,5,8,br,1),rnd()*10-5)),a);


function towerBase(){
 let a=floorMat(cold)+rep(32,i=>g(rnd()*816,rnd()*632,rect(-32,-26,66,51,'#273342',3,'#465462',2)+rect(-23,-19,33,12,'#15202c'),6));
 a+=path('M28 40H784V445L759 477L781 505L720 602H37V345L65 328L27 284Z',slab,inkE,12)+cut('M28 278V40H784V396M34 353V602H352M463 602H700','#716654');
 a+=rail('M72 58h649','#9c5440')+rail('M664 62v35H231v61',tin)+rep(4,i=>pillar(54+i*236,70))+rep(3,i=>pillar(53+i*241,571));
 a+=rect(63,410,178,145,inkE,3)+rep(2,i=>rep(9,k=>rect(72+i*78,422+k*14,74,12,steel,2)))+entry(108,489)+entry(190,489,180)+rail('M63 555V402H239V553',rust);
 return a
}
function landing(s='出入口'){
 return tag(152,381,'共用樓梯')+tag(406,593,s)+rect(352,605,109,7,'url(#danger)')
}
function lower(){
 let a=towerBase();
 a+=block(73,100,222,228,'#89776a')+rect(205,316,67,22,slab)+blanketBed(131,211,'#727758')+box(249,212,br,-4)+box(250,256,rust,4)+sheet(69,92,230,55,'#527579');
 a+=block(509,111,243,183,board)+rect(555,284,88,22,slab)+desk(633,162,204,72,steel)+pot(587,161)+rep(3,i=>meal(640+i*36,161))+green(716,250,22);
 a+=desk(526,425,255,84)+rep(4,i=>stool(434+60*i,355,i%2?rust:iron)+stool(434+60*i,495,i%2?iron:rust))+rep(3,i=>meal(452+i*72,426))+cup(642,408);
 a+=lineWash(327,122,3)+bike(333,417,83)+bike(333,499,95)+puddle(439,541,57)+green(318,236,28)+green(663,559,25)+box(703,353,teal,10);
 a+=evening([134,206],[605,188],[534,413],[394,536])+lampLine(297,269,6,40)+lampLine(414,312,7,42)+rain(0,0,820,40);
 return a+landing()+tag(168,313,'落腳處')+tag(683,294,'共用灶')+tag(525,545,'長桌')
}
function middle(){
 let a=towerBase()+rect(283,324,401,33,'#484843')+rep(8,i=>rect(285+i*51,327,47,26,'#788388',3))+rail('M289 323H689',tin);
 a+=rep(3,i=>g(83+226*i,122,block(0,0,198,165,board)+blanketBed(94,53,['#478385','#ab6a4b','#6e6882'][i],90)+desk(46,128,63,39)+book(44,127,jadeE,18)+rect(95,156,72,19,slab)+doors(131,165,66)+sheet(0,-21,201,28,['#688084','#aa7257','#718766'][i])));
 a+=lineWash(282,365,4)+rep(2,i=>g(661+i*65,411,rect(-31,-31,62,62,'#c5d2ce',5,inkE,3)+dot(0,0,23,iron)+dot(0,0,18,'url(#glass)')+ring(0,0,14,w)));
 a+=rect(536,468,155,89,teal,16)+rep(3,i=>dot(562+i*45,510,21,'#405a65')+dot(562+i*45,510,16,sea))+rail('M708 509h30V340h35',tin)+green(301,504,22)+puddle(484,479,44);
 a+=evening([152,201],[400,213],[636,179],[613,471])+lampLine(282,306,7,65);
 return a+landing('樓梯間')+tag(377,81,'住戶層')+tag(373,441,'曬衣處')+tag(641,362,'洗衣')+tag(610,553,'蓄水')
}
const jadeE='#387270';
function upper(){
 let a=towerBase();
 a+=path('M0 199L58 197L115 165L168 198L197 176L258 201L232 231L283 280L203 341L161 309L98 346L0 318Z',dark,'#b5a695',6)+rail('M55 165l31 -17M43 350l48 -21M228 198l38 -17',rust);
 a+=g(152,254,rect(-41,-124,82,245,'#392e29')+rep(4,i=>rect(-39+i*20,-120,18,238,oak,2))+rep(4,i=>rect(-42,-90+i*60,85,4,'#392e2980')),-14);
 a+=rect(497,91,263,141,iron,4,inkE,10)+sheet(502,96,252,104,'#4b5961')+rotor(546,145,33,tin)+rotor(707,145,33,tin)+rect(570,190,108,46,inkE,4)+rect(581,197,85,30,steel,3)+dot(671,206,6,'#fa7254');
 a+=rail('M497 171h-73v-57h-98',tin)+rail('M501 191H374v67',rust)+rect(480,280,278,13,'url(#danger)')+rep(4,i=>dot(505+i*75,287,4,'#ee7250'));
 a+=rep(3,i=>g(332+i*111,399+i%2*79,rect(-34,-38,68,76,iron,5,inkE,2)+rect(-33,-24,66,13,'url(#danger)')+entry(0,9,90),-7+i*8));
 a+=rail('M601 396h133v85H601',rust)+rect(600,415,134,9,tin)+puddle(533,515,67)+puddle(357,294,42)+rep(5,i=>box(667+30*Math.cos(i*2),545+31*Math.sin(i*2),i%2?iron:br,i*25));
 a+=evening([403,402,198,'ice'],[626,231,105,'fire'],[164,332,156])+rain(0,20,820,600)+lamp(280,345)+lamp(695,354);
 return a+landing('連廊')+tag(148,107,'斷橋')+tag(428,344,'跑酷場')+tag(620,72,'舊冷卻機房',aqua)
}

function real404(){
 let a=floorMat(dark)+block(24,22,772,585,cold)+grid(32,30,755,570,42,'#95b2b329');
 a+=rail('M68 580V65H733V557',tin)+rail('M83 483V81H719V245',rust)+rep(3,i=>g(16+i*15,0,stroke('M138 234C101 350 458 284 358 432S675 504 673 376',['#81b9cd','#14161c','#c48a49'][i],4)));
 a+=rep(2,i=>rotor(335+i*137,98,52,'#6c8485'))+rail('M331 144V211H464V145',tin);
 const rack=(x,y)=>lift(x,y,rect(-40,-103,80,206,'#10151e',5,'#73858d',2)+rep(12,i=>rect(-34,-96+i*16,68,13,'#2c3643',2)+rep(6,j=>rect(-29+j*5,-93+i*16,2,7,'#141a21'))+dot(18,-90+i*16,2,i%3?aqua:amber)+dot(27,-90+i*16,2,'#66ba8c'))+rect(-40,-113,80,6,'#818b91',2));
 a+=rep(2,i=>rack(107+i*101,178)+rack(615+i*101,178))+light(167,148,193,'ice')+light(672,174,188,'aqua');
 a+=desk(385,325,290,82,'#785844')+panel(286,300,-12)+panel(385,279)+panel(483,300,12)+chair(384,393,180,'#596772')+meal(308,339)+can(445,339,teal,13)+can(476,346,rust,-24);
 a+=lift(120,449,rep(2,i=>stroke('M'+(i?48:-48)+' -93v186',steel,7))+rect(-43,-84,86,168,'#818565',3,'#a4a997',2)+rect(-35,-80,70,41,'#c1b99e',6)+rect(-43,-30,86,100,'#536359',3)+stroke('M-38 -22l68 40l-23 38l26 11','#718270',6));
 a+=desk(675,395,98,81,iron)+rep(3,i=>box(573+i*63,490,iron,i*9))+rep(3,i=>rect(643+i*26,375,21,38,inkE,3,'#819197',1)+rect(646+i*26,378,14,12,tin));
 a+=rep(6,i=>can(200+39*i,472+46*Math.sin(i*4),[teal,rust,br][i%3],i*74))+meal(240,529)+meal(511,424)+stroke('M132 255Q104 365 250 374T193 445','#12141a',6);
 a+=rect(354,593,116,26,steel,3)+rect(350,579,125,11,'url(#danger)')+rect(487,571,29,32,inkE,3,'#8296a0',2)+dot(501,585,7,aqua)+rep(4,i=>dot(325+i*64,562,4,'#ff8559'));
 a+=day(light(332,348,186,'sun'))+later(floorMat('#08102967')+light(383,294,201,'aqua')+light(167,158,211,'ice')+light(656,163,211,'ice')+light(667,395,126,'fire'));
 return a+tag(401,188,'冷卻管線',aqua)+tag(150,307,'伺服器',aqua)+tag(668,308,'伺服器',aqua)+tag(126,561,'行軍床')+tag(410,548,'生物鎖')+tag(666,553,'備件')
}

function furnace(){
 let a=floorMat(dark)+grid(0,0,820,634,47,'#8e927c29');
 a+=rep(4,i=>g(410,317,rail('M-29 -312V-170L0 -131',i%2?rust:iron)+rail('M24 -308V-186L46 -164',tin),i*90));
 a+=ring(410,317,202,'#694239',60)+ring(410,317,220,'#b5784b',4)+ring(410,317,177,tin,6)+rotor(410,317,154,'#985737')+ring(410,317,148,amber,3)+ring(410,317,128,'#432725',4);
 a+=rep(32,i=>g(410,317,dot(0,-202,i%4?5:10,inkE)+dot(0,-202,i%4?2:6,i%4?tin:amber),i*11.25));
 a+=rep(4,i=>g(i%2?681:139,i<2?106:531,desk(0,0,204,91,iron)+rep(3,j=>box(-66+j*64,5,[br,rust,teal][(i+j)%3]))+rect(-102,-46,203,11,'url(#danger)')+lamp(0,-60)));
 a+=rect(32,232,81,180,iron,8,inkE,5)+rep(5,i=>rect(42,246+31*i,59,22,inkE,3)+rect(48,250+31*i,34,14,'#964d30',2)+dot(90,257+31*i,5,amber));
 a+=rep(4,i=>g(729,221+61*i,rect(-50,-25,100,50,'#222732',4,rust,3)+rep(4,j=>rect(-41+21*j,-18,17,36,steel,3)+dot(-33+21*j,9,3,'#fe7f44'))));
 a+=rep(3,i=>stroke('M86 '+(284+18*i)+'Q153 142 318 384T734 333',[inkE,rust,'#a78149'][i],4));
 a+=day(floorMat('#091b2970')+light(403,299,146,'fire')+light(98,289,170,'sun'))+later(light(413,327,270,'fire')+light(710,288,175,'aqua')+light(159,448,178,'rose')+ring(410,317,161,'#ffa25b',5));
 return a+tag(409,317,'廢渦輪')+tag(143,167,'收貨')+tag(684,165,'交易台')+tag(80,437,'接電')+tag(675,598,'黑市入口')
}

function dome(){
 let a=floorMat('#101320')+dot(410,317,393,'#485670',307)+dot(410,317,383,dark,296)+ring(410,317,366,'#73819c',3,277);
 a+=rep(16,i=>'<g transform="translate(410 317) scale(1 .76) rotate('+i*22.5+')">'+stroke('M0 -119V-365','#394359',4)+dot(0,-364,7,tin)+'</g>');
 a+=ring(410,317,277,'#40516c',14,213)+ring(410,317,257,aqua,2,197)+ring(410,317,134,'#536077',31,102)+ring(410,317,135,'#8db9b8',2,102);
 a+=rep(4,i=>g(410,317,stroke('M0 -80v-32l-14 -14v-33','#809ba9',4)+dot(-14,-159,7,aqua),i*90));
 a+=lift(410,317,dot(0,0,88,'#253444')+ring(0,0,84,'#64989c',4)+rep(6,i=>g(0,0,path('M0 -67L54 -32L0 0Z',i%2?'#527f93':'#4f496d','#8ecacf',2),60*i))+dot(0,0,21,'#b6f5f3')+dot(0,0,12,'#556aa2'));
 a+=rep(3,i=>g(223,205+i*114,desk(0,0,122,70,iron)+panel(-12,0,90)+chair(-83,0,-90,'#637688')));
 a+=lift(646,319,rect(-96,-142,193,284,'#3c445a',79,inkE,10)+rect(-86,-132,173,264,'#292637',74,'#847992',4)+chair(0,-75,0,'#6e5b82')+chair(0,74,180,'#6e5b82')+desk(0,0,93,57,'#4d425e')+ring(0,0,15,'#9b9fae',2))+rect(543,293,24,52,'#627384');
 a+=rep(3,i=>g(310+i*98,120,panel(0,0,180),-13+13*i))+doors(409,606,85);
 a+=later(floorMat('#1b133958')+light(407,321,246,'aqua')+light(654,308,177,'iris')+rep(18,i=>rect(277+rnd()*215,219+rnd()*190,10+rnd()*90,2,i%2?'#aafff6aa':'#be99ffbb')));
 return a+tag(414,426,'幻神經核',aqua)+tag(644,172,'沉默庫','#dfc0ff')+tag(182,491,'共用終端',aqua)+tag(406,564,'入口')
}

function refuge(){
 let a=floorMat(iron)+block(19,19,782,596,tile)+rect(32,32,429,410,'#c6aa8d')+rect(473,30,317,219,board)+rect(31,461,338,141,'#b1beba');
 a+=cut('M465 18V180m0 87v183H286m-86 0H20M465 257H582m87 0h131M363 450v59m0 74v32');
 a+=rep(2,j=>rep(3,i=>g(104+i*139,123+j*224,blanketBed(0,0,['#588788','#aa7458','#798853'][(i+j)%3])+rect(-63,-82,7,164,'#e0d3b7',3)+box(54,-59,br))));
 a+=sill(223,19,273)+sill(18,222,182,90)+sill(656,19,193);
 a+=desk(627,78,248,67,steel)+pot(568,78,27)+rep(3,i=>meal(631+i*43,80))+desk(666,205,185,52)+rep(4,i=>rect(591+44*i,186,39,32,ivE,4,'#936e52',2));
 a+=desk(163,532,204,67,steel)+rep(4,i=>g(91+48*i,534,rect(-19,-24,38,48,'#537273',5)+dot(0,-5,12,sea)+dot(0,14,4,ivE)));
 a+=desk(618,411,231,78)+rep(4,i=>stool(533+i*57,344)+stool(533+i*57,477)+meal(534+57*i,413))+green(757,553,28)+green(41,574,21)+bench(659,561);
 a+=rect(416,603,99,24,tile)+doors(465,616,95)+day(sunray(74,22,311,252))+evening([151,150],[278,365],[619,408],[622,127],[480,542])+lamp(217,219)+lamp(734,312);
 return a+tag(235,232,'通鋪')+tag(626,255,'分餐口')+tag(168,465,'盥洗')+tag(616,532,'共餐')+tag(462,560,'入口')
}

function pulse(){
 let a=floorMat('#79766d')+grid(0,0,821,635,46,'#c6b79b50')+stroke('M345 0v190q0 74 65 112t65 124v208','#535454',193)+puddle(390,277,116)+puddle(504,493,75);
 const circuit=(x,y)=>g(x,y,rect(-20,-24,40,48,'#346d5c',2,inkE,2)+rep(5,i=>rect(-16+7*i,-16,5,25,inkE,1)+rect(-16+7*i,15,4,9,amber)));
 a+=block(24,21,217,266,board)+sheet(30,28,205,44,'#447375')+desk(176,162,79,160,iron)+rep(2,i=>circuit(177,116+77*i))+stool(91,166)+box(67,250,rust,18)+box(107,247,br);
 a+=block(466,20,328,217,slab)+sheet(469,24,321,53,'#a55c49')+desk(628,179,265,83,oak)+rep(4,i=>rotor(538+59*i,175,26,iron))+stool(616,102);
 a+=block(29,377,316,230,board)+sheet(32,560,309,43,'#427580')+desk(174,444,228,79,walnutE)+rep(4,i=>g(94+55*i,445,dot(0,0,22,'#273b3a')+ring(0,0,16,brassE,4)+dot(0,0,7,ivE)))+stool(174,526)+papers(315,477);
 a+=block(595,330,203,281,board)+sheet(751,334,41,271,'#ae714d')+desk(657,455,83,210,iron)+panel(653,402,90)+panel(653,506,90)+bike(439,102,94);
 a+=rect(231,170,23,74,slab)+rect(547,225,94,23,slab)+rect(111,366,99,22,slab)+rect(585,434,24,74,slab)+green(50,355,32);
 a+=evening([169,172],[677,194],[204,449],[698,484,150,'ice'])+lampLine(271,201,6,38,55)+lampLine(338,314,6,47,18)+rain(319,255,249,357);
 return a+tag(146,71,'二手晶片')+tag(707,239,'舊零件')+tag(222,378,'古物攤')+tag(680,331,'電子攤',aqua)
}
const walnutE='#956447',brassE='#dfaf68';

function haven(){
 let a=floorMat('#343642')+block(18,18,784,596,board)+rect(25,241,769,122,'#8c5547')+rep(2,i=>rect(26,253+i*96,768,3,'#e3b978'));
 a+=rep(3,i=>g(20+i*261,26,blanketBed(81,100,['#577878','#995f57','#687c5e'][i])+desk(182,55,93,50)+cup(201,55)+chair(181,111,180)+sill(113,-8,150)+lamp(146,54)));
 a+=cut('M280 19v217M542 19v217M18 236h127m82 0h174m82 0h177m82 0h60M18 370h89m84 0h190m81 0h86M275 370v244M519 370v245');
 a+=rep(3,i=>doors(186+258*i,236,78,180))+blanketBed(91,500,'#6e8183')+desk(187,460,72,59)+lamp(188,454)+chair(186,544,180);
 a+=rep(2,i=>g(337+i*112,498,rect(-43,-72,86,144,'#8e9d99',5,iron,2)+rep(6,j=>rect(-36,-61+21*j,70,16,j%2?'#d3ccc1':w,4))));
 a+=desk(650,449,190,67,walnutE)+rep(5,i=>g(598+i*20,452,rect(-8,-20,16,40,'#b19063',3)+dot(0,-9,5,ivE)+rect(-2,-3,4,20,brassE)))+rect(692,430,37,32,'#89a273',2,ivE,2)+stool(656,519)+green(572,555,21)+rect(704,603,80,25,board)+doors(741,615,79);
 a+=day(sunray(330,30,147,175))+evening([663,436],[111,104],[551,283],[187,450])+lamp(277,308)+lamp(546,308);
 return a+tag(88,236,'客房')+tag(520,237,'客房')+tag(74,371,'客房')+tag(401,583,'布巾')+tag(652,398,'現金櫃檯')+tag(740,556,'入口')
}

function tinTown(){
 let a=floorMat('#968272')+grid(0,0,820,634,39,'#e2cfaa58')+puddle(389,308,129)+puddle(427,590,84);
 a+=block(14,17,249,253,board)+sheet(13,18,249,66,'#66847e')+desk(115,121,160,66,steel)+pot(73,119)+pot(148,119,21)+desk(152,229,178,53,oak)+rep(4,i=>meal(88+43*i,229))+stool(60,178)+stool(138,178);
 a+=block(556,18,245,236,board)+sheet(549,17,260,59,'#9d654d')+blanketBed(623,161,'#728f89')+desk(728,121,87,54)+papers(743,122)+stool(706,176)+rect(677,243,75,23,board);
 a+=block(301,19,214,166,'#653634')+sheet(293,22,231,39,'#a64c39')+desk(406,95,164,55,'#a04c31')+rep(2,i=>dot(348+i*119,95,12,brassE)+dot(348+i*119,95,7,ivE))+dot(408,104,19,brassE)+rep(3,i=>stroke('M'+(396+i*11)+' 109v-31','#412e2a',3))+rep(3,i=>rect(319+i*60,139,55,37,'#bc9857',7))+rect(360,173,101,24,'#95644c');
 a+=rep(2,i=>g(206+392*i,426,lift(0,0,dot(0,0,73,'#995139')+ring(0,0,66,'#d38353',4))+rep(5,j=>g(0,0,stool(0,-99,'#a24833')+meal(0,-45),72*j))+pot(0,0,20)));
 a+=lineWash(570,268,5)+lineWash(27,294,3)+bike(95,561,8)+bike(145,605,-4)+green(28,495,24)+green(759,436,29)+box(765,580,br,4)+box(711,582,iron,-8);
 a+=evening([411,119,176,'fire'],[206,426],[600,426],[128,160],[696,121])+rain(291,259,214,345)+lampLine(254,255,7,50)+lampLine(247,550,7,58);
 return a+tag(145,268,'家鄉菜')+tag(408,214,'廟口')+tag(662,66,'住家')+tag(404,457,'街坊桌')
}

function works(){
 let a=floorMat(iron)+block(18,17,784,600,slab)+rect(529,26,264,574,tile)+cut('M519 19v294m0 77v224')+sheet(33,33,468,42,'#74584c');
 a+=desk(232,121,358,71,walnutE)+rep(7,i=>g(89+i*46,123,stroke('M0 16v-29',steel,6)+ring(0,-14,8,fog,4)+dot(0,18,6,inkE),18))+rotor(458,121,38);
 a+=lift(228,362,rect(-83,-163,166,326,'#393f42',6)+rep(2,i=>rect(-82+i*151,-157,14,312,'url(#danger)'))+rep(2,i=>rect(-19,-134+i*182,38,88,'#111623',13)+rect(-12,-130+i*182,24,78,'#353437',8))+rect(-31,-85,62,188,steel,18)+rect(-22,32,44,71,'#2b2220',15)+dot(0,-11,41,'#a34237',56)+dot(0,-29,11,steel)+stroke('M-56 -64l32 -13h48l31 13',inkE,9)+rect(-25,-101,50,25,'#c2dce0',9)+dot(-47,-89,12,sea)+dot(47,-89,12,sea),12);
 a+=rep(3,i=>dot(78,252+94*i,38,inkE)+ring(78,252+94*i,28,tin,7)+dot(78,252+94*i,13,steel))+box(87,538,br)+box(131,570,rust,-8)+desk(433,249,101,62,steel)+panel(433,242)+stool(430,305);
 a+=desk(650,108,210,74,steel)+panel(603,101)+rep(3,i=>g(674+i*37,104,rect(-13,-23,26,46,'#34484e',5)+rect(-9,-15,18,31,'#8fbdba',3)+rect(-6,-10,12,13,aqua,2)));
 a+=lift(663,292,rect(-58,-110,116,225,iron,18)+rep(3,i=>rect(-46,-102+i*70,92,65,'#5c9992',13))+rect(-32,-96,64,31,'#bfdbd3',7))+stool(748,336,teal)+desk(668,525,189,72,steel)+papers(602,520)+rep(3,i=>g(653+i*31,524,rect(-10,-27,20,54,inkE,6)+dot(0,-18,7,steel)+dot(0,7,8,steel)));
 a+=rect(205,606,161,20,'url(#danger)')+entry(282,579)+puddle(405,530,66)+evening([226,366,217,'sun'],[663,276,189,'aqua'],[244,128,158],[448,513,121,'ice']);
 return a+tag(227,176,'工具架')+tag(281,545,'改裝台')+tag(656,47,'義體維修',aqua)+tag(666,447,'後間診所')+tag(516,353,'側門')
}
const $pic = (art, s0, own) => { seed = s0 || 41; const body = art(); return (own ? '' : '<defs>' + defs + '</defs>') + body; };
const $put = (id, views) => { $BOX[id] = { views, head: localHead }; };
 $put("E_Wreckspire", [Object.assign({ art: () => $pic(lower), times: [{"at":980,"seats":[],"pass":[[398,243,5,"住戶","剛把衣服收下來，抬頭聽樓梯上搬東西的聲音。"],[537,212,3,"掌勺的大姊","今天多煮了一鍋，叫人上樓喊還沒吃的鄰居。"],[451,362,7,"小工","把摺凳往旁邊挪，給剛來的人讓座。"],[180,467,12,"搬運工","替中段的鄰居搬下來幾把壞掉的凳子。"],[307,580,2,"拾荒人","進門前先把雨衣擰乾。"]]},{"at":1420,"seats":[],"pass":[[440,498,6,"晚班住戶","把最後一份飯留在桌上，倒扣了一個碗。"],[214,222,5,"住戶","從布簾後面伸手，旋小了收音機的音量。"],[693,396,11,"送貨員","送完這一袋，還要往樓上跑一趟。"]]}] }, { name: "底層" }),
  Object.assign({ art: () => $pic(middle), times: [{"at":980,"seats":[],"pass":[[181,259,3,"鄰居","替對門收了衣服，正找一只乾淨的袋子。"],[560,426,10,"修繕工","用扳手敲敲水管，讓樓下的人聽聽有沒有回聲。"],[362,521,8,"住戶","蹲在花盆旁邊，剪掉爛掉的兩片葉子。"],[103,464,9,"跑腿少年","爬到這裡才發現，裝燈泡的袋子破了個洞。"]]},{"at":1420,"seats":[],"pass":[[659,258,1,"夜班工人","怕門軸太響，兩手托著門板慢慢合上。"],[312,516,4,"住戶","把晾乾的工作服疊好，留給天亮出門的人。"]]}] }, { name: "中段" }),
  Object.assign({ art: () => $pic(upper), times: [{"at":980,"seats":[[321,452]],"pass":[[184,255,8,"跑酷客","試了試木板的彈性，回頭叫後面的人先別上來。"],[674,406,6,"攝影師","隔著欄杆拍下對面樓頂的水塔。"],[114,489,2,"住戶","上來收走晾在樓梯口的防雨布。"]]},{"at":1420,"seats":[],"pass":[[437,465,8,"跑酷客","在欄杆旁收起護具，遠遠聽見機房門喀噠一聲關上。"],[172,474,5,"鄰居","關上通往樓梯的鐵門，免得風又把它撞開。"]]}] }, { name: "高層" }),
  Object.assign({ art: () => $pic(real404), times: [{"at":980,"seats":[[383,391]],"pass":[]},{"at":1420,"seats":[[124,461],[491,466]],"pass":[]}] }, { name: "404 室" })]);
 $put("E_Shadow_Furnace", [{ art: () => $pic(furnace), times: [{"at":850,"seats":[[686,245]],"pass":[[184,239,3,"搬運工","推車輪子卡進地板縫，正在等人搭把手。"],[555,484,8,"攤主","只翻開一只箱子的蓋子，讓客人自己看。"]]},{"at":30,"seats":[[627,316],[437,499],[190,328]],"pass":[[611,106,4,"來客","那只箱子推過來，他沒有馬上接。"],[132,514,10,"腳夫","人潮一散開就扛著貨往前走。"]]}] }]);
 $put("E_Glitch_Dome", [{ art: () => $pic(dome), times: [{"at":1060,"seats":[],"pass":[[128,320,3,"調音師","這副耳機只剩一邊有聲音，他拿另一副來比對。"],[365,166,5,"常客","把折起來的紙條壓在杯子下，留給下一個來的人。"],[488,486,7,"新面孔","繞著圓頂走了兩圈，才找到剛才坐過的地方。"]]},{"at":75,"seats":[[645,243],[645,391]],"pass":[[127,219,11,"夜班客","外頭的燈跳了一下。他抬眼，又把耳機戴回去。"]]}] }]);
 $put("E_Null_Sanctuary", [{ art: () => $pic(refuge), times: [{"at":710,"seats":[[563,325],[224,531]],"pass":[[660,152,4,"志工","撕下紙袋上的小票，把還熱的那份留在手邊。"],[702,471,9,"住客","把椅子轉了半圈，招呼門口的人進來坐。"]]},{"at":1270,"seats":[],"pass":[[98,132,6,"住客","把濕外套搭在床尾，閉上眼睛聽雨。"],[398,364,10,"夜班工人","剛換好衣服，怕吵醒人，提著鞋往外走。"],[613,350,5,"值夜志工","把一碗還冒煙的湯推到桌子對面。"]]}] }]);
 $put("E_Pulse_Street", [{ art: () => $pic(pulse), times: [{"at":615,"seats":[[246,494],[314,169]],"pass":[[590,299,7,"攤販","把拆下來的零件按大小擺成一排。"],[561,473,9,"附近住戶","帶著一台舊收音機，想找同款旋鈕。"]]},{"at":1050,"seats":[[535,445],[184,317]],"pass":[[695,110,3,"零件商","開始往帆布底下搬貨，還給熟客留了一箱。"]]}] }]);
 $put("E_Silent_Haven", [{ art: () => $pic(haven), times: [{"at":900,"seats":[],"pass":[[729,490,5,"旅人","把折好的現金放在桌角，等對方把鑰匙推來。"],[570,488,11,"櫃檯","只問住幾晚，沒伸手要證件。"],[424,340,3,"房務","抱著一疊乾淨布巾，腳步在地毯上沒什麼聲音。"]]},{"at":140,"seats":[[323,305]],"pass":[[661,519,11,"櫃檯","放下一把鑰匙，又低頭繼續看報。"],[703,148,8,"房客","行李沒拆，外套也沒脫。"]]}] }]);
 $put("E_Tin_City", [{ art: () => $pic(tinTown), times: [{"at":945,"seats":[],"pass":[[158,177,3,"攤主","打開鍋蓋試了一口，喊隔壁借一把蔥。"],[443,375,6,"街坊","搬出最後兩張圓桌，抹掉凳子上的雨水。"],[716,179,9,"住戶","從窗邊探出頭，跟樓下的人對了一遍晚餐要買幾份。"]]},{"at":1120,"seats":[[261,354],[511,418]],"pass":[[128,460,8,"工人","把飯碗端到桌邊，招呼同鄉坐這裡。"],[412,125,3,"攤主","點完香回頭，兩桌已經坐得差不多了。"],[672,496,12,"街坊","把剛盛好的湯分給旁邊的兩個人。"],[166,159,5,"幫廚","最後一鍋湯滾了，正忙著找大勺。"]]}] }]);
 $put("E_Mod_Workshop", [{ art: () => $pic(works), times: [{"at":800,"seats":[[344,323],[137,145],[433,477]],"pass":[]},{"at":1370,"seats":[[423,322]],"pass":[[679,295,9,"夜間來客","在後間坐著，外套疊在膝上。"],[752,372,3,"修理師","轉過工作燈，請外面的人把門帶上。"]]}] }]);
})();
