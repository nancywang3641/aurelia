/* aurelia_dive_ice.js — 世界門 DIVE 的穿梭、等待、抵達（os_phone/os/os_worldgate.js 的 _diveFx 叫它）。
   由實驗室 D:\Vproject\AURELIA_RUNNER_LAB 的 dive-ice.js 原檔照搬，畫法在那邊改好再整支搬過來，不在這邊改。 */
/* dive-ice.js — 世界門 DIVE 換幕＋等待＋抵達。
   取 IceCube 偵測的過程：感測點先零星亮（搜尋）→ 沿路的光點依序亮起、各拉一條細線指向軌跡（線索）→
   軌跡本身一路往深處長出來（路被找到）→ 鏡頭騎在軌跡上方往前。
   開頭從 aimEl（地圖上選定的落點）或 aim／gate（大廳那扇門）開一個洞，舊畫面往洞裡放大＝穿過去。

   分三段：
     1. 進洞（約 0.8 秒）：舊畫面放大、洞撐滿，進到陣列裡。
     2. 巡航：hold:true 時一直騎在路上往前，陣列一排排回收到前面，等多久都演得下去。
        setProgress(0~1) 讓路的顏色從冷藍慢慢走向目的地的暖色。
     3. 抵達：呼叫 arrive() 才開始（hold:false 時進洞完自動接）：加速、暖光漲起、換成新世界、失焦落定。
   換幕刻意不做「暗→純白」的瞬間閃：漲光 0.32 秒、最亮約畫面平均亮度兩成多、用暖色不用白。

   介面相容 tmp/nova_ui_motion/worldgate-chapter-assets/dive.js 的 startDive：
     const ctl = startDive({canvas, outgoing, incoming, reveal, complete,
                            aimEl?, aim?, gate?, tint?, hold?, slow?, clock?})
     ctl()＝取消；ctl.arrive()＝載入好了、開始抵達；ctl.setProgress(p)＝等待中的進度。
   reveal() 在暖光最滿那一刻呼叫一次（換畫面），complete() 在整段結束時呼叫一次。
   slow＝時間放慢倍率、clock＝回傳目前毫秒的函式，兩個都只給測試用。

   效能：一張 canvas，只在演出期間跑 requestAnimationFrame，結束或取消時把畫布歸零釋放。
   感測點約 2800 顆，沒亮的畫小光點、亮的用預先畫好的 8 張光暈 drawImage，每格不新建陣列。 */
