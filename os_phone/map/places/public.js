// 地圖場所的正俯視平面圖（public）。產生的檔，別手改：圖稿改好重跑本機 tmp/place_plan/build.cjs。點進場所才載（os_phone/map/place_view.js）。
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
const metal='url(#steel)',coffee='#553d2b';
const sign=(x,y,t)=>g(x,y,'<g class="sign">'+rect(-33,-13,66,26,'#21383a',5)+'<text y="6" fill="#ffe7ae" font-size="17" font-weight="600" text-anchor="middle">'+t+'</text></g>');
const cup=(x,y)=>lift(x,y,dot(10,0,5,w)+dot(0,0,11,w)+dot(0,0,8,coffee)+path('M-4 -4Q0 -7 4 -4','none','#bc8b5a',1.5));
const plate=(x,y,a)=>lift(x,y,rect(-33,-22,66,44,'#794733',5)+rect(-30,-19,60,38,'#c78f59',4)+dot(-9,0,17,w)+dot(-9,0,14,'#e9d2ac')+dot(-14,1,8,'#fff6db',10)+dot(-14,0,5,'#fabc3e')+path('M-5 -8l4 15M0 -8l4 13','none','#a85539',3.4)+dot(16,-7,9,'#fff4d6')+dot(16,-7,7,coffee)+path('M12 10h13M12 13h13','none','#724427',1.4),a);
const plank=(x,y,a,b)=>lift(x,y,rect(0,0,a,b,'#71442e',5)+rect(2,1,a-4,b-6,'url(#oak)',4)+[.25,.5,.75].map(n=>path('M3 '+b*n+'h'+(a-6),'none','#623e2e54',1)).join('')+rect(6,5,a-12,b-15,'none',2,'#fbda9b70',1));
const stool=(x,y)=>lift(x,y,dot(0,0,22,'#76432d')+dot(0,-2,21,'#bf7451')+dot(0,-2,17,'#ae593a')+dot(0,-2,14,'none'));

