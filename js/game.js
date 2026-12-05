import {scoreRun,mult as multOf} from './score.js';
import {parseDeck,bump,pickWeighted,DECK_MIN,DECK_MAX} from './endless.js';
import {accuracy,pct,grade} from './stats.js';
(function(){
let W=112,H=200,AX0=16,AX1=176,AY0=22,AY1=100,CX=96,CY=64,YF=0.7,BRAZIERS=[];
const HIT_R=3,PERF_R=9,GOOD_R=18,ORB_R=2,J_PERF=PERF_R+ORB_R,J_GOOD=GOOD_R+ORB_R; // parry zones = distance (px) from the player's chest. 원은 PERF_R·GOOD_R로 그리고, 판정은 탄 반지름만큼 넓게: 탄 가장자리가 원에 닿으면 들어온 것 (변경 12/4)
const LATE_PERF=0.18,LATE_GOOD=0.3; // 가슴에 닿은 뒤 늦은 탭 여유(초): 0.18초까지 PERFECT, 0.3초까지 GOOD, 그 뒤 놓침 (변경 12/5: 폰 화면·터치 지연 0.08~0.12초를 넣어 재니 0.1/0.2초는 놓침 12~20%)
const WALK=10,LAPS=4,SHOT_SPEED=40,LIVES=3,SHOT_GAP=0.6,R_MIN=52,R_VAR=8; // F-05 10개×4바퀴, F-02 탄 속도는 거리와 무관하게 일정(px/s)
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
const C={fire:'#ff8a3d',fast:'#ff4f8b',delay:'#7ee08a',gold:'#ffe28a',white:'#fff6e0',red:'#ff4d4d',blade:'#e8f1ff'};
// F-23 콤보 단계: 콤보 10·20·30(배수 ×2·×3·×4)마다 머플러·칼 궤적·잔상 색이 빨강 → 주황 → 금 → 흰금, 높은 단계는 바닥 룬 원이 빛남. 점수 규칙은 그대로
const GRADE_COL={S:'#ffe28a',A:'#ff8a3d',B:'#9ec5ff',C:'#9d94b8'};
const TIER_COL=['#e0453c','#ff8a3d','#ffd35a','#fff2b0'],TIER_DARK=['#a82c30','#c25a1e','#c9962a','#e0c070'];
const tierOf=c=>c>=30?3:c>=20?2:c>=10?1:0;
const KIND_COL={normal:C.fire,normal2:C.fire,fast:C.fast,delay:C.delay};

function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const lerp=(a,b,x)=>a+(b-a)*x, clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const shuffle=arr=>{for(let k=arr.length-1;k>0;k--){const j=Math.floor(Math.random()*(k+1));[arr[k],arr[j]]=[arr[j],arr[k]];}return arr;};

// ---- F-12 오늘의 단어 (서버) ----
let DAILY=null; // {date, words:[{id, word, meaning}]}
async function loadDaily(){
  const b=document.getElementById('startBtn');if(b.disabled)return;b.disabled=true;b.textContent='LOADING';
  try{const r=await fetch('/api/daily');if(!r.ok)throw new Error(r.status);DAILY=await r.json();
    document.getElementById('seedLabel').textContent='DAILY #'+DAILY.date;b.textContent='DAILY START';showReadyBest();}
  catch(e){b.textContent='다시 시도';document.getElementById('bestReady').textContent='오늘의 단어를 불러오지 못했어요. 네트워크를 확인해 주세요.';}
  b.disabled=false;
}

// ---- F-09 튜토리얼: 쉬운 단어 10개, 3단계. 체력·점수 없음, 랭킹 미반영 ----
let TUT=null; // [{id, word, meaning}]
const TUT_GUIDE=['','1/3 뜻에 맞는 단어가 원 안에 들어오면 탭!','2/3 다른 단어는 베지 말고 흘려보내요','3/3 안쪽 원에서 베면 PERFECT(돌진), 바깥 원은 GOOD'];
const tutStage=qn=>qn<3?1:qn<7?2:3; // 문제 3개 / 4개 / 3개
// 튜토리얼 멈춤 연출: 탄이 원에 들어온 순간 세상을 멈추고 무엇을 할지 보여준다.
// wait='tap'이면 탭할 때까지, 숫자면 그 초만큼 멈춘 뒤 자동 재개(그동안 탭은 무시)
function cue(key,text,wait){S.cueSeen.add(key);S.cue={wait,t:wait};const g=el('guide');g.textContent=text;g.classList.add('cue');}
function endCue(){S.cue=null;const g=el('guide');g.classList.remove('cue');g.textContent=TUT_GUIDE[tutStage(S.qn-1)];}
function tutCues(){
  const c=chest(),qid=S.qn-1,st=tutStage(qid),seen=S.cueSeen;
  for(const a of S.attacks){
    if(a.state!=='fly'||!a.fired||a.qid!==qid)continue;
    const d=Math.hypot(a.x-c.x,a.y-c.y),inPerf=d<=J_PERF-2;
    if(st===1&&a.correct&&qid<2&&inPerf&&!seen.has('p'+qid))return cue('p'+qid,'지금 탭! 안쪽 원에 들어왔어요','tap');
    if(st===2&&!a.correct&&d<=J_GOOD&&!seen.has('decoy'))return cue('decoy','"'+a.word+'"는 뜻이 달라요. 탭하지 말고 흘려보내요',1.6);
    if(st===3&&a.correct&&!seen.has('pp')){
      if(d<=J_GOOD&&!seen.has('g'))return cue('g','바깥 원: 지금 탭하면 GOOD (되받아치기)','tap'); // GOOD도 직접 베 보게 (변경 12/4)
      if(inPerf&&seen.has('g'))return cue('pp','안쪽 원: 지금 탭하면 PERFECT (돌진해서 베기)','tap');
    }
  }
}

// ---- F-05 출제 순서: 한 바퀴에 10개를 무작위로, 4바퀴. 틀린 단어는 같은 바퀴 끝에 한 번 더 ----
function nextWord(){
  if(S.mode==='endless')return pickWeighted(S.words,WEIGHTS,S.prevWord); // F-06 가중치로 뽑기, 끝없음
  while(!S.order.length){if(S.lap>=(S.mode==='tutorial'?1:LAPS))return null;S.lap++;S.lapN=0;S.order=shuffle(S.words.slice());S.again=new Set();}
  S.lapN++;return S.order.shift();
}
function requeue(){ // 이번 문제를 틀렸을 때, 같은 바퀴 안에서 2~3문제 뒤에 한 번만 다시 낸다 (변경 12/4: 바퀴 끝에 몰리지 않게)
  const q=S.q;if(!q||q.bad)return;q.bad=true;if(S.mode!=='daily')return; // 무한 모드는 재출제 대신 가중치
  if(!S.again.has(q.w)){S.again.add(q.w);S.order.splice(Math.min(S.order.length,2+Math.floor(Math.random()*2)),0,q.item);S.qTotal++;}
}
function newQuestion(){
  const it=nextWord();if(!it)return false;
  const stage=S.mode==='tutorial'?tutStage(S.qn):0;
  // F-02 함정은 3바퀴 뒤 절반부터 3개. 튜토리얼은 1단계 0개, 2단계 1개, 3단계 2개. F-06 무한 모드는 연속 정답 10개부터 3개
  const endless=S.mode==='endless',nDec=stage?[0,0,1,2][stage]:endless?(S.combo>=10?3:2):S.lap>LAPS/2+1||(S.lap>LAPS/2&&S.lapN>S.words.length/2)?3:2; // 데일리 함정 2개 → 3바퀴 뒤 절반 3개 → 4바퀴 전부 3개 (변경 12/4)
  // F-06 연속 정답 5개마다 탄 속도 +5% (최대 +40%)
  const speed=SHOT_SPEED*(stage===1?0.6:endless?1+Math.min(0.4,Math.floor(S.combo/5)*0.05):1);S.prevWord=it.word;
  if(stage){const g=el('guide');g.textContent=TUT_GUIDE[stage];g.hidden=false;}
  const dec=shuffle(S.words.filter(x=>x!==it)).slice(0,nDec);
  const all=shuffle([{w:it.word,m:it.meaning,correct:true},...dec.map(x=>({w:x.word,m:x.meaning,correct:false}))]);
  const qn=S.qn++;let base=Math.random()*Math.PI*2;
  // 몹 거리 52~60px (변경 12/4: 40~48px는 단어를 읽기 전에 탄이 옴). 간격 0.6초는 발사가 아니라 도착 기준:
  // 몹마다 거리가 달라도 탄이 0.6초 간격으로 몸에 닿게 발사 시각을 거꾸로 계산한다 (실제 거리는 placeEnemy에서 다시 맞춤)
  const Rs=all.map(()=>R_MIN+Math.random()*R_VAR),t0=S.now+0.8+Math.max(...Rs)/speed;
  all.forEach((o,k)=>{base+=1.5+Math.random()*1.4;const arrive=t0+k*SHOT_GAP;S.attacks.push({kind:'normal',word:o.w,mean:o.m,correct:o.correct,qid:qn,tut:qn<2&&o.correct,
    arrive,spawn:arrive-Rs[k]/speed,speed,ang:base,R:Rs[k],state:'fly',fired:false,placed:false,alive:true,fade:-1,paused:-1});});
  S.q={w:it.word,m:it.meaning,qid:qn,item:it,bad:false};
  return true;
}
// 판 기록 한 줄을 남기고 점수·콤보를 공용 함수로 다시 계산 (F-04, F-13)
function logEv(result,extra){
  S.events.push({word:S.q?S.q.w:null,result,t:Math.round(S.now*1000),lap:S.lap,...extra});
  const r=scoreRun(S.events),t0=tierOf(S.combo);S.score=r.score;S.combo=r.combo;S.maxCombo=r.maxCombo;
  if(S.mode!=='tutorial'&&tierOf(S.combo)>t0)tierUp(tierOf(S.combo));
  // F-06 가중치(틀리면 +2, 맞히면 −1)와 체력(오답 베기·놓침마다 −1, 0이면 종료)
  if(S.mode==='endless'&&S.q&&result!=='whiff'){const ok=result==='perfect'||result==='good';bump(WEIGHTS,S.q.w,ok);if(!ok&&--S.lives<=0)finish(false);}
}
function tierUp(t){const c=TIER_COL[t];S.texts.push({s:'×'+(t+1)+'!',x:S.p.x,y:S.p.y-20,t:0,c,big:true});S.tierFlash=0.5;
  S.rings.push({x:S.p.x,y:S.p.y-5,t:0,c});sparks(S.p.x,S.p.y-5,10,[c,C.white],70);
  tone(660,0.08,'square',0.06);setTimeout(()=>tone(880,0.08,'square',0.06),70);setTimeout(()=>tone(1320,0.14,'square',0.07),140);}
function showPair(bad){if(S.q)S.pair={w:S.q.w,m:S.q.m,bad,t:0,dur:bad?1.2:0.5,x:S.p.x,y:S.p.y};} // F-03. 위치는 탭한 순간 고정(돌진해도 PERFECT 글자와 안 겹침)
function solved(a){ // the right word was cut or missed: clear its decoys, queue the next meaning
  for(const b of S.attacks)if(b.qid===a.qid&&b!==a&&b.state==='fly'){flyStop(b);b.state='done';b.fade=0;if(b.fired){const q=orbPos(b);puff(q.x,q.y,3);}}
  S.q=null;S.answered++;S.nextQAt=S.now+0.6;
}
function wrongCut(a){
  flyStop(a);const op=orbPos(a);a.state='done';a.fade=0;puff(op.x,op.y,4);
  if(S.q)S.review.push({w:S.q.w,m:S.q.m,note:a.word+' 베어버림'});
  logEv('wrong',{cut:a.word});showPair(true);requeue();
  S.wrongN++;S.hits++;S.hurt=0;S.freeze=0.1;shake(0.25,3);
  flashes([{c:C.red,t:0.06},{c:'#000000',t:0.05}]);popText('WRONG',S.p.x,S.p.y+16,C.red);sfx.wrong();
  const dir=Math.atan2(op.y-(S.p.y-5),op.x-S.p.x);S.pose={n:'follow',t:0,dir};S.cooldown=0.25;
}

// ---- storage ----
function load(k){try{return Number(localStorage.getItem(k))||0}catch(e){return 0}}
function save(k,v){try{localStorage.setItem(k,String(v))}catch(e){}}
const bestKey=()=>'wordparry-best-'+(DAILY?DAILY.date:'');
function showReadyBest(){const b=load(bestKey());document.getElementById('bestReady').textContent=b?('오늘 내 최고 기록 '+b.toLocaleString()+'점'):'';}

// ---- sound ----
let ac=null,muted=false;
function audio(){if(!ac){try{ac=new (window.AudioContext||window.webkitAudioContext)()}catch(e){ac=null}}if(ac&&ac.state==='suspended')ac.resume();}
function tone(f,dur,type,vol,slide){if(!ac||muted)return;const t0=ac.currentTime,o=ac.createOscillator(),g=ac.createGain();o.type=type||'square';
  o.frequency.setValueAtTime(f,t0);if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(30,f*slide),t0+dur);
  g.gain.setValueAtTime(vol||0.1,t0);g.gain.exponentialRampToValueAtTime(0.0008,t0+dur);o.connect(g).connect(ac.destination);o.start(t0);o.stop(t0+dur+0.02);}
function noise(dur,vol,hp){if(!ac||muted)return;const t0=ac.currentTime,n=Math.floor(ac.sampleRate*dur),b=ac.createBuffer(1,n,ac.sampleRate),ch=b.getChannelData(0);
  for(let i=0;i<n;i++)ch[i]=(Math.random()*2-1)*(1-i/n);const s=ac.createBufferSource();s.buffer=b;const f=ac.createBiquadFilter();f.type='highpass';f.frequency.value=hp||800;
  const g=ac.createGain();g.gain.value=vol||0.15;s.connect(f).connect(g).connect(ac.destination);s.start(t0);}
const sfx={
  parry(){tone(1500,0.08,'square',0.08);noise(0.08,0.2,3000)},
  dash(){noise(0.1,0.12,1200);tone(400,0.1,'sine',0.05,2.2)},
  slash(){tone(2600,0.22,'triangle',0.09,0.7);tone(3900,0.12,'sine',0.05,0.8);noise(0.12,0.3,3500);tone(90,0.2,'sine',0.14,0.5)},
  summon(kind){tone(kind==='fast'?520:kind==='delay'?300:390,0.18,'sine',0.035,1.5);noise(0.08,0.03,5000)},
  good(){tone(880,0.08,'square',0.08);noise(0.08,0.14,1800)},
  pop(){tone(240,0.1,'square',0.06,0.6);noise(0.08,0.1,600)},
  whiff(){noise(0.07,0.08,3000);tone(300,0.06,'sine',0.04,0.6)},
  hit(){tone(140,0.25,'sawtooth',0.16,0.4);noise(0.18,0.25,200)},
  wrong(){tone(220,0.16,'square',0.09,0.8);setTimeout(()=>tone(165,0.24,'square',0.09,0.8),110)}, // 오답 베기: 놓침(hit)과 다른 '삐-빅' 버저 (F-01)
  soul(){tone(1760+Math.random()*400,0.05,'sine',0.025)},
  tell(){tone(520,0.05,'sine',0.035)},
  // enemy firing: each shot type has its own voice
  fire(kind){
    if(kind==='fast'){tone(1400,0.09,'square',0.06,0.35);noise(0.05,0.1,4000);}
    else if(kind==='delay'){tone(330,0.22,'sine',0.07,1.6);tone(495,0.18,'triangle',0.03,1.4);}
    else{tone(700,0.12,'triangle',0.07,0.45);noise(0.06,0.06,2500);}
  }
};
// in-flight hum: one voice per shot, louder and higher as it closes in
const FLY_VOICE={normal:['triangle',180],normal2:['triangle',200],fast:['sawtooth',260],delay:['sine',150]};
function flyStart(a){if(!ac)return;try{const [type,f]=FLY_VOICE[a.kind],o=ac.createOscillator(),g=ac.createGain(),lp=ac.createBiquadFilter();
  o.type=type;o.frequency.value=f;lp.type='lowpass';lp.frequency.value=900;g.gain.value=0;o.connect(lp).connect(g).connect(ac.destination);o.start();a.snd={o,g,f};}catch(e){}}
function flyUpdate(a,dist){const v=a.snd;if(!v||!ac)return;const prox=1-clamp(dist/(a.dist0||40),0,1),t0=ac.currentTime;
  const paused=a.paused>=0&&a.paused<0.4;
  v.g.gain.setTargetAtTime(muted?0:0.012+0.06*prox*prox,t0,0.03);
  v.o.frequency.setTargetAtTime(v.f*(1+0.7*prox)*(paused?1+0.08*Math.sin(S.now*40):1),t0,0.03);}
function flyStop(a){const v=a.snd;if(!v||!ac)return;a.snd=null;try{const t0=ac.currentTime;v.g.gain.cancelScheduledValues(t0);v.g.gain.setTargetAtTime(0,t0,0.02);v.o.stop(t0+0.12);}catch(e){}}
function stopAllFly(){if(S)for(const a of S.attacks)flyStop(a);}

document.getElementById('mute').addEventListener('click',e=>{e.stopPropagation();muted=!muted;e.currentTarget.textContent=muted?'×':'♪';e.currentTarget.setAttribute('aria-label',muted?'소리 켜기':'소리 끄기')});
document.getElementById('mute').addEventListener('pointerdown',e=>e.stopPropagation());

// ---- canvas ----
const cv=document.getElementById('cv'),ctx=cv.getContext('2d',{alpha:false}); // 불투명: 합성 비용을 줄인다
const off=document.createElement('canvas');off.width=W;off.height=H;const o=off.getContext('2d');
const lc=document.createElement('canvas');lc.width=W;lc.height=H;const l=lc.getContext('2d');
const bg=document.createElement('canvas');bg.width=W;bg.height=H;
const PFX=window.PFX,fxc=document.createElement('canvas'),fxx=fxc.getContext('2d');let pframe=null,pimg=null;
let K=4,pendingSetup=false,drewIdle=false; // drewIdle: 홈·결과 화면에서는 한 번만 그리고 멈춘다
// Logical pixel size follows the stage's shape: short side ~112 px, so portrait phones get a tall arena.
function setup(){
  const r=document.getElementById('stage').getBoundingClientRect(),dpr=window.devicePixelRatio||1;
  // 논리 크기 W×H는 고정(F-17). 화면 크기는 확대 배율 K만 바꾼다
  K=Math.max(1,Math.round(r.width*dpr/W));
  AX0=12;AX1=W-12;AY0=34;AY1=H-8;CX=Math.round(W/2);CY=Math.round((AY0+AY1)/2)+2;YF=1.05;
  BRAZIERS=[[AX0+8,AY0+6],[AX1-8,AY0+6],[AX0+8,AY1-2],[AX1-8,AY1-2]];
  for(const c of [off,lc,bg,fxc]){c.width=W;c.height=H;}
  if(PFX){pframe=PFX.createFrame(W,H);pimg=new ImageData(W,H);}
  cv.width=W*K;cv.height=H*K;drawBg();pendingSetup=false;drewIdle=false;
  if(S&&S.state!=='play'&&S.state!=='ending'){S.p.x=CX;S.p.y=CY;}
}
function requestSetup(){if(S&&(S.state==='play'||S.state==='ending'))pendingSetup=true;else setup();}

function drawBg(){const g=bg.getContext('2d'),r=mulberry32(11);g.clearRect(0,0,W,H);
  g.fillStyle='#0e0b17';g.fillRect(0,0,W,H);
  // back wall bricks
  for(let y=4;y<AY0;y+=4)for(let x=((y/4)%2)*5-5;x<W;x+=10){g.fillStyle=r()<0.15?'#2f2742':'#352c4a';g.fillRect(x,y,9,3);}
  g.fillStyle='#4a3e63';g.fillRect(0,AY0-2,W,1);g.fillStyle='#1a1526';g.fillRect(0,AY0-1,W,1);
  // floor tiles
  for(let ty=AY0;ty<H;ty+=10)for(let tx=((ty-AY0)/10%2)*6-6;tx<W;tx+=12){
    g.fillStyle=r()<0.5?'#2a2338':'#272034';g.fillRect(tx,ty,11,9);
    if(r()<0.35){g.fillStyle='#1c1728';let cx=tx+2+Math.floor(r()*7),cy=ty+1+Math.floor(r()*6);for(let k=0;k<4;k++){g.fillRect(cx,cy,1,1);cx+=r()<0.5?1:0;cy+=1;}}
    if(r()<0.3){g.fillStyle='#342b46';g.fillRect(tx+1+Math.floor(r()*9),ty+1+Math.floor(r()*7),1,1);}
  }
  // side pillars shadow
  g.fillStyle='rgba(8,6,14,0.55)';g.fillRect(0,AY0,AX0-6,H);g.fillRect(AX1+6,AY0,W,H);
  // rune circle
  const rx=Math.min(30,(AX1-AX0)*0.36),ry=rx*0.66;
  g.strokeStyle='#3b3154';g.lineWidth=1;g.beginPath();g.ellipse(CX,CY,rx,ry,0,0,Math.PI*2);g.stroke();
  g.beginPath();g.ellipse(CX,CY,rx*0.73,ry*0.7,0,0,Math.PI*2);g.stroke();
  for(let i=0;i<8;i++){const a=i/8*Math.PI*2;g.fillStyle='#45395f';g.fillRect(Math.round(CX+Math.cos(a)*rx*0.87),Math.round(CY+Math.sin(a)*ry*0.85),2,1);}
  for(const [bx,by] of BRAZIERS){g.fillStyle='#16121f';g.fillRect(bx-3,by-1,7,3);g.fillStyle='#5a4636';g.fillRect(bx-3,by-2,7,2);g.fillStyle='#3a2c22';g.fillRect(bx-1,by+1,3,3);}
}

// 빨간 머플러 검객: 몸은 작게(5×8), 칼은 크게, 머플러 끝은 움직임 반대로 날림 (변경 12/5)
const PLAYER=[
".kkk.",
"kHHHk",
"kHfvk",
"kRRRk",
"kDDDk",
"kDdDk",
".b.b.",
"kk.kk"];
const PLAYER_STEP=[...PLAYER.slice(0,6),".bb..",".kkk."]; // 걷기 두 번째 발 모양
const PPAL={k:'#16121f',H:'#6a5a7a',f:'#e0b89a',v:'#16121f',R:'#e0453c',D:'#565070',d:'#8a2330',b:'#2a2238'};
// 머플러 끝 두 가닥: 목에서 움직이는 반대쪽으로. 빠를수록 길고(5→16px) 크게 펄럭이고, 멈추면 등 뒤로 늘어진다
function drawScarf(x,y,face){const vx=S.vx||0,vy=S.vy||0,sp=Math.hypot(vx,vy),w=Math.min(1,sp/40),L=Math.round(5+Math.min(11,sp*0.07));
  let dx=(-vx/(sp||1))*w-face*0.9*(1-w),dy=(-vy/(sp||1))*w+0.5*(1-w);const n=Math.hypot(dx,dy)||1;dx/=n;dy/=n;const nx=-dy,ny=dx,amp=0.9+Math.min(1.1,sp*0.02); // 서 있어도 바람에 펄럭임
  const tr=tierOf(S.combo);for(const [off,len,ph,col] of [[0.7,L,0,TIER_COL[tr]],[-0.7,L-2,1.7,TIER_DARK[tr]]])
    for(let i=1;i<=len;i++){const k=i/len,wob=Math.sin(S.now*16-i*0.8+ph)*k*amp,cx=x-face+dx*i+nx*(wob+off),cy=y-4+dy*i+ny*(wob+off);
      px(cx,cy,col);if(i<len-1)px(cx+nx*0.6,cy+ny*0.6,col);}}
const ENEMY=[
"..kkkkk..",
".kSSSSSk.",
"kSSSSSSSk",
"kSeSSSeSk",
"kSSSSSSSk",
"kSSSkSSSk",
".kSSSSSk.",
".kSkSkSk.",
"..k.k.k.."];
const EPAL={k:'#d8c8ff',S:'#6b4f99'}; // 밝은 외곽선 + 한 단계 밝은 몸통: 어두운 바닥에서 어디서 쏘는지 보이게 (변경 12/4)
function spr(rows,x,y,pal,opt){opt=opt||{};x=Math.round(x);y=Math.round(y);const w=rows[0].length;
  for(let j=0;j<rows.length;j++){const row=rows[j];for(let i=0;i<row.length;i++){const c=row[i];if(c==='.')continue;
    if(opt.only&&c!==opt.only)continue;if(!opt.only&&c==='e'){o.fillStyle='#100c18';}
    else o.fillStyle=opt.flash&&c!=='k'?opt.flash:(opt.flash&&opt.silhouette?opt.flash:(pal[c]||opt.e||'#f0f'));
    o.fillRect(opt.flip?x+w-1-i:x+i,y+j,1,1)}}}
function px(x,y,c){o.fillStyle=c;o.fillRect(Math.round(x),Math.round(y),1,1)}
function line(x0,y0,x1,y1,c){x0=Math.round(x0);y0=Math.round(y0);x1=Math.round(x1);y1=Math.round(y1);
  const dx=Math.abs(x1-x0),dy=-Math.abs(y1-y0),sx=x0<x1?1:-1,sy=y0<y1?1:-1;let e=dx+dy;
  for(let n=0;n<200;n++){px(x0,y0,c);if(x0===x1&&y0===y1)break;const e2=2*e;if(e2>=dy){e+=dy;x0+=sx}if(e2<=dx){e+=dx;y0+=sy}}}
function glow(x,y,r,col,a){o.save();o.globalCompositeOperation='lighter';o.globalAlpha=a;const g=o.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,'rgba(0,0,0,0)');o.fillStyle=g;o.fillRect(x-r,y-r,r*2,r*2);o.restore();}

