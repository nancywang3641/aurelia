// 地圖場所的正俯視平面圖（g）。產生的檔，別手改：圖稿改好重跑本機 tmp/place_plan/build.cjs。點進場所才載（os_phone/map/place_view.js）。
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
const brass='#edbe77',silver='#a9deed',wine='#822c49',jade='#317575',plum='#352239';
defs+=grad('brass','#ffe3a0','#a16132',true)+grad('claret','#82304c','#39172e',true)+grad('nightG','#10192e','#392950',true)+grad('felt','#3d8479','#124746',true)+grad('shell','#f0ddbd','#b6a28e',true)+grad('vio','#584879','#252042',true);
const tag=(x,y,t,c='#ffdd99')=>g(x,y,rect(-t.length*11.5-12,-17,t.length*23+24,34,'#121627ef',6,c+'bb',1.5)+label(0,8,t,c,22));
const gleam=(x,y,r=6,t='sun')=>light(x,y,r*7,t)+dot(x,y,r+1,'#755948')+dot(x,y,r,'#fff2bd')+dot(x,y,r*.5,w);
const gem=(x,y,r,c)=>g(x,y,path('M0 -'+r+'L'+r*.66+' 0L0 '+r+'L-'+r*.66+' 0Z',c)+path('M0 -'+r+'L0 '+r+'L-'+r*.66+' 0Z','#fff6'));
const sparkle=(x,y,r,c)=>g(x,y,path('M0 -20L4 -4L18 0L4 4L0 20L-4 4L-18 0L-4 -4Z',c),0,'style="transform-origin:0 0"').replace('rotate(0)','scale('+r/20+')');
function cityLights(){
 let a=floorMat('url(#nightG)');
 for(let i=0;i<19;i++)a+=g(-28+i*51,8+rnd()*45,rect(0,0,46,628,'#0e172b',3)+rep(4,j=>rep(46,k=>rect(5+10*j,6+k*13,6,5,['#464769','#304065','#152747','#df995b','#85659a','#e8cc9c'][Math.floor(rnd()*6)],1))),-14);
 return a+floorMat('#1c244665')+rep(9,i=>light(rnd()*820,rnd()*634,124,['ice','iris','fire'][i%3]))
}
const wallG=(d,col=brass)=>stroke(d,'#100f20',19)+stroke(d,'#464153',11)+stroke(d,col,3);
const rail=(x,y,n,c=brass,a=0)=>g(x,y,rect(-n/2,-6,n,12,'#181d31')+rect(-n/2,-2,n,4,c)+rep(3,i=>dot((i-1)*n*.46,0,6,'#816037')+dot((i-1)*n*.46,-1,4,c)),a);
const carpet=(x,y,l,h,c,c2)=>g(x,y,rect(0,0,l,h,c,5)+rect(7,7,l-14,h-14,'none',3,c2,2)+rep(Math.floor(l/40),i=>rep(Math.floor(h/40),j=>gem(21+40*i,21+40*j,6,c2+'44'))));
const sofa=(x,y,n,c,a=0)=>lift(x,y,rect(-30*n-6,-37,n*60+12,74,c,16,'#231d31',4)+rep(n,i=>rect(4-n*30+58*i,-19,54,50,c,9,'#ffffff40',2))+rect(2-30*n,-33,n*60-4,14,'#fff2',7)+rep(2,i=>rect((i?1:-1)*n*30-6,-22,12,52,c,5,'#241b3455',2)),a);
const drink=(x,y)=>g(x,y,dot(1,2,10,'#100f2166')+dot(0,0,9,'#efddaf')+dot(0,0,7,'#9d3d49')+dot(-3,-3,2,w));
const pip=(x,y,c)=>g(x,y,dot(0,2,9,'#101125')+dot(0,0,9,c)+rep(6,i=>g(0,0,rect(-1.6,-9,3.2,3,w),60*i))+ring(0,0,5,'#fff9',1));
const chips=(x,y)=>g(x,y,rep(3,i=>pip(i*14-14,i===1?-9:1,['#d54c51','#40829e','#222438'][i])));
const cards=(x,y)=>g(x,y,rep(2,i=>g(i*13-6,0,rect(-9,-13,18,26,w,2,'#8e867b',1)+gem(0,0,6,i?wine:'#272433')+dot(-5,-8,1.7,wine),i?17:-9)));
const archG=(x,y,r,n,f,start=0,step=360/n)=>g(x,y,rep(n,i=>g(0,0,g(0,-r,f(i)),start+i*step)));
const ropes=(x,y,n,col=wine,a=0)=>g(x,y,rep(n,i=>g(64*i,0,stroke('M0 0Q32 23 64 0','#191426',9)+stroke('M0 0Q32 23 64 0',col,5)))+rep(n+1,i=>dot(i*64,0,9,'#181323')+dot(i*64,-1,7,'url(#brass)')),a);
const crownG=(x,y,s,c)=>g(x,y,'<g transform="scale('+s+')">'+path('M-51 -21L-23 -1L0 -33L23 -1L51 -21L39 22H-39Z',c)+stroke('M-36 31H36',c,6)+gem(0,1,14,'#35233a')+'</g>');
const flower=(x,y,r=22)=>g(x,y,dot(0,3,r+3,'#26193266')+dot(0,0,r,'#d2af65')+rep(9,i=>g(0,0,dot(0,-.68*r,r*.34,'#476b5b',r*.51),40*i))+rep(9,i=>g(0,0,dot(0,-.56*r,r*.29,i%2?'#de8084':'#ffc6b5'),137*i))+dot(0,0,r*.38,cream));

