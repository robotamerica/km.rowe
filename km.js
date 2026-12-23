const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const root=document.documentElement,still=matchMedia("(prefers-reduced-motion: reduce)");
const store={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v)}catch{}}};

const MODES={"alt-mode":"blue","crt-mode":"green","epaper-mode":"paper"},names=Object.keys(MODES);
const SCALE=[0,3,5,7,10,12,15,17,19,22,24];
const VOICE={"alt-mode":["triangle",.34],"crt-mode":["square",.12],"epaper-mode":["sine",.42]};
const ear={
  ctx:null,out:null,click:null,
  get on(){return store.get("hush")!=="yes"},
  start(){
    const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
    if(navigator.audioSession)navigator.audioSession.type="playback";
    const c=this.ctx=new AC(),squash=c.createDynamicsCompressor();
    this.out=c.createGain();this.out.gain.value=.9;this.out.connect(squash).connect(c.destination);
    const n=c.sampleRate*.05,b=this.grit=c.createBuffer(1,n,c.sampleRate),d=b.getChannelData(0);
    for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*(1-i/n)**3;
    fetch("/assets/click.wav").then(r=>r.arrayBuffer()).then(a=>c.decodeAudioData(a)).then(b=>this.click=b).catch(()=>{});
  },
  play(make){
    if(!this.on)return;
    if(!this.ctx)this.start();
    const c=this.ctx;if(!c)return;
    if(c.state==="running")make(c.currentTime+.01);
    else c.resume().then(()=>make(c.currentTime+.03)).catch(()=>{});
  },
  buzz(buffer,at,gain,rate=1,hz){
    const c=this.ctx,n=c.createBufferSource(),g=c.createGain();
    n.buffer=buffer;n.playbackRate.value=rate;g.gain.value=gain;
    if(hz){const f=c.createBiquadFilter();f.type="bandpass";f.frequency.value=hz;f.Q.value=5;n.connect(f).connect(g)}else n.connect(g);
    g.connect(this.out);n.start(at);
  },
  note(step,at,len=.5,soft=1){
    const c=this.ctx,o=c.createOscillator(),g=c.createGain(),[type,vol]=VOICE[root.dataset.mode]||VOICE["alt-mode"];
    o.type=type;o.frequency.value=196*2**(SCALE[Math.max(0,Math.min(SCALE.length-1,step))]/12);
    g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(vol*soft,at+.008);g.gain.exponentialRampToValueAtTime(.0008,at+len);
    o.connect(g).connect(this.out);o.start(at);o.stop(at+len+.02);
  },
  tap(at){this.click?this.buzz(this.click,at,2.2):this.buzz(this.grit,at,.9,1,1800)}
};
const tick=()=>ear.play(t=>ear.tap(t));
const hum=i=>{if(ear.ctx?.state==="running")ear.play(t=>ear.note(i,t,.35,.45))};
const scatter=()=>ear.play(t=>{ear.tap(t);for(let i=0;i<22;i++)ear.buzz(ear.grit,t+.03+(i/22)**1.6*.7,.9*(1-i/26),1,700+Math.random()*3200)});
const leafSound=part=>ear.play(t=>{ear.tap(t);ear.note(Math.round(part*(SCALE.length-1)),t+.03,.6,.8)});
const whole=()=>ear.play(t=>[0,2,4,5,7,10].forEach((n,i)=>ear.note(n,t+i*.09,1.6,.7)));
const nextMode=()=>names[(names.indexOf(root.dataset.mode)+1)%names.length];

const BITS=[[0,0],[0,1],[0,2],[1,0],[1,1],[1,2],[0,3],[1,3]];
const HEART=[[0,1],[1,0],[1,1],[1,2],[2,1],[2,2],[2,3],[3,0],[3,1],[3,2],[4,1]];

function dots(text){
  const out=[];let seed=7;
  text.split("\n").forEach((line,row)=>{
    let col=0;
    for(const ch of line){
      const c=ch.codePointAt(0)-0x2800;
      if(c>0&&c<256)BITS.forEach(([x,y],b)=>{if(c>>b&1)out.push([col*2+x,row*4+y])});
      if(ch==="🤍"){HEART.forEach(([x,y])=>out.push([col*2+x,row*4+y]));col++}
      col++;
    }
  });
  const xs=out.map(p=>p[0]),ys=out.map(p=>p[1]);
  const x0=Math.min(...xs),y0=Math.min(...ys),w=Math.max(...xs)-x0+1,h=Math.max(...ys)-y0+1;
  for(let i=out.length-1;i>0;i--){
    seed=seed*16807%2147483647;
    const j=seed%(i+1);[out[i],out[j]]=[out[j],out[i]];
  }
  return{w,h,at:out.map(([x,y])=>[x-x0-w/2+.5,y-y0-h/2+.5])};
}