// ---- state ----
let S;
function reset(mode='daily'){stopAllFly();const ws=mode==='tutorial'?TUT:mode==='endless'?POOL:DAILY?DAILY.words:[];S={mode,state:'ready',now:0,attacks:[],qn:0,q:null,nextQAt:1.2,review:[],correctN:0,score:0,combo:0,maxCombo:0,perfect:0,good:0,hits:0,
  words:ws,lap:0,order:[],again:new Set(),qTotal:mode==='endless'?0:(mode==='tutorial'?1:LAPS)*ws.length,lives:LIVES,prevWord:null,answered:0,wrongN:0,missN:0,events:[],pair:null,
  freeze:0,cooldown:0,p:{x:CX,y:CY,face:1},dash:null,knock:null,after:[],slashes:[],swings:[],parts:[],souls:[],texts:[],rings:[],
  hurt:9,shakeT:0,shakeAmp:0,shakeDur:0,flash:0,flashCol:C.white,flashSeq:[],fx:[],fxSeed:1,smoke:[],stars:[],pose:{n:'idle',t:9,dir:0},tapHint:false,endT:0,cue:null,cueSeen:new Set()};}
reset();setup();new ResizeObserver(requestSetup).observe(document.getElementById('stage'));

const mult=()=>multOf(S.combo);
// pixelfx one-shots (hit marks keep animating through hitstop)
function spawnFx(name,o){if(!PFX)return;S.fxSeed+=7;o.seed=S.fxSeed;try{S.fx.push(PFX.createFx(PFX.fx[name],o));}catch(e){}}
// flash that alternates light and dark so it keeps contrast
function puff(x,y,n){for(let i=0;i<n;i++){const a=i/n*Math.PI*2+Math.random();S.smoke.push({x,y,vx:Math.cos(a)*18,vy:Math.sin(a)*12-6,r:1.5+Math.random()*1.5,t:0,life:0.35+Math.random()*0.15});}}
function flashes(seq){S.flashSeq=seq.slice();S.flash=seq[0].t;S.flashCol=seq[0].c;}
const GOLD_RAMP=['#3a2a10','#8a6a20','#e8b030','#ffe066','#fff6c4','#ffffff','#ffffff'];
function shake(t,a){S.shakeDur=Math.max(S.shakeT,t);S.shakeT=Math.max(S.shakeT,t);S.shakeAmp=Math.max(S.shakeAmp,reduceMotion?a*0.3:a);}
function sparks(x,y,n,cols,spd,dir){for(let i=0;i<n;i++){const a=(dir==null?Math.random()*Math.PI*2:dir+(Math.random()-0.5)*1.6),s=spd*(0.4+Math.random()*0.8);
  S.parts.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:0.2+Math.random()*0.3,t:0,c:cols[i%cols.length]})}}