function machine(x,y,i,a=0){
 const col=[cyan,pink,'#ffcf67',violet][i%4];
 return g(x,y,rect(-26,-32,52,64,'#101831',7,'#7387a3',2)+rect(-21,-27,42,7,col,2)+rect(-21,-16,42,25,'#293655',3,col,2)+rep(3,j=>g(j*13-13,-4,rect(-5.5,-10,11,20,'#fff4ce',1)+gem(0,0,6,[wine,'#356a8b','#e29a39'][(i+j)%3])))+rect(-18,16,23,6,'#69778b',2)+dot(13,19,5,col)+dot(0,52,16,'#131b2e')+dot(0,51,14,'#50577c')+ring(0,51,12,col,1.8)+later(light(0,-15,55,['ice','rose','sun','iris'][i%4])),a)
}
function silverHall(){
 let a=cityLights()+rect(10,29,800,595,'#243357',28,silver,4);
 a+=rep(15,i=>rep(11,j=>g(45+i*52,76+j*52,stroke('M0 -24L24 0L0 24L-24 0Z','#819dcb38',2)+dot(0,0,2,'#97b6e666'))));
 a+=rect(315,33,190,586,'#303958')+rep(2,i=>neon('M'+(323+i*174)+' 35V616',cyan,3))+rep(8,i=>sill(74+96*i,30,91));
 a+=ring(410,289,82,'#8ea7d3',3)+archG(410,289,74,16,i=>gem(0,0,i%2?5:11,i%2?silver:cyan))+dot(410,289,52,'#191e39')+crownG(410,289,.74,cyan)+light(410,289,117,'ice');
 for(let j=0;j<2;j++){
  const x=j?653:167;
  for(let k=0;k<2;k++)a+=g(x,141+k*202,rect(-140,-39,280,78,'#141b31',12,'#aac7da',3)+rep(5,i=>machine(54*i-108,-32,i+k+j,180)+machine(54*i-108,32,i+k+2*j)),(j?1:-1)*4);
  a+=neon('M'+(x-131)+' 453h264',j?pink:cyan,3)+rep(5,i=>gleam(x-116+i*58,454,4,'ice'));
 }
 a+=rect(39,484,231,117,'#181c37',18,silver,3)+rep(3,i=>screen(88+66*i,514))+desk(154,554,225,44,'url(#steelB)')+rep(3,i=>chips(87+i*68,555));
 a+=rect(566,479,225,123,'#3d3153',22,violet,3)+sofa(678,515,3,'#595280')+desk(675,565,122,34,'#947275')+drink(708,565)+drink(656,566);
 a+=rep(3,i=>g(342+68*i,568,rect(-10,-36,20,72,'#142338',6,silver,2)+rect(-6,-26,12,18,cyan,2)))+entry(376,609)+entry(444,609);
 a+=later(light(365,461,165,'iris')+light(679,500,129,'rose')+light(161,519,118,'ice'));
 return a+tag(410,94,'機台大廳',silver)+tag(153,483,'兌換處',silver)+tag(673,481,'休息席',silver)+tag(410,516,'空軌入口',silver)
}

