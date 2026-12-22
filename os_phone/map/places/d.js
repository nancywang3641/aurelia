// 地圖場所的正俯視平面圖（d）。產生的檔，別手改：圖稿改好重跑本機 tmp/place_plan/build.cjs。點進場所才載（os_phone/map/place_view.js）。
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


const jade='#264e47',pine='#183c39',iv='#fff3d3',brass='#cfaa69',plum='#76394a',smoke='#384049';
const day=a=>'<g class="dayOnly">'+a+'</g>';
const ring=(x,y,r,c,width=2,ry=r)=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+r+'" ry="'+ry+'" fill="none" stroke="'+c+'" stroke-width="'+width+'"/>';
const plaque=(x,y,s,c=pine)=>lift(x,y,rect(-s.length*10-15,-17,s.length*20+30,34,c,7,brass,1.7)+label(0,7,s,iv,20));
const seaFloor='url(#lagoon)',marble='url(#stone)',midnight='url(#obs)',lawn='url(#lawn)',walnut='url(#nut)';
defs+=grad('lagoon','#429397','#194964',true)+grad('obs','#34323f','#141621',true)+grad('nut','#986542','#5f4336',true)+grad('velvet','#a2545f','#683141',true)+grad('lawn','#92ae77','#477d62',true)+grad('ivory','#fffbee','#d8cbb3',true)+grad('sunset','#4d44784a','#5c382c70',true);
defs+='<pattern id="stone" patternUnits="userSpaceOnUse" width="104" height="104">'+rect(0,0,104,104,'#eee7d9',0,'#c5bbac',2)+rect(2,2,100,100,'none',0,'#fffcf4',1)+stroke('M0 61l26 -15l19 3l23 -12l9 4l27 -22M67 37l6 -13l18 -9','#ae9d8826',2)+stroke('M0 70l21 -15l22 1l26 -12l14 1l21 -18','#ffffff68',3)+'</pattern>';
const wall=d=>stroke(d,'#263837',15)+stroke(d,'#988c76',9)+stroke(d,'#eee0ba',4);
const column=(x,y,r=15)=>lift(x,y,rect(-r,-r,r*2,r*2,'#ac9978',3)+dot(0,0,r,'url(#ivory)')+ring(0,0,r-4,'#b99d69',2));
const couch=(x,y,n,c,a=0)=>lift(x,y,rect(-30*n-6,-30,60*n+12,60,c,12,'#564534',1)+rep(n,i=>rect(-30*n+i*60+2,-13,56,39,c,9,'#38233152',2))+rect(-30*n,-28,n*60,13,'#ffffff42',6)+rep(2,i=>rect((i?30:-30)*n-6,-26,12,51,c,5,'#45383366')),a);
const rug=(x,y,l,h,c)=>rect(x,y,l,h,c,8)+rect(x+6,y+6,l-12,h-12,'none',5,'#e7c98d',2)+rect(x+11,y+11,l-22,h-22,'none',4,'#e7c98d99',1);
const rose=(x,y,r=18)=>lift(x,y,dot(0,0,r,jade)+rep(7,i=>g(0,0,dot(0,-r*.57,r*.32,i%2?'#eac1b3':iv)+dot(0,-r*.56,r*.13,brass),i*51))+dot(0,0,r*.37,'#be7272'));
const hedge=(x,y,n,a=0)=>g(x,y,rect(0,-16,n,32,pine,10)+rep(Math.ceil(n/16),i=>dot(i*16+7,0,12,['#3c6c4b','#618a55','#487357'][i%3],15)+dot(i*16+4,-5,6,'#bdd47e70')),a);
const star=(x,y,r,c=brass)=>g(x,y,rep(8,i=>g(0,0,path('M0 0L-5 -8L0 -'+(i%2?r*.68:r)+'L5 -8Z',c),45*i))+dot(0,0,4,iv));
const shimmer=(x,y,n,l,h)=>rep(n,()=>rect(x+l*rnd(),y+h*rnd(),6+rnd()*36,1+rnd()*2,'#a8fff845',2));
const dusk=(...pt)=>later(floorMat('url(#sunset)')+pt.map(([x,y,r=145])=>light(x,y,r,'sun')).join(''));
const gate=(x,y,n,a=0)=>g(x,y,rect(-n/2,-8,n,16,'#c0b496')+doors(0,0,n)+rep(2,i=>rect((i?1:-1)*n/2-8,-13,16,26,jade,4)+dot((i?1:-1)*n/2,-4,4,iv)));
const piano=(x,y,a=0)=>lift(x,y,path('M-63 37V-29Q-59 -72 -30 -77Q5 -82 18 -46Q24 -23 50 -23Q63 -23 63 6V38Z','#25232a',brass,2)+stroke('M-51 9V-31Q-47 -73 -18 -65','#716357',3)+rect(-59,16,118,21,w)+rep(20,i=>rect(-58+i*6,16,1,21,'#615353')+([2,6].includes(i%7)?'':rect(-54+i*6,16,3,13,'#292831')))+rect(-24,57,48,25,'#392e2a',5,brass),a);
const tea=(x,y)=>lift(x,y,dot(0,0,41,walnut)+ring(0,0,37,brass)+dot(-13,-12,13,'#f1e8db')+dot(14,13,13,'#f1e8db'))+cup(x-13,y-12)+cup(x+14,y+13);
const diamond=(x,y,c)=>g(x,y,path('M0 -18L17 -6L13 12L0 19L-14 13L-18 -6Z',c,iv,2)+path('M0 -18L-5 1L-18 -6M17 -6L-5 1L13 12','#ffffff80')+dot(-4,-8,3,w));