function souls(x,y,n){for(let i=0;i<n;i++){const a=Math.random()*Math.PI*2;S.souls.push({x,y,vx:Math.cos(a)*30,vy:Math.sin(a)*30-20,t:0})}}
function popText(s,x,y,c){S.texts.push({s,x,y,t:0,c})}
const chest=()=>({x:S.p.x,y:S.p.y-5});
function placeEnemy(a){const p={x:S.p.x,y:S.p.y};let ang=a.ang; // 주인공은 가운데로 돌아오지 않고 벤 자리에 남는다: 지금 서 있는 곳 기준으로 배치 (변경 12/5)
  for(let i=0;i<8;i++){a.ex=clamp(p.x+Math.cos(ang)*a.R,AX0+6,AX1-6);a.ey=clamp(p.y+Math.sin(ang)*a.R*YF,AY0+10,AY1-2);
    if(Math.hypot(a.ex-p.x,a.ey-p.y)>=a.R*0.8)break;ang+=Math.PI/4;}
  a.placed=true;
  if(a.arrive){const c=chest(),e=eBody(a);a.spawn=Math.max(S.now+0.4,a.arrive-Math.hypot(e.x-c.x,e.y-c.y)/a.speed);}} // 실제 거리로 도착 시각 맞춤
function eBody(a){return{x:a.ex,y:a.ey-6+Math.sin(S.now*3+a.ang)*1.2}}

function orbPos(a){
  const c=chest();
  if(a.state==='reflect'){const p=clamp(a.rt/0.18,0,1),e=eBody(a);return{x:lerp(a.rx,e.x,p),y:lerp(a.ry,e.y,p)};}
  if(!a.fired){const e=eBody(a);return{x:e.x,y:e.y,dx:0,dy:0};}
  return{x:a.x,y:a.y,dx:a.dx,dy:a.dy};
}

function press(){
  if(S.state!=='play'||S.paused)return;
  if(S.cue){if(S.cue.wait!=='tap')return;endCue();} // 탭 대기 멈춤이면 풀고 바로 판정
  S.freeze=0; // 히트스톱 중 탭은 기다리지 않고 멈춤을 끊고 바로 판정 (탄도 멈춰 있어 위치는 같다)
  if(S.cooldown>0)return;
  let best=null,bd=1e9;
  const c=chest();
  for(const a of S.attacks)if(a.state==='fly'&&a.fired){const dd=Math.hypot(a.x-c.x,a.y-c.y);if(dd<bd){bd=dd;best=a}}
  if(best&&bd<=J_GOOD&&!best.correct)wrongCut(best);
  else if(best&&bd<=J_PERF&&!(best.late>LATE_PERF)){logEv('perfect');showPair(false);counter(best);S.correctN++;solved(best);}
  else if(best&&bd<=J_GOOD){logEv('good');showPair(false);deflect(best);S.correctN++;solved(best);}
  else{logEv('whiff');S.cooldown=0.3;sfx.whiff();S.pose={n:'follow',t:0,dir:S.p.face>0?0:Math.PI};S.swings.push({x:S.p.x,y:S.p.y-5,dir:S.p.face>0?0:Math.PI,t:0,c:'#9d94b8'});popText('WHIFF',S.p.x,S.p.y+16,'#9d94b8');}
}
function finishDash(){const D=S.dash;if(!D)return;S.p.x=D.tx;S.p.y=D.ty;S.dash=null;contact(D.a);}
function counter(a){
  flyStop(a);
  if(S.dash)finishDash();
  const op=orbPos(a);a.state='done';
  S.perfect++;
  shake(0.1,1.5);
  S.rings.push({x:op.x,y:op.y,t:0,c:C.gold});sparks(op.x,op.y,6,[C.gold,C.white],55);S.stars.push({x:op.x,y:op.y,t:0});
  popText('PERFECT',S.p.x,S.p.y+16,C.gold);sfx.parry();
  const e=eBody(a),dx=e.x-S.p.x,dy=(a.ey)-S.p.y,dd=Math.hypot(dx,dy)||1;
  const tx=clamp(a.ex-dx/dd*8,AX0+4,AX1-4),ty=clamp(a.ey-dy/dd*5,AY0+8,AY1);
  S.p.face=dx>=0?1:-1;S.dash={fx:S.p.x,fy:S.p.y,tx,ty,t:0,dur:0.09,a,dir:Math.atan2(e.y-(S.p.y-5),dx)};S.pose={n:'ready',t:0,dir:S.dash.dir};
  S.cooldown=0.04;setTimeout(()=>sfx.dash(),40);
}
function contact(a){
  a.alive=false;a.hitT=0.13;a.souls=4;   // stays on screen in a white, shaking damage frame through the hitstop
  const e=eBody(a),dir=Math.atan2(e.y-(S.p.y-5),e.x-S.p.x);
  S.slashes.push({x:e.x,y:e.y,dir,t:0});a.cutDir=dir;
  spawnFx('spark',{x:e.x,y:e.y+4,height:4,flip:Math.cos(dir)<0,palette:GOLD_RAMP,light:0.35});
  S.freeze=0.11;shake(0.22,3);flashes([{c:C.white,t:0.035},{c:'#000000',t:0.05}]);sfx.slash();
  S.pose={n:'strike',t:0,dir};
}
function deflect(a){
  flyStop(a);
  const op=orbPos(a);a.state='reflect';a.rt=0;a.rx=op.x;a.ry=op.y;
  S.good++;
  S.freeze=0.05;shake(0.1,1.2);
  const dir=Math.atan2(op.y-(S.p.y-5),op.x-S.p.x);S.p.face=Math.cos(dir)>=0?1:-1;
  spawnFx('spark',{x:op.x,y:op.y+4,height:4,flip:Math.cos(dir)<0,palette:GOLD_RAMP});S.pose={n:'strike',t:0,dir};
  S.swings.push({x:S.p.x,y:S.p.y-5,dir,t:0,c:C.blade});
  S.knock={vx:-Math.cos(dir)*30,vy:-Math.sin(dir)*20,t:0,dur:0.1};
  popText('GOOD',S.p.x,S.p.y+16,C.white);sfx.good();S.cooldown=0.06;
}
function getHit(a){
  if(!a.correct){flyStop(a);const q=orbPos(a);a.state='done';a.fade=0;puff(q.x,q.y,3);return;}
  if(S.q)S.review.push({w:S.q.w,m:S.q.m,note:'놓침'});
  logEv('miss');showPair(true);requeue();
  flyStop(a);
  const op=orbPos(a);a.state='done';a.fade=0;
  S.missN++;S.hits++;S.hurt=0;S.freeze=0.12;shake(0.3,4);
  flashes([{c:C.red,t:0.06},{c:'#000000',t:0.05}]);
  const dir=Math.atan2(S.p.y-5-op.y,S.p.x-op.x);S.knock={vx:Math.cos(dir)*70,vy:Math.sin(dir)*50,t:0,dur:0.14};
  spawnFx('spark',{x:S.p.x,y:S.p.y-1,height:4,flip:Math.cos(dir)<0});popText('MISS',S.p.x,S.p.y+16,C.red);sfx.hit();
  solved(a);
}
function finish(clear){if(S.state!=='play')return;S.state='ending';S.endT=clear?0.5:0.8;S.clear=clear;}

