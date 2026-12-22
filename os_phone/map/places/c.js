// 地圖場所的正俯視平面圖（c）。產生的檔，別手改：圖稿改好重跑本機 tmp/place_plan/build.cjs。點進場所才載（os_phone/map/place_view.js）。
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


function square(){
 let a=pathFloor()+turf(-26,-28,276,225,64)+turf(565,-30,305,226,60)+turf(-32,410,282,272,63)+turf(560,415,301,264,64);
 a+=dot(404,304,209,'#ebdfc6')+dot(404,304,195,'#af8970')+dot(404,304,188,tile);
 a+=g(404,304,rep(24,i=>g(0,0,path('M-7 -162L0 -181L7 -162Z',i%3?'#d1b28e':teal),15*i)));
 a+=lift(404,304,dot(0,0,121,'#88796a')+dot(0,-3,119,'#fff0d0')+dot(0,-3,106,'#377679')+dot(0,0,101,'url(#pool)')+rep(24,i=>g(0,0,stroke('M-6 -91q6 5 12 0','#b5fff1a0',2),i*15))+rep(8,i=>g(0,0,dot(0,-77,11,'#b8f2e392')+dot(0,-77,6,w)+stroke('M0 -26Q-10 -55 0 -77','#e4fff9',3),45*i))+dot(0,0,43,'#e8d1a1')+dot(0,0,36,'url(#pool)')+rep(6,i=>g(0,0,dot(0,-14,8,'#fbf3da',16),60*i))+dot(0,0,11,gold));
 a+=rep(3,i=>bench(107+i*108,114+i*3,0))+bench(139,444)+bench(621,153)+bench(499,498,-25);
 a+=desk(701,309,186,124,board)+rect(619,258,25,40,'#2e3b41',5)+rect(619,321,25,40,'#2e3b41',5)+dot(749,304,29,'#af5246')+dot(749,304,25,'#f4e5c5')+dot(723,275,13,gold)+dot(723,336,13,gold)+stroke('M694 310l-21 -14m0 0v29','#384344',5);
 a+=rep(4,i=>rect(17+i*47,258,15,96,oak,2))+rect(0,264,199,9,leaf)+rect(0,340,199,9,leaf)+rep(5,i=>green(21+i*40,251,22)+green(21+i*40,361,22));
 a+=rep(9,i=>tree(...[[30,46],[155,23],[30,170],[54,555],[180,575],[780,77],[615,29],[752,540],[630,597]][i],52))+bike(153,509,-13)+bike(58,498,10);
 a+=later(floorMat('url(#dusk)')+light(408,304,195,'aqua')+light(715,310,168,'rose')+rep(8,i=>g(404,304,dot(0,-77,5,'#e6ffff'),45*i)));
 for(const p of [[225,178],[585,178],[232,436],[579,446],[351,566],[478,566],[648,236],[648,383]])a+=lamp(...p);
 return a+sign(404,445,'赫柏噴泉')+sign(104,310,'綠映回廊')+sign(700,401,'小舞台')+sign(417,610,'社區活動中心 ↓')
}