const dockDefs=defs;function dockArt(){const defs=dockDefs;let a='<defs>'+defs+'</defs>'+rect(0,0,820,634,'url(#sea)');
for(let i=0;i<230;i++)a+=rect(696+rnd()*123,rnd()*635,rnd()*4+1,rnd()*34+2,i%3?'#add8ce25':'#45a9bc47',2);
a+=rect(0,0,702,634,'url(#pier)')+rect(690,0,13,634,'#394749')+rect(672,0,10,634,'url(#danger)');
for(let y=0;y<635;y+=76)a+=path('M0 '+y+'H669','none','#60594c55',2)+dot(700,y+21,11,'#203237')+dot(700,y+21,6,'#4b6361');
a+=path('M700 70L761 170 M700 523L765 445','none','#c7b88e',4);
a+=lift(750,106,path('M39 0Q0 55 0 100V349Q4 372 40 372H86V96Q81 37 39 0Z','#284450','#e1e4da',6)+rect(6,93,67,260,'#b07349',13)+rect(11,117,58,131,'#e2e3d8',8)+rect(16,125,48,20,'#405565',5)+rect(16,154,48,85,'#b8c0b8',3)+rect(21,164,39,13,'#f2f1df',3)+dot(40,203,14,'#6c8185')+dot(40,203,10,'#a0adac')+dot(39,290,21,'#e97b4c')+dot(39,290,14,w)+dot(39,290,10,'#92634a')+path('M13 70L67 70M39 40V84','none','#c6c8bb',4));
for(let x=24;x<568;x+=109){a+=lift(x,-35,rect(0,0,102,75,['#ac5641','#4b716d','#48637a','#bd843f','#907353'][Math.round(x/109)],2,'#3c4542',2)+Array.from({length:12},(_,j)=>rect(5+j*8,1,4,70,'#151e282d')).join('')+rect(8,53,22,10,'#e2dbb6'))}
a+=lift(38,64,rect(0,0,595,493,'#332e27',3))+rect(43,70,583,482,'url(#wood)')+rect(43,70,182,330,'url(#tiles)')+rect(43,70,579,480,'none',0,'#3b271a32',13);
a+=lift(0,0,path('M270 555H38V63H631V555H390 M226 68V216 M226 302V396H48','none','#2e3837',14)+path('M270 553H39V64H630V553H390 M226 68V216 M226 302V396H48','none','#575546',6));
for(let y of [91,233,375])a+=rect(624,y,13,127,'url(#glass)',1,'#374e4a',2)+rect(629,y,2,127,w)+rect(623,y+61,16,5,'#6b7872');
a+=rect(269,508,121,47,'#42706a',2)+path('M316 541l13 -12 13 12','none','#fcE4b0',4)+rect(252,563,158,6,'url(#danger)')+path('M277 573V634M383 573V634','none','#efe3bb',3);
for(let x of [47,542])a+=lift(x,582,rect(0,0,67,40,'#72563b',2)+rect(3,3,61,33,'#ad8255',2)+path('M5 5L62 35M5 35L62 5','none','#cfaa7a',5));
a+=lift(52,79,rect(0,0,158,51,metal,3)+rect(8,5,72,40,'#677776',4)+[0,1,2,3].map(i=>dot(25+i%2*36,15+Math.floor(i/2)*20,9,'#303c40')).join('')+rect(95,6,55,37,'#738582',6)+rect(99,9,47,32,'#94b2ae',5)+dot(121,24,5,'#616c66'));
a+=lift(52,144,rect(0,0,46,141,metal,3)+dot(22,30,18,'#555855')+dot(22,30,15,'#bfc8be')+dot(22,30,5,'#42545a')+rect(7,72,32,58,'#b9845a',3)+path('M17 83L31 107','none','#dae1d9',5)+path('M30 106L35 116','none','#423326',5));
a+=plank(56,308,198,78)+plank(213,140,46,179)+plate(143,348,-3)+plate(205,349,2)+cup(237,229)+cup(237,188);
a+=lift(60,314,rect(0,0,36,56,'#434949',3)+rect(6,4,24,36,metal,3)+dot(17,42,8,w)+dot(17,41,6,coffee))+rect(86,388,90,14,'url(#glass)',1,'#5a7879',2);
for(const x of [298,376,454])a+=stool(x,127);
a+=plank(256,72,254,35)+papers(471,86)+cup(309,88);
for(const y of [237,420]){
 for(const x of [328,448])a+=chair(x,y-58,0)+chair(x,y+59,180);
 a+=plank(294,y-35,194,70)+plate(336,y-8,-3)+cup(448,y+5)+dot(390,y-7,6,'#a24a2a')+dot(390,y+7,6,w);
}
a+=plank(570,107,49,286);
for(const y of [153,246,338])a+=stool(532,y);
a+=plate(594,153,90)+cup(597,251)+plate(594,334,90)+green(591,90,18);
a+=lift(536,439,rect(0,0,75,92,'#614634',3)+rect(5,5,65,82,'#ad8158',2));
for(let i=0;i<4;i++)a+=g(557+i%2*31,463+Math.floor(i/2)*38,rect(-13,-16,25,31,i===1?'#f2d382':'#f8f0d4',1)+dot(0,-12,2.7,'#aa442d')+path('M-9 -6H9M-8 1H8M-8 8H3','none','#af9178',1.7),i*5-7);
a+=green(240,514,23)+green(66,519,18)+plank(72,490,128,46)+cup(106,510)+cup(173,507);
a+='<g id="light">'+rect(0,0,820,634,'#11254466')+rect(48,75,574,471,'#ffd68a22')+dot(340,263,246,'url(#sun)',194)+dot(151,335,163,'url(#sun)',205)+dot(570,397,142,'url(#sun)',215)+'</g>';
for(let y of [83,355,534])a+='<g class="gleam">'+dot(654,y,64,'url(#sun)')+dot(640,y,6,'#fbda91')+'</g>';
a+=sign(131,392,'外帶')+sign(238,144,'取餐')+sign(578,423,'散單')+sign(328,585,'入口');
return a}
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
const crates=(x,y,n,c)=>rep(n,i=>lift(x+i*45,y,rect(0,0,42,37,c,3,'#3e332a',1)+stroke('M5 6L37 31M5 31L37 6','#fcdb9b5c',4)+rect(5,4,31,28,'none',1,'#5a4637',2)));
function bottle(x,y,c){return dot(x,y+2,7,'#180e14ae')+dot(x,y,6,c)+dot(x,y,3,'#fbe8a6')+dot(x-2,y-3,1.4,w)}
const drinks=(x,y,n)=>rep(n,i=>bottle(x+17*i,y,['#328982','#c5863d','#b84c4d','#537d99'][i%4]));
function tire(x,y,r=21){return lift(x,y,dot(0,0,r,'#20252b')+dot(0,0,r*.8,'#3c4244')+dot(0,0,r*.55,'#191c22')+rep(5,j=>g(0,0,rect(-2,-r*.49,4,r*.5,'#8c9490',1),j*72))+dot(0,0,r*.16,metal))}
function car(x,y,angle,c,wreck=false){
 let s=rect(-55,-106,110,221,'#221e1c6e',29);
 for(let i of [-1,1])s+=rect(i*49-7,-77,14,38,'#182128',4)+rect(i*49-7,46,14,40,'#182128',4);
 s+=path('M-46 -92Q-38 -111 0 -111Q38 -111 46 -92L52 -54L49 26L54 68L47 100Q42 111 0 111Q-44 111 -47 100L-54 68L-49 26L-52 -54Z',c,'#282c32',2);
 s+=path('M-43 -44Q0 -58 43 -44L32 -12Q0 -19 -32 -12Z','#2d434f','#17282e',2)+path('M-30 -44L-22 -20L-5 -22L-11 -48Z M7 -48L14 -21L21 -20L14 -47Z','#cbe8e74a');
 s+=path('M-32 42Q0 47 32 42L42 70Q0 83 -42 70Z',wreck?'#282629':'#324553','#20292e',2);
 for(const i of [-1,1])s+='<g transform="scale('+i+' 1)">'+path('M45 -39L36 -9L37 33L46 58Z','#293b44')+stroke('M38 -76L28 -56M37 77L33 90','#fff6d074',2)+path('M19 -99L35 -96L43 -85L25 -90Z','#fff3c2')+rect(15,94,27,7,'#b02228',2,'#552323')+rect(46,-30,13,7,c,3,'#263237')+'</g>';
 s+=rect(-31,-11,62,50,wreck?'#514142':'#ffffff1c',9)+rect(-17,-103,34,6,'#233035',2)+rect(-11,98,22,7,'#f8dfb5',2);
 if(wreck)s+=rect(-30,11,60,22,'#986750',5)+rect(-26,14,24,14,'#d5c4a3',3)+rep(16,i=>dot(rnd()*79-39,i%2?82+rnd()*10:-80+rnd()*15,2+rnd()*4,'#814733a0'))+stroke('M-9 -48L1 -39L-13 -31M0 -39L15 -28','#a5bab5',1.3);
 return lift(x,y,s,angle)
}
function garage(){
 let a=floorMat('#586164')+grid(0,0,820,634,62,'#39464a')+rect(0,560,820,74,'#34464c')+rep(48,()=>rect(rnd()*800,564+rnd()*69,10+rnd()*51,1.6,'#9bb8be42'));
 a+=rect(38,40,744,485,'#a39d8c')+grid(38,40,744,485,62,'#847f73')+rep(135,()=>dot(49+rnd()*715,54+rnd()*448,2+rnd()*8,'#392f2320',2+rnd()*3));
 a+=rect(509,46,267,240,'#6c736d')+rect(516,54,250,224,'none',0,'#ccb77c77',3)+cut('M304 529H36V38H784V528H500 M507 42V284H548 M674 284H781 M508 379V525')+rect(302,521,198,15,'url(#danger)')+rect(302,539,198,7,metal)+entry(400,579);
 a+=lift(64,63,rect(0,0,310,56,'#594638',3)+rect(3,3,304,49,'#89634b',2)+rep(9,j=>g(j*24+15,27,stroke('M0 -13V16','#d4d7c8',5)+dot(0,-13,6,metal)+dot(0,-16,3,'#89634b')+dot(0,14,3,'#433931'),j%2?8:-5)));
 a+=papers(309,89)+cup(350,85)+lift(387,63,rect(0,0,90,55,'#803626',5)+rect(1,2,88,48,'#bd533b',3)+rep(4,i=>rect(6,9+i*10,78,5,'#551f1e',2)+rect(21,10+i*10,46,2,metal)));
 for(let x of [292,478])a+=rect(x,173,12,268,'url(#danger)')+rect(x-2,249,16,124,'#46515a',2)+rect(x-3,262,18,26,'#ce883d',2)+rect(x-3,338,18,26,'#ce883d',2);
 a+=rect(317,162,146,285,'#383b3b40',6,'#efe0ad',2)+car(390,305,0,'#d2cfc1')+car(645,166,92,'#b5533c',true);
 for(let i=0;i<3;i++)a+=tire(80,191+i*52);
 a+=tire(723,342)+tire(671,342)+crates(569,450,3,'#896042')+crates(78,455,2,'#99744c');
 let bike=rect(-11,-79,22,47,'#202526',8)+rect(-13,35,26,49,'#23282a',9)+rect(-18,-49,36,105,'#384543',14)+rect(-12,6,24,52,'#25282c',7)+stroke('M-28 -41L-12 -45H12L28 -41','#c7cdd0',6)+dot(0,-31,19,'#ae4c30',27)+rect(-20,15,8,41,metal,3)+dot(0,-31,5,metal)+rect(-10,-73,20,9,'#f9e7bb',3)+rect(-10,44,20,7,'#cf432f',3)+stroke('M-13 -13H13M-11 -8H11','#793931',2);
 a+=lift(165,332,bike,-25)+tire(206,420,17)+stroke('M105 369Q77 433 152 414T260 461','#454542',4);
 for(let x of [48,531])a+=rep(9,i=>lift(x+i*24,539+rnd()*38,rect(-12,-10,32,23,'#814c35',3)+dot(3,1,9,'#482f23')+dot(3,1,4,'#aa8061'),rnd()*90));
 a+=tire(92,571)+tire(705,551)+rect(40,10,734,16,'#444e4d')+rep(8,i=>rect(58+i*97,12,32,11,'#87928b',2));
 a+=light(361,218,229,'sun')+later(floorMat('#08182d83')+light(192,95,196,'sun')+light(640,168,170,'fire')+light(440,588,176,'ice')+rep(48,i=>stroke('M'+(rnd()*810)+' '+(550+rnd()*84)+'l-6 13','#c7e4f043',1.2)));
 return a+sign(153,150,'工具')+sign(390,464,'車台')+sign(651,259,'舊車')+sign(164,591,'零件')
}
function street(){
 let a=floorMat('#354355')+grid(0,0,820,634,49,'#1e303d')+rect(0,275,820,116,'#273344')+rep(140,()=>rect(rnd()*820,278+rnd()*109,rnd()*43+4,1.4,'#ebd5be22'));
 for(const x of [20,732])a+=rep(6,i=>rect(x,285+i*18,67,10,'#c5c8c162'));
 a+=rect(20,15,352,225,'url(#wood)')+rect(388,15,412,225,'url(#tiles)')+rect(25,427,471,194,'#704638')+rect(519,427,280,194,'#d2a678');
 a+=cut('M144 242H17V14H803V242H660 M558 242H249 M380 16V239 M180 425H20V621H802V425H735 M620 425H281 M507 426V621');
 a+=plank(44,48,292,54)+plank(282,86,54,111)+plate(110,75,0)+plate(212,75,0)+cup(309,142);
 for(let i=0;i<4;i++)a+=stool(68+i*60,135);
 a+=stool(251,188)+green(53,201)+rect(405,31,375,38,metal,3)+rep(7,i=>rect(411+i*53,36,47,27,'#65a4a3',2)+rect(418+i*53,38,5,23,'#94dadb',2));
 for(let x of [460,588])a+=lift(x,102,rect(0,0,38,98,'#ede4c8',4)+rep(6,i=>rect(3,4+i*15,32,12,['#c66541','#679282','#d5a445'][i%3],2)+rect(16,5+i*15,6,10,w)));
 a+=rect(714,100,58,116,'#a4ac99',6)+rect(724,166,39,29,'#2f4a58',3)+papers(740,126)+green(422,203);
 a+=plank(46,537,389,53)+drinks(69,567,7)+drinks(289,567,8)+rep(6,i=>stool(73+i*65,501))+rect(537,535,243,49,metal,4)+rep(4,i=>dot(570+i*56,560,17,'#32373d')+dot(570+i*56,560,13,'#b46a3c'))+cup(751,506);
 for(let [x,y,c] of [[175,240,'fire'],[607,245,'aqua'],[215,420,'rose'],[665,418,'sun']])a+=light(x,y,212,c,128);
 a+=rep(15,i=>g(41+i*54,254+Math.sin(i*.65)*10,rect(-2,-11,4,21,'#382d29')+dot(0,0,7,i%3?'#f6c677':'#e96656',10)));
 a+=later(floorMat('#11182f61')+light(161,167,209,'sun')+light(586,156,220,'aqua')+light(211,527,230,'rose')+light(663,478,220,'fire')+rep(42,()=>rect(120+rnd()*560,293+rnd()*90,rnd()*39,2,'#ffc09140')));
 return a+sign(82,236,'食堂')+sign(732,238,'超商')+sign(110,426,'酒吧')+sign(578,426,'熱食')+label(405,344,'24', '#efdbb5b5',48)
}
function loop(){
 let a=floorMat('#b1bfc2')+grid(0,0,820,634,41,'#8b9da3')+rect(0,0,820,137,'#313e4c')+rect(0,153,820,463,'url(#tiles)');
 a+=rep(45,i=>rect(i*19,11,10,112,'#4a5660'))+rect(0,26,820,9,metal)+rect(0,99,820,9,metal);
 function train(x){
  return g(x,13,rep(3,i=>lift(i*269,0,rect(0,4,266,103,'#447b94',27,'#273744',3)+rect(3,3,260,88,'#d7e1e2',21)+rect(9,78,247,14,'#2a4052',6)+rep(8,j=>rect(32+j*27,80,18,10,'#7ea5b4',1))+rect(48,17,169,48,'#bfcdd3',11)+rep(3,j=>rect(57+55*j,24,44,33,'#95a8ad',4)+rep(5,k=>rect(62+55*j,28+k*6,33,2,'#647b83')))+rect(8,97,250,6,'#f5c572'))))
 }
 a+='<g class="dayOnly">'+train(10)+'</g>'+later(train(-554))+rect(0,131,820,9,metal)+rect(0,144,820,6,'#f6ca6f')+rep(50,i=>dot(i*17,160,3,'#e0b36a'));
 let colors=['#c96270','#4e839d','#9274b7'];
 for(let i=0;i<3;i++){
  const x=135+i*274;
  a+=stroke('M410 574V342H'+x+'V174',colors[i],6)+rect(x-61,185,122,40,colors[i],8,'#fff6da',2)+label(x,213,['B　夜韻','D　象牙','G　幻冠'][i],w,22);
  for(let y of [275,302])a+=rep(3,j=>lift(x-75+j*52,y,rect(0,0,47,22,metal,4)+rect(4,3,39,15,'#6092a6',3)));
 }
 a+=rect(0,389,230,14,'#70858b')+rect(596,389,224,14,'#70858b')+rep(6,i=>lift(236+i*67,367,rect(0,0,20,62,metal,6,'#657b80',2)+dot(10,48,5,'#45bd90')+rect(4,7,12,13,'#385357',2)));
 a+=rect(0,592,820,42,'#8a9d9f')+rep(5,i=>rect(287,593+i*9,244,5,metal))+entry(409,585)+green(250,574,27)+green(559,575,27);
 a+=plank(25,466,133,40)+cup(65,485)+cup(102,485)+rep(3,i=>lift(654+49*i,442,rect(0,0,45,69,'#798e94',4)+rect(6,25,33,26,'#1a323c',2)+rect(9,28,26,12,'#60b0bb',2)+rect(13,57,18,5,'#d8c789')));
 a+=later(floorMat('#10253c6a')+light(105,133,270,'ice')+light(411,394,293,'ice')+light(87,501,170,'sun')+light(744,480,160,'aqua'));
 return a+sign(91,426,'咖啡')+sign(726,535,'售票')+sign(534,394,'閘口')
}
function cellar(){
 let a=floorMat('#241e26')+grid(0,0,820,634,42,'#ffffff0e')+rect(43,37,737,462,'#77635b',125,'#514644',19)+rect(58,53,705,428,'#392c30',104,'#9c8975',6)+rect(332,430,160,204,'#392c30')+rect(352,480,120,154,'#7a6351')+rep(12,i=>rect(352,483+i*13,120,8,'#554845'))+entry(412,573);
 for(let r of [92,98,104])a+=stroke('M100 '+r+'H680','#2b2224',4);
 for(let i=0;i<8;i++)a+=rect(118+i*83,81,11,33,metal,1);
 a+=rect(228,120,365,154,'#291d23',44,'#965240',9)+rect(249,134,326,121,'#674339',40)+rect(271,147,282,85,'#2b1c20',23)+drinks(296,164,14)+drinks(296,190,14)+rep(6,i=>stool(266+i*57,306))+cup(330,252)+cup(501,252);
 for(let x of [143,678]){
  for(let y of [180,368]){
   a+=lift(x,y,rect(-59,-51,118,102,'#5a232d',27,'#b56c53',3)+rect(-47,-42,94,81,'#872a33',20)+rect(-37,-23,74,46,'#45201c',12)+dot(0,0,19,'#73462d')+bottle(4,0,'#8b4220'));
   a+=light(x,y,110,'fire')
  }
 }
 a+=dot(407,392,64,'#5f3230')+dot(407,392,59,'#301e26')+dot(407,392,48,'#582735')+rep(8,j=>g(407,392,stroke('M0 -44L0 -25','#b47656',2),j*45));
 a+=rect(723,228,28,85,'#54413e',5,'#957860',2)+rep(4,j=>rect(728,236+j*20,17,9,'#2c2828'))+light(409,215,293,'fire',210);
 a+=later(floorMat('#0d101d4d')+light(716,275,124,'rose')+rect(732,248,6,44,'#ffd094',2)+light(406,497,133,'fire'));
 return a+sign(410,118,'酒櫃')+sign(407,258,'吧檯')+sign(410,517,'階梯')+sign(143,277,'卡座')
}
function club(){
 let a=floorMat('#171726')+grid(0,0,820,634,34,'#c5b2e00f')+rect(26,29,768,558,'#272737',3,'#5c5267',10)+grid(36,42,740,531,62,'#b1aec811');
 a+=rect(342,550,136,84,'#373549')+entry(410,596);
 for(let [x,y,r,c,gl] of [[410,314,141,'#ee6ab7','rose'],[153,382,92,'#4cd1db','aqua'],[667,382,92,'#9b87ff','iris']]){
  a+=dot(x,y,r+7,'#151921')+dot(x,y,r,c)+dot(x,y,r-4,'#291f37')+dot(x,y,r-14,c)+dot(x,y,r-16,'#141c2e');
  a+=rep(4,i=>g(x,y,rep(9,j=>rect(-r*.65+j*r*.15,-r*.65,r*.11,r*.11,c+'66')),90*i));
  a+=light(x,y,r*1.34,gl)+rep(10,j=>g(x,y,dot(0,-r+7,3,c),j*36));
 }
 a+=rect(237,44,345,87,'#111729',7,'#806a9a',4)+rect(287,79,245,48,'#513358',9,'#ff81bf',2)+rep(2,i=>dot(327+166*i,103,17,'#171829')+dot(327+166*i,103,8,'#bf8ca6'))+rep(7,j=>rect(379+j*10,87,5,33,'#81aad6'));
 for(let x of [220,600])for(let y of [70,124])a+=rect(x-23,y-25,46,50,'#12131e',4)+dot(x,y,20,'#514f65')+dot(x,y,16,'#282335')+dot(x,y,7,'#111122');
 for(let x of [75,745])a+=lift(x,183,rect(-19,-117,38,219,'#16172a',5,'#977bd0',2)+rep(9,i=>bottle(0,-103+i*22,'#507ac5')))+rep(3,i=>stool(x===75?130:690,102+i*75));
 for(let x of [89,240,581,733])a+=rect(x-38,505,76,55,'#413a60',9,'#756696',2)+dot(x,531,23,'#1b1930')+bottle(x,530,'#d7748a');
 a+=later(path('M234 50L370 450L527 386Z M588 50L280 364L380 456Z','#ff80c52d')+light(406,131,234,'iris')+light(405,304,167,'rose'));
 return a+sign(408,149,'舞台')+sign(412,428,'主池')+sign(157,451,'左池')+sign(667,451,'右池')+sign(409,549,'入口')
}


