/* aurelia_void_sea.js — 開場（core/aurelia_gate.js）用的兩樣共用零件：
   VoidSea＝無邊際的空＋粒子波浪海（canvas 2D 自己投影，沒有相依）；VoidSfx＝開場的音效和背景聲。
   由實驗室 D:\Vproject\AURELIA_RUNNER_LAB 的 void-sea.js／void-sfx.js 搬來：
   多了 destroy()（拆掉監聽、停 rAF，開場收掉就放乾淨）、音檔改抓素材庫、開關寫 localStorage 走 AUI.lsSet。

   VoidSea 用法：const sea = VoidSea.mount(canvas, { horizon:.6, interactive:true, params:P, on:ev=>{} })
   - params 直接拿來用（不複製）：外面改 P.amp、P.sea… 下一格就照新的畫。換 P.space 之後要呼叫 sea.apply()。
   - interactive:false＝只當背景：不接點擊（漣漪、選座標），滑鼠視差照舊。
   - on(事件名)：'pick' 選定座標／'ripple' 點海面／'signal' 一道訊號出發，給外面配音效。
   - canvas 要鋪滿整個視窗（尺寸直接讀 innerWidth／innerHeight）。
   世界座標：x 左右、y 高度（海面 y≈0）、z 往前。鏡頭在 (cam.x, camH, cam.z) 朝 +z 看，不做俯仰旋轉，
   只用地平線位置 hy 代替；投影 sx=cx+(X-cam.x)*f/zc、sy=hy+(camH-Y)*f/zc。
   格點固定在世界座標上（Z=iz*d），鏡頭往前走時格點自己流過來，不會跳格。 */