function update(dt){
  if(S.paused)return; // F-22 일시정지: 시간·탄·멈춤 연출 모두 정지
  if(S.shakeT>0){S.shakeT-=dt;if(S.shakeT<=0)S.shakeAmp=0;}
  if(S.flash>0){S.flash-=dt;if(S.flash<=0&&S.flashSeq.length>1){S.flashSeq.shift();S.flash=S.flashSeq[0].t;S.flashCol=S.flashSeq[0].c;}}
  fxTick(dt);
  if(S.freeze>0){S.freeze-=dt;return;}
  if(S.cue){if(S.cue.wait==='tap'||(S.cue.t-=dt)>0)return;endCue();} // 튜토리얼 멈춤
  if(S.state==='ending'){S.endT-=dt;if(S.endT<=0)showResults();}
  if(S.state!=='play'&&S.state!=='ending')return;
  if(S.state==='play')S.now+=dt;
  S.cooldown-=dt;S.hurt+=dt;S.pose.t+=dt;
  const p=S.p,ox=p.x,oy=p.y;let walked=false;
  // dash
  if(S.dash){const D=S.dash;D.t+=dt;const k=1-Math.pow(1-Math.min(1,D.t/D.dur),2);
    p.x=lerp(D.fx,D.tx,k);p.y=lerp(D.fy,D.ty,k);S.after.push({x:p.x,y:p.y,face:p.face,t:0});
    if(D.t>=D.dur)finishDash();}
  else if(S.knock){const N=S.knock;N.t+=dt;const f=1-N.t/N.dur;p.x+=N.vx*dt*f;p.y+=N.vy*dt*f;if(N.t>=N.dur)S.knock=null;}
  // 벤 뒤 잠깐 서 있다가 가운데 쪽으로 천천히 계속 걸어간다. 가까워질수록 느려져 멈칫 없이 자리잡음 (변경 12/5)
  // 몸이 움직여도 탄은 정해진 도착 시각(arrive)에 닿게 속도를 맞추므로 도착 간격 0.6초는 그대로
  else if(S.state==='play'&&S.pose.t>0.25){const dx=CX-p.x,dy=CY-p.y,d=Math.hypot(dx,dy);
    if(d>0.3){const st=Math.min(d,Math.min(WALK,d*1.2)*dt);p.x+=dx/d*st;p.y+=dy/d*st;if(Math.abs(dx)>2)p.face=dx>0?1:-1;if(d>2){S.walkT=(S.walkT||0)+dt*Math.min(1,d/8);walked=true;}}}
  if(!walked)S.walkT=0;
  p.x=clamp(p.x,AX0+4,AX1-4);p.y=clamp(p.y,AY0+8,AY1);afterTick(dt);
  if(dt>0){const m=Math.min(1,dt*12);S.vx=(S.vx||0)+((p.x-ox)/dt-(S.vx||0))*m;S.vy=(S.vy||0)+((p.y-oy)/dt-(S.vy||0))*m;} // 머플러용 속도
  if(S.state==='play'&&!S.q&&S.now>=S.nextQAt&&!newQuestion())finish(true); // 모든 문제를 냈으면 결과로 (F-05)
  // attacks
  for(const a of S.attacks){
    if(!a.placed&&S.now>a.spawn-0.75){placeEnemy(a);if(S.state==='play')sfx.summon(a.kind);}
    if(a.state==='fly'){
      if(S.state==='play'&&!a.told&&S.now>a.spawn-0.32){a.told=true;if(a.kind==='fast')sfx.tell();}
      if(S.now>=a.spawn){
        if(!a.fired){const e=eBody(a);a.fired=true;a.x=e.x;a.y=e.y;a.moved=0;a.dist0=Math.hypot(e.x-p.x,e.y-p.y+5);if(S.state==='play'){sfx.fire(a.kind);flyStart(a);}}
        const c=chest(),dx=c.x-a.x,dy=c.y-a.y,dd=Math.hypot(dx,dy)||1;
        a.dx=-dx/dd;a.dy=-dy/dd;
        if(a.kind==='delay'&&a.paused<0&&a.moved>=a.dist0*0.45)a.paused=0;
        if(a.paused>=0&&a.paused<0.4){a.paused+=dt;const w=Math.cos(S.now*40)*0.5;a.x+=-a.dy*w;a.y+=a.dx*w;}
        else{const left=a.arrive?a.arrive-S.now:0,tv=left>0.05?clamp(dd/left,a.speed*0.6,a.speed*1.6):(a.v||a.speed),step=Math.min((a.v=a.v?a.v+(tv-a.v)*Math.min(1,dt*8):tv)*dt,dd); // 도착 시각에 맞춰 닿게: 몸이 걸어도 탄 간격 유지. 속도는 부드럽게 바꾸고 도착 직전엔 그대로 (변경 12/5: 0.05초 전 기본 속도로 튀며 멈칫)
         a.x+=dx/dd*step;a.y+=dy/dd*step;a.moved+=step;}
        flyUpdate(a,Math.hypot(c.x-a.x,c.y-a.y));
        if(S.state==='play'&&Math.hypot(c.x-a.x,c.y-a.y)<=HIT_R&&(!a.correct||(a.late=(a.late||0)+dt)>LATE_GOOD))getHit(a); // 늦은 탭 여유는 정답 탄만, 함정은 닿으면 바로 사라짐
      }
    }else if(a.state==='reflect'){a.rt+=dt;if(a.rt>=0.18){a.state='done';a.alive=false;const e=eBody(a);
      puff(e.x,e.y+2,4);souls(e.x,e.y,2);sfx.pop();shake(0.08,1);}}
    if(a.fade>=0)a.fade+=dt;
  }
  // 끝난 적·탄은 목록에서 뺀다 (무한 모드에서 목록이 끝없이 커져 매 프레임 도는 비용이 늘던 것)
  S.attacks=S.attacks.filter(a=>!(a.state==='done'&&!(a.hitT>0)&&(!a.split||a.split.t>=0.35)&&(!a.alive||a.fade>=0.4)));
  if(S.mode==='tutorial'&&S.state==='play'&&!S.cue)tutCues();
}
function fxTick(dt){
  for(const f of S.fx)f.update(dt);S.fx=S.fx.filter(f=>!f.done());
  for(const a of S.attacks)if(a.hitT>0){a.hitT-=dt;if(a.hitT<=0){const e=eBody(a);
    // after the freeze: dark smoke, then the souls converge on the player
    a.split={t:0,x:e.x,y:e.y,dir:a.cutDir||0};puff(e.x,e.y+2,5);souls(e.x,e.y,a.souls||3);}}
  for(const a of S.attacks)if(a.split&&a.split.t<0.35)a.split.t+=dt;
  for(const m of S.smoke){m.t+=dt;m.x+=m.vx*dt;m.y+=m.vy*dt;m.vx*=0.9;m.vy*=0.9;}S.smoke=S.smoke.filter(m=>m.t<m.life);
  for(const st of S.stars)st.t+=dt;S.stars=S.stars.filter(st=>st.t<0.18);
  for(const q of S.parts){q.t+=dt;q.x+=q.vx*dt;q.y+=q.vy*dt;q.vx*=0.92;q.vy*=0.92;}
  S.parts=S.parts.filter(q=>q.t<q.life);
  for(const s of S.souls){s.t+=dt;if(s.t<0.3){s.x+=s.vx*dt;s.y+=s.vy*dt;s.vx*=0.9;s.vy*=0.9;}
    else{const c=chest(),dx=c.x-s.x,dy=c.y-s.y,dd=Math.hypot(dx,dy)||1,sp=60+(s.t-0.3)*260;s.x+=dx/dd*sp*dt;s.y+=dy/dd*sp*dt;if(dd<3){s.dead=true;sfx.soul();}}}
  S.souls=S.souls.filter(s=>!s.dead&&s.t<2);
  for(const s of S.slashes)s.t+=dt;S.slashes=S.slashes.filter(s=>s.t<0.22);
  for(const s of S.swings)s.t+=dt;S.swings=S.swings.filter(s=>s.t<0.12);
  for(const t of S.texts)t.t+=dt;S.texts=S.texts.filter(t=>t.t<0.6);
  for(const r of S.rings)r.t+=dt;S.rings=S.rings.filter(r=>r.t<0.25);
  if(S.pair&&(S.pair.t+=dt)>=S.pair.dur)S.pair=null;
  if(S.tierFlash>0)S.tierFlash-=dt;
}
function afterTick(dt){for(const a of S.after)a.t+=dt;S.after=S.after.filter(a=>a.t<0.22);}

function ringEl(x,y,rx,ry,col,alpha){o.globalAlpha=alpha;o.fillStyle=col;const n=Math.ceil(rx*8);for(let k=0;k<n;k++){const a=k/n*Math.PI*2;o.fillRect(Math.round(x+Math.cos(a)*rx),Math.round(y+Math.sin(a)*ry),1,1);}o.globalAlpha=1;}
const RINGS={}; // 반지름별 원 픽셀 위치를 한 번만 계산 (매 프레임 Set·문자열을 만들던 것)
function ringPts(r,dotted){const k0=r+(dotted?'d':'');if(RINGS[k0])return RINGS[k0];const seen=new Set(),pts=[],n=Math.ceil(Math.PI*2*r*1.5);let i=0;
  for(let k=0;k<n;k++){const a=k/n*Math.PI*2,X=Math.round(Math.cos(a)*r),Y=Math.round(Math.sin(a)*r),key=X+','+Y;if(seen.has(key))continue;seen.add(key);if(!dotted||(i++%3)!==2)pts.push(X,Y);}
  return RINGS[k0]=pts;}
function ringPx(x,y,r,col,alpha,dotted){const p=ringPts(r,dotted),X=Math.round(x),Y=Math.round(y);o.globalAlpha=alpha;o.fillStyle=col;
  for(let i=0;i<p.length;i+=2)o.fillRect(X+p[i],Y+p[i+1],1,1);o.globalAlpha=1;}
function arc(x,y,dir,r0,r1,spread,col,alpha){o.globalAlpha=alpha;for(let k=-spread;k<=spread;k+=0.07){const w=1-Math.abs(k)/spread;const rr=r1-(r1-r0)*w;
  for(let r=rr;r<=r1;r+=1)px(x+Math.cos(dir+k)*r,y+Math.sin(dir+k)*r*0.8,w>0.6?C.white:col);}o.globalAlpha=1;}

// sword pose: guard -> instant extreme wind-up -> strike held through the freeze -> long follow-through -> guard
// 큰 칼: 손잡이 + 금색 코등이 + 2px 칼날(밝은 날·어두운 등). 대기 땐 어깨 뒤로 비스듬히 세움
function drawSword(bob=0){const P=S.pose,f=S.p.face,hx=S.p.x+f*2,hy=S.p.y-4+bob;let ang=-Math.PI/2-f*(0.45+Math.sin(S.now*2.1)*0.08),len=10; // 대기 중 칼끝이 천천히 흔들림
  const side=Math.cos(P.dir)>=0?1:-1;
  if(P.n==='ready'){ang=P.dir+Math.PI*0.85*side;len=11;}
  else if(P.n==='strike'&&P.t<0.07){ang=P.dir;len=14;}
  else if((P.n==='strike'||P.n==='follow')&&P.t<0.28){ang=P.dir+1.5*side;len=12;}
  const cx=Math.cos(ang),cy=Math.sin(ang),nx=-cy,ny=cx,gx=hx+cx,gy=hy+cy,tx=hx+cx*len,ty=hy+cy*len;
  line(hx-cx*2,hy-cy*2,hx,hy,'#7a5a3a');                          // 손잡이
  line(gx+cx+nx,gy+cy+ny,tx-cx+nx,ty-cy+ny,'#8a9cc0');             // 칼등(어두운 면)
  line(gx+cx,gy+cy,tx,ty,C.blade);                                  // 칼날
  line(gx+nx*2,gy+ny*2,gx-nx*2,gy-ny*2,C.gold);                     // 코등이
  if(P.n==='strike'&&P.t<0.07)px(tx,ty,C.white);}

