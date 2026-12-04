const $=id=>document.getElementById(id);
const W=40,H=10,T=32,R=5,CD=2;
const cv=$('c'),X=cv.getContext('2d');
// screen is 1120x560; the world is drawn 1.75x bigger and scrolls to follow you (20 of the 40 tiles are visible)
const LW=1120,LH=560,K=1.75,VWP=LW/K,DPR=Math.min((typeof window!=='undefined'&&window.devicePixelRatio)||1,2);
cv.width=LW*DPR;cv.height=LH*DPR;
let camx=0,lc=null,lcx=null;try{lc=document.createElement('canvas');lc.width=W;lc.height=H;lcx=lc.getContext('2d')}catch(e){}
function buildLight(){if(!lcx||!br)return;const d=lcx.createImageData(W,H);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=(y*W+x)*4,v=Math.min(1,br[y][x]*1.2);d.data[i]=th.lamp[0];d.data[i+1]=th.lamp[1];d.data[i+2]=th.lamp[2];d.data[i+3]=Math.round(v*v*118+v*22)}
 lcx.putImageData(d,0,0)}
// All game rules run in the C++ program. This page only draws what C++ sends and sends back key presses.
let st=null,g,br,dg,P,S,sv,tre,gs=[],state='idle',vp={x:0,y:0},parts=[],shake=0,busy=false,paused=false,pf={x:0,y:1},pph=0,snd=true,ac=null;
let banner=null,flash=0,pings=[],cz=null;
const dust=Array.from({length:30},()=>({x:Math.random()*1280,y:Math.random()*320,s:.2+Math.random()*.4,r:1+Math.random()*1.5}));
function sfx(t){if(!snd)return;try{ac=ac||new(window.AudioContext||window.webkitAudioContext)();const n=ac.currentTime;
 const tone=(f1,f2,d,ty,v)=>{const o=ac.createOscillator(),g=ac.createGain();o.type=ty;o.frequency.setValueAtTime(f1,n);o.frequency.exponentialRampToValueAtTime(f2,n+d);g.gain.setValueAtTime(v,n);g.gain.exponentialRampToValueAtTime(.001,n+d);o.connect(g);g.connect(ac.destination);o.start(n);o.stop(n+d)};
 if(t==='swap')tone(220,880,.25,'sine',.09);else if(t==='gem')tone(660,1320,.2,'triangle',.09);else if(t==='alert')tone(320,140,.35,'sawtooth',.06);
 else if(t==='pebble')tone(900,300,.08,'square',.04);else if(t==='key'){tone(880,1760,.12,'triangle',.08);setTimeout(()=>tone(1320,2640,.12,'triangle',.06),90)}else if(t==='door')tone(140,70,.3,'square',.07);else if(t==='alarm'){tone(900,500,.18,'square',.07);setTimeout(()=>tone(900,500,.18,'square',.07),220)}else if(t==='win')tone(523,1568,.6,'triangle',.09);else if(t==='lose')tone(220,50,.7,'sawtooth',.07);else if(t==='leap')tone(300,760,.2,'triangle',.07);else if(t==='smoke')tone(240,70,.5,'sawtooth',.035);else if(t==='decoy'){tone(500,900,.1,'square',.05);setTimeout(()=>tone(700,1100,.1,'square',.04),110)}else if(t==='plate'){tone(300,600,.12,'square',.08);setTimeout(()=>tone(600,1000,.2,'triangle',.07),120)}else if(t==='page')tone(700,1500,.3,'sine',.07);else if(t==='step')tone(120,70,.05,'triangle',.03)}catch(e){}}
let dr=null,jump=null;
// Background music: slow, soft "haunted chords" made live with Web Audio (no audio files).
// Change the notes in CHORDS, the speed in BAR (seconds per chord) or the volume in MUSIC_VOL.
const CHORDS=[[220,261.6,329.6],[174.6,220,261.6],[261.6,329.6,392],[196,246.9,293.7]],BAR=4,MUSIC_VOL=.45;
function drone(on){try{
 if(!on){if(dr){const d=dr;dr=null;clearInterval(d.timer);d.m.gain.setTargetAtTime(0,ac.currentTime,.25);setTimeout(()=>{try{d.m.disconnect()}catch(e){}},1200)}return}
 ac=ac||new(window.AudioContext||window.webkitAudioContext)();if(dr)return;
 if(ac.state==='suspended')ac.resume();
 const m=ac.createGain(),f=ac.createBiquadFilter();m.gain.value=0;m.gain.setTargetAtTime(MUSIC_VOL,ac.currentTime,.8);f.type='lowpass';f.frequency.value=700;f.connect(m);m.connect(ac.destination);
 let next=ac.currentTime+.1,i=0;
 const run=()=>{while(next<ac.currentTime+.5){const t=next;CHORDS[i%CHORDS.length].forEach(fr=>[-7,7].forEach(dt=>{const o=ac.createOscillator(),g=ac.createGain();o.type='sawtooth';o.frequency.value=fr/2;o.detune.value=dt;
   g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.07,t+1.4);g.gain.linearRampToValueAtTime(0,t+BAR+.2);o.connect(g);g.connect(f);o.start(t);o.stop(t+BAR+.3)}));i++;next+=BAR}};
 run();dr={m,timer:setInterval(run,100)}}catch(e){}}
['pointerdown','keydown'].forEach(ev=>document.addEventListener(ev,()=>{if(snd)drone(true)},{once:true}));

function burst(p,c){for(let i=0;i<18;i++)parts.push({x:p.x*T+T/2,y:p.y*T+T/2,vx:(Math.random()-.5)*6,vy:(Math.random()-.5)*6,l:1,c})}
function show(h,p,b,fn){const o=$('ov');o.innerHTML='<div class="card"><h2>'+h+'</h2><div class="pp">'+p+'</div><button id="go">'+b+'</button></div>';o.hidden=false;$('go').onclick=fn||start;$('go').focus()}
function rules(first){Story.cancel();const cf=(st&&st.cfg)||{swap:2,leap:2,dark:1,cam:4,hound:4,smoke:7,hints:5,pebbles:5};const o=$('ov');paused=!first;
 o.innerHTML='<div class="card wide"><h2>Shadow Swap</h2><p class="sub">A stealth heist. Steal the gem and slip out before the guards catch you.</p><div class="rules">'
 +'<div><h3>Goal</h3><p>Grab the <b>gold gem</b>, then reach the <b>green exit door</b>. It only opens once you hold the gem. On some levels the gem sits behind a <b>locked door</b>: find the <b>key</b> first.</p></div>'
 +'<div><h3>Moving</h3><p><b>W A S D</b> or the arrow keys. Every action is one turn, and the guards move after you. <b>Z</b> waits a turn.</p></div>'
 +'<div><h3>Light and shadow</h3><p>Lamps light the floor and cast your <b>shadow</b> away from them. Press <b>X</b> to swap places with it. Your shadow can pass through <b>window bars</b>, you can’t. Swapping has a '+cf.swap+' turn cooldown.</p></div>'
 +'<div><h3>Guards</h3><p>They only spot you in <b>light</b> in front of them, or within '+cf.dark+' tile'+(cf.dark>1?'s':'')+' in the dark. <b>Red tiles</b> show what they can see now. <b>?</b> means searching, <b>!</b> means chasing.</p></div>'
 +'<div><h3>Noise</h3><p>Swapping and snuffing a lamp (<b>F</b>) make noise. Throw a <b>pebble</b> with <b>C</b> ('+cf.pebbles+' per level) up to 5 tiles the way you last moved, to lure guards away.</p></div>'
 +'<div><h3>Cameras</h3><p>Camera posts sweep a <b>blue cone</b> and turn a quarter every '+cf.cam+' turns. If one sees you in light or close up, it <b>sounds the alarm</b> and every guard comes to your spot.</p></div>'
 +'<div><h3>Stars</h3><p><b>1</b> for escaping, <b>2</b> if you beat the level\u2019s par turns, <b>3</b> if you are never spotted by a guard or camera. Clear a level to unlock the next.</p></div>'
 +'<div><h3>Leaping</h3><p>Hold <b>Shift</b> and press a direction to <b>leap two tiles</b>: over a <b>crate</b>, across a <b>chasm</b>, even over a guard. '+cf.leap+' turn cooldown, and landing makes a little noise.</p></div>'
 +'<div><h3>Gadgets</h3><p><b>B</b> drops a <b>smoke bomb</b>: nothing can see you inside it for '+cf.smoke+' turns. <b>V</b> throws a <b>decoy</b> that guards rush to. The chips at the top show how many you carry.</p></div>'
 +'<div><h3>Hazards</h3><p><b>Hounds</b> smell you within '+cf.hound+' tiles, light or dark, and run 2 tiles a turn, but can\u2019t cross chasms. <b>Floor switches</b> open gates.</p></div>'
 +'<div><h3>Ledger pages</h3><p>Torn pages hide in risky corners. Find all of them and the story ends differently.</p></div>'
 +'<div><h3>Helpers</h3><p>Pick up <b>smoke bombs, decoys and pebble bags</b> lying around. Press <b>H</b> and Umbra points to your next goal. You get '+cf.hints+' hints a level and it costs no turn.</p></div>'
 +'<div><h3>Tips</h3><p>Stay in the dark, snuff lamps near guards, and time your moves with their patrols. <b>U</b> (or Backspace) undoes your last move, even after you get caught. <b>R</b> restarts, <b>L</b> opens levels, <b>M</b> mutes, <b>G</b> changes difficulty, <b>Esc</b> pauses.</p></div>'
 +'</div><button id="go">'+(first?'Start the heist':'Back to the game')+'</button></div>';
 o.hidden=false;$('go').onclick=first?start:()=>{paused=false;o.hidden=true};$('go').focus()}