const dockSeed=seed;
const $pic = (art, s0, own) => { seed = s0 || 41; const body = art(); return (own ? '' : '<defs>' + defs + '</defs>') + body; };
const $put = (id, views) => { $BOX[id] = { views, head: localHead }; };
 $put("A_Lumen_Loop", [{ art: () => $pic(loop), times: [{"at":490,"seats":[],"pass":[[54,268,2,"通勤客","往夜韻街區，剛好趕上這一班。"],[276,246,4,"上班族","走到一半，才發現忘了拿咖啡。"],[435,269,8,"學生","盯著往象牙高地的方向牌。"],[569,246,10,"旅客","換車前再確認一次天城的方向。"],[752,302,14,"旅客","靠在長椅邊等同行的朋友。"],[183,356,9,"站務員","引導人群通過閘口。"],[375,460,13,"上班族","把識別證塞回口袋，加快腳步。"],[600,502,7,"旅客","剛買完票，站在售票機旁等人。"],[178,502,12,"咖啡客","杯蓋沒扣緊，灑了兩滴在西裝袖口。"]]},{"at":1430,"seats":[],"pass":[[142,289,11,"夜班工人","往夜韻街區，還有一段路才到家。"],[475,330,3,"微醺的乘客","沿著地上的線找回正確的月台。"],[619,471,8,"站務員","正往售票機那頭走去。"]]}] }]);
 $put("B_Decibel_Ruins", [{ art: () => $pic(club), times: [{"at":15,"seats":[],"pass":[[408,102,7,"駐場 DJ","正在試第一首歌的低音。"],[151,361,2,"舞客","左邊的舞池還很空。"],[664,350,6,"舞客","在右池等朋友。"],[335,302,8,"熟客","挑了個能看見舞台的位置。"],[130,171,11,"吧檯客","點完飲料就回頭看入口。"]]},{"at":100,"seats":[[408,91]],"pass":[[233,248,14,"工作人員","替舞台留出一條通道。"],[420,228,10,"樂迷","一聽見前奏就認出了這首歌。"],[319,352,3,"舞客","順著鼓點往舞池中央靠。"],[516,347,12,"舞客","把外套交給同伴。"],[152,366,6,"舞客","在左池跟著節拍跳舞。"],[669,358,9,"舞客","在右池幫朋友留了位置。"],[694,163,8,"常客","端著飲料，站到比較安靜的角落。"]]}] }]);
 $put("B_B_Street_24", [{ art: () => $pic(street), times: [{"at":1160,"seats":[],"pass":[[129,136,8,"附近住戶","要了一碗麵，順便幫隔壁鄰居帶一份。"],[532,137,13,"超商店員","把熱飲補滿，準備交班。"],[692,314,2,"外送員","剛停好車，還在對餐點編號。"],[395,498,7,"吉他手","演出前到常坐的位置喝杯水。"],[642,478,12,"攤主","剛把今晚的第一鍋湯端上來。"]]},{"at":120,"seats":[[190,136]],"pass":[[281,330,4,"夜班店員","打著呵欠，手上還提著兩袋宵夜。"],[693,157,10,"下班的客人","買了杯冰咖啡，準備搭車回家。"],[196,500,3,"酒客","音樂剛停，還沒打算散。"],[664,483,6,"食客","坐在攤前，眼鏡被熱氣蒙住了。"]]}] }]);
 $put("E_Crimson_Cellar", [{ art: () => $pic(cellar), times: [{"at":20,"seats":[],"pass":[[267,307,7,"熟客","酒還沒喝，先把旁邊的位子留了下來。"],[493,305,8,"線人","手指沾著杯底的水，在桌面寫了兩個數字。"],[149,368,2,"送貨員","剛下工，趁沒人打擾喝一杯。"],[672,181,5,"樂手","把琴盒擱在身旁。"]]},{"at":150,"seats":[[321,306]],"pass":[[486,307,8,"線人","酒保一走開，才把話接下去。"],[646,280,11,"看門人","背後那扇暗門通往地下三十米的冥根層。"],[142,179,12,"客人","從這張卡座能看見整段樓梯。"]]}] }]);
 $put("E_Tin_Garage", [{ art: () => $pic(garage), times: [{"at":1000,"seats":[[252,300]],"pass":[[244,463,3,"車主","站在捲門邊，說起昨晚開過的那段路。"],[594,378,5,"送貨員","把零件箱放下，等人簽收。"],[731,428,9,"學徒","一面清點零件，一面偷看升降台上的車。"]]},{"at":130,"seats":[[622,166]],"pass":[[268,576,3,"夜班司機","看見捲門只開了一半，把敲門的手放下了。"]]}] }]);
 $put("F_Dock_Canteen", [{ art: () => $pic(dockArt, dockSeed, true), times: [{"at":240,"seats":[[532,153],[129,448]],"pass":[[152,220,4,"食堂大姐","把第一批熱早餐放在取餐口。"],[328,179,8,"碼頭工人","剛從夜班下來，趁早餐還熱坐一會兒。"],[498,506,3,"輪機技工","站在散單欄前，正在挑今天的活。"]]},{"at":450,"seats":[[448,295]],"pass":[[152,220,4,"食堂大姐","把第一批熱早餐放在取餐口。"],[328,179,8,"碼頭工人","早餐吃完了，還在跟對面的人聊天。"],[448,179,7,"機械師傅","剛換班，工具袋還背在肩上。"],[532,338,13,"接駁車司機","從窗邊看著停在外頭的船。"],[328,478,9,"船廠學徒","把今天的第一份散單攤在桌上。"],[130,448,2,"外帶客人","趁接駁車還沒到，來拿咖啡。"],[532,153,6,"夜班技工","這個窗邊位子剛空出來。"]]}] }]);
})();
