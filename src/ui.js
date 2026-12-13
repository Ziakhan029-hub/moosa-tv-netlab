/* ===== APP: game loop, FPV controls, HUD, panels, map, capture, missions, AI mentor ===== */
(()=>{
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const N=NL.n2ip,I=NL.ip2n,S=NL.S;
const store={get(k,d){try{const v=localStorage.getItem('netlab-'+k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{localStorage.setItem('netlab-'+k,JSON.stringify(v))}catch(e){}}};
const CFG=Object.assign({lang:'en',quality:'high',speed:'normal',sens:1,invert:false,sound:true,guide:true},store.get('cfg',{}));
const prog=store.get('progress',{});
const XP=Object.assign({total:0,hints:{},paid:{}},store.get('xp',{}));
const RANKS=[[0,'Intern'],[200,'Help Desk Technician'],[600,'Network Technician'],[1100,'Network Engineer'],[1600,'Senior Network Engineer'],[2000,'Network Security Engineer'],[2300,'SOC Analyst'],[2600,'Penetration Tester']];
const rankOf=x=>{let r=RANKS[0],nx=null;for(let i=0;i<RANKS.length;i++)if(x>=RANKS[i][0]){r=RANKS[i];nx=RANKS[i+1]||null}return{name:r[1],next:nx}};
const hintCost=i=>10*(i+1),BASE_XP=100;
const spentOn=id=>{let n=0;for(let i=0;i<(XP.hints[id]||0);i++)n+=hintCost(i);return n};
const rewardOf=m=>m&&m.goals.length?Math.max(20,BASE_XP-spentOn(m.id)):0;
function xpBadge(){const r=rankOf(XP.total);const el=$('#xpb');if(el)el.innerHTML=`<b>${XP.total} XP</b><span>${esc(r.name)}</span>`+(r.next?`<i style="--p:${Math.round(100*(XP.total-RANKS.find(x=>x[1]===r.name)[0])/(r.next[0]-RANKS.find(x=>x[1]===r.name)[0]))}%"></i>`:'')}
for(const id in prog)if(prog[id]&&XP.paid[id]===undefined){XP.paid[id]=BASE_XP;XP.total+=BASE_XP}store.set('xp',XP);
const isNetDev=d=>d&&(d.type==='router'||d.type==='switch'||d.type==='l3switch');
const isCable=t=>t==='cu'||t==='xo'||t==='fiber';
const SPEEDS={slow:.9,normal:.38,fast:.1};
const st={tool:'hand',pending:null,hover:null,panel:null,tab:null,mission:null,hintI:0,started:false,locked:false,drag:null,keys:{},yaw:-Math.PI/2,pitch:-.05,pos:[21.5,1.65,7.2],vel:[0,0],bob:0,t:0,lastPick:null,undo:null,mapOpen:false,capOpen:false,aiOpen:false,capFilter:'all',capSel:null,touch:false,introT:0};
const cam={pos:[0,1.65,0],yaw:0,pitch:0,fov:1.2};
const cv=$('#gl');

/* ---------- boot ---------- */
const glOk=GFX.init(cv);
if(!glOk){$('#nogl').hidden=false}
GFX.quality(qualityOf(CFG.quality));
function qualityOf(q){return q==='low'?{scale:.7,msaa:false,bloom:false,shadow:1024}:q==='medium'?{scale:.85,msaa:true,bloom:true,shadow:1024}:{scale:1,msaa:true,bloom:true,shadow:2048}}
NL.S.hop=SPEEDS[CFG.speed]||.38;

function settle(sec){const h=S.hop;S.hop=.01;S.capOff=true;for(let i=0;i<sec*40;i++)NL.tick(.025);S.hop=h;S.capOff=false;S.vis=[];S.cap=[];S.log=[]}
function loadMission(id){const m=SC.MISSIONS.find(x=>x.id===id)||SC.MISSIONS[SC.MISSIONS.length-1];st.mission=m;st.hintI=m.id==='fix'?0:Math.min(m.hints.length,XP.hints[m.id]||0);st.hintShown=st.hintI>0;st.done=false;
 SC.build();settle(6);if(m.setup)m.setup();settle(.3);for(const d of S.devs){d.term=[];d.sess=null;d.browser=null}
 S.flags={};st.pending=null;closePanel();WORLD.build();renderTicket();drawBoard();toast(`Mission: ${m.title}`,'info');
 const spawn=m.spawn||[21.5,1.65,7.2];st.pos=spawn.slice();st.yaw=-Math.PI/2;st.pitch=-.05;store.set('last',id)}
NL.on((type)=>{if(type==='links'){needCables=true;drawBoardSoon()}if(type==='cfg'||type==='dhcp'||type==='flags')checkSoon();if(type==='rename')renderTicket()});
let needCables=false,boardT=0,checkT=0;const drawBoardSoon=()=>{boardT=.4},checkSoon=()=>{checkT=Math.min(checkT,.15)||.15};

/* ---------- audio ---------- */
let AC=null,hum=null,humG=null;
function audio(){if(AC||!CFG.sound)return;try{AC=new (window.AudioContext||window.webkitAudioContext)();const n=AC.createBuffer(1,AC.sampleRate*2,AC.sampleRate),d=n.getChannelData(0);let l=0;for(let i=0;i<d.length;i++){l=(l+.02*(Math.random()*2-1))/1.02;d[i]=l*3.5}
 hum=AC.createBufferSource();hum.buffer=n;hum.loop=true;const lp=AC.createBiquadFilter();lp.type='lowpass';lp.frequency.value=380;humG=AC.createGain();humG.gain.value=0;hum.connect(lp).connect(humG).connect(AC.destination);hum.start();
 const o=AC.createOscillator();o.frequency.value=118;const og=AC.createGain();og.gain.value=.006;o.connect(og).connect(humG);o.start()}catch(e){AC=null}}
function sfx(kind){if(!AC||!CFG.sound)return;const t=AC.currentTime;const o=AC.createOscillator(),g=AC.createGain();o.connect(g).connect(AC.destination);
 const P={plug:[1400,.04,.18],unplug:[600,.06,.14],ok:[880,.18,.08],err:[180,.18,.1],step:[90,.05,.05],done:[660,.5,.08]}[kind]||[500,.05,.05];
 o.type=kind==='step'?'sine':'triangle';o.frequency.setValueAtTime(P[0],t);if(kind==='ok'||kind==='done')o.frequency.exponentialRampToValueAtTime(P[0]*1.5,t+P[1]);if(kind==='plug')o.frequency.exponentialRampToValueAtTime(300,t+P[1]);
 g.gain.setValueAtTime(P[2],t);g.gain.exponentialRampToValueAtTime(.0001,t+P[1]);o.start(t);o.stop(t+P[1]+.02)}

/* ---------- toast & hints ---------- */
let toastT=null;function toast(msg,kind){const el=$('#toast');el.textContent=msg;el.className='toast show '+(kind||'');clearTimeout(toastT);toastT=setTimeout(()=>el.className='toast',kind==='err'?4800:3200)}

/* ---------- controls ---------- */
const TOOLS=[['hand','Hand','Empty hand','Empty hand. Open devices, press buttons, pull cables out.'],
 ['cu','Straight','Cat6 straight-through cable','Cat6 straight-through. Pins 1-2 and 3-6 run straight across. Joins unlike devices: PC, server, printer or router to a switch.'],
 ['xo','Crossover','Cat6 crossover cable','Cat6 crossover. The transmit and receive pairs swap ends. Joins like devices: switch to switch, PC to PC, PC to router, on ports without auto-MDIX.'],
 ['fiber','Fiber','LC-LC fiber cable','Multimode LC-LC fiber for the SFP cages. Long runs and uplinks at 1 Gb/s.'],
 ['console','Console','Console cable to your laptop','Rollover console cable (RJ45 to USB). Plug it into a router or switch and a terminal session (9600 baud) opens on your laptop. Network devices have no screen of their own.'],
 ['tester','Tester','Cable tester','Cable tester. Shows link state, cable type and wiring faults on any port.']];
function setTool(t){st.tool=t;if(!isCable(t))st.pending=null;$('#bag').hidden=true;$$('#hotbar .slot').forEach(b=>b.classList.toggle('on',b.dataset.t===t))}
$('#hotbar').innerHTML=TOOLS.map(([k,n,h],i)=>`<button class="slot" data-t="${k}" title="${h}"><span class="key">${i+1}</span><svg class="ico"><use href="#i-${k}"/></svg><span class="nm">${n}</span></button>`).join('')+`<button class="slot bagb" id="bagBtn" title="Equipment bag (B)"><span class="key">B</span><svg class="ico"><use href="#i-bag"/></svg><span class="nm">Bag</span></button>`;
$('#bagBtn').onclick=e=>{e.stopPropagation();toggleBag()};
function toggleBag(on){const el=$('#bag');on=on===undefined?el.hidden:on;if(on&&document.pointerLockElement)document.exitPointerLock();el.hidden=!on;if(!on)return;
 el.innerHTML=`<div class="bagw"><header><h2>Equipment bag</h2><span class="mut">${TOOLS.length} items</span><button class="x" id="bagx" aria-label="Close">✕</button></header><div class="bagl">${TOOLS.map(([k,n,h,dsc],i)=>`<button class="bi ${st.tool===k?'on':''}" data-t="${k}"><svg class="ico"><use href="#i-${k}"/></svg><span class="bt"><b>${esc(h[0].toUpperCase()+h.slice(1))}</b><span>${esc(dsc)}</span></span><kbd>${i+1}</kbd></button>`).join('')}</div><p class="note">Press B to open the bag, 1 to ${TOOLS.length} to pick an item.</p></div>`;
 $('#bagx').onclick=()=>toggleBag(false);$$('#bag .bi').forEach(b=>b.onclick=()=>{setTool(b.dataset.t);toast(TOOLS.find(t=>t[0]===b.dataset.t)[2]+' in hand.')})}
$$('#hotbar .slot[data-t]').forEach(b=>b.onclick=e=>{e.stopPropagation();setTool(b.dataset.t)});setTool('hand');
const anyOverlay=()=>st.panel||st.mapOpen||st.capOpen||st.aiOpen||!st.started||!$('#missions').hidden||!$('#settings').hidden||!$('#bag').hidden||!!$('#lab')&&!$('#lab').hidden||!!$('#drill')&&!$('#drill').hidden;
function lock(){if(anyOverlay()||st.touch)return;audio();try{const p=cv.requestPointerLock&&cv.requestPointerLock({unadjustedMovement:false});if(p&&p.catch)p.catch(()=>{st.noLock=true})}catch(e){st.noLock=true}}
document.addEventListener('pointerlockchange',()=>{st.locked=document.pointerLockElement===cv;$('#app').classList.toggle('locked',st.locked);if(!st.locked)st.keys={}});
document.addEventListener('pointerlockerror',()=>{st.noLock=true;toast('Mouse lock is blocked here: drag to look, click to use.','info')});
cv.addEventListener('mousedown',e=>{if(anyOverlay())return;audio();if(!st.locked&&!st.noLock&&e.button===0){lock();return}st.drag={x:e.clientX,y:e.clientY,moved:0,b:e.button}});
window.addEventListener('mousemove',e=>{if(st.locked){look(e.movementX,e.movementY)}else if(st.drag){const dx=e.clientX-st.drag.x,dy=e.clientY-st.drag.y;st.drag.moved+=Math.abs(dx)+Math.abs(dy);st.drag.x=e.clientX;st.drag.y=e.clientY;look(dx*1.4,dy*1.4)}});
window.addEventListener('mouseup',e=>{if(st.locked){use(e.button)}else if(st.drag){if(st.drag.moved<6)use(st.drag.b);st.drag=null}});
cv.addEventListener('contextmenu',e=>e.preventDefault());
function look(dx,dy){const s=.0022*CFG.sens;st.yaw+=dx*s;st.pitch-=dy*s*(CFG.invert?-1:1);st.pitch=Math.max(-1.45,Math.min(1.45,st.pitch))}
const typing=()=>{const a=document.activeElement;return a&&(a.tagName==='INPUT'||a.tagName==='TEXTAREA'||a.tagName==='SELECT'||a.isContentEditable)};
window.addEventListener('keydown',e=>{if(typing()){if(e.key==='Escape')document.activeElement.blur();return}const k=e.key.toLowerCase();
 if(k==='escape'){if($('#drill')&&!$('#drill').hidden)$('#drill').hidden=true;else if($('#lab')&&!$('#lab').hidden)$('#lab').hidden=true;else if(!$('#bag').hidden)toggleBag(false);else if(st.panel)closePanel();else if(st.socOpen)toggleSoc(false);else if(st.mapOpen)toggleMap(false);else if(st.capOpen)toggleCap(false);else if(st.aiOpen)toggleAi(false);else if(!$('#missions').hidden)$('#missions').hidden=true;else if(!$('#settings').hidden)$('#settings').hidden=true;return}
 if(!st.started)return;
 if(k==='o'){toggleSoc();return}if(k==='m'){toggleMap();return}if(k==='p'){toggleCap();return}if(k==='h'){toggleAi();return}
 if(k==='b'){toggleBag();return}
 if(st.panel||st.mapOpen)return;
 st.keys[k]=true;if(/^[1-9]$/.test(k)&&TOOLS[+k-1])setTool(TOOLS[+k-1][0]);if(k==='e'){if(st.hover)openPanel(st.hover.dev);else if(st.npc)talk(st.npc)}if(k==='q'){st.pending=null;toast('Cable dropped.')}if(k==='l')openLab();
 if(k==='z'&&st.undo){const u=st.undo;st.undo=null;const er=NL.connect(u.a,u.b,u.kind);if(!er){toast('Cable put back.');sfx('plug')}}
 if(k==='g'){const nx=st.mission&&st.mission.hints;if(nx)showHint()}
 if([' ','arrowup','arrowdown','arrowleft','arrowright'].includes(k))e.preventDefault()});
window.addEventListener('keyup',e=>{st.keys[e.key.toLowerCase()]=false});
window.addEventListener('blur',()=>{st.keys={}});

function use(button){if(!st.started||anyOverlay())return;const h=st.hover;
 if(button===2){if(st.pending){st.pending=null;toast('Cable dropped.');return}if(h&&h.port&&h.port.ifc.link)unplug(h.port);return}
 if(!h)return;
 if(st.tool==='hand'){if(h.port&&h.port.ifc.link){unplug(h.port);return}openPanel(h.dev);return}
 if(st.tool==='tester'){if(h.port)tester(h.port);else openPanel(h.dev);return}
 if(st.tool==='console'){consoleTo(h.dev);return}
 if(!h.port){if(st.pending)toast('Aim at a port to plug the other end in.');else openPanel(h.dev);return}
 const P=h.port,f=P.ifc;
 if(!st.pending){if(f.link){toast(`${f.dev.name} ${f.name} already has a cable. Hold the hand (1) and click it to unplug.`,'err');sfx('err');return}
  if(f.kind!==(st.tool==='xo'?'cu':st.tool)){toast(st.tool==='fiber'?`${f.name} is an RJ45 copper port. Fiber needs an SFP port.`:`${f.name} is an SFP fiber port. Use the fiber cable (4).`,'err');sfx('err');return}
  st.pending=P;sfx('plug');toast(`Cable plugged into ${f.dev.name} ${f.name}. Now click the port at the other end.`);return}
 if(P===st.pending){st.pending=null;sfx('unplug');toast('Cable removed.');return}
 const er=NL.connect(st.pending.ifc,f,st.tool);if(er){toast(er,'err');sfx('err');return}
 const bad=NL.wiringNote(f);if(bad){sfx('err');toast(`Plugged in, but the link LEDs stay dark. ${bad}`,'err')}else{sfx('plug');toast(`Connected ${st.pending.ifc.dev.name} ${st.pending.ifc.name} ⇄ ${f.dev.name} ${f.name}`,'ok')}st.pending=null;checkSoon()}
function consoleTo(d){if(!isNetDev(d)){toast(`${d.name} has no console port. Console cables are for routers and switches. Press E to open it.`,'err');sfx('err');return}
 const was=d.con;d.con=true;sfx('plug');if(!was){d.term=[];toast(`Console cable in ${d.name}. Terminal session open on your laptop.`,'ok')}openPanel(d,'Terminal');S.flags['console:'+d.name]=true}
function unplug(P){const f=P.ifc,o=NL.peer(f);st.undo={a:f,b:o,kind:f.link.kind};NL.disconnect(f);sfx('unplug');toast(`Unplugged ${f.dev.name} ${f.name} ⇄ ${o.dev.name} ${o.name}. Press Z to undo.`)}
function tester(P){const f=P.ifc,o=NL.peer(f),up=NL.linkUp(f),bad=NL.wiringNote(f);const rows=[['Port',`${f.dev.name} ${f.name}${/^Gi/.test(f.name)?' (auto-MDIX)':''}`],['Type',f.kind==='fiber'?'SFP fiber (1000BASE-SX)':'RJ45 copper'],f.link&&f.kind==='cu'?['Cable',f.link.kind==='xo'?'Crossover (1↔3, 2↔6)':'Straight-through (1-1, 2-2)']:null,['Link',f.link?(up?'UP':bad?'DOWN: wrong cable type':f.err||o&&o.err?'DOWN: port err-disabled':'DOWN (other end shut?)'):'No cable'],bad?['Why',bad]:null,
 ['Admin',f.admin?'enabled':'shutdown'],o?['Other end',`${o.dev.name} ${o.name}`]:null,f.sw?['Switchport',f.sw.mode==='trunk'?'trunk (802.1Q)':'access VLAN '+f.sw.vlan+(f.dev.vlans.has(f.sw.vlan)?'':' (VLAN missing!)')]:null,
 f.ip?['IP',N(f.ip)+'/'+NL.mask2len(f.mask)]:null,['Counters',`${f.rx} in · ${f.tx} out`]].filter(Boolean);
 $('#tester').innerHTML=`<div class="tt-h">Cable tester</div>`+rows.map(r=>`<div class="tt-r"><span>${esc(r[0])}</span><b>${esc(r[1])}</b></div>`).join('');$('#tester').hidden=false;clearTimeout(st.testT);st.testT=setTimeout(()=>$('#tester').hidden=true,6000)}

/* touch */
if(matchMedia('(pointer:coarse)').matches){st.touch=true;$('#app').classList.add('touch')}
{const pad=$('#joy'),nub=$('#joy i');let jid=null,jc=null,lid=null,lp=null;
 cv.addEventListener('touchstart',e=>{audio();for(const t of e.changedTouches){if(lid===null){lid=t.identifier;lp={x:t.clientX,y:t.clientY,x0:t.clientX,y0:t.clientY,t:performance.now()}}}},{passive:true});
 cv.addEventListener('touchmove',e=>{for(const t of e.changedTouches)if(t.identifier===lid){look((t.clientX-lp.x)*2,(t.clientY-lp.y)*2);lp.x=t.clientX;lp.y=t.clientY}},{passive:true});
 cv.addEventListener('touchend',e=>{for(const t of e.changedTouches)if(t.identifier===lid){if(Math.hypot(t.clientX-lp.x0,t.clientY-lp.y0)<10&&performance.now()-lp.t<300)use(0);lid=null}},{passive:true});
 pad.addEventListener('touchstart',e=>{e.preventDefault();const t=e.changedTouches[0];jid=t.identifier;const r=pad.getBoundingClientRect();jc={x:r.left+r.width/2,y:r.top+r.height/2}},{passive:false});
 pad.addEventListener('touchmove',e=>{e.preventDefault();for(const t of e.changedTouches)if(t.identifier===jid){let dx=(t.clientX-jc.x)/50,dy=(t.clientY-jc.y)/50;const l=Math.hypot(dx,dy);if(l>1){dx/=l;dy/=l}st.joy=[dx,dy];nub.style.transform=`translate(${dx*34}px,${dy*34}px)`}},{passive:false});
 pad.addEventListener('touchend',e=>{jid=null;st.joy=null;nub.style.transform=''});
 $('#tUse').onclick=()=>use(0);$('#tOpen').onclick=()=>{if(st.hover)openPanel(st.hover.dev)}}

/* ---------- movement ---------- */
function move(dt){let fx=0,fz=0;const k=st.keys;if(k.w||k.arrowup)fz+=1;if(k.s||k.arrowdown)fz-=1;if(k.a||k.arrowleft)fx-=1;if(k.d||k.arrowright)fx+=1;if(st.joy){fx+=st.joy[0];fz-=st.joy[1]}
 const sp=(k.shift?4.6:2.5);const l=Math.hypot(fx,fz);const fwd=[Math.sin(st.yaw),-Math.cos(st.yaw)],rt=[Math.cos(st.yaw),Math.sin(st.yaw)];
 let tx=0,tz=0;if(l>0){const n=Math.min(1,l);tx=(fwd[0]*fz+rt[0]*fx)/l*sp*n;tz=(fwd[1]*fz+rt[1]*fx)/l*sp*n}
 const a=1-Math.exp(-dt*10);st.vel[0]+=(tx-st.vel[0])*a;st.vel[1]+=(tz-st.vel[1])*a;
 st.pos[0]+=st.vel[0]*dt;st.pos[2]+=st.vel[1]*dt;WORLD.collide(st.pos,.28);
 const spd=Math.hypot(st.vel[0],st.vel[1]);const pb=st.bob;st.bob+=spd*dt*2.2;if(Math.floor(pb/Math.PI)!==Math.floor(st.bob/Math.PI)&&spd>1)sfx('step')}

/* ---------- HUD hover ---------- */
function hoverText(h){if(!h)return '';const d=h.dev;
 if(h.port){const f=h.port.ifc,o=NL.peer(f);const up=NL.linkUp(f);
  const bits=[f.kind==='fiber'?'SFP fiber':'RJ45',f.sw?(f.sw.mode==='trunk'?'trunk':'VLAN '+f.sw.vlan):f.ip?N(f.ip)+'/'+NL.mask2len(f.mask):'',o?`→ ${o.dev.name} ${o.name}`:'empty'].filter(Boolean);
  const act=st.tool==='hand'?(f.link?'Click: unplug':'E: open device'):st.tool==='tester'?'Click: test port':st.tool==='console'?(isNetDev(d)?'Click: connect console':'No console port'):st.pending?(st.pending===h.port?'Click: remove cable':'Click: plug other end'):(f.link?'Port in use':'Click: plug cable');
  return `<div class="hv-t"><i class="dot ${f.link?(up?'g':'a'):'o'}"></i>${esc(d.name)} <b>${esc(f.name)}</b></div><div class="hv-s">${esc(bits.join(' · '))}</div><div class="hv-k">${act}</div>`}
 const ip=NL.l3ifs(d).filter(f=>f.ip).map(f=>N(f.ip)).slice(0,2).join(', ');
 return `<div class="hv-t">${esc(d.name)}</div><div class="hv-s">${esc(d.model)}${ip?' · '+esc(ip):''}</div><div class="hv-k">${st.tool==='console'?(isNetDev(d)?'Click: connect console':'No console port'):isNetDev(d)&&!d.con?'E: ports · console cable (5) for the CLI':'E or click: open'}</div>`}
let lastHover='';
function hud(){const h=st.hover;const html=hoverText(h);if(html!==lastHover){$('#hover').innerHTML=html;$('#hover').hidden=!html;lastHover=html}
 $('#xh').className=h?(h.port?'port':'dev'):'';const p=st.pending;$('#carry').hidden=!p;if(p)$('#carry').innerHTML=`<span class="cbl ${st.tool}"></span>Carrying ${st.tool==='fiber'?'fiber':st.tool==='xo'?'Cat6 crossover':'Cat6 straight'} from <b>${esc(p.ifc.dev.name)} ${esc(p.ifc.name)}</b> · right-click or Q to drop`}

/* ---------- device panel ---------- */
const TYPE_ICON={router:'router',l3switch:'switch',switch:'switch',firewall:'fw',ap:'ap',pc:'pc',laptop:'laptop',server:'server',printer:'printer',isp:'isp'};
function tabsFor(d){const t=d.type;if(t==='router'||t==='switch'||t==='l3switch')return['Terminal','Ports','Info'];if(t==='firewall')return['Rules','Ports'];if(t==='isp')return['Terminal','Info','Ports'];if(t==='ap')return['Wireless','Ports'];
 if(t==='pc')return['Terminal','IP settings','Browser','Ports'];if(t==='laptop')return['Wi-Fi','Terminal','IP settings','Browser'];if(t==='server')return['Services','IP settings','Terminal','Ports'].concat(d.svc.web&&d.svc.web.app?['Web app']:[]);if(t==='printer')return['IP settings','Ports'];return['Info','Ports']}
function openPanel(d,tab){if(!d)return;if(document.pointerLockElement)document.exitPointerLock();st.panel=d;const tabs=tabsFor(d);st.tab=tab&&tabs.includes(tab)?tab:tabs[0];$('#panel').hidden=false;$('#app').classList.add('pan');renderPanel();S.flags['open:'+d.name]=true}
function closePanel(){st.panel=null;$('#panel').hidden=true;$('#app').classList.remove('pan')}
function renderPanel(){const d=st.panel;if(!d)return;const tabs=tabsFor(d);const up=d.ifs.some(f=>NL.linkUp(f));
 $('#panel').innerHTML=`<header><svg class="dico"><use href="#i-${TYPE_ICON[d.type]}"/></svg><div class="pt"><h2>${esc(d.name)}</h2><p>${esc(d.model)}</p></div><span class="chip ${up?'g':'r'}">${up?'online':'offline'}</span><button class="x" id="pclose" aria-label="Close">✕</button></header>
 <nav class="tabs">${tabs.map(t=>`<button class="${t===st.tab?'on':''}" data-tab="${t}">${t}</button>`).join('')}</nav><div class="pbody" id="pbody"></div>`;
 $('#pclose').onclick=closePanel;$$('#panel .tabs button').forEach(b=>b.onclick=()=>{st.tab=b.dataset.tab;renderPanel()});
 const B=$('#pbody');({Terminal:termTab,Ports:portsTab,Info:infoTab,'IP settings':ipTab,Browser:browserTab,'Wi-Fi':wifiTab,Services:svcTab,'Web app':webappTab,Rules:fwTab,Wireless:apTab})[st.tab](d,B)}

/* terminal */
function termOut(d,text,mode){d.term=d.term||[];if(mode==='clear'){d.term=[];}else if(mode==='inline'&&d.term.length){d.term[d.term.length-1]+=text}else for(const l of String(text).split('\n'))d.term.push(l);
 if(d.term.length>600)d.term.splice(0,d.term.length-600);d.termT=S.now;if(st.panel===d&&st.tab==='Terminal')paintTerm(d)}
function paintTerm(d){const el=$('#tscroll');if(!el)return;el.textContent=d.term.join('\n');el.scrollTop=el.scrollHeight;const p=$('#tprompt');if(p)p.textContent=d.sess&&d.sess.busy?'':CLI.prompt(d)}
const CHIPS={router:['enable','configure terminal','show ip interface brief','show ip route','show running-config','show ip nat translations','show cdp neighbors','?'],
 l3switch:['enable','configure terminal','show ip interface brief','show vlan brief','show ip route','show interfaces trunk','show access-lists','?'],
 switch:['enable','configure terminal','show vlan brief','show interfaces status','show interfaces trunk','show mac address-table','show cdp neighbors','?'],
 host:['ipconfig','ipconfig /renew','ping 10.0.10.1','ping 8.8.8.8','tracert 8.8.8.8','nslookup intranet.moosa.local','arp -a','help']};
function termTab(d,B){if(isNetDev(d)&&!d.con){B.innerHTML=`<div class="nocon"><svg class="ico"><use href="#i-console"/></svg><h3>No console session</h3><p>${esc(d.name)} has no screen or keyboard. Take the <b>console cable (5)</b> from your bag and click ${esc(d.name)}: a terminal opens on your laptop.</p><p class="mut">Already set up SSH? Log in from a PC instead: <code>ssh -l admin ${esc(NL.l3ifs(d).filter(f=>f.ip).map(f=>N(f.ip))[0]||'its-ip')}</code></p></div>`;return}
 const s=CLI.sess(d);if(!d.term||!d.term.length){d.term=s.mode==='host'?['Microsoft Windows [Version 10.0.22631]','(c) Microsoft Corporation. All rights reserved.','','Type help for a list of commands.','']:[...(d.banner?[d.banner,'']:[]),`${d.name} con0 is now available`,'','Press RETURN to get started.','',`Type ? at any point to list the commands you can use.`,'']}
 const A=CLI.act(d),chips=CHIPS[A.s.mode==='host'?'host':A.d.type]||[];
 B.innerHTML=`<div class="term">${isNetDev(d)?`<div class="putty">PuTTY · Serial COM3 · 9600 baud · ${esc(d.name)}</div>`:''}<pre id="tscroll"></pre><div class="tline"><span id="tprompt"></span><input id="tin" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Command"></div></div>
 <div class="chips">${chips.map(c=>`<button data-c="${esc(c)}">${esc(c)}</button>`).join('')}<button class="ai" id="tExplain">Ask the mentor about this</button></div>`;
 paintTerm(d);const inp=$('#tin');let hi=s.hist.length;setTimeout(()=>inp.focus(),30);
 $('.term').addEventListener('mouseup',()=>{if(!getSelection().toString())inp.focus()});
 $$('.chips button[data-c]').forEach(b=>b.onclick=()=>{if(b.dataset.c==='?'){exec('?');return}inp.value=b.dataset.c;inp.focus()});
 $('#tExplain').onclick=()=>{toggleAi(true);askAi(`Explain the last output on ${d.name} and tell me what to do next.`)};
 async function exec(line){if(s.busy)return;termOut(d,CLI.prompt(d)+(CLI.secret(d)?'':line));s.busy=true;paintTerm(d);try{await CLI.run(d,line,(t,m)=>termOut(d,t,m))}catch(e){termOut(d,'% Error: '+e.message)}s.busy=false;paintTerm(d);inp.type=CLI.secret(d)?'password':'text';renderTicket();checkSoon();if(st.panel===d)$('#pbody .chip')}
 inp.type=CLI.secret(d)?'password':'text';
 inp.addEventListener('keydown',e=>{if(e.key==='Enter'){const v=inp.value;inp.value='';hi=s.hist.length+1;if(!v.trim()&&!CLI.secret(d)&&!(CLI.act(d).s.await)){termOut(d,CLI.prompt(d));return}exec(v)}
  else if(e.key==='ArrowUp'){if(s.hist.length){hi=Math.max(0,Math.min(hi,s.hist.length)-1);inp.value=s.hist[hi]||''}e.preventDefault()}
  else if(e.key==='ArrowDown'){hi=Math.min(s.hist.length,hi+1);inp.value=s.hist[hi]||'';e.preventDefault()}
  else if(e.key==='Tab'){inp.value=CLI.complete(d,inp.value);e.preventDefault()}
  else if(e.key==='?'&&CLI.act(d).s.mode!=='host'&&!CLI.act(d).s.await){e.preventDefault();termOut(d,CLI.prompt(d)+inp.value+'?');CLI.run(d,inp.value+(inp.value&&!inp.value.endsWith(' ')?'?':' ?'),t=>termOut(d,t),true)}
  else if(e.key==='Escape'){closePanel()}
  else if(e.key==='z'&&e.ctrlKey){if(s.mode!=='host'&&s.mode!=='user'&&s.mode!=='priv'){s.mode='priv';termOut(d,'^Z');paintTerm(d)}}})}
/* ports */
function portsTab(d,B){const rows=d.ifs.filter(f=>f.kind!=='wifi'||!NL.isSwitchT(d.type)).map(f=>{const o=NL.peer(f),up=NL.linkUp(f);
  const mode=f.sw?(f.sw.mode==='trunk'?'trunk':'VLAN '+f.sw.vlan):f.ip?N(f.ip)+'/'+NL.mask2len(f.mask):'';
  return `<tr><td><i class="dot ${f.link?(up?'g':'a'):f.admin?'o':'r'}"></i>${esc(f.name)}</td><td>${f.kind==='fiber'?'SFP':f.kind==='wifi'?'Wi-Fi':'RJ45'}</td><td>${esc(mode)}</td><td>${o?esc(o.dev.name+' '+o.name):'<span class="mut">—</span>'}</td><td class="r">${f.link&&f.kind!=='wifi'?`<button class="sm" data-u="${esc(f.name)}">Unplug</button>`:''}</td></tr>`}).join('');
 B.innerHTML=`<div class="scroll"><table class="ptab"><thead><tr><th>Port</th><th>Type</th><th>Mode / IP</th><th>Connected to</th><th></th></tr></thead><tbody>${rows}</tbody></table></div><p class="note">Green: link up. Amber: cable in but the link is down. Red: shut down.</p>`;
 $$('#pbody [data-u]').forEach(b=>b.onclick=()=>{const f=NL.ifByName(d,b.dataset.u);const P=WORLD.portOf(f);if(P)unplug(P);else NL.disconnect(f);renderPanel()})}
function infoTab(d,B){const L=NL.l3ifs(d).filter(f=>f.ip);B.innerHTML=`<dl class="kv"><dt>Model</dt><dd>${esc(d.model)}</dd><dt>Role</dt><dd>${esc(ROLE[d.type]||'')}</dd>${L.map(f=>`<dt>${esc(f.name)}</dt><dd>${N(f.ip)}/${NL.mask2len(f.mask)}</dd>`).join('')}
 ${d.type==='isp'?'<dt>Upstream</dt><dd>Internet (public DNS 8.8.8.8, example.com, moosa.tv)</dd><dt>Rule</dt><dd>Packets from private 10.x / 172.16.x / 192.168.x sources are dropped</dd>':''}</dl><p class="note">${esc(LEARN[d.type]||'')}</p>`}
const ROLE={router:'Edge router: routes between the office and the ISP and does NAT',l3switch:'Core Layer 3 switch: VLAN gateways (SVIs), inter-VLAN routing, DHCP relay',switch:'Access switch: connects end devices, VLAN access ports, trunk uplink',isp:'Internet service provider handoff',firewall:'Transparent firewall between R1 and the ISP'};
const LEARN={router:'A router forwards packets between different IP networks using its routing table. Try "show ip route".',l3switch:'Each VLAN is its own subnet. The SVI (interface vlan X) is that subnet\'s default gateway.',switch:'Switches forward frames by MAC address inside one VLAN. Trunks carry many VLANs with 802.1Q tags.',isp:'Your public address 203.0.113.2/30 is on R1 Gi0/0. The ISP gateway is 203.0.113.1.'};
/* host ip */
function ipTab(d,B){const f=d.ifs.find(x=>x.kind==='wifi'&&x.link)||d.ifs[0];B.innerHTML=`<form id="ipf" class="form">
 <div class="seg"><label><input type="radio" name="mode" value="dhcp" ${d.dhcp?'checked':''}> DHCP (automatic)</label><label><input type="radio" name="mode" value="static" ${!d.dhcp?'checked':''}> Static</label></div>
 <label>IPv4 address<input id="f_ip" value="${f.ip?N(f.ip):''}" inputmode="decimal"></label><label>Subnet mask<input id="f_mask" value="${f.mask?N(f.mask):'255.255.255.0'}" inputmode="decimal"></label>
 <label>Default gateway<input id="f_gw" value="${d.gw?N(d.gw):''}" inputmode="decimal"></label><label>DNS server<input id="f_dns" value="${d.dns?N(d.dns):''}" inputmode="decimal"></label>
 <div class="row"><button class="pri">Save</button>${d.dhcp?'<button type="button" id="renew">Renew DHCP lease</button>':''}</div><p class="note" id="ipmsg">${esc(f.name)} · MAC ${esc(f.mac)}${f.ip&&N(f.ip).startsWith('169.254')?' · <b class="warn">169.254.x.x means no DHCP server answered</b>':''}</p></form>`;
 const sync=()=>{const dh=$('#ipf [name=mode]:checked').value==='dhcp';['f_ip','f_mask','f_gw','f_dns'].forEach(id=>$('#'+id).disabled=dh)};sync();$$('#ipf [name=mode]').forEach(r=>r.onchange=sync);
 $('#ipf').onsubmit=e=>{e.preventDefault();const dh=$('#ipf [name=mode]:checked').value==='dhcp';if(dh){d.dhcp=true;NL.dhcpStart(d,f);toast('Requesting an address from DHCP…');setTimeout(renderPanel,300);return}
  const ip=I($('#f_ip').value),m=I($('#f_mask').value),gw=$('#f_gw').value.trim()?I($('#f_gw').value):0,dns=$('#f_dns').value.trim()?I($('#f_dns').value):0;
  if(ip===null||m===null||!NL.validMask(m)||gw===null||dns===null){$('#ipmsg').innerHTML='<b class="warn">Check the addresses: each one is four numbers 0-255.</b>';return}
  if(gw&&!NL.same(ip,gw,m)){$('#ipmsg').innerHTML='<b class="warn">The gateway must be in the same subnet as the address.</b>';return}
  d.dhcp=false;f.ip=ip;f.mask=m;d.gw=gw;d.dns=dns;NL.emit('cfg',d);toast('Static address saved.','ok');renderPanel()};
 const rn=$('#renew');if(rn)rn.onclick=()=>{NL.dhcpStart(d,f);toast('Renewing…');const t0=S.now;const iv=setInterval(()=>{if(d.dhcpState&&d.dhcpState.phase!=='discover'&&d.dhcpState.phase!=='request'||S.now-t0>40){clearInterval(iv);if(st.panel===d&&st.tab==='IP settings')renderPanel()}},250)}}
/* browser */
function browserTab(d,B){const b=d.browser||{url:'http://intranet.moosa.local'};B.innerHTML=`<div class="browser"><form id="bf" class="bar"><span class="lock">⌂</span><input id="burl" value="${esc(b.url)}" aria-label="Address"><button class="pri">Go</button></form><div class="page" id="bpage">${pageHtml(b)}</div></div>
 <div class="chips">${['http://intranet.moosa.local','http://example.com','http://moosa.tv','http://10.0.99.20'].map(u=>`<button data-u="${u}">${u.replace('http://','')}</button>`).join('')}</div>`;
 const go=async u=>{if(!/^https?:\/\//.test(u))u='http://'+u;d.browser={url:u,loading:true};$('#bpage').innerHTML=pageHtml(d.browser);const r=await NL.http(d,u);d.browser={url:u,res:r};if(st.panel===d&&st.tab==='Browser'){$('#bpage').innerHTML=pageHtml(d.browser);$('#burl').value=u;wire()}checkSoon()};
 const wire=()=>$$('#bpage form[data-app]').forEach(f=>f.onsubmit=e=>{e.preventDefault();const h=(d.browser.url.match(/^https?:\/\/([^/?#]+)/)||[,'intranet.moosa.local'])[1];const v=n=>encodeURIComponent(f.elements[n].value);go(f.dataset.app==='login'?`http://${h}/login?user=${v('user')}&pass=${v('pass')}`:`http://${h}/search?q=${v('q')}`)});wire();
 $('#bf').onsubmit=e=>{e.preventDefault();go($('#burl').value.trim())};$$('#pbody .chips [data-u]').forEach(x=>x.onclick=()=>{$('#burl').value=x.dataset.u;go(x.dataset.u)})}
function pageHtml(b){if(b.loading)return `<div class="loading"><span class="spin"></span>Connecting to ${esc(b.url.replace(/^https?:\/\//,''))}… watch the packets travel.</div>`;if(!b.res)return '<div class="blank">Type an address and press Go.</div>';const r=b.res;
 if(r.ok&&r.app)return appHtml(r);
 if(r.ok)return `<article><h1>${esc(r.title)}</h1><p>${esc(r.body)}</p><footer>Served by ${N(r.ip)}</footer></article>`;
 const E={nx:['DNS_PROBE_FINISHED_NXDOMAIN','The DNS server does not know this name.'],nodns:['DNS_PROBE_NO_SERVER','This computer has no DNS server set.'],noroute:['ERR_ADDRESS_UNREACHABLE','No route: check the IP address and default gateway.'],timeout:['ERR_CONNECTION_TIMED_OUT','No answer. Something along the path drops the packets.'],refused:['ERR_CONNECTION_REFUSED','The host answered but has no web server.']}[r.err]||['ERR_FAILED',''];
 return `<div class="err"><h1>This site can't be reached</h1><p>${esc(E[1])}</p><code>${E[0]}</code></div>`}
function appHtml(r){const a=r.app,foot=`<footer>Served by ${N(r.ip)} · HTTP ${r.status}</footer>`;
 const login=(msg)=>`<form data-app="login" class="pform"><label>Username<input name="user" autocomplete="off" spellcheck="false"></label><label>Password<input name="pass" type="text" autocomplete="off" spellcheck="false"></label><button>Sign in</button></form>${msg||''}`;
 const search=(v)=>`<form data-app="search" class="pform row"><input name="q" placeholder="Search notices" value="${esc(v||'')}" autocomplete="off" spellcheck="false"><button>Search</button></form>`;
 const dbg=a.sql?`<pre class="dbg"><b>Debug (developer left it on):</b>\n${esc(a.sql)}</pre>`:'';const er=a.err?`<pre class="dbg bad">${esc(a.err)}</pre>`:'';
 if(a.kind==='home')return `<article class="portal"><h1>${esc(r.title)}</h1><p>${esc(r.body)}</p><h2>Staff sign-in</h2>${login()}<h2>Notice board</h2>${search()}${foot}</article>`;
 if(a.kind==='login'){if(a.ok)return `<article class="portal"><h1>Dashboard</h1><p class="who">Signed in as <b>${esc(a.as)}</b> (${esc(a.role)})</p><ul class="adm"><li>Staff records (214)</li><li>Exam papers, Grade 10</li><li>Payroll export</li><li>Change any password</li></ul>${dbg}${foot}</article>`;
  return `<article class="portal"><h1>Staff sign-in</h1>${a.user!==undefined?'<p class="bad">Wrong username or password.</p>':''}${login()}${dbg}${er}${foot}</article>`}
 if(a.kind==='search'){const head=a.ran?`<h2>Results for <span class="chip2">[HTML from the address bar was inserted here]</span></h2><div class="xss">⚠ The page ran a script that came from the address bar: <code>${esc(a.ran)}</code><br>Anyone who opens this link runs it. An attacker can send it to a teacher and steal their signed-in session.</div>`
  :a.encoded?`<h2>Results for “${esc(a.q)}”</h2><p class="okn">The search text was HTML-encoded, so the browser shows it as text and nothing runs.</p>`:`<h2>Results for “${esc(a.q)}”</h2>`;
  return `<article class="portal"><h1>Notice board</h1>${search(a.q)}${head}<ul class="hits">${a.hits.map(h=>`<li>${esc(h)}</li>`).join('')||'<li class="mut2">No notices match.</li>'}</ul>${foot}</article>`}
 return `<article><h1>${esc(r.title)}</h1><p>${esc(r.body)}</p>${foot}</article>`}
function webappTab(d,B){const A=d.svc.web.app;const S=NL.S;
 B.innerHTML=`<div class="form wapp"><p class="note">Source of the staff portal on ${esc(d.name)}. Pick how each page handles visitor input, then deploy.</p>
 <h3>login.php: checking the password</h3>
 <label class="code"><input type="radio" name="wq" value="0" ${A.patched.sqli?'':'checked'}><pre>$sql = "SELECT * FROM users WHERE username='" . $_GET['user'] .
        "' AND password='" . $_GET['pass'] . "'";
$row = $db->query($sql)->fetch();</pre></label>
 <label class="code"><input type="radio" name="wq" value="1" ${A.patched.sqli?'checked':''}><pre>$stmt = $db->prepare("SELECT * FROM users WHERE username = ? AND password = ?");
$stmt->execute([$_GET['user'], $_GET['pass']]);
$row = $stmt->fetch();</pre></label>
 <h3>search.php: showing what was searched</h3>
 <label class="code"><input type="radio" name="wx" value="0" ${A.patched.xss?'':'checked'}><pre>echo "&lt;h2&gt;Results for " . $_GET['q'] . "&lt;/h2&gt;";</pre></label>
 <label class="code"><input type="radio" name="wx" value="1" ${A.patched.xss?'checked':''}><pre>echo "&lt;h2&gt;Results for " . htmlspecialchars($_GET['q'], ENT_QUOTES, 'UTF-8') . "&lt;/h2&gt;";</pre></label>
 <label class="tl"><input type="checkbox" id="wdbg" ${A.debug?'checked':''}> Show SQL queries and errors to visitors (debug mode)</label>
 <button class="pri" id="wdep">Deploy</button>
 <h3>Web server log</h3><pre class="wlog">${esc(S.log.filter(l=>l.dev===d.name&&/^WEB-/.test(l.text)).slice(-8).map(l=>l.text).join('\n')||'(no requests yet)')}</pre></div>`;
 $('#wdep').onclick=()=>{const q=$('input[name=wq]:checked').value==='1',x=$('input[name=wx]:checked').value==='1',dbg=$('#wdbg').checked;const ch=[];if(q!==A.patched.sqli)ch.push(q?'login uses a prepared statement':'login builds SQL by joining strings');if(x!==A.patched.xss)ch.push(x?'search output is HTML-encoded':'search output is raw');if(dbg!==A.debug)ch.push(dbg?'debug on':'debug off');
  A.patched.sqli=q;A.patched.xss=x;A.debug=dbg;NL.log(d,null,'link','WEB-5-DEPLOY: new version of the staff portal'+(ch.length?': '+ch.join(', '):' (no changes)'));NL.emit('cfg',d);toast('Deployed.','ok');renderPanel();checkSoon()}}
/* wifi */
function wifiTab(d,B){const w=d.ifs.find(f=>f.kind==='wifi');const nets=NL.scan();const cs=d.wcfg;
 B.innerHTML=`<div class="wifi"><p class="stat">${w.link?`Connected to <b>${esc(cs.ssid)}</b> · ${w.ip?N(w.ip):'getting address…'}`:cs.state==='badpass'?'<b class="warn">Wrong password.</b>':cs.state==='notfound'?'<b class="warn">That network is not in range.</b>':'Not connected'}</p>
 <ul class="nets">${nets.length?nets.map(n=>`<li><button data-s="${esc(n.ssid)}"><span class="bars"></span><b>${esc(n.ssid)}</b><span>${n.secure?'Secured (WPA2)':'Open'}</span></button></li>`).join(''):'<li class="mut">No networks found. Is an access point broadcasting an SSID?</li>'}</ul>
 <form id="wf" class="form"><label>Network name (SSID)<input id="w_ssid" value="${esc(cs.ssid||'')}"></label><label>Password<input id="w_pass" type="password" value="${esc(cs.pass||'')}"></label><div class="row"><button class="pri">Connect</button>${w.link?'<button type="button" id="wdis">Disconnect</button>':''}</div></form></div>`;
 $$('.nets [data-s]').forEach(b=>b.onclick=()=>{$('#w_ssid').value=b.dataset.s;$('#w_pass').focus()});
 $('#wf').onsubmit=e=>{e.preventDefault();const er=NL.wifiJoin(d,$('#w_ssid').value.trim(),$('#w_pass').value);if(er)toast(er,'err');else{toast('Wi-Fi connected. Getting an address…','ok');sfx('ok')}d.dhcp=true;setTimeout(renderPanel,200)};
 const x=$('#wdis');if(x)x.onclick=()=>{NL.disconnect(w);d.wcfg.state='off';renderPanel()}}
/* services */
function svcTab(d,B){const s=d.svc;s.dhcp=s.dhcp||{on:false,pools:[],excl:[]};s.dns=s.dns||{on:false,records:[],fwd:0};s.web=s.web||{on:false,title:'',body:''};
 B.innerHTML=`<section class="svc"><h3><label class="tog"><input type="checkbox" id="sv_dns" ${s.dns.on?'checked':''}><span></span></label>DNS server</h3>
 <div class="scroll"><table class="ptab"><thead><tr><th>Name</th><th>Address</th><th></th></tr></thead><tbody>${s.dns.records.map((r,i)=>`<tr><td>${esc(r.name)}</td><td>${esc(r.ip)}</td><td class="r"><button class="sm" data-dr="${i}">Delete</button></td></tr>`).join('')}</tbody></table></div>
 <form id="dnsf" class="inline"><input id="dn_n" placeholder="name e.g. files.moosa.local" aria-label="Record name"><input id="dn_i" placeholder="10.0.99.30" aria-label="Record address" inputmode="decimal"><button class="pri">Add A record</button></form>
 <label class="lab">Forward unknown names to<input id="dn_f" value="${s.dns.fwd?N(s.dns.fwd):''}" placeholder="8.8.8.8"></label></section>
 <section class="svc"><h3><label class="tog"><input type="checkbox" id="sv_dhcp" ${s.dhcp.on?'checked':''}><span></span></label>DHCP server</h3>
 <div class="scroll"><table class="ptab"><thead><tr><th>Pool</th><th>Network</th><th>Gateway</th><th>DNS</th><th>Range</th><th>Leases</th></tr></thead><tbody>${s.dhcp.pools.map(p=>`<tr><td>${esc(p.name)}</td><td>${N(p.net)}/${NL.mask2len(p.mask)}</td><td>${N(p.gw)}</td><td>${N(p.dns)}</td><td>.${p.start&255}–.${p.end&255}</td><td>${Object.keys(p.leases||{}).length}</td></tr>`).join('')}</tbody></table></div>
 <p class="note">Pools are picked by the relay address (giaddr) that the core switch adds when it forwards a request.</p></section>
 <section class="svc"><h3><label class="tog"><input type="checkbox" id="sv_web" ${s.web.on?'checked':''}><span></span></label>Web server (HTTP)</h3><form id="webf" class="form"><label>Page title<input id="wb_t" value="${esc(s.web.title)}"></label><label>Page text<textarea id="wb_b" rows="3">${esc(s.web.body)}</textarea></label><div class="row"><button class="pri">Save page</button></div></form></section>`;
 $('#sv_dns').onchange=e=>{s.dns.on=e.target.checked;checkSoon()};$('#sv_dhcp').onchange=e=>{s.dhcp.on=e.target.checked};$('#sv_web').onchange=e=>{s.web.on=e.target.checked};
 $('#dn_f').onchange=e=>{const v=I(e.target.value);s.dns.fwd=v||0};
 $('#dnsf').onsubmit=e=>{e.preventDefault();const n=$('#dn_n').value.trim().toLowerCase(),ip=$('#dn_i').value.trim();if(!n||I(ip)===null){toast('Give a name and a valid IPv4 address.','err');return}
  s.dns.records=s.dns.records.filter(r=>r.name!==n);s.dns.records.push({name:n,ip});toast(`A record ${n} → ${ip} added.`,'ok');sfx('ok');renderPanel();checkSoon()};
 $$('[data-dr]').forEach(b=>b.onclick=()=>{s.dns.records.splice(+b.dataset.dr,1);renderPanel()});
 $('#webf').onsubmit=e=>{e.preventDefault();s.web.title=$('#wb_t').value;s.web.body=$('#wb_b').value;toast('Page saved.','ok')}}
/* AP */
function apTab(d,B){const w=d.wifi;const cl=d.ifs.filter(f=>f.kind==='wifi'&&f.link).map(f=>NL.peer(f).dev.name);
 B.innerHTML=`<form id="apf" class="form"><label class="tl"><span class="tog"><input type="checkbox" id="ap_on" ${w.on?'checked':''}><span></span></span>Radio on</label>
 <label>SSID (network name)<input id="ap_s" value="${esc(w.ssid)}" placeholder="Moosa-Guest"></label><label>WPA2 password<input id="ap_p" value="${esc(w.pass)}" placeholder="8 or more characters"></label>
 <div class="row"><button class="pri">Save</button></div><p class="note">Wired uplink: eth0 → ${esc((NL.peer(d.ifs[0])||{dev:{name:'not connected'}}).dev.name)} ${esc((NL.peer(d.ifs[0])||{}).name||'')}. Wireless clients land in the VLAN of that switch port.</p>
 <p class="note">Clients: ${cl.length?esc(cl.join(', ')):'none'}</p></form>`;
 $('#apf').onsubmit=e=>{e.preventDefault();const p=$('#ap_p').value;if(p&&p.length<8){toast('WPA2 passwords need at least 8 characters.','err');return}w.on=$('#ap_on').checked;w.ssid=$('#ap_s').value.trim();w.pass=p;toast('Access point saved.','ok');sfx('ok');checkSoon();renderPanel()}}
/* firewall */
function fwTab(d,B){const F=d.fw;B.innerHTML=`<div class="form"><label class="tl"><span class="tog"><input type="checkbox" id="fw_on" ${F.on?'checked':''}><span></span></span>Filtering on</label>
 <label>Default policy<select id="fw_def"><option value="stateful" ${F.def==='stateful'?'selected':''}>Stateful: allow out, allow replies in</option><option value="allow" ${F.def==='allow'?'selected':''}>Allow everything</option><option value="deny" ${F.def==='deny'?'selected':''}>Deny everything</option></select></label></div>
 <div class="scroll"><table class="ptab"><thead><tr><th>#</th><th>Action</th><th>Dir</th><th>Proto</th><th>Source</th><th>Destination</th><th>Port</th><th></th></tr></thead><tbody>${F.rules.map((r,i)=>`<tr><td>${i+1}</td><td class="${r.action==='deny'?'warn':'okc'}">${r.action}</td><td>${r.dir}</td><td>${r.proto}</td><td>${esc(r.src)}</td><td>${esc(r.dst)}</td><td>${r.port||'any'}</td><td class="r">${i?`<button class="sm" data-fu="${i}" aria-label="Move up">↑</button> `:''}<button class="sm" data-fr="${i}">Delete</button></td></tr>`).join('')||'<tr><td colspan="8" class="mut">No rules: only the default policy applies.</td></tr>'}</tbody></table></div>
 <form id="fwf" class="inline wrap"><select id="r_a" aria-label="Action"><option>deny</option><option>allow</option></select><select id="r_d" aria-label="Direction"><option value="out">out (LAN→Internet)</option><option value="in">in (Internet→LAN)</option><option value="any">any</option></select><select id="r_p" aria-label="Protocol"><option>any</option><option>tcp</option><option>udp</option><option>icmp</option></select><input id="r_s" placeholder="source any or 10.0.20.0/24" aria-label="Source"><input id="r_t" placeholder="dest any or 93.184.216.34/32" aria-label="Destination"><input id="r_o" placeholder="port" style="width:70px" aria-label="Port"><button class="pri">Add rule</button></form>
 <p class="note">Rules are checked top to bottom; the first match wins. Blocked: ${F.hits||0} packets. Tip: deny out tcp to 93.184.216.34/32 port 80 blocks example.com.</p>`;
 $('#fw_on').onchange=e=>F.on=e.target.checked;$('#fw_def').onchange=e=>F.def=e.target.value;$$('[data-fr]').forEach(b=>b.onclick=()=>{F.rules.splice(+b.dataset.fr,1);renderPanel()});$$('[data-fu]').forEach(b=>b.onclick=()=>{const i=+b.dataset.fu;[F.rules[i-1],F.rules[i]]=[F.rules[i],F.rules[i-1]];renderPanel()});
 $('#fwf').onsubmit=e=>{e.preventDefault();const r={action:$('#r_a').value,dir:$('#r_d').value,proto:$('#r_p').value,src:$('#r_s').value.trim()||'any',dst:$('#r_t').value.trim()||'any',port:+$('#r_o').value||0};F.rules.push(r);renderPanel()}}

/* ---------- SOC ---------- */
const WMAP=['............................................................','.......#######........##...........#######..................','....###########.....#.....######.##############.#####.......','..#############..........#######################.......#....','..###########...........##..#######################.........','....#########...........#######################.##..........','.....########..........########################.............','......######...........#####...##############...............','.......####............######.....##########.....#..........','........###.............######.....#######..#....##.........','.........###.............#####......####.....#..............','..........#####...........####.......##........##...........','...........#######.........###.................####.........','............######..........#..................######.......','............#####...............................#####.......','............####...................................#........','............###.............................................','.............##.............................................','............................................................','............................................................'];
const CW=1000/60,CH=440/20,HOME=[35*CW,8.6*CH];let socT=0,socEvKey='';
const regionPos=r=>({eu:[28.5*CW,3.6*CH],us:[11*CW,5.2*CH],asia:[46*CW,9.6*CH],sa:[16*CW,13*CH],af:[28*CW,11*CH]}[r]||[30*CW,2*CH]);
function toggleSoc(v){st.socOpen=v===undefined?!st.socOpen:v;if(st.socOpen&&document.pointerLockElement)document.exitPointerLock();$('#soc').hidden=!st.socOpen;
 if(st.socOpen){NL.S.flags['soc:open']=true;NL.emit('flags');socEvKey='';drawSocStatic();drawSoc()}}
function drawSocStatic(){let s='<defs><radialGradient id="hm"><stop offset="0" stop-color="#34c759" stop-opacity=".55"/><stop offset="1" stop-color="#34c759" stop-opacity="0"/></radialGradient></defs>';
 for(let x=0;x<=1000;x+=1000/12)s+=`<line x1="${x}" y1="0" x2="${x}" y2="440" stroke="#123038" stroke-width="1"/>`;for(let y=0;y<=440;y+=440/6)s+=`<line x1="0" y1="${y}" x2="1000" y2="${y}" stroke="#123038" stroke-width="1"/>`;
 WMAP.forEach((row,r)=>[...row].forEach((c,i)=>{if(c==='#')s+=`<circle cx="${(i+.5)*CW}" cy="${(r+.5)*CH}" r="3.1" fill="#1f5560"/>`}));
 s+=`<circle cx="${HOME[0]}" cy="${HOME[1]}" r="30" fill="url(#hm)"/><circle cx="${HOME[0]}" cy="${HOME[1]}" r="6" fill="#34c759"/><text x="${HOME[0]+12}" y="${HOME[1]+22}" fill="#bfe9c9" font-size="14" font-family="Inter Tight,system-ui">School · 203.0.113.2</text><g id="tarcs"></g><g id="tsrc"></g>`;$('#tsvg').innerHTML=s}
const SECRX=/%|Firewall|DNS query|captured|LOGIN|ARP|DHCP_SNOOP|psecure|SNMP|blocked|denied|refused|attack|spoof/i;
const sevClass=t=>{const m=String(t).match(/^%[A-Z0-9_]+-(\d)-/);const n=m?+m[1]:/captured|blocked|denied|Firewall/i.test(t)?4:6;return n<=3?['c','crit']:n<=4?['w','warn']:['i','info']};
function drawSoc(){const S=NL.S,T=S.threat,now=S.now;const win=T.ev.filter(e=>now-e.t<60);const fails=S.log.filter(l=>/LOGIN_FAILED/.test(l.text)&&now-l.t<60).length;
 $('#socK').innerHTML=`<span>Attack packets, last 60 s<b>${win.length}</b></span><span class="g">Blocked at FW1<b>${win.filter(e=>e.blocked).length}</b></span><span class="r">Reached the network<b>${win.filter(e=>!e.blocked).length}</b></span><span class="r">Failed logins<b>${fails}</b></span>`;
 let a='';for(const e of T.ev){const age=now-e.t;if(age>2.4||age<0)continue;const A=T.actors.find(x=>x.ip===NL.n2ip(e.src));const o=regionPos(A&&A.region);const mx=(o[0]+HOME[0])/2,my=Math.min(o[1],HOME[1])-90-Math.abs(o[0]-HOME[0])*.12;
  const k=Math.min(1,age/1.1);const col=e.blocked?'#7f93a0':'#ff453a';const end=e.blocked?.82:1;const q=t=>[(1-t)*(1-t)*o[0]+2*(1-t)*t*mx+t*t*HOME[0],(1-t)*(1-t)*o[1]+2*(1-t)*t*my+t*t*HOME[1]];const P=q(k*end);
  a+=`<path d="M${o[0]} ${o[1]} Q${mx} ${my} ${HOME[0]} ${HOME[1]}" fill="none" stroke="${col}" stroke-opacity="${(.5*(1-age/2.4)).toFixed(2)}" stroke-width="1.6" ${e.blocked?'stroke-dasharray="4 5"':''}/><circle cx="${P[0].toFixed(1)}" cy="${P[1].toFixed(1)}" r="${e.blocked?3:4}" fill="${col}"/>`;
  if(e.blocked&&k>=1)a+=`<circle cx="${q(end)[0].toFixed(1)}" cy="${q(end)[1].toFixed(1)}" r="${(4+age*6).toFixed(1)}" fill="none" stroke="#9db0bb" stroke-opacity="${(1-age/2.4).toFixed(2)}"/>`;
  if(!e.blocked&&k>=1)a+=`<circle cx="${HOME[0]}" cy="${HOME[1]}" r="${(8+age*14).toFixed(1)}" fill="none" stroke="#ff453a" stroke-opacity="${(1-age/2.4).toFixed(2)}"/>`}
 const ga=$('#tarcs');if(ga)ga.innerHTML=a;
 let sr='';for(const A of T.actors){if(now<A.start)continue;const o=regionPos(A.region);const live=!A.stop||now<A.stop;sr+=`<circle cx="${o[0]}" cy="${o[1]}" r="5" fill="${live?'#ff453a':'#55656e'}"/><text x="${o[0]+9}" y="${o[1]-8}" fill="#e7b8b5" font-size="12" font-family="ui-monospace,Menlo,monospace">${esc(A.ip)}</text>`}
 const gs=$('#tsrc');if(gs)gs.innerHTML=sr;
 const top=T.actors.filter(A=>now>=A.start);$('#socTop').innerHTML=top.length?'<thead><tr><th>Source</th><th>Seen as</th><th>Pkts</th><th>Blocked</th></tr></thead><tbody>'+top.map(A=>`<tr><td>${esc(A.ip)}</td><td>${esc(A.label)}</td><td>${A.sent||0}</td><td>${A.sent?Math.round(100*(A.blocked||0)/A.sent):0}%</td></tr>`).join('')+'</tbody>':'<tbody><tr><td class="mut">No traffic from the Internet so far. Internal threats show up only in the events below.</td></tr></tbody>';
 const f=$('#socF').value.trim().toLowerCase(),sec=$('#socSec').checked;const L=S.log.filter(l=>(!sec||l.drop||SECRX.test(l.text))&&(!f||(l.dev+' '+l.text).toLowerCase().includes(f))).slice(-160).reverse();
 const key=L.length+'|'+(L[0]?L[0].t:0)+'|'+f+sec;if(key===socEvKey)return;socEvKey=key;
 $('#socT').innerHTML='<thead><tr><th>Time</th><th>Device</th><th>Sev</th><th>Event</th></tr></thead><tbody>'+(L.map(l=>{const[c,n]=sevClass(l.text);const tt=Math.floor(l.t),mm=String(Math.floor(tt/60)).padStart(2,'0'),ss=String(tt%60).padStart(2,'0');return `<tr><td class="t">${mm}:${ss}</td><td class="d">${esc(l.dev)}</td><td><span class="sev ${c}">${n}</span></td><td>${esc(l.text)}</td></tr>`}).join('')||'<tr><td colspan="4" class="mut">No matching events.</td></tr>')+'</tbody>'}
$('#socF').oninput=()=>{socEvKey='';drawSoc()};$('#socSec').onchange=()=>{socEvKey='';drawSoc()};
$('#socRep').onsubmit=e=>{e.preventDefault();const v=$('#socIn').value.trim().toLowerCase();if(!v)return;NL.S.flags['report:'+v]=true;NL.emit('flags');const m=st.mission,M=$('#socMsg');
 if(m&&m.report){const ok=SC.reportOk(m,v);M.className='note '+(ok?'ok':'bad');M.textContent=ok?`Report accepted: the evidence points to ${v}.`:`The evidence does not point to "${v}". Look at the events again.`}else{M.className='note';M.textContent='Report filed.'}renderTicket()};

/* ---------- map ---------- */
const MAPPOS={'ISP-ONT':[500,95],FW1:[500,165],R1:[500,235],CORE:[500,320],'SRV-DNS':[760,290],'SRV-WEB':[800,370],ASW1:[300,430],ASW2:[760,450],'STAFF-PC1':[70,565],'STAFF-PC2':[192,565],'STAFF-PC3':[314,565],'GUEST-KIOSK':[436,565],AP1:[540,460],LAPTOP:[580,570],RECEPTION:[720,570],PRINTER:[850,570],'SPARE-PC':[120,480]};const MAPPOS0={...MAPPOS};
function toggleMap(v){st.mapOpen=v===undefined?!st.mapOpen:v;if(st.mapOpen&&document.pointerLockElement)document.exitPointerLock();$('#map').hidden=!st.mapOpen;if(st.mapOpen)drawMapStatic()}
function drawMapStatic(){const pos=id=>MAPPOS[id]||[50,50];let s=`<defs><filter id="gl"><feGaussianBlur stdDeviation="2.5"/></filter></defs><g class="cloud"><ellipse cx="500" cy="30" rx="86" ry="24"/><text x="500" y="35">Internet</text></g><line class="lk wan" x1="500" y1="54" x2="500" y2="80"/>`;
 for(const L of S.links){const a=pos(L.a.dev.id),b=pos(L.b.dev.id);const up=NL.linkUp(L.a)&&NL.linkUp(L.b);s+=`<line class="lk ${L.kind} ${up?'':'down'}" x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}"/>`;
  const lab=(p,q,f)=>{const t=Math.min(.42,34/Math.max(1,Math.hypot(q[0]-p[0],q[1]-p[1])));const x=p[0]+(q[0]-p[0])*t,y=p[1]+(q[1]-p[1])*t;return `<text class="pl" x="${x.toFixed(0)}" y="${(y+4).toFixed(0)}">${esc(f.name.replace('wlan-','').slice(0,10))}</text>`};if(L.kind!=='wifi')s+=lab(a,b,L.a)+lab(b,a,L.b)}
 for(const d of S.devs){const p=pos(d.id);const ips=NL.l3ifs(d).filter(f=>f.ip&&!f.isSvi).map(f=>N(f.ip));const svis=[...d.svis.values()].filter(f=>f.ip&&d.type==='l3switch').map(f=>'V'+f.vlan+' .'+(f.ip&255));
  const up=d.ifs.some(f=>NL.linkUp(f));s+=`<g class="node ${up?'':'off'}" data-id="${esc(d.id)}" transform="translate(${p[0]},${p[1]})"><rect x="-56" y="-19" width="112" height="38" rx="9"/><use href="#i-${TYPE_ICON[d.type]}" x="-50" y="-12" width="24" height="24"/><text class="nn" x="-22" y="-2">${esc(d.name)}</text><text class="ni" x="-22" y="12">${esc((ips[0]||svis.join(' ')||(d.type.includes('switch')?'L2':'')).slice(0,18))}</text></g>`}
 s+='<g id="mpk"></g>';$('#msvg').innerHTML=s;$$('#msvg .node').forEach(g=>g.onclick=()=>{const d=NL.dev(g.dataset.id);toggleMap(false);openPanel(d)})}
const PCOL={arp:'#ffbf26',icmp:'#34d4ff',dhcp:'#c07bff',dns:'#5b8cff',http:'#40e070',ssh:'#ff7ad9',ip:'#ddd',eth:'#ccc',udp:'#ff9a5c'};
function drawMapPackets(){const g=$('#mpk');if(!g)return;const pos=id=>MAPPOS[id]||[50,50];let s='';for(const v of S.vis){const k=(S.now-v.t0)/(v.t1-v.t0);if(k<0||k>1)continue;const L=v.link;const a=pos(L.a.dev.id),b=pos(L.b.dev.id);const t=v.from===0?k:1-k;
  const x=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t;s+=`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9" fill="${PCOL[v.p]}" opacity=".35" filter="url(#gl)"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" fill="${PCOL[v.p]}"/>`}g.innerHTML=s}

/* ---------- capture ---------- */
function toggleCap(v){st.capOpen=v===undefined?!st.capOpen:v;if(st.capOpen&&document.pointerLockElement)document.exitPointerLock();$('#cap').hidden=!st.capOpen;if(st.capOpen)drawCap(true)}
let capN=-1;
function drawCap(force){if(!st.capOpen)return;const list=$('#caplist');const F=st.capFilter;const drops=S.log.filter(l=>l.drop).map(l=>({id:'d'+l.t,t:l.t,drop:true,txt:l.text,a:l.dev,p:'drop'}));
 let rows=(F==='drop'?drops:F==='all'?S.cap.concat(drops):S.cap.filter(c=>c.p===F)).sort((a,b)=>a.t-b.t).slice(-160);
 const key=rows.length+':'+(rows[rows.length-1]||{}).id+':'+st.capSel;if(!force&&key===capN)return;capN=key;
 list.innerHTML=rows.map(c=>`<li class="${c.drop?'drop':''} ${st.capSel===c.id?'sel':''}" data-id="${c.id}"><span class="t">${c.t.toFixed(1)}</span><span class="pr" style="--c:${c.drop?'#ff5a4f':PCOL[c.p]}">${c.drop?'DROP':c.p.toUpperCase()}</span><span class="w">${c.drop?esc(c.a):esc(c.a+' '+c.ai+' → '+c.b)}</span><span class="s">${esc(c.txt)}</span></li>`).join('')||'<li class="mut">Nothing captured yet. Run a ping or open a web page.</li>';
 list.scrollTop=list.scrollHeight;$$('#caplist li[data-id]').forEach(li=>li.onclick=()=>{st.capSel=li.dataset.id;const c=S.cap.find(x=>String(x.id)===li.dataset.id);$('#capdet').innerHTML=c?layers(c):'';drawCap(true)})}
function layers(c){const f=c.fr,L=[];L.push(['Ethernet II',[['Source MAC',f.src],['Destination MAC',f.dst===NL.BC?'ff:ff:ff:ff:ff:ff (broadcast)':f.dst],f.vlan!==undefined?['802.1Q VLAN tag',f.vlan]:['802.1Q tag','none (untagged)']]]);
 if(f.arp)L.push(['ARP',[['Operation',f.arp.op==='req'?'request (1)':'reply (2)'],['Sender IP',N(f.arp.spa)],['Sender MAC',f.arp.sha],['Target IP',N(f.arp.tpa)]]]);
 if(f.ip6){const p=f.ip6,c=p.icmp6||{},F6=NL.fmt6;L.push(['IPv6',[['Source',F6(p.src)],['Destination',F6(p.dst)],['Hop limit',p.hl],['Next header','ICMPv6 (58)']]]);
  const T={echo:'128 Echo request',reply:'129 Echo reply',rs:'133 Router Solicitation',ra:'134 Router Advertisement',ns:'135 Neighbor Solicitation',na:'136 Neighbor Advertisement',unreach:'1 Destination unreachable',timex:'3 Time exceeded'}[c.type]||c.type;
  const R=[['Type',T]];if(c.target!==undefined)R.push(['Target address',F6(c.target)]);if(c.prefixes)R.push(['Prefix information',c.prefixes.length?c.prefixes.map(x=>F6(x.p)+'/'+x.len).join(', ')+' (hosts may autoconfigure: SLAAC)':'none']);if(c.id!==undefined)R.push(['Identifier / sequence',c.id+' / '+c.seq]);L.push([/^(ns|na|rs|ra)$/.test(c.type)?'ICMPv6 Neighbor Discovery':'ICMPv6',R])}
 if(f.ip){const p=f.ip;L.push(['IPv4',[['Source',N(p.src)],['Destination',N(p.dst)],['TTL',p.ttl],['Protocol',p.icmp?'ICMP (1)':p.http?'TCP (6)':'UDP (17)']]]);
  if(p.icmp)L.push(['ICMP',[['Type',{0:'0 Echo reply',8:'8 Echo request',11:'11 Time exceeded',3:'3 Destination unreachable'}[p.icmp.type]],['Identifier',p.icmp.id],['Sequence',p.icmp.seq]]]);
  else L.push([p.http?'TCP':'UDP',[['Source port',p.sport??'-'],['Destination port',p.dport??'-']]]);
  if(p.dhcp)L.push(['DHCP',[['Message',p.dhcp.op.toUpperCase()],['Client MAC',p.dhcp.chaddr],p.dhcp.yiaddr?['Your IP',N(p.dhcp.yiaddr)]:null,p.dhcp.gw?['Router option',N(p.dhcp.gw)]:null,p.dhcp.giaddr?['Relay agent (giaddr)',N(p.dhcp.giaddr)]:null].filter(Boolean)]);
  if(p.dns)L.push(['DNS',[['Query',p.dns.q],['Type',p.dns.qr?'response':'query'],p.dns.qr?['Answer',p.dns.a?N(p.dns.a):'NXDOMAIN']:null].filter(Boolean)]);
  if(p.http)L.push(['HTTP',p.http.status!==undefined?[['Status',p.http.refused?'connection refused':p.http.status+' OK'],['Title',p.http.title||'']]:[['Request','GET '+(p.http.path||'/')],['Host',p.http.host]]])}
 return `<h4>${esc(c.a)} ${esc(c.ai)} → ${esc(c.b)} ${esc(c.bi)} at ${c.t.toFixed(2)} s</h4>`+L.map(([h,r])=>`<details open><summary>${h}</summary>${r.map(x=>`<div><span>${esc(x[0])}</span><b>${esc(x[1])}</b></div>`).join('')}</details>`).join('')}
$$('#capf button').forEach(b=>b.onclick=()=>{st.capFilter=b.dataset.f;$$('#capf button').forEach(x=>x.classList.toggle('on',x===b));drawCap(true)});
$('#capclear').onclick=()=>{S.cap=[];S.log=S.log.filter(l=>!l.drop);st.capSel=null;$('#capdet').innerHTML='<p class="mut">Pick a packet to see its layers.</p>';drawCap(true)};
$$('#spd button').forEach(b=>{b.classList.toggle('on',b.dataset.s===CFG.speed);b.onclick=()=>{CFG.speed=b.dataset.s;S.hop=SPEEDS[CFG.speed];store.set('cfg',CFG);$$('#spd button').forEach(x=>x.classList.toggle('on',x===b))}});

/* ---------- diagnosis ---------- */
function diagnose(){const out=[];const D=S.devs;
 for(const L of S.links){for(const[f,o]of[[L.a,L.b],[L.b,L.a]])if(!f.admin)out.push(`${f.dev.name} ${f.name} is shut down, so the link to ${o.dev.name} is down. Fix: interface ${f.name} → no shutdown.`);
  if(L.a.sw&&L.b.sw&&L.a.sw.mode!==L.b.sw.mode)out.push(`Trunk mismatch: ${L.a.dev.name} ${L.a.name} is ${L.a.sw.mode} but ${L.b.dev.name} ${L.b.name} is ${L.b.sw.mode}.`)}
 for(const d of D){if(NL.isSwitchT(d.type)&&d.type!=='ap'){const miss=new Set(d.ifs.filter(f=>f.link&&f.sw&&f.sw.mode==='access'&&!d.vlans.has(f.sw.vlan)).map(f=>f.sw.vlan));for(const v of miss)out.push(`${d.name}: ports are assigned to VLAN ${v}, which does not exist on this switch, so they are inactive.`)}
  for(const s of d.svis.values())if(d.type==='l3switch'&&s.ip&&!s.admin)out.push(`${d.name} interface Vlan${s.vlan} (${N(s.ip)}) is shut down: that VLAN has no gateway and no DHCP relay.`);
  if(NL.isHostT(d.type)){const f=d.ifs.find(x=>x.link)||d.ifs[0];if(!f.link&&d.type!=='laptop')out.push(`${d.name} has no network cable.`);
   else if(f.ip&&N(f.ip).startsWith('169.254'))out.push(`${d.name} has a 169.254.x.x address: its DHCP request got no answer.`);
   else if(f.link&&!f.ip)out.push(`${d.name} has no IP address yet.`);
   if(!d.dhcp&&f.ip&&d.gw&&!NL.same(f.ip,d.gw,f.mask))out.push(`${d.name}'s gateway ${N(d.gw)} is not in its subnet.`)}
  if(d.type==='router'){if(!d.routes.some(r=>r.mask===0))out.push(`${d.name} has no default route, so it cannot reach the Internet.`);const ins=d.ifs.some(f=>f.nat==='inside'),outs=d.ifs.some(f=>f.nat==='outside');
   if(!d.nat.over)out.push(`${d.name} has no NAT overload rule: private 10.x addresses will be dropped by the ISP.`);else if(!ins||!outs)out.push(`${d.name}: NAT overload is on but interfaces are not marked ip nat inside / outside.`)}
  if(d.type==='ap'&&(!d.wifi.ssid||!d.wifi.on))out.push(`${d.name} is not broadcasting an SSID.`)}
 if(S.flags.ispPrivateDrop)out.push(`The ISP dropped ${S.flags.ispPrivateDrop} packet(s) with private source addresses (NAT missing or not working).`);
 const dr=S.log.filter(l=>l.drop).slice(-3).map(l=>'Recent drop: '+l.text);return [...new Set(out)].slice(0,12).concat(dr)}

/* ---------- AI mentor ---------- */
let sample=null;const chat=[];
(async()=>{try{if(window.claude&&window.claude.use){sample=await window.claude.use('sample')}}catch(e){sample=null}$('#ai').classList.toggle('offline',!sample)})();
function toggleAi(v){st.aiOpen=v===undefined?!st.aiOpen:v;if(st.aiOpen&&document.pointerLockElement)document.exitPointerLock();$('#ai').hidden=!st.aiOpen;$('#app').classList.toggle('dock',st.aiOpen);if(st.aiOpen){paintChat();setTimeout(()=>$('#aiin').focus(),40)}}
function devSummary(d){if(!d)return '';if(NL.isHostT(d.type)){const f=d.ifs.find(x=>x.link)||d.ifs[0];return `${d.name} (${d.type}): ${d.dhcp?'DHCP':'static'} ip ${f.ip?N(f.ip)+'/'+NL.mask2len(f.mask):'none'} gw ${d.gw?N(d.gw):'none'} dns ${d.dns?N(d.dns):'none'} link ${f.link?'up to '+NL.peer(f).dev.name+' '+NL.peer(f).name:'unplugged'}`}
 if(d.type==='firewall')return `${d.name} firewall: ${d.fw.on?'on':'off'}, default ${d.fw.def}, rules ${JSON.stringify(d.fw.rules)}`;if(d.type==='ap')return `${d.name} AP ssid "${d.wifi.ssid}" ${d.wifi.on?'on':'off'}`;
 if(d.type==='server')return `${d.name} server ${N(d.ifs[0].ip)} DNS records ${JSON.stringify((d.svc.dns||{}).records||[])}`;return CLI.runConf(d).split('\n').slice(3).join('\n')}
function context(){const m=st.mission;const goals=m?m.goals.map(([t,f])=>`[${safe(f)?'x':' '}] ${t}`).join('\n'):'';const d=st.panel||st.lastDev;
 const links=S.links.map(L=>`${L.a.dev.name} ${L.a.name} <-> ${L.b.dev.name} ${L.b.name} (${L.kind}${NL.linkUp(L.a)&&NL.linkUp(L.b)?'':' DOWN'})`).join('\n');
 const term=d&&d.term?d.term.slice(-25).join('\n'):'';
 return `MISSION: ${m?m.title+'\n'+m.story+'\nGoals:\n'+goals:'free play'}\n\nAUTOMATIC CHECKS:\n${diagnose().join('\n')||'none'}\n\nCURRENT DEVICE:\n${devSummary(d)}\n\nITS RECENT TERMINAL:\n${term}\n\nLINKS:\n${links}\n\nADDRESS PLAN: VLAN10 STAFF 10.0.10.0/24 gw .1, VLAN20 GUEST 10.0.20.0/24 gw .1, VLAN99 SERVERS 10.0.99.0/24 (SRV-DNS .10 does DNS+DHCP, SRV-WEB .20). CORE (L3 switch) holds the SVIs and relays DHCP. CORE Gi1/0/20 10.0.0.2/30 <-> R1 Gi0/1 10.0.0.1/30. R1 Gi0/0 203.0.113.2/30, ISP 203.0.113.1. FW1 is a transparent firewall between R1 and the ISP.`}
const safe=f=>{try{return f()}catch(e){return false}};
function paintChat(){const el=$('#aichat');el.innerHTML=chat.length?chat.map(m=>`<div class="msg ${m.role}">${m.role==='assistant'?md(m.content):esc(m.content)}</div>`).join(''):`<div class="msg assistant"><p>I'm your network mentor. Ask me anything: why a ping fails, what a command does, or how to finish this mission. You can write in English or Urdu.</p></div>`;
 if(!sample){el.innerHTML+=`<div class="msg sys"><b>Offline helper</b> (the AI mentor runs when this page is opened in Claude).<ul>${diagnose().map(x=>`<li>${esc(x)}</li>`).join('')||'<li>No problems found by the automatic checks.</li>'}</ul></div>`}el.scrollTop=el.scrollHeight}
function md(s){return esc(s).replace(/```([\s\S]*?)```/g,(m,c)=>`<pre>${c.replace(/^\w*\n/,'')}</pre>`).replace(/`([^`]+)`/g,'<code>$1</code>').replace(/\*\*([^*]+)\*\*/g,'<b>$1</b>').split(/\n{2,}/).map(p=>p.startsWith('<pre>')?p:`<p>${p.replace(/\n/g,'<br>')}</p>`).join('')}
let aiBusy=null;
async function askAi(q){if(!q.trim())return;chat.push({role:'user',content:q});paintChat();
 if(!sample){chat.push({role:'assistant',content:offlineAnswer()});paintChat();return}
 if(aiBusy)aiBusy.abort();aiBusy=new AbortController();const msg={role:'assistant',content:'Thinking…'};chat.push(msg);paintChat();
 const sys=`You are the friendly network mentor inside "NetLab", a 3D first-person network simulator for students. The student walks around an office, plugs cables and types Cisco-IOS-style and Windows commands. Use the live state below. Be concise (under 140 words), practical and encouraging. Prefer giving the next step and why; give the full command list only if they ask or are stuck after hints. Put commands in backticks. Reply in the same language the student uses (English, Urdu, Roman Urdu or Arabic)${CFG.lang!=='en'?`; the student chose ${LANGS[CFG.lang].name} for the interface, so default to it`:''}.\n\nLIVE STATE\n${context()}`;
 const turns=[{role:'user',content:sys+'\n\nSTUDENT: '+chat.filter(m=>m!==msg).slice(-1)[0].content}];
 const hist=chat.filter(m=>m!==msg).slice(-7,-1);const input=hist.length?[{role:'user',content:sys+'\n\n(Conversation so far follows.)'},{role:'assistant',content:'Understood.'},...hist.map(m=>({role:m.role,content:m.content})),{role:'user',content:q}]:turns;
 try{const r=await sample(fixTurns(input),{signal:aiBusy.signal,cache:false,onText:({text})=>{msg.content=text;paintChat()}});msg.content=r.text}catch(e){msg.content=e&&e.code==='not_granted'?'The mentor needs your permission to use Claude. Here is what the automatic checks found:\n\n'+offlineAnswer():e&&e.code==='rate_limited'?'Too many questions at once. Try again in a moment.':'The mentor could not answer right now. '+offlineAnswer()}paintChat()}
function fixTurns(a){const o=[];for(const m of a){if(o.length&&o[o.length-1].role===m.role)o[o.length-1].content+='\n\n'+m.content;else o.push({...m})}if(o[0].role!=='user')o.unshift({role:'user',content:'Hi'});return o}
function offlineAnswer(){const d=diagnose();const m=st.mission;const h=m&&m.hints[Math.min(st.hintI,m.hints.length-1)];return (d.length?'Automatic checks:\n\n'+d.map(x=>'- '+x).join('\n'):'The automatic checks found nothing wrong.')+(h?'\n\nHint: '+h:'')}
$('#aif').onsubmit=e=>{e.preventDefault();const q=$('#aiin').value;$('#aiin').value='';askAi(q)};
$$('#aiq button').forEach(b=>b.onclick=()=>askAi(b.textContent));

/* ---------- missions ---------- */
function renderTicket(){const m=st.mission;if(!m){$('#ticket').hidden=true;return}$('#ticket').hidden=false;const X=trOf(m);const g=m.goals.map(([t,f],i)=>({t:X?X.goals[i]:t,ok:!!safe(f)}));const n=g.filter(x=>x.ok).length;
 $('#ticket').innerHTML=`<div class="tk-h"><span class="tk-l">${esc(X?X.lvl:m.lvl)}</span><span class="tk-n">${m.goals.length?`<span class="tk-xp" title="XP for closing this ticket">${m.id==='fix'?Math.max(10,30-10*st.hintI)+' XP':prog[m.id]?'Solved':rewardOf(m)+' XP'}</span>`+n+'/'+m.goals.length:''}</span></div><h3>${esc(X?X.title:m.title)}</h3>${CFG.lang!=='en'&&!X?`<p class="tk-tr">${st.trBusy===m.id?T('Translating this ticket…'):sample?'':T('Ticket text is in English here (translation needs the Claude version).')}</p>`:''}<p class="tk-s">${esc(X?X.story:m.story)}</p>
 <ol>${g.map((x,i)=>`<li class="${x.ok?'ok':i===g.findIndex(y=>!y.ok)?'cur':''}">${esc(x.t)}</li>`).join('')}</ol><div class="tk-b"><button id="tkHint" ${st.hintI>=m.hints.length?'disabled':''}>${st.hintI>=m.hints.length?'All hints shown':`Hint ${st.hintI+1} of ${m.hints.length}${m.id==='fix'?' · −10 XP':m.goals.length&&!prog[m.id]?` · −${hintCost(st.hintI)} XP`:''} (G)`}</button><button id="tkAi">Ask mentor (H)</button>${m.id==='sandbox'?'<button id="tkLab">Lab: add, save, load (L)</button>':''}<button id="tkAll">Missions</button></div><div class="tk-hint" id="tkHintT" ${st.hintI?'':'hidden'}>${(X?X.hints:m.hints).slice(0,st.hintI).map((h,i)=>`<p><b>${T('Hint')} ${i+1}</b>${esc(h)}</p>`).join('')}</div>`;
 $('#tkHint').onclick=showHint;$('#tkAi').onclick=()=>toggleAi(true);$('#tkAll').onclick=openMissions;if($('#tkLab'))$('#tkLab').onclick=openLab;$('#ticket').classList.toggle('min',!!st.tkMin);$('#ticket').dir=X&&LANGS[CFG.lang].rtl?'rtl':'ltr';if(CFG.lang!=='en'&&!X)translateMission(m);
 if(m.goals.length&&n===m.goals.length&&!st.done){st.done=true;const rep=m.id==='fix';const first=rep||!XP.paid[m.id],gain=rep?Math.max(10,30-10*st.hintI):first?rewardOf(m):0,r0=rankOf(XP.total).name;if(rep){XP.fixes=(XP.fixes||0)+1;XP.total+=gain;XP.paid.fix=(XP.paid.fix||0)+gain;store.set('xp',XP);xpBadge()}else if(first){XP.total+=gain;XP.paid[m.id]=gain;store.set('xp',XP);xpBadge()}const r1=rankOf(XP.total).name;prog[m.id]=true;store.set('progress',prog);sfx('done');$('#win').hidden=false;
  const next=rep?m:SC.MISSIONS[SC.MISSIONS.indexOf(m)+1];$('#win').innerHTML=`<div class="wcard"><div class="badge">✓</div><h2>Ticket closed</h2><p>${esc(m.title)}: every check passed.</p><div class="wxp">${rep?`<b>+${gain} XP</b><span>Faults fixed so far: ${XP.fixes}</span>`:first?`<b>+${gain} XP</b>${spentOn(m.id)?`<span>${BASE_XP} minus ${spentOn(m.id)} for hints</span>`:'<span>No hints used</span>'}`:'<span>Already solved: no new XP</span>'}${r1!==r0?`<em>Promoted: ${esc(r1)}</em>`:''}</div><div class="row">${next?`<button class="pri" id="wNext">${rep?'Next fault':'Next: '+esc(next.title)}</button>`:''}<button id="wStay">Keep exploring</button></div></div>`;
  if(document.pointerLockElement)document.exitPointerLock();const nb=$('#wNext');if(nb)nb.onclick=()=>{$('#win').hidden=true;loadMission(next.id)};$('#wStay').onclick=()=>{$('#win').hidden=true}}}
function showHint(){const m=st.mission;if(!m||!m.hints.length||st.hintI>=m.hints.length)return;st.hintI++;if(m.id!=='fix')XP.hints[m.id]=Math.max(XP.hints[m.id]||0,st.hintI);store.set('xp',XP);st.hintShown=true;st.tkMin=false;renderTicket()}
const CAREER=[
 {job:'Help Desk Technician',ids:['m1','m2','m5','m6'],skills:['Cabling and link lights','IOS CLI basics','DNS troubleshooting','Wi-Fi setup']},
 {job:'Network Technician',ids:['m3','m8','m11','m9','m10'],skills:['VLANs and access ports','Fiber and 802.1Q trunks','Straight vs crossover','Port security','SSH management']},
 {job:'Network Engineer',ids:['m4','m12','m13','m14','m15','m18','m30'],skills:['Static routing and PAT','OSPF single area','Router-on-a-stick','Spanning tree','EtherChannel (LACP)','HSRP first-hop redundancy','LLDP neighbour discovery']},
 {job:'Senior Network Engineer',ids:['m7','m16','m17','m19','m20','m31'],skills:['Standard and extended ACLs','Named ACLs and VTY access','Static NAT and port forwarding','IPv6 addressing and SLAAC','IPv6 static routing','RESTCONF and JSON automation']},
 {job:'Network Security Engineer',ids:['m21','m22','m23','m24','m29'],skills:['DHCP snooping','Dynamic ARP Inspection','Syslog and NTP','SNMP hardening','Device hardening']},
 {job:'SOC Analyst',ids:['m25','m26'],skills:['Threat map triage','Firewall rule order','Log hunting','Incident containment']},
 {job:'Penetration Tester',ids:['m27','m28'],skills:['SQL injection testing','Cross-site scripting testing','Secure code fixes','Retesting a fix']}];
const UNLOCK=.6;
function careerState(){let open=true;return CAREER.map((c,i)=>{const done=c.ids.filter(id=>prog[id]).length;const st2={...c,i,done,total:c.ids.length,open,complete:done===c.ids.length};open=open&&done/c.ids.length>=UNLOCK;return st2})}
function careerHtml(){const C=careerState();const cur=C.filter(c=>c.open).pop();const solved=SC.MISSIONS.filter(m=>m.id!=='sandbox'&&m.id!=='fix'&&prog[m.id]).length,total=SC.MISSIONS.length-2;
 const card=(id)=>{const m=SC.MISSIONS.find(x=>x.id===id);const i=SC.MISSIONS.indexOf(m);return `<button class="mcard ${prog[id]?'done':''} ${st.mission===m?'cur':''}" data-id="${id}"><span class="mn">${i+1}</span><span class="ml">${esc(m.lvl)}</span><b>${esc(m.title)}</b>${prog[id]?'<span class="mdone">Solved</span>':''}</button>`};
 return `<div class="crec"><div><span class="mut">Current job</span><b>${esc(cur.job)}</b></div><div><span class="mut">Tickets solved</span><b>${solved} / ${total}</b></div><div><span class="mut">Experience</span><b>${XP.total} XP</b></div><button class="sm" id="cskills">Copy skills summary</button></div>`+
 C.map(c=>`<section class="chap ${c.open?'':'locked'} ${c.complete?'complete':''}"><header><span class="cn">${c.i+1}</span><div><h3>${esc(c.job)}</h3><div class="cbar"><i style="width:${Math.round(100*c.done/c.total)}%"></i></div></div><span class="cp">${c.complete?'Promoted ✓':c.done+' / '+c.total}</span></header>
  <div class="skills">${c.skills.map(k=>`<span>${esc(k)}</span>`).join('')}</div>
  ${c.open?`<div class="mgrid">${c.ids.map(card).join('')}</div>`:(()=>{const b=C.find(x=>x.i<c.i&&x.done/x.total<UNLOCK);return `<p class="mut lockmsg">🔒 Solve ${Math.ceil(b.total*UNLOCK)-b.done} more ticket(s) as ${esc(b.job)} to unlock this job.</p>`})()}</section>`).join('')}
function skillsSummary(){const C=careerState();return `Hands-on network lab record (NetLab)\nTickets solved: ${SC.MISSIONS.filter(m=>m.id!=='sandbox'&&m.id!=='fix'&&prog[m.id]).length}/${SC.MISSIONS.length-2} · ${XP.total} XP · Rank: ${rankOf(XP.total).name}\n`+C.map(c=>`\n${c.job} (${c.done}/${c.total})\n`+c.ids.map(id=>{const m=SC.MISSIONS.find(x=>x.id===id);return `  [${prog[id]?'x':' '}] ${m.lvl}: ${m.title}`}).join('\n')).join('\n')}
const PEOPLE={sara:{name:'Sara',role:'Front desk',who:['Front desk','Lobby','Lounge'],idle:['The visitors keep asking for the Wi-Fi password. I just point at the sign.','If the reception PC goes quiet again, I will call you first.','The printer by the lobby is the one everybody fights over.']},
 ayesha:{name:'Ayesha',role:'Teacher, staff office',who:['Staff office','Staff','Everyone'],idle:['I teach Grade 10 physics. I only notice the network when it is broken.','Is it normal that my PC has two addresses now? One of them is very long.','Thank you for the help last time. The exam portal loaded first try.']},
 nadia:{name:'Mrs. Nadia',role:'Principal',who:['Principal','Auditor'],idle:['Parents judge the school by the website. Keep it up, please.','Anything that touches student data goes through me first.','I sign the permission letters. Test only what the letter says.']},
 imran:{name:'Imran',role:'IT manager',who:['IT manager','Network team','IT team','IT security','Security team','You'],idle:['Always save the config: copy running-config startup-config. Ask me how I learned that.','A switch with no password on the console is a switch someone else owns.','When in doubt, show ip interface brief. Then look again.','Write the change down before you make it. Future you will thank you.']}};
function npcNear(){const N=WORLD.NPCS(),p=st.pos;let best=null;for(const o of N){const P=PEOPLE[o.id];if(!P)continue;const dx=o.head[0]-p[0],dz=o.head[2]-p[2],d=Math.hypot(dx,dz);if(d>2.4)continue;
 const a=Math.abs(Math.atan2(dx*Math.cos(st.yaw)+dz*Math.sin(st.yaw),dx*Math.sin(st.yaw)-dz*Math.cos(st.yaw)));if(a>.55)continue;if(!best||d<best.d)best={o,P,d}}return best}
function npcLine(P){const m=st.mission;if(m&&P.who.includes(m.who)){if(st.done)return `That fixed it. ${['Thank you!','You are quick.','I will tell the principal.'][Math.floor(Math.random()*3)]}`;
  const g=m.goals.findIndex(x=>!safe(x[1]));const first=m.story.split(/(?<=[.!?])\s/)[0];return g<=0?'About your ticket: '+first:`Still waiting on this one: ${m.goals[g][0].replace(/^./,c=>c.toLowerCase())}.`}
 P.k=((P.k||0)+1)%P.idle.length;return P.idle[P.k]}
function talk(n){const el=$('#npcSay');el.dir=LANGS[CFG.lang].rtl?'rtl':'ltr';el.innerHTML=`<b>${esc(n.P.name)}</b><span>${esc(T(n.P.role))}</span><p>${esc(T(npcLine(n.P)))}</p>`;el.hidden=false;clearTimeout(talk.t);talk.t=setTimeout(()=>el.hidden=true,6500)}
function npcHud(){const n=(!st.hover||!st.hover.dev)&&!anyOverlay()?npcNear():null;st.npc=n;const h=$('#npcHint');if(n){const t=`E  Talk to ${n.P.name}`;if(h.textContent!==t)h.textContent=t;h.hidden=false}else h.hidden=true}
/* ---------- languages ---------- */
const LANGS={en:{label:'English',name:'English'},ur:{label:'اردو (Urdu)',name:'Urdu',rtl:true},ar:{label:'العربية (Arabic)',name:'Arabic',rtl:true}};
const DICT={
 'Tickets':['ٹکٹ','التذاكر'],'Map':['نقشہ','الخريطة'],'Packets':['پیکٹ','الحزم'],'SOC':['SOC','SOC'],'Mentor':['استاد','المرشد'],'Open':['کھولیں','فتح'],'Use':['استعمال','استخدام'],
 'Hand':['ہاتھ','اليد'],'Straight':['سیدھی','مستقيم'],'Crossover':['کراس اوور','متقاطع'],'Fiber':['فائبر','ألياف'],'Console':['کنسول','الكونسول'],'Tester':['ٹیسٹر','الفاحص'],'Bag':['بیگ','الحقيبة'],
 'Missions':['مشن','المهام'],'Ask mentor (H)':['استاد سے پوچھیں (H)','اسأل المرشد (H)'],'Solved':['حل شدہ','تم الحل'],'All hints shown':['تمام اشارے دکھا دیے','عُرضت كل التلميحات'],'Hint':['اشارہ','تلميح'],
 'Ticket closed':['ٹکٹ بند ہو گیا','أُغلقت التذكرة'],'Keep exploring':['گھومتے رہیں','تابع الاستكشاف'],'No hints used':['کوئی اشارہ استعمال نہیں ہوا','لم تُستخدم أي تلميحات'],
 'Career':['کیریئر','المسار المهني'],'All tickets':['تمام ٹکٹ','كل التذاكر'],'Current job':['موجودہ عہدہ','الوظيفة الحالية'],'Tickets solved':['حل شدہ ٹکٹ','التذاكر المحلولة'],'Experience':['تجربہ','الخبرة'],'Copy skills summary':['مہارتوں کا خلاصہ کاپی کریں','انسخ ملخص المهارات'],'Promoted ✓':['ترقی مل گئی ✓','تمت الترقية ✓'],
 'Intern':['انٹرن','متدرب'],'Help Desk Technician':['ہیلپ ڈیسک ٹیکنیشن','فني مكتب الدعم'],'Network Technician':['نیٹ ورک ٹیکنیشن','فني شبكات'],'Network Engineer':['نیٹ ورک انجینئر','مهندس شبكات'],'Senior Network Engineer':['سینئر نیٹ ورک انجینئر','مهندس شبكات أول'],'Network Security Engineer':['نیٹ ورک سیکیورٹی انجینئر','مهندس أمن الشبكات'],'SOC Analyst':['SOC تجزیہ کار','محلل SOC'],'Penetration Tester':['پینیٹریشن ٹیسٹر','مختبر الاختراق'],
 'Settings':['ترتیبات','الإعدادات'],'Language':['زبان','اللغة'],'Graphics':['گرافکس','الرسومات'],'Packet speed':['پیکٹ کی رفتار','سرعة الحزم'],'Mouse sensitivity':['ماؤس کی حساسیت','حساسية الفأرة'],'Invert mouse Y':['ماؤس Y الٹ دیں','عكس محور Y للفأرة'],'Sound':['آواز','الصوت'],'Guide arrow to the next step':['اگلے قدم کی طرف تیر','سهم يرشدك إلى الخطوة التالية'],
 'Slow motion':['آہستہ','حركة بطيئة'],'Normal':['عام','عادي'],'Fast':['تیز','سريع'],'Slow':['آہستہ','بطيء'],'Clear':['صاف کریں','مسح'],'All':['سب','الكل'],'Drops':['رد شدہ','المحذوفة'],
 'Start your first shift':['اپنی پہلی شفٹ شروع کریں','ابدأ نوبتك الأولى'],'Logical map':['منطقی نقشہ','الخريطة المنطقية'],'Packet capture':['پیکٹ کیپچر','التقاط الحزم'],'Network mentor':['نیٹ ورک استاد','مرشد الشبكات'],'Ask':['پوچھیں','اسأل'],
 'Security Operations Center':['سیکیورٹی آپریشنز سینٹر','مركز العمليات الأمنية'],'Top sources':['سب سے زیادہ ذرائع','أكثر المصادر'],'Report an incident':['واقعے کی رپورٹ','الإبلاغ عن حادث'],'Report':['رپورٹ','إبلاغ'],
 'Press E to open it':['کھولنے کے لیے E دبائیں','اضغط E لفتحه'],'Look at it':['اس کی طرف دیکھیں','انظر إليه'],'Go through the glass door':['شیشے کے دروازے سے گزریں','اعبر الباب الزجاجي'],'Click a port to plug in':['لگانے کے لیے پورٹ پر کلک کریں','انقر منفذاً للتوصيل'],
 'Front desk':['استقبالیہ','الاستقبال'],'Teacher, staff office':['استاد، اسٹاف آفس','معلمة، مكتب الموظفين'],'Principal':['پرنسپل','المديرة'],'IT manager':['آئی ٹی مینیجر','مدير تقنية المعلومات'],
 'Translating this ticket…':['اس ٹکٹ کا ترجمہ ہو رہا ہے…','جارٍ ترجمة هذه التذكرة…'],'Ticket text is in English here (translation needs the Claude version).':['یہاں ٹکٹ انگریزی میں ہے (ترجمے کے لیے Claude والا ورژن چاہیے)۔','نص التذكرة هنا بالإنجليزية (الترجمة تحتاج نسخة Claude).'],
 'The visitors keep asking for the Wi-Fi password. I just point at the sign.':['مہمان بار بار وائی فائی کا پاس ورڈ پوچھتے ہیں۔ میں بس بورڈ کی طرف اشارہ کر دیتی ہوں۔','الزوار يسألون دائماً عن كلمة مرور الواي فاي. أكتفي بالإشارة إلى اللافتة.'],
 'If the reception PC goes quiet again, I will call you first.':['اگر استقبالیہ کا کمپیوٹر پھر بند ہوا تو سب سے پہلے آپ کو بلاؤں گی۔','إذا توقف حاسوب الاستقبال مرة أخرى فسأتصل بك أولاً.'],
 'The printer by the lobby is the one everybody fights over.':['لابی والے پرنٹر پر سب جھگڑتے ہیں۔','الطابعة قرب الردهة هي التي يتشاجر عليها الجميع.'],
 'I teach Grade 10 physics. I only notice the network when it is broken.':['میں دسویں جماعت کو فزکس پڑھاتی ہوں۔ نیٹ ورک کا پتا تب ہی چلتا ہے جب وہ خراب ہو۔','أدرّس الفيزياء للصف العاشر. لا ألاحظ الشبكة إلا عندما تتعطل.'],
 'Is it normal that my PC has two addresses now? One of them is very long.':['کیا یہ ٹھیک ہے کہ میرے کمپیوٹر کے اب دو ایڈریس ہیں؟ ایک بہت لمبا ہے۔','هل من الطبيعي أن يكون لحاسوبي عنوانان الآن؟ أحدهما طويل جداً.'],
 'Thank you for the help last time. The exam portal loaded first try.':['پچھلی بار مدد کا شکریہ۔ امتحان کا پورٹل پہلی بار میں کھل گیا۔','شكراً على مساعدتك المرة الماضية. بوابة الامتحانات فُتحت من أول مرة.'],
 'Parents judge the school by the website. Keep it up, please.':['والدین اسکول کو ویب سائٹ سے پرکھتے ہیں۔ براہِ کرم اسے چلتا رکھیں۔','أولياء الأمور يحكمون على المدرسة من موقعها. أبقِه يعمل من فضلك.'],
 'Anything that touches student data goes through me first.':['طلبہ کے ڈیٹا سے متعلق ہر کام پہلے میرے پاس آئے گا۔','كل ما يمس بيانات الطلاب يمر عليّ أولاً.'],
 'I sign the permission letters. Test only what the letter says.':['اجازت نامے میں دستخط کرتی ہوں۔ صرف وہی ٹیسٹ کریں جو خط میں لکھا ہے۔','أنا أوقّع خطابات الإذن. اختبر فقط ما يذكره الخطاب.'],
 'Always save the config: copy running-config startup-config. Ask me how I learned that.':['کنفیگ ہمیشہ محفوظ کریں: copy running-config startup-config۔ پوچھیں کہ میں نے یہ کیسے سیکھا۔','احفظ الإعدادات دائماً: copy running-config startup-config. اسألني كيف تعلمت ذلك.'],
 'A switch with no password on the console is a switch someone else owns.':['جس سوئچ کے کنسول پر پاس ورڈ نہ ہو، وہ کسی اور کا سوئچ ہے۔','المحوّل الذي لا كلمة مرور على الكونسول الخاص به يملكه شخص آخر.'],
 'When in doubt, show ip interface brief. Then look again.':['شک ہو تو show ip interface brief۔ پھر دوبارہ دیکھیں۔','عند الشك: show ip interface brief. ثم انظر مرة أخرى.'],
 'Write the change down before you make it. Future you will thank you.':['تبدیلی کرنے سے پہلے لکھ لیں۔ آنے والا کل آپ کا شکریہ ادا کرے گا۔','اكتب التغيير قبل أن تنفذه. ستشكر نفسك لاحقاً.']};
const DPAT=[[/^Hint (\d+) of (\d+)(.*)$/,(m,l)=>`${DICT.Hint[l]} ${m[1]}/${m[2]}${m[3]}`],[/^Step (\d+) of (\d+)$/,(m,l)=>`${['قدم','الخطوة'][l]} ${m[1]}/${m[2]}`],[/^(\d+) m$/,(m,l)=>`${m[1]} ${['میٹر','م'][l]}`],[/^E {2}Talk to (.+)$/,(m,l)=>`E  ${['بات کریں:','تحدث إلى'][l]} ${m[1]}`],[/^Continue: (.+)$/,(m,l)=>`${['جاری رکھیں:','تابع:'][l]} ${m[1]}`]];
function T(s){const l=CFG.lang==='ur'?0:CFG.lang==='ar'?1:-1;if(l<0||!s)return s;const k=s.trim();if(DICT[k])return s.replace(k,DICT[k][l]);for(const[rx,f]of DPAT){const m=k.match(rx);if(m)return s.replace(k,f(m,l))}return s}
const ORIG=new WeakMap();let trObs=null;
function trNode(n){if(n.nodeType!==3||!n.parentElement||n.parentElement.closest('#pbody,pre,code,textarea,.term,#aichat,#capList,#socEv,.mcard b,.mcard .ms,.tk-s,#ticket ol,#ticket h3,.tk-hint'))return;const o=ORIG.has(n)?ORIG.get(n):n.nodeValue;if(!o.trim())return;const v=T(o);if(v!==o){ORIG.set(n,o);if(n.nodeValue!==v)n.nodeValue=v}else if(ORIG.has(n)&&n.nodeValue!==o){n.nodeValue=o;ORIG.delete(n)}}
function trTree(root){const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode())trNode(n)}
function setLang(){document.documentElement.lang=CFG.lang;const app=$('#app');if(trObs){trObs.disconnect();trObs=null}
 if(CFG.lang!=='en'){trTree(app);trObs=new MutationObserver(ms=>{trObs.disconnect();for(const m of ms){if(m.type==='characterData')trNode(m.target);else m.addedNodes.forEach(x=>x.nodeType===3?trNode(x):x.nodeType===1&&trTree(x))}trObs.observe(app,{childList:true,subtree:true,characterData:true})});trObs.observe(app,{childList:true,subtree:true,characterData:true})}
 else{const w=document.createTreeWalker(app,NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode())if(ORIG.has(n)){n.nodeValue=ORIG.get(n);ORIG.delete(n)}}
 if(typeof renderTicket==='function'&&st.mission)renderTicket()}
function trOf(m){if(CFG.lang==='en')return null;return store.get('tr:'+CFG.lang+':'+m.id,null)}
async function translateMission(m){if(!sample||st.trBusy||st.trFail===m.id+CFG.lang)return;const lang=CFG.lang,src={title:m.title,lvl:m.lvl,story:m.story,goals:m.goals.map(g=>g[0]),hints:m.hints};st.trBusy=m.id;renderTicket();
 try{const r=await sample.json(`Translate this help-desk ticket from a network-training game into ${LANGS[lang].name}. Keep these exactly as written, in Latin letters: commands and anything that looks like typed input, IP and MAC addresses, device names in capitals (like STAFF-PC1, ASW2, R1), interface names, protocol acronyms, menu and tab names. Natural, simple ${LANGS[lang].name} for a student. Return JSON with the same keys and the same number of items in each list.\n\n${JSON.stringify(src)}`,{modelTier:'quick'});
  if(r&&r.title&&Array.isArray(r.goals)&&r.goals.length===src.goals.length&&Array.isArray(r.hints)&&r.hints.length===src.hints.length&&typeof r.story==='string')store.set('tr:'+lang+':'+m.id,{title:String(r.title),lvl:String(r.lvl||m.lvl),story:r.story,goals:r.goals.map(String),hints:r.hints.map(String)});else st.trFail=m.id+lang}
 catch(e){st.trFail=m.id+lang}st.trBusy=null;if(st.mission===m)renderTicket()}

/* ---------- free play lab: add devices, save and load ---------- */
const LABT=[['router','Router','R','3 × Gigabit, routing, NAT, OSPF'],['switch','Access switch','SW','24 × Fast Ethernet + Gi uplink + SFP'],['l3switch','Layer 3 switch','L3SW','20 × Gi copper + 4 SFP, SVIs'],['firewall','Firewall','FW','Stateful, outside / inside'],['server','Server','SRV','DHCP, DNS, web, syslog'],['pc','Desktop PC','PC','Windows-style prompt and browser'],['laptop','Laptop','LAP','Ethernet + Wi-Fi']];
const labDevs=()=>NL.S.devs.filter(d=>d.bench!=null);
const labMap=d=>{MAPPOS[d.id]=[945,130+d.bench*58]};
function labAdd(type){if(!st.mission||st.mission.id!=='sandbox'){toast('Open Free play first.','err');return}const used=labDevs().map(d=>d.bench);const slot=[0,1,2,3,4,5,6,7].find(i=>!used.includes(i));if(slot===undefined){toast('The bench is full (8 devices). Remove one first.','err');return}
 const pre=LABT.find(t=>t[0]===type)[2];let n=1;while(NL.dev(pre+n))n++;const d=NL.mkDev(type,pre+n);d.bench=slot;labMap(d);if(type==='pc'||type==='laptop')d.dhcp=true;
 NL.log(d,null,'link',`${d.name} (${d.model}) placed on the lab bench`);WORLD.build();drawBoard();if(st.mapOpen)drawMapStatic();toast(`${d.name} is on the lab bench in the workshop.`,'ok');openLab()}
function labRemove(id){const d=NL.dev(id);if(!d||d.bench==null)return;if(st.panel===d)closePanel();for(const f of NL.l3ifs(d).concat(d.ifs))if(f.link)NL.disconnect(f);
 NL.S.devs=NL.S.devs.filter(x=>x!==d);delete MAPPOS[d.id];WORLD.build();drawBoard();if(st.mapOpen)drawMapStatic();toast(`${d.name} removed.`);openLab()}
// state <-> JSON (Maps, Sets, BigInt and object links between devices, ports and cables)
const SKIP=new Set(['term','sess','browser','pending','pend6','attack','beacon','browse']);
function labEncode(){const S=NL.S,devs=S.devs,links=S.links;const own=new Set();for(const d of devs){d.ifs.forEach(f=>own.add(f));d.svis.forEach(f=>own.add(f));if(d.subs)d.subs.forEach(f=>own.add(f))}
 const isIf=o=>o&&typeof o==='object'&&o.dev&&devs.includes(o.dev)&&typeof o.name==='string'&&'mac' in o;
 const enc=(v,inl)=>{if(typeof v==='bigint')return{__b:v.toString()};if(typeof v==='function'||v===undefined)return undefined;if(v===null||typeof v!=='object')return v;
  if(v instanceof Map)return{__m:[...v].map(([k,x])=>[enc(k),enc(x)])};if(v instanceof Set)return{__s:[...v].map(x=>enc(x))};if(Array.isArray(v))return v.map(x=>{const e=enc(x);return e===undefined?null:e});
  if(devs.includes(v))return{__d:v.id};if(isIf(v)&&!(inl&&own.has(v)))return{__i:[v.dev.id,v.name]};const li=links.indexOf(v);if(li>=0&&inl!=='link')return{__l:li};
  const o={};for(const k in v){if(k==='dev'&&isIf(v))continue;const e=enc(v[k],k==='ifs'||k==='svis'||k==='subs'?true:false);if(e!==undefined)o[k]=e}return o};
 const encIfs=m=>m instanceof Map?{__m:[...m].map(([k,f])=>[enc(k),enc(f,true)])}:m.map(f=>enc(f,true));
 return{v:1,app:'netlab',devs:devs.map(d=>{const o={};for(const k in d){if(SKIP.has(k))continue;const v=d[k];const e=k==='ifs'||k==='svis'||k==='subs'?encIfs(v):enc(v);if(e!==undefined)o[k]=e}return o}),links:links.map(L=>enc(L,'link')),seq:S.seq}}
function labDecode(J){if(!J||J.app!=='netlab'||!Array.isArray(J.devs))throw new Error('This is not a NetLab save.');const fix=[];const byId={};
 const decA=(v,set)=>{if(Array.isArray(v)){const out=[];v.forEach((x,i)=>out.push(decA(x,r=>{out[i]=r})));return out}if(v===null||typeof v!=='object')return v;if('__b'in v)return BigInt(v.__b);
  if('__m'in v){const m=new Map();for(const[k,x]of v.__m){const kk=decA(k,()=>{});m.set(kk,decA(x,r=>m.set(kk,r)))}return m}if('__s'in v)return new Set(v.__s.map(x=>decA(x,()=>{})));
  if('__d'in v||'__i'in v||'__l'in v){fix.push([v,set]);return null}const o={};for(const k in v)o[k]=decA(v[k],r=>{o[k]=r});return o};
 const devs=J.devs.map(o=>{const d=decA(o,()=>{});byId[d.id]=d;d.term=[];d.sess=null;d.browser=null;d.pending=[];d.pend6=[];return d});
 for(const d of devs){d.ifs.forEach(f=>f.dev=d);if(d.svis instanceof Map)d.svis.forEach(f=>f.dev=d);if(d.subs instanceof Map)d.subs.forEach(f=>f.dev=d)}
 const ifOf=(id,n)=>{const d=byId[id];if(!d)return null;return d.ifs.find(f=>f.name===n)||(d.svis&&[...d.svis.values()].find(f=>f.name===n))||(d.subs&&[...d.subs.values()].find(f=>f.name===n))||null};
 const links=J.links.map(o=>decA(o,()=>{}));
 for(const[v,set]of fix)set('__d'in v?byId[v.__d]||null:'__i'in v?ifOf(v.__i[0],v.__i[1]):links[v.__l]||null);
 return{devs,links:links.filter(L=>L.a&&L.b),seq:J.seq||1}}
function labApply(st0){if(st.mission.id!=='sandbox')loadMission('sandbox');const S=NL.S;NL.reset();S.devs=st0.devs;S.links=st0.links;S.seq=Math.max(S.seq,st0.seq);
 for(const L of S.links){L.a.link=L;L.b.link=L}let mx=0;for(const d of S.devs)for(const f of NL.l3ifs(d).concat(d.ifs))if(f.mac){const n=parseInt(f.mac.split(':').slice(2,5).join(''),16);if(n>mx)mx=n}NL.macAtLeast(mx);
 for(const k in MAPPOS)if(!MAPPOS0[k])delete MAPPOS[k];for(const d of labDevs())labMap(d);
 NL.emit('links');settle(2);closePanel();WORLD.build();renderTicket();drawBoard();if(st.mapOpen)drawMapStatic()}
const MEMSAVE={};const slotGet=i=>MEMSAVE[i]||store.get('lab'+i,null);const slotSet=(i,v)=>{MEMSAVE[i]=v;store.set('lab'+i,v)};
function labSave(i){const name=($('#labName')&&$('#labName').value.trim())||`Save ${i}`;const data=labEncode();slotSet(i,{name,at:Date.now(),n:labDevs().length,data});toast(`Saved to slot ${i}: ${name}`,'ok');openLab()}
function labLoad(i){const s=slotGet(i);if(!s)return;try{labApply(labDecode(s.data));toast(`Loaded: ${s.name}`,'ok');$('#lab').hidden=true}catch(e){toast('Could not load: '+e.message,'err')}}
function openLab(){if(document.pointerLockElement)document.exitPointerLock();let el=$('#lab');if(!el){el=document.createElement('section');el.id='lab';el.className='ov2';$('#app').appendChild(el)}el.hidden=false;
 const free=st.mission&&st.mission.id==='sandbox',L=labDevs();
 el.innerHTML=`<div class="mwrap"><header><h2>Lab</h2><button class="x" id="lclose" aria-label="Close">✕</button></header>
 ${free?'':'<p class="note">Adding devices works in Free play. Loading a save switches to Free play.</p>'}
 <h3 class="lh">Add a device <span class="mut">${L.length} / 8 on the bench</span></h3><div class="labadd">${LABT.map(t=>`<button data-add="${t[0]}" ${!free||L.length>=8?'disabled':''}><b>${t[1]}</b><span>${t[3]}</span></button>`).join('')}</div>
 <h3 class="lh">On the bench</h3>${L.length?`<ul class="lablist">${L.map(d=>`<li><b>${esc(d.name)}</b><span class="mut">${esc(d.model)} · ${d.ifs.filter(f=>f.link).length} cable(s)</span><button data-open="${esc(d.id)}">Open</button><button data-rm="${esc(d.id)}">Remove</button></li>`).join('')}</ul>`:'<p class="mut">Nothing yet. New devices appear on the bench in the workshop, by the whiteboard, and on the map (M).</p>'}
 <h3 class="lh">Save and load</h3><label class="labn">Name for this save<input id="labName" maxlength="40" placeholder="My VLAN lab" autocomplete="off"></label>
 <div class="lslots">${[1,2,3].map(i=>{const s=slotGet(i);return `<div class="lslot"><b>Slot ${i}</b><span class="mut">${s?`${esc(s.name)} · ${s.n} bench device(s) · ${new Date(s.at).toLocaleString()}`:'Empty'}</span><div><button data-save="${i}" ${free?'':'disabled'}>Save here</button><button data-load="${i}" ${s?'':'disabled'}>Load</button></div></div>`}).join('')}</div>
 <details class="labx"><summary>Share as text</summary><p class="mut">Copy your whole network as text to keep it or send it to someone. Paste text here to load it.</p><textarea id="labTxt" rows="4" spellcheck="false" placeholder="Paste a NetLab save here"></textarea><div><button id="labCopy" ${free?'':'disabled'}>Copy my network</button><button id="labPaste">Load pasted text</button><button id="labReset">Reset the office</button></div></details></div>`;
 $('#lclose').onclick=()=>el.hidden=true;$$('#lab [data-add]').forEach(b=>b.onclick=()=>labAdd(b.dataset.add));$$('#lab [data-rm]').forEach(b=>b.onclick=()=>labRemove(b.dataset.rm));
 $$('#lab [data-open]').forEach(b=>b.onclick=()=>{el.hidden=true;openPanel(NL.dev(b.dataset.open))});$$('#lab [data-save]').forEach(b=>b.onclick=()=>labSave(+b.dataset.save));$$('#lab [data-load]').forEach(b=>b.onclick=()=>labLoad(+b.dataset.load));
 $('#labCopy').onclick=async()=>{const t=JSON.stringify(labEncode());$('#labTxt').value=t;try{await navigator.clipboard.writeText(t);toast('Copied. Paste it anywhere to keep it.','ok')}catch(e){$('#labTxt').select();toast('Select the text and copy it.','info')}};
 $('#labPaste').onclick=()=>{try{labApply(labDecode(JSON.parse($('#labTxt').value)));toast('Network loaded.','ok');el.hidden=true}catch(e){toast('Could not load: '+(e.message||'bad text'),'err')}};
 $('#labReset').onclick=()=>{loadMission('sandbox');for(const k in MAPPOS)if(!MAPPOS0[k])delete MAPPOS[k];el.hidden=true;toast('The office is back to its starting state.')}}

/* ---------- subnetting drill ---------- */
const ip4=n=>[n>>>24,(n>>>16)&255,(n>>>8)&255,n&255].join('.');const p4=s=>s.split('.').reduce((a,x)=>(a*256+(+x))>>>0,0);const mk=l=>l?(0xffffffff<<(32-l))>>>0:0;
const rnd=(a,b)=>a+Math.floor(Math.random()*(b-a+1));
function rIp(){const k=rnd(0,2);return k===0?p4(`10.${rnd(0,255)}.${rnd(0,255)}.${rnd(1,254)}`):k===1?p4(`172.${rnd(16,31)}.${rnd(0,255)}.${rnd(1,254)}`):p4(`192.168.${rnd(0,255)}.${rnd(1,254)}`)}
function why(ip,l){const o=Math.floor((l-1)/8),m=(mk(l)>>>(24-8*o))&255,blk=256-m,v=(ip>>>(24-8*o))&255,lo=Math.floor(v/blk)*blk;
 return `/${l} = ${ip4(mk(l))}. The interesting octet is octet ${o+1} (mask ${m}), so the block size is 256 − ${m} = ${blk}. ${v} falls in the block ${lo}–${lo+blk-1}.`}
function drillQ(){const t=rnd(0,7),l=t===2||t===6?rnd(18,30):rnd(17,30),ip=rIp(),net=(ip&mk(l))>>>0,bc=(net|(~mk(l)>>>0))>>>0,hosts=2**(32-l)-2,cidr=`${ip4(ip)}/${l}`;
 switch(t){case 0:return{q:`Network address of ${cidr}?`,a:ip4(net),why:why(ip,l)};case 1:return{q:`Broadcast address of ${cidr}?`,a:ip4(bc),why:why(ip,l)};
  case 2:return{q:`How many usable hosts in a /${l}?`,a:String(hosts),why:`2^(32 − ${l}) − 2 = 2^${32-l} − 2 = ${hosts}. Two addresses go to the network and broadcast.`};
  case 3:return{q:`First usable host in ${cidr}?`,a:ip4(net+1),why:why(ip,l)+' The first host is the network address + 1.'};
  case 4:return{q:`Last usable host in ${cidr}?`,a:ip4(bc-1),why:why(ip,l)+' The last host is the broadcast address − 1.'};
  case 5:{const n=rnd(3,2000);let p=30;while(2**(32-p)-2<n)p--;return{q:`Smallest subnet (prefix) that fits ${n} hosts? Answer like /24`,a:'/'+p,why:`/${p} gives ${2**(32-p)-2} usable hosts; /${p+1} gives only ${2**(31-p)-2}.`}}
  case 6:return{q:`Write /${l} as a dotted mask.`,a:ip4(mk(l)),why:`${l} ones followed by ${32-l} zeros = ${ip4(mk(l))}.`};
  default:{const same=Math.random()<.5;const o=same?(net+rnd(1,Math.max(1,hosts))):((bc+1+rnd(0,200))>>>0);return{q:`Are ${ip4(ip)} and ${ip4(o)} in the same subnet with /${l}? (yes / no)`,a:((o&mk(l))>>>0)===net?'yes':'no',why:why(ip,l)+` ${ip4(o)} is in ${ip4((o&mk(l))>>>0)}/${l}.`}}}}
const DR={i:0,score:0,qs:[],t0:0,ans:null};
function openDrill(){if(document.pointerLockElement)document.exitPointerLock();let el=$('#drill');if(!el){el=document.createElement('section');el.id='drill';el.className='ov2';$('#app').appendChild(el)}el.hidden=false;DR.i=0;DR.score=0;DR.qs=Array.from({length:10},drillQ);DR.t0=performance.now();DR.ans=null;drawDrill()}
function drawDrill(){const el=$('#drill'),best=store.get('drill',null);
 if(DR.i>=DR.qs.length){const secs=Math.round((performance.now()-DR.t0)/1000);const nb=!best||DR.score>best.score||DR.score===best.score&&secs<best.secs;if(nb)store.set('drill',{score:DR.score,secs});
  el.innerHTML=`<div class="mwrap sm"><header><h2>Subnetting drill</h2><button class="x" id="dclose" aria-label="Close">✕</button></header><div class="dres"><b>${DR.score} / 10</b><span>${secs} seconds${nb?' · new personal best':best?` · best ${best.score}/10 in ${best.secs} s`:''}</span></div><div class="row"><button class="pri" id="dagain">Another round</button></div></div>`;
  $('#dclose').onclick=()=>el.hidden=true;$('#dagain').onclick=openDrill;return}
 const Q=DR.qs[DR.i];el.innerHTML=`<div class="mwrap sm"><header><h2>Subnetting drill</h2><span class="mut">Question ${DR.i+1} of 10 · score ${DR.score}${best?` · best ${best.score}/10`:''}</span><button class="x" id="dclose" aria-label="Close">✕</button></header>
 <p class="dq">${esc(Q.q)}</p><form id="dform" class="drow"><input id="dans" autocomplete="off" spellcheck="false" ${DR.ans?'disabled':''}><button class="pri">${DR.ans?'Next':'Check'}</button></form>
 ${DR.ans?`<div class="dfb ${DR.ans.ok?'ok':'bad'}"><b>${DR.ans.ok?'Correct.':'Not quite. Answer: '+esc(Q.a)}</b><p>${esc(Q.why)}</p></div>`:'<p class="mut">Type the answer and press Enter. Esc closes.</p>'}</div>`;
 $('#dclose').onclick=()=>el.hidden=true;const inp=$('#dans');if(DR.ans)inp.value=DR.ans.v;else setTimeout(()=>inp.focus(),30);
 $('#dform').onsubmit=e=>{e.preventDefault();if(DR.ans){DR.ans=null;DR.i++;drawDrill();return}const v=inp.value.trim().toLowerCase().replace(/^\/?/,m=>Q.a.startsWith('/')?'/':m);if(!v)return;
  const ok=v===Q.a.toLowerCase()||Q.a==='yes'&&/^y/.test(v)||Q.a==='no'&&/^n/.test(v);if(ok)DR.score++;DR.ans={ok,v};sfx(ok?'done':'err');drawDrill();setTimeout(()=>$('#dform button').focus(),30)}}

function openMissions(){if(document.pointerLockElement)document.exitPointerLock();const el=$('#missions');el.hidden=false;
 const tab=st.mtab||'career';el.innerHTML=`<div class="mwrap"><header><h2>${tab==='career'?'Career':'All tickets'}</h2><button class="sm" id="mDrill">Subnetting drill</button><button class="sm" id="mFix">Troubleshooting shift</button><div class="seg2"><button data-mt="career" class="${tab==='career'?'on':''}">Career</button><button data-mt="all" class="${tab==='all'?'on':''}">All tickets</button></div><button class="x" id="mclose" aria-label="Close">✕</button></header>${tab==='career'?careerHtml():`<div class="mgrid">${SC.MISSIONS.map((m,i)=>`<button class="mcard ${prog[m.id]?'done':''} ${st.mission===m?'cur':''}" data-id="${m.id}"><span class="mn">${m.id==='sandbox'?'∞':i+1}</span><span class="ml">${esc(m.lvl)}</span><b>${esc(m.title)}</b><span class="ms">${esc(m.story.slice(0,110))}${m.story.length>110?'…':''}</span>${prog[m.id]?'<span class="mdone">Solved</span>':''}</button>`).join('')}</div>`}</div>`;
 $('#mclose').onclick=()=>el.hidden=true;$$('.mcard').forEach(b=>b.onclick=()=>{el.hidden=true;start(b.dataset.id)});$$('[data-mt]').forEach(b=>b.onclick=()=>{st.mtab=b.dataset.mt;openMissions()});$('#mDrill').onclick=()=>{el.hidden=true;openDrill()};$('#mFix').onclick=()=>{el.hidden=true;start('fix')};
 const cs=$('#cskills');if(cs)cs.onclick=async()=>{try{await navigator.clipboard.writeText(skillsSummary());toast('Skills summary copied. Paste it into your CV notes.','ok')}catch(e){toast('Copy is blocked here.','err')}}}

/* ---------- screens in the world ---------- */
const scv=document.createElement('canvas');const sg=scv.getContext('2d');
function drawScreens(){const SC2=WORLD.SCREENS();for(const k in SC2){const s=SC2[k];if(!s.dev)continue;drawPc(s.dev,s.r.w,s.r.h);GFX.atlasPatch(s.r,scv)}drawOps()}
function drawPc(d,w,h){scv.width=w;scv.height=h;const g=sg;const gr=g.createLinearGradient(0,0,w,h);gr.addColorStop(0,'#123a4a');gr.addColorStop(1,'#0b1626');g.fillStyle=gr;g.fillRect(0,0,w,h);
 g.fillStyle='rgba(52,199,89,.12)';g.beginPath();g.arc(w*.8,h*.2,h*.5,0,7);g.fill();
 const f=d.ifs.find(x=>x.link)||d.ifs[0];const up=f&&NL.linkUp(f);const ip=f&&f.ip?N(f.ip):'';
 g.fillStyle='rgba(0,0,0,.55)';g.fillRect(0,h-26,w,26);g.fillStyle='#fff';g.font='600 13px system-ui,sans-serif';g.textBaseline='middle';g.fillText(d.name,10,h-13);
 g.fillStyle=up&&ip&&!ip.startsWith('169.254')?'#34c759':up?'#ffb020':'#ff453a';g.beginPath();g.arc(w-20,h-13,6,0,7);g.fill();
 const recent=d.term&&d.term.length&&d.termT!==undefined&&S.now-d.termT<120;
 if(recent){g.fillStyle='rgba(10,12,14,.92)';g.fillRect(14,12,w-28,h-50);g.fillStyle='#2a2e33';g.fillRect(14,12,w-28,18);g.fillStyle='#ccc';g.font='600 11px system-ui';g.fillText(NL.isHostT(d.type)?'Command Prompt':'Console',22,21);
  g.font='12px ui-monospace,Menlo,monospace';g.fillStyle='#d8f5d8';const lines=d.term.slice(-Math.floor((h-60)/14));lines.forEach((l,i)=>g.fillText(l.slice(0,Math.floor((w-40)/7.2)),22,40+i*14))}
 else if(d.browser&&d.browser.res){g.fillStyle='#f6f6f4';g.fillRect(14,12,w-28,h-50);g.fillStyle='#e3e3e0';g.fillRect(14,12,w-28,22);g.fillStyle='#444';g.font='12px system-ui';g.fillText(d.browser.url,24,23);
  const r=d.browser.res;g.fillStyle='#111';g.font='700 22px system-ui';g.fillText(r.ok?r.title:"Can't reach this page",26,64);g.font='13px system-ui';g.fillStyle='#444';wrap(g,r.ok?r.body:'Check the network settings.',26,90,w-60,17)}
 else{g.fillStyle='#fff';g.font=`700 ${Math.round(h*.11)}px system-ui,sans-serif`;g.fillText(d.name,24,h*.32);g.font=`500 ${Math.round(h*.06)}px system-ui`;g.fillStyle='rgba(255,255,255,.8)';
  g.fillText(!f||!f.link?'Network cable unplugged':ip?(ip.startsWith('169.254')?'No DHCP answer · '+ip:'Connected · '+ip):'Getting an address…',24,h*.45)}}
function wrap(g,t,x,y,w,lh){const ws=t.split(' ');let l='';for(const word of ws){if(g.measureText(l+word).width>w){g.fillText(l,x,y);y+=lh;l=''}l+=word+' '}g.fillText(l,x,y)}
function drawOps(){const s=WORLD.SCREENS().ops;if(!s)return;const w=s.r.w,h=s.r.h;scv.width=w;scv.height=h;const g=sg;g.fillStyle='#0c1014';g.fillRect(0,0,w,h);
 g.fillStyle='#fff';g.font='700 30px system-ui';g.textBaseline='alphabetic';g.fillText('Network operations',28,52);g.fillStyle='#8b96a1';g.font='16px system-ui';g.fillText(st.mission?'Open ticket: '+st.mission.title:'',28,80);
 const devs=S.devs.length,up=S.devs.filter(d=>d.ifs.some(f=>NL.linkUp(f))).length,links=S.links.filter(L=>NL.linkUp(L.a)&&NL.linkUp(L.b)).length;const pk=S.cap.filter(c=>c.t>S.now-10).length;
 const tiles=[['Devices online',up+'/'+devs,up===devs?'#34c759':'#ffb020'],['Links up',links+'/'+S.links.length,'#34c759'],['Packets / 10 s',pk,'#5ac8fa'],['Drops',S.log.filter(l=>l.drop).length,'#ff453a']];
 tiles.forEach((t,i)=>{const x=28+i*182,y=110;g.fillStyle='#161c22';g.fillRect(x,y,168,110);g.fillStyle='#8b96a1';g.font='15px system-ui';g.fillText(t[0],x+14,y+30);g.fillStyle=t[2];g.font='700 40px system-ui';g.fillText(String(t[1]),x+14,y+82)});
 const dr=S.log.filter(l=>l.drop).slice(-4).reverse();g.font='15px system-ui';dr.forEach((l,i)=>{g.fillStyle='#ff6b61';g.fillText('●',28,270+i*30);g.fillStyle='#c9d1d9';g.fillText(l.text.slice(0,78),48,270+i*30)});if(!dr.length){g.fillStyle='#4a5560';g.fillText('No dropped packets.',28,270)}
 GFX.atlasPatch(s.r,scv)}
let boardDrawn=false;function drawBoard(){const s=WORLD.SCREENS().board;if(!s)return;const w=s.r.w,h=s.r.h;scv.width=w;scv.height=h;const g=sg;g.fillStyle='#f4f4f1';g.fillRect(0,0,w,h);
 const P=id=>{const p=MAPPOS[id]||[0,0];return[40+p[0]*.94,10+p[1]*.8]};g.lineCap='round';
 for(const L of S.links){const a=P(L.a.dev.id),b=P(L.b.dev.id);g.strokeStyle=L.kind==='fiber'?'#d9771a':L.kind==='wifi'?'#2a8ccf':L.kind==='xo'?'#c2405e':'#1c4fa0';g.lineWidth=3;g.setLineDash(L.kind==='wifi'?[8,8]:[]);g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0]+(Math.random()-.5)*2,b[1]);g.stroke()}g.setLineDash([]);
 for(const d of S.devs){const p=P(d.id);g.strokeStyle='#222';g.lineWidth=2.5;g.strokeRect(p[0]-44,p[1]-13,88,26);g.fillStyle='#222';g.font='600 15px "Marker Felt","Comic Sans MS",system-ui';g.textAlign='center';g.textBaseline='middle';g.fillText(d.name,p[0],p[1]+1)}
 g.textAlign='left';g.fillStyle='#c0392b';g.font='700 26px "Marker Felt","Comic Sans MS",system-ui';g.fillText('Office network',30,h-24);g.fillStyle='#555';g.font='16px "Marker Felt","Comic Sans MS",system-ui';g.fillText('VLAN 10 staff · 20 guest · 99 servers',260,h-24);GFX.atlasPatch(s.r,scv)}

/* ---------- start / settings ---------- */
function start(id){$('#start').hidden=true;st.started=true;$('#app').classList.add('playing');loadMission(id);setTimeout(()=>{if(!st.touch)toast(st.noLock?'Drag to look · WASD to walk · click to use':'Click to look around · WASD to walk · E to open a device','info')},400)}
function buildStart(){const last=store.get('last',null);const solved=SC.MISSIONS.filter(m=>prog[m.id]).length;
 $('#startList').innerHTML=SC.MISSIONS.map((m,i)=>`<button class="sm-card ${prog[m.id]?'done':''}" data-id="${m.id}"><span class="mn">${m.id==='sandbox'?'∞':i+1}</span><span class="txt"><b>${esc(m.title)}</b><span>${esc(m.lvl)}</span></span>${prog[m.id]?'<span class="ck">✓</span>':''}</button>`).join('');
 $$('#startList .sm-card').forEach(b=>b.onclick=()=>{audio();start(b.dataset.id)});
 const first=SC.MISSIONS.find(m=>!prog[m.id])||SC.MISSIONS[0];$('#playBtn').textContent=solved?`Continue: ${first.title}`:`Start your first shift`;$('#playBtn').onclick=()=>{audio();start(first.id)};$('#progTxt').textContent=`${solved} of ${SC.MISSIONS.length-2} tickets solved · ${XP.total} XP · ${rankOf(XP.total).name}`;xpBadge()}
function openSettings(){if(document.pointerLockElement)document.exitPointerLock();const el=$('#settings');el.hidden=false;
 el.innerHTML=`<div class="mwrap sm"><header><h2>Settings</h2><button class="x" id="sclose" aria-label="Close">✕</button></header><div class="form">
 <label>Language<select id="s_lg">${Object.entries(LANGS).map(([k,v])=>`<option value="${k}" ${CFG.lang===k?'selected':''}>${v.label}</option>`).join('')}</select></label>
 <label>Graphics<select id="s_q"><option value="high">High (shadows, bloom, MSAA)</option><option value="medium">Medium</option><option value="low">Low (fast on older laptops)</option></select></label>
 <label>Packet speed<select id="s_sp"><option value="slow">Slow motion</option><option value="normal">Normal</option><option value="fast">Fast</option></select></label>
 <label>Mouse sensitivity<input type="range" id="s_se" min=".3" max="2.5" step=".1" value="${CFG.sens}"></label><label class="tl"><span class="tog"><input type="checkbox" id="s_in" ${CFG.invert?'checked':''}><span></span></span>Invert mouse Y</label>
 <label class="tl"><span class="tog"><input type="checkbox" id="s_so" ${CFG.sound?'checked':''}><span></span></span>Sound</label><label class="tl"><span class="tog"><input type="checkbox" id="s_gd" ${CFG.guide?'checked':''}><span></span></span>Guide arrow to the next step</label></div>
 <p class="note">Controls: WASD walk · Shift run · mouse look · click use tool · E open device · 1 hand · 2 straight Cat6 · 3 crossover · 4 fiber · 5 console · 6 tester · B bag · Q drop cable · Z undo unplug · M map · P packets · H mentor · G hint · Esc close</p></div>`;
 $('#s_q').value=CFG.quality;$('#s_sp').value=CFG.speed;$('#sclose').onclick=()=>el.hidden=true;
 const sv=()=>{const lg=$('#s_lg').value;if(lg!==CFG.lang){CFG.lang=lg;setLang()}CFG.quality=$('#s_q').value;CFG.speed=$('#s_sp').value;CFG.sens=+$('#s_se').value;CFG.invert=$('#s_in').checked;CFG.sound=$('#s_so').checked;CFG.guide=$('#s_gd').checked;store.set('cfg',CFG);GFX.quality(qualityOf(CFG.quality));S.hop=SPEEDS[CFG.speed];if(!CFG.sound&&humG)humG.gain.value=0;$$('#spd button').forEach(x=>x.classList.toggle('on',x.dataset.s===CFG.speed))};
 $$('#settings select,#settings input').forEach(i=>i.onchange=sv)}
$('#bSoc').onclick=()=>toggleSoc();$('#socx').onclick=()=>toggleSoc(false);$('#bMis').onclick=openMissions;$('#bMap').onclick=()=>toggleMap();$('#bCap').onclick=()=>toggleCap();$('#bAi').onclick=()=>toggleAi();$('#bSet').onclick=openSettings;$('#mapx').onclick=()=>toggleMap(false);$('#capx').onclick=()=>toggleCap(false);$('#aix').onclick=()=>toggleAi(false);
$('#tkMin').onclick=()=>{st.tkMin=!st.tkMin;$('#ticket').classList.toggle('min',st.tkMin)};

/* ---------- guide arrow ---------- */
// Server room is x<9, z<10 behind glass; walk through one of its two doors.
const DOORS=[{i:[8.2,5.7],o:[9.8,5.7]},{i:[7.3,9.2],o:[7.3,10.8]}];
const inRoom=(x,z)=>x<9&&z<10;let gKey='';
function guideTarget(){const m=st.mission;if(!m||!CFG.guide||st.done||!m.go||!m.go.length)return null;const i=m.goals.findIndex(g=>!safe(g[1]));if(i<0)return null;
 let t=m.go[i];if(typeof t==='function')t=t({carry:st.pending?st.pending.ifc.dev.name:null});const DV=WORLD.DV();for(const k in DV)if(DV[k].dev.name===t)return{R:DV[k],i,n:m.goals.length,name:t};return null}
function guide(){const g=guideTarget(),G=$('#guide'),P=$('#gpin');
 if(!g||st.panel||st.mapOpen||!$('#missions').hidden||!$('#settings').hidden||!$('#win').hidden){G.hidden=true;P.hidden=true;gKey='';return}
 const c=g.R.c,p=st.pos;let w=[c[0],c[2]],door=false;const pin=inRoom(p[0],p[2]);
 if(pin!==inRoom(c[0],c[2])){const a=pin?'i':'o',b=pin?'o':'i';const D=DOORS.map(d=>({d,k:Math.hypot(p[0]-d[a][0],p[2]-d[a][1])+Math.hypot(c[0]-d[b][0],c[2]-d[b][1])})).sort((x,y)=>x.k-y.k)[0].d;
  w=Math.hypot(p[0]-D[a][0],p[2]-D[a][1])<1.1?D[b]:D[a];door=true}
 const dx=w[0]-p[0],dz=w[1]-p[2],ang=Math.atan2(dx*Math.cos(st.yaw)+dz*Math.sin(st.yaw),dx*Math.sin(st.yaw)-dz*Math.cos(st.yaw));
 const dist=Math.hypot(c[0]-p[0],c[2]-p[2]),here=st.hover&&st.hover.dev===g.R.dev,cable=isCable(st.tool);
 const sub=here?(cable?'Click a port to plug in':isNetDev(g.R.dev)&&!g.R.dev.con?'Console cable (5), then click it':'Press E to open it'):door?'Go through the glass door':dist<2.2?'Look at it':Math.round(dist)+' m';
 const key=g.i+'|'+g.name+'|'+sub;if(key!==gKey){gKey=key;$('#gStep').textContent=`Step ${g.i+1} of ${g.n}`;$('#gName').textContent=g.name;$('#gSub').textContent=sub}
 G.hidden=false;G.classList.toggle('on',Math.abs(ang)<.3||here);G.querySelector('svg').style.transform=`rotate(${ang}rad)`;
 const b=g.R.box,ceil=b[1][1]>2.6,y=(ceil?b[0][1]-.28:b[1][1]+.32)+Math.sin(st.t*3.2)*.05;const s=GFX.project(cam,[c[0],y,c[2]]);
 if(s&&!here&&s[0]>8&&s[1]>8&&s[0]<cv.clientWidth-8&&s[1]<cv.clientHeight-8){P.hidden=false;P.style.transform=`translate(${s[0].toFixed(1)}px,${s[1].toFixed(1)}px) translate(-50%,${ceil?'0':'-100%'})`;P.classList.toggle('up',ceil);if($('#gpinL').textContent!==g.name)$('#gpinL').textContent=g.name}else P.hidden=true}

/* ---------- loop ---------- */
setLang();
SC.build();settle(6);WORLD.build();drawBoard();buildStart();
let last=performance.now(),scrT=0,hovT=0;
function loop(now){const dt=Math.min(.05,(now-last)/1000);last=now;st.t+=dt;
 NL.tick(dt);
 if(st.started&&!st.panel&&!st.mapOpen)move(dt);
 if(needCables){needCables=false;WORLD.rebuildCables()}
 if(st.started){cam.pos=[st.pos[0],1.65+Math.sin(st.bob)*.025*Math.min(1,Math.hypot(...st.vel)/2.5),st.pos[2]];cam.yaw=st.yaw;cam.pitch=st.pitch}
 else{const a=st.t*.06;cam.pos=[4.6+Math.sin(a)*1.4,1.55,4.6+Math.cos(a)*.6];cam.yaw=-.35+Math.sin(a)*.25;cam.pitch=-.06}
 if(glOk){const f=[Math.cos(cam.pitch)*Math.sin(cam.yaw),Math.sin(cam.pitch),-Math.cos(cam.pitch)*Math.cos(cam.yaw)];
  hovT-=dt;if(st.started&&hovT<=0){hovT=.05;st.hover=anyOverlay()?null:WORLD.pick(cam.pos,f);if(st.hover&&st.hover.dev)st.lastDev=st.hover.dev;npcHud()}
  cam.fwd=f;WORLD.held(cam,st.started?st.tool:'',st.pending);GFX.frame(cam,WORLD.glows(st.t,S.now),st.t)}
 if(st.started){hud();guide()}
 scrT-=dt;if(scrT<=0){scrT=.8;drawScreens()}if(boardT>0){boardT-=dt;if(boardT<=0)drawBoard()}
 if(checkT>0){checkT-=dt;if(checkT<=0){checkT=0;renderTicket()}}
 if(Math.floor(st.t*2)!==Math.floor((st.t-dt)*2)&&st.started)renderTicket();
 if(st.mapOpen)drawMapPackets();if(st.capOpen)drawCap();if(st.socOpen){socT-=dt;if(socT<=0){socT=.4;drawSoc()}}
 if(humG&&CFG.sound){const inRoom=st.pos[0]<9&&st.pos[2]<10;humG.gain.value+=((st.started?(inRoom?.16:.035):.05)-humG.gain.value)*.05}
 requestAnimationFrame(loop)}
requestAnimationFrame(loop);
window.addEventListener('resize',()=>GFX.resize());
globalThis.NETLAB={st,NL,SC,WORLD,GFX,loadMission,openPanel,diagnose,start,consoleTo,setTool,toggleBag,showHint,XP};
})();