function market(){
 function stall(x,y,c,colors){
 return g(x,y,desk(0,0,205,99,oak)+rep(4,i=>rect(-97+49*i,-41,46,77,'#70503a',2,'#cf9b60',3)+rep(12,j=>dot(-89+49*i+(j%3)*14+rnd()*3,-30+Math.floor(j/3)*18,7,colors[i%colors.length],9)+dot(-90+49*i+(j%3)*14,-33+Math.floor(j/3)*18,2,'#fffaca88')))+rep(10,j=>rect(-105+j*21,-70,21,37,j%2?c:'#fff1cc',4))+rect(-106,-75,212,7,c,3))
 }
 const veg=['#629447','#e2d590','#679841','#d57c31'];
 let a=pathFloor()+rect(0,221,820,172,'#957b631c')+rect(248,0,160,634,'#957b631c')+inside(431,16,373,356,tile);
 a+=desk(616,62,337,56,steel)+rep(3,i=>rect(463+i*64,40,56,43,'#53463b',5)+rep(6,j=>dot(474+i*64+j%3*16,52+Math.floor(j/3)*17,7,'#e49941',8)))+rect(687,43,80,38,'#84a5a4',6)+dot(729,60,5,steel);
 a+=desk(591,180,304,55,'#c15c3d')+screen(520,178,180)+rep(4,i=>rect(574+i*36,161,30,34,w,3)+rect(574+i*36,177,30,17,'#f8b342',3)+dot(589+i*36,174,9,'#b55723'))+desk(687,303,210,51)+rep(4,i=>stool(608+52*i,257))+cup(648,299)+cup(735,299);
 a+=rect(419,212,25,104,tile)+doors(431,265,100,90)+sill(692,372,142);
 a+=stall(125,116,leaf,veg)+stall(126,497,'#b6463d',['#c04c3a','#eeaf34','#b5bf45','#855481'])+stall(666,504,'#337884',['#aacbd3','#7d959c','#e3957c','#e1c4a4']);
 a+=desk(427,507,164,80)+rep(2,i=>stool(381+86*i,440)+stool(381+86*i,571)+dot(388+i*76,509,27,w)+dot(388+i*76,509,21,'#ad633a')+dot(395+i*76,505,9,'#ffeab6'));
 a+=bike(344,70,90)+bike(295,82,90)+green(30,324,32)+green(786,121,19)+tree(790,615,45);
 a+=later(floorMat('url(#dusk)')+rect(442,24,353,338,'#ffaf5240')+light(599,180,239,'sun')+light(430,510,140,'fire')+light(125,122,166,'sun')+light(113,486,168,'fire'));
 a+=rep(3,j=>g(...[[26,190],[26,556],[563,562]][j],stroke('M0 0q100 18 200 0','#53382b',2)+rep(6,i=>lamp(11+i*35,i===0||i===5?3:9))));
 return a+sign(109,28,'蔬菜')+sign(620,211,'轉角炸雞')+sign(126,597,'鮮果')+sign(665,602,'魚攤')+sign(428,610,'小吃')
}

function hospital(){
 const bed=(x,y,a=0)=>lift(x,y,rect(-42,-74,84,148,steel,10,'#667b83',2)+rect(-36,-64,72,129,w,7)+rect(-29,-61,58,28,'url(#sheet)',8,'#cac4b8')+rect(-36,-25,72,86,'url(#blanket)',6)+rect(-36,-27,72,11,'#dcf3ee',3)+rep(2,i=>rect(-43+i*82,-40,5,76,'#869697',2)),a);
 let a=floorMat('#57787c')+inside(16,16,788,600)+rect(26,25,768,208,'#c9e1dc')+rect(574,346,220,260,'#a0c6cb');
 a+=cut('M18 239h114m95 0h171m93 0h174m91 0h49M288 16v221M559 16v221M567 616V445m0 -92v-8h235','#659290');
 for(let i=0;i<3;i++){
 const x=94+266*i;
 a+=bed(x,120)+desk(x+90,61,69,54,steel)+rect(x+65,44,50,33,'#16373f',3)+stroke('M'+(x+70)+' 60h9l4 -10l6 19l4 -9h10','#88efbd',2)+stool(x+103,147,'#69878c')+sill(x,16,118)+rep(5,j=>rect(x-63,33+38*j,10,36,'#6eaaa6',5));
 }
 a+=stroke('M323 605V296H109m214 0h359v35','#558f9580',10)+stroke('M42 316H273m-18 -12l18 12l-18 12','#be5854',7);
 a+=rect(4,256,25,90,tile)+doors(16,300,89,90)+rect(274,604,100,25,tile)+doors(324,616,96);
 a+=desk(153,392,221,55,steel)+desk(70,482,55,147,steel)+screen(169,389)+papers(89,387)+chair(141,457)+green(66,571,25)+rect(191,541,63,48,'#c9534c',9)+stroke('M222 550v30m-15 -15h30',w,9);
 a+=rep(2,j=>rep(3,i=>g(396+58*i,429+93*j,chair(0,0,180,'#658da3'))))+bed(684,452,90)+desk(690,567,171,49,steel)+papers(702,564)+sill(680,616,144);
 return a+warm([162,375],[681,421],[452,92])+sign(96,268,'急診入口','#994338')+sign(427,238,'留觀')+sign(174,355,'檢傷')+sign(455,379,'候診')+sign(689,348,'處置')+sign(324,561,'大廳')
}

