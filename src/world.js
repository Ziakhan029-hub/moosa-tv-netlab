/* ===== WORLD: building, devices with real ports, cable trays, picking, collisions ===== */
const WORLD=(()=>{
const{v}=GFX;const U=.058;
const C=(h,mul=1)=>{const n=parseInt(h.slice(1),16);return[((n>>16)&255)/255*mul,((n>>8)&255)/255*mul,(n&255)/255*mul].map(x=>Math.pow(x,2.2))};
const MT={
 floor:{c:C('#8a8780'),r:.32,mode:1},raised:{c:C('#b4b8bd'),r:.45,mode:3},ceil:{c:C('#e4e2dc'),r:.9,mode:6},wall:{c:C('#d9d5cc'),r:.85,mode:9},
 feature:{c:C('#2b3a40'),r:.8,mode:9},carpet:{c:C('#3d4248'),r:.97,mode:7},rug:{c:C('#6b4f3a'),r:.97,mode:7},
 frame:{c:C('#1c1e21'),r:.35,mt:.8},rack:{c:C('#121315'),r:.45,mt:.5},rackSide:{c:C('#17181a'),r:.5,mt:.5,mode:8},rail:{c:C('#3a3d42'),r:.35,mt:.9,mode:8},
 dev:{c:C('#202327'),r:.38,mt:.7,mode:10},devLight:{c:C('#9aa1a8'),r:.32,mt:.85,mode:10},devBlue:{c:C('#1f3a5a'),r:.38,mt:.6,mode:10},
 port:{c:C('#050505'),r:.9},pins:{c:C('#b8963a'),r:.3,mt:1},sfp:{c:C('#c9ccd0'),r:.22,mt:1},
 desk:{c:C('#e9e6df'),r:.42},wood:{c:C('#8a5a36'),r:.5,mode:2},leg:{c:C('#26282b'),r:.3,mt:.9},
 sofa:{c:C('#365360'),r:.95,mode:7},chair:{c:C('#1b1d20'),r:.8,mode:7},black:{c:C('#0b0b0c'),r:.4,mt:.2},white:{c:C('#f1f0ec'),r:.5},
 leaf:{c:C('#2f6b35'),r:.8},leaf2:{c:C('#3f7d3a'),r:.8},pot:{c:C('#d8d4cc'),r:.6},soil:{c:C('#3a2a1e'),r:1},
 panelW:{c:[1,.93,.82],r:.9,e:4.2},panelC:{c:[.82,.9,1],r:.9,e:4.5},tray:{c:C('#8e9399'),r:.35,mt:1,mode:8},rod:{c:C('#777b80'),r:.4,mt:1},
 glassFrame:{c:C('#25282c'),r:.3,mt:.9},win:{c:[1,1,1],r:.05,mode:4},red:{c:C('#c42a1c'),r:.35,mt:.2},crac:{c:C('#d7d9dc'),r:.5,mt:.2},grille:{c:C('#585c61'),r:.5,mt:.7,mode:8},
 screenOff:{c:C('#08090a'),r:.15},bezel:{c:C('#141517'),r:.4,mt:.3},kiosk:{c:C('#d4d6d9'),r:.4,mt:.6},lap:{c:C('#b9bcc0'),r:.3,mt:.9},
 cableCu:{c:C('#2e7ad1'),r:.45},cableXo:{c:C('#d2435f'),r:.45},cableCon:{c:C('#7fc6ee'),r:.5},cableFi:{c:C('#f29a1d'),r:.4},cableHeld:{c:C('#2e7ad1'),r:.45},cableFiH:{c:C('#f29a1d'),r:.4},boot:{c:C('#b9dcf4'),r:.3},
 concrete:{c:C('#6f6e6a'),r:.8,mode:9},skin1:{c:C('#c68b5f'),r:.7},skin2:{c:C('#8d5a3b'),r:.7},skin3:{c:C('#e0b38f'),r:.7},hair:{c:C('#1d1612'),r:.9},hairG:{c:C('#8f8a84'),r:.9},scarf:{c:C('#6d3550'),r:.95,mode:7},
 shirtB:{c:C('#3d5a80'),r:.9,mode:7},shirtG:{c:C('#5c7a52'),r:.9,mode:7},shirtW:{c:C('#e8e4dc'),r:.9,mode:7},suit:{c:C('#262a31'),r:.8,mode:7},pants:{c:C('#2b2f36'),r:.9,mode:7},shoe:{c:C('#151515'),r:.5},plinth:{c:C('#2a2c30'),r:.6},ups:{c:C('#1a1b1d'),r:.45,mt:.4,mode:10},yellow:{c:C('#e8b923'),r:.5}};
const at=(m,e)=>({...m,mode:5,e:e||0});

let NPCS=[];let B,DV={},PORTS=[],COLL=[],LEDS=[],DECOR=[],SCREENS={},TRAY_Y=2.58,cablePaths=new Map();
const FACE={'+z':'pz','-z':'nz','+x':'px','-x':'nx'};const OPP={pz:'nz',nz:'pz',px:'nx',nx:'px'};
function TF(o,f){const F=f==='+z'?[0,0,1]:f==='-z'?[0,0,-1]:f==='+x'?[1,0,0]:[-1,0,0];const r=v.cross([0,1,0],F);
 const w=(x,y,z)=>[o[0]+r[0]*x+F[0]*z,o[1]+y,o[2]+r[2]*x+F[2]*z];const rk=r[0]>.5?'px':r[0]<-.5?'nx':r[2]>.5?'pz':'nz';
 return{o,F,r,w,face:FACE[f],rk}}
function lbox(T,x0,y0,z0,x1,y1,z1,m,fc){const a=T.w(x0,y0,z0),b=T.w(x1,y1,z1);const faces={};
 if(fc)for(const k in fc){const key=k==='front'?T.face:k==='back'?OPP[T.face]:k==='right'?T.rk:k==='left'?OPP[T.rk]:k==='top'?'py':'ny';faces[key]=fc[k]}
 B.box(Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.min(a[2],b[2]),Math.max(a[0],b[0]),Math.max(a[1],b[1]),Math.max(a[2],b[2]),m,faces);return[a,b]}
const coll=(x0,z0,x1,z1)=>COLL.push([Math.min(x0,x1),Math.min(z0,z1),Math.max(x0,x1),Math.max(z0,z1)]);
const box=(x0,y0,z0,x1,y1,z1,m,f)=>B.box(x0,y0,z0,x1,y1,z1,m,f);

/* ---------- faceplate texture ---------- */
function plate(w,h,fn){const r=GFX.alloc(w,h);const g=GFX.atlas();g.save();g.translate(r.x,r.y);g.beginPath();g.rect(0,0,w,h);g.clip();fn(g,w,h);g.restore();return r}
const FONT='system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
function brushed(g,w,h,base){g.fillStyle=base;g.fillRect(0,0,w,h);for(let i=0;i<h;i+=2){g.fillStyle=`rgba(255,255,255,${.015+.02*Math.random()})`;g.fillRect(0,i,w,1)}}

/* ---------- device builders ---------- */
function reg(dev,T,a,b,extra){const mn=[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.min(a[2],b[2])],mx=[Math.max(a[0],b[0]),Math.max(a[1],b[1]),Math.max(a[2],b[2])];
 DV[dev.id]={dev,T,box:[mn,mx],c:[(mn[0]+mx[0])/2,(mn[1]+mx[1])/2,(mn[2]+mx[2])/2],ports:[],leds:[],...extra};return DV[dev.id]}
function port(R,T,ifc,x,y,kind,side){// side: 'front' default; 'right'/'left' for side ports
 const pw=kind==='fiber'?.015:.0155,ph=kind==='fiber'?.0105:.0125;let n=T.F,p;
 if(side==='right'||side==='left'){const s=side==='right'?1:-1;n=v.scl(T.r,s);const W=R.w/2;
  const c=T.w(s*W,y,x);const a=v.add(c,v.add(v.scl(T.F,-pw/2),[0,-ph/2,0])),b=v.add(v.add(c,v.scl(n,.003)),v.add(v.scl(T.F,pw/2),[0,ph/2,0]));
  box(Math.min(a[0],b[0]),a[1],Math.min(a[2],b[2]),Math.max(a[0],b[0]),b[1],Math.max(a[2],b[2]),MT.port);p=v.add(c,v.scl(n,.004))}
 else{lbox(T,x-pw/2-.0015,y-ph/2-.0015,0,x+pw/2+.0015,y+ph/2+.0015,.0012,kind==='fiber'?MT.sfp:MT.devLight);
  lbox(T,x-pw/2,y-ph/2,.0012,x+pw/2,y+ph/2,.0022,MT.port,{});
  if(kind!=='fiber')lbox(T,x-pw/2+.002,y+ph/2-.004,.0022,x+pw/2-.002,y+ph/2-.0025,.0026,MT.pins);
  else lbox(T,x-pw/2+.003,y-.002,.0022,x+pw/2-.003,y+.002,.0026,MT.black);
  p=T.w(x,y,.004)}
 const e=.011;const P={ifc,p,n,dev:R.dev,box:[[p[0]-e,p[1]-e,p[2]-e],[p[0]+e,p[1]+e,p[2]+e]],led:v.add(p,[0,ph/2+.006,0])};
 if(side)P.led=v.add(p,[0,ph/2+.005,0]);R.ports.push(P);PORTS.push(P);return P}

function rackUnit(dev,T,W,Hh,D,style){const a=T.w(-W/2,0,-D),b=T.w(W/2,Hh,0);
 const m=style==='light'?MT.devLight:style==='blue'?MT.devBlue:MT.dev;
 const R=reg(dev,T,a,b,{w:W,h:Hh});
 const CW=512,CH=Math.round(512*Hh/W);
 const tex=plate(CW,CH,(g,w,h)=>{brushed(g,w,h,style==='light'?'#a9aeb4':style==='blue'?'#28486b':'#25292e');
  g.fillStyle=style==='light'?'#1d1f22':'#e9edf1';g.font=`700 ${Math.round(h*.34)}px ${FONT}`;g.textBaseline='middle';g.fillText(dev.name,12,h*.36);
  g.font=`500 ${Math.round(h*.2)}px ${FONT}`;g.globalAlpha=.75;g.fillText(dev.model.split(' ').slice(0,2).join(' '),12,h*.72);g.globalAlpha=1;
  if(dev.type==='firewall'){g.fillStyle='#c42a1c';g.fillRect(0,h-4,w,4)}
  R.label=(lx,ly,t,col)=>{g.save();g.translate(tex.x,tex.y);g.fillStyle=col||(style==='light'?'#222':'#cfd5db');g.font=`600 ${Math.max(9,Math.round(h*.13))}px ${FONT}`;g.textAlign='center';g.fillText(t,(lx/W+.5)*w,(1-ly/Hh)*h);g.textAlign='left';g.restore()}});
 lbox(T,-W/2,0,-D,W/2,Hh,0,m,{front:at({c:[1,1,1],r:.4,mt:.5},0)});
 // set atlas uv for front face: rebuild that face with uv
 const last=B.n;// front quad is the first face emitted when front==pz etc; patch uv on all vertices with mode 5 in this box
 for(let k=B.v.length-15*24;k<B.v.length;k+=15)if(B.v[k+14]===5){}
 R.tex=tex;fixUV(tex);
 // ears + handles
 lbox(T,-W/2-.018,0,-.004,-W/2,Hh,.002,MT.devLight);lbox(T,W/2,0,-.004,W/2+.018,Hh,.002,MT.devLight);
 return R}
/* patch the uv of the most recently added atlas-face quad (4 verts with mode 5) */
function fixUV(r){const S=15;for(let k=B.v.length-S;k>=0&&k>=B.v.length-S*40;k-=S){if(B.v[k+14]===5){const base=k-3*S;const uv=r.uv;for(let i=0;i<4;i++){B.v[base+i*S+6]=uv[i][0];B.v[base+i*S+7]=uv[i][1]}return}}}

function buildSwitch(dev,T){const R=rackUnit(dev,T,.5,U,.36,'dark');const ifs=dev.ifs;
 for(let i=0;i<24;i++){const col=i>>1,top=i%2===0;const x=-.115+col*.0185+Math.floor(col/6)*.01,y=top?U*.66:U*.3;port(R,T,ifs[i],x,y,'cu');if(top)R.label(x,U*.95,String(i+1)),0;else R.label(x,U*.03+.004,String(i+1))}
 port(R,T,NL.ifByName(dev,'Gi0/1'),.14,U*.48,'cu');R.label(.14,U*.92,'Gi0/1');port(R,T,NL.ifByName(dev,'Gi0/2'),.18,U*.48,'fiber');R.label(.18,U*.92,'SFP Gi0/2','#f2b35c');
 R.leds.push({p:T.w(-.2,U*.2,.003),k:'pwr'});return R}
function buildCore(dev,T){const R=rackUnit(dev,T,.5,U,.42,'blue');
 for(let i=0;i<20;i++){const col=i>>1,top=i%2===0;const x=-.09+col*.0185+Math.floor(col/4)*.008,y=top?U*.66:U*.3;port(R,T,dev.ifs[i],x,y,'cu');R.label(x,top?U*.95:U*.04+.004,String(i+1))}
 for(let i=0;i<4;i++){const col=i>>1,top=i%2===0;const x=.15+col*.024,y=top?U*.66:U*.3;port(R,T,dev.ifs[20+i],x,y,'fiber');R.label(x,top?U*.95:U*.04+.004,String(21+i),'#f2b35c')}
 R.leds.push({p:T.w(-.2,U*.2,.003),k:'pwr'});return R}
function buildRouter(dev,T){const H=U*2;const R=rackUnit(dev,T,.5,H,.38,'light');
 dev.ifs.forEach((f,i)=>{const x=.06+i*.04;port(R,T,f,x,H*.42,'cu');R.label(x,H*.7,f.name,'#222')});
 lbox(T,-.06,H*.2,0,.02,H*.8,.004,MT.grille);R.leds.push({p:T.w(-.2,H*.25,.003),k:'pwr'});return R}
function buildFw(dev,T){const R=rackUnit(dev,T,.5,U,.3,'dark');port(R,T,dev.ifs[0],.1,U*.45,'cu');R.label(.1,U*.9,'OUTSIDE','#ff8a7a');port(R,T,dev.ifs[1],.15,U*.45,'cu');R.label(.15,U*.9,'INSIDE','#8fe3a1');
 R.leds.push({p:T.w(-.2,U*.2,.003),k:'pwr'},{p:T.w(.03,U*.5,.003),k:'fw'});return R}
function buildServer(dev,T,label){const R=rackUnit(dev,T,.5,U,.6,'dark');
 for(let i=0;i<8;i++){const x=-.02+i*.022;lbox(T,x-.009,U*.12,0,x+.009,U*.88,.003,MT.devLight);DECOR.push({p:T.w(x+.005,U*.2,.005),c:[.2,1,.4],rate:3+Math.random()*6,ph:Math.random()*9,s:.0025})}
 port(R,T,dev.ifs[0],.205,U*.5,'cu');R.label(.205,U*.92,'eth0');R.leds.push({p:T.w(-.2,U*.2,.003),k:'pwr'});return R}
function decorServer(T,h,style){lbox(T,-.25,0,-.6,.25,h,0,style==='light'?MT.devLight:MT.dev);lbox(T,-.268,0,-.004,-.25,h,.002,MT.devLight);lbox(T,.25,0,-.004,.268,h,.002,MT.devLight);
 const n=Math.round(h/U)*6;for(let i=0;i<n;i++){const x=-.2+(i%12)*.034,y=U*(.3+Math.floor(i/12)*1);if(y>h-.01)break;lbox(T,x-.012,y-.008,0,x+.012,y+.008,.003,MT.devLight);
  DECOR.push({p:T.w(x+.008,y-.004,.005),c:Math.random()<.85?[.2,.9,1]:[1,.6,.1],rate:1+Math.random()*8,ph:Math.random()*9,s:.0022})}}
function blank(T,h){lbox(T,-.268,0,-.01,.268,h,0,MT.rack);}

/* ---------- racks ---------- */
function rack(x,z,f){const T=TF([x,0,z],f);const W=.62,D=1.05,H=2.05;
 lbox(T,-W/2,0,-D,W/2,.08,0,MT.plinth);lbox(T,-W/2,H-.06,-D,W/2,H,0,MT.rack);
 lbox(T,-W/2,.08,-D,-W/2+.03,H-.06,0,MT.rackSide);lbox(T,W/2-.03,.08,-D,W/2,H-.06,0,MT.rackSide);lbox(T,-W/2,.08,-D,W/2,H-.06,-D+.02,MT.rack);
 for(const s of[-1,1]){lbox(T,s*.285-.012,.08,-.05,s*.285+.012,H-.06,-.02,MT.rail)}
 lbox(T,-.27,H-.06,-.06,.27,H-.04,0,MT.rack);
 coll(...(()=>{const a=T.w(-W/2,0,-D),b=T.w(W/2,0,0);return[a[0],a[2],b[0],b[2]]})());
 DECOR.push({p:T.w(-.24,H-.1,.01),c:[.3,.6,1],rate:0,ph:0,s:.004});return T}
const slot=(T,y)=>TF(T.w(0,y,-.03),Object.keys(FACE).find(k=>FACE[k]===T.face));

/* ---------- office props ---------- */
function desk(x,z,f,w=1.6,d=.8){const T=TF([x,0,z],f);lbox(T,-w/2,.72,-d/2,w/2,.75,d/2,MT.desk);
 for(const sx of[-1,1])lbox(T,sx*(w/2-.05)-.025,0,-d/2+.05,sx*(w/2-.05)+.025,.72,d/2-.05,MT.leg);lbox(T,-w/2+.05,.35,-d/2+.06,w/2-.05,.7,-d/2+.08,MT.leg);
 const a=T.w(-w/2,0,-d/2),b=T.w(w/2,0,d/2);coll(a[0],a[2],b[0],b[2]);return T}
function chair(x,z,f){const T=TF([x,0,z],f);lbox(T,-.24,.44,-.24,.24,.52,.24,MT.chair);lbox(T,-.23,.52,-.28,.23,1.05,-.22,MT.chair);B.cyl(...T.w(0,.1,0),.03,.34,8,MT.leg);
 for(let i=0;i<5;i++){const a=i/5*Math.PI*2;const p=T.w(Math.cos(a)*.26,.03,Math.sin(a)*.26);B.cyl(p[0],0,p[2],.025,.05,6,MT.black)}lbox(T,-.27,.06,-.03,.27,.1,.03,MT.leg);lbox(T,-.03,.06,-.27,.03,.1,.27,MT.leg)}
function monitor(T,x,z,dev){const sw=.56,sh=.33;lbox(T,x-.1,.75,z-.08,x+.1,.765,z+.06,MT.leg);lbox(T,x-.02,.765,z-.04,x+.02,1.0,z-.02,MT.leg);
 lbox(T,x-sw/2-.012,1.0,z-.02,x+sw/2+.012,1.0+sh+.024,z+.005,MT.bezel,{front:MT.bezel});
 const r=GFX.alloc(512,304);lbox(T,x-sw/2,1.012,z+.005,x+sw/2,1.012+sh,z+.007,at({c:[1,1,1],r:.12},1.25),{front:at({c:[1,1,1],r:.12},1.25),back:false,top:false,bottom:false,left:false,right:false});fixUV(r);
 SCREENS[dev.id]={r,dev,kind:'monitor'};lbox(T,x-.22,.75,z+.18,x+.22,.765,z+.32,MT.black);lbox(T,x+.3,.75,z+.22,x+.36,.77,z+.3,MT.black)}
function tower(dev,x,z,f){const T=TF([x,0,z],f);const a=T.w(-.1,0,-.44),b=T.w(.1,.44,0);lbox(T,-.1,0,-.44,.1,.44,0,MT.dev,{});const R=reg(dev,T,a,b,{w:.2});
 lbox(T,-.09,.3,0,.09,.42,.003,MT.black);lbox(T,-.09,.02,0,.09,.06,.003,MT.grille);port(R,T,dev.ifs[0],.04,.12,'cu');R.leds.push({p:T.w(-.05,.36,.005),k:'pwr'});
 const p=plate(256,48,(g,w,h)=>{g.fillStyle='#0d0e10';g.fillRect(0,0,w,h);g.fillStyle='#e8ecf0';g.font=`700 22px ${FONT}`;g.textBaseline='middle';g.fillText(dev.name,10,h/2)});
 lbox(T,-.09,.2,.0,.09,.24,.004,at({c:[1,1,1]},.6),{front:at({c:[1,1,1]},.6)});fixUV(p);lbox(T,-.04,.14,0,.02,.155,.003,{...MT.devLight});R.label=()=>{};
 coll(a[0],a[2],b[0],b[2]);return R}
function plant(x,z,s=1){B.cyl(x,0,z,.2*s,.42*s,14,MT.pot);B.cyl(x,.4*s,z,.18*s,.02,14,MT.soil,'y');for(let i=0;i<9;i++){const a=i*2.4,r=.05+Math.random()*.12;B.sphere(x+Math.cos(a)*r*s,(.62+Math.random()*.55)*s,z+Math.sin(a)*r*s,(.13+Math.random()*.08)*s,i%2?MT.leaf:MT.leaf2,6,1.3)}coll(x-.2*s,z-.2*s,x+.2*s,z+.2*s)}
function lightPanel(x,z,cool){box(x-.6,2.985,z-.3,x+.6,3,z+.3,MT.frame);box(x-.57,2.975,z-.27,x+.57,2.985,z+.27,cool?MT.panelC:MT.panelW);
 GFX.L.pts.push({pos:[x,2.8,z],col:cool?[1.9,2.2,2.6]:[2.6,2.35,2.0],r:cool?6.5:7.5})}

/* ---------- build ---------- */
const FDIR={'+z':[0,1],'-z':[0,-1],'+x':[1,0],'-x':[-1,0]};
function person(o){const[x,z]=o.pos,D=FDIR[o.face],S=[-D[1],D[0]];const sk=MT[o.skin||'skin1'],sh=MT[o.shirt||'shirtB'],hr=MT[o.hair||'hair'],pt=MT.pants;
 const P=(f,s2,y)=>[x+D[0]*f+S[0]*s2,y,z+D[1]*f+S[1]*s2];const T=(a,b,r,m)=>B.tube([a,b],r,m,8);
 if(o.seated){for(const sd of[-.1,.1]){T(P(-.02,sd,.56),P(.42,sd,.56),.075,pt);T(P(.42,sd,.56),P(.46,sd,.08),.06,pt);B.box(...P(.42,sd-.05,0),...P(.6,sd+.05,.07),MT.shoe)}
  B.cyl(...P(-.06,0,.52),.17,.5,12,sh);for(const sd of[-.21,.21]){T(P(-.04,sd,.98),P(.2,sd*1.05,.8),.055,sh);T(P(.2,sd*1.05,.8),P(.46,sd*.6,.78),.045,sk)}
  B.cyl(...P(-.05,0,1.02),.05,.08,8,sk);B.sphere(...P(-.04,0,1.2),.11,sk,12);o.head=P(-.04,0,1.2)}
 else{for(const sd of[-.09,.09]){T(P(0,sd,.92),P(0,sd,.07),.07,pt);B.box(...P(-.05,sd-.05,0),...P(.14,sd+.05,.07),MT.shoe)}
  B.cyl(...P(0,0,.9),.18,.56,12,sh);for(const sd of[-.23,.23]){T(P(0,sd,1.42),P(.04,sd*1.08,1.12),.055,sh);T(P(.04,sd*1.08,1.12),P(.1,sd*1.02,.9),.045,sk)}
  B.cyl(...P(0,0,1.46),.05,.08,8,sk);B.sphere(...P(0,0,1.64),.11,sk,12);o.head=P(0,0,1.64);coll(x-.25,z-.25,x+.25,z+.25)}
 const h=o.head;if(o.scarf){B.sphere(h[0]-D[0]*.015,h[1]+.01,h[2]-D[1]*.015,.125,MT.scarf,12)}else B.sphere(h[0]-D[0]*.03,h[1]+.035,h[2]-D[1]*.03,.112,hr,12,.85);NPCS.push(o)}
function build(){GFX.atlasReset();NPCS=[];B=new GFX.Builder();DV={};PORTS=[];COLL=[];LEDS=[];DECOR=[];SCREENS={};GFX.L.pts=[];const D=n=>NL.dev(n);
 const X1=28,Z1=18;
 // floors
 box(9,-.05,0,X1,0,Z1,MT.floor,{py:true,px:false,nx:false,pz:false,nz:false,ny:false});box(0,-.05,0,9,0,10,MT.raised,{});box(0,-.05,10,9,0,Z1,MT.floor,{});
 box(11,0,11.8,22.5,.004,16.2,MT.carpet);box(13.2,0,1.3,17.4,.004,4.9,MT.rug);
 box(0,3,0,X1,3.05,Z1,MT.ceil);
 // outer walls
 box(-.15,0,-.15,X1+.15,3,0,MT.wall);box(-.15,0,0,0,3,Z1,MT.wall);
 // north wall feature panel in office
 box(9.2,0,0,X1,3,.04,MT.feature);
 // south wall with windows (z=Z1)
 const winWall=(axis)=>{if(axis==='z'){box(-.15,0,Z1,10,3,Z1+.15,MT.wall);box(10,0,Z1,X1+.15,.9,Z1+.15,MT.wall);box(10,2.6,Z1,X1+.15,3,Z1+.15,MT.wall);
   B.quad([X1,.9,Z1+.12],[10,.9,Z1+.12],[10,2.6,Z1+.12],[X1,2.6,Z1+.12],[0,0,-1],MT.win,[[0,0],[1,0],[1,1],[0,1]]);
   for(let x=10;x<=X1;x+=1.5)box(x-.03,.9,Z1-.03,x+.03,2.6,Z1+.1,MT.glassFrame);box(10,.88,Z1-.06,X1,.92,Z1+.1,MT.glassFrame);box(10,2.58,Z1-.03,X1,2.62,Z1+.1,MT.glassFrame)}
  else{box(X1,0,-.15,X1+.15,3,1.5,MT.wall);box(X1,0,16.5,X1+.15,3,Z1,MT.wall);box(X1,0,1.5,X1+.15,.9,16.5,MT.wall);box(X1,2.6,1.5,X1+.15,3,16.5,MT.wall);
   B.quad([X1-.03+.15,.9,1.5],[X1-.03+.15,.9,16.5],[X1-.03+.15,2.6,16.5],[X1-.03+.15,2.6,1.5],[-1,0,0],MT.win,[[.3,0],[1.3,0],[1.3,1],[.3,1]]);
   for(let z=1.5;z<=16.5;z+=1.5)box(X1-.1,.9,z-.03,X1+.03,2.6,z+.03,MT.glassFrame);box(X1-.1,.88,1.5,X1+.1,.92,16.5,MT.glassFrame);box(X1-.1,2.58,1.5,X1+.1,2.62,16.5,MT.glassFrame)}};
 winWall('z');winWall('x');
 coll(-1,-1,X1+1,0);coll(-1,-1,0,Z1+1);coll(-1,Z1,X1+1,Z1+1);coll(X1,-1,X1+1,Z1+1);
 // server room glass walls: x=9 (z 0..10, door 5..6.4) and z=10 (x 0..9, door 1..2.4)
 const glassWall=(x0,z0,x1,z1,gap)=>{const alongX=z0===z1;const L=alongX?x1-x0:z1-z0;
  const seg=(a,b)=>{if(b-a<.01)return;const p0=alongX?[x0+a,z0]:[x0,z0+a],p1=alongX?[x0+b,z0]:[x0,z0+b];
   box(Math.min(p0[0],p1[0])-.04,0,Math.min(p0[1],p1[1])-.04,Math.max(p0[0],p1[0])+.04,.08,Math.max(p0[1],p1[1])+.04,MT.glassFrame);
   box(Math.min(p0[0],p1[0])-.03,2.55,Math.min(p0[1],p1[1])-.03,Math.max(p0[0],p1[0])+.03,3,Math.max(p0[1],p1[1])+.03,MT.wall);
   box(Math.min(p0[0],p1[0])-.035,2.5,Math.min(p0[1],p1[1])-.035,Math.max(p0[0],p1[0])+.035,2.56,Math.max(p0[1],p1[1])+.035,MT.glassFrame);
   for(let t=a;t<=b+.001;t+=Math.min(1.2,(b-a)/Math.max(1,Math.round((b-a)/1.2)))){const q=alongX?[x0+t,z0]:[x0,z0+t];box(q[0]-.03,0,q[1]-.03,q[0]+.03,2.55,q[1]+.03,MT.glassFrame)}
   GLASS.push(alongX?[[x0+a,0,z0],[x0+b,0,z0],[x0+b,2.5,z0],[x0+a,2.5,z0]]:[[x0,0,z0+a],[x0,0,z0+b],[x0,2.5,z0+b],[x0,2.5,z0+a]]);
   const q0=alongX?[x0+a,z0-.06]:[x0-.06,z0+a],q1=alongX?[x0+b,z0+.06]:[x0+.06,z0+b];coll(q0[0],q0[1],q1[0],q1[1])};
  seg(0,gap[0]);seg(gap[1],L);
  const g0=alongX?[x0+gap[0],z0]:[x0,z0+gap[0]],g1=alongX?[x0+gap[1],z0]:[x0,z0+gap[1]];box(Math.min(g0[0],g1[0])-.04,2.2,Math.min(g0[1],g1[1])-.04,Math.max(g0[0],g1[0])+.04,2.56,Math.max(g0[1],g1[1])+.04,MT.glassFrame)};
 GLASS=[];glassWall(9,0,9,10,[5,6.4]);glassWall(0,10,9,10,[6.6,8.0]);
 // ceiling lights
 for(const x of[12,16.5,21,25.5])for(const z of[4,9,14])lightPanel(x,z,false);for(const x of[2.6,6.2])for(const z of[3,7.5])lightPanel(x,z,true);lightPanel(3,14,false);lightPanel(6.5,14,false);
 GFX.L.pts.push({pos:[3,1,2.6],col:[.15,.35,.9],r:3},{pos:[27,1.6,9],col:[.25,.3,.5],r:6},{pos:[18,1.6,17.3],col:[.25,.3,.5],r:6});
 // cable trays
 const trayX=(x0,x1,z)=>{box(x0,TRAY_Y-.04,z-.16,x1,TRAY_Y-.03,z+.16,MT.tray);box(x0,TRAY_Y-.04,z-.16,x1,TRAY_Y+.04,z-.15,MT.tray);box(x0,TRAY_Y-.04,z+.15,x1,TRAY_Y+.04,z+.16,MT.tray);for(let x=x0+.3;x<x1;x+=1.6){box(x-.008,TRAY_Y-.04,z-.17,x+.008,3,z-.155,MT.rod);box(x-.008,TRAY_Y-.04,z+.155,x+.008,3,z+.17,MT.rod)}};
 const trayZ=(z0,z1,x)=>{box(x-.16,TRAY_Y-.04,z0,x+.16,TRAY_Y-.03,z1,MT.tray);box(x-.16,TRAY_Y-.04,z0,x-.15,TRAY_Y+.04,z1,MT.tray);box(x+.15,TRAY_Y-.04,z0,x+.16,TRAY_Y+.04,z1,MT.tray);for(let z=z0+.3;z<z1;z+=1.6){box(x-.17,TRAY_Y-.04,z-.008,x-.155,3,z+.008,MT.rod);box(x+.155,TRAY_Y-.04,z-.008,x+.17,3,z+.008,MT.rod)}};
 trayX(.6,8.6,TRZ);trayZ(TRZ,9,8.6);trayX(8.6,27.4,9);
 /* ---- server room ---- */
 const rA=rack(2.0,.95+1.05,'+z'),rB=rack(2.7,2.0,'+z'),rC=rack(3.4,2.0,'+z'),rD=rack(4.1,2.0,'+z');
 // rack A: patch + network
 {const T=slot(rA,1.70);lbox(T,-.268,0,-.05,.268,U,0,MT.dev);for(let i=0;i<24;i++){const x=-.2+i*.0165+Math.floor(i/6)*.008;lbox(T,x-.007,U*.3,0,x+.007,U*.7,.002,MT.port)}}
 {const T=slot(rA,1.63);lbox(T,-.268,0,-.08,.268,U,0,MT.black);for(let i=0;i<10;i++)lbox(T,-.22+i*.05,U*.2,0,-.2+i*.05,U*.8,.01,MT.black)}
 buildSwitch(D('ASW1'),slot(rA,1.55));buildSwitch(D('ASW2'),slot(rA,1.45));buildCore(D('CORE'),slot(rA,1.30));buildFw(D('FW1'),slot(rA,1.12));buildRouter(D('R1'),slot(rA,.94));
 blank(slot(rA,.5),.4);{const T=slot(rA,.12);lbox(T,-.268,0,-.5,.268,U*3,0,MT.ups);lbox(T,-.1,U*1.2,0,.1,U*2.2,.004,MT.black);DECOR.push({p:T.w(.0,U*1.7,.006),c:[.3,1,.4],rate:0,ph:0,s:.004})}
 buildServer(D('SRV-DNS'),slot(rB,1.45));buildServer(D('SRV-WEB'),slot(rB,1.33));
 decorServer(slot(rB,1.12),U*2,'dark');decorServer(slot(rB,.9),U*3,'light');decorServer(slot(rB,.55),U*4,'dark');blank(slot(rB,.12),.38);
 decorServer(slot(rC,1.55),U*4,'dark');decorServer(slot(rC,1.2),U*4,'light');decorServer(slot(rC,.85),U*4,'dark');{const T=slot(rC,.12);lbox(T,-.268,0,-.5,.268,U*5,0,MT.ups);DECOR.push({p:T.w(0,U*3,.006),c:[.3,1,.4],rate:0,ph:0,s:.004})}
 blank(slot(rD,1.2),.7);decorServer(slot(rD,.8),U*5,'dark');blank(slot(rD,.12),.6);
 // ONT on west wall
 {const ont=D('ISP-ONT');const T=TF([0.02,1.3,3.4],'+x');lbox(T,-.12,0,-.02,.12,.18,.05,MT.white);const a=T.w(-.12,0,-.02),b=T.w(.12,.18,.05);const R=reg(ont,T,a,b,{w:.24});
  const p=plate(256,96,(g,w,h)=>{g.fillStyle='#f4f3ef';g.fillRect(0,0,w,h);g.fillStyle='#1c1e21';g.font=`700 22px ${FONT}`;g.fillText('ISP Fiber ONT',12,30);g.font=`500 15px ${FONT}`;g.fillStyle='#555';g.fillText('PON   LOS   LAN',12,60);g.fillText('Do not unplug',12,84)});
  lbox(T,-.11,.08,.05,.11,.17,.052,at({c:[1,1,1]},.0),{front:at({c:[1,1,1]},.0)});fixUV(p);
  const P=port(R,TF(T.w(0,0,.05),'+x'),ont.ifs[0],.07,.04,'cu');R.leds.push({p:T.w(-.08,.06,.053),k:'pwr'},{p:T.w(-.04,.06,.053),k:'pon'});
  B.cyl(.06,1.48,3.42,.018,1.55,8,MT.cableFi);B.cyl(.06,1.48,3.42,.03,.06,8,MT.white)}
 // CRAC unit + extinguisher + sign
 box(0,0,5.2,.9,2.1,7.2,MT.crac);box(.9,.2,5.4,.905,1.9,7.0,MT.grille);box(.905,1.55,5.9,.91,1.75,6.5,MT.black);DECOR.push({p:[.92,1.65,6.2],c:[.2,.8,1],rate:0,ph:0,s:.012});coll(0,5.2,.9,7.2);
 B.cyl(8.7,0,6.8,.08,.55,12,MT.red);B.cyl(8.7,.55,6.8,.03,.1,8,MT.black);
 {const p=plate(512,128,(g,w,h)=>{g.fillStyle='#16181b';g.fillRect(0,0,w,h);g.fillStyle='#fff';g.font=`800 56px ${FONT}`;g.textBaseline='middle';g.fillText('SERVER ROOM',28,h/2-4);g.fillStyle='#34c759';g.fillRect(28,h-22,120,6)});
  box(9.05,2.1,3.2,9.08,2.42,4.6,at({c:[1,1,1]},.35),{px:at({c:[1,1,1]},.35)});fixUV(p)}
 /* ---- workshop (x<9, z>10) ---- */
 {const T=desk(4,16.6,'-z',2.6,.9);lbox(T,-1.3,1.6,.35,1.3,2.4,.45,MT.wood);
  // whiteboard with live topology
  const r=GFX.alloc(1024,512);box(.02,1.0,11.5,.06,2.3,16.0,MT.white);B.quad([.07,1.05,15.95],[.07,1.05,11.55],[.07,2.25,11.55],[.07,2.25,15.95],[1,0,0],at({c:[1,1,1],r:.25},.35),[[r.x/GFX.AS,(r.y+r.h)/GFX.AS],[(r.x+r.w)/GFX.AS,(r.y+r.h)/GFX.AS],[(r.x+r.w)/GFX.AS,r.y/GFX.AS],[r.x/GFX.AS,r.y/GFX.AS]]);SCREENS.board={r,kind:'board'};
  box(.06,1.0,11.5,.16,1.03,16,MT.devLight);
  for(let i=0;i<4;i++){box(6+i*.7,0,17.4,6.65+i*.7,1.9,17.95,MT.devLight);box(6.3+i*.7,1.1,17.39,6.35+i*.7,1.25,17.4,MT.black)}coll(6,17.4,8.8,18);
  chair(4,15.8,'+z');plant(8.4,10.6,1)}
 // lab bench: devices added in free play sit here
 {desk(3.8,10.62,'+z',5.1,.72);const lab=NL.S.devs.filter(d=>d.bench!=null);
  for(const d of lab){const x=1.6+d.bench*.63,T=TF([x,.755,10.98],'+z');
   if(d.type==='router')buildRouter(d,T);else if(d.type==='switch')buildSwitch(d,T);else if(d.type==='l3switch')buildCore(d,T);else if(d.type==='firewall')buildFw(d,T);else if(d.type==='server')buildServer(d,T);
   else if(d.type==='laptop')laptop(d,x,.755,10.72);else{monitor(TF([x,0,10.6],'+z'),0,-.05,d);miniPc(d,x+.2,10.5)}}}
 /* ---- office ---- */
 // staff desks
 [['STAFF-PC1',13],['STAFF-PC2',16],['STAFF-PC3',19]].forEach(([n,x])=>{const T=desk(x,13.6,'+z');monitor(T,0,-.18,D(n));chair(x,14.55,'-z');tower(D(n),x+.95,14.0,'+z')});
 {const T=desk(21.8,13.6,'+z');monitor(T,0,-.18,D('SPARE-PC'));chair(21.8,14.55,'-z');tower(D('SPARE-PC'),22.75,14.0,'+z')}
 // reception counter (faces +z/south side is visitor side; staff side at z<3.4)
 {const T=TF([24.5,0,3.6],'-z');lbox(T,-1.2,0,-.35,1.2,1.08,.35,MT.wood);lbox(T,-1.25,1.08,-.4,1.25,1.12,.4,MT.desk);lbox(T,-1.2,.72,.35,1.2,.75,.9,MT.desk);
  const a=T.w(-1.25,0,-.4),b=T.w(1.25,0,.9);coll(a[0],a[2],b[0],b[2]);monitor(TF([24.5,0,3.6],'-z'),.3,.62,D('RECEPTION'));tower(D('RECEPTION'),25.95,2.55,'-x');chair(24.5,2.35,'+z');
  const p=plate(512,96,(g,w,h)=>{g.fillStyle='#2a1c12';g.fillRect(0,0,w,h);g.fillStyle='#f3e6d4';g.font=`700 44px ${FONT}`;g.textBaseline='middle';g.fillText('Reception',24,h/2)});
  lbox(T,-.6,.75,-.352,.6,.98,-.35,at({c:[1,1,1]},.15),{front:false,back:at({c:[1,1,1]},.15)});fixUV(p)}
 // lounge: sofa + coffee table + laptop
 {box(13.6,0,1.4,17,.42,2.2,MT.sofa);box(13.6,.42,1.4,17,.85,1.62,MT.sofa);box(13.6,.42,1.62,13.85,.6,2.2,MT.sofa);box(16.75,.42,1.62,17,.6,2.2,MT.sofa);coll(13.6,1.4,17,2.2);
  for(let i=0;i<3;i++)box(13.9+i*1.0,.42,1.65,14.85+i*1.0,.52,2.15,MT.sofa);
  const T=TF([15.3,0,3.5],'-z');lbox(T,-.6,.38,-.35,.6,.42,.35,MT.wood);for(const sx of[-1,1])for(const sz of[-1,1])lbox(T,sx*.55-.02,0,sz*.3-.02,sx*.55+.02,.38,sz*.3+.02,MT.leg);coll(14.7,3.15,15.9,3.85);
  laptop(D('LAPTOP'),15.3,.42,3.5)}
 // kiosk
 kiosk(D('GUEST-KIOSK'),19.4,2.2);
 // printer
 {box(23.6,0,14.2,24.6,.62,14.8,MT.devLight);coll(23.6,14.2,24.6,14.8);const T=TF([24.1,.62,14.8],'+z');lbox(T,-.24,0,-.42,.24,.34,0,MT.white);lbox(T,-.2,.3,-.3,.2,.36,-.05,MT.devLight);lbox(T,-.2,.08,0,.2,.12,.08,MT.devLight);
  const R=reg(D('PRINTER'),T,T.w(-.24,0,-.42),T.w(.24,.34,0),{w:.48});port(R,T,D('PRINTER').ifs[0],.17,.2,'cu');R.leds.push({p:T.w(-.15,.28,.003),k:'pwr'})}
 // people
 person({id:'sara',pos:[24.5,2.42],face:'+z',seated:true,skin:'skin1',shirt:'shirtB',scarf:true});person({id:'ayesha',pos:[16,14.62],face:'-z',seated:true,skin:'skin3',shirt:'shirtW',scarf:true});
 person({id:'nadia',pos:[4,15.72],face:'+z',seated:true,skin:'skin1',shirt:'suit',scarf:true});person({id:'imran',pos:[10.6,15.4],face:'+x',skin:'skin2',shirt:'shirtG'});
 // AP on ceiling
 {const ap=D('AP1');const x=16.5,z=6.2;B.cyl(x,2.94,z,.14,.045,24,MT.white);B.cyl(x,2.985,z,.05,.02,12,MT.devLight);const T=TF([x,2.94,z+.14],'+z');
  const R=reg(ap,T,[x-.14,2.94,z-.14],[x+.14,2.985,z+.14],{w:.28});port(R,T,ap.ifs[0],0,.022,'cu');R.ring=[x,2.935,z]}
 // ops wall screen on the office north wall
 {const r=GFX.alloc(768,432);box(18.4,1.1,.04,22.6,3.4-1.0,.09,MT.bezel);B.quad([18.5,1.16,.095],[22.5,1.16,.095],[22.5,2.34,.095],[18.5,2.34,.095],[0,0,1],at({c:[1,1,1],r:.1},1.15),r.uv);SCREENS.ops={r,kind:'ops'}}
 // brand sign
 {const p=plate(512,128,(g,w,h)=>{g.clearRect(0,0,w,h);g.fillStyle='#2b3a40';g.fillRect(0,0,w,h);g.fillStyle='#fff';g.font=`800 64px ${FONT}`;g.textBaseline='middle';g.fillText('moosa.tv',20,h/2);g.fillStyle='#34c759';g.beginPath();g.arc(w-40,h/2,12,0,7);g.fill()});
  box(11.2,1.6,.04,14.2,2.35,.06,at({c:[1,1,1]},.9),{pz:at({c:[1,1,1]},.9)});fixUV(p)}
 plant(9.7,.7,1.2);plant(27.3,.8,1.3);plant(27.3,17.2,1.1);plant(10,17.3,1);plant(22.8,12.7,.8);
 // columns
 for(const[x,z]of[[14.5,9],[22,9]]){box(x-.25,0,z-.25,x+.25,3,z+.25,MT.concrete);coll(x-.25,z-.25,x+.25,z+.25)}
 GFX.upload('static',B);GFX.upload('glass',(()=>{const g=new GFX.Builder();for(const q of GLASS)g.quad(q[0],q[1],q[2],q[3],[0,0,1],{c:[.6,.7,.75],r:.05,mt:0});return g})());
 GFX.atlasUpload();rebuildCables()}
let GLASS=[];const TRZ=2.35;

function miniPc(dev,x,z){const T=TF([x,.755,z],'+z');lbox(T,-.07,0,-.12,.07,.06,0,MT.dev);const R=reg(dev,T,T.w(-.07,0,-.12),T.w(.07,.06,0),{w:.14});
 port(R,T,dev.ifs[0],.03,.03,'cu');R.leds.push({p:T.w(-.045,.03,.003),k:'pwr'});R.label=()=>{};return R}
function laptop(dev,x,y,z){const T=TF([x,y,z],'+z');lbox(T,-.17,0,-.12,.17,.018,.12,MT.lap);lbox(T,-.15,.018,-.08,.15,.02,.06,MT.black);
 const R=reg(dev,T,T.w(-.17,0,-.12),T.w(.17,.25,.12),{w:.34});port(R,T,dev.ifs[0],-.05,.009,'cu','left');
 // lid tilted back
 const h=.22,a=1.85;const p0=T.w(-.165,.018,-.12),p1=T.w(.165,.018,-.12);const up=[0,Math.sin(a),0],back=v.scl(T.F,Math.cos(a));const d=v.add(up,back);const p2=v.add(p1,v.scl(d,h)),p3=v.add(p0,v.scl(d,h));
 const n=v.norm(v.cross(v.sub(p1,p0),v.sub(p3,p0)));B.quad(p0,p1,p2,p3,n,MT.lap);const off=v.scl(n,.002);const inset=(p,dx,dy)=>v.add(v.add(p,off),v.add(v.scl(v.norm(v.sub(p1,p0)),dx),v.scl(v.norm(d),dy)));
 const r=GFX.alloc(512,320);B.quad(inset(p0,.012,.012),inset(p1,-.012,.012),inset(p2,-.012,-.012),inset(p3,.012,-.012),n,at({c:[1,1,1],r:.15},1.2),r.uv);SCREENS[dev.id]={r,dev,kind:'laptop'};
 R.leds.push({p:T.w(.14,.02,.1),k:'wifi'})}
function kiosk(dev,x,z){const T=TF([x,0,z],'+z');lbox(T,-.25,0,-.2,.25,.05,.2,MT.kiosk);lbox(T,-.12,.05,-.1,.12,1.05,.1,MT.kiosk);lbox(T,-.3,1.0,-.12,.3,1.42,-.04,MT.bezel);
 const r=GFX.alloc(512,352);lbox(T,-.28,1.02,-.04,.28,1.40,-.035,at({c:[1,1,1],r:.12},1.25),{front:at({c:[1,1,1],r:.12},1.25)});fixUV(r);SCREENS[dev.id]={r,dev,kind:'monitor'};
 const R=reg(dev,T,T.w(-.3,0,-.2),T.w(.3,1.42,.2),{w:.24});port(R,T,dev.ifs[0],0,.25,'cu','right');R.leds.push({p:T.w(0,.06,.201),k:'pwr'});coll(x-.3,z-.2,x+.3,z+.2)}

/* ---------- cables ---------- */
function trayEntry(p){// returns point on tray network and a coordinate s along A(z=TRZ,x .6..8.6) -> B(x=8.6,z TRZ..9) -> C(z=9, x 8.6..27.4)
 if(p[0]<8.6&&p[2]<10){const x=Math.max(.6,Math.min(8.6,p[0]));return{q:[x,TRAY_Y,TRZ],s:x}}
 const x=Math.max(8.6,Math.min(27.4,p[0]));return{q:[x,TRAY_Y,9],s:8.6+(9-TRZ)+(x-8.6)}}
function trayPath(s0,s1,lane){const pts=[];const A=8.6,Bl=9-TRZ;const at=s=>s<=A?[s,TRAY_Y,TRZ]:s<=A+Bl?[8.6,TRAY_Y,TRZ+(s-A)]:[8.6+(s-A-Bl),TRAY_Y,9];
 const corners=[A,A+Bl];const lo=Math.min(s0,s1),hi=Math.max(s0,s1);const cs=corners.filter(c=>c>lo&&c<hi);if(s1<s0)cs.reverse();
 for(const c of cs)pts.push(at(c));return pts.map(p=>[p[0]+(lane.dx||0),p[1]+lane.dy,p[2]+(lane.dz||0)])}
function cablePath(a,b,idx){const lane={dy:(idx%4)*.012,dx:0,dz:0};const off=((idx*7)%11-5)*.022;
 const ends=[a,b].map(P=>{const out=v.add(P.p,v.scl(P.n,.05));return{P,out}});
 if(a.ifc.kind==='wifi'||b.ifc.kind==='wifi')return null;
 const ea=trayEntry(ends[0].out),eb=trayEntry(ends[1].out);
 const sh=(q,s)=>{const inC=s>8.6+(9-TRZ),inA=s<=8.6;return inA||inC?[q[0],q[1]+lane.dy,q[2]+off]:[q[0]+off,q[1]+lane.dy,q[2]]};
 const pts=[a.p,ends[0].out];const side=(e)=>{const c=DV[e.P.dev.id];if(!c||e.P.n[2]<.5||e.P.p[0]>5||e.P.p[2]>2.2||e.P.p[1]<.1)return null;const sx=c.c[0]+(e.P.p[0]>c.c[0]?.29:-.29);return[sx,e.out[1],e.out[2]+.03]};const drop=(o,q)=>{pts.push([o[0],Math.min(TRAY_Y-.15,Math.max(o[1]+.05,o[1])),o[2]]);pts.push([o[0],q[1],o[2]])};
 // a side: up then across to tray line
 const qa=sh(ea.q,ea.s),qb=sh(eb.q,eb.s);
 const sa=side(ends[0]),sb=side(ends[1]);if(sa){pts.push(sa);ends[0].out=sa}if(sb)ends[1].out=sb;
 pts.push([ends[0].out[0],qa[1],ends[0].out[2]]);pts.push(ea.s<=8.6||ea.s>8.6+(9-TRZ)?[ends[0].out[0],qa[1],qa[2]]:[qa[0],qa[1],ends[0].out[2]]);
 for(const p of trayPath(ea.s,eb.s,lane))pts.push(ea.s<=8&&eb.s<=8||false?p:[p[0]+(p[2]===9+lane.dz?0:0),p[1],p[2]]);
 pts.push(eb.s<=8.6||eb.s>8.6+(9-TRZ)?[ends[1].out[0],qb[1],qb[2]]:[qb[0],qb[1],ends[1].out[2]]);pts.push([ends[1].out[0],qb[1],ends[1].out[2]]);if(sb)pts.push(sb);pts.push(v.add(b.p,v.scl(b.n,.05)),b.p);
 return smooth(dedupe(pts))}
function dedupe(p){const o=[p[0]];for(let i=1;i<p.length;i++){const q=o[o.length-1];if(Math.hypot(p[i][0]-q[0],p[i][1]-q[1],p[i][2]-q[2])>.004)o.push(p[i])}return o}
function smooth(p){if(p.length<3)return p;const o=[p[0]];for(let i=1;i<p.length-1;i++){const a=p[i-1],b=p[i],c=p[i+1];const r=Math.min(.05,Math.hypot(...v.sub(b,a))/2,Math.hypot(...v.sub(c,b))/2);
  const d1=v.norm(v.sub(a,b)),d2=v.norm(v.sub(c,b));const s=v.add(b,v.scl(d1,r)),e=v.add(b,v.scl(d2,r));for(let k=0;k<=4;k++){const t=k/4;const q=v.add(v.add(v.scl(s,(1-t)*(1-t)),v.scl(b,2*t*(1-t))),v.scl(e,t*t));o.push(q)}}o.push(p[p.length-1]);return o}
function cum(p){const c=[0];for(let i=1;i<p.length;i++)c.push(c[i-1]+Math.hypot(...v.sub(p[i],p[i-1])));return c}
const portOf=ifc=>PORTS.find(P=>P.ifc===ifc);
function rebuildCables(){const b=new GFX.Builder();cablePaths=new Map();let i=0;
 for(const L of NL.S.links){const pa=portOf(L.a),pb=portOf(L.b);
  if(L.kind==='wifi'){const ap=DV[L.a.dev.id]||DV[L.b.dev.id];const lp=DV[(L.a.dev.type==='laptop'?L.a:L.b).dev.id];if(!ap||!lp)continue;
   const s=ap.ring||ap.c,e=v.add(lp.c,[0,.12,0]);const m=v.add(v.scl(v.add(s,e),.5),[0,.4,0]);const pts=[];for(let k=0;k<=24;k++){const t=k/24;pts.push(v.add(v.add(v.scl(s,(1-t)*(1-t)),v.scl(m,2*t*(1-t))),v.scl(e,t*t)))}
   const ord=L.a.dev.type==='ap'?pts:pts.slice().reverse();cablePaths.set(L,{pts:ord,c:cum(ord),wifi:true});continue}
  if(!pa||!pb)continue;const pts=cablePath(pa,pb,i++);if(!pts)continue;
  const m=L.kind==='fiber'?MT.cableFi:L.kind==='xo'?MT.cableXo:MT.cableCu;b.tube(pts,L.kind==='fiber'?.0042:.0052,m,6);
  for(const P of[pa,pb]){const bt=v.add(P.p,v.scl(P.n,.012));b.box(bt[0]-.0075,bt[1]-.0065,bt[2]-.0075,bt[0]+.0075,bt[1]+.0065,bt[2]+.0075,L.kind==='fiber'?MT.cableFi:MT.boot)}
  cablePaths.set(L,{pts,c:cum(pts)})}
 GFX.upload('cables',b)}
function pathAt(L,t){const cp=cablePaths.get(L);if(!cp)return null;const tot=cp.c[cp.c.length-1];const d=t*tot;let i=1;while(i<cp.c.length-1&&cp.c[i]<d)i++;const k=(d-cp.c[i-1])/Math.max(1e-6,cp.c[i]-cp.c[i-1]);return v.add(cp.pts[i-1],v.scl(v.sub(cp.pts[i],cp.pts[i-1]),Math.min(1,Math.max(0,k))))}

/* ---------- held cable (dynamic mesh) ---------- */
function held(cam,tool,start){const b=new GFX.Builder();if(tool!=='cu'&&tool!=='fiber'&&tool!=='xo'&&tool!=='console'){GFX.upload('dyn',b);return}
 const f=cam.fwd,r=v.norm(v.cross(f,[0,1,0])),u=v.cross(r,f);const hand=v.add(v.add(v.add(cam.pos,v.scl(f,.42)),v.scl(r,.17)),v.scl(u,-.2));
 const m=tool==='fiber'?MT.cableFiH:tool==='xo'?MT.cableXo:tool==='console'?MT.cableCon:MT.cableHeld;
 b.box(hand[0]-.008,hand[1]-.008,hand[2]-.008,hand[0]+.008,hand[1]+.008,hand[2]+.008,tool==='fiber'?MT.cableFi:MT.boot);
 if(start){const s=v.add(start.p,v.scl(start.n,.012));const pts=[];const L=Math.hypot(...v.sub(hand,s));const sag=Math.min(.6,L*.25);
  for(let k=0;k<=28;k++){const t=k/28;const p=v.add(v.scl(s,1-t),v.scl(hand,t));p[1]-=Math.sin(Math.PI*t)*sag;pts.push(p)}b.tube(pts,tool==='fiber'?.0042:.0052,m,6)}
 else{const tail=v.add(hand,v.add(v.scl(u,-.25),v.scl(f,-.05)));b.tube([hand,v.add(hand,v.scl(u,-.06)),tail],.0052,m,6)}
 GFX.upload('dyn',b)}

/* ---------- glows (LEDs, packets) ---------- */
const act=new Map();
function glows(t,now){const G=[];const S=NL.S;
 for(const vv of S.vis){const L=vv.link;const k=(now-vv.t0)/(vv.t1-vv.t0);if(k<0||k>1)continue;for(const e of[L.a,L.b])act.set(e,t)}
 for(const id in DV){const R=DV[id],d=R.dev;
  for(const P of R.ports){const f=P.ifc;if(f.kind==='wifi')continue;const up=NL.linkUp(f);if(!f.link)continue;
   let c=!f.admin?[.9,.45,.05]:up?[.15,1,.3]:[.9,.45,.05];let a=1;const last=act.get(f);if(up&&last&&t-last<.25)a=(Math.floor(t*22)%2)?.15:1.2;
   if(f.sw&&f.sw.mode==='access'&&!d.vlans.has(f.sw.vlan)&&up)c=[.95,.6,.1];G.push([P.led[0],P.led[1],P.led[2],c[0],c[1],c[2],a,.0042])}
  for(const l of R.leds){let c=[.2,1,.35],a=1,s=.0045;if(l.k==='fw')c=d.fw&&d.fw.on?[1,.25,.15]:[.3,.3,.3];if(l.k==='pon')c=[.2,1,.35];
   if(l.k==='wifi'){const w=d.ifs.find(f=>f.kind==='wifi');c=w&&w.link?[.3,.7,1]:[.4,.4,.45]}G.push([l.p[0],l.p[1],l.p[2],c[0],c[1],c[2],a,s])}
  if(R.ring){const on=d.wifi.on&&d.wifi.ssid;const c=on?[.3,.75,1]:[.7,.6,.2];for(let i=0;i<16;i++){const q=i/16*Math.PI*2;G.push([R.ring[0]+Math.cos(q)*.1,R.ring[1],R.ring[2]+Math.sin(q)*.1,c[0],c[1],c[2],on?.5+.3*Math.sin(t*2+i):.25,.012])}}}
 for(const L of DECOR){const a=L.rate?((Math.sin(t*L.rate+L.ph)>.2)?1:.08)*((Math.sin(t*L.rate*.37+L.ph*2)>-.6)?1:.1):1;G.push([L.p[0],L.p[1],L.p[2],L.c[0],L.c[1],L.c[2],a,L.s])}
 const PC={arp:[1,.75,.15],icmp:[.2,.9,1],dhcp:[.75,.4,1],dns:[.3,.55,1],http:[.25,1,.45],ip:[.9,.9,.9],eth:[.8,.8,.8]};
 for(const vv of S.vis){const k=(now-vv.t0)/(vv.t1-vv.t0);if(k<0||k>1)continue;const tt=vv.from===0?k:1-k;const c=PC[vv.p]||[1,1,1];
  for(let j=0;j<5;j++){const q=vv.from===0?tt-j*.012:tt+j*.012;if(q<0||q>1)continue;const p=pathAt(vv.link,q);if(!p)continue;G.push([p[0],p[1],p[2],c[0],c[1],c[2],j?.45/(j+1):1.2,j?.018:.03])}}
 return G}

/* ---------- picking ---------- */
function rayBox(o,d,b){let t0=0,t1=1e9;for(let i=0;i<3;i++){const inv=1/(d[i]||1e-9);let a=(b[0][i]-o[i])*inv,c=(b[1][i]-o[i])*inv;if(a>c)[a,c]=[c,a];t0=Math.max(t0,a);t1=Math.min(t1,c);if(t1<t0)return null}return t0}
function pick(o,d){let best=null;for(const P of PORTS){const t=rayBox(o,d,P.box);if(t!==null&&t<3.2&&(!best||t<best.t))best={t,port:P,dev:P.dev}}
 let bd=null;for(const id in DV){const R=DV[id];const e=.01;const t=rayBox(o,d,[[R.box[0][0]-e,R.box[0][1]-e,R.box[0][2]-e],[R.box[1][0]+e,R.box[1][1]+e,R.box[1][2]+e]]);if(t!==null&&t<4.5&&(!bd||t<bd.t))bd={t,dev:R.dev}}
 if(best&&(!bd||best.t<=bd.t+.03))return best;return bd}
function collide(p,r){for(const c of COLL){const x=Math.max(c[0],Math.min(p[0],c[2])),z=Math.max(c[1],Math.min(p[2],c[3]));const dx=p[0]-x,dz=p[2]-z;const d=Math.hypot(dx,dz);
 if(d<r){if(d>1e-5){p[0]=x+dx/d*r;p[2]=z+dz/d*r}else{const L=[p[0]-c[0],c[2]-p[0],p[2]-c[1],c[3]-p[2]];const m=Math.min(...L);if(m===L[0])p[0]=c[0]-r;else if(m===L[1])p[0]=c[2]+r;else if(m===L[2])p[2]=c[1]-r;else p[2]=c[3]+r}}}return p}
return{NPCS:()=>NPCS,build,rebuildCables,glows,pick,collide,held,DV:()=>DV,PORTS:()=>PORTS,SCREENS:()=>SCREENS,portOf,pathAt,cablePaths:()=>cablePaths,MT}})();