function roulette(x,y){
 let a=dot(0,6,116,'#130f1b')+dot(0,0,112,'url(#brass)')+dot(0,0,104,'#653a30')+ring(0,0,96,'#ffd892',2);
 a+=archG(0,0,0,36,i=>path('M-7.6 -90L7.6 -90L5 -59H-5Z',i===0?'#56aa77':i%2?'#d6463d':'#242134')+dot(0,-80,2.3,cream))+dot(0,0,59,'#ae663e')+ring(0,0,55,brass,3)+ring(0,0,42,'#6b4034',7);
 a+=g(0,0,rep(4,i=>g(0,0,rect(-5,0,10,41,'url(#brass)',3)+dot(0,38,7,cream),i*90))+dot(0,0,19,'url(#brass)')+dot(0,0,10,'#ffd999'),32);
 return lift(x,y,a+day(dot(-72,14,6,w))+later(dot(66,-23,6,w)+light(0,0,145,'sun')))
}
function tableFan(x,y,a){
 const d='M-116 -35Q-125 -65 -90 -65H90Q125 -65 116 -35Q85 75 0 74Q-85 75 -116 -35Z';
 return lift(x,y,path(d,'url(#felt)','#211323',17)+stroke(d,brass,4)+stroke('M-87 -26Q0 105 87 -26','#dabc79',2)+archG(0,-68,113,5,()=>rect(-12,-8,24,16,'none',4,cream,1.6),134,23)+archG(0,-68,172,5,()=>stool(0,0,'#894155'),133,23.5)+cards(7,-12)+chips(-52,9)+chips(53,5)+rect(-41,-58,82,22,'#392235',4)+rep(10,i=>rect(-37+7.6*i,-56,6,18,[brass,wine,cyan,w][i%4],2)),a)
}
function goldHall(){
 let a=floorMat('#261423')+carpet(12,14,796,608,'url(#claret)',brass);
 a+=archG(410,253,0,32,i=>path('M0 -112L-13 -231L0 -244L13 -231Z',i%2?'#f7b77220':'#ffda962b'));
 a+=ring(410,253,178,brass,3)+ring(410,253,190,'#bb7953',2)+archG(410,253,183,48,i=>dot(0,0,3,cream))+archG(410,253,140,10,i=>chair(0,0,0,'#9d4053'),18,36)+roulette(410,253);
 a+=rep(2,i=>g(i?772:48,0,rep(5,j=>gleam(0,64+112*j,7))+rep(4,j=>gem(0,120+j*112,16,brass))));
 a+=rep(2,i=>g(i?669:151,0,sofa(0,77,2,wine)+desk(0,143,104,43,'url(#brass)')+drink(-26,142)+drink(31,144)+flower(0,143,13)+rail(0,209,142)));
 a+=tableFan(175,388,28)+tableFan(645,388,-28);
 a+=rep(2,i=>ropes(287+246*i,510,1,'#cf5764',90)+flower(287+i*246,595,20)+gleam(308+i*204,472,7));
 a+=crownG(410,519,.5,brass)+doors(410,617,137)+later(light(151,373,178,'fire')+light(642,391,185,'sun')+light(410,67,134,'fire'));
 return a+tag(410,42,'黃金輪盤')+tag(148,256,'二十一點')+tag(670,256,'主題桌廳')+tag(410,565,'迎賓處')
}