function library(){
 const shelf=(x,y,n,angle=0)=>lift(x,y,rect(-n/2,-24,n,48,'#77503a',4)+rep(2,j=>rep(Math.floor((n-10)/9),i=>rect(6-n/2+i*9,j?2:-20,8,18,['#9f4638','#519091','#d19942','#566075','#dabd85','#678358'][Math.floor(rnd()*6)],1)))+rect(-n/2,-2,n,4,'#b6875c'),angle);
 let a=floorMat('#3b574c')+inside(19,18,782,598,board)+rect(436,30,354,380,'#9eb49b',12)+rect(40,421,288,174,'#a65c40',86);
 a+=rep(4,i=>shelf(73+i*97,192,274,90))+shelf(614,52,304)+sill(199,18,258)+sill(801,233,239,90);
 for(let j=0;j<2;j++){
 let y=164+j*159;
 a+=rep(4,i=>chair(486+i*82,y-48)+chair(486+i*82,y+47,180))+desk(611,y,324,62)+rep(4,i=>book(480+83*i,y,i%2?teal:'#b76449',i*13)+dot(507+i*81,y,7,'#827051')+rect(502+81*i,y-14,10,28,'#ebd398',3));
 }
 a+=lift(184,507,dot(0,0,58,oak))+book(167,510,teal,18)+cup(207,488)+rep(4,i=>g(184,507,chair(0,-74,0,'#da9c6c'),90*i))+green(65,444,26)+green(294,563,28);
 a+=desk(650,512,236,69,oak)+screen(643,512)+rep(3,i=>book(557+21*i,504,['#936047','#6a8158','#5d7592'][i],-11))+chair(649,566,180)+green(743,512,20)+sill(672,616,176)+rect(356,606,125,23,board)+doors(419,616,122);
 return a+'<g class="dayOnly">'+sunray(96,27,226,254)+'</g>'+warm([167,515],[482,158],[719,329],[596,495])+sign(218,365,'開架書庫')+sign(608,402,'自習席')+sign(176,600,'共讀')+sign(650,459,'借還書')
}

function civic(){
 let a=floorMat('#446d64')+inside(19,17,782,599)+rect(32,30,756,133,'#a4c6ba')+rect(32,175,178,427,board)+rect(609,174,179,428,board);
 a+=desk(411,153,756,63)+rep(6,i=>chair(97+i*125,81)+screen(97+i*125,147,180)+rect(66+i*125,182,62,29,teal,3)+label(97+i*125,204,'0'+(i+1),w,19));
 a+=cut('M285 16v132M534 16v132M20 342h192v-81M609 259v83h192','#827766')+sill(154,17,206)+sill(401,17,191)+sill(666,17,177);
 a+=rep(3,i=>desk(64+i*54,268,41,65,steel)+rect(49+i*54,249,30,27,'#315c63',4)+rect(53+i*54,282,23,7,w))+desk(703,264,126,62)+papers(669,265)+papers(726,265);
 a+=rep(3,j=>rep(4,i=>chair(287+82*i,327+j*82,180,'#658d80')))+rect(244,542,334,64,'#467a70',6)+rep(5,i=>stroke('M'+(310+i*50)+' 550l-23 49','#d1d9b645',5));
 a+=desk(110,479,68,205)+rep(3,i=>papers(107,417+62*i)+stool(176,417+62*i))+chair(720,400)+chair(720,553,180)+desk(713,480,126,77)+papers(706,477)+cup(752,458)+green(639,575)+green(54,572);
 a+=rect(354,605,114,26,tile)+doors(411,616,112)+sill(19,460,150,90)+sill(801,457,151,90);
 return a+later(rect(544,29,245,180,'#2d384678')+rect(550,127,240,55,'#67777d')+rep(6,i=>rect(551,130+9*i,236,2,'#b6bcb9'))+light(219,182,185,'sun'))+sign(156,41,'身分登記')+sign(411,41,'證照')+sign(663,41,'投訴')+sign(115,340,'取號')+sign(703,340,'諮詢')+sign(106,378,'填表')
}