function spire(){
 let a=floorMat(lawn)+tree(44,86,64)+tree(175,40,53)+tree(94,250,47)+tree(31,362,42)+tree(328,20,37)+hedge(35,143,151,90);
 a+=path('M20 612V349H129V129L205 53H802V612Z',marble,'#223b39',15);
 a+=path('M137 337V134L209 61H382V337Z',board)+rect(504,64,290,295,'#b5d9ce')+grid(507,65,284,291,38,'#699e9444');
 a+=wall('M128 348H257m83 0h52V54M495 55v314h90m108 0h109M495 614V452h109m93 0h105M20 348h110V128l75 -75h597v559H20Z');
 a+=sill(168,91,96,-45)+sill(128,231,140,90)+sill(798,207,214,90)+sill(275,54,116)+sill(20,490,190,90);
 a+=lift(241,201,rect(-56,-88,112,177,'#85775e',13)+rect(-51,-82,102,163,w,11)+rect(-39,-76,78,39,'url(#sheet)',10)+rect(-51,-32,102,110,'url(#blanket)',6)+rect(-51,-34,102,16,w,5)+rect(-51,48,102,17,jade,2)+rect(-51,53,102,2,iv))+desk(341,134,62,57,oak)+rose(340,134)+chair(338,267,90,'#6a8a74');
 a+=lift(647,203,rect(-44,-105,88,210,'#698d8d',20)+rect(-40,-100,80,200,steel,16)+rep(4,i=>rect(-33,-92+i*46,66,42,'#477780',9))+rect(-25,-89,50,34,'#d6e7dc',10))+desk(550,131,61,97,steel)+rect(528,96,44,57,'#173e45',5)+stroke('M532 122h8l5 -14l8 30l6 -16h9','#b4f9c3',3);
 a+=stroke('M763 101l-40 12l-29 52','#879b9a',10)+lift(692,171,dot(0,0,38,'#f3f4e9')+ring(0,0,34,'#93a5a1',3)+rep(6,i=>g(0,0,dot(0,-21,9,'#afe2df')+dot(0,-21,5,w),60*i))+dot(0,0,9,steel))+desk(748,291,59,86,steel)+rep(4,i=>rect(729+10*i,265,5,41,w,2));
 a+=rug(56,391,222,180,'#758772')+couch(92,481,2,'#e3cda6',-90)+chair(233,478,90,'#dbc59c')+tea(165,480)+green(62,586,22);
 a+=lift(607,532,stroke('M-48 49V-11Q-48 -43 -15 -43H64',walnut,48)+stroke('M-48 49V-11Q-48 -43 -15 -43H64','url(#ivory)',41))+screen(610,490,180)+papers(557,533)+chair(627,552,180)+green(761,572,27)+rect(330,602,119,22,marble)+gate(389,612,119);
 a+=day(sunray(201,61,134,247))+dusk([238,141],[164,474],[556,501])+later(light(666,184,216,'aqua')+light(670,195,132,'ice'))+lamp(354,409)+lamp(704,507);
 return a+plaque(245,309,'療養套房')+plaque(653,327,'手術室')+plaque(166,370,'會客')+plaque(703,452,'護理站')+plaque(390,546,'驗證口')
}