function offline(){state='idle';show('Can’t reach the C++ game','Start the game program first (game.exe), keep its window open, then open http://localhost:8080 in your browser.','Retry',()=>location.reload())}
function hud(){$('lv').textContent=(st.level+1)+'/'+st.levels+' '+st.name;const nk=g.some(r=>r.includes('D')||r.includes('K'));$('ky').textContent=st.hasKey?'got it':(nk?'needed':'-');$('pr').textContent=st.turn+' / '+st.par;$('pr').style.color=st.turn>st.par?'#ec4a4a':'';$('pb').textContent=st.pebbles;$('t').textContent=st.turn;const e=$('tr');e.textContent=st.treasure?'stolen':'not yet';e.className=st.treasure?'on':'';
 $('ht').textContent=st.hints;$('lp').textContent=st.leapCd>0?st.leapCd+' turns':'ready';$('sm').textContent=st.smokes;$('dc').textContent=st.decoys;$('pg').textContent=st.pages+'/'+st.pageTotal;
 const cm=(st.cfg&&st.cfg.swap)||CD;$('mt').style.width=(st.cd>0?100*(1-st.cd/(cm+1)):100)+'%';$('dfb').textContent='Difficulty: '+['Easy','Normal','Hard'][st.difficulty||0];$('msg').textContent=st.msg}
function apply(n){const was=gs.map(a=>a.st);const fresh=!st||n.turn===0;const prevP=P;st=n;applyTheme(n);g=n.grid.map(r=>r.split(''));br=n.bright.map(r=>r.map(v=>v/100));dg=n.danger.map(r=>r.map(v=>v/10));
 if(prevP&&!fresh&&(n.player.x!==prevP.x||n.player.y!==prevP.y)){pf={x:Math.sign(n.player.x-prevP.x),y:Math.sign(n.player.y-prevP.y)};if(!n.ev)sfx('step')}
 P=n.player;S=n.shadow;sv=n.shadow.valid;tre=n.treasure;
 if(fresh){vp={x:P.x,y:P.y};pf={x:0,y:1}}
 gs=n.guards.map((a,i)=>({...a,dx:a.fx||(gs[i]&&gs[i].dx)||1,vx:fresh||!gs[i]?a.x:gs[i].vx,vy:fresh||!gs[i]?a.y:gs[i].vy}));
 if(n.ev==='swap'){burst({x:n.evx,y:n.evy},'#9b82ee');burst(P,'#9b82ee');shake=5;sfx('swap')}
 if(n.ev==='gem'){burst(P,'#f2c14e');sfx('gem')}
 if(n.ev==='pebble'){burst({x:n.evx,y:n.evy},'#b8b8c8');sfx('pebble')}
 if(n.ev==='key'){burst(P,'#f2c14e');sfx('key')}
 if(n.ev==='door'){burst({x:n.evx,y:n.evy},'#b07a45');sfx('door');shake=4}
 if(n.ev==='pickup'){burst({x:n.evx,y:n.evy},'#f2c14e');sfx('key')}
 if(fresh){lastHs=n.hintSeq||0;hintShow=null}else if(n.hintSeq>lastHs){lastHs=n.hintSeq;hintShow={x:n.hint.x,y:n.hint.y,k:n.hint.k,t0:performance.now()};sfx('page');Story.bark('first_hint',n.level)}
 if(n.ev==='leap'){burst(P,'#cfd6ea');burst({x:n.evx,y:n.evy},'#cfd6ea');jump={t0:performance.now()};sfx('leap')}
 if(n.ev==='smoke'){for(let i=0;i<3;i++)burst(P,'rgba(190,196,214,.8)');sfx('smoke')}
 if(n.ev==='decoy'){burst({x:n.evx,y:n.evy},'#f2c14e');sfx('decoy')}
 if(n.ev==='plate'){burst(P,'#6ad0ff');shake=4;sfx('plate')}
 if(n.pageNew){burst(P,'#ffe9a8');sfx('page')}
 if(n.ev==='alarm'){pings.push({x:n.evx,y:n.evy,l:1});flash=1;shake=8;sfx('alarm')}
 if(!fresh&&n.guards.some((a,i)=>a.st==='C'&&was[i]!=='C'))sfx('alert');
 Story.onState(n,was,fresh);buildLight();hud();
 if(n.outcome&&state==='play'){state='over';
  if(n.outcome===1){sfx('win');const last=n.level>=n.levels-1,ok1=n.finalTurns<=n.par,ok2=!n.spotted;
   const sh='<div class="stars">'+'\u2605'.repeat(n.stars)+'<i>'+'\u2605'.repeat(3-n.stars)+'</i></div>';
   const showCard=()=>show(last?'Heist complete!':'Level cleared!',sh+'<ul class="checks"><li class="ok">\u2713 <b>Escaped</b> with the gem</li><li class="'+(ok1?'ok':'no')+'">'+(ok1?'\u2713':'\u2717')+' <b>Par '+n.par+'</b> turns (you took '+n.finalTurns+')</li><li class="'+(ok2?'ok':'no')+'">'+(ok2?'\u2713':'\u2717')+' <b>Never spotted</b>'+(ok2?'':' ('+(n.alarms?n.alarms+' alarm'+(n.alarms>1?'s':''):'seen by a guard')+')')+'</li></ul><br>'+(last?'You cleared every level, nice work!':'Next up: '+n.names[n.level+1]+'.'),last?'Play again':'Next level',last?newGame:next);
   Story.debrief(n.level,()=>last?Story.ending(showCard,n.pageTotal>0&&n.pages>=n.pageTotal):showCard())}
  else{sfx('lose');shake=16;show('Caught!','A guard grabbed you on turn '+n.turn+'.'+Story.caught(),'Try again');{const u=document.createElement('button');u.id='ud';u.className='ghost';u.textContent='Undo last move (U)';u.onclick=undo;$('go').after(u)}}}}
async function call(path){try{const r=await fetch(path);apply(await r.json());return true}catch(e){offline();return false}}
async function act(k){if(state!=='play'||busy||paused)return;busy=true;await call('/api/act?k='+k);busy=false}
function begin(){const lv=st.level;state='idle';Story.enter(lv,()=>{state='play';paused=false;$('ov').hidden=true;banner={n:lv+1,name:st.name,t0:performance.now()}})}
function levels(){if(!st)return;Story.cancel();const o=$('ov');paused=state==='play';
 let c='';for(let i=0;i<st.levels;i++){const b=st.best[i],lock=i>st.unlocked;
  c+='<button class="lvc'+(i===st.level?' cur':'')+'" data-i="'+i+'"'+(lock?' disabled':'')+'><small>Level '+(i+1)+'</small><b>'+(lock?'Locked':st.names[i])+'</b><span>'+'\u2605'.repeat(b)+'<i>'+'\u2605'.repeat(3-b)+'</i></span></button>'}
 o.innerHTML='<div class="card wide"><h2>Choose a level</h2><p class="sub">Clear a level to unlock the next. Your best stars are saved while the game is running.</p><div class="lvgrid">'+c+'</div><button id="go">'+(state==='play'?'Back to the game':'Close')+'</button></div>';
 o.hidden=false;$('go').onclick=()=>{paused=false;if(state==='play')o.hidden=true;else if(st.outcome)finishCard();else o.hidden=true};
 o.querySelectorAll('.lvc').forEach(b=>b.onclick=async()=>{parts=[];if(await call('/api/level?n='+b.dataset.i))begin()})}