class Field{
  constructor(canvas,stage){
    Object.assign(this,{canvas,stage,ctx:canvas.getContext("2d"),bits:[],art:null,part:1,mouse:null,raf:0,t:0});
    new ResizeObserver(()=>this.size()).observe(canvas);
    new ResizeObserver(()=>this.size()).observe(stage);
    addEventListener("pointermove",e=>{const r=canvas.getBoundingClientRect();this.mouse=[e.clientX-r.left,e.clientY-r.top];this.run()},{passive:true});
    document.addEventListener("pointerleave",()=>this.mouse=null);
    document.addEventListener("visibilitychange",()=>this.run());
    this.size();
  }
  size(){
    const r=this.canvas.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2);
    this.w=r.width;this.h=r.height;this.canvas.width=r.width*d;this.canvas.height=r.height*d;
    this.ctx.setTransform(d,0,0,d,0,0);this.place();
  }
  place(){
    if(!this.art)return;
    const c=this.canvas.getBoundingClientRect(),s=this.stage.getBoundingClientRect();
    this.unit=Math.min(s.width/this.art.w,s.height/this.art.h,9);
    this.cx=s.left-c.left+s.width/2;this.cy=s.top-c.top+s.height/2;this.run();
  }
  show(art,part=1){
    this.art=art;this.part=part;
    while(this.bits.length<art.at.length){
      const hx=Math.random(),hy=Math.random();
      this.bits.push({hx,hy,x:hx*this.w,y:hy*this.h,vx:0,vy:0,p:Math.random()*6.3});
    }
    this.place();
  }
  gather(part){this.part=part;this.run()}
  burst(){
    if(still.matches)return;
    for(const b of this.bits){
      const a=Math.atan2(b.y-this.cy,b.x-this.cx)+Math.random()-.5,f=8+Math.random()*26;
      b.vx+=Math.cos(a)*f;b.vy+=Math.sin(a)*f;
    }
    this.run();
  }
  run(){if(!this.raf&&!document.hidden)this.raf=requestAnimationFrame(()=>{this.raf=0;this.step()})}
  step(){
    const{bits,art,ctx,mouse,unit}=this;if(!art)return;
    const held=Math.round(art.at.length*this.part),calm=still.matches,loose=[],set=[];this.t+=.006;
    bits.forEach((b,i)=>{
      const on=i<held;let tx,ty,k;
      if(on){tx=this.cx+art.at[i][0]*unit;ty=this.cy+art.at[i][1]*unit;k=.035}
      else{tx=b.hx*this.w+Math.sin(this.t+b.p)*14;ty=b.hy*this.h+Math.cos(this.t*.8+b.p)*14;k=.004}
      if(calm){b.x=tx;b.y=ty}
      else{
        if(mouse&&on){
          const dx=b.x-mouse[0],dy=b.y-mouse[1],q=dx*dx+dy*dy;
          if(q<4900&&q>.01){const f=(1-Math.sqrt(q)/70)*2.2/Math.sqrt(q);b.vx+=dx*f;b.vy+=dy*f}
        }
        b.vx=(b.vx+(tx-b.x)*k)*.84;b.vy=(b.vy+(ty-b.y)*k)*.84;b.x+=b.vx;b.y+=b.vy;
      }
      (on?set:loose).push(b);
    });
    ctx.clearRect(0,0,this.w,this.h);
    ctx.fillStyle=getComputedStyle(root).getPropertyValue("--fg");
    const draw=(list,size,alpha)=>{ctx.globalAlpha=alpha;for(const b of list)ctx.fillRect(b.x-size/2,b.y-size/2,size,size)};
    draw(loose,2.5,this.w<800?.2:.36);draw(set,Math.max(1.5,unit*.62),1);
    if(!calm)this.run();
  }
}