function obsidian(){
 let a=floorMat(midnight)+rep(14,i=>g(0,i*83-450,stroke('M0 0l840 840','#b3a48328',2)))+rep(14,i=>g(0,i*83,stroke('M0 0l840 -840','#b3a48328',2)));
 a+=rect(13,14,794,605,'none',24,brass,4)+rect(22,23,776,586,'none',22,'#b28f58',1)+stroke('M276 16v178m0 79v181m0 94v68','#916c52',12)+stroke('M276 16v178m0 79v181m0 94v68',brass,3);
 a+=rug(46,70,185,390,'#2b4650')+rep(3,i=>g(134,136+i*126,rect(-44,-43,88,86,'#0d151e',10,brass,2)+rect(-37,-36,74,72,'#43616b',6,'#d9eee9',2)+dot(0,0,30,'#162430')+diamond(0,0,['#a45860','#448f7a','#8a83c4'][i])+path('M-33 -19L-15 -34H3L-33 0Z','#ffffff58')));
 a+=path('M315 42H762L792 72V173L749 213H352L309 173V72Z','#563140',brass,4)+path('M327 55H757L777 75V169L747 198H358L322 168V74Z','#341e2f','#c7a06d',2);
 a+=desk(546,139,163,66,walnut)+rect(500,118,61,41,'#fff1ce',2)+stroke('M572 126l24 27','#b89b65',7)+stroke('M561 135l21 -20',oak,13)+rose(382,107,24)+rose(706,107,24);
 a+=rug(505,215,88,300,'#883746');
 for(let i=0;i<3;i++)for(let j=0;j<2;j++)a+=g(416+263*j,277+91*i,rep(3,k=>g((k-1)*57,0,chair(0,0,180,'url(#velvet)')+rect(-11,-12,22,12,brass,4)+dot(0,-6,3,iv))),j?7:-7);
 a+=desk(175,536,126,68,walnut)+rect(130,513,61,44,'#f7ecd5',3)+stroke('M137 523h32m-32 8h27m-27 8h24','#ae9165',2)+dot(209,528,14,'#782d3c')+dot(209,528,9,'#bf4743');
 const seal=(x,y)=>g(x,y,rect(-14,-14,28,28,'none',5,'#ad353c',2)+stroke('M-8 5h14q7 -1 3 -8q-2 -3 -6 -1q-4 -10 -10 -3q-3 3 -1 6q-7 2 0 6M-4 0h8','#ad353c',2));
 a+=day(diamond(175,535,'#4c967f')+light(152,337,310,'ice'))+later(seal(542,138)+seal(171,535)+light(547,114,195,'sun')+light(541,390,230,'fire')+stripLights());
 function stripLights(){return rep(6,i=>lamp(311,240+i*54)+lamp(782,240+i*54))}
 a+=gate(544,615,128)+rep(3,i=>lamp(64,133+i*126));
 return a+plaque(135,48,'私人美術館')+plaque(147,585,'鑑定席')+plaque(430,531,'競拍席',plum)+day(plaque(549,208,'待雲紋印',plum))+later(plaque(549,208,'已落印 ‧ 開拍',plum))+plaque(664,582,'驗資處')
}