function finishCard(){$('ov').hidden=true}
async function next(){paused=false;parts=[];if(await call('/api/next'))begin()}
async function newGame(){paused=false;parts=[];if(await call('/api/new'))begin()}
async function start(){paused=false;parts=[];if(await call('/api/restart'))begin()}
let A=[38,33,46],B=[200,150,80];const mixc=(a,b,t)=>'rgb('+a.map((v,i)=>Math.round(v+(b[i]-v)*t)).join(',')+')';
function circ(x,y,r,f,s){X.beginPath();X.arc(x,y,r,0,7);if(f){X.fillStyle=f;X.fill()}if(s){X.strokeStyle=s;X.lineWidth=2;X.stroke()}}
const hs=(x,y,m)=>((x*73856093^y*19349663)>>>0)%m;
const THEME_ORDER=['mansion','gallery','vault','library','sentry','archive','manor'];
const THEMES={
 mansion:{A:[44,31,26],B:[215,150,80],g:'255,205,110',lamp:[255,178,86],mist:'255,230,170',w:['#2a1b17','#3d2820','#8a5a34','#b98550'],
  floor(px,py,x,y){X.fillStyle='rgba(0,0,0,.2)';if((x+y)%2){X.fillRect(px,py+16,T,1);X.fillRect(px+16,py,1,16)}else{X.fillRect(px+16,py,1,T);X.fillRect(px,py+16,16,1)}
   if(y===8){X.fillStyle='rgba(150,30,34,.38)';X.fillRect(px,py+6,T,20);X.fillStyle='rgba(230,190,90,.4)';X.fillRect(px,py+6,T,2);X.fillRect(px,py+24,T,2)}},
  wall(px,py,x,y){X.fillStyle='rgba(0,0,0,.28)';X.fillRect(px+5,py+13,T-10,15);X.strokeStyle='#b98550';X.lineWidth=1;X.strokeRect(px+5.5,py+13.5,T-11,14);
   if(hs(x,y,5)===0){X.fillStyle='#e8d8a0';X.fillRect(px+14,py+17,4,8);X.shadowColor='#ffb347';X.shadowBlur=10;circ(px+16,py+15,3,'#ffb347');X.shadowBlur=0}}},
 gallery:{A:[58,54,64],B:[240,215,170],g:'255,225,160',lamp:[255,214,150],mist:'255,240,200',w:['#26252f','#3a3846','#9a8a66','#d9c58f'],
  floor(px,py,x,y){X.fillStyle=(x+y)%2?'rgba(255,255,255,.1)':'rgba(0,0,0,.14)';X.fillRect(px,py,T,T);const q=hs(x,y,4);X.strokeStyle='rgba(255,255,255,.13)';X.lineWidth=1;X.beginPath();X.moveTo(px+q*6,py);X.lineTo(px+T-q*5,py+T);X.stroke()},
  wall(px,py,x,y){if(hs(x,y,3)===0){const cl=['#3a5a8a','#7a3a4a','#4a7a5a','#8a6a3a','#5a4a7a'];X.fillStyle='#c9a24a';X.fillRect(px+5,py+11,T-10,17);X.fillStyle=cl[hs(x+3,y,5)];X.fillRect(px+8,py+14,T-16,11);X.fillStyle='rgba(255,255,255,.18)';X.fillRect(px+8,py+14,T-16,3);circ(px+14,py+19,2.5,'rgba(255,240,200,.7)')}}},
 vault:{A:[28,36,48],B:[150,195,235],g:'170,210,255',lamp:[150,200,255],mist:'180,215,255',w:['#141b26','#232d3d','#56688a','#8fa4c8'],
  floor(px,py,x,y){X.fillStyle='rgba(0,0,0,.28)';for(let i=0;i<4;i++)X.fillRect(px,py+4+i*8,T,2);X.fillStyle='rgba(180,210,255,.12)';X.fillRect(px+2,py+2,2,2);X.fillRect(px+T-4,py+2,2,2);X.fillRect(px+2,py+T-4,2,2);X.fillRect(px+T-4,py+T-4,2,2);
   if(hs(x,y,9)===0){X.save();X.beginPath();X.rect(px+3,py+3,T-6,T-6);X.clip();X.fillStyle='rgba(240,190,40,.33)';for(let i=-4;i<8;i++){X.beginPath();X.moveTo(px+i*8,py);X.lineTo(px+i*8+4,py);X.lineTo(px+i*8+4-T,py+T);X.lineTo(px+i*8-T,py+T);X.fill()}X.restore()}},
  wall(px,py,x,y){X.fillStyle='#2d3a50';X.fillRect(px,py+16,T,6);X.fillStyle='#6a7fa6';X.fillRect(px,py+16,T,2);X.fillStyle='#1a2232';X.fillRect(px+((x%2)?8:20),py+14,3,10);
   if(hs(x,y,6)===0){X.fillStyle='#0d121b';X.fillRect(px+7,py+24,T-14,5);X.fillStyle='#4a5c7e';for(let i=0;i<4;i++)X.fillRect(px+8+i*5,py+24,2,5)}}},
 library:{A:[26,38,32],B:[190,205,110],g:'255,208,120',lamp:[255,200,110],mist:'255,226,160',w:['#1b140f','#2b1f17','#6b4a2a','#9a7040'],
  floor(px,py,x,y){X.fillStyle='rgba(20,90,60,.2)';X.fillRect(px,py,T,T);X.strokeStyle='rgba(220,190,90,.24)';X.lineWidth=1;X.beginPath();X.moveTo(px+16,py+6);X.lineTo(px+26,py+16);X.lineTo(px+16,py+26);X.lineTo(px+6,py+16);X.closePath();X.stroke()},
  wall(px,py,x,y){const cl=['#8a2f2f','#2f5a8a','#3f7a4a','#9a7a2f','#6a3f7a','#a0522d'];X.fillStyle='#120d09';X.fillRect(px+2,py+10,T-4,T-11);
   for(let r=0;r<2;r++){let bx=px+3,i=0;while(bx<px+T-5){const w=3+hs(x+i+r*7,y,3);X.fillStyle=cl[hs(x*3+i,y+r,6)];X.fillRect(bx,py+12+r*9,w,8-hs(x+i,y,3));bx+=w+1;i++}X.fillStyle='#6b4a2a';X.fillRect(px+2,py+20+r*9,T-4,1.5)}}},
 sentry:{A:[30,36,50],B:[140,172,222],g:'180,210,255',lamp:[160,200,255],mist:'200,225,255',w:['#151a28','#252c42','#5a688c','#8796bd'],
  floor(px,py,x,y){X.strokeStyle='rgba(0,0,0,.3)';X.lineWidth=1;X.strokeRect(px+.5,py+.5,T-1,T-1);X.fillStyle='rgba(0,0,0,.16)';X.fillRect(px+(y%2?10:22),py,1,T);if(hs(x,y,5)===0){X.beginPath();X.moveTo(px+6,py+8);X.lineTo(px+15,py+16);X.lineTo(px+12,py+26);X.stroke()}},
  wall(px,py,x,y){const q=hs(x,y,5);if(q===0){X.fillStyle='#233a78';X.fillRect(px+10,py+10,12,20);X.fillStyle='#1a2c5e';X.beginPath();X.moveTo(px+10,py+30);X.lineTo(px+16,py+25);X.lineTo(px+22,py+30);X.fill();X.fillStyle='#d9c58f';X.fillRect(px+14,py+15,4,8);X.fillRect(px+11,py+18,10,2)}else if(q===1){X.fillStyle='#07080c';X.fillRect(px+14,py+13,4,14)}}},
 archive:{A:[34,26,50],B:[175,125,235],g:'200,150,255',lamp:[190,140,255],mist:'200,160,255',w:['#17112a','#271c42','#5d4a8f','#9a82d9'],
  floor(px,py,x,y,ts){if(hs(x,y,4)===0){X.strokeStyle='rgba(180,140,255,'+(.2+.1*Math.sin(ts/500+x))+')';X.lineWidth=1.2;X.beginPath();X.arc(px+16,py+16,9,0,7);X.moveTo(px+16,py+6);X.lineTo(px+16,py+26);X.moveTo(px+6,py+16);X.lineTo(px+26,py+16);X.stroke()}else{X.fillStyle='rgba(180,140,255,.07)';X.fillRect(px+(hs(x,y,20)+4),py+(hs(y,x,20)+4),2,2)}},
  wall(px,py,x,y,ts){if(hs(x,y,2)===0){X.fillStyle='rgba(180,140,255,.18)';X.fillRect(px+9,py+12,14,17);X.strokeStyle='#9a82d9';X.lineWidth=1;X.strokeRect(px+9.5,py+12.5,13,16);X.fillStyle='#6a5a9a';X.fillRect(px+11,py+10,10,3);X.shadowColor='#b89cff';X.shadowBlur=8;X.fillStyle='rgba(200,170,255,.75)';X.beginPath();X.ellipse(px+16,py+22+Math.sin(ts/400+x)*1.5,3,5,0,0,7);X.fill();X.shadowBlur=0}}},
 manor:{A:[40,20,28],B:[230,95,85],g:'255,140,120',lamp:[255,120,100],mist:'255,190,180',w:['#1c0e14','#2e151e','#74303c','#b0485a'],
  floor(px,py,x,y){X.fillStyle=(x+y)%2?'rgba(190,35,50,.15)':'rgba(0,0,0,.22)';X.fillRect(px,py,T,T)},
  wall(px,py,x,y){const q=hs(x,y,4);if(q===0){X.fillStyle='#8aa6d8';X.beginPath();X.moveTo(px+10,py+28);X.lineTo(px+10,py+17);X.arc(px+16,py+17,6,Math.PI,0);X.lineTo(px+22,py+28);X.closePath();X.fill();X.strokeStyle='#2a1218';X.lineWidth=1.5;X.stroke();X.fillStyle='#2a1218';X.fillRect(px+15,py+12,2,16)}
   else if(q===1){X.fillStyle='#e8d8c0';X.fillRect(px+14,py+19,4,9);X.shadowColor='#ff8a4a';X.shadowBlur=10;circ(px+16,py+17,2.6,'#ff9a5a');X.shadowBlur=0}}}
};
let th=THEMES.mansion;
function applyTheme(n){th=THEMES[n.theme]||THEMES[THEME_ORDER[n.level]||'mansion'];A=th.A;B=th.B}
let hintShow=null,lastHs=0;
// ---------- characters ----------
function rr(x,y,w,h,r){X.beginPath();X.moveTo(x+r,y);X.arcTo(x+w,y,x+w,y+h,r);X.arcTo(x+w,y+h,x,y+h,r);X.arcTo(x,y+h,x,y,r);X.arcTo(x,y,x+w,y,r);X.closePath()}
const shade=(h,f)=>{const n=parseInt(h.slice(1),16),c=[n>>16,(n>>8)&255,n&255].map(v=>Math.round(f>0?v+(255-v)*f:v*(1+f)));return'rgb('+c.join(',')+')'};
// Wren (hood, mask, scarf, cape) and the guards (uniform, peaked cap, baton, lantern)
function person(cx,cy,o){if(o.kind==='shadow')return wraith(cx,cy,o);
 const ph=o.ph||0,sw=Math.sin(ph)*2.6,bob=Math.abs(Math.sin(ph))*1.2,fx=o.fx||0,fy=o.fy||0,side=fx!==0,back=!side&&fy<0,guard=o.hat==='cap',by=cy-bob;
 X.save();X.globalAlpha=o.a||1;X.lineCap='round';
 X.fillStyle='rgba(0,0,0,.38)';X.beginPath();X.ellipse(cx,cy+12.5,8.5,3,0,0,7);X.fill();
 const cape=()=>{if(!o.cape)return;const wv=Math.sin(ph*1.3+1)*1.5;X.fillStyle=o.cape;X.beginPath();
  if(side){X.moveTo(cx-fx,by-7);X.quadraticCurveTo(cx-fx*8,by+1,cx-fx*(10+wv),by+9);X.lineTo(cx-fx*2,by+8);X.closePath()}
  else{X.moveTo(cx-6,by-7);X.lineTo(cx+6,by-7);X.lineTo(cx+8.5+wv*.5,by+9);X.quadraticCurveTo(cx,by+11+wv,cx-8.5-wv*.5,by+9);X.closePath()}
  X.fill();X.strokeStyle='rgba(0,0,0,.25)';X.lineWidth=1;X.stroke()};
 const arm=(sx,sy,ex,ey)=>{X.strokeStyle=shade(o.col,-.35);X.lineWidth=3.2;X.beginPath();X.moveTo(sx,sy);X.lineTo(ex,ey);X.stroke();X.fillStyle=o.glove||o.skin;X.beginPath();X.arc(ex,ey,1.8,0,7);X.fill()};
 if(!back)cape();
 // legs and boots
 [[-2.4,sw],[2.4,-sw]].forEach(([ox,s2])=>{const lx=cx+ox*(side?.5:1)+(side?s2*fx:0),lift=side?0:Math.max(0,s2)*.6,fy2=cy+11-lift;
  X.fillStyle=o.pants||o.dark;rr(lx-1.8,by+3,3.6,fy2-by-3,1.5);X.fill();
  X.fillStyle=o.boot||'#14100c';rr(lx-2.2+(side?fx*.8:0),fy2-2.8,4.4,3.2,1.3);X.fill()});
 if(side)arm(cx-fx,by-5,cx-fx-sw*fx*1.2,by+3);
 // body
 if(o.glow){X.shadowColor=o.glow;X.shadowBlur=12}
 const bw=side?9:12,gr=X.createLinearGradient(cx-6,0,cx+6,0);gr.addColorStop(0,shade(o.col,.2));gr.addColorStop(1,shade(o.col,-.28));
 X.fillStyle=gr;rr(cx-bw/2,by-8,bw,12.5,3.5);X.fill();X.shadowBlur=0;
 X.fillStyle=o.belt||shade(o.col,-.55);X.fillRect(cx-bw/2,by+1,bw,2);
 if(!back){X.fillStyle=guard?'#e8c45a':'#b8a070';X.fillRect(cx+(side?fx*1.5:0)-1.2,by+.8,2.4,2.4)}
 if(guard&&!back&&!side){X.fillStyle='#e8c45a';[-5,-2].forEach(yy=>{X.beginPath();X.arc(cx,by+yy,.9,0,7);X.fill()});
  X.fillStyle='#dfe3ee';X.beginPath();X.moveTo(cx-4.4,by-6);X.lineTo(cx-2,by-6);X.lineTo(cx-3.2,by-3.6);X.closePath();X.fill()}
 if(guard){const bx=side?cx-fx*3.5:cx+5.2;X.strokeStyle='#17110d';X.lineWidth=1.8;X.beginPath();X.moveTo(bx,by+2);X.lineTo(bx+(side?-fx*2:1),by+8.5);X.stroke()}
 if(o.scarf&&!back){const t=Math.sin(ph*1.4+2)*1.6;X.fillStyle=o.scarf;rr(cx-5,by-9,10,3,1.5);X.fill();
  X.beginPath();X.moveTo(cx-(side?fx*3:3),by-7);X.lineTo(cx-(side?fx*11:5),by-4+t);X.lineTo(cx-(side?fx*9.5:3.5),by-1.5+t);X.closePath();X.fill()}
 if(back)cape();
 if(side)arm(cx+fx,by-5,cx+fx+sw*fx*1.2,by+3);else{arm(cx-6,by-6,cx-7.6,by+3+sw*.4);arm(cx+6,by-6,cx+7.6,by+3-sw*.4)}
 // head
 const hx=cx+fx*1.2,hy=by-12.5,ey=hy+.6;
 if(o.hat==='hood'){const hc=o.hood||o.dark;X.fillStyle=hc;X.beginPath();X.arc(hx,hy,6.6,0,7);X.fill();
  if(back){X.strokeStyle=shade(hc,-.3);X.lineWidth=1;X.beginPath();X.moveTo(hx,hy-5);X.lineTo(hx,hy+5);X.stroke()}
  else{const ox=fx*1.8;X.fillStyle=o.skin;X.beginPath();X.ellipse(hx+ox,hy+1,side?3.4:4.4,4.5,0,0,7);X.fill();
   if(o.mask){X.fillStyle=o.mask;rr(hx+ox-(side?3.4:4.8),hy-.8,side?6.8:9.6,3,1.4);X.fill()}}
  X.fillStyle='rgba(255,255,255,.12)';X.beginPath();X.arc(hx-2,hy-3.2,1.8,0,7);X.fill()}
 else{X.fillStyle=o.skin;X.beginPath();X.arc(hx,hy,5.2,0,7);X.fill();
  if(!back){X.fillStyle='rgba(0,0,0,.13)';X.beginPath();X.arc(hx,hy,5.2,-.4,1.9);X.lineTo(hx,hy);X.fill()}
  if(guard){X.fillStyle=o.dark;X.beginPath();X.arc(hx,hy-1.2,5.7,Math.PI,0);X.fill();X.fillRect(hx-5.9,hy-2.6,11.8,2.4);
   X.fillStyle=shade(o.dark,-.45);if(side)X.fillRect(fx>0?hx+2.5:hx-7.5,hy-1.2,5,1.8);else if(!back)X.fillRect(hx-6.3,hy-.9,12.6,1.7);
   if(back){X.fillStyle='#3a2a20';X.beginPath();X.arc(hx,hy-.4,5.3,-.15,Math.PI+.15);X.fill()}
   if(!back&&!side){X.fillStyle='#e8c45a';X.beginPath();X.arc(hx,hy-4,1.2,0,7);X.fill()}
   if(!back){X.fillStyle=shade(o.dark,-.2);if(side)X.fillRect(hx+fx*2.2-1.2,hy+2.6,2.6,1);else X.fillRect(hx-2.2,hy+2.6,4.4,1.1)}}}
 if(!back){X.fillStyle=o.eye;if(side)X.fillRect(hx+fx*(o.hat==='hood'?3.4:3)-.9,ey-.9,1.8,1.8);else{X.fillRect(hx-2.7,ey-.9,1.8,1.8);X.fillRect(hx+.9,ey-.9,1.8,1.8)}}
 if(o.lantern){const lx=cx+(side?fx*9:8),ly=by+3;X.strokeStyle='#2b2118';X.lineWidth=1;X.beginPath();X.moveTo(lx,ly-4);X.lineTo(lx,ly-7);X.stroke();
  X.shadowColor=o.lantern;X.shadowBlur=14;X.fillStyle=o.lantern;rr(lx-2.6,ly-4,5.2,6,1.5);X.fill();X.shadowBlur=0;
  X.fillStyle='#2b2118';X.fillRect(lx-3,ly-4.6,6,1.4);X.fillRect(lx-3,ly+1.6,6,1.4)}
 X.restore()}