function render(){
  const t=performance.now()/1000;
  o.globalAlpha=1;o.globalCompositeOperation='source-over';
  o.drawImage(bg,0,0);
  const live=S.attacks.filter(a=>a.placed&&((a.alive&&(a.fade<0||a.fade<0.4))||a.hitT>0));
  // telegraph lines on the floor for fast shots
  for(const a of live)if(a.state==='fly'&&a.kind==='fast'&&S.now>a.spawn-0.32&&S.now<a.spawn+0.05){
    o.globalAlpha=0.5;const e=eBody(a),c=chest();for(let k=0;k<1;k+=0.06){const x=lerp(e.x,c.x,k),y=lerp(a.ey,S.p.y,k);if(Math.floor(k*16)%2===0)px(x,y,C.fast);}o.globalAlpha=1;}
  // shadows
  o.fillStyle='rgba(5,3,10,0.6)';
  for(const a of live){o.fillRect(Math.round(a.ex)-3,Math.round(a.ey)+1,7,1);}
  if(!S.dash)o.fillRect(Math.round(S.p.x)-2,Math.round(S.p.y)+1,5,1);
  // actors sorted by y
  const actors=live.map(a=>({y:a.ey,draw:()=>{const e=eBody(a),tell=a.state==='fly'&&S.now>a.spawn-0.32&&S.now<a.spawn+0.05;
    const fadeIn=clamp((S.now-(a.spawn-0.75))/0.3,0,1),fadeOut=a.fade>=0?1-a.fade/0.4:1;o.globalAlpha=fadeIn*fadeOut;
    if(a.hitT>0){const j=Math.floor(a.hitT*60)%2?2:-2;spr(ENEMY,e.x-4+j,e.y-4,EPAL,{flip:a.ex>S.p.x,flash:Math.floor(a.hitT*40)%2?C.white:KIND_COL[a.kind]});}
    else spr(ENEMY,e.x-4+(tell?(Math.random()<0.5?-1:1):0),e.y-4,EPAL,{flip:a.ex>S.p.x});o.globalAlpha=1;}}));
  const hurt=S.hurt<0.35,blink=hurt&&Math.floor(S.hurt*30)%2===0;
  const bob=S.walkT>0?Math.floor(S.walkT*5)%2:!S.dash&&!S.knock&&Math.sin(S.now*3.2)>0.2?1:0; // 서 있을 때 숨쉬듯 1px 오르내림 (그림만, 판정 위치는 그대로)
  const drawPlayer=()=>{drawScarf(S.p.x,S.p.y+bob,S.p.face);spr(S.walkT>0&&Math.floor(S.walkT*5)%2?PLAYER_STEP:PLAYER,S.p.x-2,S.p.y-7+bob,tierOf(S.combo)?{...PPAL,R:TIER_COL[tierOf(S.combo)]}:PPAL,{flip:S.p.face<0,flash:blink?C.white:null});drawSword(bob);};
  actors.push({y:S.p.y,draw:drawPlayer});
  actors.sort((a,b)=>a.y-b.y).forEach(a=>a.draw());

  // ---- lighting pass ----
  const lights=[{x:S.p.x,y:S.p.y-5,r:34,a:0.95}];
  for(const [bx,by] of BRAZIERS)lights.push({x:bx,y:by-3,r:24+Math.sin(t*9+bx)*2,a:0.85});
  for(const a of live){const e=eBody(a),age=S.now-(a.spawn-0.75);lights.push({x:e.x,y:e.y,r:age<0.35?22:13,a:age<0.35?0.9:0.6});}
  for(const a of S.attacks)if((a.state==='fly'&&S.now>=a.spawn)||a.state==='reflect'){const q=orbPos(a);lights.push({x:q.x,y:q.y,r:14,a:0.9});}
  for(const s of S.slashes)lights.push({x:s.x,y:s.y,r:34,a:1-s.t/0.16});
  for(const s of S.souls)lights.push({x:s.x,y:s.y,r:6,a:0.6});
  l.globalCompositeOperation='source-over';l.fillStyle='rgba(4,2,10,0.84)';l.fillRect(0,0,W,H);l.globalCompositeOperation='destination-out';
  for(const L of lights){const g=l.createRadialGradient(L.x,L.y,0,L.x,L.y,L.r);g.addColorStop(0,'rgba(0,0,0,'+L.a+')');g.addColorStop(0.55,'rgba(0,0,0,'+L.a*0.6+')');g.addColorStop(1,'rgba(0,0,0,0)');l.fillStyle=g;l.fillRect(L.x-L.r,L.y-L.r,L.r*2,L.r*2);}
  o.drawImage(lc,0,0);

  // ---- emissive pass ----
  for(const [bx,by] of BRAZIERS){for(let i=0;i<5;i++){const fx=bx-2+i,fh=2+Math.floor((Math.sin(t*12+i*1.7+bx)+1)*1.6);
    for(let j=0;j<fh;j++)px(fx,by-3-j,j>=fh-1?'#ffd36e':j>1?C.fire:'#c8432a');}glow(bx,by-4,10,C.fire,0.35);}
  for(const a of live){const e=eBody(a),tell=a.state==='fly'&&S.now>a.spawn-0.32&&S.now<a.spawn+0.05,c=KIND_COL[a.kind];
    const fadeIn=clamp((S.now-(a.spawn-0.75))/0.3,0,1),fadeOut=a.fade>=0?1-a.fade/0.4:1;o.globalAlpha=fadeIn*fadeOut;
    spr(ENEMY,e.x-4,e.y-4,{e:c},{only:'e',flip:a.ex>S.p.x,e:c});o.globalAlpha=1;
    if(tell){const k=(S.now-(a.spawn-0.32))/0.37;o.strokeStyle=c;o.globalAlpha=0.8;o.beginPath();o.arc(e.x,e.y,Math.max(1,9*(1-k)),0,Math.PI*2);o.stroke();o.globalAlpha=1;glow(e.x,e.y,12,c,0.5);
      if(a.kind==='fast'){o.fillStyle=C.fast;o.fillRect(Math.round(e.x),Math.round(e.y)-11,1,3);o.fillRect(Math.round(e.x),Math.round(e.y)-7,1,1);}}}
  for(const a of live){if(a.hitT>0)continue;const age=S.now-(a.spawn-0.75),c=KIND_COL[a.kind];
    const k=clamp(age/0.35,0,1),rx=lerp(11,6,k);
    ringEl(a.ex,a.ey+1,rx,rx*0.45,c,age<0.35?0.95:0.4);
    if(age<0.25){const pa=1-age/0.25;o.globalAlpha=pa;o.fillStyle=c;o.fillRect(Math.round(a.ex)-1,Math.round(a.ey)-20,3,21);
      o.fillStyle=C.white;o.fillRect(Math.round(a.ex),Math.round(a.ey)-20,1,21);o.globalAlpha=1;glow(a.ex,a.ey-8,14,c,0.6*pa);}}
  {const tr=tierOf(S.combo);if(tr>=2||S.tierFlash>0){const c=TIER_COL[Math.max(tr,1)],pulse=0.5+0.5*Math.sin(t*5),x=S.p.x,y=S.p.y+1; // 높은 콤보 단계: 주인공 발밑 원이 따라다니며 빛남 (변경 12/5: 가운데 고정 룬 원 대신)
    ringEl(x,y,7,2.6,c,Math.max(tr>=2?0.45+0.3*pulse:0,S.tierFlash||0));ringEl(x,y,10,3.6,c,Math.max(tr>=3?0.3+0.25*pulse:0,(S.tierFlash||0)*0.8));glow(x,y-2,9,c,Math.max(tr>=2?0.1:0,(S.tierFlash||0)*0.3));}}
  for(let i=0;i<S.after.length;i+=2){const a=S.after[i];o.globalAlpha=0.6*(1-a.t/0.22);spr(PLAYER,a.x-2,a.y-7,PPAL,{flip:a.face<0,flash:TIER_DARK[tierOf(S.combo)]});}
  o.globalAlpha=1;
  // parry zones: outer dotted ring = GOOD, inner solid ring = PERFECT; they light up while a shot is inside
  {const c=chest();let inGood=false,inPerf=false;
   S.tapHint=false;for(const a of S.attacks)if(a.state==='fly'&&a.fired){const dd=Math.hypot(a.x-c.x,a.y-c.y);if(dd<=J_GOOD)inGood=true;if(dd<=J_PERF&&!(a.late>LATE_PERF)){inPerf=true;if(a.tut)S.tapHint=true;}}
   ringPx(c.x,c.y,GOOD_R,inGood?C.white:C.gold,inGood?0.85:0.3,true);
   ringPx(c.x,c.y,PERF_R,inPerf?C.white:C.gold,inPerf?1:0.55+0.12*Math.sin(t*6),false);
   if(inPerf)glow(c.x,c.y,PERF_R+4,C.gold,0.4);else if(inGood)glow(c.x,c.y,GOOD_R,C.gold,0.12);}
  for(const a of S.attacks){
    if(!((a.state==='fly'&&S.now>=a.spawn)||a.state==='reflect'))continue;
    const q=orbPos(a),c=a.state==='reflect'?C.gold:KIND_COL[a.kind];
    glow(q.x+0.5,q.y+0.5,8,c,0.5); // 탄 몸통은 아래 화면 해상도 단계에서 그린다
  }
  for(const s of S.swings)arc(s.x,s.y,s.dir,5,9,1.0,s.c,1-s.t/0.12);
  for(const s of S.slashes)glow(s.x,s.y,14,C.gold,0.45*(1-s.t/0.22));
  for(const r of S.rings){o.strokeStyle=r.c;o.globalAlpha=1-r.t/0.25;o.lineWidth=1;o.beginPath();o.arc(r.x,r.y,2+r.t*50,0,Math.PI*2);o.stroke();o.globalAlpha=1;}
  for(const q of S.parts){o.globalAlpha=1-q.t/q.life;px(q.x,q.y,q.c);}o.globalAlpha=1;
  for(const s of S.souls){px(s.x,s.y,C.white);px(s.x,s.y+1,C.gold);glow(s.x,s.y,4,C.gold,0.5);}
  // split enemies
  for(const a of S.attacks){const sp=a.split;if(!sp||sp.t>=0.35)continue;const k=sp.t/0.35,nx=-Math.sin(sp.dir),ny=Math.cos(sp.dir),d=2+k*9,fw=k<0.12?C.white:null;
    o.globalAlpha=1-k*k;
    spr(ENEMY.slice(0,4),sp.x-4-nx*d+Math.cos(sp.dir)*k*5,sp.y-4-ny*d+Math.sin(sp.dir)*k*5,EPAL,{flip:a.ex>S.p.x,flash:fw});
    spr(ENEMY.slice(4),sp.x-4+nx*d+Math.cos(sp.dir)*k*3,sp.y-ny*0+ny*d,EPAL,{flip:a.ex>S.p.x,flash:fw});o.globalAlpha=1;}
  for(const m of S.smoke){const k=m.t/m.life,r=Math.round(m.r*(1+k));o.globalAlpha=0.75*(1-k);o.fillStyle=k<0.3?'#8048b8':'#432468';
    o.beginPath();o.arc(Math.round(m.x),Math.round(m.y),r,0,Math.PI*2);o.fill();}o.globalAlpha=1;
  if(S.fx.length&&pframe){PFX.clearFrame(pframe);for(const f of S.fx){f.draw(pframe,'back');f.draw(pframe,'front');}
    PFX.composite(pframe,pimg.data,null);fxx.putImageData(pimg,0,0);o.drawImage(fxc,0,0);}
  drawPlayer();   // the player always stays readable on top of hit effects
  // the cut line: a long, thick stroke through the enemy along the dash, on top of everything
  for(const s of S.slashes){const k=s.t/0.22,cx=Math.cos(s.dir),cy=Math.sin(s.dir),L=lerp(26,18,k),nx=-cy,ny=cx;
    const x0=s.x-cx*L,y0=s.y-cy*L,x1=s.x+cx*L*(k<0.08?k/0.08:1),y1=s.y+cy*L*(k<0.08?k/0.08:1);
    o.globalAlpha=1-k*k;
    if(k<0.6){line(x0+nx,y0+ny,x1+nx,y1+ny,C.gold);line(x0-nx,y0-ny,x1-nx,y1-ny,C.gold);}
    line(x0,y0,x1,y1,k<0.4?C.white:C.gold);o.globalAlpha=1;}
  for(const st of S.stars){const k=st.t/0.18,r=Math.round(lerp(3,6,k));o.globalAlpha=1-k;o.fillStyle=C.white;
    o.fillRect(Math.round(st.x)-r,Math.round(st.y),r*2+1,1);o.fillRect(Math.round(st.x),Math.round(st.y)-r,1,r*2+1);o.fillStyle=C.gold;o.fillRect(Math.round(st.x)-1,Math.round(st.y)-1,3,3);px(st.x,st.y,C.white);}o.globalAlpha=1;
  if(S.flash>0){o.globalAlpha=S.flashCol==='#000000'?0.45:0.3;o.fillStyle=S.flashCol;o.fillRect(0,0,W,H);o.globalAlpha=1;}
  // 남은 문제 막대 (마지막 바퀴는 분홍)
  if(S.qTotal){o.fillStyle='rgba(0,0,0,0.5)';o.fillRect(0,H-2,W,2);o.fillStyle=S.lap>=LAPS?C.fast:C.gold;o.fillRect(0,H-2,Math.round(W*(1-S.answered/S.qTotal)),2);}

  ctx.imageSmoothingEnabled=false;
  let sx=0,sy=0;if(S.shakeT>0){const k=S.shakeAmp*clamp(S.shakeT/(S.shakeDur||S.shakeT),0,1);sx=Math.round((Math.random()*2-1)*k);sy=S.shakeAmp<2?0:Math.round((Math.random()*2-1)*k*0.6);}
  ctx.fillStyle='#0b0814';ctx.fillRect(0,0,cv.width,cv.height);
  ctx.drawImage(off,sx*K,sy*K,W*K,H*K);
  // 탄: 픽셀 크기(K)는 그대로, 위치만 화면 픽셀 단위로. 초당 40px라 게임 픽셀 단위면 0.67칸씩 가서 한 칸·멈춤이 섞여 끊겨 보인다 (변경 12/5)
  const cell=(x,y,w,h,col,al)=>{ctx.globalAlpha=al;ctx.fillStyle=col;ctx.fillRect(Math.round((x+sx)*K),Math.round((y+sy)*K),w*K,h*K);};
  for(const a of S.attacks){if(!((a.state==='fly'&&S.now>=a.spawn)||a.state==='reflect'))continue;
    const q=orbPos(a),c=a.state==='reflect'?C.gold:KIND_COL[a.kind];
    if(a.state==='fly'&&q.dx!=null)for(let k=1;k<=3;k++)cell(q.x+q.dx*k*2,q.y+q.dy*k*2,1,1,c,0.7-k*0.18);
    cell(q.x-1,q.y-1,3,3,c,1);cell(q.x,q.y-2,1,1,c,1);cell(q.x,q.y+2,1,1,c,1);cell(q.x-2,q.y,1,1,c,1);cell(q.x+2,q.y,1,1,c,1);cell(q.x,q.y,1,1,C.white,1);}
  ctx.globalAlpha=1;
  ctx.textAlign='center';ctx.textBaseline='middle';
  // English words ride on the shots; crisp text over the pixel layer
  {const c=chest();ctx.lineJoin='round';ctx.font='700 '+Math.round(4.6*K)+'px "Noto Sans KR", system-ui, sans-serif';
   for(const a of S.attacks){const showing=(a.state==='fly'&&a.fired)||a.state==='reflect',telling=a.state==='fly'&&!a.fired&&a.placed&&S.now>a.spawn-0.35;
    if(!showing&&!telling)continue;const q=showing?orbPos(a):eBody(a),inR=a.state==='fly'&&showing&&Math.hypot(q.x-c.x,q.y-c.y)<=J_GOOD;
    ctx.globalAlpha=telling?0.6:1;
    const X=Math.round((q.x+0.5+sx)*K),Y=Math.round((q.y+0.5+(showing?0:-6)+sy)*K);ctx.lineWidth=K*1.2; // 날아가는 단어는 판정 위치(탄) 정중앙에: 보이는 대로 판정, 탄 몸통과 같은 중심, 화면 픽셀 단위로 매끄럽게 움직이되 흐려지지 않게 (12/4에 탄 아래로 옮겼다가 글자를 보고 누르면 0.15초 어긋나 되돌림)
    ctx.strokeStyle='#0b0814';ctx.strokeText(a.word,X,Y);
    ctx.fillStyle=a.state==='reflect'||inR?C.gold:'#ffffff';ctx.fillText(a.word,X,Y);}
   ctx.globalAlpha=1;
   if(S.q&&S.state==='play'){ctx.font=Math.round(5.2*K)+'px "Do Hyeon", "Noto Sans KR", sans-serif'; // 변경 12/5: 6.4→5.2, 탄을 덜 가리게
    const tw=ctx.measureText(S.q.m).width,pw=tw+K*6,ph=K*8;let X=Math.round(clamp((S.p.x+sx)*K,pw/2+K,W*K-pw/2-K)),Y=Math.round((S.p.y-24+sy)*K); // 화면 픽셀에 맞춰 글자가 흐려지지 않게
    if(S.p.y-24<AY0-4)Y=Math.round((S.p.y+11+sy)*K);
    const bx=X/K-sx,by=Y/K-sy,hw=pw/K/2+6,hh=ph/K/2+4; // 탄이나 단어가 말풍선 뒤에 오면 반투명하게
    if(S.attacks.some(a=>a.state==='fly'&&a.fired&&Math.abs(a.x-bx)<hw&&Math.abs(a.y-by)<hh))ctx.globalAlpha=0.35;
    ctx.fillStyle='rgba(11,8,20,0.9)';ctx.strokeStyle=C.gold;ctx.lineWidth=Math.max(1,K*0.5);
    ctx.beginPath();if(ctx.roundRect)ctx.roundRect(X-pw/2,Y-ph/2,pw,ph,K*2);else ctx.rect(X-pw/2,Y-ph/2,pw,ph);ctx.fill();ctx.stroke();
    ctx.fillStyle=C.white;ctx.fillText(S.q.m,X,Y+K*0.4);ctx.globalAlpha=1;}
   // F-03 단어=뜻 짝: 주인공 아래(말풍선은 위)라 겹치지 않음. 틀리면 빨간 테두리로 더 길게
   if(S.pair&&S.state==='play'){const P=S.pair,txt=P.w+' = '+P.m;ctx.globalAlpha=Math.min(1,(P.dur-P.t)/0.15);
    ctx.font='700 '+Math.round(5*K)+'px "Noto Sans KR", sans-serif';
    const pw=ctx.measureText(txt).width+K*6,ph=K*8,X=Math.round(clamp((P.x+sx)*K,pw/2+K,W*K-pw/2-K)),Y=Math.round(Math.min((P.y+27+sy)*K,(H-6)*K));
    ctx.fillStyle='rgba(11,8,20,0.92)';ctx.strokeStyle=P.bad?C.red:C.gold;ctx.lineWidth=Math.max(1,K*(P.bad?0.8:0.5));
    ctx.beginPath();if(ctx.roundRect)ctx.roundRect(X-pw/2,Y-ph/2,pw,ph,K*1.5);else ctx.rect(X-pw/2,Y-ph/2,pw,ph);ctx.fill();ctx.stroke();
    ctx.fillStyle=P.bad?'#ffb3b3':C.gold;ctx.fillText(txt,X,Y+K*0.3);ctx.globalAlpha=1;}}
  for(const tx of S.texts){ctx.globalAlpha=1-tx.t/0.6;ctx.font=(tx.big?Math.round(lerp(14,9,Math.min(1,tx.t/0.15))):tx.s==='PERFECT'?6:5)*K+'px "Press Start 2P", monospace';
    const y=Math.round((tx.y-tx.t*16)*K),x=Math.round(tx.x*K);ctx.fillStyle='#0b0814';ctx.fillText(tx.s,x+K*0.6,y+K*0.6);ctx.fillStyle=tx.c;ctx.fillText(tx.s,x,y);}
  ctx.globalAlpha=1;
  if(S.tapHint&&S.state==='play'){const c=chest();ctx.font=6*K+'px "Press Start 2P", monospace';ctx.fillStyle='#0b0814';ctx.fillText('TAP!',c.x*K+K*0.6,(c.y+PERF_R+9)*K+K*0.6);ctx.fillStyle=C.white;ctx.fillText('TAP!',c.x*K,(c.y+PERF_R+9)*K);}
  if(S.state==='play'&&S.now<1.2){ctx.font=8*K+'px "Press Start 2P", monospace';ctx.fillStyle=C.gold;ctx.globalAlpha=1-S.now/1.2;ctx.fillText(S.now<0.6?'READY':'GO!',W*K/2,(AY0+18)*K);ctx.globalAlpha=1;}
}