function port(){
 let a=floorMat('#999e9e')+grid(0,0,820,635,103,'#48545b50')+stroke('M342 0v80q0 60 90 60H820','#e8c55b',6)+rep(14,i=>rect(5+i*60,285,34,4,w))+stroke('M0 302H820','#fbf6dc',3);
 function jet(x,y,rot){
  let z=rep(2,i=>g(0,0,path('M-38 8L-105 154L-80 154L43 26L45 8Z','url(#ivory)','#65727c',2)+path('M-193 7L-218 67L-195 65L-137 9Z',w,'#65727c',2)+rect(-154,26,76,25,steel,10,'#485563',2)+rect(-94,27,9,23,jade,3)+rect(-105,27,5,23,brass)+path('M-105 154L-95 136L-63 136L-80 154Z',jade),0,i?'style="transform:scaleY(-1)"':''));
  z+=path('M-220 0Q-147 -27 -88 -30H108Q179 -30 214 0Q175 30 108 30H-88Q-147 27 -220 0Z','url(#ivory)','#68707a',2)+path('M-211 0L-108 -9L-83 0L-108 9Z',jade)+path('M143 -23Q173 -14 174 0Q173 14 143 23L153 0Z','#244a57')+stroke('M144 0h30',w,3)+rep(2,j=>rep(9,i=>rect(-66+21*i,j?22:-26,12,5,navyBlue,2)))+star(11,0,18);
  return lift(x,y,'<g transform="scale(.83)">'+z+'</g>',rot)
 }
 const navyBlue='#3b586d';
 a+=rect(0,322,820,314,marble)+rect(14,344,300,271,board)+rect(572,345,247,277,'#c4c9bd')+wall('M0 329H360m109 0H820M322 331v107m0 91v101M565 328v71m0 91v140')+sill(154,329,285)+sill(684,329,222);
 a+=rug(45,363,240,204,'#547068')+couch(74,472,2,'#e4d3b7',-90)+couch(257,472,2,'#e4d3b7',90)+tea(165,470)+green(36,587,22)+green(286,588,22);
 a+=rep(2,i=>desk(511,406+i*141,81,44,walnut)+screen(499,405+i*141,180)+papers(533,407+i*141))+gate(415,328,107,180);
 a+=rect(609,381,184,178,'#414a54',71,'#9c9d91',5)+rect(651,423,100,94,'#b9b6a7',37,'#d5d7cd',4)+rep(3,i=>lift(662+i*44,401,rect(-16,-12,32,24,[plum,brass,jade][i],6)+rect(-6,-15,12,5,smoke,2)+rect(-10,-12,3,24,iv)));
 a+=day(jet(306,138,-3)+sunray(82,338,173,217))+later(floorMat('#17244270')+jet(578,140,178)+light(530,108,229,'sun')+light(164,473,203,'sun')+light(699,442,151,'ice')+rep(14,i=>lamp(20+i*60,296)));
 a+=rep(2,i=>g(101+i*60,234,rect(-23,-28,46,56,steel,4)+rect(-19,-22,38,44,'#616873',4)+rect(-13,-16,26,32,i?plum:brass,5)))+strip();
 function strip(){return rep(6,i=>rect(357+i*20,277,13,40,iv))}
 return a+plaque(95,48,'私人停機坪')+plaque(164,590,'候機廳')+plaque(419,371,'登機口')+plaque(418,613,'通關')+plaque(702,473,'行李')
}