// Umbra, Wren's living shadow: a wisp with glowing eyes and a rippling tail
function wraith(cx,cy,o){const t=performance.now()/1000,fl=Math.sin(t*2.2)*1.2,fx=o.fx||0,fy=o.fy||0;X.save();X.globalAlpha=o.a||.9;X.translate(cx,cy+fl*.6);
 X.fillStyle='rgba(0,0,0,.25)';X.beginPath();X.ellipse(0,12-fl*.6,7,2.4,0,0,7);X.fill();
 if(o.glow){X.shadowColor=o.glow;X.shadowBlur=16}
 const g=X.createLinearGradient(0,-18,0,13);g.addColorStop(0,'#3a2378');g.addColorStop(.55,'#1a0d38');g.addColorStop(1,'rgba(26,13,56,0)');
 X.fillStyle=g;X.beginPath();X.moveTo(-7.5,-7);X.quadraticCurveTo(-7.5,-18,0,-18);X.quadraticCurveTo(7.5,-18,7.5,-7);X.lineTo(8.5,6);
 for(let i=1;i<=4;i++){X.lineTo(8.5-i*4.25,9+Math.sin(t*4+i*1.7)*2+(i%2?3.5:0))}X.closePath();X.fill();X.shadowBlur=0;
 X.strokeStyle='rgba(190,170,255,.35)';X.lineWidth=1;X.beginPath();X.moveTo(-6.5,-8);X.quadraticCurveTo(-6.5,-17,0,-17);X.stroke();
 if(!(fy<0&&!fx)){X.fillStyle=o.eye||'#d9ccff';X.shadowColor=o.eye||'#d9ccff';X.shadowBlur=8;
  const eyes=fx?[fx*3.5]:[-2.8,2.8];eyes.forEach(ex=>{X.beginPath();X.ellipse(ex,-10,1.3,2.1,0,0,7);X.fill()});X.shadowBlur=0}
 X.fillStyle='rgba(170,145,255,.6)';for(let i=0;i<3;i++){const a=t*1.5+i*2.1;X.beginPath();X.arc(Math.cos(a)*11,Math.sin(a*1.3)*6-4,1.1,0,7);X.fill()}
 X.restore()}