function vip(){
 const p='M22 605V207L158 71H668L798 201V605Z',pearl='#b8e5df';
 let a=cityLights()+path(p,'#213443','#141626',15)+stroke(p,pearl,4);
 a+=path('M35 218L170 87H650L783 220V586H36Z','#182939','#799898',2);
 a+=rep(9,i=>g(135+i*73,76,rect(-4,-15,8,30,'#c3cbd0',3)+rect(-2,-14,4,23,'#577884',1)));
 a+=neon('M34 210L166 85H660L785 210',pearl,3)+rep(2,i=>g(i?727:94,143,rect(-85,-6,170,12,'#436272',1,pearl,2)+rep(3,j=>rect(-49+48*j,-9,4,18,pearl)),i?45:-45));
 a+=carpet(68,198,367,241,'#24494e','#71aaa1')+rep(2,i=>rail(252,187+265*i,290,pearl));
 a+=lift(252,314,rect(-149,-83,298,166,'#233032',81,'url(#brass)',7)+rect(-139,-73,278,146,'url(#felt)',73,pearl,2)+ring(0,0,102,'#e7d4ad90',1.8,53)+crownG(0,0,.43,'#dbcd9a')+cards(-45,10)+cards(52,-12)+chips(-85,-21)+chips(82,22)+drink(117,-7));
 a+=rep(3,i=>chair(175+76*i,207,0,'#65817f')+chair(175+76*i,417,180,'#65817f'));
 a+=wallG('M479 83V337M479 424V469H793',pearl)+doors(479,380,76,90);
 a+=carpet(505,203,264,245,'#354056','#a4b5c9')+sofa(635,171,3,'#837387')+sofa(636,404,3,'#837387',180);
 a+=desk(636,285,196,106,'url(#shell)')+papers(601,273)+papers(670,295)+drink(704,258)+drink(560,314)+stroke('M625 309l15 -33','#283247',4)+flower(742,406,21);
 a+=green(82,542,35)+sofa(204,553,2,'#3f605e')+green(761,551,28)+desk(624,548,140,53,'url(#brass)')+screen(647,551)+book(582,546,wine,-18)+doors(410,606,110)+ropes(310,565,1,'#49918b')+ropes(457,565,1,'#49918b');
 a+=rep(2,i=>gleam(61+i*696,224,7,'ice')+gleam(295+i*210,518,6)+light(245+i*390,111,120,'ice',73));
 a+=later(rect(36,453,434,130,'#0d16283d')+light(635,276,172,'sun')+light(253,309,182,'aqua')+rect(479,326,10,111,'#d5ad69',4)+book(635,283,'#183747',-8));
 return a+tag(252,130,'私人牌桌',pearl)+tag(630,221,'會談室',pearl)+tag(633,478,'接待席',pearl)+tag(410,538,'專梯',pearl)
}