function promenade(){
 let a=floorMat(marble)+rep(11,i=>g(i*88-32,314,rect(-30,-30,60,60,'#cabb9d',0,iv,3)+rect(-22,-22,44,44,'#e6dac4'),45));
 a+=rep(2,j=>g(0,j?397:16,rect(0,0,820,218,'#c0b59e')+rect(22,7,308,202,j?'#c0cfbf':board)+rect(341,7,457,202,j?board:'#e9d5c8')+wall('M0 1H818M337 3V215M0 215H820')));
 a+=rep(2,j=>g(0,j?402:231,rep(4,i=>sill(96+i*202,0,139)+column(17+i*202,0,14))));
 a+=rep(2,j=>g(84+173*j,94,desk(0,0,80,99,walnut)+rect(-31,-40,62,80,'#2c5350',3)+ring(0,0,20,'#f6cb73',5,28)+diamond(0,19,j?'#397e73':'#b75166')))+rose(167,66);
 a+=rep(7,i=>g(398+i*57,75,path('M-25 -23l15 -6q10 14 20 0l15 6l-11 24l-5 -3l13 43h-44l13 -43l-5 3Z',[jade,iv,plum,'#cec4de','#4e687b','#a56957','#e0b384'][i],'#82665d',1)+stroke('M-10 5h20',brass,4),-6))+desk(564,166,135,44,walnut)+book(593,163,plum,9);
 a+=rep(3,j=>g(77+98*j,492,desk(0,0,66,112,'url(#ivory)')+rep(2,k=>g(0,-24+51*k,rect(-14,-17,28,30,[plum,'#ac996a',jade][(k+j)%3],5)+rect(-7,-23,14,9,brass,2)+rect(-9,-7,18,5,iv,2)))));
 a+=rep(2,i=>g(447+217*i,514,chair(-56,0,-90,'#82977d')+chair(56,0,90,'#82977d')+tea(0,0)));
 a+=rep(2,i=>g(108+i*597,313,hedge(-93,0,186)+rep(3,j=>rose(-67+j*67,0,22))))+lift(405,313,dot(0,0,76,'#ab9671')+dot(0,0,70,'url(#ivory)')+dot(0,0,60,'url(#pool)')+ring(0,0,50,iv,2)+star(0,0,39,iv)+dot(0,0,10,brass));
 a+=rep(2,i=>rep(2,j=>rect(134+411*i,221+170*j,82,21,marble)))+green(771,577,34)+green(37,582,26)+green(765,182,23);
 a+=day(rep(5,i=>sunray(110+145*i,238,56,150)))+dusk([151,106],[566,85],[173,516],[646,518])+later(light(412,320,149,'aqua'))+rep(4,i=>lamp(22+i*260,272)+lamp(22+i*260,364));
 return a+plaque(174,187,'珠寶')+plaque(696,186,'訂製服')+plaque(174,590,'香水')+plaque(559,580,'茶座')+plaque(405,386,'白金長廊')
}

function marina(){
 let a=floorMat(seaFloor)+shimmer(0,0,350,800,630)+rep(6,i=>stroke('M0 '+(81+i*92)+'q70 -23 135 0t145 0','#aff9ef26',3));
 function yacht(x,y,angle,size){
  let h=path('M0 -192Q73 -133 75 -39V157Q72 187 0 189Q-72 187 -75 157V-39Q-73 -133 0 -192Z','url(#ivory)','#395167',4);
  h+=path('M0 -170Q60 -102 61 -42H-61Q-60 -102 0 -170Z',oak)+rep(7,i=>rect(-17-i*5,-121+i*10,34+i*10,2,'#82553890',2))+rect(-46,-105,92,42,'#f0e4c8',10)+rect(-43,-99,86,3,brass);
  h+=path('M-61 -24Q0 -60 61 -24L54 71H-54Z',jade)+rect(-46,-17,92,75,w,18)+dot(0,18,27,steel)+dot(0,18,18,w)+rect(-32,11,64,9,'#647c8b',3);
  h+=rect(-63,80,126,89,board,14)+couch(0,141,1,'#e5d7b8',180)+dot(0,103,17,w)+rose(0,103,12);
  h+=rep(2,i=>g(i?68:-68,0,rep(6,j=>dot(0,-23+j*18,4,'#445c69'))+rect(-5,91,10,48,brass,3)));
  return g(x,y,'<g transform="scale('+size+')">'+lift(0,0,h)+'</g>',angle)
 }
 a+=yacht(160,217,-5,1.04)+yacht(516,205,5,.9)+yacht(701,203,4,.79);
 a+=rect(0,482,820,152,marble)+rect(0,465,820,30,'#ac8c69')+rect(0,468,820,9,iv);
 a+=lift(0,0,rect(270,70,99,417,board,5,'#765b45',4)+rect(270,388,488,77,board,4,brass,4)+rect(270,70,99,18,'#ece4ce',3)+rect(221,297,51,31,'#e7e5d6',4)+rect(463,369,87,23,'#e7e5d6',3)+rect(659,348,80,42,'#e7e5d6',3));
 a+=stroke('M98 359L37 462M197 382L267 446M214 129L273 111M460 121L371 93M565 274L600 384','#ead1a1',3);
 a+=rect(27,521,218,104,walnut,16)+desk(127,542,166,46,'url(#ivory)')+papers(152,539)+rose(62,542)+green(218,599,22);
 a+=hedge(468,604,317)+rep(3,i=>bench(503+114*i,562))+tree(795,540,38)+tree(393,602,41);
 a+=later(floorMat('#101d4280')+light(167,324,149,'sun')+light(318,267,109,'sun')+light(536,301,145,'ice')+light(699,305,147,'sun')+light(120,520,130,'sun')+rep(3,i=>shimmer(30+i*272,378,23,173,78)));
 for(let i=0;i<5;i++)a+=lamp(277,97+87*i)+lamp(362,97+70*i)+lamp(397+i*88,451);
 return a+plaque(142,205,'主艇')+plaque(318,59,'浮橋')+plaque(610,487,'登艇口')+plaque(140,505,'接待')
}