// hounds: lean dog with a studded collar; eyes and teeth go red when it chases you
function hound(cx,cy,o){const dir=o.fx<0?-1:1,ph=o.ph||0,rn=Math.sin(ph*1.6)*3,ch=o.chase,t=performance.now()/1000;X.save();X.translate(cx,cy+4);X.scale(dir,1);X.lineCap='round';
 X.fillStyle='rgba(0,0,0,.35)';X.beginPath();X.ellipse(2,11,15,4,0,0,7);X.fill();
 const base=ch?'#5a2420':'#3b2c27',lite=ch?'#7a3530':'#5e463d';
 X.fillStyle=shade(base,-.35);rr(-10+rn*.3,1,3,10,1.3);X.fill();rr(6-rn*.3,1,3,10,1.3);X.fill();
 X.strokeStyle=lite;X.lineWidth=2.6;X.beginPath();X.moveTo(-11,-3);const wag=ch?0:Math.sin(t*9)*3;X.quadraticCurveTo(-18,-5,ch?-21:-17+wag,ch?-5:-13);X.stroke();
 if(ch){X.shadowColor='#ec4a4a';X.shadowBlur=12}
 const bg=X.createLinearGradient(0,-7,0,7);bg.addColorStop(0,lite);bg.addColorStop(1,base);X.fillStyle=bg;X.beginPath();X.ellipse(0,0,13,6.5,0,0,7);X.fill();X.shadowBlur=0;
 X.fillStyle=base;rr(-7-rn*.3,2,3.2,9.5,1.3);X.fill();rr(9+rn*.3,2,3.2,9.5,1.3);X.fill();
 X.fillStyle='#1a1210';[-7-rn*.3,9+rn*.3].forEach(x=>{rr(x-.4,9.8,4,2,1);X.fill()});
 X.fillStyle=lite;X.beginPath();X.ellipse(12.5,-6,6.4,5.4,-.2,0,7);X.fill();rr(15,-7,9.5,4.8,2.2);X.fill();
 X.fillStyle='#0d0707';X.beginPath();X.arc(24.2,-5.6,1.7,0,7);X.fill();
 X.fillStyle=shade(base,-.3);X.beginPath();X.moveTo(9,-10);X.quadraticCurveTo(6.5,-4,10,-2.5);X.lineTo(12.5,-9.5);X.closePath();X.fill();
 X.strokeStyle=ch?'#ec4a4a':'#8a2a2a';X.lineWidth=2.2;X.beginPath();X.moveTo(7.5,-9.5);X.lineTo(9.5,-1);X.stroke();
 X.fillStyle='#c9ccd6';[-7,-4].forEach(yy=>{X.beginPath();X.arc(8+(yy+9.5)*.24,yy,.7,0,7);X.fill()});
 X.fillStyle='#e8c45a';X.beginPath();X.arc(9.7,.4,1.3,0,7);X.fill();
 if(ch){X.fillStyle='#f4efe6';for(let i=0;i<3;i++){X.beginPath();X.moveTo(17+i*2.2,-2.2);X.lineTo(18.1+i*2.2,-.4);X.lineTo(19.2+i*2.2,-2.2);X.fill()}}
 X.fillStyle=ch?'#ff4d4d':'#ffd67a';if(ch){X.shadowColor='#ff4d4d';X.shadowBlur=6}X.beginPath();X.arc(15,-8,1.4,0,7);X.fill();X.shadowBlur=0;X.restore()}