// ---- HUD ----
const el=id=>document.getElementById(id);
let lastHud='';
function hud(){const tut=S.mode==='tutorial',s=S.score.toLocaleString(),c=S.combo+' ×'+mult(),endless=S.mode==='endless',
  lp=tut?tutStage(Math.max(0,S.qn-1))+'/3':endless?'♥'.repeat(Math.max(0,S.lives))+'♡'.repeat(LIVES-Math.max(0,S.lives)):Math.max(1,S.lap)+'/'+LAPS;
  {const h=S.state!=='play';if(el('pauseBtn').hidden!==h)el('pauseBtn').hidden=h;} // 바뀔 때만 DOM을 건드림
  const key=S.mode+s+c+lp;if(key===lastHud)return;lastHud=key;el('score').textContent=s;el('combo').textContent=c;el('lap').textContent=lp;el('combo').style.color=tierOf(S.combo)?TIER_COL[tierOf(S.combo)]:''; // F-23 콤보 단계 색
  for(const id of ['score','combo'])el(id).parentNode.style.visibility=tut?'hidden':''; // 튜토리얼은 점수 없음
  el('lapLabel').textContent=tut?'단계':endless?'체력':'바퀴';}

// ---- F-11 기기 ID·닉네임 (로그인 없음) ----
const lsGet=k=>{try{return localStorage.getItem(k)}catch(e){return null}},lsSet=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
const WEIGHTS=(()=>{try{return JSON.parse(lsGet('wp-weights'))||{}}catch(e){return {}}})(); // F-06 단어별 가중치, 판이 끝나도 유지
const DEVICE=lsGet('wp-device')||(()=>{const id=crypto.randomUUID();lsSet('wp-device',id);return id;})();
const newKey=()=>crypto.randomUUID(); // F-13 판 고유 키: "다시 시도"로 같은 판이 두 번 저장되지 않게
async function api(path,opt={}){
  const r=await fetch(path,{...opt,headers:{'Content-Type':'application/json','X-Device-Id':DEVICE}});
  if(!r.ok)throw Object.assign(new Error(path+' '+r.status),{status:r.status});return r.json();
}

// ---- flow ----
const PAGE_T0=performance.now();let played=false,isRetry=false,lastRun=null;
function start(mode='daily'){if(mode==='daily'&&!DAILY){loadDaily();return;}audio();if(pendingSetup)setup();reset(mode);S.p.x=CX;S.p.y=CY;S.state='play';
  // F-16: 페이지를 열고 첫 판까지 걸린 시간은 첫 판에만, 다시하기 여부는 판마다
  S.startedAt=new Date().toISOString();S.firstPlayMs=played?null:Math.round(performance.now()-PAGE_T0);S.retry=isRetry;played=true;isRetry=false;
  show(null);el('copyField').hidden=true;el('copyBtn').textContent='기록 복사';el('shareBtn').textContent='이미지';lastHud='';}
let overAt=0;
// ---- F-22 일시정지·나가기. 데일리에서 나가면 지금까지의 기록으로 판을 끝낸다(첫 판이면 그 점수로 랭킹 반영) ----
function pause(){if(S.state!=='play'||S.paused)return;S.paused=true;if(ac&&ac.state==='running')ac.suspend();
  el('pauseNote').textContent=S.mode==='daily'?(S.retry?'나가면 이 판은 여기서 끝나요 (연습 판, 랭킹 미반영)':'나가면 이 판이 오늘의 첫 판으로 기록돼요. 지금까지 점수로 랭킹에 반영돼요'):S.mode==='endless'?'나가면 지금까지 기록으로 결과를 보여줘요':'나가면 튜토리얼을 건너뛰어요';
  show('ovPause');el('resumeBtn').focus({preventScroll:true});}
function resume(){if(!S.paused)return;S.paused=false;show(null);if(ac&&ac.state==='suspended')ac.resume();}
function quit(){if(!S.paused)return;S.paused=false;if(ac&&ac.state==='suspended')ac.resume();show(null);
  if(S.mode==='tutorial'){S.state='ready';stopAllFly();lsSet('wp-tutorial','1');el('guide').hidden=true;S.cue=null;showReadyBest();show('ovReady');return;}
  S.quit=true;showResults();}