function clubhouse(){
 let a=floorMat(lawn)+rep(13,i=>rect(0,i*50,820,25,'#d3eb9524'))+stroke('M0 335H226Q285 335 285 404V634M448 415Q448 557 643 557H820','#ddcfab',48);
 a+=path('M62 31H171Q230 33 227 121V218Q226 286 146 286H81Q18 280 18 202V114Q18 32 62 31Z','#cda576','#603e28',9)+rect(29,44,187,229,'none',61,iv,5)+rect(54,70,137,175,'none',40,'#bb8656',5);
 const horse=(x,y,ang,c)=>lift(x,y,stroke('M0 25q-14 21 4 33','#422e29',10)+dot(0,10,20,c,35)+dot(0,-19,16,c,27)+rect(-16,-2,32,19,'#352628',6,brass,2)+dot(0,-42,11,c,19)+rep(2,i=>dot(i?7:-7,-28,4,'#3b2b26',9))+stroke('M-9 -48h18',iv,3),ang);
 a+=horse(89,143,27,'#7e4c2c')+horse(162,184,187,'#f6eddf')+bench(94,389)+tree(37,457,50)+tree(142,470,42);
 a+=path('M497 468Q499 356 628 377Q762 361 778 457Q789 540 695 520Q632 490 580 514Q503 549 497 468Z','#94be76','#5c925d',6)+dot(716,470,48,'#eccb98',26)+dot(588,424,45,'#ead2a7',17)+dot(657,450,8,pine)+stroke('M657 450v-66',iv,4)+path('M659 383l38 10l-38 13Z',plum);
 a+=inside(265,21,532,321,board)+rect(274,29,514,305,'#835d473f')+rug(304,59,245,244,jade)+wall('M574 23v114m0 87v115')+sill(405,21,174)+sill(799,155,171,90)+sill(671,340,147);
 a+=couch(426,96,3,'#c9ad78')+couch(426,262,3,'#c9ad78',180)+tea(426,179)+chair(340,177,-90,'#90604b')+chair(511,177,90,'#90604b')+green(291,47,20);
 a+=desk(743,168,64,229,walnut)+rep(4,i=>stool(685,93+i*51,'#427466')+cup(742,97+i*48))+rose(748,70)+green(603,62,24)+rect(255,142,22,83,board)+gate(266,183,81,90)+rect(355,332,96,20,marble)+gate(402,341,95);
 a+=rep(4,i=>tree(52+i*80,611,48))+tree(787,602,58)+tree(781,375,37)+dusk([424,172,222],[719,155],[128,179])+lamp(224,338)+lamp(464,396)+lamp(571,559);
 return a+plaque(120,304,'騎士俱樂部')+plaque(423,51,'私談廳')+plaque(692,301,'會所吧檯')+plaque(637,555,'翡翠高爾夫')+plaque(284,526,'會所入口')
}