(function () {
'use strict';
const win = window.parent || window;

const CAMH=2.4,ZFAR=72,AIRFAR=60;
const DENS={dots:.36,mesh:.62,code:.5};          /* 格距：網線太密會糊成一片，所以比點陣疏 */
/* 浪谷→浪頭六階。白底＝浪頭最深；黑底用加亮疊色，浪頭最亮 */
const PALS={white:['#b4cff4','#9cc0f0','#7dabeb','#5a92e2','#3b78d8','#2a62c2'],
            dark:['#16305e','#1f4690','#2f62c4','#4f8be0','#8db8f2','#dcebff']};
const GLYPH='0101010110100123456789ABCDEF';
const AIR_Y=[4.6,8.2],BOX={w:64,d:64};
const DEF={space:'white',sea:'dots',amp:55,speed:35,ghost:true,air:true,sig:true};
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const smooth=v=>{v=clamp(v,0,1);return v*v*(3-2*v)};
const wrap=(v,m)=>((v%m)+m)%m;
function hash(a,b){let n=Math.imul(a,374761393)+Math.imul(b,668265263);n=Math.imul(n^(n>>>13),1274126177);return((n^(n>>>16))>>>0)/4294967296}
const coord=(X,Z)=>(X>=0?'+':'')+X+' · '+Z;
const same=(a,ix,yi,iz)=>a&&a.ix===ix&&a.yi===yi&&a.iz===iz;

function mount(cv,opts){
  opts=opts||{};
  const W=cv.ownerDocument.defaultView||window;
  const HZ=opts.horizon||.6,interactive=opts.interactive!==false;
  const emit=opts.on||(()=>{});
  const P=opts.params||{};
  for(const k in DEF)if(!(k in P))P[k]=DEF[k];
  const ctx=cv.getContext('2d');
  const reduce=W.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let Wd=0,Hd=0,baseF=0,small=false,PAL=PALS.white,dark=false,mote=null;
  const cam={x:0,z:0,tx:0,hs:0,ths:0};
  const ripples=[],tracks=[],hits=[],MOTES=[],ptr={x:-999,y:-999,on:false};
  let phase='idle',diveT=0,diveLen=2.4,last=0,time=0,raf=0,running=false,nextSig=3,hover=null,pick=null,drift=1,dead=false;
  let thr=1;   /* 油門：1＝照常；0＝卡在原地；負的＝往回退。只有開場的「穿梭壞掉」那段會動它 */

  /* 幽靈粒子：位置存在一個跟著鏡頭捲動的盒子裡（超出就從另一邊繞回來），各自慢慢飄、亮度各自呼吸 */
  for(let i=0;i<170;i++)MOTES.push({x:Math.random()*BOX.w,y:.3+Math.random()*15,z:Math.random()*BOX.d,
    vx:(Math.random()-.5)*.5,vz:(Math.random()-.5)*.4,w:.25+Math.random()*.5,p:Math.random()*6.28,s:.5+Math.random()*1.4});

  function resize(){
    const dpr=Math.min(W.devicePixelRatio||1,2);
    Wd=W.innerWidth;Hd=W.innerHeight;small=Wd<760;
    cv.width=Math.round(Wd*dpr);cv.height=Math.round(Hd*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    baseF=Math.max(Wd,Hd)*.62;
  }
  function apply(){
    dark=P.space==='dark';PAL=PALS[P.space]||PALS.white;
    /* 幽靈粒子的貼圖：一顆中心實、邊緣散掉的光點，畫的時候只縮放不重算漸層 */
    mote=cv.ownerDocument.createElement('canvas');mote.width=mote.height=64;
    const g=mote.getContext('2d'),rg=g.createRadialGradient(32,32,0,32,32,32),c=dark?'200,224,255':'59,120,216';
    rg.addColorStop(0,'rgba('+c+',.9)');rg.addColorStop(.25,'rgba('+c+',.38)');rg.addColorStop(1,'rgba('+c+',0)');
    g.fillStyle=rg;g.fillRect(0,0,64,64);
  }
  function wave(x,z,t){
    let h=Math.sin(x*.55+t*.9)*.5+Math.sin(z*.42-t*1.1+x*.18)*.6+Math.sin((x+z)*.23+t*.6)*.4;
    for(let i=0;i<ripples.length;i++){
      const r=ripples[i],age=t-r.t0,dx=x-r.x,dz=z-r.z,k=Math.sqrt(dx*dx+dz*dz)-age*5;
      if(k>-6&&k<6)h+=Math.exp(-k*k*.35-age*.9)*Math.sin(k*2.2)*2.4;
    }
    return h;
  }

  /* 穿過的訊號：一條看不見的直線軌跡穿過空中那片座標十字，離軌跡近的十字照「軌跡走到它旁邊的時間」依序亮起再暗掉。
     軌跡本身不畫，只看得到沿路的十字回應。軌跡存世界座標，鏡頭往前走時它留在原地。 */
  function addTrack(a,b,c,R){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],L=Math.hypot(dx,dy,dz);
    tracks.push({x:a[0],y:a[1],z:a[2],vx:dx/L,vy:dy/L,vz:dz/L,L,c,R,t0:time});
  }
  function randomTrack(){
    const near=[cam.x+(Math.random()-.5)*36,3+Math.random()*7,cam.z+7+Math.random()*8],
          far=[cam.x+(Math.random()-.5)*64,3+Math.random()*7,cam.z+44+Math.random()*12];
    Math.random()<.5?addTrack(far,near,22,7):addTrack(near,far,22,7);
    emit('signal');
  }
  function lit(X,Y,Z){
    let m=0;
    for(let i=0;i<tracks.length;i++){
      const T=tracks[i],ax=X-T.x,ay=Y-T.y,az=Z-T.z,s=ax*T.vx+ay*T.vy+az*T.vz;   /* s＝這個點投到軌跡上的位置 */
      if(s<0||s>T.L)continue;
      const px=ax-s*T.vx,py=ay-s*T.vy,pz=az-s*T.vz,q=(px*px+py*py+pz*pz)/(T.R*T.R);
      if(q>=1)continue;
      const age=time-T.t0-s/T.c;if(age<0)continue;
      const v=(1-q)*Math.min(1,age*9)*Math.exp(-age*1.05);
      if(v>m)m=v;
    }
    return m;
  }

  /* 選座標：hits＝這一格畫面上點得到的十字（螢幕位置＋格點編號），滑鼠／手指離哪顆最近就是 hover，點下去變 pick。
     格點編號 (ix,yi,iz) 是世界座標上固定的，所以鏡頭怎麼動都認得同一顆。 */
  function hitAt(x,y){
    let best=null,bd=900;
    for(let i=0;i<hits.length;i+=7){
      const dx=hits[i]-x,dy=hits[i+1]-y,d=dx*dx+dy*dy;
      if(d<bd){bd=d;best={ix:hits[i+2],yi:hits[i+3],iz:hits[i+4],X:hits[i+5],Z:hits[i+6]}}
    }
    return best;
  }

  function drawGhost(f,camH,hy){
    const cx=Wd/2,n=small?90:MOTES.length;
    for(let i=0;i<n;i++){
      const m=MOTES[i],zc=3+wrap(m.z+m.vz*time-cam.z,BOX.d),k=f/zc;
      const X=wrap(m.x+m.vx*time-cam.x+BOX.w/2,BOX.w)-BOX.w/2;
      const sx=cx+X*k,sy=hy+(camH-m.y-Math.sin(time*m.w+m.p)*.7)*k;
      if(sx<-40||sx>Wd+40||sy<-40||sy>Hd+40)continue;
      const breath=Math.sin(time*m.w*.6+m.p*2);if(breath<=0)continue;
      const r=clamp(.11*k*m.s,1.6,24);
      /* 貼近鏡頭的放很大但壓淡，像失焦的光斑；太近和太遠都淡掉，進出盒子時才不會憑空跳出來 */
      ctx.globalAlpha=breath*breath*smooth((BOX.d-zc)/20)*smooth((zc-3)/5)*clamp(7/r,.22,1)*(dark?.9:.6);
      ctx.drawImage(mote,sx-r,sy-r,r*2,r*2);
    }
    ctx.globalAlpha=1;
  }

  function drawAir(f,camH,hy){
    const SX=7,SZ=9,far=AIRFAR,cx=Wd/2,hot=[],mark=[];
    hits.length=0;
    ctx.strokeStyle='#5a92e2';ctx.fillStyle=dark?'#8ea6cc':'#5d7396';ctx.lineWidth=1;
    ctx.font='10px ui-monospace,Consolas,monospace';ctx.textAlign='left';ctx.textBaseline='alphabetic';
    const iz0=Math.ceil((cam.z+4)/SZ),iz1=Math.floor((cam.z+far)/SZ),cix=Math.round(cam.x/SX);
    for(let iz=iz1;iz>=iz0;iz--){
      const Z=iz*SZ,zc=Z-cam.z,k=f/zc,fog=smooth((far-zc)/(far*.7))*smooth((zc-4)/6);
      if(fog<=.01)continue;
      const s=clamp(.1*k,2,8);
      ctx.globalAlpha=fog*.5;ctx.beginPath();
      const labels=[];
      for(let yi=0;yi<2;yi++){
        const Y=AIR_Y[yi],sy=hy-(Y-camH)*k;
        if(sy<-10)continue;
        for(let ix=cix-16;ix<=cix+16;ix++){
          if(!ix)continue;   /* 正中間那一欄不畫：會從標題和連線環後面穿過去，疊到字 */
          const X=ix*SX,sx=cx+(X-cam.x)*k;
          if(sx<-20||sx>Wd+20)continue;
          const isP=same(pick,ix,yi,iz),isH=!isP&&same(hover,ix,yi,iz);
          let I=tracks.length?lit(X,Y,Z)*fog:0;
          if(isP)I=Math.max(I,.72+.22*Math.sin(time*2.4));else if(isH)I=Math.max(I,.5);
          if(I>.02)hot.push(sx,sy,s,I);
          if(isP||isH)mark.push(sx,sy,s,X,Z,isP?1:0);
          if(!P.air)continue;
          if(fog>.2&&phase==='idle')hits.push(sx,sy,ix,yi,iz,X,Z);
          ctx.moveTo(sx-s,sy);ctx.lineTo(sx+s,sy);ctx.moveTo(sx,sy-s);ctx.lineTo(sx,sy+s);
          if(!isP&&!isH&&!small&&zc<34&&hash(ix*2+yi,iz)<.2)labels.push(sx+s+4,sy-4,X,Z);
        }
      }
      ctx.stroke();
      ctx.globalAlpha=fog*.55;
      for(let i=0;i<labels.length;i+=4)ctx.fillText(coord(labels[i+2],labels[i+3]),labels[i],labels[i+1]);
    }
    /* 被訊號點亮的十字最後畫：一團光暈＋加粗的十字。「空中座標」關掉時平常的十字不畫，亮的照樣出現 */
    ctx.strokeStyle=dark?'#eaf3ff':'#2a62c2';
    for(let i=0;i<hot.length;i+=4){
      const sx=hot[i],sy=hot[i+1],I=hot[i+3],s=hot[i+2]*(1+I*.6),g=hot[i+2]*(3+I*7);
      ctx.globalAlpha=Math.min(1,I*(dark?1.2:1));ctx.drawImage(mote,sx-g,sy-g,g*2,g*2);
      ctx.globalAlpha=Math.min(1,.25+I*1.4);ctx.lineWidth=1.8;ctx.beginPath();
      ctx.moveTo(sx-s,sy);ctx.lineTo(sx+s,sy);ctx.moveTo(sx,sy-s);ctx.lineTo(sx,sy+s);ctx.stroke();
    }
    /* 滑到的／選定的那顆：座標字一定顯示；選定的多一圈細環 */
    ctx.fillStyle=dark?'#eaf3ff':'#173462';ctx.font='11px ui-monospace,Consolas,monospace';ctx.lineWidth=1;
    for(let i=0;i<mark.length;i+=6){
      const sx=mark[i],sy=mark[i+1],s=mark[i+2];
      ctx.globalAlpha=.95;ctx.fillText(coord(mark[i+3],mark[i+4]),sx+s+10,sy-8);
      if(mark[i+5]){ctx.globalAlpha=.8;ctx.beginPath();ctx.arc(sx,sy,s*1.6+7,0,6.2832);ctx.stroke()}
    }
    ctx.globalAlpha=1;
  }

  function drawSea(f,camH,hy,A,streak){
    /* 直式手機視野窄、一排沒幾個點，格距縮小一點才不會近處空空的（總點數還是比桌機少） */
    const d=(DENS[P.sea]||DENS.dots)*(small?.8:1),cx=Wd/2,halfK=Wd/2/f,mode=P.sea;
    const zNear=camH*f/(Hd-hy+60);
    const iz0=Math.ceil((cam.z+zNear)/d),iz1=Math.floor((cam.z+ZFAR)/d);
    let prev=null;
    ctx.textAlign='center';ctx.textBaseline='middle';
    for(let iz=iz1;iz>=iz0;iz--){
      const Z=iz*d,zc=Z-cam.z;
      /* 遠處的格點在螢幕上擠成不到 1px，隔 2 格、4 格取一個就夠，海才鋪得到地平線又不拖慢 */
      const step=zc>46?4:zc>24?2:1;
      if(iz%step)continue;
      const k=f/zc,fog=smooth((ZFAR-zc)/(ZFAR*.8));
      if(fog<=.01){prev=null;continue}
      const ds=d*step,hw=zc*halfK+ds*2,ix0=Math.ceil((cam.x-hw)/ds)*step,ix1=Math.floor((cam.x+hw)/ds)*step,n=(ix1-ix0)/step+1;
      const r=clamp(.021*k,.6,4.2);
      const row=mode==='mesh'?{ix0,n,step,sx:new Float32Array(n),sy:new Float32Array(n)}:null;
      const glyph=mode==='code'&&zc<13&&streak<=0;   /* 再遠字會小到疊成一團，改回畫點 */
      if(glyph)ctx.font=Math.round(clamp(.17*k,8,22))+'px ui-monospace,Consolas,monospace';

      if(streak>0){   /* 衝刺時每一點往遠處拉成一條線 */
        const k2=f/(zc+streak*(1+zc*.12));
        ctx.globalAlpha=fog*.6;ctx.strokeStyle=PAL[3];ctx.lineWidth=Math.max(.8,r*.7);ctx.beginPath();
        for(let i=0;i<n;i++){
          const X=(ix0+i*step)*d,Y=wave(X,Z,time)*A,dx=X-cam.x;
          ctx.moveTo(cx+dx*k,hy+(camH-Y)*k);ctx.lineTo(cx+dx*k2,hy+(camH-Y)*k2);
        }
        ctx.stroke();continue;
      }

      ctx.globalAlpha=fog*(mode==='mesh'?.9:.95);
      for(let i=0;i<n;i++){
        const ix=ix0+i*step,X=ix*d,h=wave(X,Z,time),sx=cx+(X-cam.x)*k,sy=hy+(camH-h*A)*k;
        if(row){row.sx[i]=sx;row.sy[i]=sy}
        ctx.fillStyle=PAL[clamp(((h+1.5)/3*6)|0,0,5)];
        if(glyph){
          const flip=Math.floor(time*.8+hash(ix,iz)*9);
          ctx.fillText(GLYPH[(hash(ix+flip*31,iz)*GLYPH.length)|0],sx,sy);
        }else if(mode==='mesh'){
          const q=r*.75;ctx.fillRect(sx-q,sy-q,q*2,q*2);
        }else if(r<1.15){ctx.fillRect(sx-r,sy-r,r*2,r*2)}   /* 小到看不出方圓的才用方塊（快），再大就畫圓，不然中段會一格一格的 */
        else{ctx.beginPath();ctx.arc(sx,sy,r,0,6.2832);ctx.fill()}
      }
      if(row){
        ctx.strokeStyle=PAL[4];ctx.lineWidth=clamp(.011*k,.5,1.5);
        ctx.globalAlpha=fog*.5;ctx.beginPath();
        for(let i=0;i<n;i++){i?ctx.lineTo(row.sx[i],row.sy[i]):ctx.moveTo(row.sx[i],row.sy[i])}
        ctx.stroke();
        if(prev){   /* 跟上一排（比較遠那排）同一欄的點連起來＝直的格線。上一排取樣比較疏時，只連它有的那幾欄 */
          ctx.globalAlpha=fog*.34;ctx.beginPath();
          const ps=prev.step,a=Math.ceil(Math.max(ix0,prev.ix0)/ps)*ps,b=Math.min(ix1,prev.ix0+(prev.n-1)*ps);
          for(let ix=a;ix<=b;ix+=ps){const i=(ix-ix0)/step,j=(ix-prev.ix0)/ps;ctx.moveTo(row.sx[i],row.sy[i]);ctx.lineTo(prev.sx[j],prev.sy[j])}
          ctx.stroke();
        }
        prev=row;
      }
    }
    ctx.globalAlpha=1;
  }

  function frame(now){
    raf=W.requestAnimationFrame(frame);
    const dt=Math.min(.05,(now-last)/1000||0);last=now;time+=dt;
    let e=0;
    if(phase==='dive'){diveT+=dt*Math.max(0,thr);const u=clamp(diveT/diveLen,0,1);e=u*u*(3-2*u)}
    /* 選定座標後停止往前漂（不然那顆會慢慢飄到身後），取消選定再慢慢恢復 */
    drift+=((pick&&phase==='idle'?0:1)-drift)*Math.min(1,dt*2.5);
    const speed=((reduce?0:P.speed/100*4*drift)+e*e*80)*thr;
    cam.z+=speed*dt;
    if(pick&&phase==='idle'&&pick.Z-cam.z<6)pick=null;
    const lag=Math.min(1,dt*3);
    cam.x+=(cam.tx-cam.x)*lag;cam.hs+=(cam.ths-cam.hs)*lag;
    while(ripples.length&&time-ripples[0].t0>5)ripples.shift();
    while(tracks.length&&time-tracks[0].t0>tracks[0].L/tracks[0].c+5)tracks.shift();
    if(P.sig&&!reduce&&phase==='idle'&&time>nextSig){randomTrack();nextSig=time+5+Math.random()*6}
    const f=baseF*(1-.2*e),camH=CAMH-e*1,hy=Hd*HZ+cam.hs,A=P.amp/100*.7;
    ctx.clearRect(0,0,Wd,Hd);
    ctx.globalCompositeOperation=dark?'lighter':'source-over';
    if(P.air||tracks.length||pick)drawAir(f,camH,hy);else hits.length=0;
    drawSea(f,camH,hy,A,Math.max(0,Math.abs(speed)-8)*.035);
    if(P.ghost)drawGhost(f,camH,hy);
    if(interactive){
      const h=ptr.on&&phase==='idle'?hitAt(ptr.x,ptr.y):null;
      if(!h!==!hover)cv.classList.toggle('pick',!!h);
      hover=h;
    }
  }

  /* 監聽都記下來，destroy() 一次拆乾淨（開場收掉後不留東西在 window 上） */
  const offs=[];
  const on=(t,ev,fn)=>{t.addEventListener(ev,fn);offs.push(()=>t.removeEventListener(ev,fn))};
  on(W,'resize',resize);
  on(W,'pointermove',e=>{
    ptr.x=e.clientX;ptr.y=e.clientY;ptr.on=e.target===cv;
    if(phase!=='idle')return;
    cam.tx=(e.clientX/Wd-.5)*3;cam.ths=(e.clientY/Hd-.5)*-16;
  });
  if(interactive){
    on(cv,'pointerleave',()=>{ptr.on=false});
    on(cv,'pointerup',e=>{if(e.pointerType!=='mouse')ptr.on=false});   /* 觸控沒有「滑過」，手指離開就不算停在上面 */
    on(cv,'pointerdown',e=>{
      if(phase!=='idle')return;
      /* 點到空中的十字：選定／再點一次取消 */
      const h=hitAt(e.clientX,e.clientY);
      if(h){pick=same(pick,h.ix,h.yi,h.iz)?null:h;if(pick)emit('pick');return}
      /* 點海面：把螢幕位置換回海面上的世界座標，從那裡起一圈漣漪 */
      const hy=Hd*HZ+cam.hs,dy=e.clientY-hy;
      if(dy<8)return;
      const zc=CAMH*baseF/dy;if(zc>ZFAR)return;
      ripples.push({x:cam.x+(e.clientX-Wd/2)*zc/baseF,z:cam.z+zc,t0:time});
      if(ripples.length>5)ripples.shift();
      emit('ripple');
    });
  }
  on(cv.ownerDocument,'visibilitychange',()=>{   /* 分頁切走就停畫，回來再接著跑 */
    W.cancelAnimationFrame(raf);
    if(running&&!cv.ownerDocument.hidden){last=performance.now();raf=W.requestAnimationFrame(frame)}
  });

  const api={
    P,cam,apply,coord,reduce,
    get phase(){return phase},
    get pick(){return pick},
    start(){if(running||dead)return;running=true;resize();last=performance.now();raf=W.requestAnimationFrame(frame)},
    stop(){running=false;W.cancelAnimationFrame(raf);ctx.clearRect(0,0,Wd,Hd)},
    destroy(){if(dead)return;dead=true;api.stop();offs.splice(0).forEach(f=>f())},
    /* 貼著海面往前衝 sec 秒（加速、視野拉寬、鏡頭壓低）。衝完不會自己回來，要呼叫 reset() */
    dive(sec){phase='dive';diveT=0;diveLen=sec||2.4;thr=1},
    reset(){phase='idle';diveT=0;tracks.length=0;nextSig=time+3;pick=null;cam.tx=0;thr=1},
    /* 衝刺的油門（見 thr）：開場穿梭到一半壞掉時用來卡住、倒退、再猛衝 */
    throttle(v){thr=+v||0},
    /* 整張畫布（給開場的錯位條紋拿去切） */
    canvas:cv,
    signal(){if(phase==='idle')randomTrack()},
    /* 往前送一道訊號。沒選座標＝正前方往地平線，中線兩側的十字一路亮到底；
       有選＝朝那顆傳過去（延長到它後面），鏡頭左右也對過去 */
    signalAhead(){
      const a=[cam.x,6.4,cam.z+4];
      if(!pick){addTrack(a,[cam.x,6.4,cam.z+150],55,11);return}
      const b=[pick.X,AIR_Y[pick.yi],pick.Z],L=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]),u=(L+60)/L;
      addTrack(a,[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,a[2]+(b[2]-a[2])*u],55,8);
      cam.tx=pick.X;
    }
  };
  resize();apply();api.start();
  return api;
}