function council(){
 let a=floorMat('#4f645c')+inside(18,18,784,599,board)+rect(28,30,560,468,'#4b736e',16)+rect(41,42,534,444,'none',10,'#cdb68b',3);
 a+=cut('M599 17v161m0 92v157m0 79v110M599 305h202M19 506h116m81 0h188m86 0h107','#87634c')+sill(307,18,303)+sill(803,173,178,90)+sill(802,464,148,90);
 a+=desk(308,127,235,63,'#925e44')+chair(308,74,0,'#974e39')+papers(306,130)+green(65,86,24)+green(541,86,24);
 a+=lift(308,231,dot(0,0,41,'#d4bb81')+dot(0,0,35,teal)+rep(8,i=>g(0,0,path('M0 -28L6 -8L0 0L-6 -8Z','#e6c686'),45*i)));
 for(let j=0;j<3;j++){
 let count=[6,8,10][j],r=104+59*j;
 a+=g(308,174,rep(count,i=>g(0,0,rect(-17,r+15,34,28,'#293e44',7)+rect(-15,r+19,30,24,'#a45a42',6)+rect(-21,r-10,42,29,oak,4,'#553b28')+dot(12,r,3,'#242f36')+rect(-12,r-6,14,16,w,1),(i-(count-1)/2)*(j===0?25:j===1?19:15))));
 }
 a+=desk(703,134,146,58)+screen(724,128,180)+papers(670,130)+chair(699,75)+chair(701,201,180)+green(767,266);
 a+=rep(2,i=>chair(659+i*85,365)+chair(659+i*85,521,180))+desk(700,444,152,80)+papers(669,447)+cup(745,445);
 a+=rep(4,i=>bench(95+i*143,562))+rect(452,605,109,25,board)+doors(506,616,108);
 return a+warm([294,146],[377,364],[716,437])+sign(308,181,'主席席')+sign(308,468,'議事廳')+sign(700,269,'議員室')+sign(697,563,'會談室')+sign(310,603,'旁聽席')
}

function college(){
 let a=pathFloor()+inside(16,16,432,287,board)+inside(535,16,269,216,tile)+inside(501,341,303,274,board)+turf(-30,389,418,281,82);
 a+=desk(219,64,162,48)+papers(256,62)+rect(115,20,211,13,teal,3)+screen(193,66)+rep(3,i=>rep(2,j=>chair(99+i*116,161+j*86,180)+desk(99+116*i,132+86*j,98,39)+book(77+116*i,128+j*86,j?'#50858c':'#b65c3c',8)));
 a+=sill(16,150,173,90)+rect(363,291,72,25,board)+doors(399,302,70);
 a+=desk(667,68,207,51,steel)+rep(3,i=>rect(574+63*i,49,57,37,'#696056',6)+rep(6,j=>dot(585+63*i+j%3*16,58+Math.floor(j/3)*17,7,['#d79f45','#678f52','#c76f4f'][i])))+rep(4,i=>stool(582+i*56,181))+desk(668,142,234,41)+cup(608,141)+cup(721,142)+rect(523,120,27,86,tile)+doors(535,164,78,90);
 a+=rep(2,i=>desk(591+120*i,407,91,86,steel)+rect(555+120*i,373,72,50,'#3d5257',4)+rect(564+120*i,381,55,34,w)+rect(574+120*i,428,40,12,teal,3))+desk(721,562,125,52)+papers(731,560)+rect(489,456,25,78,board)+doors(501,496,76,90);
 a+=bench(202,445)+bench(330,543,90)+tree(49,445,55)+tree(172,569,69)+tree(26,592,60)+rep(4,i=>bike(62+i*67,350,75))+bike(450,572,92);
 return a+later(floorMat('url(#dusk)')+light(664,135,182,'sun')+light(667,413,180,'sun'))+lamp(465,335)+lamp(373,415)+lamp(724,275)+sign(202,302,'講堂')+sign(661,232,'學生餐廳')+sign(659,341,'影印店')+sign(333,609,'宿舍 ←')
}