function draw(ts){if(!st){requestAnimationFrame(draw);return}
 vp.x+=(P.x-vp.x)*.35;vp.y+=(P.y-vp.y)*.35;
 camx=Math.max(0,Math.min(W*T-VWP,vp.x*T+T/2-VWP/2));
 X.setTransform(DPR,0,0,DPR,0,0);X.fillStyle='#0d0e13';X.fillRect(0,0,LW,LH);
 let shx=0,shy=0;if(shake>.3){shx=(Math.random()-.5)*shake;shy=(Math.random()-.5)*shake;shake*=.9}
 X.setTransform(DPR*K,0,0,DPR*K,DPR*(-camx*K+shx),DPR*shy);
 X.imageSmoothingEnabled=true;
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const c=g[y][x],px=x*T,py=y*T,cx=px+T/2,cy=py+T/2;
  if(c==='#'){X.fillStyle=th.w[0];X.fillRect(px,py,T,T);X.fillStyle=th.w[1];X.fillRect(px+1,py+10,T-2,T-12);X.fillStyle=th.w[2];X.fillRect(px,py,T,8);X.fillStyle=th.w[3];X.fillRect(px,py,T,2);X.fillStyle='rgba(0,0,0,.3)';X.fillRect(px,py+8,T,2);X.fillRect(px,py+19,T,1);X.fillRect(px+((y%2)?11:21),py+10,1,9);X.fillRect(px+((y%2)?21:11),py+20,1,10);th.wall(px,py,x,y,ts);continue}
  X.fillStyle=mixc(A,B,br[y][x]*.22);X.fillRect(px,py,T,T);
  if((x+y)%2){X.fillStyle='rgba(255,255,255,.045)';X.fillRect(px,py,T,T)}
  th.floor(px,py,x,y,ts);
  X.fillStyle='rgba(0,0,0,.26)';X.fillRect(px+T-1,py,1,T);X.fillRect(px,py+T-1,T,1);X.fillStyle='rgba(255,255,255,.07)';X.fillRect(px,py,T-1,1);X.fillRect(px,py,1,T-1);
  {const q=(x*73856093^y*19349663)>>>0;if(q%3===0){X.fillStyle='rgba(255,255,255,.05)';X.fillRect(px+q%20+2,py+(q>>5)%20+2,3,2)}}
  if(y>0&&g[y-1][x]==='#'){X.fillStyle='rgba(0,0,0,.34)';X.fillRect(px,py,T,5);X.fillStyle='rgba(0,0,0,.18)';X.fillRect(px,py+5,T,6)}
  if(dg[y][x]){X.fillStyle='rgba(255,70,70,'+dg[y][x]*.2+')';X.fillRect(px,py,T,T)}
  if(st.zone[y][x]==='1'){X.fillStyle='rgba(70,190,255,'+(.13+Math.sin(ts/260+x+y)*.03)+')';X.fillRect(px,py,T,T)}
  if(c==='D'){X.fillStyle='#5a3b22';X.fillRect(px,py,T,T);X.fillStyle='#7a5230';for(let i=0;i<4;i++)X.fillRect(px+2+i*7,py+1,5,T-2);X.fillStyle='#2a2d3a';X.fillRect(px,py+6,T,4);X.fillRect(px,py+T-10,T,4);
   X.fillStyle=tre||st.hasKey?'#4cd07d':'#f2a52a';X.shadowColor=X.fillStyle;X.shadowBlur=10;X.fillRect(px+T/2-4,py+T/2-5,8,10);X.shadowBlur=0;X.fillStyle='#14151a';X.fillRect(px+T/2-1,py+T/2-2,2,5);continue}
  if(c==='K'){const b=Math.sin(ts/280)*2.5;X.shadowColor='#f2c14e';X.shadowBlur=14;X.strokeStyle='#f2c14e';X.fillStyle='#f2c14e';X.lineWidth=3;X.beginPath();X.arc(cx-5,cy-2+b,5,0,7);X.stroke();X.fillRect(cx-1,cy-3+b,12,3);X.fillRect(cx+6,cy-3+b,3,8);X.fillRect(cx+2,cy-3+b,3,6);X.shadowBlur=0}
  if(c==='T'){let cm=st.cams.find(a=>a.x===x&&a.y===y)||{fx:0,fy:1,t:3};const sw=cm.t===1;
   X.fillStyle='#2a2d3a';X.fillRect(px+6,py+T-9,T-12,6);X.fillStyle='#3d4256';X.fillRect(px+9,py+9,T-18,T-16);
   X.fillStyle='#14151a';X.beginPath();X.arc(cx+cm.fx*5,cy+cm.fy*5,7,0,7);X.fill();
   X.shadowColor='#4fc3ff';X.shadowBlur=10;circ(cx+cm.fx*7,cy+cm.fy*7,3.2,'#6ad0ff');X.shadowBlur=0;
   X.fillStyle=(Math.floor(ts/400)%2||sw)?'#ff5a5a':'#5a2020';X.fillRect(px+T-10,py+6,4,4);
   for(let i=0;i<3;i++){X.fillStyle=i<3-cm.t+1?'#6ad0ff':'rgba(106,208,255,.2)';X.fillRect(px+8+i*6,py+3,4,2)}continue}
  if(c==='s'||c==='y'||c==='p'){const b=Math.sin(ts/300+x)*2.5;X.save();X.translate(cx,cy+b);X.shadowBlur=12;
   if(c==='s'){X.shadowColor='#cfd6ea';X.fillStyle='#3a3f52';X.beginPath();X.arc(0,3,8,0,7);X.fill();X.fillStyle='#cfd6ea';X.fillRect(-2,-8,4,5);X.strokeStyle='#f2c14e';X.lineWidth=1.5;X.beginPath();X.moveTo(0,-8);X.quadraticCurveTo(5,-12,8,-9);X.stroke();X.fillStyle='rgba(255,255,255,.35)';X.fillRect(-4,0,3,3)}
   else if(c==='y'){X.shadowColor='#f2c14e';X.fillStyle='#c9a24a';X.beginPath();X.arc(0,-5,4.5,0,7);X.fill();X.fillRect(-5,0,10,10);X.fillStyle='#14151a';X.fillRect(-2,-6,1.5,1.5);X.fillRect(1,-6,1.5,1.5)}
   else{X.shadowColor='#b8895a';X.fillStyle='#8a6a40';X.beginPath();X.ellipse(0,3,8,7,0,0,7);X.fill();X.fillStyle='#6a4f2e';X.fillRect(-4,-6,8,4);circ(-2,3,2,'#c8c8d8');circ(3,5,2,'#c8c8d8')}
   X.restore();X.shadowBlur=0;continue}
  if(c==='B'){X.fillStyle='rgba(0,0,0,.3)';X.fillRect(px+3,py+T-8,T-6,6);X.fillStyle='#6b4727';X.fillRect(px+3,py+6,T-6,T-12);X.fillStyle='#8a5e35';X.fillRect(px+3,py+6,T-6,4);X.fillStyle='#4a3019';X.fillRect(px+3,py+T/2-1,T-6,3);X.fillRect(px+T/2-1,py+6,3,T-12);X.strokeStyle='#3a2412';X.lineWidth=1.5;X.strokeRect(px+3.5,py+6.5,T-7,T-13);continue}
  if(c==='~'){X.fillStyle='#050609';X.fillRect(px,py,T,T);const gg=X.createLinearGradient(px,py,px,py+T);gg.addColorStop(0,'rgba(30,34,52,.9)');gg.addColorStop(1,'rgba(0,0,0,.95)');X.fillStyle=gg;X.fillRect(px,py,T,T);
   X.fillStyle='#3a4160';if(y>0&&g[y-1][x]!=='~')X.fillRect(px,py,T,3);if(x>0&&g[y][x-1]!=='~')X.fillRect(px,py,3,T);if(x<W-1&&g[y][x+1]!=='~')X.fillRect(px+T-3,py,3,T);if(y<H-1&&g[y+1][x]!=='~')X.fillRect(px,py+T-3,T,3);
   X.fillStyle='rgba(120,130,180,'+(.05+.04*Math.sin(ts/500+x*2+y))+')';X.beginPath();X.arc(cx+Math.sin(ts/900+y)*5,cy+Math.cos(ts/700+x)*4,9,0,7);X.fill();continue}
  if(c==='H'){X.fillStyle='#14161f';X.fillRect(px,py,T,T);X.fillStyle='#8e98b3';for(let i=0;i<5;i++)X.fillRect(px+3+i*6,py,3,T);X.fillStyle='#3d4256';X.fillRect(px,py+5,T,4);X.fillRect(px,py+T-9,T,4);X.shadowColor='#ec4a4a';X.shadowBlur=10;circ(cx,cy,4,'#ec4a4a');X.shadowBlur=0;continue}
  if(c==='^'||c==='_'){const on=c==='^',pu=.5+.5*Math.sin(ts/300);X.fillStyle='#2a3048';X.beginPath();X.ellipse(cx,cy+2,13,9,0,0,7);X.fill();X.fillStyle=on?'#3d4766':'#1c2030';X.beginPath();X.ellipse(cx,cy,12,8,0,0,7);X.fill();
   X.strokeStyle=on?'rgba(106,208,255,'+(.5+.4*pu)+')':'rgba(106,208,255,.15)';X.lineWidth=2;X.beginPath();X.ellipse(cx,cy,8,5,0,0,7);X.stroke();if(on){X.shadowColor='#6ad0ff';X.shadowBlur=12;circ(cx,cy,2.5,'#6ad0ff');X.shadowBlur=0}continue}
  if(c==='L'){const b=Math.sin(ts/320+x)*2.5;X.shadowColor='#ffe9a8';X.shadowBlur=16;X.save();X.translate(cx,cy+b);X.rotate(-.18);X.fillStyle='#e8d8a8';X.fillRect(-8,-10,16,20);X.shadowBlur=0;X.fillStyle='#b8a470';for(let i=0;i<4;i++)X.fillRect(-5,-6+i*4,10,1.5);X.fillStyle='#8a2f2f';X.fillRect(-5,6,4,3);X.restore();X.shadowBlur=0;continue}
  if(c==='='){X.fillStyle='#a9b3c9';X.fillRect(px,py+3,T,4);X.fillRect(px,py+T-7,T,4);for(let i=0;i<4;i++)X.fillRect(px+5+i*7,py+3,4,T-6)}
  else if(c==='$'){const b=Math.sin(ts/300)*2;X.shadowColor='#f2c14e';X.shadowBlur=16;X.fillStyle='#f2c14e';X.beginPath();X.moveTo(cx,cy-12+b);X.lineTo(cx+10,cy+b);X.lineTo(cx,cy+12+b);X.lineTo(cx-10,cy+b);X.fill();X.shadowBlur=0;X.fillStyle='#fff3b8';X.fillRect(cx-3,cy-5+b,4,4)}
  else if(c==='E'){X.fillStyle=tre?'#7fdc9a':'#6c7a70';X.font='700 9px "Space Grotesk",sans-serif';X.textAlign='center';X.fillText('EXIT',cx,py+2);X.shadowColor='#4cd07d';X.shadowBlur=tre?16:0;X.fillStyle=tre?'#4cd07d':'#2f4a3a';X.fillRect(px+5,py+3,T-10,T-5);X.shadowBlur=0;X.fillStyle='#0d0e13';X.fillRect(px+10,py+10,T-20,T-12)}}
 if(lc){X.save();X.globalCompositeOperation='lighter';X.globalAlpha=.85;X.drawImage(lc,0,0,W*T,H*T);X.restore()}
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const c=g[y][x],cx=x*T+T/2,cy=y*T+T/2;
  if(c==='*'){const gr=X.createRadialGradient(cx,cy,2,cx,cy,T*1.6);gr.addColorStop(0,'rgba('+th.g+','+(.55+Math.sin(ts/220+x)*.08)+')');gr.addColorStop(1,'rgba('+th.g+',0)');X.fillStyle=gr;X.fillRect(cx-T*2,cy-T*2,T*4,T*4);circ(cx,cy,7,'#ffd67a');circ(cx,cy,3.5,'#fff6d2')}
  else if(c==='o'){circ(cx,cy,7,'#555a6b','#80869a')}}
 const pcx=vp.x*T+T/2,pcy=vp.y*T+T/2,jy=jump?-Math.sin(Math.min(1,(ts-jump.t0)/420)*Math.PI)*22:0;
  pph+=Math.hypot(P.x-vp.x,P.y-vp.y)*2.6;
 if(sv&&state==='play'){const sx=S.x*T+T/2,sy=S.y*T+T/2,n=Math.max(Math.abs(S.x-P.x),Math.abs(S.y-P.y))*5;
  for(let i=1;i<n;i++)circ(pcx+(sx-pcx)*i/n,pcy+(sy-pcy)*i/n,1.5,'rgba(155,130,238,.8)');
  X.strokeStyle='rgba(155,130,238,.6)';X.lineWidth=2;X.beginPath();X.ellipse(sx,sy+12,11,4.5,0,0,7);X.stroke();
  person(sx,sy,{kind:'shadow',fx:pf.x,fy:pf.y,col:'#150b2a',dark:'#0d0618',skin:'#1d1036',eye:'#d9ccff',hat:'hood',a:.9,glow:'#9b82ee',ph:0})}
 if(st.decoy&&st.decoy.left>0){const dx=st.decoy.x*T+T/2,dy=st.decoy.y*T+T/2;X.strokeStyle='rgba(242,193,78,.7)';X.lineWidth=2;X.beginPath();X.arc(dx,dy+12,15,-Math.PI/2,-Math.PI/2+Math.PI*2*st.decoy.left/6);X.stroke();
  person(dx,dy,{fx:1,fy:0,col:'#a8884a',dark:'#5a4620',hood:'#7a6232',cape:'#6a5428',scarf:'#f2c14e',mask:'#3a2c12',pants:'#4a3a1c',skin:'#e8d5a8',eye:'#fff3c8',hat:'hood',a:.6+.15*Math.sin(ts/150),glow:'#f2c14e',ph:ts/90})}
 for(const a of gs){const dd=Math.hypot(a.x-a.vx,a.y-a.vy);a.vx+=(a.x-a.vx)*.3;a.vy+=(a.y-a.vy)*.3;a.ph=(a.ph||0)+dd*2.6;
  const cx=a.vx*T+T/2,cy=a.vy*T+T/2,col=a.st==='C'?'#ec4a4a':a.st==='I'?'#f2a52a':'#d9643a';
  if(a.h)hound(cx,cy,{fx:a.dx,ph:a.ph,chase:a.st==='C'});else person(cx,cy,{fx:a.fx,fy:a.fy,col:'#7d2f25',dark:'#2a1d2e',pants:'#2b2433',boot:'#120c0a',belt:'#1a1210',skin:'#e0b48c',eye:'#1a1010',hat:'cap',lantern:col,ph:a.ph,glow:a.st==='C'?'#ec4a4a':null});
  if(a.st==='C'||a.st==='I'){circ(cx,cy-30,10,col);X.fillStyle='#fff';X.font='700 15px "Space Grotesk",sans-serif';X.textAlign='center';X.fillText(a.st==='C'?'!':'?',cx,cy-25)}}
 {const pu=.5+.5*Math.sin(ts/260);X.strokeStyle='rgba(79,209,197,'+(.35+.3*pu)+')';X.lineWidth=2;X.beginPath();X.ellipse(pcx,pcy+12,12+pu*2,5+pu,0,0,7);X.stroke();
  X.fillStyle='#4fd1c5';X.beginPath();X.moveTo(pcx,pcy-27+pu*2);X.lineTo(pcx-5,pcy-34+pu*2);X.lineTo(pcx+5,pcy-34+pu*2);X.fill()}
 person(pcx,pcy+jy,{fx:pf.x,fy:pf.y,col:'#1f6f68',dark:'#0f3d3a',hood:'#174e4a',cape:'#0e3432',scarf:'#4fd1c5',mask:'#0a1615',pants:'#1a2630',boot:'#120d0a',skin:'#f0cfae',eye:'#d8fffb',hat:'hood',glow:'#4fd1c5',ph:pph});
 for(let y=0;y<H;y++){const r=st.smoke[y];for(let x=0;x<W;x++){const v=+r[x];if(!v)continue;const a=Math.min(1,v/3)*(.42+.08*Math.sin(ts/400+x*1.7+y*2.3)),sx=x*T+T/2+Math.sin(ts/700+y)*3,sy=y*T+T/2+Math.cos(ts/800+x)*3;
  const gr=X.createRadialGradient(sx,sy,2,sx,sy,T*.95);gr.addColorStop(0,'rgba(190,196,214,'+a+')');gr.addColorStop(1,'rgba(190,196,214,0)');X.fillStyle=gr;X.fillRect(sx-T,sy-T,T*2,T*2)}}
 for(const p of parts){p.x+=p.vx;p.y+=p.vy;p.l-=.03;X.globalAlpha=Math.max(p.l,0);circ(p.x,p.y,3,p.c)}X.globalAlpha=1;parts=parts.filter(p=>p.l>0);
 for(const d of dust){d.y-=d.s;d.x+=Math.sin((ts+d.y*9)/900)*.3;if(d.y<0){d.y=320;d.x=Math.random()*1280}X.fillStyle='rgba('+th.mist+',.2)';X.fillRect(d.x,d.y,d.r,d.r)}
 for(const p of pings){p.l-=.022;const r=(1-p.l)*T*7;X.strokeStyle='rgba(255,90,90,'+Math.max(p.l,0)+')';X.lineWidth=3;X.beginPath();X.arc(p.x*T+T/2,p.y*T+T/2,r,0,7);X.stroke()}pings=pings.filter(p=>p.l>0);
 if(Math.hypot(P.x-vp.x,P.y-vp.y)>.5&&Math.random()<.35)parts.push({x:pcx+(Math.random()-.5)*8,y:pcy+11,vx:(Math.random()-.5)*.8,vy:-.35,l:.45,c:'rgba(210,195,170,.6)'});
 X.setTransform(DPR,0,0,DPR,0,0);
 if(hintShow){const a=(ts-hintShow.t0)/1000;if(a>7)hintShow=null;else{const al=a<.3?a/.3:a>6?(7-a):1,nm=['','Key','Gem','Exit','Switch'],pu=.5+.5*Math.sin(ts/220);
  const sx=(hintShow.x*T+T/2-camx)*K,sy=(hintShow.y*T+T/2)*K,inside=sx>40&&sx<LW-40&&sy>40&&sy<LH-40;X.save();X.globalAlpha=Math.max(0,Math.min(1,al));
  if(inside){X.strokeStyle='#b89cff';X.lineWidth=3;X.shadowColor='#9b82ee';X.shadowBlur=16;X.beginPath();X.arc(sx,sy,26+pu*8,0,7);X.stroke();X.shadowBlur=0;X.fillStyle='#d2c2ff';X.font='700 15px "Space Grotesk",sans-serif';X.textAlign='center';X.fillText(nm[hintShow.k],sx,sy-42)}
  else{const ex=Math.max(44,Math.min(LW-44,sx)),ey=Math.max(44,Math.min(LH-44,sy)),ang=Math.atan2(sy-LH/2,sx-LW/2);X.translate(ex,ey);X.rotate(ang);X.fillStyle='#b89cff';X.shadowColor='#9b82ee';X.shadowBlur=14;X.beginPath();X.moveTo(18+pu*4,0);X.lineTo(-8,-14);X.lineTo(-8,14);X.closePath();X.fill();X.shadowBlur=0;X.rotate(-ang);X.fillStyle='#d2c2ff';X.font='700 15px "Space Grotesk",sans-serif';X.textAlign='center';X.fillText(nm[hintShow.k],0,-26)}
  X.restore()}}
 if(flash>.02){X.fillStyle='rgba(255,40,40,'+flash*.28+')';X.fillRect(0,0,LW,LH);flash*=.92}
 {const v=X.createRadialGradient(LW/2,LH/2,LH*.5,LW/2,LH/2,LW*.62);v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(1,'rgba(0,0,0,.42)');X.fillStyle=v;X.fillRect(0,0,LW,LH)}
 // minimap
 {const m=4,mw=W*m,mh=H*m,mx=LW-mw-16,my=14;X.fillStyle='rgba(8,8,14,.72)';X.fillRect(mx-6,my-6,mw+12,mh+12);X.strokeStyle='rgba(255,255,255,.14)';X.lineWidth=1;X.strokeRect(mx-5.5,my-5.5,mw+11,mh+11);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const c=g[y][x];let col=null;if(c==='#')col='#4a5270';else if(c==='D')col='#b07a45';else if(c==='=')col='#8a93a8';else if(c==='E')col='#4cd07d';else if(c==='$'||c==='K')col='#f2c14e';else if(c==='*')col='#ffd67a';else if(c==='T')col='#6ad0ff';else if(c==='~')col='#05060a';else if(c==='B')col='#8a5e35';else if(c==='H')col='#9aa4b8';else if(c==='^')col='#6ad0ff';else if(c==='L')col='#ffe9a8';else if(c==='s'||c==='y'||c==='p')col='#9fe0a0';else if(st.zone[y][x]==='1')col='rgba(106,208,255,.3)';else if(br[y][x]>.05)col='rgba(190,148,80,.28)';
   if(col){X.fillStyle=col;X.fillRect(mx+x*m,my+y*m,m,m)}}
  for(const a of gs){X.fillStyle=a.st==='C'?'#ff4d4d':a.st==='I'?'#f2a52a':'#d9643a';X.fillRect(mx+a.x*m-1,my+a.y*m-1,m+2,m+2)}
  X.fillStyle='#4fd1c5';X.fillRect(mx+P.x*m-1,my+P.y*m-1,m+2,m+2);
  X.strokeStyle='rgba(255,255,255,.55)';X.strokeRect(mx+camx/T*m+.5,my+.5,VWP/T*m-1,mh-1)}
 if(banner&&state==='play'){const a=(ts-banner.t0)/1000;if(a<2.6){const al=a<.4?a/.4:a>2?(2.6-a)/.6:1;X.save();X.globalAlpha=Math.max(0,Math.min(1,al));X.fillStyle='rgba(8,8,12,.7)';X.fillRect(0,LH/2-60,LW,120);X.textAlign='center';X.fillStyle='#9b82ee';X.font='500 17px "Space Grotesk",sans-serif';X.fillText('LEVEL '+banner.n,LW/2,LH/2-18);X.fillStyle='#eceae4';X.font='700 46px "Space Grotesk",sans-serif';X.fillText(banner.name,LW/2,LH/2+32);X.restore()}}
 requestAnimationFrame(draw)}