function controls(field){
  const m=$("#mode"),s=$("#sound");
  const label=()=>{m.textContent=MODES[nextMode()];m.setAttribute("aria-label",`switch to ${MODES[nextMode()]} mode`);s.textContent=ear.on?"sound: on":"sound: off";s.setAttribute("aria-label",ear.on?"sound is on, turn it off":"sound is off, turn it on")};
  m.onclick=()=>{root.dataset.mode=nextMode();store.set("mode",root.dataset.mode);label();ear.play(t=>{ear.tap(t);ear.note(5,t+.03,.6,.8)});field?.run()};
  s.onclick=()=>{store.set("hush",ear.on?"yes":"no");label();whole()};
  label();
}

function shelf(field){
  const links=$$(".titles a"),arts=links.map(a=>dots($(`#${a.dataset.art}`).textContent));let cur=-1;
  const pick=i=>{
    i=(i+links.length)%links.length;if(i===cur)return;cur=i;
    links.forEach((a,j)=>a.classList.toggle("on",j===i));field.show(arts[i]);
  };
  links.forEach((a,i)=>{a.onpointerenter=e=>{if(e.pointerType==="mouse"){if(i!==cur)hum(i*2);pick(i)}};a.onfocus=()=>pick(i)});
  $(".stage").onclick=()=>{field.burst();pick(cur+1);scatter();ear.play(t=>ear.note(cur*2,t+.45,.9,.8))};
  $("#anywhere").onclick=e=>{
    e.preventDefault();
    const a=links[Math.floor(Math.random()*links.length)];
    location.href=a.getAttribute("href")+"#p"+(1+Math.floor(Math.random()*a.dataset.pages));
  };
  pick(Math.floor(Math.random()*links.length));
}

function book(field){
  const room=$(".book"),leaves=[...$$(".leaf"),$(".end")],n=leaves.length-1,key="page:"+room.dataset.slug;
  const art=dots($(".stage pre").textContent),[back,on]=$$(".turn button"),out=$(".turn output"),resume=$("#resume");
  let cur=0;
  const state=s=>{room.dataset.state=s;field.place()};
  const turn=(i,quiet)=>{
    if(i<0||i>n)return;
    const opening=room.dataset.state==="cover";
    if(opening)field.burst();
    cur=i;state("read");
    leaves.forEach((l,j)=>l.classList.toggle("on",j===i));
    out.textContent=i<n?`${i+1} of ${n}`:"end";back.disabled=i===0;on.disabled=i===n;
    field.gather(i===n?1:i/n);
    history.replaceState(null,"",i<n?"#p"+(i+1):location.pathname);
    store.set(key,i<n?i:0);scrollTo({top:0,behavior:"instant"});if(!quiet)opening?scatter():i===n?whole():leafSound(i/n);
    if(opening&&!quiet)on.focus({preventScroll:true});
  };
  const all=()=>{state("all");field.burst();history.replaceState(null,"",location.pathname);scatter();scrolled()};
  const scrolled=()=>{if(room.dataset.state==="all")field.gather(Math.min(1,scrollY/Math.max(1,root.scrollHeight-innerHeight)))};
  const fromHash=()=>{const p=+location.hash.slice(2);if(p>0&&p<=n)turn(p-1,true)};
  field.show(art);
  const saved=+store.get(key);
  if(saved>0&&saved<n){resume.hidden=false;resume.textContent=`continue at page ${saved+1}`;resume.onclick=()=>turn(saved)}
  $("#open").onclick=()=>turn(0);$("#all").onclick=all;
  back.onclick=()=>turn(cur-1);on.onclick=()=>turn(cur+1);
  addEventListener("scroll",scrolled,{passive:true});addEventListener("hashchange",fromHash);
  addEventListener("keydown",e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||room.dataset.state==="all")return;
    const reading=room.dataset.state==="read";
    if(e.key==="ArrowRight")turn(reading?cur+1:0);
    if(e.key==="ArrowLeft"&&reading)turn(cur-1);
  });
  let sx,sy;
  addEventListener("touchstart",e=>{sx=e.touches[0].clientX;sy=e.touches[0].clientY},{passive:true});
  addEventListener("touchend",e=>{
    const dx=e.changedTouches[0].clientX-sx,dy=e.changedTouches[0].clientY-sy;
    if(room.dataset.state==="read"&&Math.abs(dx)>60&&Math.abs(dx)>2*Math.abs(dy))turn(cur+(dx<0?1:-1));
  },{passive:true});
  fromHash();
}

const canvas=$("canvas"),field=canvas&&new Field(canvas,$(".stage"));
controls(field);
if($(".titles"))shelf(field);
if($(".book"))book(field);