function palace(){
 let a=cityLights()+path('M17 104Q405 -44 803 104V613H17Z','url(#shell)','#312d44',16)+stroke('M17 104Q405 -44 803 104','#a6deee',9);
 a+=rep(13,i=>g(24+64*i,31+Math.pow(i-6,2)*2,rect(-4,-13,8,27,'#675b55'),(i-6)*3));
 a+=path('M29 115Q403 -23 791 115V596H29Z','#84665830','#f9e6b9',4);
 a+=carpet(48,139,368,277,'#a07977','#f3d4a0')+carpet(463,151,315,239,'#9787a1','#f4cb96');
 a+=desk(229,138,326,28,'#77505e')+rep(2,i=>desk(88+286*i,178,54,66,'#765256')+gleam(88+286*i,173,13));
 a+=lift(230,250,rect(-106,-110,212,241,'#774f5c',7)+rect(-102,-106,204,232,'url(#sheet)',9)+rep(2,i=>g(-49+98*i,-72,rect(-45,-26,90,55,'#ddd1c2',9)+rect(-44,-28,88,50,w,8,'#c9bfae',2)+rect(-33,3,66,34,'#ad7e7b',6,'#eccfa0',3),i?3:-3))+rect(-104,-25,208,157,'url(#sheet)',8,'#d5c7b4',2)+stroke('M-99 -4H98M-91 3L-94 116M92 15L97 114','#c5b7af',3)+rect(-104,70,208,46,'url(#claret)',3)+crownG(0,92,.4,brass));
 a+=sofa(623,162,3,'#724a63')+sofa(742,274,2,'#724a63',90)+chair(510,284,-64,'#775868')+desk(620,266,109,95,'url(#shell)')+drink(588,241)+drink(656,291)+flower(621,264,21);
 a+=wallG('M440 102V209M440 339V420H321M230 420H20M440 420V609M575 609V449H637M736 449H796');
 a+=rect(28,430,403,170,'#b9c8bf')+grid(28,430,403,170,29,'#5b625e55')+rect(48,454,194,122,w,60,'#967f64',4)+rect(61,467,168,96,'url(#pool)',49)+rep(13,()=>dot(101+89*rnd(),488+49*rnd(),2+7*rnd(),'#feffff8c'))+dot(75,515,7,brass);
 a+=desk(377,516,76,129,'#82715f')+rep(2,i=>rect(347,463+59*i,58,48,w,16)+dot(377,488+59*i,5,'#807869'))+doors(688,612,88);
 a+=desk(488,134,53,88,'#764c4f')+cup(485,119)+cup(486,157)+green(742,132,28)+green(72,386,24)+green(489,544,27);
 a+=lift(622,524,rect(-31,-44,62,88,'#5f3346',8,brass,4)+rep(3,i=>rect(-26,-34+24*i,49,20,['#aa594a','#444158','#956b4b'][i],3,'#302837',2)),-8);
 a+=day(light(617,211,210,'sun')+light(134,518,137,'ice'))+later(floorMat('#29133169')+light(229,179,210,'sun')+light(611,266,142,'rose')+light(131,491,155,'ice')+light(699,133,160,'iris'));
 return a+tag(229,94,'臥房')+tag(622,365,'會客廳')+tag(141,581,'浴池')+tag(687,451,'玄關')+tag(438,57,'環景窗')
}

function hub(){
 let a=floorMat('url(#nightG)')+rect(12,12,796,610,'none',18,'#736097',4)+grid(12,12,796,604,36,'#a89de412');
 a+=path('M19 20H428V161Q421 344 225 355Q31 344 19 161Z','url(#claret)','#b76f7c',4);
 a+=g(221,62,rep(4,j=>rep(2,k=>archG(0,0,153+j*34,j===0?3:4,i=>rect(-11,-13,22,24,'#412237',6,'#dd827e',2)+rect(-9,5,18,5,'#bc5f6e',2),180+(k?1:-1)*[23,18,14,11][j],(k?1:-1)*[11,9,8,7][j]))));
 a+=path('M68 27H376V109Q285 156 247 129V255H197V129Q140 151 68 109Z','#49223f','#ffbe78',4);
 a+=rep(2,i=>g(i?378:65,72,rep(6,j=>rect(-22+j*8,-48,9,98,j%2?'#913c55':'#bb4f60',4))+audioBox(0,71)))+rep(8,i=>gleam(100+35*i,40,4))+g(220,86,sparkle(0,0,27,brass));
 a+=later(light(215,161,160,'rose')+light(113,91,100,'iris')+light(331,92,110,'sun')+rep(2,i=>path(i?'M360 35L183 235H260Z':'M87 35L185 235H260Z','#fff3c838')));
 a+=carpet(475,24,313,222,'#432945','#aa6276')+sofa(640,75,3,'#903c5a')+sofa(744,156,2,'#903c5a',90)+desk(629,147,97,58,'#905b4b')+drink(601,144)+drink(656,151)+flower(630,144,11)+keys(523,141,10,90)+stool(562,139);
 a+=neon('M460 22V245H562M690 245H794',pink,3)+rep(2,i=>gleam(492+258*i,43,6,'rose'))+light(637,109,149,'rose');
 a+=rect(501,321,283,280,'#1f1935',12,cyan,3)+rect(524,346,235,228,'#201734',5,violet,3);
 a+=rep(7,i=>rep(7,j=>{
  let x=530+i*32,y=350+j*31;
  return rect(x,y,30,29,['#453868','#384974','#58467c','#7f4b84'][(i+j)%4],3)+later(rect(x,y,30,29,['#fe78aa','#8f60ea','#538dff','#50c1d7'][Math.floor(Math.hypot(i-3,j-3)*1.9)%4],3))
 }));
 a+=day(light(633,455,154,'iris'))+later(light(685,446,155,'aqua')+light(574,534,100,'rose'))+mixer(643,351,8)+audioBox(519,363)+audioBox(766,363);
 a+=rep(3,i=>g(83+i*148,490,rect(-64,-52,128,160,'#202239',13,[cyan,pink,violet][i],3)+desk(0,45,107,40,'#7e5255')+rep(5,j=>g(j*19-38,85,dot(0,0,8,[brass,cyan,pink][j%3])+dot(0,0,4,'#4a3948')))+rep(3,j=>stool(-35+j*35,-6,'#794763'))+drink(25,46)+drink(-33,45)+light(0,68,93,['ice','rose','iris'][i])));
 a+=neon('M20 394H381Q456 394 456 318V283H790',violet,4)+neon('M464 599V434',pink,3)+entry(462,610);
 return a+tag(222,163,'星光劇院')+tag(628,220,'天鵝絨酒廊','#ffbed1')+tag(642,585,'午夜歌舞廳',silver)+tag(222,432,'回響酒吧街','#f1c5ff')
}