// keys work on any keyboard layout (QWERTZ, Cyrillic, ...) because we fall back to the physical key (e.code)
const NUMPAD={Numpad8:'w',Numpad2:'s',Numpad4:'a',Numpad6:'d',Numpad5:'z',Numpad0:'z'};
function keyOf(e){const m={ArrowUp:'w',ArrowDown:'s',ArrowLeft:'a',ArrowRight:'d',' ':'z',Escape:'escape',Enter:'enter',NumpadEnter:'enter',Backspace:'u',F1:'?'};
 let k=NUMPAD[e.code]||m[e.key]||m[e.code];
 if(!k){const c=e.key.length===1?e.key.toLowerCase():'';k=/^[a-z?]$/.test(c)?c:(/^Key[A-Z]$/.test(e.code)?e.code[3].toLowerCase():(e.code==='Slash'&&e.shiftKey?'?':c||e.key.toLowerCase()))}
 return('wasd'.includes(k)&&k.length===1&&e.shiftKey)?k.toUpperCase():k}
function closeOverlay(){const b=$('go');if(!$('ov').hidden&&b)b.click()}
async function undo(){if(busy||!st)return;
 if(state==='over'&&st.outcome===2){state='play';paused=false;$('ov').hidden=true}
 else if(state!=='play'||paused)return;
 busy=true;await call('/api/undo');busy=false}