function academy(){
 let a=floorMat(marble)+turf(263,203,293,312,37)+rect(374,185,71,374,marble,2)+rect(238,316,341,70,marble);
 a+=dot(410,350,78,'#aca182')+dot(410,350,72,marble)+dot(410,350,58,jade)+ring(410,350,51,brass,3)+star(410,350,42);
 a+=rep(2,i=>rep(2,j=>tree(311+196*i,257+183*j,45)))+rep(2,i=>bench(405,236+i*223))+rep(4,i=>column(255,219+i*88,11)+column(563,219+i*88,11));
 a+=inside(15,16,790,157,board)+inside(15,171,210,412,board)+inside(593,171,212,412,'#dbcfbf');
 a+=rect(23,155,194,31,board)+rect(601,157,196,29,board)+rect(214,280,23,94,marble)+rect(583,300,23,95,marble)+wall('M224 17V280m0 94V582M594 17V300m0 95V584')+sill(15,330,212,90)+sill(804,277,193,90)+sill(410,16,259)+rect(366,161,88,22,marble)+gate(410,172,88);
 a+=rug(262,31,293,114,'#646b83')+desk(408,67,233,44,walnut)+rep(4,i=>book(326+i*51,66,[jade,plum,teal,brass][i],5))+rep(3,i=>stool(354+i*53,115,'#8a5840'));
 a+=rect(54,54,132,15,jade,2,brass,2)+desk(126,92,98,34)+papers(104,92)+rep(4,i=>rep(2,j=>g(72+j*91,181+i*85,chair(0,32,180,'#697e78')+desk(0,0,75,36)+book(0,-2,i%2?jade:plum,90))));
 a+=piano(703,124,18)+rep(3,i=>g(709,283+90*i,desk(0,0,118,54,walnut)+rect(-46,-21,64,43,w)+path('M-39 14l17 -26l10 13l15 -9l9 22Z',['#5d8872','#42617c','#93565a'][i])+dot(3,-10,6,brass)+rep(3,j=>dot(30+j*8,1,5,[plum,jade,gold][j]))));
 a+=sill(122,581,150)+sill(702,581,146)+hedge(262,552,91)+hedge(465,552,91)+gate(410,609,115)+green(762,528,31)+green(51,548,21);
 a+=day(sunray(300,25,160,123))+later(rep(4,i=>g(313+i*65,513,rect(-21,0,42,19,walnut,3)+rect(-12,-5,24,16,w,2))))+dusk([112,246],[701,115],[401,377,232])+rep(2,i=>lamp(280+i*260,599));
 return a+plaque(114,512,'高中教室')+plaque(410,166,'閱覽室')+plaque(697,540,'皇家藝術學院')+plaque(411,347,'中庭')+day(plaque(409,568,'校門'))+later(plaque(409,568,'家長日報到'))
}
const $pic = (art, s0, own) => { seed = s0 || 41; const body = art(); return (own ? '' : '<defs>' + defs + '</defs>') + body; };
const $put = (id, views) => { $BOX[id] = { views, head: localHead }; };
 $put("D_Vigil_Spire", [{ art: () => $pic(spire), times: [{"at":615,"seats":[[335,213]],"pass":[[237,145,3,"住院客","把床頭升高了一點，指了指報告上的一行字。"],[625,551,7,"護理師","換下桌上的花瓶，拿出今天的探訪名單。"],[85,468,1,"訪客","把帶來的水果留在桌邊，沒有拆開。"]]},{"at":1180,"seats":[[562,255]],"pass":[[722,103,9,"器械護理師","把核對過的項目逐一勾掉。"],[439,380,8,"夜班護理師","門剛關上，便把走廊燈調暗了一格。"],[238,481,2,"家屬","茶已經涼了，還在等探訪通知。"]]}] }]);
 $put("D_Black_Obsidian", [{ art: () => $pic(obsidian), times: [{"at":1050,"seats":[[233,515],[83,534],[221,259]],"pass":[[550,82,3,"拍賣師","槌子擺好了，開場白還壓在紙下。"],[735,381,5,"場務","核對來賓名字，挪動了兩張座牌。"]]},{"at":1200,"seats":[[677,286],[405,375]],"pass":[[544,81,3,"拍賣師","看清雲紋印章，舉槌報出第一件拍品的底價。"],[201,418,7,"策展人","把最後一位預展來賓領到側門。"],[708,492,8,"競拍客","剛要舉牌，對面已經加了一輪。"]]}] }]);
 $put("D_Sky_Dome_Port", [{ art: () => $pic(port), times: [{"at":560,"seats":[[256,472]],"pass":[[418,491,8,"隨行助理","把兩本證件疊好，回頭確認樂器箱有沒有跟上。"],[335,413,3,"地勤","打開候機廳通往停機坪的側門。"],[624,545,11,"行李員","在行李帶旁等一只特別長的黑箱子。"]]},{"at":1125,"seats":[],"pass":[[424,238,10,"抵港旅客","剛下飛機就看見有人在玻璃窗後朝自己揮手。"],[91,469,2,"接機人","從座位上站起來，朝停機坪揮了揮手。"],[492,464,5,"禮賓員","請接機的司機把車開到門前。"],[737,562,7,"旅客","拿起深紅色的箱子，低頭看了一眼名牌。"]]}] }]);
 $put("D_Platinum_Promenade", [{ art: () => $pic(promenade), times: [{"at":870,"seats":[[475,156]],"pass":[[254,180,6,"珠寶顧問","把試戴用的托盤轉向窗戶。"],[495,307,4,"熟客","在水池旁停下來，等對街的朋友看見自己。"],[286,486,7,"調香師","把寫好編號的試香紙一字排開。"]]},{"at":1070,"seats":[[388,508],[506,512],[607,305]],"pass":[[364,126,1,"店員","把客人挑好的衣服送去改袖長。"],[720,473,5,"侍者","等桌旁的人說完，才放下茶點。"]]}] }]);
 $put("D_Diamond_Marina", [{ art: () => $pic(marina), times: [{"at":970,"seats":[[168,302],[315,251]],"pass":[[470,427,2,"水手","繫好纜繩後，回頭檢查踏板。"],[300,566,7,"禮賓員","核對登艇名單，替來賓指向左手邊的船。"]]},{"at":1230,"seats":[[155,302],[310,381]],"pass":[[523,302,4,"賓客","從隔壁船的欄杆探頭，想聽清楚歌名。"],[713,420,9,"侍者","托著一盤空杯，停在踏板旁讓人先過。"],[530,560,5,"晚到的客人","鞋跟不適合上船，坐在岸邊換鞋。"]]}] }]);
 $put("D_Noble_Social_Club", [{ art: () => $pic(clubhouse), times: [{"at":640,"seats":[[340,173]],"pass":[[79,228,5,"馬術教練","帶著剛走完一圈的馬慢慢往出口去。"],[563,481,3,"球友","退了兩步，等同伴推完最後一桿。"],[704,185,8,"會所侍者","把瓷杯先溫了一遍。"]]},{"at":1090,"seats":[[426,260]],"pass":[[516,179,3,"受邀來賓","把文件袋放在椅子旁，沒有急著拆。"],[683,147,8,"會所侍者","看見廳裡的人搖頭，便把茶壺留在吧檯。"],[285,418,1,"隨行人員","沿著車道往回走，到門口等候。"]]}] }]);
 $put("D_Ivory_High_School", [{ art: () => $pic(academy), times: [{"at":625,"seats":[[170,233]],"pass":[[404,233,8,"學生","把借來的書墊在膝上，趁下堂課前再看兩頁。"],[675,190,4,"鋼琴學生","彈到同一個小節，又從頭來了一遍。"],[632,425,2,"美術老師","把今天要展出的三張習作排好順序。"]]},{"at":980,"seats":[[323,327],[519,382]],"pass":[[276,503,5,"家長","在簽到簿上瞥見熟悉的姓氏，先抬頭找人。"],[444,491,6,"接待老師","把參觀路線圖翻到藝術學院那一面。"],[114,252,3,"班導師","在教室裡把兩張課桌併在一起。"]]}] }]);
})();