function home(){
 let a=floorMat('#47443e')+inside(16,16,788,600,board)+rect(25,25,214,200,tile)+rect(489,25,306,197,'#dfcaaa')+rect(24,510,772,97,'#aaa595')+grid(25,510,770,98,32,'#5d564d32');
 a+=cut('M243 16v207H156m-83 0H16M484 16v108m0 78v103m0 85v112M484 231h320M16 504h332m85 0h371');
 const quilt=(x,y,c)=>lift(x,y,rect(-65,-84,130,168,'#775840',6)+rect(-60,-80,120,157,w,5)+rect(-50,-71,88,41,'url(#sheet)',9)+rect(-60,-20,120,98,c,4)+rep(5,i=>rect(-60,3+i*15,120,3,'#fff2df48'))+rect(-60,-23,120,14,'#f5ebd5',4));
 a+=quilt(706,126,'#759e98')+quilt(706,364,'#ba7756')+desk(555,55,110,50)+book(571,52,teal,12)+cup(523,48)+chair(546,107,180)+desk(554,450,106,59)+screen(554,448)+chair(555,389);
 a+=rect(36,37,79,123,w,29,'#9db4b1',2)+rect(45,45,61,107,'#b6d4d0',26)+dot(75,60,6,steel)+dot(188,77,27,w,38)+rect(159,37,58,31,'#eeeae1',6)+desk(198,175,61,72,steel)+dot(197,176,25,w)+dot(197,176,19,sea);
 a+=desk(362,56,212,58,steel)+rect(280,36,65,39,sea,7)+dot(312,57,5,steel)+dot(422,54,21,'#2c3842')+dot(422,54,16,'#535657')+chair(360,109)+chair(360,228,180)+desk(360,164,138,71)+cup(315,160)+papers(390,164);
 a+=rect(49,274,241,192,'#9e6348',10)+rect(57,282,225,176,'none',8,'#e9bc83',3)+rep(3,i=>chair(83,311+i*60,-90,'#93a785'))+desk(175,372,68,121)+book(179,347,'#bc9142',-12)+cup(162,409)+desk(280,372,42,135)+rect(267,315,10,113,'#313b3f',3);
 a+=green(57,244,21)+green(447,453,26)+sill(16,379,160,90)+sill(705,16,125)+sill(805,356,142,90)+sill(359,16,116)+doors(390,505,80)+rect(300,517,90,34,'#835e4a',4)+bike(149,557,6)+rep(8,i=>rect(660+16*i,511,15,96,steel))+green(618,567,30);
 return a+later(floorMat('url(#dusk)')+light(161,373,222,'sun')+light(371,161,186,'sun')+light(545,447,149,'sun'))+lamp(440,544)+lamp(617,83)+lamp(615,273)+sign(128,222,'浴室')+sign(353,278,'餐廚')+sign(168,468,'客廳')+sign(546,185,'臥室')+sign(548,288,'臥室')+sign(392,584,'共用走廊')
}
const $pic = (art, s0, own) => { seed = s0 || 41; const body = art(); return (own ? '' : '<defs>' + defs + '</defs>') + body; };
const $put = (id, views) => { $BOX[id] = { views, head: localHead }; };
 $put("C_Civic_Hall", [{ art: () => $pic(civic), times: [{"at":545,"seats":[[697,411]],"pass":[[716,557,7,"住戶","帶來一封沒寄出去的陳情書。"],[101,100,3,"櫃員","在證件照和本人之間看了兩眼。"],[395,256,6,"申請人","聽到自己的號碼，趕緊走向窗口。"],[281,410,5,"家長","把表格攤在膝蓋上再看一遍。"],[521,468,1,"等候者","盯著叫號燈，手裡的號碼紙已捲成筒。"],[157,467,8,"市民","停在聯絡地址那一欄。"]]},{"at":1010,"seats":[[176,414]],"pass":[[226,88,3,"櫃員","收下最後一份登記表。"],[230,275,9,"申請人","趕在五點前遞出文件。"],[404,475,12,"清潔員","等最後一排的人離開再拖地。"]]}] }]);
 $put("C_Horizon_Medical", [{ art: () => $pic(hospital), times: [{"at":550,"seats":[],"pass":[[144,458,3,"檢傷護理師","抬頭確認下一位的名字。"],[250,294,5,"病人","用沒扭到的那隻手翻證件。"],[463,433,8,"家屬","握著兩張號碼單，等候診間叫人。"],[220,153,11,"護理師","把點滴架推到床頭。"],[642,509,2,"醫師","拉開處置床旁的器械盤。"]]},{"at":95,"seats":[[700,453],[450,521]],"pass":[[599,401,2,"值班醫師","讓傷患先把袖子捲高。"],[156,465,7,"夜班護理師","聽見救護車聲，往側門看了一眼。"]]}] }]);
 $put("C_Central_Library", [{ art: () => $pic(library), times: [{"at":855,"seats":[[485,119],[726,276],[243,509]],"pass":[[217,216,9,"讀者","順著書背上的編號往裡找。"],[650,564,3,"館員","把還回來的書分到兩輛推車上。"],[484,369,4,"考生","拿袖口擦掉桌上的橡皮屑。"]]},{"at":1180,"seats":[[653,213]],"pass":[[642,568,3,"館員","在書車旁核對最後一疊借閱單。"],[112,356,7,"學生","終於找到缺的那本參考書。"],[483,270,5,"讀者","把檯燈轉向筆記。"]]}] }]);
 $put("C_Light_Square", [{ art: () => $pic(square), times: [{"at":700,"seats":[],"pass":[[266,223,4,"小學生","繞著噴泉走，數水柱有幾道。"],[119,149,7,"附近住戶","坐在回廊旁等人來接。"],[706,267,6,"樂手","蹲下來接音箱的線。"],[431,546,10,"志工","剛從活動中心拿了一疊節目單。"]]},{"at":1100,"seats":[],"pass":[[656,309,6,"樂手","敲了兩下麥克風，廣場那頭也聽得見。"],[534,225,4,"小學生","踮起腳看台上的鼓。"],[547,388,12,"觀眾","拍子慢了半拍，旁邊的人跟著慢下來。"],[255,282,3,"攝影社學生","從回廊這頭取景，等噴泉再亮一次。"],[126,448,9,"住戶","在長椅上幫朋友占了個位置。"],[342,504,1,"路人","和電話那頭說，自己在靠活動中心這一側。"],[188,165,5,"攤販","收好空杯，等著聽下一首。"]]}] }]);
 $put("C_Daily_Market", [{ art: () => $pic(market), times: [{"at":715,"seats":[[548,121],[520,251]],"pass":[[204,261,3,"菜販","挑出一把蔥，塞進熟客的袋子。"],[323,374,1,"學生","正打電話問室友還要帶什麼。"],[454,438,7,"上班族","湯剛上桌，筷子還沒拆。"],[705,395,10,"魚販","把最後一箱冰拖到攤前。"]]},{"at":1270,"seats":[[536,125],[711,254]],"pass":[[388,446,5,"夜班客","把一碗麵分成兩碗。"],[298,284,9,"外送員","停在街口，低頭確認門牌。"]]}] }]);
 $put("C_Council_Hall", [{ art: () => $pic(council), times: [{"at":600,"seats":[[308,78],[160,282]],"pass":[[435,319,3,"議員","拿筆在桌面輕敲一下。"],[307,394,5,"議員助理","接過後排遞來的便條。"],[214,559,11,"旁聽市民","把今天的發言順序抄進本子裡。"],[669,364,1,"秘書","把會後要用的資料分成兩份。"]]},{"at":980,"seats":[[659,367],[750,498],[699,78]],"pass":[[196,425,9,"議事員","沿著座位收回表決器。"]]}] }]);
 $put("C_Education_District", [{ art: () => $pic(college), times: [{"at":620,"seats":[[100,165],[326,243],[634,494]],"pass":[[221,93,7,"講師","停下來等前排同學回答。"],[742,174,3,"學生","趁下堂課前先吃點東西。"],[207,451,6,"社團幹部","守著一疊還沒發完的傳單。"]]},{"at":1065,"seats":[[588,161],[328,469],[449,348]],"pass":[[706,484,8,"影印店員","把訂好的講義按班級分開。"],[100,349,2,"學生","正在一串鑰匙裡找車鎖的那把。"]]}] }]);
 $put("C_Residential_Zone", [{ art: () => $pic(home), times: [{"at":445,"seats":[],"pass":[[377,455,4,"房客","出門前回頭找忘在桌上的鑰匙。"],[159,570,9,"鄰居","把腳踏車往牆邊挪，讓出走道。"],[563,106,3,"室友","桌上那杯咖啡還冒著熱氣。"]]},{"at":1235,"seats":[],"pass":[[95,372,4,"房客","抱著靠墊，等廚房的水滾。"],[564,388,3,"室友","桌燈還開著，筆記才寫了一半。"],[525,555,2,"隔壁住戶","手裡拎著剛買回來的水果。"]]}] }]);
})();
