/* ===== NetLab network engine: L2 switching, VLANs, ARP, IPv4 routing, DHCP (+relay), DNS, HTTP, NAT/PAT, ACLs, firewall, Wi-Fi ===== */
const NL=(()=>{
const BC='ff:ff:ff:ff:ff:ff';
const ip2n=s=>{if(typeof s==='number')return s>>>0;const p=String(s).trim().split('.');if(p.length!==4)return null;let n=0;for(const x of p){if(!/^\d{1,3}$/.test(x)||+x>255)return null;n=n*256+ +x}return n>>>0};
const n2ip=n=>[n>>>24,(n>>>16)&255,(n>>>8)&255,n&255].join('.');
const len2mask=l=>l<=0?0:(0xffffffff<<(32-l))>>>0;
const mask2len=m=>{let l=0;m>>>=0;while(m&0x80000000){l++;m=(m<<1)>>>0}return l};
const validMask=m=>m===len2mask(mask2len(m));
const net=(ip,m)=>(ip&m)>>>0;
const same=(a,b,m)=>net(a,m)===net(b,m);
const isPrivate=ip=>(ip>>>24)===10||(ip>>>20)===(172<<4|1)||(ip>>>16)===(192<<8|168);
let macSeq=0x1a2b00;
const macAtLeast=n=>{if(n>macSeq)macSeq=n};const mkMac=()=>{macSeq+=7;const h=('000000'+macSeq.toString(16)).slice(-6);return '00:1e:'+h.slice(0,2)+':'+h.slice(2,4)+':'+h.slice(4)+':'+((macSeq*13)&255).toString(16).padStart(2,'0')};
const clone=o=>typeof structuredClone==="function"?structuredClone(o):JSON.parse(JSON.stringify(o));

const S={devs:[],links:[],ev:[],vis:[],log:[],cap:[],now:0,hop:.38,speed:1,flags:{},waiters:new Map(),seq:1,listeners:[],threat:{on:false,actors:[],ev:[],dnslog:false}};
const emit=(type,data)=>{if(type==='links'||type==='cfg'||type==='reset')S.stpDirty=true;for(const f of S.listeners)try{f(type,data)}catch(e){console.warn(e)}};

/* ---------- models ---------- */
const MODELS={
 router:{model:'R-4400 Router',ifs:()=>[['Gi0/0','cu'],['Gi0/1','cu'],['Gi0/2','cu']]},
 l3switch:{model:'C-24G Core Switch (L3)',ifs:()=>{const a=[];for(let i=1;i<=20;i++)a.push(['Gi1/0/'+i,'cu']);for(let i=21;i<=24;i++)a.push(['Gi1/0/'+i,'fiber']);return a}},
 switch:{model:'S-24P Access Switch',ifs:()=>{const a=[];for(let i=1;i<=24;i++)a.push(['Fa0/'+i,'cu']);a.push(['Gi0/1','cu'],['Gi0/2','fiber']);return a}},
 firewall:{model:'FW-200 Firewall',ifs:()=>[['outside','cu'],['inside','cu']]},
 ap:{model:'AP-6 Wi-Fi Access Point',ifs:()=>[['eth0','cu']]},
 pc:{model:'Desktop PC',ifs:()=>[['eth0','cu']]},
 laptop:{model:'Laptop',ifs:()=>[['eth0','cu'],['wlan0','wifi']]},
 server:{model:'SR-1U Server',ifs:()=>[['eth0','cu']]},
 printer:{model:'Laser Printer',ifs:()=>[['eth0','cu']]},
 isp:{model:'ISP Fiber Terminal (ONT)',ifs:()=>[['LAN','cu']]},
};
const isSwitchT=t=>t==='switch'||t==='l3switch'||t==='ap';
const isHostT=t=>t==='pc'||t==='laptop'||t==='server'||t==='printer';

function mkIf(dev,name,kind){const f={dev,name,kind,mac:mkMac(),ip:0,mask:0,admin:true,link:null,desc:'',tx:0,rx:0,
 sw:isSwitchT(dev.type)&&kind!=='wifi'?{mode:'access',vlan:1,allowed:null,native:1}:null,
 helper:0,nat:null,aclIn:null,aclOut:null,dhcpc:false,err:false,
 ps:isSwitchT(dev.type)&&dev.type!=='ap'&&kind!=='wifi'?{on:false,max:1,sticky:false,viol:'shutdown',macs:[],count:0,last:''}:null};
 if(dev.type==='router'||dev.type==='switch'||dev.type==='l3switch')f.admin=dev.type!=='router';
 return f}
function mkDev(type,name,o={}){const M=MODELS[type];const d={id:o.id||name,type,name,model:M.model,ifs:[],arp:new Map(),mact:new Map(),routes:[],vlans:new Map([[1,'default']]),svis:new Map(),
 pools:[],excl:[],acls:{},logging:{hosts:[],trap:6,sent:0},ntp:{servers:[],synced:false,stratum:16,ref:0,last:-99},snmp:{comms:{},loc:'',contact:''},snoop:{on:false,vlans:[],binds:new Map(),drops:0},dai:{vlans:[],drops:0},nd:new Map(),pend6:[],r6:[],v6route:false,gw6:null,nat:{over:false,list:null,ifc:null,statics:[],table:new Map(),port:20000},ipRouting:type==='router'||type==='l3switch'||type==='isp',
 gw:0,dns:0,dhcp:false,pending:[],svc:{},fw:null,wifi:null,saved:true,pos:o.pos||null,label:o.label||'',sess:null,
 domain:'',rsa:false,users:{},enSecret:'',vty:{login:null,transport:'all',pass:''},ospf:null,nbrs:[],subs:new Map(),stp:{on:true,prio:32768,mode:'pvst'},bmac:''};
 for(const[n,k]of M.ifs())d.ifs.push(mkIf(d,n,k));
 if(type==='firewall')d.fw={on:true,def:'allow',rules:[]};
 if(type==='ap')d.wifi={ssid:'',pass:'',on:true,clients:[]};
 if(type==='laptop')d.wcfg={ssid:'',pass:'',state:'off'};
 if(type==='isp'){const L=d.ifs[0];L.ip=ip2n('203.0.113.1');L.mask=len2mask(30)}
 S.devs.push(d);return d}
const dev=id=>S.devs.find(d=>d.id===id||d.name===id);
function ifByName(d,s){if(!s)return null;const n=normIf(s);return d.ifs.find(f=>f.name.toLowerCase()===n)||null}
function normIf(s){s=String(s).trim().toLowerCase().replace(/\s+/g,'');
 const m=s.match(/^([a-z]+)([\d\/.]+)$/);if(!m)return s;let[,p,num]=m;
 const map=[['gigabitethernet','gi'],['fastethernet','fa'],['tengigabitethernet','te'],['vlan','vlan'],['ethernet','eth']];
 for(const[full,ab]of map)if(full.startsWith(p)&&p.length>=1&&(p[0]===full[0])){if(full==='fastethernet'&&p[0]!=='f')continue;return ab+num}
 return p+num}

/* ---------- router subinterfaces (router-on-a-stick) ---------- */
function sub(parent,num,create){const d=parent.dev;const name=parent.name+'.'+num;let x=d.subs.get(name);
 if(!x&&create&&d.type==='router'){x={dev:d,name,kind:'sub',isSub:true,parent,vlan:0,mac:parent.mac,ip:0,mask:0,admin:true,link:null,tx:0,rx:0,helper:0,nat:null,aclIn:null,aclOut:null,desc:''};d.subs.set(name,x)}return x||null}
/* ---------- svi ---------- */
function svi(d,v,create){let s=d.svis.get(v);if(!s&&create){s={dev:d,name:'Vlan'+v,kind:'svi',isSvi:true,vlan:v,mac:mkMac(),ip:0,mask:0,admin:d.type!=='l3switch'?true:true,link:null,tx:0,rx:0,helper:0,nat:null,aclIn:null,aclOut:null,desc:''};d.svis.set(v,s)}return s}
const l3ifs=d=>{const a=[];for(const f of d.ifs)if(!f.sw&&f.kind!=='wifi'||f.kind==='wifi'&&!isSwitchT(d.type))a.push(f);for(const s of d.svis.values())a.push(s);if(d.subs)for(const s of d.subs.values())a.push(s);return a};
function ifUp(f){if(!f.admin)return false;if(f.isSub)return !!f.vlan&&linkUp(f.parent);if(f.isSvi){const d=f.dev;if(!d.vlans.has(f.vlan))return false;return d.ifs.some(p=>p.sw&&linkUp(p)&&carries(p,f.vlan))}return linkUp(f)}
function linkUp(f){if(!f.link||!f.admin||f.err||f.link.bad)return false;const o=peer(f);return !!o&&o.admin&&!o.err}
const peer=f=>f.link?(f.link.a===f?f.link.b:f.link.a):null;
const carries=(p,v)=>p.sw.mode==='access'?p.sw.vlan===v:(!p.sw.allowed||p.sw.allowed.includes(v));

/* ---------- links ---------- */
function connect(a,b,kind){
 if(!a||!b)return 'Pick two ports.';
 if(a===b||a.dev===b.dev)return 'Both ends are on the same device.';
 if(a.link||b.link)return (a.link?a:b).dev.name+' '+(a.link?a:b).name+' is already in use.';
 const pk=kind==='xo'?'cu':kind;
 if(kind!=='wifi'){if(a.kind!==pk||b.kind!==pk){const bad=a.kind!==pk?a:b;return kind==='fiber'?`A fiber cable needs an SFP port. ${bad.dev.name} ${bad.name} is an RJ45 copper port.`:`A Cat6 cable needs an RJ45 port. ${bad.dev.name} ${bad.name} is an SFP fiber port.`}}
 const L={a,b,kind,id:'L'+(S.seq++)};L.bad=cableBad(a,b,kind);a.link=L;b.link=L;S.links.push(L);
 if(L.bad)log(a.dev,a,'drop',`No link: ${a.dev.name} ${a.name} ⇄ ${b.dev.name} ${b.name}. ${L.bad}`,null,true);
 else log(a.dev,a,'link',`Link up: ${a.dev.name} ${a.name} ⇄ ${b.dev.name} ${b.name}`);
 stpRun();onLinkChange(a);onLinkChange(b);emit('links');return null}
/* Copper wiring: a straight-through cable joins unlike devices (PC to switch), a crossover joins like devices (switch to switch, PC to PC, PC to router).
   Gigabit ports have auto-MDIX and accept either cable; Fast Ethernet ports and host NICs here do not. */
const mdix=f=>f.dev.type==='switch'||f.dev.type==='l3switch';
const autoMdix=f=>/^Gi/i.test(f.name)||f.dev.type==='firewall'||f.dev.type==='isp';
function cableBad(a,b,kind){if(kind!=='cu'&&kind!=='xo')return '';if(autoMdix(a)||autoMdix(b))return '';
 const like=mdix(a)===mdix(b);if(kind==='cu'&&like)return `Both ends are ${mdix(a)?'switches':'end devices'} and neither port has auto-MDIX: use a crossover cable.`;
 if(kind==='xo'&&!like)return 'A crossover cable swaps the transmit and receive pairs, so a PC-to-switch link stays dark: use a straight-through cable.';return ''}
const wiringNote=f=>f.link&&f.link.bad||'';
function disconnect(f){const L=f&&f.link;if(!L)return;L.a.link=null;L.b.link=null;S.links=S.links.filter(x=>x!==L);
 for(const x of[L.a,L.b]){flushMac(x);if(x.ps)x.ps.macs=x.ps.macs.filter(m=>m.sticky||m.static);log(x.dev,x,'link',`Link down: ${x.dev.name} ${x.name}`);
  if(x.kind==='wifi'&&x.dev.type==='ap'){x.dev.ifs=x.dev.ifs.filter(i=>i!==x)}}
 stpRun();emit('links')}
function flushMac(f){const d=f.dev;for(const[k,v]of d.mact)if(v.ifc===f)d.mact.delete(k)}
function onLinkChange(f){const d=f.dev;if(isHostT(d.type)&&d.dhcp&&(f.name==='eth0'||f.name==='wlan0')&&linkUp(f))later(1.2,()=>dhcpStart(d,f));
 if(d.type==='router'&&f.dhcpc&&linkUp(f))later(1.2,()=>dhcpStart(d,f));
 if(isHostT(d.type)&&linkUp(f))later(.8,()=>sendRS(d,f));
 if((d.type==='router'||isSwitchT(d.type))&&d.type!=='ap'&&f.kind!=='wifi'&&f.admin)log(d,f,'link',`%LINK-3-UPDOWN: Interface ${f.name}, changed state to ${linkUp(f)?'up':'down'}`,null,!linkUp(f))}

/* ---------- events/time ---------- */
function later(dt,fn){const t=S.now+dt;let i=S.ev.length;while(i>0&&S.ev[i-1].t>t)i--;S.ev.splice(i,0,{t,fn})}
function tick(dt){const end=S.now+dt*S.speed;while(S.ev.length&&S.ev[0].t<=end){const e=S.ev.shift();S.now=Math.max(S.now,e.t);try{e.fn()}catch(err){console.warn('sim',err)}}S.now=end;
 if(S.stpDirty)stpRun();
 for(const[k,w]of S.waiters)if(w.dl<=S.now){S.waiters.delete(k);w.res(null)}
 for(const d of S.devs)if(d.pending.length)d.pending=d.pending.filter(p=>{if(p.dl<S.now){log(d,p.ifc,'drop',`ARP for ${n2ip(p.nh)} timed out, packet dropped`,p.pkt,true);return false}return true});
 const keep=[];for(const v of S.vis)if(v.t1>S.now-.05)keep.push(v);S.vis=keep;
 if(Math.floor(S.now/2)!==Math.floor((S.now-dt*S.speed)/2))ospfWatch();
 if(Math.floor(S.now)!==Math.floor(S.now-dt*S.speed)){hsrpWatch();v6Watch();ntpWatch();beaconTick()}
 if(Math.floor(S.now*4)!==Math.floor((S.now-dt*S.speed)*4))threatTick()
 for(const d of S.devs)if(d.pend6.length)d.pend6=d.pend6.filter(q=>{if(q.dl<S.now){log(d,q.ifc,'drop',`Neighbor discovery for ${fmt6(q.nh)} failed, packet dropped`,{ip6:q.pkt},true);return false}return true})}

/* ---------- logging ---------- */
function summary(fr){if(fr.ip6)return sum6(fr.ip6);if(fr.arp)return fr.arp.op==='req'?`ARP who has ${n2ip(fr.arp.tpa)}? tell ${n2ip(fr.arp.spa)}`:`ARP ${n2ip(fr.arp.spa)} is at ${fr.arp.sha}`;
 const p=fr.ip||fr;if(!p||p.src===undefined)return 'frame';const s=n2ip(p.src),t=n2ip(p.dst);
 if(p.icmp){const ty={0:'Echo reply',8:'Echo request',11:'Time exceeded',3:'Unreachable'}[p.icmp.type];return `ICMP ${ty} ${s} → ${t}`}
 if(p.dhcp)return `DHCP ${p.dhcp.op.toUpperCase()} ${p.dhcp.yiaddr?n2ip(p.dhcp.yiaddr):''}`.trim();
 if(p.dns)return p.dns.qr?`DNS answer ${p.dns.q} = ${p.dns.a?n2ip(p.dns.a):'not found'}`:`DNS query ${p.dns.q} → ${t}`;
 if(p.http)return p.http.status?`HTTP ${p.http.status} ${s} → ${t}`:`HTTP GET http://${p.http.host}${p.http.path||'/'} → ${t}`;
 if(p.vty)return p.vty.ans?`${p.vty.kind.toUpperCase()} ${p.vty.ok?'accept':'refused'} ${s} → ${t}`:`${p.vty.kind.toUpperCase()} connect ${s} → ${t}:${p.dport}`;
 if(p.rst)return `TCP RST ${s} → ${t}`;
 if(p.scan)return `TCP SYN ${s} → ${t}:${p.dport} (port scan)`;
 if(p.syslog)return `Syslog ${p.syslog.dev} → ${t}: ${p.syslog.text.slice(0,60)}`;
 if(p.ntp)return p.ntp.ans?`NTP reply ${s} → ${t} (stratum ${p.ntp.stratum})`:`NTP request ${s} → ${t}`;
 if(p.snmp)return p.snmp.ans?`SNMP response ${s} → ${t}`:`SNMP ${p.snmp.op==='set'?'set':'get'} ${s} → ${t} community "${p.snmp.comm}" (plain text)`;
 return `IP ${s} → ${t}`}
function proto(fr){if(fr.ip6)return /^(ns|na|rs|ra)$/.test(fr.ip6.icmp6.type)?'arp':'icmp';if(fr.arp)return 'arp';const p=fr.ip;if(!p)return 'eth';if(p.icmp)return 'icmp';if(p.dhcp)return 'dhcp';if(p.dns)return 'dns';if(p.http)return 'http';if(p.atk)return 'atk';if(p.vty)return 'ssh';if(p.syslog||p.ntp||p.snmp)return 'udp';return 'ip'}
function log(d,f,kind,text,fr,drop){S.log.push({t:S.now,dev:d.name,ifc:f?f.name:'',kind,text,fr:fr?clone(fr):null,drop:!!drop});if(S.log.length>400)S.log.splice(0,S.log.length-400);
 if(d&&d.logging&&d.logging.hosts.length&&text[0]==='%')sysFwd(d,text);emit('log')}
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
function clockOf(d){const base=d.ntp&&d.ntp.synced?Date.UTC(2026,11,13,8,0,0):Date.UTC(1993,2,1,0,0,0);return new Date(base+Math.round(S.now*1000))}
function clockStr(d,full){const t=clockOf(d),z=(n,w=2)=>String(n).padStart(w,'0');const s=`${MON[t.getUTCMonth()]} ${String(t.getUTCDate()).padStart(2,' ')} ${z(t.getUTCHours())}:${z(t.getUTCMinutes())}:${z(t.getUTCSeconds())}.${z(t.getUTCMilliseconds(),3)}`;
 return (d.ntp&&d.ntp.synced?'':'*')+s+(full?` UTC ${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][t.getUTCDay()]} ${MON[t.getUTCMonth()]} ${t.getUTCDate()} ${t.getUTCFullYear()}`:'')}
const sevOf=t=>{const m=String(t).match(/^%[A-Z0-9_]+-(\d)-/);return m?+m[1]:6};
function sysFwd(d,text){const sev=sevOf(text);if(sev>d.logging.trap)return;const ts=clockStr(d),synced=d.ntp.synced;
 for(const h of d.logging.hosts)later(0,()=>{const src=srcFor(d,h);if(!src)return;d.logging.sent++;ipOut(d,{src,dst:h,ttl:64,sport:514,dport:514,syslog:{dev:d.name,sev,text,ts,synced}})})}
function ntpWatch(){for(const d of S.devs){const N=d.ntp;if(!N||!N.servers.length){if(N&&N.synced){N.synced=false;N.stratum=16}continue}
 if(N.synced&&!N.servers.includes(N.ref)){N.synced=false;N.stratum=16}
 if(S.now-N.last<(N.synced?30:4))continue;N.last=S.now;const sv=N.servers[0];const src=srcFor(d,sv);if(!src)continue;
 ipOut(d,{src,dst:sv,ttl:64,sport:123,dport:123,ntp:{id:S.seq++}})}}
function ntpAns(d,p){const N=d.ntp;if(!N||!N.servers.includes(p.src))return;const was=N.synced;N.synced=true;N.ref=p.src;N.stratum=(p.ntp.stratum||2)+1;
 if(!was){S.flags['ntp:'+d.name]=true;log(d,null,'link',`%NTP-5-PEERSYNC: NTP synced to peer ${n2ip(p.src)}, clock is now ${clockStr(d)}`);emit('cfg',d)}}
function snmpAgent(d,p){const q=p.snmp,c=d.snmp.comms[q.comm];
 if(!c||c.acl&&!aclOk(d,c.acl,p)){log(d,null,'drop',`%SNMP-3-AUTHFAIL: Authentication failure for SNMP req from host ${n2ip(p.src)}`,null,true);return}
 let ok=true;if(q.op==='set'){if(c.mode!=='rw')ok=false;else if(q.oid==='sysLocation'){d.snmp.loc=q.val;S.flags['snmpset:'+d.name]=true;log(d,null,'drop',`%SNMP-5-SET: sysLocation changed to "${q.val}" by ${n2ip(p.src)} (community ${q.comm})`,null,true);emit('cfg',d)}else if(q.oid==='sysContact'){d.snmp.contact=q.val}else ok=false}
 const ifs=d.ifs.filter(f=>f.kind!=='wifi').map(f=>({n:f.name,up:ifUp(f)||linkUp(f)}));
 ipOut(d,{src:p.dst,dst:p.src,ttl:64,sport:161,dport:p.sport,snmp:{id:q.id,ans:1,ok,err:ok?'':(c.mode!=='rw'?'noAccess':'notWritable'),data:{descr:`NetLab OS Software, ${d.model}`,name:d.name,loc:d.snmp.loc,contact:d.snmp.contact,up:Math.round(S.now*100),ifs}}})}
async function snmpReq(d,ip,comm,op,oid,val){const id=S.seq++;const src=srcFor(d,ip);if(!src)return{err:'noroute'};
 ipOut(d,{src,dst:ip,ttl:64,sport:30000+(id%9000),dport:161,snmp:{id,comm,op,oid,val}});const a=await wait('snmp'+id,1+60*S.hop);if(!a)return{err:'timeout'};return a}

/* ---------- transmit ---------- */
function xmit(f,fr){
 if(!linkUp(f))return false;const o=peer(f);fr=clone(fr);fr.hops=(fr.hops||0)+1;
 if(fr.hops>48){log(f.dev,f,'drop','Frame looped more than 48 hops (switching loop?) and was dropped',fr,true);return false}
 f.tx++;const d=S.hop*(f.link.kind==='fiber'?.7:f.link.kind==='wifi'?1.3:1);
 S.vis.push({link:f.link,from:f.link.a===f?0:1,t0:S.now,t1:S.now+d,p:proto(fr),txt:summary(fr)});
 if(!S.capOff){S.cap.push({id:S.seq++,t:S.now,a:f.dev.name,ai:f.name,b:o.dev.name,bi:o.name,p:proto(fr),txt:summary(fr),fr:clone(fr)});if(S.cap.length>500)S.cap.splice(0,S.cap.length-500)}
 later(d,()=>{if(!o.link||o.link!==f.link)return;o.rx++;rx(o.dev,o,fr)});return true}

function rx(d,f,fr){
 if(d.type==='firewall')return fwRx(d,f,fr);
 if(f.sw||(d.type==='ap'))return l2rx(d,f,fr);
 if(fr.vlan!==undefined){const x=[...d.subs.values()].find(s=>s.parent===f&&s.vlan===fr.vlan&&s.admin);if(!x){log(d,f,'drop',`${d.name} ${f.name}: tagged VLAN ${fr.vlan} frame but no subinterface uses "encapsulation dot1Q ${fr.vlan}"`,fr,true);return}const g={...fr};delete g.vlan;return l3rx(d,x,g)}
 return l3rx(d,f,fr)}

/* ---------- L2 ---------- */
function l2rx(d,f,fr){
 if(d.type==='ap'&&d.wifi&&!d.wifi.on&&f.kind==='wifi')return;
 if(f.stp==='BLK')return;
 let v;const sw=f.sw||{mode:'access',vlan:1};
 if(sw.mode==='access'){if(fr.vlan!==undefined&&fr.vlan!==sw.vlan){log(d,f,'drop',`Tagged VLAN ${fr.vlan} frame arrived on access port ${f.name}`,fr,true);return}v=sw.vlan}
 else{v=fr.vlan!==undefined?fr.vlan:sw.native;if(sw.allowed&&!sw.allowed.includes(v)){log(d,f,'drop',`VLAN ${v} not allowed on trunk ${f.name}`,fr,true);return}}
 if(!d.vlans.has(v)){if(sw.mode==='access')log(d,f,'drop',`${d.name}: VLAN ${v} does not exist, so port ${f.name} is inactive`,fr,true);return}
 if(f.ps&&f.ps.on&&sw.mode==='access'&&fr.src!==BC&&!psCheck(d,f,fr))return;
 if(fr.src!==BC)d.mact.set(v+'|'+fr.src,{ifc:f,t:S.now});
 if(fr.ip&&fr.ip.dhcp&&d.snoop.on&&d.snoop.vlans.includes(v)&&!snoopOk(d,f,v,fr))return;
 if(fr.arp&&d.dai.vlans.includes(v)&&!f.arpTrust&&!daiOk(d,f,v,fr))return;
 delete fr.vlan;const s=d.svis.get(v);
 const toV=s&&hActive(s)&&fr.dst===vmac(s);
 if(s&&(s.ip||s.v6&&s.v6.length)&&s.admin&&(fr.dst===s.mac||fr.dst===BC||toV))l3rx(d,s,fr);
 if(s&&(fr.dst===s.mac||toV))return;
 l2out(d,v,fr,f)}
const vlRange=t=>{const o=[];for(const x of String(t).split(',')){const m=x.trim().match(/^(\d+)(?:-(\d+))?$/);if(!m)return null;for(let i=+m[1];i<=+(m[2]||m[1]);i++)o.push(i)}return o};
function snoopOk(d,f,v,fr){const m=fr.ip.dhcp,srv=m.op==='offer'||m.op==='ack'||m.op==='nak';
 if(srv&&!f.dhcpTrust){d.snoop.drops++;S.flags['snoopdrop:'+d.name]=true;log(d,f,'drop',`%DHCP_SNOOPING-5-DHCP_SNOOPING_UNTRUSTED_PORT: DHCP_SNOOPING drop message on untrusted port ${f.name}, message type: DHCP${m.op.toUpperCase()}, MAC sa: ${fr.src}`,fr,true);emit('flags');return false}
 if(m.op==='ack'){const e=d.mact.get(v+'|'+m.chaddr);if(e&&!e.ifc.dhcpTrust){d.snoop.binds.set(m.chaddr,{ip:m.yiaddr,vlan:v,ifc:e.ifc.name,t:S.now});emit('cfg',d)}}
 return true}
function daiOk(d,f,v,fr){const a=fr.arp;const b=d.snoop.on&&d.snoop.vlans.includes(v)?d.snoop.binds.get(a.sha):null;
 if(b&&b.ip===a.spa&&b.vlan===v&&b.ifc===f.name)return true;
 d.dai.drops++;S.flags['daidrop:'+d.name]=true;log(d,f,'drop',`%SW_DAI-4-DHCP_SNOOPING_DENY: 1 Invalid ARPs (${a.op==='req'?'Req':'Res'}) on ${f.name}, vlan ${v}.([${a.sha}/${n2ip(a.spa)}] no matching DHCP snooping binding)`,fr,true);emit('flags');return false}
function arpAttack(d){if(!d.attack||!linkUp(d.ifs[0]))return;const f=d.ifs[0],gw=d.attack.spoof;
 sendFrame(d,f,{src:f.mac,dst:BC,arp:{op:'rep',spa:gw,sha:f.mac,tpa:gw,tha:BC}});later(1.5,()=>arpAttack(d))}
/* ---------- threats: live attackers on the Internet, an infected PC ---------- */
function threatEv(p,blocked){const a=S.threat.actors.find(x=>x.ip===n2ip(p.src));S.threat.ev.push({t:S.now,src:p.src,port:p.dport,kind:a?a.kind:'scan',blocked});if(S.threat.ev.length>300)S.threat.ev.shift();
 if(a){a.sent=(a.sent||0)+1;if(blocked){a.blocked=(a.blocked||0)+1;a.lastBlock=S.now}else a.lastHit=S.now}}
const PASSWORDS=['admin','123456','password','cisco','root','admin123','letmein','qwerty','P@ssw0rd','changeme','cisco123','toor','12345678','welcome'];
function threatTick(){const T=S.threat;if(!T.on)return;const isp=S.devs.find(d=>d.type==='isp');if(!isp)return;const f=isp.ifs.find(x=>x.ip&&linkUp(x));if(!f)return;
 for(const a of T.actors){if(S.now<a.start||a.stop&&S.now>a.stop||S.now<(a.next||0))continue;a.next=S.now+a.rate*(.7+Math.random()*.6);const id=S.seq++;
  const p={src:ip2n(a.ip),dst:ip2n(a.target),ttl:50,sport:40000+(id%20000),atk:a.kind};
  if(a.kind==='ssh'){p.dport=22;p.vty={id,kind:'ssh',user:a.users[(a.n||0)%a.users.length],pass:PASSWORDS[(a.n||0)%PASSWORDS.length]};a.n=(a.n||0)+1}
  else{p.dport=a.ports[(a.n||0)%a.ports.length];p.scan={id};a.n=(a.n||0)+1}
  toNh(isp,f,p.dst,p)}
 if(T.rotate&&!T.rotated){const a=T.actors.find(x=>x.ip===T.rotate.from);if(a&&a.lastBlock&&S.now-a.lastBlock<2&&(a.blocked||0)>=3){T.rotated=true;a.stop=S.now;T.actors.push({...T.rotate.next,start:S.now+5});S.flags['rotated']=true}}}
function beaconTick(){for(const d of S.devs){const B=d.beacon;if(!B||S.now<(B.next||0)||B.busy)continue;B.next=S.now+B.every;B.busy=true;B.tries=(B.tries||0)+1;
  http(d,'http://'+B.domain+'/gate.php').then(r=>{B.busy=false;if(r&&r.ok){B.lastOk=S.now;B.oks=(B.oks||0)+1}else B.lastFail=S.now})}
 for(const d of S.devs){const N=d.browse;if(!N||S.now<(N.next||0)||N.busy)continue;N.next=S.now+N.every;N.busy=true;http(d,'http://'+N.url).then(()=>{N.busy=false})}}
/* ---------- web application (for the authorised pentest tickets) ---------- */
function qparse(path){const i=path.indexOf('?');const o={};if(i<0)return o;for(const kv of path.slice(i+1).split('&')){if(!kv)continue;const j=kv.indexOf('=');const k=j<0?kv:kv.slice(0,j),v=j<0?'':kv.slice(j+1);let x=v.replace(/\+/g,' ');try{x=decodeURIComponent(x)}catch(e){}o[decodeURIComponent(k)]=x}return o}
function sqlTok(q){const T=[];let i=0;while(i<q.length){const c=q[i];if(/\s/.test(c)){i++;continue}
 if(c==="'"){let j=i+1,v='';for(;;){if(j>=q.length)throw new Error(`unclosed quotation mark after the character string '${q.slice(i+1)}'`);if(q[j]==="'"){if(q[j+1]==="'"){v+="'";j+=2;continue}break}v+=q[j++]}T.push({t:'s',v});i=j+1;continue}
 if(c==='-'&&q[i+1]==='-'){break}if(c==='#'){break}if(c==='/'&&q[i+1]==='*'){const e=q.indexOf('*/',i+2);if(e<0)break;i=e+2;continue}
 if(/[0-9]/.test(c)){let j=i;while(j<q.length&&/[0-9.]/.test(q[j]))j++;T.push({t:'n',v:q.slice(i,j)});i=j;continue}
 if(/[A-Za-z_]/.test(c)){let j=i;while(j<q.length&&/[A-Za-z_0-9]/.test(q[j]))j++;const w=q.slice(i,j);T.push(/^(or|and|not)$/i.test(w)?{t:'k',v:w.toUpperCase()}:{t:'id',v:w.toLowerCase()});i=j;continue}
 if(c==='<'&&q[i+1]==='>'||c==='!'&&q[i+1]==='='){T.push({t:'op',v:'!='});i+=2;continue}if(c==='='||c==='<'||c==='>'){T.push({t:'op',v:c});i++;continue}
 if(c==='('||c===')'){T.push({t:c});i++;continue}if(c===';'){T.push({t:';'});i++;continue}throw new Error(`near '${q.slice(i,i+20)}'`)}return T}
function sqlWhere(where,row){const T=sqlTok(where);let i=0;const pk=()=>T[i],nx=()=>T[i++];
 const val=()=>{const t=nx();if(!t)throw new Error('near end of statement');if(t.t==='s'||t.t==='n')return t.v;if(t.t==='id'){if(!(t.v in row))throw new Error(`Unknown column '${t.v}' in 'where clause'`);return String(row[t.v])}if(t.t==='('){const v=or();if(!pk()||pk().t!==')')throw new Error("near ')'");nx();return v?'1':'0'}throw new Error(`near '${t.v||t.t}'`)};
 const cmp=()=>{if(pk()&&pk().t==='k'&&pk().v==='NOT'){nx();return !cmp()}if(pk()&&pk().t==='('){const save=i;nx();const v=or();if(pk()&&pk().t===')'){nx();if(!pk()||pk().t!=='op')return v}i=save}
  const a=val();const o=pk();if(!o||o.t!=='op')return a!==''&&a!=='0';nx();const b=val();const n=x=>/^\d+(\.\d+)?$/.test(x)?+x:x;const A=n(a),B=n(b);
  return o.v==='='?A==B:o.v==='!='?A!=B:o.v==='<'?A<B:A>B};
 const and=()=>{let v=cmp();while(pk()&&pk().t==='k'&&pk().v==='AND'){nx();const w=cmp();v=v&&w}return v};
 const or=()=>{let v=and();while(pk()&&pk().t==='k'&&pk().v==='OR'){nx();const w=and();v=v||w}return v};
 const r=or();if(pk()&&pk().t===';')throw new Error('multiple statements are not allowed');if(pk())throw new Error(`near '${pk().v||pk().t}'`);return r}
const XSSRX=/<\s*script|on\w+\s*=|javascript:|<\s*img|<\s*svg|<\s*iframe/i;
function webApp(d,p){const w=d.svc.web,A=w.app,path=p.http.path||'/',route=path.split('?')[0].replace(/\/+$/,'')||'/',q=qparse(path),from=n2ip(p.src);
 if(route==='/')return{status:200,app:{kind:'home'}};
 if(route==='/login'){if(q.user===undefined)return{status:200,title:'Staff portal: sign in',body:'',app:{kind:'login'}};
  const user=q.user,pass=q.pass||'';let sql,rows=[],err=null;
  if(A.patched.sqli){sql="SELECT * FROM users WHERE username=? AND password=?   -- parameters: ["+JSON.stringify(user)+", "+JSON.stringify(pass)+"]";rows=A.users.filter(u=>u.username===user&&u.password===pass)}
  else{sql=`SELECT * FROM users WHERE username='${user}' AND password='${pass}'`;try{rows=A.users.filter(u=>sqlWhere(sql.slice(sql.indexOf('WHERE ')+6),u))}catch(e){err='SQL error: You have an error in your SQL syntax; '+e.message}}
  const inj=/['"]|--|#|\/\*|\bor\b/i.test(user+' '+pass);const row=rows[0]||null;const real=row&&row.username===user&&row.password===pass;
  if(row&&!real){S.flags['sqli:ok']=true;log(d,null,'drop',`WEB-4-AUTH_BYPASS: login as '${row.username}' from ${from} without the right password (SQL injection)`,null,true)}
  else if(!row&&inj&&A.patched.sqli){S.flags['sqli:blocked']=true;log(d,null,'link',`WEB-6-LOGIN_FAILED: injection attempt from ${from} treated as plain text (prepared statement)`)}
  else if(!row){S.flags['web:loginfail']=true;log(d,null,'drop',`WEB-5-LOGIN_FAILED: user '${user}' from ${from}`,null,true)}
  emit('flags');return{status:row?200:401,title:row?'Staff portal: dashboard':'Staff portal: sign in',body:'',app:{kind:'login',ok:!!row,as:row&&row.username,role:row&&row.role,sql:A.debug?sql:null,err:A.debug?err:(err?'Something went wrong.':null),user}}}
 if(route==='/search'){const t=q.q||'';const hits=A.notices.filter(n=>t&&n.toLowerCase().includes(t.toLowerCase().replace(/<[^>]*>/g,'').trim()||'\u0000'));const bad=XSSRX.test(t);
  if(bad&&!A.patched.xss){S.flags['xss:ok']=true;log(d,null,'drop',`WEB-4-XSS: search text from ${from} was echoed into the page as HTML (reflected XSS)`,null,true)}
  else if(bad){S.flags['xss:blocked']=true;log(d,null,'link',`WEB-6-ENCODED: search text from ${from} was HTML-encoded before output`)}else if(t)S.flags['web:search']=true;
  emit('flags');const m=t.match(/<\s*script[^>]*>([\s\S]*?)<\s*\/\s*script\s*>/i)||t.match(/on\w+\s*=\s*["']?([^"'>]+)/i)||t.match(/javascript:([^"'>\s]+)/i);
  return{status:200,title:'Staff portal: search',body:'',app:{kind:'search',q:t,hits,ran:bad&&!A.patched.xss?(m?m[1]:t):null,encoded:bad&&A.patched.xss}}}
 return{status:404,title:'404 Not Found',body:`The page ${route} does not exist on this server.`,app:null}}
function loginFail(d,p){if(!d.block)return;d.lfail=(d.lfail||[]).filter(t=>S.now-t<d.block.within);d.lfail.push(S.now);if(d.lfail.length>=d.block.tries&&!(d.quiet>S.now)){d.quiet=S.now+d.block.secs;d.lfail=[];S.flags['quiet:'+d.name]=true;log(d,null,'drop',`%SEC_LOGIN-1-QUIET_MODE_ON: Still timeleft for watching failures is ${d.block.within} secs, [user: ] [Source: ${n2ip(p.src)}] [localport: 22] [Reason: Login Authentication Failed] [ACL: sl_def_acl] at ${clockStr(d)}`,null,true);emit('cfg',d)}}
/* ---------- RESTCONF (YANG data over HTTPS) ---------- */
const longIf=n=>n.replace(/^Gi(?=\d)/,'GigabitEthernet').replace(/^Fa(?=\d)/,'FastEthernet');
function ifJson(f){const o={name:longIf(f.name),description:f.desc||'',type:'iana-if-type:ethernetCsmacd',enabled:!!f.admin};if(f.ip)o['ietf-ip:ipv4']={address:[{ip:n2ip(f.ip),netmask:n2ip(f.mask)}]};return o}
function restconf(d,p){const H=p.http,m=H.method||'GET',path=decodeURIComponent((H.path||'/').split('?')[0]).replace(/\/+$/,'');const from=n2ip(p.src);
 if(!path.startsWith('/restconf'))return{status:404,json:{errors:{error:[{'error-tag':'invalid-value','error-message':'Only /restconf/ is served on this port'}]}}};
 if(!d.restconf)return{status:404,json:{errors:{error:[{'error-tag':'invalid-value','error-message':'RESTCONF is not enabled (config: restconf)'}]}}};
 const[u,pw]=String(H.auth||'').split(':');const U=d.users[u];if(!U||U.secret!==pw){log(d,null,'drop',`%RESTCONF-4-AUTH: failed login for '${u||''}' from ${from}`,null,true);return{status:401,json:{errors:{error:[{'error-tag':'access-denied','error-message':'Unauthorized: use a local user with privilege 15'}]}}}}
 if(U.priv<15)return{status:403,json:{errors:{error:[{'error-tag':'access-denied','error-message':`User ${u} has privilege ${U.priv}; RESTCONF needs privilege 15`}]}}};
 const ok=(j,st)=>{S.flags['rest:'+m+':'+d.name]=true;emit('flags');return{status:st||200,json:j}};
 if(path==='/restconf'||path==='/restconf/data')return ok({'ietf-restconf:data':{'ietf-interfaces:interfaces':'…','Cisco-IOS-XE-native:native':'…'}});
 if(path==='/restconf/data/Cisco-IOS-XE-native:native/hostname'){if(m==='GET')return ok({'Cisco-IOS-XE-native:hostname':d.name});
  if(m==='PATCH'||m==='PUT'){let b;try{b=JSON.parse(H.body||'')}catch(e){return{status:400,json:{errors:{error:[{'error-tag':'malformed-message','error-message':'The body is not valid JSON'}]}}}}const v=b['Cisco-IOS-XE-native:hostname']||b.hostname;if(!v||!/^[A-Za-z][\w-]{0,62}$/.test(v))return{status:400,json:{errors:{error:[{'error-tag':'invalid-value','error-message':'hostname must start with a letter'}]}}};d.name=v;emit('rename',d);log(d,null,'link',`%DMI-5-CONFIG_I: hostname changed to ${v} by RESTCONF from ${from}`);return ok(null,204)}}
 if(path==='/restconf/data/ietf-interfaces:interfaces'&&m==='GET')return ok({'ietf-interfaces:interfaces':{interface:d.ifs.filter(f=>f.kind!=='wifi').map(ifJson)}});
 const mm=path.match(/^\/restconf\/data\/ietf-interfaces:interfaces\/interface=(.+)$/);
 if(mm){const f=d.ifs.find(x=>longIf(x.name).toLowerCase()===mm[1].toLowerCase()||x.name.toLowerCase()===mm[1].toLowerCase());if(!f)return{status:404,json:{errors:{error:[{'error-tag':'invalid-value','error-message':`No interface ${mm[1]}`}]}}};
  if(m==='GET')return ok({'ietf-interfaces:interface':ifJson(f)});
  if(m==='PATCH'||m==='PUT'){let b;try{b=JSON.parse(H.body||'')}catch(e){return{status:400,json:{errors:{error:[{'error-tag':'malformed-message','error-message':'The body is not valid JSON'}]}}}}const x=b['ietf-interfaces:interface']||b;
   if(x.description!==undefined)f.desc=String(x.description).slice(0,200);if(x.enabled!==undefined){f.admin=!!x.enabled;onLinkChange(f)}log(d,null,'link',`%DMI-5-CONFIG_I: ${f.name} changed by RESTCONF from ${from}`);emit('cfg',d);return ok(null,204)}
  return{status:405,json:{errors:{error:[{'error-tag':'operation-not-supported','error-message':`${m} is not supported here`}]}}}}
 return{status:404,json:{errors:{error:[{'error-tag':'invalid-value','error-message':'Uri path not found'}]}}}}
function psCheck(d,f,fr){const P=f.ps;if(P.macs.some(m=>m.mac===fr.src))return true;
 if(P.macs.length<P.max){P.macs.push({mac:fr.src,sticky:P.sticky});log(d,f,'link',`Port security on ${f.name} learned ${fr.src}${P.sticky?' (sticky)':''}`);emit('cfg',d);return true}
 P.count++;P.last=fr.src;S.flags['psviol:'+d.name+':'+f.name]=true;
 if(P.viol==='shutdown'){f.err=true;flushMac(f);log(d,f,'drop',`%PM-4-ERR_DISABLE: psecure-violation error detected on ${f.name}, putting ${f.name} in err-disable state (unknown MAC ${fr.src})`,fr,true);emit('links');emit('psviol',{dev:d,ifc:f})}
 else if(P.viol==='restrict')log(d,f,'drop',`%PORT_SECURITY-2-PSECURE_VIOLATION: frame from unknown MAC ${fr.src} on ${f.name} dropped`,fr,true);
 emit('flags');return false}
function l2out(d,v,fr,inF){
 const e=fr.dst!==BC&&d.mact.get(v+'|'+fr.dst);
 let ports=e?[e.ifc]:d.ifs.filter(p=>p!==inF&&p.link&&p.stp!=='BLK'&&!(inF&&inF.bun&&p.bun===inF.bun)&&(p.sw?carries(p,v):p.kind==='wifi'));
 if(!e){const seen=new Set();ports=ports.filter(p=>{if(!p.bun||!linkUp(p))return true;if(seen.has(p.bun))return false;seen.add(p.bun);return true})}
 for(const p of ports){if(p===inF||p.stp==='BLK')continue;const o={...fr};
  if(p.sw&&p.sw.mode==='trunk'){if(v!==p.sw.native)o.vlan=v}else delete o.vlan;
  xmit(p,o)}}

/* ---------- EtherChannel + spanning tree (one instance shown as VLAN 1, 802.1D short costs) ---------- */
const stpDev=d=>(d.type==='switch'||d.type==='l3switch');
const macN=m=>parseInt(m.replace(/:/g,''),16);
const bmac=d=>d.bmac||d.ifs[0].mac;
const bidLess=(a,b)=>a.stp.prio!==b.stp.prio?a.stp.prio<b.stp.prio:macN(bmac(a))<macN(bmac(b));
const pidx=f=>f.dev.ifs.indexOf(f);
const ECP={active:'lacp',passive:'lacp',desirable:'pagp',auto:'pagp',on:'on'};
function ecPair(a,b){if(!a||!b)return false;const pa=ECP[a],pb=ECP[b];if(pa!==pb)return false;if(pa==='on')return true;if(pa==='lacp')return a==='active'||b==='active';return a==='desirable'||b==='desirable'}
function ecRun(){for(const d of S.devs)for(const f of d.ifs){f.bun=null;f.ecSt=f.ec?'I':null}
 for(const d of S.devs){const groups=new Map();for(const f of d.ifs)if(f.ec){if(!groups.has(f.ec.group))groups.set(f.ec.group,[]);groups.get(f.ec.group).push(f)}
  for(const[g,M]of groups){const up=M.filter(f=>linkUp(f));if(!up.length){M.forEach(f=>f.ecSt='D');continue}
   const nd=peer(up[0]).dev;const ref=up[0].sw||{};
   const ok=up.filter(f=>{const o=peer(f);return o.dev===nd&&o.ec&&ecPair(f.ec.mode,o.ec.mode)});
   for(const f of M){if(!linkUp(f)){f.ecSt='D';continue}if(!ok.includes(f)){f.ecSt='I';continue}
    const sw=f.sw||{};if(sw.mode!==ref.mode||sw.mode==='access'&&sw.vlan!==ref.vlan){f.ecSt='s';continue}f.ecSt='P';f.bun=d.id+':'+g}}}}
function stpRun(){S.stpDirty=false;ecRun();const sws=S.devs.filter(d=>stpDev(d));const cost=f=>f.bun?3:/^Fa/.test(f.name)?19:4;
 const old=new Map();for(const d of sws)for(const f of d.ifs)old.set(f,f.stp);
 for(const d of S.devs)for(const f of d.ifs){f.stp=null;f.role=null}
 for(const d of sws){d.rootDev=null;d.rootCost=0;d.rootPort=null}
 // edges between STP switches; one edge per bundle
 const E=[];const seenB=new Set();
 for(const d of sws){if(!d.stp.on)continue;for(const f of d.ifs){if(!f.sw||!linkUp(f))continue;const o=peer(f);if(!o||!o.sw||!stpDev(o.dev)||!o.dev.stp.on)continue;
  if(f.bun){if(seenB.has(f.bun))continue;seenB.add(f.bun);if(o.bun)seenB.add(o.bun)}if(E.some(e=>e.b===f))continue;E.push({a:f,b:o})}}
 const nb=d=>E.flatMap(e=>e.a.dev===d?[[e.a,e.b]]:e.b.dev===d?[[e.b,e.a]]:[]);
 const done=new Set();
 for(const s0 of sws){if(done.has(s0)||!s0.stp.on)continue;const comp=[s0],q=[s0];done.add(s0);while(q.length){const u=q.shift();for(const[,o]of nb(u))if(!done.has(o.dev)){done.add(o.dev);comp.push(o.dev);q.push(o.dev)}}
  let root=comp[0];for(const d of comp)if(bidLess(d,root))root=d;
  const dist=new Map([[root,0]]);let ch=true;while(ch){ch=false;for(const e of E)for(const[x,y]of[[e.a,e.b],[e.b,e.a]]){if(!dist.has(y.dev)||!comp.includes(x.dev))continue;const c=dist.get(y.dev)+cost(x);if(!dist.has(x.dev)||c<dist.get(x.dev)){dist.set(x.dev,c);ch=true}}}
  for(const d of comp){d.rootDev=root;d.rootCost=dist.get(d)||0;if(d===root)continue;let best=null;
   for(const[f,o]of nb(d)){const c=dist.get(o.dev)+cost(f);const k=[c,o.dev,pidx(o)];if(!best||k[0]<best.k[0]||k[0]===best.k[0]&&(bidLess(o.dev,best.k[1])||o.dev===best.k[1]&&k[2]<best.k[2]))best={f,k}}
   d.rootPort=best?best.f:null}
  for(const e of E){if(!comp.includes(e.a.dev))continue;const A=e.a,B=e.b;const ka=[A.dev.rootCost,A.dev,pidx(A)],kb=[B.dev.rootCost,B.dev,pidx(B)];
   const aWins=ka[0]!==kb[0]?ka[0]<kb[0]:ka[1]!==kb[1]?bidLess(ka[1],kb[1]):ka[2]<kb[2];const[D,O]=aWins?[A,B]:[B,A];
   D.role='Desg';D.stp='FWD';if(O.dev.rootPort===O){O.role='Root';O.stp='FWD'}else{O.role='Altn';O.stp='BLK'}}}
 // bundle members copy their representative; edge ports forward; bpduguard
 for(const d of sws)for(const f of d.ifs){if(!f.sw)continue;if(f.bun&&!f.role){const r=d.ifs.find(x=>x.bun===f.bun&&x.role);if(r){f.role=r.role;f.stp=r.stp}}
  if(!f.role){f.role=d.stp.on?'Desg':null;f.stp='FWD'}
  if(f.bpduguard&&linkUp(f)){const o=peer(f);if(o&&stpDev(o.dev)&&o.dev.stp.on&&!f.err){f.err=true;log(d,f,'drop',`%SPANTREE-2-BLOCK_BPDUGUARD: Received BPDU on port ${f.name} with BPDU Guard enabled. Disabling port.`,null,true);S.flags['bpduguard:'+d.name+':'+f.name]=true;S.stpDirty=true}}}
 let chg=false;for(const d of sws)for(const f of d.ifs)if((old.get(f)||null)!==(f.stp||null))chg=true;if(chg)for(const d of sws)d.mact.clear();
 for(const d of sws)for(const f of d.ifs){const o=old.get(f);if(o&&f.stp&&o!==f.stp&&linkUp(f))log(d,f,f.stp==='BLK'?'drop':'link',`STP: ${d.name} ${f.name} is now ${f.stp==='BLK'?'BLOCKING (alternate port, loop prevented)':'FORWARDING'+(f.role?' ('+f.role.toLowerCase()+' port)':' (spanning tree off)')}`,null,f.stp==='BLK')}
 for(const d of sws){const r=d.rootDev;if(r&&d.lastRoot!==r.id){if(d.lastRoot!==undefined&&d===r)log(d,null,'link',`%SPANTREE: ${d.name} is now the root bridge`);d.lastRoot=r.id}}}

/* ---------- firewall (transparent bridge) ---------- */
function fwRx(d,f,fr){const out=d.ifs.find(x=>x!==f);
 if(fr.ip6){log(d,f,'drop',`${d.name} passes IPv4 only in this lab: IPv6 packet dropped`,fr,true);return}
 if(fr.ip&&fr.ip.atk&&!d.fw.on)threatEv(fr.ip,false);
 if(fr.ip&&d.fw.on){const dir=f.name==='inside'?'out':'in';const r=fwMatch(d,fr.ip,dir);
  if(fr.ip.atk)threatEv(fr.ip,r==='deny');
  if(r==='deny'){log(d,f,'drop',`Firewall blocked ${summary(fr)}`,fr,true);d.fw.hits=(d.fw.hits||0)+1;return}}
 xmit(out,fr)}
function fwMatch(d,p,dir){
 for(const r of d.fw.rules){if(r.dir&&r.dir!=='any'&&r.dir!==dir)continue;
  if(!cidrHit(r.src,p.src)||!cidrHit(r.dst,p.dst))continue;
  const pr=p.icmp?'icmp':p.dns||p.dhcp?'udp':'tcp';if(r.proto&&r.proto!=='any'&&r.proto!==pr)continue;
  if(r.port&&+r.port!==(p.dport||0))continue;return r.action}
 if(dir==='in'&&d.fw.def==='stateful'){return p.reply?'allow':'deny'}
 return d.fw.def==='deny'?'deny':'allow'}
function cidrHit(c,ip){if(!c||c==='any')return true;const[a,l]=String(c).split('/');const n=ip2n(a);if(n===null)return false;const m=len2mask(l===undefined?32:+l);return same(n,ip,m)}

/* ---------- L3 ---------- */
const vmac=f=>'00:00:0c:07:ac:'+(f.hsrp.grp&255).toString(16).padStart(2,'0');
const hActive=f=>!!f.hsrp&&f.hsrpState==='Active';
function l3rx(d,f,fr){
 if(fr.dst!==f.mac&&fr.dst!==BC&&!(hActive(f)&&fr.dst===vmac(f)))return;
 if(fr.ip6)return v6rx(d,f,fr);
 if(fr.arp){const a=fr.arp;
  if(a.op==='req'&&a.spa===a.tpa){if(d.arp.has(a.spa))d.arp.set(a.spa,{mac:a.sha,ifc:f,t:S.now});return}
  if(a.op==='req'&&hActive(f)&&a.tpa===f.hsrp.vip){sendFrame(d,f,{src:vmac(f),dst:a.sha,arp:{op:'rep',spa:f.hsrp.vip,sha:vmac(f),tpa:a.spa,tha:a.sha}});d.arp.set(a.spa,{mac:a.sha,ifc:f,t:S.now});return}
  if(a.op==='req'){if(f.ip&&a.tpa===f.ip){d.arp.set(a.spa,{mac:a.sha,ifc:f,t:S.now});flushPending(d,a.spa);
    sendFrame(d,f,{src:f.mac,dst:a.sha,arp:{op:'rep',spa:f.ip,sha:f.mac,tpa:a.spa,tha:a.sha}})}
   else if(d.type==='isp'&&f.ip&&a.tpa!==f.ip){}
   return}
  d.arp.set(a.spa,{mac:a.sha,ifc:f,t:S.now});flushPending(d,a.spa);return}
 const p=fr.ip;if(!p)return;
 if(f.aclIn&&!aclOk(d,f.aclIn,p)){log(d,f,'drop',`ACL ${f.aclIn} (in on ${f.name}) denied ${summary(fr)}`,fr,true);return}
 // DHCP server / relay / client
 if(p.dhcp){
  if(p.dport===67&&!p.dhcp.relayed&&p.dst===0xffffffff){
   if(f.helper){const q=clone(p);q.dhcp.giaddr=f.ip;q.dhcp.relayed=true;q.src=f.ip;q.dst=f.helper;q.ttl=64;log(d,f,'relay',`DHCP relay: forwarding ${p.dhcp.op} to ${n2ip(f.helper)}`);ipOut(d,q);return}
   if(dhcpServe(d,f,p))return;return}
  if(p.dport===67&&p.dhcp.relayed&&isMine(d,p.dst)){if(dhcpServe(d,f,p))return}
  if(p.dport===67&&isMine(d,p.dst)&&(p.dhcp.op==='offer'||p.dhcp.op==='ack')){const g=l3ifs(d).find(x=>x.ip===p.dst);if(g){const q=clone(p);q.src=g.ip;q.dst=0xffffffff;q.sport=67;q.dport=68;sendFrame(d,g,{src:g.mac,dst:BC,ip:q});}return}
  if(p.dport===68){dhcpClient(d,f,p);return}}
 // static NAT untranslate (one-to-one or port forward)
 if(f.nat==='outside'){const x=d.nat.statics.find(z=>z.g===p.dst&&(!z.proto||(p.http||p.vty)&&p.dport===z.gport));if(x){p.dst=x.in;if(x.proto)p.dport=x.inPort;x.hits=(x.hits||0)+1;return forward(d,f,p,fr)}}
 // NAT untranslate
 if(d.nat.over&&f.nat==='outside'&&p.dst===f.ip){const k=natKey(p,true);const e=d.nat.table.get(k);
  if(e){p.dst=e.ip;if(p.icmp)p.icmp.id=e.id;else p.dport=e.port;e.t=S.now;return forward(d,f,p,fr)}}
 if(isMine(d,p.dst)||p.dst===0xffffffff)return local(d,f,p);
 if(d.attack){d.attack.got=(d.attack.got||0)+1;S.flags['mitm:'+d.name]=true;log(d,f,'drop',`${d.name} captured a packet meant for the gateway: ${summary(fr)} (ARP spoofing / man-in-the-middle)`,fr,true);return}
 if(d.type==='isp')return ispRx(d,f,p);
 if(d.ipRouting)return forward(d,f,p,fr);
 }
const isMine=(d,ip)=>l3ifs(d).some(x=>x.ip&&x.ip===ip||hActive(x)&&x.hsrp.vip===ip);
function flushPending(d,ip){const keep=[];for(const q of d.pending){if(q.nh===ip&&d.arp.get(ip)){const e=d.arp.get(ip);sendFrame(d,q.ifc,{src:q.ifc.mac,dst:e.mac,ip:q.pkt})}else keep.push(q)}d.pending=keep}
function sendFrame(d,f,fr){if(f.isSvi){l2out(d,f.vlan,fr,null);return}if(f.isSub){xmit(f.parent,{...fr,vlan:f.vlan});return}xmit(f,fr)}

function routesOf(d){const r=[];
 for(const f of l3ifs(d))if(f.ip&&f.mask&&ifUp(f))r.push({net:net(f.ip,f.mask),mask:f.mask,ifc:f,type:'C'});
 for(const s of d.routes)r.push({...s,type:'S'});
 if(!d.ipRouting&&d.gw)r.push({net:0,mask:0,via:d.gw,type:d.dhcp?'D':'S'});
 if(d.ospf&&d.ipRouting)for(const o of ospfRoutes(d))if(!r.some(x=>x.net===o.net&&x.mask===o.mask&&(x.type==='C'||x.type==='S')))r.push(o);
 return r}

/* ---------- OSPF (single process, areas checked, hop cost from interface cost) ---------- */
const wcm=(ip,net,wc)=>((ip&~wc)>>>0)===((net&~wc)>>>0);
function ospfIfs(d){const O=d.ospf;if(!O||!d.ipRouting)return[];const a=[];
 for(const f of l3ifs(d)){if(!f.ip||!f.mask||!ifUp(f))continue;const n=O.nets.find(x=>wcm(f.ip,x.ip,x.wc));if(n)a.push({f,area:n.area,passive:O.passive.includes(f.name)})}return a}
function ospfCost(f){return f.ospfCost||(f.isSvi?1:/^Fa/.test(f.name)?1:1)}
function nbrsOf(d){const out=[];for(const x of ospfIfs(d)){if(x.passive)continue;const o=peer(x.f);if(!o||!o.dev.ospf)continue;
  const y=ospfIfs(o.dev).find(z=>z.f===o);if(!y||y.passive)continue;
  if(!same(x.f.ip,y.f.ip,x.f.mask)||x.f.mask!==y.f.mask){out.push({dev:o.dev,ifc:x.f,ip:y.f.ip,bad:'subnet mismatch'});continue}
  if(x.area!==y.area){out.push({dev:o.dev,ifc:x.f,ip:y.f.ip,bad:`area mismatch (${x.area} vs ${y.area})`});continue}
  out.push({dev:o.dev,ifc:x.f,ip:y.f.ip,area:x.area})}return out}
function rid(d){if(d.ospf&&d.ospf.rid)return d.ospf.rid;let m=0;for(const f of l3ifs(d))if(f.ip&&ifUp(f)&&f.ip>m)m=f.ip;return m}
function ospfRoutes(d){const dist=new Map([[d,{c:0,first:null}]]),q=[d];
 while(q.length){q.sort((a,b)=>dist.get(a).c-dist.get(b).c);const u=q.shift();const du=dist.get(u);
  for(const n of nbrsOf(u)){if(n.bad)continue;const c=du.c+ospfCost(n.ifc);const first=du.first||{ifc:n.ifc,via:n.ip};const cur=dist.get(n.dev);if(!cur||c<cur.c){dist.set(n.dev,{c,first});q.push(n.dev)}}}
 const out=[];for(const[r,v]of dist){if(r===d)continue;
  for(const x of ospfIfs(r)){const net=(x.f.ip&x.f.mask)>>>0;const c=v.c+ospfCost(x.f);const e=out.find(o=>o.net===net&&o.mask===x.f.mask);if(e&&e.cost<=c)continue;if(e)out.splice(out.indexOf(e),1);
   out.push({net,mask:x.f.mask,via:v.first.via,ifc:v.first.ifc,type:'O',cost:c})}
  if(r.ospf.dio&&r.routes.some(s=>s.mask===0))out.push({net:0,mask:0,via:v.first.via,ifc:v.first.ifc,type:'O*E2',cost:1})}
 return out}
const hsrpAct=new Map();
function hsrpWatch(){const G=new Map();for(const d of S.devs)for(const f of l3ifs(d))if(f.hsrp&&f.hsrp.vip){const k=f.hsrp.grp+'|'+f.hsrp.vip;if(!G.has(k))G.set(k,[]);G.get(k).push(f)}
 for(const[k,L]of G){const up=L.filter(f=>f.ip&&ifUp(f)&&same(f.ip,f.hsrp.vip,f.mask));const better=(a,b)=>a.hsrp.prio!==b.hsrp.prio?a.hsrp.prio>b.hsrp.prio:a.ip>b.ip;
  up.sort((a,b)=>better(a,b)?-1:1);let act=hsrpAct.get(k);if(!up.includes(act))act=up[0]||null;else if(up[0]!==act&&up[0].hsrp.preempt&&better(up[0],act))act=up[0];
  const prev=hsrpAct.get(k);hsrpAct.set(k,act);const sb=up.find(f=>f!==act)||null;
  for(const f of L){const st=f===act?'Active':f===sb?'Standby':ifUp(f)&&f.ip?'Listen':'Init';if(f.hsrpState!==st){if(f.hsrpState||st==='Active')log(f.dev,f,st==='Active'?'link':'drop',`%HSRP-5-STATECHANGE: ${f.name} Grp ${f.hsrp.grp} state ${f.hsrpState||'Init'} -> ${st}`,null,st==='Init');f.hsrpState=st}
   f.hsrpPeer=f===act?sb:act}
  if(act&&act!==prev){S.flags['hsrp:'+act.dev.id+':active']=true;sendFrame(act.dev,act,{src:vmac(act),dst:BC,arp:{op:'req',spa:act.hsrp.vip,sha:vmac(act),tpa:act.hsrp.vip}});emit('hsrp',act)}}}
let ospfSeen=new Map();
function ospfWatch(){for(const d of S.devs){if(!d.ospf){d.nbrs=[];continue}const now=nbrsOf(d);const key=n=>n.dev.id+'|'+n.ifc.name;const old=new Set((d.nbrs||[]).filter(n=>!n.bad).map(key));
  for(const n of now){if(n.bad){const k=d.id+key(n)+n.bad;if(!ospfSeen.has(k)){ospfSeen.set(k,1);log(d,n.ifc,'drop',`%OSPF-4-ERRRCV: Received invalid packet from ${n2ip(n.ip)} on ${n.ifc.name}: ${n.bad}`,null,true)}continue}
   if(!old.has(key(n))){log(d,n.ifc,'link',`%OSPF-5-ADJCHG: Process ${d.ospf.pid}, Nbr ${n2ip(rid(n.dev))} on ${n.ifc.name} from LOADING to FULL, Loading Done`);S.flags['ospf:'+d.id+'>'+n.dev.id]=true;emit('flags')}}
  for(const n of d.nbrs||[])if(!n.bad&&!now.some(m=>key(m)===key(n)))log(d,n.ifc,'drop',`%OSPF-5-ADJCHG: Process ${d.ospf.pid}, Nbr ${n2ip(rid(n.dev))} on ${n.ifc.name} from FULL to DOWN, Neighbor Down`,null,true);
  d.nbrs=now}}
function lookup(d,dst){let best=null;const rs=routesOf(d);
 for(const r of rs){if(!same(dst,r.net,r.mask))continue;if(best&&mask2len(r.mask)<=mask2len(best.mask))continue;
  if(r.type==='C'){best=r;continue}
  const c=rs.find(x=>x.type==='C'&&same(r.via,x.net,x.mask));if(c)best={...r,ifc:c.ifc}}
 return best}
function ipOut(d,p,viaIfc){const r=lookup(d,p.dst);
 if(!r){log(d,null,'drop',`${d.name}: no route to ${n2ip(p.dst)}`,{ip:p},true);return false}
 if(!p.src)p.src=r.ifc.ip;const nh=r.via||p.dst;
 if(r.ifc.aclOut&&!aclOk(d,r.ifc.aclOut,p)){log(d,r.ifc,'drop',`ACL ${r.ifc.aclOut} (out) denied`,{ip:p},true);return false}
 return toNh(d,r.ifc,nh,p)}
function toNh(d,f,nh,p){
 if(p.dst===0xffffffff||nh===(f.ip|~f.mask)>>>0){sendFrame(d,f,{src:f.mac,dst:BC,ip:p});return true}
 const e=d.arp.get(nh);if(e&&e.ifc===f){sendFrame(d,f,{src:f.mac,dst:e.mac,ip:p});return true}
 const already=d.pending.some(q=>q.nh===nh);d.pending.push({nh,ifc:f,pkt:p,dl:S.now+1+10*S.hop});
 if(!already)sendFrame(d,f,{src:f.mac,dst:BC,arp:{op:'req',spa:f.ip,sha:f.mac,tpa:nh}});return true}
function forward(d,inF,p,fr){
 p.ttl=(p.ttl||64)-1;
 if(p.ttl<=0){icmpErr(d,inF,p,11);log(d,inF,'drop',`TTL expired at ${d.name}`,fr,true);return}
 const r=lookup(d,p.dst);
 if(!r){log(d,inF,'drop',`${d.name}: no route to ${n2ip(p.dst)}, packet dropped`,fr,true);icmpErr(d,inF,p,3);return}
 if(r.ifc===inF&&!r.via&&false)return;
 if(r.ifc.aclOut&&!aclOk(d,r.ifc.aclOut,p)){log(d,r.ifc,'drop',`ACL ${r.ifc.aclOut} (out on ${r.ifc.name}) denied ${summary({ip:p})}`,fr,true);return}
 const stx=inF.nat==='inside'&&r.ifc.nat==='outside'&&d.nat.statics.find(z=>z.in===p.src&&(!z.proto||p.sport===z.inPort));
 if(stx){p.src=stx.g;if(stx.proto)p.sport=stx.gport}
 else if(d.nat.over&&inF.nat==='inside'&&r.ifc.nat==='outside'&&(!d.nat.list||aclOk(d,d.nat.list,p,true))){
  const port=++d.nat.port;const key=p.icmp?'i'+port:(p.http||p.vty?'t':'u')+port;
  d.nat.table.set(key,{ip:p.src,id:p.icmp?p.icmp.id:0,port:p.sport,t:S.now,pub:r.ifc.ip,dst:p.dst,proto:p.icmp?'icmp':p.http||p.vty?'tcp':'udp'});
  if(p.icmp)p.icmp.id=port;else p.sport=port;p.src=r.ifc.ip}
 toNh(d,r.ifc,r.via||p.dst,p)}
function natKey(p){return p.icmp?'i'+p.icmp.id:(p.http||p.vty?'t':'u')+p.dport}
function icmpErr(d,inF,p,type){if(p.icmp&&p.icmp.type!==8)return;if(!inF.ip)return;
 ipOut(d,{src:inF.ip,dst:p.src,ttl:64,icmp:{type,id:p.icmp?p.icmp.id:0,seq:p.icmp?p.icmp.seq:0,orig:p.dst,code:0},reply:true})}

/* ---------- ACL ---------- */
function aclOk(d,num,p,natUse){const L=d.acls[num];if(!L||!L.length)return true;
 for(const r of L){if(!wcHit(r.src,p.src))continue;
  if(r.ext){if(!wcHit(r.dst,p.dst))continue;const pr=p.icmp?'icmp':p.dns||p.dhcp?'udp':p.http||p.vty?'tcp':'ip';
   if(r.proto!=='ip'&&r.proto!==pr)continue;if(r.port&&r.port!==(p.dport||0))continue}
  r.hits=(r.hits||0)+1;return r.action==='permit'}
 return false}
const wcHit=(w,ip)=>!w||w.any||((ip&~w.wc)>>>0)===((w.ip&~w.wc)>>>0);

/* ---------- local delivery ---------- */
function local(d,f,p){
 if(p.syslog){const L=d.svc.syslog;if(L&&L.on){L.msgs.push({...p.syslog,from:p.src,t:S.now});if(L.msgs.length>300)L.msgs.shift();S.flags['syslog:'+p.syslog.dev]=true;if(p.syslog.synced)S.flags['syslogts:'+p.syslog.dev]=true;emit('flags')}return}
 if(p.ntp){if(p.ntp.ans)return ntpAns(d,p);if(d.svc.ntp&&d.svc.ntp.on)ipOut(d,{src:p.dst,dst:p.src,ttl:64,sport:123,dport:123,ntp:{id:p.ntp.id,ans:1,stratum:d.svc.ntp.stratum||2},reply:true});return}
 if(p.snmp){if(p.snmp.ans){wake('snmp'+p.snmp.id,p.snmp);return}if(!isHostT(d.type)&&d.type!=='isp')snmpAgent(d,p);return}
 if(p.icmp){const c=p.icmp;
  if(c.type===8){ipOut(d,{src:p.dst===0xffffffff?f.ip:p.dst,dst:p.src,ttl:64,icmp:{type:0,id:c.id,seq:c.seq},reply:true});return}
  wake('icmp'+c.id+'.'+c.seq,{type:c.type,from:p.src,ttl:p.ttl});return}
 if(p.dns){if(p.dns.qr){wake('dns'+p.dns.id,p.dns);return}
  if(d.svc.dns&&d.svc.dns.on)return dnsServe(d,p);return rst(d,p)}
 if(p.vty){if(p.vty.ans){wake('vty'+p.vty.id,p.vty);return}
  const V=d.vty,k=p.vty.kind,tr=V.transport,can=d.type==='switch'||d.type==='router'||d.type==='l3switch';let why='';if(d.quiet&&S.now<d.quiet){if(p.atk)return;ipOut(d,{src:p.dst,dst:p.src,ttl:64,sport:p.dport,dport:p.sport,vty:{id:p.vty.id,kind:k,ans:1,ok:false,why:'quiet'},reply:true});return}
  if(!can)why='refused';else if(tr==='none'||tr!=='all'&&tr!==k)why='refused';else if(k==='ssh'&&!d.rsa)why='nokeys';else if(k==='ssh'&&V.login!=='local')why='nologin';
  else if(V.acl&&!aclOk(d,V.acl,p))why='acl';else if(k==='telnet'&&!V.login)why='nopass';else if(V.login==='local'&&!Object.keys(d.users).length)why='nousers';
  if(p.atk){if(why==='acl')log(d,null,'drop',`%SEC_LOGIN-4-ACCESS_DENIED: ${k.toUpperCase()} from ${n2ip(p.src)} refused by access-class ${V.acl}`,null,true);
   else if(!why){const u=d.users[p.vty.user];if(u&&u.secret===p.vty.pass){S.flags['breach:'+d.name]=true;log(d,null,'drop',`%SEC_LOGIN-5-LOGIN_SUCCESS: Login Success [user: ${p.vty.user}] [Source: ${n2ip(p.src)}] [localport: 22]`,null,true)}
    else{loginFail(d,p);S.threat.fails=(S.threat.fails||0)+1;log(d,null,'drop',`%SEC_LOGIN-4-LOGIN_FAILED: Login failed [user: ${p.vty.user}] [Source: ${n2ip(p.src)}] [localport: ${p.dport}] [Reason: Login Authentication Failed]`,null,true)}}
   return}
  ipOut(d,{src:p.dst,dst:p.src,ttl:64,sport:p.dport,dport:p.sport,vty:{id:p.vty.id,kind:k,ans:1,ok:!why,why,login:V.login},reply:true});return}
 if(p.http){if(p.http.status!==undefined||p.rst){wake('http'+p.http.id,p);return}
  if((d.type==='router'||d.type==='l3switch'||d.type==='switch')&&p.dport===443){const A=d.https?restconf(d,p):null;ipOut(d,{src:p.dst,dst:p.src,ttl:64,sport:443,dport:p.sport,http:A?{id:p.http.id,status:A.status,title:'RESTCONF',body:'',json:A.json}:{id:p.http.id,status:0,refused:true},reply:true,rst:!A});return}
  if(d.svc.web&&d.svc.web.on){const w=d.svc.web;const A=w.app?webApp(d,p):null;ipOut(d,{src:p.dst,dst:p.src,ttl:64,sport:80,dport:p.sport,http:{id:p.http.id,status:A?A.status:200,title:A&&A.title||w.title,body:A&&A.body!==undefined?A.body:w.body,host:p.http.host,app:A?A.app:null},reply:true});return}
  ipOut(d,{src:p.dst,dst:p.src,ttl:64,dport:p.sport,http:{id:p.http.id,status:0,refused:true},reply:true,rst:true});return}}
function rst(d,p){}
function wake(k,v){const w=S.waiters.get(k);if(w){S.waiters.delete(k);w.res(v)}}
function wait(k,t){return new Promise(res=>S.waiters.set(k,{res,dl:S.now+t}))}

/* ---------- DHCP ---------- */
function dhcpServe(d,f,p){const m=p.dhcp;if(m.op!=='discover'&&m.op!=='request')return false;
 let pools=d.pools;if(d.svc.dhcp&&d.svc.dhcp.on)pools=pools.concat(d.svc.dhcp.pools);if(!pools.length)return false;
 const ref=m.giaddr||f.ip;const pool=pools.find(x=>x.net!==undefined&&x.mask&&same(ref,x.net,x.mask));
 if(!pool){if(m.giaddr)log(d,f,'drop',`DHCP: no pool for subnet of ${n2ip(m.giaddr)}`);return true}
 pool.leases=pool.leases||{};let ip=pool.leases[m.chaddr];
 if(!ip||m.op==='discover'&&!ip){}
 if(!ip){const used=new Set(Object.values(pool.leases));const lo=pool.start?pool.start:pool.net+1;const hi=pool.end?pool.end:((pool.net|~pool.mask)>>>0)-1;
  for(let a=lo;a<=hi;a++){if(used.has(a)||a===pool.gw||l3ifs(d).some(x=>x.ip===a)||excluded(d,a))continue;ip=a;break}
  if(!ip){log(d,f,'drop','DHCP pool '+(pool.name||'')+' is exhausted');return true}}
 if(m.op==='request'&&m.sid&&m.sid!==(f.ip||0)&&!(m.giaddr&&m.sid===f.ip))return true;
 const op=m.op==='discover'?'offer':m.op==='request'?'ack':null;if(!op)return true;
 if(op==='ack'){pool.leases[m.chaddr]=ip;pool.hosts=pool.hosts||{};pool.hosts[m.chaddr]=m.host||''}
 const msg={op,xid:m.xid,chaddr:m.chaddr,yiaddr:ip,mask:pool.mask,gw:pool.gw||0,dns:pool.dns||0,server:f.ip||0,giaddr:m.giaddr||0,relayed:!!m.giaddr};
 if(m.giaddr){ipOut(d,{src:f.ip,dst:m.giaddr,ttl:64,sport:67,dport:67,dhcp:msg});}
 else sendFrame(d,f,{src:f.mac,dst:BC,ip:{src:f.ip||0,dst:0xffffffff,ttl:64,sport:67,dport:68,dhcp:msg}});
 return true}
function excluded(d,a){for(const e of d.excl)if(a>=e[0]&&a<=e[1])return true;if(d.svc.dhcp)for(const e of(d.svc.dhcp.excl||[]))if(a>=e[0]&&a<=e[1])return true;return false}
function dhcpStart(d,f){f=f||d.ifs[0];if(!linkUp(f))return;
 const xid=(Math.random()*1e9)|0;d.dhcpState={xid,ifc:f,t:S.now,phase:'discover'};
 if(d.type!=='router'){f.ip=0;f.mask=0;d.gw=0;d.arp.clear();if(d.dhcp)d.dns=0}
 log(d,f,'dhcp',`${d.name} ${f.name}: DHCP DISCOVER (looking for a server)`);
 sendFrame(d,f,{src:f.mac,dst:BC,ip:{src:0,dst:0xffffffff,ttl:64,sport:68,dport:67,dhcp:{op:'discover',xid,chaddr:f.mac,host:d.name}}});
 later(2+36*S.hop,()=>{if(d.dhcpState&&d.dhcpState.xid===xid&&d.dhcpState.phase!=='bound'){
  if(isHostT(d.type)){f.ip=ip2n('169.254.'+(1+(f.mac.charCodeAt(13)%250))+'.'+(1+(f.mac.charCodeAt(16)%250)));f.mask=len2mask(16);d.gw=0}
  d.dhcpState.phase='failed';log(d,f,'drop',`${d.name}: no DHCP server answered${isHostT(d.type)?', using APIPA '+n2ip(f.ip):''}`,null,true);emit('dhcp',d)}})}
function dhcpClient(d,f,p){const m=p.dhcp,st=d.dhcpState;if(!st||m.xid!==st.xid||m.chaddr!==f.mac)return;
 if(m.op==='offer'&&st.phase==='discover'){st.phase='request';
  sendFrame(d,f,{src:f.mac,dst:BC,ip:{src:0,dst:0xffffffff,ttl:64,sport:68,dport:67,dhcp:{op:'request',xid:st.xid,chaddr:f.mac,req:m.yiaddr,sid:m.server,host:d.name}}})}
 else if(m.op==='ack'&&st.phase==='request'){st.phase='bound';f.ip=m.yiaddr;f.mask=m.mask;
  if(d.type==='router'){if(m.gw&&!d.routes.some(r=>r.net===0&&r.mask===0))d.routes.push({net:0,mask:0,via:m.gw,dhcp:true})}else{d.gw=m.gw;d.dns=m.dns}
  d.dhcpSrv=m.server;log(d,f,'dhcp',`${d.name} got ${n2ip(m.yiaddr)}/${mask2len(m.mask)} from DHCP server ${n2ip(m.server)}`);emit('dhcp',d);S.flags['dhcp:'+d.name]=true}}

/* ---------- DNS ---------- */
function dnsServe(d,p){const q=p.dns.q.toLowerCase().replace(/\.$/,'');const s=d.svc.dns;let a=null;if(S.threat.dnslog)log(d,null,'dns',`DNS query ${q} (A) from ${n2ip(p.src)}`);
 const rec=(s.records||[]).find(r=>r.name.toLowerCase()===q);if(rec)a=ip2n(rec.ip);
 const answer=a=>ipOut(d,{src:p.dst,dst:p.src,ttl:64,sport:53,dport:p.sport,dns:{id:p.dns.id,q:p.dns.q,qr:1,a},reply:true});
 if(a!==null||!s.fwd)return answer(a);
 const id=S.seq++;ipOut(d,{dst:s.fwd,ttl:64,sport:5353,dport:53,dns:{id,q}});
 wait('dns'+id,1+30*S.hop).then(r=>answer(r&&r.a?r.a:null))}

/* ---------- ISP / Internet ---------- */
const NET_HOSTS={'8.8.8.8':{name:'dns.google',dns:1},'1.1.1.1':{name:'one.one.one.one',dns:1},
 '93.184.216.34':{name:'example.com',web:{title:'Example Domain',body:'This domain is for use in illustrative examples in documents. You reached it through your own network, the router\'s NAT, and the ISP.'}},
 '104.21.48.10':{name:'moosa.tv',web:{title:'moosa.tv',body:'Learning, built to be explored. Your packet crossed the office LAN, the core switch, the edge router (NAT) and the ISP to get here.'}},
 '142.250.1.100':{name:'www.google.com',web:{title:'Search',body:'A search page served from the public Internet.'}},
 '198.51.100.200':{name:'cdn-update.xyz',web:{title:'200 OK',body:'{"task":"sleep","next":4}'}}};
const PUBLIC_DNS={'example.com':'93.184.216.34','www.example.com':'93.184.216.34','moosa.tv':'104.21.48.10','www.moosa.tv':'104.21.48.10','google.com':'142.250.1.100','www.google.com':'142.250.1.100','dns.google':'8.8.8.8','cdn-update.xyz':'198.51.100.200'};
function ispRx(d,f,p){
 if(isPrivate(p.src)){log(d,f,'drop',`ISP dropped a packet from private address ${n2ip(p.src)}: private IPs are not routable on the Internet (configure NAT)`,{ip:p},true);S.flags.ispPrivateDrop=(S.flags.ispPrivateDrop||0)+1;return}
 const h=NET_HOSTS[n2ip(p.dst)];
 const reply=q=>later(.25,()=>toNh(d,f,p.src,{...q,ttl:52,reply:true}));
 if(!h){if(p.icmp&&p.icmp.type===8)reply({src:ip2n('198.51.100.1'),dst:p.src,icmp:{type:3,id:p.icmp.id,seq:p.icmp.seq}});return}
 const ttl=(p.ttl||64);
 if(p.icmp&&p.icmp.type===8){if(ttl<=1)return reply({src:f.ip,dst:p.src,icmp:{type:11,id:p.icmp.id,seq:p.icmp.seq}});
  if(ttl<=2)return reply({src:ip2n('198.51.100.1'),dst:p.src,icmp:{type:11,id:p.icmp.id,seq:p.icmp.seq}});
  return reply({src:p.dst,dst:p.src,icmp:{type:0,id:p.icmp.id,seq:p.icmp.seq}})}
 if(p.dns&&h.dns){const q=p.dns.q.toLowerCase().replace(/\.$/,'');const a=PUBLIC_DNS[q];return reply({src:p.dst,dst:p.src,sport:53,dport:p.sport,dns:{id:p.dns.id,q:p.dns.q,qr:1,a:a?ip2n(a):null}})}
 if(p.http){if(h.web)return reply({src:p.dst,dst:p.src,sport:80,dport:p.sport,http:{id:p.http.id,status:200,title:h.web.title,body:h.web.body,host:p.http.host}});
  return reply({src:p.dst,dst:p.src,dport:p.sport,http:{id:p.http.id,status:0,refused:true},rst:true})}}

/* ---------- host-originated operations ---------- */
function srcFor(d,dst){const r=lookup(d,dst);return r?r.ifc.ip:0}
async function ping(d,dst,o={}){const id=S.seq++&0xffff,seq=o.seq||1;
 const src=srcFor(d,dst);if(!src)return{err:'noroute'};
 const ok=ipOut(d,{src,dst,ttl:o.ttl||64,icmp:{type:8,id,seq}});if(!ok)return{err:'noroute'};
 const t0=S.now;const r=await wait('icmp'+id+'.'+seq,o.timeout||(1+32*S.hop));
 if(!r)return{err:'timeout'};if(r.type===0){S.flags['ping:'+d.name+'>'+n2ip(dst)]=true;S.flags['pingok:'+d.name]=true}
 return{type:r.type,from:r.from,rtt:Math.max(1,Math.round((S.now-t0)*1000/Math.max(1,S.speed)/4)),ttl:r.ttl}}
async function resolve(d,name){name=name.trim().toLowerCase();if(isHostT(d.type)&&!d.ifs.some(f=>linkUp(f)))return{err:'down'};const n=ip2n(name);if(n!==null)return{ip:n};
 if(!d.dns)return{err:'nodns'};const id=S.seq++;const src=srcFor(d,d.dns);if(!src)return{err:'noroute'};
 ipOut(d,{src,dst:d.dns,ttl:64,sport:49152+(id%1000),dport:53,dns:{id,q:name}});const r=await wait('dns'+id,1+50*S.hop);
 if(!r)return{err:'timeout'};if(!r.a)return{err:'nx'};S.flags['dns:'+d.name+':'+name]=true;return{ip:r.a,server:d.dns}}
async function http(d,url,opt){opt=opt||{};const tls=/^https:/i.test(url);let host=url.replace(/^https?:\/\//,'').split('/')[0];const path='/'+url.replace(/^https?:\/\//,'').split('/').slice(1).join('/');
 const r=await resolve(d,host);if(r.err)return r;const id=S.seq++;const src=srcFor(d,r.ip);if(!src)return{err:'noroute'};
 ipOut(d,{src,dst:r.ip,ttl:64,sport:50000+(id%9000),dport:tls?443:80,http:{id,host,path,method:(opt.method||'GET').toUpperCase(),body:opt.body,auth:opt.auth,tls}});const a=await wait('http'+id,1+80*S.hop);
 if(!a)return{err:'timeout',ip:r.ip};if(a.http.refused)return{err:'refused',ip:r.ip};
 S.flags['http:'+d.name+':'+host.toLowerCase()]=true;return{ok:true,ip:r.ip,title:a.http.title,body:a.http.body,app:a.http.app||null,status:a.http.status,json:a.http.json}}

async function vtyOpen(d,ip,kind){const id=S.seq++;const src=srcFor(d,ip);if(!src)return{err:'noroute'};
 ipOut(d,{src,dst:ip,ttl:64,sport:40000+(id%9000),dport:kind==='ssh'?22:23,vty:{id,kind}});const a=await wait('vty'+id,1+60*S.hop);
 if(!a)return{err:'timeout'};const t=S.devs.find(x=>l3ifs(x).some(f=>f.ip===ip));return{...a,dev:t}}

/* ---------- IPv6: addresses, SLAAC, neighbor discovery, static routing ---------- */
const ALL6=(1n<<128n)-1n;
function parse6(s){s=String(s||'').trim().toLowerCase();if(!s.includes(':'))return null;s=s.replace(/%.*$/,'');const dc=s.split('::');if(dc.length>2)return null;
 const g=x=>x?x.split(':'):[];const h=g(dc[0]),t=dc.length===2?g(dc[1]):[];if(dc.length===1&&h.length!==8)return null;if(h.length+t.length>(dc.length===2?7:8))return null;
 const all=[...h,...Array(8-h.length-t.length).fill('0'),...t];let n=0n;for(const x of all){if(!/^[0-9a-f]{1,4}$/.test(x))return null;n=(n<<16n)|BigInt(parseInt(x,16))}return n}
function fmt6(n){const g=[];for(let i=7;i>=0;i--)g.push(Number((n>>BigInt(i*16))&0xffffn).toString(16));let bs=-1,bl=0;
 for(let i=0;i<8;){if(g[i]==='0'){let j=i;while(j<8&&g[j]==='0')j++;if(j-i>bl&&j-i>1){bs=i;bl=j-i}i=j}else i++}
 if(bs<0)return g.join(':');return g.slice(0,bs).join(':')+'::'+g.slice(bs+bl).join(':')}
function parse6p(s){const m=String(s||'').match(/^([0-9a-fA-F:]+)\/(\d{1,3})$/);if(!m||+m[2]>128)return null;const a=parse6(m[1]);return a===null?null:{a,len:+m[2]}}
const mask6=l=>l<=0?0n:ALL6^((1n<<BigInt(128-l))-1n);
const net6=(a,l)=>a&mask6(l);
function eui64(mac){const b=mac.split(':').map(x=>parseInt(x,16));b[0]^=2;const e=[...b.slice(0,3),0xff,0xfe,...b.slice(3)];let n=0n;for(const x of e)n=(n<<8n)|BigInt(x);return n}
const llOf=f=>(0xfe80n<<112n)|eui64(f.mac);
const isLL=a=>(a>>118n)===(0xfe80n>>6n);
const ALLNODES=parse6('ff02::1'),ALLRTR=parse6('ff02::2');
const v6on=f=>isHostT(f.dev.type)?f.kind!=='wifi'||!!f.link:!!(f.v6en||f.v6&&f.v6.length);
function addrs6(f){if(!f||!v6on(f))return[];const L=[{a:llOf(f),len:64,ll:true}];for(const x of f.v6||[])L.push(x);if(f.slaac)L.push(f.slaac);return L}
const glob6=f=>addrs6(f).filter(x=>!x.ll);
const isMine6=(d,a)=>l3ifs(d).some(f=>addrs6(f).some(x=>x.a===a));
function sum6(p){const c=p.icmp6,s=fmt6(p.src),t=fmt6(p.dst);
 return{echo:`ICMPv6 Echo request ${s} → ${t}`,reply:`ICMPv6 Echo reply ${s} → ${t}`,ns:`NDP Neighbor Solicitation: who has ${fmt6(c.target||0n)}?`,na:`NDP Neighbor Advertisement: ${fmt6(c.target||0n)} is here`,
  rs:`NDP Router Solicitation from ${s}`,ra:`NDP Router Advertisement from ${s}`+(c.prefixes&&c.prefixes.length?`: prefix ${c.prefixes.map(x=>fmt6(x.p)+'/'+x.len).join(', ')}`:''),
  unreach:`ICMPv6 Destination unreachable ${s} → ${t}`,timex:`ICMPv6 Time exceeded ${s} → ${t}`}[c.type]||`IPv6 ${s} → ${t}`}
function routes6(d){const r=[];
 for(const f of l3ifs(d)){if(!ifUp(f))continue;for(const x of glob6(f)){const p=net6(x.a,x.len);if(!r.some(z=>z.type==='C'&&z.p===p&&z.len===x.len))r.push({p,len:x.len,ifc:f,type:'C'});r.push({p:x.a,len:128,ifc:f,type:'L'})}}
 for(const s of d.r6){let ifc=s.ifName?l3ifs(d).find(f=>f.name===s.ifName):null;if(!ifc&&s.via!==undefined&&!isLL(s.via)){const c=r.find(z=>z.type==='C'&&net6(s.via,z.len)===z.p);ifc=c&&c.ifc}
  if(ifc&&ifUp(ifc))r.push({p:s.p,len:s.len,via:s.via,ifc,type:'S'})}
 if(!d.v6route&&d.gw6&&ifUp(d.gw6.ifc))r.push({p:0n,len:0,via:d.gw6.a,ifc:d.gw6.ifc,type:'ND'});
 return r}
function lookup6(d,dst){let b=null;for(const r of routes6(d)){if(r.type==='L')continue;if(net6(dst,r.len)!==r.p)continue;if(!b||r.len>b.len)b=r}return b}
function src6For(d,dst,ifc){if(isLL(dst)&&ifc)return llOf(ifc);const r=lookup6(d,dst);if(!r)return null;const G=glob6(r.ifc);return(G.find(x=>net6(x.a,x.len)===net6(dst,x.len))||G[0]||{a:llOf(r.ifc)}).a}
function send6(d,f,p,mac){sendFrame(d,f,{src:f.mac,dst:mac||BC,ip6:p})}
function out6(d,p,inF){const r=lookup6(d,p.dst);
 if(!r){log(d,inF||null,'drop',`${d.name}: no IPv6 route to ${fmt6(p.dst)}, packet dropped`,{ip6:p},true);if(inF)err6(d,inF,p,'unreach');return false}
 if(p.src===undefined||p.src===null)p.src=src6For(d,p.dst)||llOf(r.ifc);
 const nh=r.via!==undefined?r.via:p.dst;const e=d.nd.get(nh);if(e&&e.ifc===r.ifc){send6(d,r.ifc,p,e.mac);return true}
 const already=d.pend6.some(q=>q.nh===nh);d.pend6.push({nh,ifc:r.ifc,pkt:p,dl:S.now+1+10*S.hop});
 if(!already){const src=glob6(r.ifc).find(x=>net6(x.a,x.len)===net6(nh,x.len));send6(d,r.ifc,{src:src?src.a:llOf(r.ifc),dst:(parse6('ff02::1:ff00:0')|(nh&0xffffffn)),hl:255,icmp6:{type:'ns',target:nh}})}return true}
function err6(d,inF,p,type){if(p.icmp6&&p.icmp6.type!=='echo')return;const src=(glob6(inF)[0]||{a:llOf(inF)}).a;out6(d,{src,dst:p.src,hl:64,icmp6:{type,orig:p.icmp6?{id:p.icmp6.id,seq:p.icmp6.seq}:null}})}
function v6rx(d,f,fr){const p=fr.ip6,c=p.icmp6||{};if(!v6on(f))return;
 if(c.type==='ns'){if(addrs6(f).some(x=>x.a===c.target)){if(!isLL(p.src)||true)d.nd.set(p.src,{mac:fr.src,ifc:f,t:S.now});flush6(d,p.src);send6(d,f,{src:c.target,dst:p.src,hl:255,icmp6:{type:'na',target:c.target}},fr.src)}return}
 if(c.type==='na'){d.nd.set(c.target,{mac:fr.src,ifc:f,t:S.now});flush6(d,c.target);return}
 if(c.type==='rs'){if(d.v6route&&glob6(f).length)sendRA(d,f);return}
 if(c.type==='ra'){if(d.v6route||!isHostT(d.type))return;d.nd.set(p.src,{mac:fr.src,ifc:f,t:S.now});const old=d.gw6;d.gw6={a:p.src,ifc:f};
  const px=(c.prefixes||[]).find(x=>x.len===64);if(px){const a=px.p|eui64(f.mac);if(!f.slaac||f.slaac.a!==a){f.slaac={a,len:64,auto:true};S.flags['slaac:'+d.name]=true;log(d,f,'link',`SLAAC: ${d.name} built ${fmt6(a)}/64 from the router's prefix and its own MAC (EUI-64)`);emit('cfg',d)}}
  else if(!px&&f.slaac&&!(c.prefixes||[]).length){f.slaac=null;emit('cfg',d)}
  if(!old||old.a!==p.src)emit('cfg',d);return}
 if(p.dst===ALLNODES||isMine6(d,p.dst))return local6(d,f,p);
 if(d.v6route){p.hl=(p.hl||64)-1;if(p.hl<=0){log(d,f,'drop',`IPv6 hop limit expired at ${d.name}`,fr,true);return err6(d,f,p,'timex')}return out6(d,p,f)}}
function flush6(d,a){const keep=[];for(const q of d.pend6){const e=d.nd.get(q.nh);if(q.nh===a&&e){send6(d,q.ifc,q.pkt,e.mac)}else keep.push(q)}d.pend6=keep}
function local6(d,f,p){const c=p.icmp6;
 if(c.type==='echo'){out6(d,{src:p.dst===ALLNODES?llOf(f):p.dst,dst:p.src,hl:64,icmp6:{type:'reply',id:c.id,seq:c.seq}});return}
 if(c.type==='reply'){wake('icmp6'+c.id+'.'+c.seq,{type:'reply',from:p.src,hl:p.hl});return}
 if((c.type==='unreach'||c.type==='timex')&&c.orig){wake('icmp6'+c.orig.id+'.'+c.orig.seq,{type:c.type,from:p.src,hl:p.hl})}}
function sendRS(d,f){if(!linkUp(f)||!v6on(f))return;send6(d,f,{src:llOf(f),dst:ALLRTR,hl:255,icmp6:{type:'rs'}})}
function sendRA(d,f){const P=glob6(f).filter(x=>x.len===64&&!x.auto).map(x=>({p:net6(x.a,64),len:64}));send6(d,f,{src:llOf(f),dst:ALLNODES,hl:255,icmp6:{type:'ra',prefixes:P}})}
const raSig=new Map();
function v6Watch(){for(const d of S.devs){if(!d.v6route)continue;for(const f of l3ifs(d)){if(!ifUp(f)||!glob6(f).length){raSig.delete(f);continue}
 const sig=glob6(f).map(x=>fmt6(x.a)+'/'+x.len).join(',');const o=raSig.get(f);if(!o||o.sig!==sig||S.now-o.t>30){raSig.set(f,{sig,t:S.now});sendRA(d,f)}}}}
async function ping6(d,dst,o={}){const id=S.seq++&0xffff,seq=o.seq||1;
 if(!lookup6(d,dst))return{err:'noroute'};const ok=out6(d,{src:null,dst,hl:o.hl||64,icmp6:{type:'echo',id,seq}});if(!ok)return{err:'noroute'};
 const t0=S.now;const r=await wait('icmp6'+id+'.'+seq,o.timeout||(1+32*S.hop));if(!r)return{err:'timeout'};
 if(r.type==='reply'){const t=S.devs.find(x=>isMine6(x,dst));S.flags['ping6:'+d.name+'>'+(t?t.name:fmt6(dst))]=true}
 return{type:r.type,from:r.from,hl:r.hl,rtt:Math.max(1,Math.round((S.now-t0)*1000/Math.max(1,S.speed)/4))}}

/* ---------- Wi-Fi ---------- */
function wifiJoin(lap,ssid,pass){const w=lap.ifs.find(f=>f.kind==='wifi');if(!w)return 'No Wi-Fi adapter.';
 if(w.link)disconnect(w);lap.wcfg.ssid=ssid;lap.wcfg.pass=pass;
 const ap=S.devs.find(d=>d.type==='ap'&&d.wifi.on&&d.wifi.ssid&&d.wifi.ssid===ssid);
 if(!ap){lap.wcfg.state='notfound';emit('links');return `Network "${ssid}" not found.`}
 if(!linkUp(ap.ifs[0])){}
 if((ap.wifi.pass||'')!==(pass||'')){lap.wcfg.state='badpass';log(lap,w,'drop',`Wi-Fi: wrong password for "${ssid}"`,null,true);emit('links');return 'Wrong password.'}
 const r=mkIf(ap,'wlan-'+lap.name,'wifi');r.sw=null;ap.ifs.push(r);
 const L={a:r,b:w,kind:'wifi',id:'L'+(S.seq++)};r.link=L;w.link=L;S.links.push(L);lap.wcfg.state='connected';
 log(lap,w,'link',`${lap.name} joined Wi-Fi "${ssid}" on ${ap.name}`);onLinkChange(w);emit('links');return null}
function scan(){return S.devs.filter(d=>d.type==='ap'&&d.wifi.on&&d.wifi.ssid).map(d=>({ssid:d.wifi.ssid,secure:!!d.wifi.pass,ap:d.name}))}

function reset(){ospfSeen=new Map();S.threat={on:false,actors:[],ev:[],dnslog:false};hsrpAct.clear();raSig.clear();S.devs=[];S.links=[];S.ev=[];S.vis=[];S.log=[];S.cap=[];S.now=0;S.flags={};S.waiters.clear();emit('reset')}

return{S,BC,ip2n,n2ip,len2mask,mask2len,validMask,same,net,isPrivate,mkDev,dev,ifByName,normIf,svi,l3ifs,ifUp,linkUp,peer,carries,connect,disconnect,
 tick,later,log,summary,vtyOpen,loginFail,macAtLeast,sqlWhere,webApp,threatTick,clockStr,sevOf,ntpWatch,snmpReq,arpAttack,vlRange,parse6,parse6p,fmt6,net6,eui64,llOf,isLL,addrs6,glob6,routes6,lookup6,ping6,sendRS,v6Watch,isMine6,hsrpWatch,fwMatch,aclOk,sub,stpRun,bmac,nbrsOf,ospfIfs,rid,ospfWatch,wiringNote,cableBad,proto,routesOf,lookup,ping,resolve,http,dhcpStart,wifiJoin,scan,reset,isSwitchT,isHostT,NET_HOSTS,PUBLIC_DNS,wait,ipOut,srcFor,
 on:f=>S.listeners.push(f),emit}
})();