el('pauseBtn').addEventListener('click',e=>{e.stopPropagation();pause();});
el('pauseBtn').addEventListener('pointerdown',e=>e.stopPropagation());
el('resumeBtn').addEventListener('click',resume);el('quitBtn').addEventListener('click',quit);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();}); // 다른 앱으로 가면 자동 일시정지
// ---- F-21 데일리 단어 미리보기: 10개를 먼저 보고(10초, 건너뛰기 가능) 시작. 1바퀴가 찍기가 아니라 떠올리기가 되게 ----
// 무한 모드도 시작 전에 고른 단어를 훑어본다. 단어가 많을 수 있어 자동 시작 없이 목록만 스크롤 (변경 12/5)
const PREVIEW_SEC=10;let pvTimer=null,pvMode='daily',pvBackTo='ovReady';
function stopPreview(){clearInterval(pvTimer);pvTimer=null;}
function preview(mode='daily',backTo='ovReady'){if(mode==='daily'&&!DAILY){loadDaily();return;}audio();stopPreview();pvMode=mode;pvBackTo=backTo;
  const ul=el('pvList'),words=mode==='daily'?DAILY.words:POOL;ul.textContent='';
  el('pvTitle').textContent=mode==='daily'?'오늘의 단어':'이번 판 단어 '+words.length+'개';
  el('pvNote').textContent=mode==='daily'?'한 번 훑어보고 시작해요':'틀린 단어는 더 자주 나와요';ul.style.maxHeight=mode==='daily'?'':'50vh';
  for(const w of words){const li=document.createElement('li'),b=document.createElement('b'),sp=document.createElement('span');b.textContent=w.word;sp.textContent=w.meaning;li.append(b,sp);ul.appendChild(li);}
  if(mode!=='daily'){const b=el('pvStart');b.textContent='START';show('ovPreview');ul.scrollTop=0;b.focus({preventScroll:true});return;}
  let left=PREVIEW_SEC;const b=el('pvStart'),tick=()=>{b.textContent='START '+left;};tick();show('ovPreview');b.focus({preventScroll:true});
  pvTimer=setInterval(()=>{if(--left<=0){stopPreview();start('daily');}else tick();},1000);}
el('pvStart').addEventListener('click',()=>{stopPreview();start(pvMode);});
el('pvBack').addEventListener('click',()=>{stopPreview();isRetry=false;S.state='ready';if(pvBackTo==='ovReady')showReadyBest();show(pvBackTo);});
async function startTutorial(){
  if(!TUT){const b=el('tutBtn');b.disabled=true;
    try{TUT=(await api('/api/words?sets=0')).words;}catch(e){el('bestReady').textContent='튜토리얼 단어를 불러오지 못했어요. 다시 눌러 주세요.';el('ovReady').hidden=false;}
    b.disabled=false;if(!TUT)return;}
  start('tutorial');
}
function finishTutorial(){ // 끝나면 홈으로. 다음 방문부터 자동으로 뜨지 않음
  S.state='ready';stopAllFly();lsSet('wp-tutorial','1');el('guide').hidden=true;
  api('/api/runs',{method:'POST',body:JSON.stringify({runKey:newKey(),mode:'tutorial',date:DAILY?DAILY.date:undefined,events:S.events,
    startedAt:S.startedAt,endedAt:new Date().toISOString(),firstPlayMs:S.firstPlayMs,retry:false})}).catch(()=>{});
  el('bestReady').textContent='튜토리얼 완료. 이제 오늘의 데일리를 해 보세요';el('ovReady').hidden=false;el('startBtn').focus({preventScroll:true});
}
function showResults(){
  if(S.mode==='tutorial')return finishTutorial();
  S.state='over';stopAllFly();overAt=performance.now();if(pendingSetup)setup();
  const endedAt=new Date().toISOString(),sec=(Date.parse(endedAt)-Date.parse(S.startedAt))/1000;
  const endless=S.mode==='endless';
  if(endless)lsSet('wp-weights',JSON.stringify(WEIGHTS));else save(bestKey(),Math.max(load(bestKey()),S.score));
  // F-10 결과: 점수, PERFECT·GOOD·오답 수, 소요 시간, 이번 판 오답 전체(판 기록과 같은 순서)
  el('overTitle').textContent=(endless?'무한 모드 종료 (':S.quit?'데일리 중단 (':'데일리 완주 (')+S.answered+'문제)';
  // F-06 내 최고 기록 갱신 표시 (기기에 저장)
  let bm='';if(endless){const b=load('wp-endless-best');if(S.score>b){save('wp-endless-best',S.score);bm=b?'최고 기록 갱신 (이전 '+b.toLocaleString()+'점)':'첫 기록';}else bm='내 최고 기록 '+b.toLocaleString()+'점';}
  el('bestMsg').textContent=bm;el('nickForm').hidden=endless;
  el('finalScore').textContent=S.score.toLocaleString();
  {const g=grade(S.events),b=el('grade');b.hidden=!g;if(g){b.textContent=g;b.className='grade g'+g;void b.offsetWidth;b.classList.add('stamp');}} // F-24 결과 등급 도장
  el('sPerfect').textContent=S.perfect;el('sGood').textContent=S.good;el('sMiss').textContent=S.missN;el('sWrong').textContent=S.wrongN; // 놓침은 손(타이밍), 잘못 벰은 머리(뜻 혼동)
  {const a=accuracy(S.events);el('sAcc').textContent=pct(a)+'% ('+a.ok+'/'+a.n+')';} // F-18 문제 단위 정답률
  el('sTime').textContent=Math.floor(sec/60)+':'+String(Math.round(sec%60)).padStart(2,'0');
  {const rv=el('review');rv.textContent='';
   if(!S.review.length){const li=document.createElement('li');li.className='empty';li.textContent='틀린 단어 없음';rv.appendChild(li);}
   for(const x of S.review){const li=document.createElement('li'),b=document.createElement('b'),sp=document.createElement('span'),sm=document.createElement('small');
     b.textContent=x.w;sp.textContent=x.m;sm.textContent=x.note;li.append(b,sp,sm);rv.appendChild(li);}}
  el('nickInput').value=lsGet('wp-nick')||'';el('rankBox').hidden=true;
  show('ovOver');el('againBtn').focus({preventScroll:true});
  // F-13: 점수가 아니라 문제별 기록을 보낸다
  lastRun={runKey:newKey(),quit:!!S.quit,mode:S.mode,date:DAILY?DAILY.date:undefined,events:S.events,startedAt:S.startedAt,endedAt,firstPlayMs:S.firstPlayMs,retry:S.retry};
  submitRun();
}
async function submitRun(){
  el('saveMsg').textContent='기록 저장 중…';el('retrySave').hidden=true;
  try{const r=await api('/api/runs',{method:'POST',body:JSON.stringify(lastRun)});
    if(lastRun.mode!=='daily'){el('saveMsg').textContent='기록을 저장했어요';return;}
    el('saveMsg').textContent=r.counted?'오늘의 랭킹에 반영됐어요':'연습 판, 랭킹 미반영 (랭킹은 하루 첫 판만)';
    loadRanking();}
  catch(e){if(e.status===422||e.status===400){el('saveMsg').textContent='기록이 올바르지 않아 저장하지 않았어요';return;} // F-13 거절·형식 오류는 다시 보내도 같음
    el('saveMsg').textContent='';el('retrySave').hidden=false;} // F-10: 저장 실패해도 결과는 그대로
}
async function loadRanking(p='rank'){ // F-14. p='rank'는 결과 화면, 'rk'는 홈의 랭킹 화면
  try{const r=await api('/api/ranking?date='+DAILY.date),ol=el(p+'List');ol.textContent='';
    r.top.forEach((x,i)=>{const li=document.createElement('li');
      for(const [tag,txt] of [['b',(i+1)+'위'],['span',x.nickname],['span',x.score.toLocaleString()],['small',(x.ms/1000).toFixed(1)+'초']]){const c=document.createElement(tag);c.textContent=txt;li.appendChild(c);}
      if(r.me&&r.me.rank===i+1)li.className='me';ol.appendChild(li);});
    if(!r.top.length){const li=document.createElement('li');li.textContent='아직 기록이 없어요';ol.appendChild(li);}
    el(p+'Me').textContent=r.me?'내 순위 '+r.me.rank+'위 · '+r.me.score.toLocaleString()+'점':'';
    if(p==='rank')el('rankBox').hidden=false;}
  catch(e){if(p==='rk')el('rkMe').textContent='랭킹을 불러오지 못했어요';}
}
el('rankHome').addEventListener('click',async()=>{show('ovRank');el('rkList').textContent='';el('rkMe').textContent='불러오는 중…';
  if(!DAILY)await loadDaily();
  if(!DAILY){el('rkMe').textContent='오늘의 단어를 불러오지 못했어요';return;}
  el('rkDate').textContent=DAILY.date+' · 하루 첫 판만 반영';loadRanking('rk');});