async function cycleDifficulty(){if(!st||busy)return;busy=true;parts=[];await call('/api/difficulty?d='+(((st.difficulty||0)+1)%3));busy=false}
function toggleSound(){snd=!snd;$('sb').textContent='Sound: '+(snd?'on':'off');drone(snd)}
document.addEventListener('keydown',e=>{if(e.metaKey||e.ctrlKey||e.altKey)return;if(Story.active()){Story.key(e);return}const k=keyOf(e);
 if(k==='m'){e.preventDefault();toggleSound();return}
 if(k==='g'){e.preventDefault();cycleDifficulty();return}
 if(k==='l'&&st){e.preventDefault();levels();return}
 if(k==='?'){e.preventDefault();if(state==='play')rules(false);else rules(true);return}
 if(k==='escape'){e.preventDefault();if(!$('ov').hidden&&(paused||$('ov').querySelector('.lvgrid')))closeOverlay();else if(state==='play'&&$('ov').hidden)rules(false);return}
 if(k==='u'){e.preventDefault();undo();return}
 if(state!=='play'){if($('ov').querySelector('.lvgrid'))return;if(k==='enter'||k==='z'||k==='r'){e.preventDefault();if(k==='enter'&&st&&st.outcome===1&&st.level<st.levels-1)next();else start()}return}
 if(!$('ov').hidden)return;
 if(k==='r'){e.preventDefault();start();return}
 if('wasdWASDxfzcbvh'.includes(k)&&k.length===1){e.preventDefault();act(k)}});
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('button');if(b&&!b.closest('.card'))b.blur()});
$('stb').addEventListener('click',()=>Story.toggle());
$('sb').addEventListener('click',toggleSound);
$('lb').addEventListener('click',levels);
$('dfb').addEventListener('click',cycleDifficulty);
$('hb').addEventListener('click',()=>{if(state==='play')rules(false);else rules(true)});
document.querySelectorAll('.pad button').forEach(b=>b.addEventListener('click',()=>{const k=b.dataset.k;if(k==='r'){start()}else if(k==='u'){undo()}else if(k==='l'){levels()}else if(k==='g'){cycleDifficulty()}else if(k==='?'){if(state==='play')rules(false);else rules(true)}else if(state==='play')act(k)}));

Story.load().then(()=>call('/api/state')).then(ok=>{if(ok)Story.title()});
requestAnimationFrame(draw);