/* ================= VoidSfx：開場的音效 =================
   音檔在素材庫 void_gate_v1/<名字>.mp3（鎖 commit）。載不到＝安靜略過，不報錯、不擋流程。
   ambient 背景（循環）／ping 訊號穿過十字／pick 選定座標／connect 按連線／step 連線中每一句／dive 衝出去／
   arrive 全白後抵達／ripple 點海面／latch 行李箱扣子彈開／chime 箱蓋掀開和每樣東西浮出來／jump 小人跳進去／close 箱蓋蓋上。
   短音用 <audio>（每次複製一份播）。背景用 Web Audio 自己接循環：mp3 編碼會在檔頭檔尾各塞幾十毫秒空白，
   <audio loop> 每繞一圈會頓一下；這裡改成每一輪的尾巴跟下一輪的開頭交疊 XFADE 秒、一個淡出一個淡入，空白落在音量接近 0 的地方。 */
const VoidSfx=(()=>{
  const DIR='https://cdn.jsdelivr.net/gh/nancywang3641/sound-files@f6956249f6692b21d2fc82dcb998d700329f3f4e/void_gate_v1/';
  const KEY='aurVoidSfx_v1',XFADE=2.5;
  const VOL={ambient:.5,ping:.3,pick:.4,connect:.55,step:.3,dive:.6,arrive:.45,ripple:.35,
    latch:.5,chime:.28,jump:.45,close:.55};
  let on=true;try{on=localStorage.getItem(KEY)!=='0'}catch(e){}

  const pool={};
  function get(name){
    if(!pool[name]){
      const a=new Audio(DIR+name+'.mp3');a.preload='auto';a.crossOrigin='anonymous';
      a.addEventListener('error',()=>{a.dead=true});   /* 載不到：記下來，之後不再試 */
      pool[name]=a;
    }
    return pool[name];
  }
  const quiet=p=>{if(p&&p.catch)p.catch(()=>{})};      /* 瀏覽器還不准出聲時 play() 會拒絕，吞掉就好 */
  /* 每次播都複製一份，同一個音連按才會疊在一起而不是從頭重來。rate＝播放速度兼音高（1.5＝高五度） */
  function play(name,rate){
    if(!on)return;
    const src=get(name);if(src.dead)return;
    const a=src.cloneNode();a.volume=VOL[name]||.4;
    if(rate&&rate!==1){a.preservesPitch=a.mozPreservesPitch=a.webkitPreservesPitch=false;a.playbackRate=rate}
    quiet(a.play());
  }

  let ctx=null,master=null,buf=null,loading=false,dead=false,wanted=false,running=false,timer=0,stopTimer=0;
  const layers=[];
  function ensure(){
    if(ctx)return true;
    const AC=window.AudioContext||window.webkitAudioContext;if(!AC){dead=true;return false}
    ctx=new AC();master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination);
    ctx.onstatechange=()=>{if(ctx.state==='running')kick()};
    return true;
  }
  function load(){
    if(buf||loading||dead)return;
    loading=true;
    fetch(DIR+'ambient.mp3').then(r=>{if(!r.ok)throw 0;return r.arrayBuffer()})
      .then(b=>new Promise((ok,no)=>ctx.decodeAudioData(b,ok,no)))
      .then(b=>{buf=b;loading=false;kick()})
      .catch(()=>{loading=false;dead=true});
  }
  /* 疊上一輪：從 t 開始播整段，頭尾各淡 X 秒；快播完前一秒排下一輪，下一輪從這一輪開始淡出的那一刻起播 */
  function lay(t){
    if(!running)return;
    const d=buf.duration,X=Math.min(XFADE,d/4),s=ctx.createBufferSource(),g=ctx.createGain();
    s.buffer=buf;
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(1,t+X);
    g.gain.setValueAtTime(1,t+d-X);g.gain.linearRampToValueAtTime(0,t+d);
    s.connect(g);g.connect(master);s.start(t);s.stop(t+d+.05);
    layers.push(s);s.onended=()=>{const i=layers.indexOf(s);if(i>=0)layers.splice(i,1)};
    const next=t+d-X;
    /* 分頁在背景時計時器會被拖慢；晚到就從現在接，不補已經過去的時間 */
    timer=setTimeout(()=>lay(Math.max(next,ctx.currentTime)),Math.max(0,(next-ctx.currentTime-1)*1000));
  }
  function ramp(to,sec){
    const g=master.gain,now=ctx.currentTime;
    g.cancelScheduledValues(now);g.setValueAtTime(g.value,now);g.linearRampToValueAtTime(to,now+sec);
  }
  function halt(){
    running=false;clearTimeout(timer);
    layers.splice(0).forEach(s=>{try{s.stop()}catch(e){}});
  }
  /* 條件都齊了（要播、開著、檔解好了、瀏覽器准出聲）就開始；已經在播就只是把音量拉回來 */
  function kick(){
    if(!wanted||!on||!buf||!ctx||ctx.state!=='running')return;
    clearTimeout(stopTimer);
    if(!running){running=true;lay(ctx.currentTime+.05)}
    ramp(VOL.ambient,1.5);
  }
  function ambient(){
    wanted=true;if(!on||dead||!ensure())return;
    load();quiet(ctx.resume());kick();
  }
  /* 背景在 ms 內淡到沒有，然後整個停掉。中途又呼叫 ambient() 會把它救回來 */
  function fade(ms){
    wanted=false;if(!running)return;
    ramp(0,ms/1000);clearTimeout(stopTimer);stopTimer=setTimeout(halt,ms+80);
  }
  function set(v){
    on=!!v;
    const A=win.AUI||window.AUI;
    if(A&&A.lsSet)A.lsSet(KEY,on?'1':'0','開場音效開關');
    if(!on&&ctx){ramp(0,.15);clearTimeout(stopTimer);stopTimer=setTimeout(halt,200)}   /* 先很快淡掉再停，直接切斷會「啪」一聲 */
    if(on&&wanted)ambient();
  }
  /* 瀏覽器規定使用者點過頁面才能出聲：第一次點擊時把聲音系統叫醒，叫醒後 onstatechange 會接著開播 */
  window.addEventListener('pointerdown',()=>{if(on&&wanted&&ctx&&ctx.state!=='running')quiet(ctx.resume())},true);

  return{play,ambient,fade,set,get on(){return on},
    get state(){return{ctx:ctx?ctx.state:'none',loaded:!!buf,dead,running,layers:layers.length,gain:master?+master.gain.value.toFixed(3):0}}};
})();

const VoidSea={mount,coord};
win.VoidSea=VoidSea;window.VoidSea=VoidSea;
win.VoidSfx=VoidSfx;window.VoidSfx=VoidSfx;
})();