el('nickForm').addEventListener('submit',async e=>{
  e.preventDefault();const n=el('nickInput').value.trim(),len=[...n].length;
  if(len<2||len>12){el('saveMsg').textContent='닉네임은 2~12자로 정해 주세요';return;}
  try{await api('/api/me',{method:'PUT',body:JSON.stringify({nickname:n})});lsSet('wp-nick',n);el('saveMsg').textContent='닉네임을 저장했어요';loadRanking();}
  catch(err){el('saveMsg').textContent='닉네임 저장 실패, 다시 시도해 주세요';}
});
el('retrySave').addEventListener('click',submitRun);
el('startBtn').addEventListener('click',()=>preview());
el('tutBtn').addEventListener('click',startTutorial);
el('againBtn').addEventListener('click',()=>{if(performance.now()-overAt>400){isRetry=true;S.mode==='daily'?preview():start(S.mode);}});
el('homeBtn').addEventListener('click',()=>{S.state='ready';showReadyBest();show('ovReady');});
const shareText=()=>'WORD PARRY · '+(S.mode==='endless'?'무한 모드':DAILY.date+' 데일리')+' · '+S.score.toLocaleString()+'점 · 맞힌 단어 '+S.correctN+' · PERFECT '+S.perfect;
el('copyBtn').addEventListener('click',()=>{
  const txt=shareText();
  const fb=()=>{const f=el('copyField');f.hidden=false;f.value=txt;f.select();el('copyBtn').textContent='직접 복사하세요';};
  try{navigator.clipboard.writeText(txt).then(()=>{el('copyBtn').textContent='복사됨';},fb);}catch(e){fb();}
});
// ---- F-20 결과 공유 이미지: 결과 화면과 같은 숫자로 카드를 그려 PNG로 공유하거나 내려받는다 ----
async function shareCard(){
  const cw=720,chh=960,c=document.createElement('canvas');c.width=cw;c.height=chh;const g=c.getContext('2d');
  const PX='"Press Start 2P", monospace',KR='"Noto Sans KR", sans-serif',HD='"Do Hyeon", "Noto Sans KR", sans-serif';
  try{await Promise.all(['40px '+PX,'700 30px '+KR,'40px '+HD].map(f=>document.fonts.load(f)));}catch(e){}
  g.fillStyle='#0b0814';g.fillRect(0,0,cw,chh);g.strokeStyle='#3a3258';g.lineWidth=8;g.strokeRect(20,20,cw-40,chh-40);
  const t=(s,x,y,font,col,al='center')=>{g.font=font;g.fillStyle=col;g.textAlign=al;g.fillText(s,x,y);};
  g.textBaseline='alphabetic';
  t('WORD PARRY',cw/2+4,150,'48px '+PX,'#7a2f4f');t('WORD PARRY',cw/2,144,'48px '+PX,'#ffe28a');
  t(S.mode==='endless'?'ENDLESS':'DAILY #'+DAILY.date,cw/2,210,'22px '+PX,'#9d94b8');
  t('SCORE',cw/2,310,'22px '+PX,'#9d94b8');t(S.score.toLocaleString(),cw/2,400,'72px '+PX,'#ece6f7');
  const a=accuracy(S.events);t('정답률 '+pct(a)+'% ('+a.ok+'/'+a.n+')',cw/2,480,'44px '+HD,'#ffe28a');
  {const gr=grade(S.events);if(gr){g.save();g.translate(cw-150,330);g.rotate(-0.2);g.strokeStyle=GRADE_COL[gr];g.lineWidth=8;g.strokeRect(-62,-62,124,124);t(gr,0,34,'84px '+PX,GRADE_COL[gr]);g.restore();}} // F-24 등급 도장
  const sec=Math.round((Date.parse(lastRun.endedAt)-Date.parse(lastRun.startedAt))/1000);
  const cells=[['PERFECT',S.perfect],['GOOD',S.good],['놓침',S.missN],['잘못 벰',S.wrongN],['최고 콤보',S.maxCombo],['소요 시간',Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0')]];
  cells.forEach(([k,v],i)=>{const x=i%2?cw*0.72:cw*0.28,y=580+Math.floor(i/2)*110;t(k,x,y,'700 26px '+KR,'#9d94b8');t(String(v),x,y+50,'32px '+PX,'#ece6f7');});
  t(location.host,cw/2,chh-60,'700 24px '+KR,'#9d94b8');
  const blob=await new Promise(r=>c.toBlob(r,'image/png'));if(!blob)throw new Error('toBlob');
  const name='wordparry-'+(S.mode==='endless'?'endless':DAILY.date)+'.png',file=new File([blob],name,{type:'image/png'});
  if(navigator.canShare&&navigator.canShare({files:[file]})){
    try{await navigator.share({files:[file],text:shareText()});return '공유됨';}catch(e){if(e.name==='AbortError')return '';}}
  const u=URL.createObjectURL(blob),ln=document.createElement('a');ln.href=u;ln.download=name;document.body.appendChild(ln);ln.click();ln.remove();
  setTimeout(()=>URL.revokeObjectURL(u),1000);return '저장됨';}
el('shareBtn').addEventListener('click',async()=>{const b=el('shareBtn');b.disabled=true;
  try{const m=await shareCard();if(m)b.textContent=m;}catch(e){b.textContent='실패';}
  b.disabled=false;});
el('stage').addEventListener('pointerdown',e=>{if(S.state==='play'){e.preventDefault();if(DEBUG)DBG.pend=e.timeStamp;audio();press();}});
window.addEventListener('keydown',e=>{
  if(e.code!=='Space'&&e.code!=='Enter')return;
  if(e.target&&(e.target.tagName==='BUTTON'||e.target.tagName==='INPUT'||e.target.tagName==='TEXTAREA')&&S.state!=='play')return; // 닉네임 입력 중엔 무시
  e.preventDefault();if(e.repeat)return;
  if(S.state==='play')press();
  else if(!el('ovPreview').hidden){stopPreview();start(pvMode);}
  else if(S.state==='ready'&&el('ovReady').hidden===false)preview();
  else if(S.state==='over'&&!el('ovOver').hidden&&performance.now()-overAt>500){isRetry=true;S.mode==='daily'?preview():start(S.mode);}
});

// ---- F-07 범위 선택, F-08 단어장 편집 (저장은 F-15 /api/decks) ----
let POOL=[],DECKS=[],editing=null;const SEL_SETS=new Set(),SEL_DECKS=new Set();
function show(id){for(const o of ['ovReady','ovOver','ovRange','ovDecks','ovDeck','ovStats','ovPreview','ovPause','ovRank'])el(o).hidden=o!==id;}
const press_=(b,on)=>b.setAttribute('aria-pressed',on?'true':'false');
for(let i=1;i<=30;i++){const b=document.createElement('button');b.type='button';b.textContent=(i*10-9)+'~'+i*10;press_(b,false);
  b.addEventListener('click',()=>{SEL_SETS.has(i)?SEL_SETS.delete(i):SEL_SETS.add(i);press_(b,SEL_SETS.has(i));rangeCount();});el('setGrid').appendChild(b);}
function rangeCount(){ // 고른 단어가 4개 미만이면 시작 버튼을 끄고 이유를 보여준다
  const n=SEL_SETS.size*10+DECKS.filter(d=>SEL_DECKS.has(d.id)).reduce((s,d)=>s+d.items.length,0);
  el('endlessBtn').disabled=n<DECK_MIN;el('rangeMsg').textContent=n<DECK_MIN?'세트를 골라 주세요':n+'단어';}
function renderDecks(){
  for(const id of [...SEL_DECKS])if(!DECKS.some(d=>d.id===id))SEL_DECKS.delete(id);
  // 무한 모드 범위 선택: 고르기만. 단어장이 없으면 칸을 숨긴다
  const pk=el('deckPick');pk.textContent='';el('rangeDecks').hidden=!DECKS.length;
  for(const d of DECKS){const b=document.createElement('button');b.type='button';b.className='pick';b.textContent=d.name+' ('+d.items.length+')';press_(b,SEL_DECKS.has(d.id));
    b.addEventListener('click',()=>{SEL_DECKS.has(d.id)?SEL_DECKS.delete(d.id):SEL_DECKS.add(d.id);press_(b,SEL_DECKS.has(d.id));rangeCount();});pk.appendChild(b);}
  // 내 단어장 화면: 관리(편집)
  const ul=el('deckList');ul.textContent='';
  if(!DECKS.length){const li=document.createElement('li');li.className='empty';li.textContent='아직 없어요';ul.appendChild(li);}
  for(const d of DECKS){const li=document.createElement('li'),n=document.createElement('span'),c=document.createElement('small'),e=document.createElement('button');
    n.className='name';n.textContent=d.name;c.textContent=d.items.length+'개';e.type='button';e.className='edit';e.textContent='편집';e.setAttribute('aria-label',d.name+' 편집');
    e.addEventListener('click',()=>openDeck(d));li.append(n,c,e);ul.appendChild(li);}
  rangeCount();}
async function loadDecks(){renderDecks();
  try{DECKS=(await api('/api/decks')).decks;renderDecks();}catch(e){el('rangeMsg').textContent=el('decksMsg').textContent='내 단어장을 불러오지 못했어요';}}
el('endlessHome').addEventListener('click',()=>{show('ovRange');loadDecks();});
el('deckHome').addEventListener('click',()=>{el('decksMsg').textContent='';show('ovDecks');loadDecks();});
for(const id of ['rangeBack','decksBack','statsBack','rankBack'])el(id).addEventListener('click',()=>{showReadyBest();show('ovReady');});
// ---- F-19 내 기록: 누적·모드별·최근 7일 정답률, 자주 틀리는 단어로 복습 ----
let WEAK=[];
const accTxt=a=>a.n?pct(a)+'% ('+a.ok+'/'+a.n+')':'-';
async function loadStats(){
  el('statsMsg').textContent='불러오는 중…';el('reviewBtn').disabled=true;
  try{const r=await api('/api/stats');
    el('stTotal').textContent=accTxt(r.total);el('stDaily').textContent=accTxt(r.modes.daily);el('stEndless').textContent=accTxt(r.modes.endless);
    const dd=el('stDays');dd.textContent='';
    for(const d of r.days){const c=document.createElement('div'),bar=document.createElement('div'),i=document.createElement('i'),s=document.createElement('small');
      bar.className='bar';i.style.height=pct(d)+'%';s.textContent=d.n?pct(d)+'%':'-';bar.appendChild(i);
      const day=document.createElement('small');day.textContent=+d.date.slice(8);c.title=d.date;c.append(bar,s,day);dd.appendChild(c);}
    const ul=el('stWeak');ul.textContent='';WEAK=r.weak.filter(w=>w.meaning);
    if(!r.weak.length){const li=document.createElement('li');li.className='empty';li.textContent=r.total.n?'틀린 단어 없음':'아직 기록이 없어요';ul.appendChild(li);}
    for(const w of r.weak){const li=document.createElement('li'),b=document.createElement('b'),sp=document.createElement('span'),sm=document.createElement('small');
      b.textContent=w.word;sp.textContent=w.meaning;sm.textContent=(w.n-w.ok)+'번 틀림';li.append(b,sp,sm);ul.appendChild(li);}
    el('reviewBtn').disabled=WEAK.length<DECK_MIN;
    el('statsMsg').textContent=!r.total.n?'데일리나 무한 모드를 한 판 하면 기록이 쌓여요':WEAK.length<DECK_MIN?'틀린 단어가 4개 이상이면 복습할 수 있어요':'';}
  catch(e){el('statsMsg').textContent='기록을 불러오지 못했어요';}}
el('statsHome').addEventListener('click',()=>{show('ovStats');loadStats();});
el('reviewBtn').addEventListener('click',()=>{if(WEAK.length<DECK_MIN)return;POOL=WEAK.map(w=>({word:w.word,meaning:w.meaning}));isRetry=false;preview('endless','ovStats');});
el('endlessBtn').addEventListener('click',async()=>{const b=el('endlessBtn');b.disabled=true;
  try{const sets=[...SEL_SETS].sort((a,b)=>a-b),ws=sets.length?(await api('/api/words?sets='+sets.join(','))).words:[];
    const seen=new Set();POOL=[];
    for(const x of [...ws,...DECKS.filter(d=>SEL_DECKS.has(d.id)).flatMap(d=>d.items)]){const k=x.word.toLowerCase();if(!seen.has(k)){seen.add(k);POOL.push({word:x.word,meaning:x.meaning});}}
    if(POOL.length<DECK_MIN)el('rangeMsg').textContent='겹치는 단어를 빼면 '+POOL.length+'개예요. 4개 이상 골라 주세요';
    else{isRetry=false;preview('endless','ovRange');}}
  catch(e){el('rangeMsg').textContent='단어를 불러오지 못했어요. 다시 눌러 주세요';}
  b.disabled=false;});
function openDeck(d){editing=d||null;show('ovDeck');el('deckTitle').textContent=d?'단어장 편집':'새 단어장';
  el('deckName').value=d?d.name:'';el('deckText').value=d?d.items.map(x=>x.word+', '+x.meaning).join('\n'):'';el('deckDel').hidden=!d;deckCheck();el('deckName').focus({preventScroll:true});}
function deckCheck(){ // 붙여넣는 동안 바로 개수와 건너뛴 줄을 보여준다
  const {items,skipped}=parseDeck(el('deckText').value),n=items.length,name=el('deckName').value.trim(),ok=n>=DECK_MIN&&n<=DECK_MAX&&!!name;
  el('deckSave').disabled=!ok;
  el('deckMsg').textContent='단어 '+n+'개'+(skipped?' · '+skipped+'줄 건너뜀':'')+(n<DECK_MIN?' · 4개 이상 필요':n>DECK_MAX?' · 최대 200개':'')+(name?'':' · 이름을 적어 주세요');
  return ok?items:null;}
el('deckText').addEventListener('input',deckCheck);el('deckName').addEventListener('input',deckCheck);
el('newDeckBtn').addEventListener('click',()=>openDeck(null));
el('deckSave').addEventListener('click',async()=>{const items=deckCheck();if(!items)return;el('deckSave').disabled=true;
  try{DECKS=(await api('/api/decks',{method:'POST',body:JSON.stringify({id:editing?editing.id:undefined,name:el('deckName').value.trim(),items})})).decks;
    show('ovDecks');renderDecks();el('decksMsg').textContent='저장했어요';}
  catch(e){el('deckMsg').textContent='저장 실패, 다시 시도해 주세요';el('deckSave').disabled=false;}});
el('deckDel').addEventListener('click',async()=>{if(!editing||!confirm('"'+editing.name+'" 단어장을 삭제할까요?'))return;
  try{DECKS=(await api('/api/decks?id='+editing.id,{method:'DELETE'})).decks;show('ovDecks');renderDecks();el('decksMsg').textContent='삭제했어요';}
  catch(e){el('deckMsg').textContent='삭제 실패, 다시 시도해 주세요';}});
el('deckCancel').addEventListener('click',()=>show('ovDecks'));

loadDaily();
if(!lsGet('wp-tutorial')){el('ovReady').hidden=true;startTutorial();} // F-09 첫 방문이면 자동 시작
let last=performance.now();
// ?debug: FPS, 탭 → 다음 화면 갱신까지 지연(ms), 소리 출력 지연(ms). 입력이 늦게 느껴지는 원인을 재기 위한 것
const DEBUG=/[?&]debug/.test(location.search),DBG={fps:60,tap:0,slow:0,pend:null};
function debugDraw(){if(!DEBUG)return;const lat=ac?Math.round(((ac.baseLatency||0)+(ac.outputLatency||0))*1000):'-';
  ctx.font=Math.round(4*K)+'px monospace';ctx.textAlign='left';ctx.textBaseline='top';ctx.fillStyle='rgba(0,0,0,.7)';ctx.fillRect(0,(H-12)*K,W*K,10*K);
  ctx.fillStyle='#7ee08a';ctx.fillText('fps '+Math.round(DBG.fps)+' · tap '+DBG.tap+'ms · audio '+lat+'ms · slow '+DBG.slow,2*K,(H-11)*K);}
function loop(t){const ms=t-last,dt=Math.min(0.05,ms/1000);last=t;
  if(DEBUG){DBG.fps=DBG.fps*0.9+100/Math.max(1,ms);if(ms>50)DBG.slow++;if(DBG.pend!=null){DBG.tap=Math.round(t-DBG.pend);DBG.pend=null;}}
  update(dt);const idle=(S.state!=='play'&&S.state!=='ending')||S.paused;if(!idle||!drewIdle){render();drewIdle=idle;} // 메뉴·일시정지 중엔 다시 그리지 않음: 폰 발열로 인한 성능 저하 방지
  hud();debugDraw();requestAnimationFrame(loop);}
requestAnimationFrame(loop);
})();