function fight(){
 let a=floorMat('#242531')+grid(0,0,820,634,56,'#090f1e69')+rep(850,()=>dot(rnd()*820,rnd()*634,2*rnd(),'#dbd8dc18'));
 a+=rep(2,i=>g(i?758:62,0,rect(-54,15,108,604,'#131622',6,'#504953',3)+rep(3,j=>rep(12,k=>rect(-47+j*33,33+k*48,25,32,k%3?'#494653':'#343540',5,'#73646d',1)))+rep(2,j=>rail(-48+96*j,318,584,'#b39c87',90))));
 a+=rep(2,i=>g(410,i?601:31,rect(-255,-22,510,44,'#131926',8)+rep(14,j=>rect(-245+j*35,-16,29,32,'#434253',5,'#70606b',1))));
 a+=rep(2,i=>g(i?639:182,321,rep(14,j=>rect(-10,-172+26*j,20,11,'#cd964e',2)),i?193:13));
 a+=g(410,313,rect(-194,-194,388,388,'#121321',7,'#676371',4)+rect(-173,-173,346,346,'#948e83',3)+rect(-160,-160,320,320,'#645f61',3)+rect(-152,-152,304,304,'#c6b9a4',3)+ring(0,0,79,'#7c645c',4)+ring(0,0,68,'#7c645c',2)+crownG(0,0,.84,'#7c645c')+rep(4,i=>g(0,0,rep(3,j=>rect(-163,-172+j*7,326,4,['#faf1d9','#a13738','#374569'][j],1,'#4a3340',1))+rect(-184,-184,38,38,['#af353a','#c5bca4','#27629c','#c5bca4'][i],5,'#282132',4)+dot(-165,-165,8,'#f5d59e'),90*i)),13);
 a+=rep(2,i=>g(i?660:159,i?562:72,rect(-31,-47,62,94,'#111824',4)+rep(5,j=>rect(-26,-42+17*j,52,13,'#7c7874',1))+rail(-26,0,95,brass,90)+rail(26,0,95,brass,90),13));
 a+=rep(2,i=>g(i?655:167,i?168:443,desk(0,0,64,95,'#4d5056')+cup(0,23)+papers(0,-16)+stool(0,81,'#64434b')));
 a+=day(floorMat('#1b1a3840')+light(411,294,228,'sun'))+later(floorMat('#16122972')+light(353,252,233,'sun')+light(565,336,192,'ice')+light(150,117,128,'fire'));
 a+=rep(2,i=>g(i?625:196,i?523:105,rect(-52,-13,104,26,'#121723',6)+rep(4,j=>gleam(-39+j*26,0,7,i?'ice':'fire')),13));
 return a+tag(418,53,'北看台')+tag(231,176,'紅角','#ffb29f')+tag(592,461,'藍角',silver)+tag(163,386,'計時席')+tag(420,571,'南看台')+tag(659,103,'場務')
}