(()=>{
  const T={lock:300,push:520,arrive:520,settle:680,xf:260};   /* 毫秒：吸氣／洞撐滿／加速到換幕／落定／陣列淡出 */
  const LEAD=8.5,CONE=1.35,ZFAR=24;                   /* 候選光錐領先距離、張角係數、霧的盡頭 */
  const HEAD=13,RIDE=.55,HIT_AHEAD=1.8;               /* 路長到鏡頭前多遠／鏡頭在路上方多高／光點比路早亮多遠 */
  const V_MAX=.04,V_CRUISE=.011,V_END=.075;           /* 速度（單位／毫秒）：衝進洞／等待時巡航／抵達前衝刺 */
  const S=1.3,ROWS=26,ROW_DZ=S*.866,SPAN=ROWS*ROW_DZ; /* 六角格間距、排數、一排的深度、整片陣列的深度 */
  /* 訊號走的路：緩緩彎的一條線，任意深度都算得出來，所以巡航可以無限往前 */
  const pathX=s=>.75*Math.sin(s*.17+.4)+.25*Math.sin(s*.41+2);
  const pathY=s=>.45*Math.sin(s*.13+1.3);
  const ramp=(v,a,b)=>Math.max(0,Math.min(1,(v-a)/(b-a)));
  const ease=v=>v*v*(3-2*v);
  const clamp01=v=>Math.max(0,Math.min(1,v));

  /* 固定亂數：每次跑出同一片陣列，調參數時才比得出差別 */
  function rng(s){return()=>(s=s*16807%2147483647)/2147483647}

  /* 一排垂直串（六角格，單雙排錯開半格）；沿著路留一條走廊讓鏡頭穿過。
     離路最近的那顆當「路徑點」（線索），其他是沒被選上的候選，壓暗、只在背景零星閃。
     巡航時鏡頭身後的排會整排搬到最前面重建，所以排數固定、陣列無限。 */
  function buildRow(row,n,z,r){
    row.z=z;row.strings.length=0;row.best=null;
    const cx=pathX(z),cy=pathY(z);
    let bestD=1.35;
    for(let c=0;c<11;c++){
      const x=(c-5)*S+(n%2?S/2:0);
      if(Math.abs(x-cx)<.6)continue;
      const top=-3.3+r()*.5,doms=[];
      for(let k=0;k<11;k++){
        const y=top+k*.62,d=Math.hypot(x-cx,y-cy);
        const dom={x,y,z,d,
          hit:r()<.8,                                  /* 不是每顆都抓得到訊號，留空隙才像偵測 */
          jit:r()*.9,                                  /* 觸發時間的抖動，避免整排同時亮成一面牆 */
          q:Math.exp(-d/3.4)*(.55+.45*r())*.4,         /* 候選亮度：離路越遠越暗，整體壓低讓路跳出來 */
          t0:-1,col:0,path:false};
        if(d<bestD){bestD=d;row.best=dom}
        doms.push(dom);
      }
      row.strings.push({x,z,doms});
    }
    if(row.best){row.best.path=true;row.best.q=1}
    return row;
  }

  /* 8 張預先畫好的光暈，顏色從 tint.from 漸到 tint.to */
  function sprites(tint){
    const out=[];
    for(let i=0;i<8;i++){
      const k=i/7,c=tint.from.map((v,j)=>Math.round(v+(tint.to[j]-v)*k));
      const cv=document.createElement('canvas');cv.width=cv.height=64;
      const g=cv.getContext('2d'),gr=g.createRadialGradient(32,32,0,32,32,32);
      gr.addColorStop(0,'rgba(255,255,255,1)');
      gr.addColorStop(.18,`rgba(${c},.95)`);
      gr.addColorStop(.45,`rgba(${c},.28)`);
      gr.addColorStop(1,`rgba(${c},0)`);
      g.fillStyle=gr;g.fillRect(0,0,64,64);
      out.push({cv,rgb:c.join(',')});
    }
    return out;
  }

  /* 亮度隨時間：40ms 衝上去，之後慢慢退，留一點餘光 */
  function glow(age){
    if(age<0)return 0;
    if(age<40)return age/40;
    return .18+.82*Math.exp(-(age-40)/360);
  }

  function startDive(o){
    const {canvas,outgoing,incoming,reveal,complete}=o;
    const slow=o.slow||1,hold=!!o.hold;
    const tint=o.tint||{from:[126,200,255],to:[255,200,128]};
    let progress=0;

    /* 系統要求減少動態：不演，直接換（hold 時等 arrive 才換） */
    if(matchMedia('(prefers-reduced-motion: reduce)').matches||o.reduce){
      let fired=false;
      const go=()=>{if(fired)return;fired=true;reveal();complete()};
      if(!hold)go();
      const ctl=()=>{fired=true};ctl.arrive=go;ctl.setProgress=()=>{};
      return ctl;
    }

    canvas.hidden=false;
    const box=canvas.getBoundingClientRect(),W=box.width,H=box.height;
    const dpr=Math.min(devicePixelRatio||1,1.5);
    canvas.width=Math.ceil(W*dpr);canvas.height=Math.ceil(H*dpr);
    const ctx=canvas.getContext('2d');ctx.scale(dpr,dpr);

    /* 對準哪裡：給 aimEl 就量它的中心和大小；不然用 aim／gate 的比例 */
    let aimR=o.aim||{x:.5,y:.45},gatePx=0;
    if(o.aimEl){
      const r=o.aimEl.getBoundingClientRect();
      aimR={x:(r.left+r.width/2-box.left)/W,y:(r.top+r.height/2-box.top)/H};
      gatePx=Math.min(r.width,r.height)*.5;           /* 用短邊：按鈕常常連著文字標籤，長邊會太大 */
    }
    const ax=W*aimR.x,ay=H*aimR.y,f=Math.max(W,H)*.62;
    const gateR=gatePx||(o.gate||.19)*H;
    /* 洞要撐到蓋住離中心最遠的那個角：落點偏在角落時，用對角線一半會蓋不滿 */
    const far=Math.max(Math.hypot(ax,ay),Math.hypot(W-ax,ay),Math.hypot(ax,H-ay),Math.hypot(W-ax,H-ay));

    const rr=rng(9),rows=[];
    for(let n=0;n<ROWS;n++)rows.push(buildRow({strings:[]},n,1.4+n*ROW_DZ,rr));
    let nextN=ROWS;
    const spr=sprites(tint);
    const bg=ctx.createRadialGradient(ax,ay,0,ax,ay,Math.hypot(W,H)*.7);
    bg.addColorStop(0,'#0d2342');bg.addColorStop(.5,'#06122a');bg.addColorStop(1,'#01040b');

    /* 尾聲的餘光粒子：換幕那一刻從中心散出去，顏色用目的地那端 */
    const mr=rng(31),motes=Array.from({length:26},()=>{const a=mr()*Math.PI*2,v=.3+mr()*.9;
      return{vx:Math.cos(a)*v,vy:Math.sin(a)*v*.7,s:3+mr()*7,life:420+mr()*420}});

    /* 舊畫面：先退半步（吸氣），再朝洞心越衝越快地放大。舊畫面的變形每一格跟畫布同步算，
       不用 WAAPI，兩邊才不會差一格。 */
    const ob=outgoing.getBoundingClientRect();
    outgoing.style.transformOrigin=`${ax-(ob.left-box.left)}px ${ay-(ob.top-box.top)}px`;
    function outScale(t){
      if(t<T.lock)return 1-.035*ease(t/T.lock);
      return .965+6*Math.pow(ramp(t,T.lock,T.lock+T.push),2.4);
    }

    /* 時間軸上會變的點：arriveAt 在 arrive() 被呼叫時才決定 */
    const entered=T.lock+T.push;
    let arriveAt=hold?Infinity:entered,impact=Infinity,end=Infinity;
    let raf=0,start=0,tPrev=0,camZ=-1.2,camPrev=-1.2,changed=false,done=false,warmAtArrive=.7;
    const anims=[];

    /* 鏡頭速度：衝進洞時加速到 V_MAX；hold 時再慢慢降到巡航；arrive 之後衝到 V_END */
    function baseSpeed(t){
      if(t<T.lock)return 0;
      if(t<entered)return V_MAX*ease(ramp(t,T.lock,entered));
      if(!hold)return V_MAX;
      return V_MAX+(V_CRUISE-V_MAX)*ease(ramp(t,entered,entered+700));
    }
    function speed(t){
      const b=baseSpeed(Math.min(t,arriveAt));
      return t<arriveAt?b:b+(V_END-b)*ease(ramp(t,arriveAt,arriveAt+T.arrive));
    }
    /* 路的「暖度」0～1：等待時跟著進度走，抵達時補滿 */
    function warmth(t){
      const w=hold?.08+.62*progress:.7*ramp(t,T.lock,entered);
      if(t<arriveAt)return w;
      return warmAtArrive+(1-warmAtArrive)*ease(ramp(t,arriveAt,arriveAt+T.arrive));
    }
    const colOf=w=>Math.round(clamp01(w)*7);

    function frame(now){
      if(done)return;
      if(!start)start=now;
      /* o.clock：測試用，回傳「演出進行到第幾毫秒」，可以停在任一瞬間檢查；正式使用不傳 */
      const t=o.clock?o.clock():(now-start)/slow;
      const dt=Math.max(0,Math.min(50,t-tPrev));tPrev=t;
      camPrev=camZ;
      camZ=t<T.lock?-1.2-.5*ease(t/T.lock):camZ+speed(t)*dt;
      if(t>=T.lock&&camPrev>camZ)camPrev=camZ;
      const camX=pathX(camZ),camY=pathY(camZ)-RIDE;       /* 鏡頭在路的正上方一點：路像跑道從畫面下方往遠處伸 */
      /* 路被「找到」到哪裡：吸氣時就開始從洞裡往深處串，之後一直領先鏡頭 HEAD 遠 */
      const headZ=camZ+HEAD*ease(ramp(t,140,T.lock+420));
      const lead=LEAD*ease(ramp(t,0,T.lock+120));
      const warm=warmth(t);

      /* 鏡頭身後的排搬到最前面重建：陣列永遠鋪在前方 */
      while(rows[0].z<camZ-.6){
        const row=rows.shift();
        buildRow(row,nextN,rows[rows.length-1].z+ROW_DZ,rr);nextN++;
        rows.push(row);
      }

      ctx.setTransform(dpr,0,0,dpr,0,0);
      ctx.clearRect(0,0,W,H);

      const k=ramp(t,T.lock,entered),sc=outScale(t);
      /* 洞：起點是門框或落點的大小，跟著舊畫面放大；起點很小時靠後半段自己撐開到滿版 */
      const portal=Math.max(gateR*sc,far*1.08*Math.pow(k,2.2));
      if(!outgoing.hidden&&t<=entered+40){
        outgoing.style.transform=`scale(${sc})`;
        outgoing.style.filter=k>0?`blur(${(7*k*k).toFixed(2)}px)`:'';
        outgoing.style.opacity=String(1-ramp(t,T.lock+T.push*.5,T.lock+T.push*.85));
      }
      const clipped=portal<far;

      if(t<impact+T.xf){
        if(clipped){ctx.save();ctx.beginPath();ctx.arc(ax,ay,portal,0,Math.PI*2);ctx.clip()}
        /* 冰下的深色底：洞裡先暗下來，像被打開 */
        ctx.globalAlpha=ease(ramp(t,0,200));
        ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
        ctx.globalAlpha=1;

        /* 跟著路彎的方向側傾，飛起來才有身體感 */
        const bank=-.07*(pathX(camZ+3)-camX)+.02*Math.sin(Math.min(1,t/1600)*Math.PI);
        ctx.translate(ax,ay);ctx.rotate(bank);ctx.translate(-ax,-ay);

        const proj=(x,y,dz)=>[ax+(x-camX)*f/dz,ay+(y-camY)*f/dz];
        ctx.globalCompositeOperation='lighter';
        for(const row of rows){
          const dz=row.z-camZ;
          if(dz<.25||dz>ZFAR)continue;
          const fog=Math.min(1,dz/.9)*(1-ramp(dz,ZFAR*.55,ZFAR));
          for(const s of row.strings){
            let peak=0,peakCol=0,yTop=1e9,yBot=-1e9;
            for(const d of s.doms){
              let I;
              if(d.path){
                /* 路徑點：比路的前端早一步亮起來（先有線索、才有路），之後一直留著亮 */
                if(d.t0<0&&d.z<=headZ+HIT_AHEAD){d.t0=t;d.col=colOf(warm+.25*clamp01(dz/HEAD))}
                I=d.t0<0?0:Math.max(.55,glow(t-d.t0));
              }else{
                /* 候選：光錐掃過時零星閃一下就退，離路近的先閃 */
                if(d.t0<0&&d.hit&&lead>0&&camZ>=d.z-lead+d.d*CONE+d.jit){d.t0=t;d.col=colOf(warm)}
                I=d.t0<0?0:glow(t-d.t0)*d.q;
              }
              const [sx,sy]=proj(d.x,d.y,dz);
              if(sy<yTop)yTop=sy;if(sy>yBot)yBot=sy;
              if(I<.02){
                /* 還沒亮的：暗暗的小珠子。要看得到，被點亮的那一下才讀得出「是它亮了」 */
                const sz=Math.max(2,f/dz*.05);
                ctx.globalAlpha=.32*fog*ease(ramp(t,0,180));
                ctx.drawImage(spr[0].cv,sx-sz/2,sy-sz/2,sz,sz);
                continue;
              }
              if(I>peak){peak=I;peakCol=d.col}
              const sz=Math.max(5,f/dz*(.11+.2*I));
              ctx.globalAlpha=Math.min(1,I*1.25)*fog;
              ctx.drawImage(spr[d.col].cv,sx-sz/2,sy-sz/2,sz,sz);
              /* 擦身而過的亮點拉成光痕：畫上一格到這一格的位置 */
              if(dz<5){
                const pdz=row.z-camPrev;
                if(pdz>dz+.01){
                  const [px,py]=proj(d.x,d.y,pdz);
                  ctx.strokeStyle=`rgba(${spr[d.col].rgb},${.55*I*fog})`;
                  ctx.lineWidth=Math.max(1,sz*.12);
                  ctx.beginPath();ctx.moveTo(px,py);ctx.lineTo(sx,sy);ctx.stroke();
                }
              }
            }
            /* 串上有點亮的才把整條串描出來：光沿著串爬，平常看不到線 */
            if(peak>.05){
              const [sx]=proj(s.x,0,dz);
              ctx.globalAlpha=.22*peak*fog;
              ctx.strokeStyle=`rgb(${spr[peakCol].rgb})`;ctx.lineWidth=1;
              ctx.beginPath();ctx.moveTo(sx,yTop);ctx.lineTo(sx,yBot);ctx.stroke();
            }
          }
        }

        /* 從光點找出路：
           1. 每顆路徑點亮起後，拉一條細線指向它旁邊那段路（線索指向路）；
           2. 路本身是一條平滑的光，從鏡頭腳下一路長到 headZ，前端是訊號本體。 */
        const NEAR=.35;
        ctx.lineCap='round';ctx.lineJoin='round';
        for(const row of rows){
          const d=row.best;
          if(!d||d.t0<0)continue;
          const dz=d.z-camZ;if(dz<NEAR||dz>ZFAR)continue;
          /* 鏡頭快經過時先收掉：太近的線一投影會整條橫過畫面 */
          const grow=ease(ramp(t-d.t0,0,160)),fade=(1-ramp(dz,ZFAR*.55,ZFAR))*ramp(dz,1.2,3);
          const px=pathX(d.z),py=pathY(d.z);
          const [x1,y1]=proj(d.x,d.y,dz),[x2,y2]=proj(d.x+(px-d.x)*grow,d.y+(py-d.y)*grow,dz);
          ctx.globalAlpha=.55*fade;ctx.strokeStyle=`rgb(${spr[d.col].rgb})`;
          ctx.lineWidth=Math.max(.8,Math.min(3,f/dz*.006));
          ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
        }
        const from=camZ+NEAR,to=Math.min(headZ,camZ+ZFAR);
        if(to>from){
          /* 近處取樣密、遠處取樣疏：近處彎得明顯，遠處只剩一條細線 */
          const pts=[];
          for(let s=from;s<to;s+=Math.max(.12,(s-camZ)*.12))pts.push(s);
          pts.push(to);
          const xy=pts.map(s=>proj(pathX(s),pathY(s),s-camZ));
          /* 寬度跟著距離變：分成幾段，每段一筆畫完（每小段各畫一筆，半透明的圓頭會疊成一顆顆串珠） */
          const BAND=[[0,1.5],[1.5,4],[4,9],[9,ZFAR]];
          for(const [n0,n1] of BAND){
            const idx=[];pts.forEach((s,i)=>{const dz=s-camZ;if(dz>=n0&&dz<=n1)idx.push(i)});
            if(idx[0]>0)idx.unshift(idx[0]-1);                   /* 跟前一段接上，不留縫 */
            if(idx.length<2)continue;
            const mid=Math.max(.4,((n0+Math.min(n1,to-camZ))/2)),w=Math.max(1.5,Math.min(12,f/mid*.04));
            const fade=1-ramp(mid,ZFAR*.55,ZFAR);
            const a=xy[idx[0]],b=xy[idx[idx.length-1]],g=ctx.createLinearGradient(a[0],a[1],b[0],b[1]);
            g.addColorStop(0,`rgb(${spr[colOf(warm+.25*clamp01((pts[idx[0]]-camZ)/HEAD))].rgb})`);
            g.addColorStop(1,`rgb(${spr[colOf(warm+.25*clamp01((pts[idx[idx.length-1]]-camZ)/HEAD))].rgb})`);
            ctx.strokeStyle=g;
            for(const [lw,al] of [[w,.14],[Math.max(1,w*.18),.85]]){   /* 外層寬光暈＋中間細亮芯 */
              ctx.globalAlpha=al*fade;ctx.lineWidth=lw;
              ctx.beginPath();ctx.moveTo(xy[idx[0]][0],xy[idx[0]][1]);
              for(const i of idx)ctx.lineTo(xy[i][0],xy[i][1]);
              ctx.stroke();
            }
          }
          /* 前端：路正在往前長的那個點 */
          const dz=to-camZ,[hx,hy]=proj(pathX(to),pathY(to),dz),rad=Math.max(12,Math.min(80,f/dz*.4));
          ctx.globalAlpha=.95;
          ctx.drawImage(spr[colOf(warm+.25)].cv,hx-rad,hy-rad,rad*2,rad*2);
        }
        ctx.globalCompositeOperation='source-over';
        ctx.setTransform(dpr,0,0,dpr,0,0);
        if(clipped){
          /* 洞裡靠邊壓暗一圈：看起來是往裡面深下去的洞，不是一片貼上去的圓 */
          const v=ctx.createRadialGradient(ax,ay,portal*.35,ax,ay,portal);
          v.addColorStop(0,'rgba(1,4,11,0)');v.addColorStop(1,'rgba(1,4,11,.75)');
          ctx.fillStyle=v;ctx.fillRect(ax-portal,ay-portal,portal*2,portal*2);
          ctx.restore();
          /* 洞口那一圈的光：越撐越淡，撐滿畫面時剛好消失 */
          const rimA=ease(ramp(t,0,220))*(1-k);
          if(rimA>0){
            ctx.globalCompositeOperation='lighter';
            for(const [w,a] of [[10,.10],[4,.22],[1.5,.7]]){
              ctx.strokeStyle=`rgba(${spr[0].rgb},${a*rimA})`;ctx.lineWidth=w;
              ctx.beginPath();ctx.arc(ax,ay,portal,0,Math.PI*2);ctx.stroke();
            }
            ctx.globalCompositeOperation='source-over';
          }
        }
        /* 新世界已經在畫布底下了：把冰下陣列按比例擦掉，露出底下的新畫面 */
        if(t>impact){
          ctx.globalCompositeOperation='destination-out';
          ctx.globalAlpha=ease(ramp(t,impact,impact+T.xf));
          ctx.fillStyle='#000';ctx.fillRect(0,0,W,H);
          ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
        }
      }

      /* 抵達：自動（hold:false）在進洞完接上；hold 時等 arrive() */
      if(t>=arriveAt&&impact===Infinity){impact=arriveAt+T.arrive;end=impact+T.settle}
      /* 換幕：一片暖光從中心漲滿畫面，最滿那一刻換成新世界，再慢慢退開。
         不做「暗→純白」的瞬間閃：暗處整片在 0.1 秒內變白很刺眼，對光敏感的人也不友善。 */
      const FLASH_UP=320,FLASH_DOWN=600,FLASH_PEAK=.62;
      if(impact!==Infinity){
        const up=ease(ramp(t,impact-FLASH_UP,impact)),downA=1-ease(ramp(t,impact,impact+FLASH_DOWN));
        const flash=(t<impact?up:downA)*FLASH_PEAK;
        if(flash>0){
          const c=tint.to,rad=Math.hypot(W,H)*(.3+.85*up);
          const g=ctx.createRadialGradient(ax,ay,0,ax,ay,rad);
          g.addColorStop(0,`rgba(255,236,206,${flash})`);
          g.addColorStop(.5,`rgba(${c},${flash*.8})`);
          g.addColorStop(1,`rgba(${c},${flash*.5})`);
          ctx.globalAlpha=1;ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
        }
        if(t>=impact&&!changed){
          changed=true;
          for(const p of ['transform','filter','opacity','transformOrigin'])outgoing.style[p]='';
          reveal();
          anims.push(incoming.animate([
            {transform:'scale(1.12)',filter:'blur(8px)'},
            {transform:'scale(1)',filter:'blur(0px)'}
          ],{duration:(T.settle+200)*slow,easing:'cubic-bezier(.16,1,.3,1)'}));
        }
        /* 餘光：落進新世界後還在飄的幾點，收掉時剛好融進畫面裡的灰塵 */
        if(t>impact){
          const a=t-impact;
          ctx.globalCompositeOperation='lighter';
          for(const m of motes){
            if(a>m.life)continue;
            const kk=a/m.life,dist=1-Math.pow(1-kk,2);
            ctx.globalAlpha=(1-kk)*.8;
            ctx.drawImage(spr[7].cv,ax+m.vx*W*.5*dist-m.s,ay+m.vy*H*.5*dist-m.s,m.s*2,m.s*2);
          }
          ctx.globalCompositeOperation='source-over';
        }
      }
      ctx.globalAlpha=1;
      if(t>=end){finish();return}
      raf=requestAnimationFrame(frame);
    }

    function release(){
      cancelAnimationFrame(raf);
      canvas.hidden=true;canvas.width=canvas.height=0;
      for(const p of ['transform','filter','opacity','transformOrigin'])outgoing.style[p]='';
    }
    function finish(){if(done)return;done=true;release();anims.forEach(a=>a.cancel());complete()}
    raf=requestAnimationFrame(frame);

    const ctl=()=>{if(done)return;done=true;release();anims.forEach(a=>a.cancel())};
    /* 載入好了：從現在開始抵達。還沒進完洞就呼叫的話，等進完洞再接，不會半路硬切 */
    ctl.arrive=()=>{if(arriveAt===Infinity){warmAtArrive=.08+.62*progress;arriveAt=Math.max(tPrev,entered)}};
    ctl.setProgress=p=>{progress=clamp01(+p||0)};
    return ctl;
  }

  window.DiveIce={startDive,T};
})();