const zoneG='G 區　幻冠天城';
const $pic = (art, s0, own) => { seed = s0 || 41; const body = art(); return (own ? '' : '<defs>' + defs + '</defs>') + body; };
const $put = (id, views) => { $BOX[id] = { views, head: localHead }; };
 $put("G_Silver_Tier", [{ art: () => $pic(silverHall), times: [{"at":1160,"seats":[[405,401],[205,242]],"pass":[[543,223,6,"遊客","在兩列機台中間舉起手，讓朋友看見自己。"],[720,382,11,"同學","指著休息席，跟同伴約好走散就在這裡等。"],[427,166,8,"場務","替剛下空軌的一家人指路。"]]},{"at":70,"seats":[[661,545],[324,413]],"pass":[[191,208,3,"夜班技師","剛換完一卷票紙，隔壁一台也開始閃燈。"],[147,549,2,"櫃員","接過一疊有摺痕的小票，一張一張攤平。"]]}] }]);
 $put("G_Gold_Tier", [{ art: () => $pic(goldHall), times: [{"at":1300,"seats":[[265,298],[510,419]],"pass":[[652,155,3,"客戶","合起酒單，朝荷官點了點頭。"],[409,487,1,"迎賓","看過來客的籌碼，側身讓出走道。"]]},{"at":135,"seats":[[618,367],[428,387]],"pass":[[193,342,2,"荷官","將桌布上一小處皺摺仔細抹平。"],[125,143,10,"侍者","送來兩杯水，只收走一個空杯。"]]}] }]);
 $put("G_Diamond_VIP", [{ art: () => $pic(vip), times: [{"at":1330,"seats":[[337,408],[173,213]],"pass":[[561,536,7,"接待員","把剛送來的信封擱在桌子內側。"]]},{"at":180,"seats":[[639,158],[566,389],[411,465]],"pass":[]}] }]);
 $put("G_Sky_Palace_Hotel", [{ art: () => $pic(palace), times: [{"at":1230,"seats":[[524,287]],"pass":[[699,533,7,"行李員","把行李推過門檻，等客人指示要放在哪邊。"],[323,359,5,"房務","檢查完床尾，順手把閱讀燈轉向床頭。"]]},{"at":45,"seats":[[607,178],[731,268],[513,376]],"pass":[]}] }]);
 $put("G_Entertainment_Hub", [{ art: () => $pic(hub), times: [{"at":1250,"seats":[[336,120],[572,101]],"pass":[[223,331,4,"舞監","走到最後一排，回頭確認這裡也看得見舞台。"],[93,514,6,"調酒師","把杯子擦亮，聽著隔壁傳來斷斷續續的試音。"]]},{"at":10,"seats":[[221,235],[671,139]],"pass":[[573,457,3,"舞客","看見同伴從吧台過來，特地讓出半步。"],[708,497,8,"舞伴","跟著鼓點轉身，差點沒認出換了髮色的朋友。"],[356,525,10,"熟客","剛拿到飲料，手腕上的入場章還沒乾。"]]}] }]);
 $put("G_Underground_Ring", [{ art: () => $pic(fight), times: [{"at":1410,"seats":[[638,284],[293,263],[481,511]],"pass":[[172,461,9,"計時員","把鈴放回桌上，跟場務對了一遍時間。"]]},{"at":100,"seats":[[330,313],[676,313],[301,67]],"pass":[[485,347,1,"對手","聽見看台有人喊自己的名字，往藍角退了一步。"],[513,560,4,"觀眾","一直攥著票根，聽見鈴聲才鬆開手。"]]}] }]);
})();
