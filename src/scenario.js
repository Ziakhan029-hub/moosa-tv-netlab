/* ===== Office network scenario + missions ===== */
const SC=(()=>{const{ip2n:I,len2mask:M}=NL;
function setIp(f,ip,len){f.ip=I(ip);f.mask=M(len)}
function host(d,ip,len,gw,dns){setIp(d.ifs[0],ip,len);d.gw=I(gw);d.dns=dns?I(dns):0;d.dhcp=false}
function acc(d,name,v){const f=NL.ifByName(d,name);f.sw.mode='access';f.sw.vlan=v;return f}
function trunk(d,name){const f=NL.ifByName(d,name);f.sw.mode='trunk';return f}
function link(a,an,b,bn,k){const e=NL.connect(NL.ifByName(a,an),NL.ifByName(b,bn),k||'cu');if(e)console.warn(e)}

function build(){NL.reset();const D=NL.mkDev;
 const ont=D('isp','ISP-ONT',{label:'Fiber from ISP'});
 const fw=D('firewall','FW1');fw.fw.def='stateful';
 const r1=D('router','R1');const core=D('l3switch','CORE');const a1=D('switch','ASW1');const a2=D('switch','ASW2');
 const dh=D('server','SRV-DNS');const web=D('server','SRV-WEB');
 const p1=D('pc','STAFF-PC1'),p2=D('pc','STAFF-PC2'),p3=D('pc','STAFF-PC3'),rec=D('pc','RECEPTION'),gpc=D('pc','GUEST-KIOSK');
 const pr=D('printer','PRINTER');D('pc','SPARE-PC',{label:'Spare PC (unplugged)'});const ap=D('ap','AP1');const lap=D('laptop','LAPTOP');
 // R1
 const g0=NL.ifByName(r1,'Gi0/0'),g1=NL.ifByName(r1,'Gi0/1');
 setIp(g0,'203.0.113.2',30);g0.admin=true;g0.nat='outside';g0.desc='To FW1 / ISP';
 setIp(g1,'10.0.0.1',30);g1.admin=true;g1.nat='inside';g1.desc='To CORE';
 r1.routes.push({net:I('10.0.0.0'),mask:M(8),via:I('10.0.0.2')},{net:0,mask:0,via:I('203.0.113.1')});
 r1.acls[1]=[{action:'permit',src:{ip:I('10.0.0.0'),wc:I('0.255.255.255')}}];r1.nat.over=true;r1.nat.list=1;r1.nat.ifc='Gi0/0';
 // CORE
 for(const[v,n]of[[10,'STAFF'],[20,'GUEST'],[99,'SERVERS']])core.vlans.set(v,n);
 const s10=NL.svi(core,10,1),s20=NL.svi(core,20,1),s99=NL.svi(core,99,1);
 setIp(s10,'10.0.10.1',24);setIp(s20,'10.0.20.1',24);setIp(s99,'10.0.99.1',24);s10.helper=I('10.0.99.10');s20.helper=I('10.0.99.10');
 const up=NL.ifByName(core,'Gi1/0/20');up.sw=null;setIp(up,'10.0.0.2',30);up.desc='Routed link to R1';
 core.routes.push({net:0,mask:0,via:I('10.0.0.1')});
 trunk(core,'Gi1/0/1').desc='ASW1 uplink';trunk(core,'Gi1/0/21').desc='ASW2 fiber uplink';
 acc(core,'Gi1/0/10',99).desc='SRV-DNS';acc(core,'Gi1/0/11',99).desc='SRV-WEB';
 // access switches
 for(const s of[a1,a2]){s.vlans.set(10,'STAFF');s.vlans.set(20,'GUEST');setIp(NL.svi(s,1,1),s===a1?'10.0.1.11':'10.0.1.12',24)}
 trunk(a1,'Gi0/1');trunk(a2,'Gi0/2');
 for(let i=1;i<=12;i++)acc(a1,'Fa0/'+i,10);for(let i=13;i<=24;i++)acc(a1,'Fa0/'+i,20);
 for(let i=1;i<=12;i++)acc(a2,'Fa0/'+i,10);for(let i=13;i<=24;i++)acc(a2,'Fa0/'+i,20);
 // servers
 host(dh,'10.0.99.10',24,'10.0.99.1','10.0.99.10');host(web,'10.0.99.20',24,'10.0.99.1','10.0.99.10');
 dh.svc.dhcp={on:true,excl:[],pools:[
  {name:'STAFF',net:I('10.0.10.0'),mask:M(24),gw:I('10.0.10.1'),dns:I('10.0.99.10'),start:I('10.0.10.100'),end:I('10.0.10.199')},
  {name:'GUEST',net:I('10.0.20.0'),mask:M(24),gw:I('10.0.20.1'),dns:I('8.8.8.8'),start:I('10.0.20.100'),end:I('10.0.20.199')}]};
 dh.svc.dns={on:true,fwd:I('8.8.8.8'),records:[{name:'intranet.moosa.local',ip:'10.0.99.20'},{name:'printer.moosa.local',ip:'10.0.10.50'},{name:'dns.moosa.local',ip:'10.0.99.10'}]};
 dh.svc.syslog={on:true,msgs:[]};
 web.svc.web_app=null;dh.svc.ntp={on:true,stratum:2};
 web.svc.web={on:true,app:{debug:true,patched:{sqli:false,xss:false},users:[{id:1,username:'admin',password:'Adm1n#2026!',role:'administrator'},{id:2,username:'teacher1',password:'Teach-2026',role:'staff'},{id:3,username:'office',password:'Front-desk1',role:'staff'}],notices:['Exam timetable for Grade 10 is on the board','Staff meeting moved to Thursday','New timetable for the summer term','Printer on floor 1 is fixed','Parents evening: 18 December']},title:'Moosa Academy Intranet',body:'Welcome to the staff intranet. Timetables, the lesson library and the IT helpdesk all live here. This page is served by SRV-WEB at 10.0.99.20 in the SERVERS VLAN.'};
 for(const p of[p1,p2,p3,rec,gpc,lap])p.dhcp=true;
 host(pr,'10.0.10.50',24,'10.0.10.1','10.0.99.10');
 ap.wifi.ssid='Moosa-Guest';ap.wifi.pass='welcome2026';
 // cabling
 link(ont,'LAN',fw,'outside');link(fw,'inside',r1,'Gi0/0');link(r1,'Gi0/1',core,'Gi1/0/20');
 link(core,'Gi1/0/1',a1,'Gi0/1');link(core,'Gi1/0/21',a2,'Gi0/2','fiber');
 link(core,'Gi1/0/10',dh,'eth0');link(core,'Gi1/0/11',web,'eth0');
 link(a1,'Fa0/1',p1,'eth0');link(a1,'Fa0/2',p2,'eth0');link(a1,'Fa0/3',p3,'eth0');link(a1,'Fa0/13',gpc,'eth0');link(a1,'Fa0/24',ap,'eth0');
 link(a2,'Fa0/1',rec,'eth0');link(a2,'Fa0/2',pr,'eth0');
 return{ont,fw,r1,core,a1,a2,dh,web,p1,p2,p3,rec,gpc,pr,ap,lap}}

const d=n=>NL.dev(n);
function ios(n,lines){const x=NL.dev(n),so={mode:'config',ifs:[],pool:null,vlan:null,hist:[],busy:false};for(const l of lines)CLI.run(x,l,()=>{},false,so);x.saved=true}
const renew=(...ns)=>ns.forEach(n=>{const x=NL.dev(n);x.ifs[0].ip=0;x.ifs[0].mask=0;x.gw=0;x.arp.clear();NL.dhcpStart(x,x.ifs[0])});
const web=(n,h)=>F('http:'+n+':'+(h||'intranet.moosa.local'));
let lastFault='';
const FAULTS=[
 {id:'shut',who:'Staff office',story:'Ayesha on STAFF-PC2: "My PC says No network since this morning. The cable is plugged in, I checked."',goal:'STAFF-PC2 opens intranet.moosa.local',ok:()=>web('STAFF-PC2'),root:()=>NL.ifByName(d('ASW1'),'Fa0/2').admin,
  brk(){ios('ASW1',['interface Fa0/2','shutdown']);renew('STAFF-PC2')},hints:['Start at the PC: ipconfig. No address and the link is down?','Follow the cable to the switch port. What does show ip interface brief say about it?','The port was shut down by hand: interface Fa0/2, no shutdown.']},
 {id:'vlan',who:'Staff office',story:'Ayesha on STAFF-PC2: "The intranet does not open, but Google works. My address looks different from my colleagues\'."',goal:'STAFF-PC2 has a 10.0.10.x address and opens intranet.moosa.local',ok:()=>inNet('STAFF-PC2','10.0.10.')&&web('STAFF-PC2'),root:()=>NL.ifByName(d('ASW1'),'Fa0/2').sw.vlan===10,
  brk(){ios('ASW1',['interface Fa0/2','switchport access vlan 20']);renew('STAFF-PC2')},hints:['Compare ipconfig on STAFF-PC2 with STAFF-PC1. Which subnet is it in?','10.0.20.x is the guest VLAN. Which VLAN is its switch port in? show vlan brief on ASW1.','interface Fa0/2, switchport access vlan 10, then ipconfig /renew on the PC.']},
 {id:'helper',who:'Staff office',story:'All three staff PCs show a 169.254 address or none at all after a power cut. The guest kiosk still works.',goal:'STAFF-PC1 gets a 10.0.10.x address and opens the intranet',ok:()=>inNet('STAFF-PC1','10.0.10.')&&web('STAFF-PC1'),root:()=>{const v=d('CORE').svis.get(10);return !!v&&v.helper===NL.ip2n('10.0.99.10')},
  brk(){ios('CORE',['interface Vlan10','no ip helper-address 10.0.99.10']);renew('STAFF-PC1','STAFF-PC2','STAFF-PC3')},hints:['The DHCP server is in another VLAN. How do DHCP broadcasts get there?','Compare interface Vlan10 and Vlan20 on CORE: show running-config.','interface Vlan10, ip helper-address 10.0.99.10, then ipconfig /renew.']},
 {id:'dns',who:'Staff office',story:'STAFF-PC1: "intranet.moosa.local just spins and times out. Other websites are fine."',goal:'STAFF-PC1 opens intranet.moosa.local',ok:()=>web('STAFF-PC1'),root:()=>d('SRV-DNS').svc.dns.records.some(r=>r.name==='intranet.moosa.local'&&r.ip==='10.0.99.20'),
  brk(){d('SRV-DNS').svc.dns.records.find(r=>r.name==='intranet.moosa.local').ip='10.0.99.21'},hints:['nslookup intranet.moosa.local on the PC. Is that the web server\'s address?','SRV-WEB has 10.0.99.20. Look at the DNS records on SRV-DNS (Services tab).','Fix the A record for intranet.moosa.local to 10.0.99.20.']},
 {id:'defroute',who:'Everyone',story:'Nobody can reach the Internet. The intranet still works for everyone.',goal:'STAFF-PC1 opens example.com',ok:()=>web('STAFF-PC1','example.com'),root:()=>d('R1').routes.some(r=>r.net===0&&r.mask===0),
  brk(){ios('R1',['no ip route 0.0.0.0 0.0.0.0 203.0.113.1'])},hints:['tracert 8.8.8.8 from a PC. Where does it stop?','On R1: show ip route. Is there a gateway of last resort?','ip route 0.0.0.0 0.0.0.0 203.0.113.1']},
 {id:'nat',who:'Everyone',story:'Websites stopped loading everywhere. A ping to 8.8.8.8 from R1 itself works fine.',goal:'STAFF-PC1 opens example.com',ok:()=>web('STAFF-PC1','example.com'),root:()=>NL.ifByName(d('R1'),'Gi0/1').nat==='inside',
  brk(){ios('R1',['interface Gi0/1','no ip nat inside'])},hints:['If R1 can reach the Internet but PCs cannot, think about private addresses.','show ip nat translations is empty. Check which interfaces are NAT inside and outside in show running-config.','interface Gi0/1, ip nat inside']},
 {id:'cable',who:'Staff office',story:'STAFF-PC3 went offline after the cleaners came through the office.',goal:'STAFF-PC3 opens intranet.moosa.local',ok:()=>web('STAFF-PC3'),root:()=>!!d('STAFF-PC3').ifs[0].link,
  brk(){NL.disconnect(d('STAFF-PC3').ifs[0]);renew('STAFF-PC3')},hints:['Look at the back of STAFF-PC3. Is there a cable?','A PC to a switch needs a straight-through Cat6 cable.','Plug STAFF-PC3 eth0 into a free staff port on ASW1 (Fa0/1 to Fa0/12), then ipconfig /renew.']},
 {id:'gw',who:'Staff office',story:'STAFF-PC1: "I can print, but no website opens, not even the intranet." Someone "fixed" its network settings last week.',goal:'STAFF-PC1 opens example.com',ok:()=>web('STAFF-PC1','example.com'),root:()=>{const p=d('STAFF-PC1');return p.dhcp||p.gw===NL.ip2n('10.0.10.1')},
  brk(){const p=d('STAFF-PC1');p.dhcp=false;p.ifs[0].ip=NL.ip2n('10.0.10.77');p.ifs[0].mask=NL.len2mask(24);p.gw=NL.ip2n('10.0.10.254');p.dns=NL.ip2n('10.0.99.10');p.arp.clear()},hints:['Same subnet works, other subnets do not. Which setting sends traffic off the subnet?','ipconfig: the default gateway is 10.0.10.254. What is the real gateway for VLAN 10?','Set the gateway to 10.0.10.1, or turn DHCP back on (IP settings tab).']},
 {id:'acl',who:'Staff office',story:'Staff cannot open the intranet. Ping to 10.0.99.20 works, and the guest kiosk can open it.',goal:'STAFF-PC1 opens intranet.moosa.local',ok:()=>web('STAFF-PC1'),root:()=>{const v=d('CORE').svis.get(10);return !v.aclIn||NL.aclOk(d('CORE'),v.aclIn,{src:NL.ip2n('10.0.10.101'),dst:NL.ip2n('10.0.99.20'),http:{},dport:80})},
  brk(){ios('CORE',['access-list 140 deny tcp 10.0.10.0 0.0.0.255 host 10.0.99.20 eq 80','access-list 140 permit ip any any','interface Vlan10','ip access-group 140 in'])},hints:['Ping works but the web does not: something filters by port.','On CORE: show access-lists, and look for ip access-group under interface Vlan10.','Remove the deny line or the access-group: interface Vlan10, no ip access-group 140 in.']},
 {id:'srvip',who:'Everyone',story:'The intranet is down for everyone. The web server was moved to a new rack yesterday.',goal:'STAFF-PC1 opens intranet.moosa.local',ok:()=>web('STAFF-PC1'),root:()=>d('SRV-WEB').ifs[0].ip===NL.ip2n('10.0.99.20'),
  brk(){d('SRV-WEB').ifs[0].ip=NL.ip2n('10.0.99.200')},hints:['nslookup gives 10.0.99.20. Does anything answer a ping there?','Open SRV-WEB: what address does it have now?','Set SRV-WEB back to 10.0.99.20 /24 in its IP settings; DNS and every bookmark point there.']}];const ip=(n,i)=>NL.n2ip((NL.dev(n).ifs[i||0]||{}).ip||0);
const roComm=()=>{const c=d('CORE');for(const[k,v]of Object.entries(c.snmp.comms)){if(v.mode!=='ro'||!v.acl||/^(public|private)$/i.test(k))continue;const A=c.acls[v.acl];if(!A)continue;
 if(NL.aclOk(c,v.acl,{src:NL.ip2n('10.0.99.10')})&&!NL.aclOk(c,v.acl,{src:NL.ip2n('10.0.10.101')}))return k}return null};
const reportList=m=>(typeof m.report==='function'?m.report():m.report||[]).map(x=>String(x).toLowerCase());
const reportOk=(m,v)=>reportList(m).includes(String(v).toLowerCase());
const reported=m=>reportList(m).some(v=>F('report:'+v));
const pk=(src,dst,port,extra)=>({src:NL.ip2n(src),dst:NL.ip2n(dst),dport:port,...extra});
const inNet=(n,pre,ifn)=>{const x=NL.dev(n);const f=ifn?NL.ifByName(x,ifn):x.ifs[0];return !!f&&!!f.ip&&NL.n2ip(f.ip).startsWith(pre)};
const F=k=>!!NL.S.flags[k];
const pairUp=(a,an,b,bn)=>{const f=NL.ifByName(d(a),an);const o=f&&NL.peer(f);return !!o&&o.dev.name===b&&(!bn||o.name===bn)&&NL.linkUp(f)};
function probe(dev,ifname,src,dst,proto,port){const x=d(dev);const f=ifname.startsWith('Vlan')?x.svis.get(+ifname.slice(4)):NL.ifByName(x,ifname);if(!f||!f.aclIn)return true;
 const acl=x.acls[f.aclIn];if(!acl)return true;const p={src:I(src),dst:I(dst)};if(proto==='icmp')p.icmp={type:8};if(proto==='tcp'){p.http={};p.dport=port}if(proto==='udp'){p.dns={};p.dport=port}
 for(const r of acl){const w=(w,a)=>!w||w.any||((a&~w.wc)>>>0)===((w.ip&~w.wc)>>>0);if(!w(r.src,p.src))continue;if(r.ext){if(!w(r.dst,p.dst))continue;const pr=p.icmp?'icmp':p.dns?'udp':'tcp';if(r.proto!=='ip'&&r.proto!==pr)continue;if(r.port&&r.port!==p.dport)continue}return r.action==='permit'}return false}

const MISSIONS=[
{id:'m1',title:'Reception is offline',lvl:'Cabling',who:'Front desk',
 story:'The receptionist says her PC shows "No network". Someone unplugged it during cleaning. Find the RECEPTION PC by the entrance, take a Cat6 cable and plug it into the access switch ASW2 in the server room.',
 setup(){NL.disconnect(NL.ifByName(d('RECEPTION'),'eth0'));const f=d('RECEPTION').ifs[0];f.ip=0;f.mask=0;d('RECEPTION').gw=0},
 goals:[['Cable RECEPTION eth0 to a STAFF port on ASW2 (Fa0/1 to Fa0/12)',()=>{const f=d('RECEPTION').ifs[0];const o=NL.peer(f);return !!o&&o.dev.name==='ASW2'&&/^Fa0\/([1-9]|1[0-2])$/.test(o.name)}],
  ['RECEPTION gets an address from DHCP (10.0.10.x)',()=>inNet('RECEPTION','10.0.10.')],
  ['From RECEPTION, ping the gateway 10.0.10.1',()=>F('ping:RECEPTION>10.0.10.1')]],
 hints:['Press 2 to hold a Cat6 cable. Click the PC tower\'s eth0 port, then click a port on ASW2 (rack A).','Ports Fa0/1 to Fa0/12 on ASW2 are in VLAN 10 (STAFF). Fa0/13 and up are GUEST.','Open the PC (E), go to Terminal and type: ping 10.0.10.1']},
{id:'m2',title:'Staff gateway is down',lvl:'CLI basics',who:'Staff office',
 story:'After last night\'s maintenance no staff PC gets an address. The core switch is the staff gateway (interface Vlan10, 10.0.10.1) and also relays DHCP. Bring it back.',
 setup(){NL.S.devs.find(x=>x.name==='CORE').svis.get(10).admin=false;for(const n of['STAFF-PC1','STAFF-PC2','STAFF-PC3']){const f=d(n).ifs[0];f.ip=0;f.mask=0;d(n).gw=0}},
 goals:[['Find the problem: run "show ip interface brief" on CORE',()=>F('cmd:CORE:show ip interface brief')],
  ['Enable interface Vlan10 on CORE (no shutdown)',()=>d('CORE').svis.get(10).admin],
  ['STAFF-PC1 renews its address (ipconfig /renew) and gets 10.0.10.x',()=>inNet('STAFF-PC1','10.0.10.')],
  ['STAFF-PC1 opens http://intranet.moosa.local',()=>F('http:STAFF-PC1:intranet.moosa.local')]],
 hints:['Walk to rack A, take the console cable (5) and click CORE. A terminal session opens.','Type: enable → configure terminal → interface vlan 10 → no shutdown','On STAFF-PC1 type ipconfig /renew, then open the Browser tab.']},
{id:'m3',title:'Put the kiosk on the guest VLAN',lvl:'VLANs',who:'Lobby',
 story:'The lobby kiosk is for visitors and must live in VLAN 20 (GUEST), not with staff. VLAN 20 was deleted from ASW1 by mistake and the kiosk port was moved to VLAN 1.',
 setup(){const a=d('ASW1');a.vlans.delete(20);for(const f of a.ifs)if(f.sw&&f.sw.mode==='access'&&f.sw.vlan===20)f.sw.vlan=1;const g=d('GUEST-KIOSK').ifs[0];g.ip=0;d('GUEST-KIOSK').gw=0},
 goals:[['Create VLAN 20 named GUEST on ASW1',()=>d('ASW1').vlans.get(20)==='GUEST'],
  ['Make the kiosk\'s port (Fa0/13) an access port in VLAN 20',()=>{const f=NL.ifByName(d('ASW1'),'Fa0/13');return f.sw&&f.sw.mode==='access'&&f.sw.vlan===20}],
  ['GUEST-KIOSK gets a 10.0.20.x address',()=>inNet('GUEST-KIOSK','10.0.20.')],
  ['GUEST-KIOSK opens http://example.com',()=>F('http:GUEST-KIOSK:example.com')]],
 hints:['On ASW1: enable, conf t, vlan 20, name GUEST, exit','Then: interface fa0/13, switchport mode access, switchport access vlan 20','"show vlan brief" lists VLANs and their ports. On the kiosk run ipconfig /renew.']},
{id:'m4',title:'The whole office lost the Internet',lvl:'Routing + NAT',who:'Everyone',
 story:'The edge router R1 was replaced and its config only has interface addresses. Internal sites work but nothing on the Internet does. R1 needs a default route to the ISP (203.0.113.1) and NAT overload so private 10.x addresses are translated to its public address.',
 setup(){const r=d('R1');r.routes=r.routes.filter(x=>x.mask!==0);r.nat.over=false;r.nat.list=null;delete r.acls[1];for(const f of r.ifs)f.nat=null},
 goals:[['Add a default route on R1 to 203.0.113.1',()=>d('R1').routes.some(x=>x.mask===0&&x.net===0&&NL.n2ip(x.via)==='203.0.113.1')],
  ['Mark Gi0/1 as NAT inside and Gi0/0 as NAT outside',()=>NL.ifByName(d('R1'),'Gi0/1').nat==='inside'&&NL.ifByName(d('R1'),'Gi0/0').nat==='outside'],
  ['Turn on NAT overload (PAT) on Gi0/0',()=>d('R1').nat.over],
  ['STAFF-PC1 opens http://example.com',()=>F('http:STAFF-PC1:example.com')]],
 hints:['On R1: conf t → ip route 0.0.0.0 0.0.0.0 203.0.113.1','interface g0/1 → ip nat inside; interface g0/0 → ip nat outside','access-list 1 permit 10.0.0.0 0.255.255.255 → ip nat inside source list 1 interface g0/0 overload','Watch the Packets log: without NAT the ISP drops packets from 10.x addresses.']},
{id:'m5',title:'Intranet by name',lvl:'DNS',who:'Staff',
 story:'Staff can open http://10.0.99.20 but not http://intranet.moosa.local. The DNS server lost its record. Add it back on SRV-DNS.',
 setup(){d('SRV-DNS').svc.dns.records=d('SRV-DNS').svc.dns.records.filter(r=>r.name!=='intranet.moosa.local')},
 goals:[['Run nslookup intranet.moosa.local on a staff PC and see it fail',()=>F('nslookup-fail')||F('dns:STAFF-PC2:intranet.moosa.local')||F('dns:STAFF-PC1:intranet.moosa.local')],
  ['Add an A record intranet.moosa.local → 10.0.99.20 on SRV-DNS',()=>d('SRV-DNS').svc.dns.records.some(r=>r.name==='intranet.moosa.local'&&r.ip==='10.0.99.20')],
  ['STAFF-PC2 opens http://intranet.moosa.local',()=>F('http:STAFF-PC2:intranet.moosa.local')]],
 hints:['SRV-DNS is in rack B. Press E and open the Services tab.','Add the record in the DNS table and save.']},
{id:'m6',title:'Visitor Wi-Fi',lvl:'Wireless',who:'Lounge',
 story:'The new access point AP1 on the ceiling broadcasts nothing yet. Give it the SSID "Moosa-Guest" with a password, then connect the visitor laptop in the lounge.',
 setup(){const a=d('AP1');a.wifi.ssid='';a.wifi.pass=''},
 goals:[['Set an SSID "Moosa-Guest" and a password of 8+ characters on AP1',()=>d('AP1').wifi.ssid==='Moosa-Guest'&&(d('AP1').wifi.pass||'').length>=8],
  ['LAPTOP joins Moosa-Guest and gets 10.0.20.x',()=>inNet('LAPTOP','10.0.20.','wlan0')],
  ['LAPTOP opens http://moosa.tv',()=>F('http:LAPTOP:moosa.tv')]],
 hints:['AP1 is the white disc on the ceiling of the lounge: look up at it and press E.','Open LAPTOP (E) → Wi-Fi tab → pick Moosa-Guest and type the password.']},
{id:'m7',title:'Lock down the guest network',lvl:'Security (ACL)',who:'IT security',
 story:'An audit found that guests can reach the servers in VLAN 99. Guests must still browse the Internet. Write an extended ACL on CORE and apply it inbound on interface Vlan20.',
 setup(){},
 goals:[['Guests are blocked from 10.0.99.0/24',()=>!probe('CORE','Vlan20','10.0.20.100','10.0.99.20','tcp',80)&&!probe('CORE','Vlan20','10.0.20.100','10.0.99.10','icmp')],
  ['Guests can still reach the Internet (web and DNS)',()=>probe('CORE','Vlan20','10.0.20.100','93.184.216.34','tcp',80)&&probe('CORE','Vlan20','10.0.20.100','8.8.8.8','udp',53)&&!!d('CORE').svis.get(20).aclIn],
  ['Guests still get addresses: DHCP to 10.0.99.10 is allowed',()=>probe('CORE','Vlan20','0.0.0.0','255.255.255.255','udp',67)],
  ['Prove it: GUEST-KIOSK opens http://example.com',()=>F('http:GUEST-KIOSK:example.com')&&!!d('CORE').svis.get(20).aclIn]],
 hints:['On CORE: access-list 120 deny ip 10.0.20.0 0.0.0.255 10.0.99.0 0.0.0.255','access-list 120 permit ip any any','interface vlan 20 → ip access-group 120 in','DHCP broadcasts come from 0.0.0.0, so the deny line above does not touch them.']},
{id:'m8',title:'Fiber uplink to the front desk',lvl:'Fiber + trunks',who:'Front desk',
 story:'ASW2 (front desk switch) is new. Its fiber uplink to CORE is not connected and its uplink port is still an access port. Run fiber from CORE Gi1/0/21 to ASW2 Gi0/2 and make it a trunk.',
 setup(){NL.disconnect(NL.ifByName(d('ASW2'),'Gi0/2'));const f=NL.ifByName(d('ASW2'),'Gi0/2');f.sw.mode='access';f.sw.vlan=1;d('RECEPTION').ifs[0].ip=0;d('RECEPTION').gw=0},
 goals:[['Connect a fiber cable CORE Gi1/0/21 ⇄ ASW2 Gi0/2',()=>pairUp('CORE','Gi1/0/21','ASW2','Gi0/2')],
  ['Set ASW2 Gi0/2 to switchport mode trunk',()=>NL.ifByName(d('ASW2'),'Gi0/2').sw.mode==='trunk'],
  ['RECEPTION renews and gets 10.0.10.x',()=>inNet('RECEPTION','10.0.10.')],
  ['PRINTER answers a ping from RECEPTION (10.0.10.50)',()=>F('ping:RECEPTION>10.0.10.50')]],
 hints:['Press 4 for the fiber cable. Fiber only fits the SFP ports (the cages on the right of the switch).','On ASW2: conf t → interface g0/2 → switchport mode trunk','"show interfaces trunk" and "show cdp neighbors" help you check.']},
{id:'m9',title:'A stranger on the lobby port',lvl:'Port security',who:'IT security',
 story:'Last week a visitor unplugged the lobby kiosk and plugged in his own laptop. Lock ASW1 port Fa0/13 so only the kiosk can use it: port security with one sticky MAC address. Then test it with the spare LAPTOP and bring the kiosk back.',
 setup(){},
 goals:[['Turn on port security with sticky MAC learning on ASW1 Fa0/13',()=>{const f=NL.ifByName(d('ASW1'),'Fa0/13');return f.ps.on&&f.ps.sticky}],
  ['The kiosk talks (ipconfig /renew) and its MAC becomes sticky on Fa0/13',()=>{const f=NL.ifByName(d('ASW1'),'Fa0/13');const m=d('GUEST-KIOSK').ifs[0].mac;return f.ps.on&&f.ps.macs.some(x=>x.sticky&&x.mac===m)}],
  ['Test it: plug LAPTOP\'s Ethernet into Fa0/13 and watch the port shut itself down',()=>F('psviol:ASW1:Fa0/13')],
  ['Kiosk back on Fa0/13, port recovered, and the kiosk opens http://example.com',()=>F('psviol:ASW1:Fa0/13')&&pairUp('GUEST-KIOSK','eth0','ASW1','Fa0/13')&&F('http:GUEST-KIOSK:example.com')]],
 hints:['Open ASW1 with the console cable (5). Then: enable → conf t → interface fa0/13 → switchport port-security → switchport port-security mac-address sticky','On GUEST-KIOSK run ipconfig /renew. On ASW1, "show port-security interface fa0/13" now shows one sticky MAC.','Unplug the kiosk (hand), carry a Cat6 (2) from LAPTOP eth0 to ASW1 Fa0/13. After the port goes err-disabled, plug the kiosk back and on ASW1: interface fa0/13 → shutdown → no shutdown.']},
{id:'m10',title:'Remote access for the IT team',lvl:'SSH',who:'IT team',
 story:'The IT team is tired of walking to the server room with a console cable. Turn on SSH on CORE so they can manage it from their desks, with a local admin account and no Telnet (Telnet sends passwords in clear text).',
 setup(){},
 goals:[['On CORE, set a domain name and generate RSA keys',()=>!!d('CORE').domain&&d('CORE').rsa],
  ['Create a local user with privilege 15 and a secret',()=>Object.values(d('CORE').users).some(u=>u.priv>=15)],
  ['VTY lines: login local and transport input ssh (no Telnet)',()=>d('CORE').vty.login==='local'&&d('CORE').vty.transport==='ssh'],
  ['From STAFF-PC1, log in to CORE over SSH (10.0.10.1)',()=>F('ssh:STAFF-PC1>CORE')]],
 hints:['On CORE: enable → conf t → ip domain-name moosa.local → crypto key generate rsa modulus 2048','username admin privilege 15 secret Pick-A-Password','line vty 0 4 → login local → transport input ssh. Then on STAFF-PC1: ssh -l admin 10.0.10.1']},
{id:'m11',title:'Emergency link between switches',lvl:'Crossover cable',who:'Front desk',
 story:'A cleaner snapped the fiber uplink of ASW2, so the front desk is offline until the new fiber arrives. Join ASW1 Fa0/23 to ASW2 Fa0/23 with copper and carry all VLANs over it. Careful: these Fast Ethernet ports have no auto-MDIX.',
 setup(){NL.disconnect(NL.ifByName(d('ASW2'),'Gi0/2'));const r=d('RECEPTION');r.ifs[0].ip=0;r.ifs[0].mask=0;r.gw=0},
 goals:[['Copper link ASW1 Fa0/23 ⇄ ASW2 Fa0/23 is up (right cable type)',()=>pairUp('ASW1','Fa0/23','ASW2','Fa0/23')],
  ['Both Fa0/23 ports are trunks',()=>NL.ifByName(d('ASW1'),'Fa0/23').sw.mode==='trunk'&&NL.ifByName(d('ASW2'),'Fa0/23').sw.mode==='trunk'],
  ['RECEPTION renews and gets 10.0.10.x',()=>inNet('RECEPTION','10.0.10.')]],
 hints:['Switch to switch needs a crossover cable (3). A straight cable (2) plugs in but the link stays dark: try the tester (6).','On both switches: interface fa0/23 → switchport mode trunk','On RECEPTION: ipconfig /renew']},
{id:'m12',title:'Routers that learn by themselves',lvl:'OSPF',who:'Network team',
 story:'Every new VLAN means typing static routes on R1 and CORE by hand. Someone deleted them during a clean-up, so nothing reaches the Internet. Replace them with OSPF area 0 between R1 and CORE, and let R1 share its default route to the ISP.',
 setup(){const r=d('R1');r.routes=r.routes.filter(x=>x.mask===0);const c=d('CORE');c.routes=[]},
 goals:[['R1 and CORE become OSPF neighbors (FULL)',()=>F('ospf:R1>CORE')&&NL.nbrsOf(d('R1')).some(n=>!n.bad&&n.dev.id==='CORE')],
  ['R1 learns the office VLANs from OSPF (10.0.10.0/24 is an O route)',()=>NL.routesOf(d('R1')).some(r=>r.type==='O'&&NL.n2ip(r.net)==='10.0.10.0')],
  ['CORE learns a default route from OSPF (O*E2)',()=>NL.routesOf(d('CORE')).some(r=>r.type==='O*E2')],
  ['STAFF-PC1 opens http://example.com',()=>F('http:STAFF-PC1:example.com')]],
 hints:['On R1: router ospf 1 → network 10.0.0.0 0.0.0.3 area 0 → default-information originate','On CORE: router ospf 1 → network 10.0.0.0 0.255.255.255 area 0 → passive-interface vlan 10 (and 20, 99: no routers live there)','"show ip ospf neighbor" should say FULL. "show ip route" marks learned routes with O.']},
{id:'m13',title:'The front desk becomes a branch',lvl:'Router-on-a-stick',who:'Front desk',
 story:'The front desk is moving to its own subnet, 10.0.30.0/24, routed by R1 instead of CORE. R1 has one free port, so one cable must carry the VLAN as a trunk and R1 must route it on a subinterface. The old fiber uplink to CORE is already unplugged.',
 setup(){NL.disconnect(NL.ifByName(d('ASW2'),'Gi0/2'));const r=d('RECEPTION');r.ifs[0].ip=0;r.ifs[0].mask=0;r.gw=0},
 goals:[['Cable R1 Gi0/2 ⇄ ASW2 Gi0/1 and make ASW2 Gi0/1 a trunk',()=>{const f=NL.ifByName(d('R1'),'Gi0/2'),o=NL.peer(f);return !!o&&o.dev.id==='ASW2'&&o.name==='Gi0/1'&&o.sw.mode==='trunk'}],
  ['R1 Gi0/2 is up with subinterface Gi0/2.10 (dot1Q 10, 10.0.30.1/24)',()=>{const x=d('R1').subs.get('Gi0/2.10');return !!x&&x.vlan===10&&NL.n2ip(x.ip)==='10.0.30.1'&&NL.ifUp(x)}],
  ['RECEPTION gets 10.0.30.x from a DHCP pool on R1',()=>inNet('RECEPTION','10.0.30.')],
  ['RECEPTION opens http://example.com (NAT inside on the subinterface)',()=>F('http:RECEPTION:example.com')]],
 hints:['Straight Cat6 (2) from R1 Gi0/2 to ASW2 Gi0/1: Gigabit ports are auto-MDIX. On ASW2: interface g0/1 → switchport mode trunk','On R1: interface g0/2 → no shutdown → interface g0/2.10 → encapsulation dot1Q 10 → ip address 10.0.30.1 255.255.255.0 → ip nat inside','ip dhcp pool FRONTDESK → network 10.0.30.0 255.255.255.0 → default-router 10.0.30.1 → dns-server 8.8.8.8. Then ipconfig /renew on RECEPTION.']},
{id:'m14',title:'A backup link without a loop',lvl:'Spanning tree',who:'Network team',
 story:'Management wants a backup path between the two access switches. A second link makes a loop, and spanning tree will block one port to stop it. But the root bridge is ASW2, an old front-desk switch that wins only because it has the lowest MAC address. Make CORE the root.',
 setup(){d('ASW2').bmac='00:0a:00:00:00:02'},
 goals:[['Add a backup link ASW1 Fa0/23 ⇄ ASW2 Fa0/23 and make both ports trunks',()=>{const a=NL.ifByName(d('ASW1'),'Fa0/23'),b=NL.ifByName(d('ASW2'),'Fa0/23');return NL.peer(a)===b&&NL.linkUp(a)&&a.sw.mode==='trunk'&&b.sw.mode==='trunk'}],
  ['Look at the tree: run show spanning-tree on ASW1',()=>F('cmd:ASW1:show spanning-tree')],
  ['Make CORE the root bridge (lower its priority)',()=>{const c=d('CORE');return c.stp.prio<32768&&!!c.rootDev&&c.rootDev.id==='CORE'}],
  ['One Fa0/23 port is blocking, and RECEPTION still pings 10.0.10.1',()=>(NL.ifByName(d('ASW1'),'Fa0/23').stp==='BLK'||NL.ifByName(d('ASW2'),'Fa0/23').stp==='BLK')&&F('ping:RECEPTION>10.0.10.1')]],
 hints:['Crossover (3) from ASW1 Fa0/23 to ASW2 Fa0/23. Then on both switches: interface fa0/23 → switchport mode trunk','"This bridge is the root" shows who won. Lowest priority wins, then lowest MAC address.','On CORE: conf t → spanning-tree vlan 1 root primary (or spanning-tree vlan 1 priority 4096). Then on RECEPTION: ping 10.0.10.1']},
{id:'m15',title:'Twice the uplink',lvl:'EtherChannel',who:'Staff office',
 story:'The staff office uplink is full at lunchtime. Add a second uplink from CORE to ASW1. On its own, spanning tree would just block it, so bundle both links into one LACP EtherChannel and use them together.',
 setup(){},
 goals:[['Run fiber CORE Gi1/0/22 ⇄ ASW1 Gi0/2',()=>pairUp('CORE','Gi1/0/22','ASW1','Gi0/2')],
  ['On both switches the two uplinks are trunks in channel-group 1 (LACP)',()=>['CORE:Gi1/0/1','CORE:Gi1/0/22','ASW1:Gi0/1','ASW1:Gi0/2'].every(k=>{const[a,b]=k.split(':');const f=NL.ifByName(d(a),b);return f.sw&&f.sw.mode==='trunk'&&f.ec&&f.ec.group===1&&/active|passive/.test(f.ec.mode)})],
  ['Po1 is up: both links bundled (P) and none blocked by STP',()=>['Gi0/1','Gi0/2'].every(n=>{const f=NL.ifByName(d('ASW1'),n);return f.ecSt==='P'&&f.stp!=='BLK'})],
  ['STAFF-PC1 opens http://intranet.moosa.local',()=>F('http:STAFF-PC1:intranet.moosa.local')]],
 hints:['Fiber (4) from CORE Gi1/0/22 to ASW1 Gi0/2. Before bundling, show spanning-tree on ASW1 shows one uplink blocking.','On ASW1: interface range g0/1 - 2 → switchport mode trunk → channel-group 1 mode active','On CORE: interface range gi1/0/1, gi1/0/22 → switchport mode trunk → channel-group 1 mode active. Check with show etherchannel summary.']},
{id:'m16',title:'Only IT may log in',lvl:'Named ACL',who:'IT security',
 story:'CORE already accepts SSH (user admin, password Lab-2026), but from every PC in the building. Allow logins only from the IT admin server SRV-DNS (10.0.99.10) with a named standard ACL on the VTY lines.',
 setup(){const c=d('CORE');c.domain='moosa.local';c.rsa=true;c.users={admin:{secret:'Lab-2026',priv:15}};c.vty={login:'local',transport:'ssh',pass:''}},
 goals:[['Create a named standard ACL that permits host 10.0.99.10',()=>Object.entries(d('CORE').acls).some(([k,L])=>L.type==='standard'&&L.some(r=>r.action==='permit'&&r.src&&!r.src.any&&NL.n2ip(r.src.ip)==='10.0.99.10'&&r.src.wc===0))],
  ['Apply it to the VTY lines with access-class … in',()=>{const k=d('CORE').vty.acl;return !!k&&!!d('CORE').acls[k]&&d('CORE').acls[k].type==='standard'}],
  ['Prove it: ssh from STAFF-PC1 to 10.0.10.1 is refused',()=>!!d('CORE').vty.acl&&F('vtyfail:STAFF-PC1:ssh')],
  ['SRV-DNS logs in to CORE with ssh',()=>!!d('CORE').vty.acl&&F('ssh:SRV-DNS>CORE')]],
 hints:['On CORE: conf t → ip access-list standard MGMT → permit host 10.0.99.10 (everything else hits the implicit deny)','line vty 0 4 → access-class MGMT in','On STAFF-PC1 and then on SRV-DNS: ssh -l admin 10.0.10.1 (password Lab-2026)']},
{id:'m17',title:'Parents need the school website',lvl:'Static NAT',who:'Principal',
 story:'Parents at home must open the school web page on SRV-WEB (10.0.99.20). It has a private address, so R1 must forward TCP port 80 on its public address 203.0.113.2 to it, and the firewall must let that traffic in. Test it from the Internet side: the ISP-ONT terminal acts as a parent at home.',
 setup(){},
 goals:[['R1 forwards TCP 80 on 203.0.113.2 to 10.0.99.20 (static NAT)',()=>d('R1').nat.statics.some(z=>z.proto==='tcp'&&NL.n2ip(z.in)==='10.0.99.20'&&z.inPort===80&&NL.n2ip(z.g)==='203.0.113.2'&&z.gport===80)],
  ['FW1 lets inbound TCP 80 to 203.0.113.2 through',()=>NL.fwMatch(d('FW1'),{src:NL.ip2n('198.51.100.7'),dst:NL.ip2n('203.0.113.2'),http:{},dport:80},'in')==='allow'],
  ['From ISP-ONT, curl http://203.0.113.2 shows the school page',()=>F('http:ISP-ONT:203.0.113.2')]],
 hints:['On R1: conf t → ip nat inside source static tcp 10.0.99.20 80 203.0.113.2 80','Open FW1 → Rules: allow · in · tcp · destination 203.0.113.2 · port 80. The firewall is stateful, so replies are already allowed.','Open ISP-ONT → Terminal → curl http://203.0.113.2. On R1, show ip nat translations lists the static entry.']},
{id:'m18',title:'A gateway that never goes down',lvl:'HSRP',who:'Network team',
 story:'Every staff PC uses 10.0.10.1 as its gateway, and only CORE owns it. R1 has just been patched into VLAN 10 as Gi0/2.10 (10.0.10.3). Turn 10.0.10.1 into an HSRP virtual address shared by CORE and R1, with CORE active, then prove that staff stay online when CORE\'s Vlan10 goes down.',
 setup(){const r=d('R1'),a=d('ASW2');const g=NL.ifByName(r,'Gi0/2');g.admin=true;NL.connect(g,NL.ifByName(a,'Gi0/1'),'cu');NL.ifByName(a,'Gi0/1').sw.mode='trunk';const x=NL.sub(g,10,true);x.vlan=10;x.ip=NL.ip2n('10.0.10.3');x.mask=NL.len2mask(24);x.nat='inside'},
 goals:[['Move CORE Vlan10 to its own address 10.0.10.2',()=>NL.n2ip(d('CORE').svis.get(10).ip)==='10.0.10.2'],
  ['HSRP group 1, virtual IP 10.0.10.1, on CORE Vlan10 and R1 Gi0/2.10',()=>{const a=d('CORE').svis.get(10).hsrp,b=(d('R1').subs.get('Gi0/2.10')||{}).hsrp;return !!a&&!!b&&a.grp===b.grp&&NL.n2ip(a.vip)==='10.0.10.1'&&NL.n2ip(b.vip)==='10.0.10.1'}],
  ['CORE is Active (priority above 100, preempt) and R1 is Standby',()=>{const a=d('CORE').svis.get(10),b=d('R1').subs.get('Gi0/2.10');return a.hsrpState==='Active'&&a.hsrp.prio>100&&a.hsrp.preempt&&!!b&&b.hsrpState==='Standby'}],
  ['Fail-over: shut CORE Vlan10, then STAFF-PC1 opens http://example.com',()=>!d('CORE').svis.get(10).admin&&(d('R1').subs.get('Gi0/2.10')||{}).hsrpState==='Active'&&F('http:STAFF-PC1:example.com')]],
 hints:['On CORE: interface vlan 10 → ip address 10.0.10.2 255.255.255.0','Still on Vlan10: standby 1 ip 10.0.10.1 → standby 1 priority 110 → standby 1 preempt. On R1: interface g0/2.10 → standby 1 ip 10.0.10.1','show standby brief on both. Then on CORE: interface vlan 10 → shutdown, and on STAFF-PC1: curl http://example.com']},
{id:'m19',title:'The IPv6 pilot',lvl:'IPv6 + SLAAC',who:'Network team',
 story:'The school is joining the national IPv6 pilot and got the prefix 2001:db8:acad::/48. Start inside the building: CORE must route IPv6 between the staff VLAN and the servers. The PCs need no setup; they build their own addresses from the router advertisements (SLAAC). IPv4 stays as it is (dual stack).',
 setup(){},
 goals:[['Turn on IPv6 routing on CORE',()=>d('CORE').v6route],
  ['CORE Vlan10 gets 2001:db8:acad:10::1/64 and Vlan99 gets 2001:db8:acad:99::1/64',()=>{const c=d('CORE');return [[10,'2001:db8:acad:10::1'],[99,'2001:db8:acad:99::1']].every(([v,a])=>NL.glob6(c.svis.get(v)).some(x=>NL.fmt6(x.a)===a&&x.len===64))}],
  ['STAFF-PC1 builds its own 2001:db8:acad:10:: address (check with ipconfig)',()=>NL.glob6(d('STAFF-PC1').ifs[0]).some(x=>NL.fmt6(x.a).startsWith('2001:db8:acad:10:'))&&F('cmd:STAFF-PC1:ipconfig')],
  ['STAFF-PC1 pings SRV-WEB over IPv6',()=>F('ping6:STAFF-PC1>SRV-WEB')]],
 hints:['On CORE: conf t → ipv6 unicast-routing','interface vlan 10 → ipv6 address 2001:db8:acad:10::1/64, then interface vlan 99 → ipv6 address 2001:db8:acad:99::1/64','On SRV-WEB run ipconfig to read its new IPv6 address, then on STAFF-PC1: ping <that address>. ipconfig /renew6 asks the router again.']},
{id:'m20',title:'IPv6 to the edge router',lvl:'IPv6 static routes',who:'Network team',
 story:'IPv6 works inside the building. Now carry it to R1 over the routed link 10.0.0.0/30, which gets the IPv6 subnet 2001:db8:acad:1::/64. There is no IPv6 OSPF yet, so use static routes in both directions.',
 setup(){const c=d('CORE');c.v6route=true;for(const v of[10,20,99]){const f=c.svis.get(v);f.v6=[{a:NL.parse6('2001:db8:acad:'+v+'::1'),len:64}]}NL.v6Watch()},
 goals:[['R1 Gi0/1 is 2001:db8:acad:1::1/64 and CORE Gi1/0/20 is 2001:db8:acad:1::2/64; R1 routes IPv6',()=>d('R1').v6route&&NL.glob6(NL.ifByName(d('R1'),'Gi0/1')).some(x=>NL.fmt6(x.a)==='2001:db8:acad:1::1')&&NL.glob6(NL.ifByName(d('CORE'),'Gi1/0/20')).some(x=>NL.fmt6(x.a)==='2001:db8:acad:1::2')],
  ['CORE has a default IPv6 route ::/0 to R1',()=>NL.routes6(d('CORE')).some(r=>r.type==='S'&&r.len===0&&r.ifc.name==='Gi1/0/20')],
  ['R1 has a route back to the school prefix through CORE',()=>{const r=NL.lookup6(d('R1'),NL.parse6('2001:db8:acad:10::5'));return !!r&&r.type==='S'&&r.ifc.name==='Gi0/1'}],
  ['STAFF-PC1 pings 2001:db8:acad:1::1 (R1)',()=>F('ping6:STAFF-PC1>R1')]],
 hints:['On R1: ipv6 unicast-routing → interface g0/1 → ipv6 address 2001:db8:acad:1::1/64. On CORE: interface g1/0/20 → ipv6 address 2001:db8:acad:1::2/64','On CORE: ipv6 route ::/0 2001:db8:acad:1::1','On R1: ipv6 route 2001:db8:acad::/48 2001:db8:acad:1::2. Then on STAFF-PC1: ping 2001:db8:acad:1::1. show ipv6 route on both checks it.']},
{id:'m21',title:'The mystery DHCP server',lvl:'DHCP snooping',who:'Staff office',
 story:'Someone plugged the old spare PC back in at the empty desk. It still runs a home DHCP service, and it answers faster than the real server. STAFF-PC2 just renewed and now has a strange address and no Internet. Find the culprit, then make ASW1 accept DHCP offers only from its uplink.',
 setup(){const sp=d('SPARE-PC'),f=sp.ifs[0];f.ip=NL.ip2n('10.0.10.66');f.mask=NL.len2mask(24);sp.gw=0;sp.dhcp=false;
  sp.svc.dhcp={on:true,excl:[],pools:[{name:'HOME',net:NL.ip2n('10.0.10.0'),mask:NL.len2mask(24),gw:NL.ip2n('10.0.10.66'),dns:NL.ip2n('10.0.10.66'),start:NL.ip2n('10.0.10.200'),end:NL.ip2n('10.0.10.220')}]};
  NL.connect(f,NL.ifByName(d('ASW1'),'Fa0/4'),'cu');NL.later(.3,()=>NL.dhcpStart(d('STAFF-PC2')))},
 goals:[['On STAFF-PC2 run ipconfig /all: which DHCP server gave the address?',()=>F('cmd:STAFF-PC2:ipconfig')],
  ['On ASW1 turn on DHCP snooping for VLAN 10',()=>d('ASW1').snoop.on&&d('ASW1').snoop.vlans.includes(10)],
  ['Trust only the uplink Gi0/1 (not the spare PC port Fa0/4)',()=>NL.ifByName(d('ASW1'),'Gi0/1').dhcpTrust&&!NL.ifByName(d('ASW1'),'Fa0/4').dhcpTrust],
  ['STAFF-PC2 renews from the real server (10.0.99.10) and opens http://example.com',()=>NL.n2ip(d('STAFF-PC2').dhcpSrv||0)==='10.0.99.10'&&inNet('STAFF-PC2','10.0.10.1')&&F('http:STAFF-PC2:example.com')]],
 hints:['STAFF-PC2 → ipconfig /all. The DHCP Server line shows 10.0.10.66, which is not SRV-DNS (10.0.99.10). The packet capture shows two OFFERs.','On ASW1: conf t → ip dhcp snooping → ip dhcp snooping vlan 10','interface g0/1 → ip dhcp snooping trust. Then on STAFF-PC2: ipconfig /renew, and curl http://example.com. show ip dhcp snooping binding lists the lease.']},
{id:'m22',title:'Someone is pretending to be the gateway',lvl:'Dynamic ARP Inspection',who:'Staff office',
 story:'Staff say the Internet stopped for STAFF-PC1. The spare PC is back on Fa0/4 with a static address, and it keeps shouting "10.0.10.1 is at my MAC" (ARP spoofing). The PCs believe it and send their traffic to it. DHCP snooping is already on, so ASW1 knows which address belongs on which port: use it to check every ARP.',
 setup(){const a=d('ASW1');a.snoop.on=true;a.snoop.vlans=[10];NL.ifByName(a,'Gi0/1').dhcpTrust=true;
  for(const n of['STAFF-PC1','STAFF-PC2','STAFF-PC3']){const h=d(n),f=h.ifs[0],o=NL.peer(f);if(f.ip&&o)a.snoop.binds.set(f.mac,{ip:f.ip,vlan:10,ifc:o.name,t:0})}
  const sp=d('SPARE-PC'),f=sp.ifs[0];f.ip=NL.ip2n('10.0.10.66');f.mask=NL.len2mask(24);sp.gw=0;sp.dhcp=false;sp.attack={spoof:NL.ip2n('10.0.10.1')};
  NL.connect(f,NL.ifByName(a,'Fa0/4'),'cu');NL.later(.5,()=>NL.arpAttack(sp))},
 goals:[['On STAFF-PC1 run arp -a: whose MAC does 10.0.10.1 have?',()=>F('cmd:STAFF-PC1:arp')],
  ['On ASW1 turn on ARP inspection for VLAN 10',()=>d('ASW1').dai.vlans.includes(10)],
  ['Trust ARP on the uplink Gi0/1 (the real gateway answers from there)',()=>NL.ifByName(d('ASW1'),'Gi0/1').arpTrust&&!NL.ifByName(d('ASW1'),'Fa0/4').arpTrust],
  ['The fake ARPs are dropped and STAFF-PC1 opens http://example.com',()=>d('ASW1').dai.drops>0&&F('http:STAFF-PC1:example.com')]],
 hints:['STAFF-PC1 → arp -a. Compare the MAC of 10.0.10.1 with SPARE-PC → Ports. The capture shows ARP replies from SPARE-PC every second.','On ASW1: conf t → ip arp inspection vlan 10. Watch the log: %SW_DAI drops start at once.','interface g0/1 → ip arp inspection trust. Then on STAFF-PC1: arp -d (clears the poisoned entry) and curl http://example.com. show ip arp inspection counts the drops.']},
{id:'m23',title:'What time did it break?',lvl:'Syslog + NTP',who:'IT manager',
 story:'Last night the staff uplink flapped. CORE already sends its log messages to the syslog collector on SRV-DNS (10.0.99.10), but every message says March 1993, so nobody can line them up. SRV-DNS also runs an NTP time server. Fix the clocks, and send R1\'s logs to the same collector.',
 setup(){const c=d('CORE');c.logging.hosts=[NL.ip2n('10.0.99.10')];const f=NL.ifByName(c,'Gi1/0/1');NL.later(1,()=>NL.log(c,f,'drop','%LINK-3-UPDOWN: Interface Gi1/0/1, changed state to down',null,true));NL.later(4,()=>NL.log(c,f,'link','%LINK-3-UPDOWN: Interface Gi1/0/1, changed state to up'))},
 goals:[['On SRV-DNS run syslog and look at the timestamps',()=>F('cmd:SRV-DNS:syslog')],
  ['CORE and R1 synchronise their clocks with NTP server 10.0.99.10',()=>['CORE','R1'].every(n=>d(n).ntp.synced&&NL.n2ip(d(n).ntp.ref)==='10.0.99.10')],
  ['R1 sends its syslog messages to 10.0.99.10',()=>d('R1').logging.hosts.some(h=>NL.n2ip(h)==='10.0.99.10')],
  ['The collector receives correctly time-stamped messages from CORE and R1',()=>F('syslogts:CORE')&&F('syslogts:R1')]],
 hints:['Open SRV-DNS → Terminal → syslog. "*Mar  1 00:00:01" means the switch clock was never set (the * says: not authoritative).','On CORE and on R1: conf t → ntp server 10.0.99.10. After a few seconds show ntp status says "Clock is synchronized".','On R1: logging host 10.0.99.10, then end (that itself logs %SYS-5-CONFIG_I). Run syslog on SRV-DNS again: real dates now.']},
{id:'m24',title:'Who is reading our switches?',lvl:'SNMP security',who:'Auditor',
 story:'An audit found that CORE answers SNMP with the community "public" and allows writes. A community is only a shared password, sent in plain text. Show the risk, remove it, and give the monitoring server SRV-DNS its own read-only community that nobody else can use.',
 setup(){const c=d('CORE');c.snmp.comms={public:{mode:'rw',acl:null}};c.snmp.loc='Server room, rack 1';c.snmp.contact='it@moosa.local'},
 goals:[['Prove the risk: from SRV-DNS change CORE\'s sysLocation with snmpset and community public',()=>F('snmpset:CORE')],
  ['Remove the public community from CORE',()=>!d('CORE').snmp.comms.public],
  ['Add a read-only community limited by a standard ACL to 10.0.99.10',()=>roComm()!==null],
  ['snmpwalk works from SRV-DNS, and STAFF-PC1 gets no answer with the same community',()=>{const c=roComm();return !!c&&F('snmp:SRV-DNS>CORE:'+c)&&F('snmpfail:STAFF-PC1>CORE:'+c)}]],
 hints:['On SRV-DNS: snmpset -v2c -c public 10.0.99.1 sysLocation.0 s "hacked". Then snmpwalk -v2c -c public 10.0.99.1. The packet capture shows the community in plain text.','On CORE: conf t → no snmp-server community public → access-list 20 permit host 10.0.99.10','snmp-server community Mon1tor-RO ro 20. Then snmpwalk -v2c -c Mon1tor-RO 10.0.99.1 from SRV-DNS and from STAFF-PC1.']},
{id:'m25',title:'Under attack',lvl:'SOC: threat response',who:'Security team',
 story:'A contractor asked for SSH to R1 from home, so FW1 now lets TCP 22 in. Within minutes the Internet found it. Open the SOC screen (O): the threat map shows who is hitting the school, and the events show what they try. Find the brute-force attacker, block it, then close the hole for good.',
 report:['198.51.100.66'],
 setup(){const r=d('R1');r.domain='moosa.local';r.rsa=true;r.users={admin:{secret:'Lab-2026',priv:15}};r.vty={login:'local',transport:'ssh',pass:''};
  d('FW1').fw.rules.push({action:'allow',dir:'in',proto:'tcp',src:'any',dst:'203.0.113.2',port:22});
  const T=NL.S.threat;T.on=true;T.actors=[{ip:'198.51.100.66',label:'Hosting provider (EU)',region:'eu',kind:'ssh',rate:1.4,start:3,target:'203.0.113.2',users:['admin','root','cisco']},
   {ip:'192.0.2.45',label:'Cloud VPS (US)',region:'us',kind:'scan',rate:.9,start:2,target:'203.0.113.2',ports:[21,23,25,53,80,110,135,139,443,445,1433,3306,3389,5900,8080]}];
  T.rotate={from:'198.51.100.66',next:{ip:'198.51.100.77',label:'Botnet node (Asia)',region:'asia',kind:'ssh',rate:1.2,target:'203.0.113.2',users:['admin','root']}}},
 goals:[['Open the SOC screen (O) and watch the threat map',()=>F('soc:open')],
  ['Report the IP that is guessing passwords on R1',()=>reported(SC.MISSIONS.find(x=>x.id==='m25'))],
  ['Block 198.51.100.66 on FW1 (the deny must sit above the SSH allow)',()=>NL.fwMatch(d('FW1'),pk('198.51.100.66','203.0.113.2',22,{vty:{}}),'in')==='deny'],
  ['Close the hole: SSH to R1 only from inside (access-class) or remove the allow',()=>{const r=d('R1'),p=pk('198.51.100.77','203.0.113.2',22,{vty:{}});return NL.fwMatch(d('FW1'),p,'in')==='deny'||!!r.vty.acl&&!NL.aclOk(r,r.vty.acl,p)&&NL.aclOk(r,r.vty.acl,{src:NL.ip2n('10.0.99.10')})}]],
 hints:['In the SOC, filter the events for LOGIN_FAILED. One source keeps trying admin/root with common passwords; the scanner on other ports is already blocked by the firewall.','Open FW1 → Rules: deny · in · tcp · source 198.51.100.66/32 · port 22, then press ↑ so it sits above the allow rule. First match wins.','Attackers change address. On R1: access-list 10 permit 10.0.0.0 0.255.255.255 → line vty 0 4 → access-class 10 in. Or delete the FW1 allow rule for port 22.']},
{id:'m26',title:'A beacon in the office',lvl:'SOC: log hunting',who:'Security team',
 story:'The firewall shows a small, steady trickle of web requests to an address nobody recognises. One office PC is probably infected and checks in with its controller every few seconds. DNS query logging is now on at SRV-DNS, and it feeds the SOC. Hunt through the normal browsing, find the infected PC, cut the channel and isolate it.',
 report:()=>{const f=d('STAFF-PC3').ifs[0];return['STAFF-PC3'].concat(f.ip?[NL.n2ip(f.ip)]:[])},
 setup(){NL.S.threat.dnslog=true;d('STAFF-PC3').beacon={domain:'cdn-update.xyz',every:4,next:2};
  d('STAFF-PC1').browse={url:'example.com',every:9,next:3};d('STAFF-PC2').browse={url:'intranet.moosa.local',every:11,next:5};d('RECEPTION').browse={url:'moosa.tv',every:13,next:7}},
 goals:[['In the SOC filter for "DNS query" and report the infected PC',()=>reported(SC.MISSIONS.find(x=>x.id==='m26'))],
  ['Cut the channel: sinkhole cdn-update.xyz to 0.0.0.0 on SRV-DNS, or deny 198.51.100.200 on FW1',()=>((d('SRV-DNS').svc.dns.records||[]).some(r=>r.name.toLowerCase()==='cdn-update.xyz'&&r.ip==='0.0.0.0'))||NL.fwMatch(d('FW1'),pk('203.0.113.2','198.51.100.200',80,{http:{}}),'out')==='deny'],
  ['Isolate STAFF-PC3: shut its switch port or move it to quarantine VLAN 999',()=>{const o=NL.peer(d('STAFF-PC3').ifs[0]);return !o||!o.admin||!!o.err||o.sw&&o.sw.vlan!==10}],
  ['The next beacon fails, and none has got out for 10 seconds',()=>{const B=d('STAFF-PC3').beacon,G=SC.MISSIONS.find(x=>x.id==='m26').goals;return !!B&&(G[1][1]()||G[2][1]())&&(B.lastFail||0)>(B.lastOk||0)&&NL.S.now-(B.lastOk||0)>10}]],
 hints:['SOC → filter "DNS query". Normal browsing is irregular; one address asks for the same odd domain again and again, like clockwork. Match the address to a PC (ipconfig, or show mac address-table on ASW1).','SRV-DNS → DNS tab: add cdn-update.xyz with address 0.0.0.0 (a sinkhole). Or FW1: deny · out · tcp · destination 198.51.100.200/32.','On ASW1: interface fa0/3 → shutdown (or switchport access vlan 999). Then wait: the beacon keeps failing.']},
{id:'m27',title:'Pentest: the staff portal login',lvl:'SQL injection (authorised)',who:'Principal',
 story:'The new staff portal on SRV-WEB goes live next week. The principal has signed written permission for you to test it: this server only, today only. Start with the sign-in form. If you can get in as admin without the password, fix the code and prove the fix.',
 setup(){d('STAFF-PC1').browser={url:'http://intranet.moosa.local/login'}},
 goals:[['From STAFF-PC1\'s browser, try a normal login with a wrong password',()=>F('web:loginfail')],
  ['Sign in as admin without knowing the password (SQL injection)',()=>F('sqli:ok')],
  ['Fix login.php on SRV-WEB: use a prepared statement, and turn debug off',()=>{const A=d('SRV-WEB').svc.web.app;return A.patched.sqli&&!A.debug}],
  ['Run the same attack again: it must fail',()=>F('sqli:blocked')]],
 hints:['STAFF-PC1 → Browser → intranet.moosa.local → Staff sign-in. A wrong password shows the exact SQL the server ran, because debug mode was left on.','The username lands inside quotes: username=\'…\'. Type  admin\' --   as the username (with a space after --). The quote closes the text and -- turns the password check into a comment.','SRV-WEB → Web app tab: pick the prepared statement, untick debug mode, Deploy. Then try  admin\' --  again.']},
{id:'m28',title:'Pentest: the notice board search',lvl:'Cross-site scripting (authorised)',who:'Principal',
 story:'Same permission, next page: the notice board search repeats whatever you typed ("Results for …"). If it repeats HTML too, a link with a script inside could run in a teacher\'s browser and steal their session. Test it, fix it, retest it.',
 setup(){d('STAFF-PC1').browser={url:'http://intranet.moosa.local'}},
 goals:[['Search the notice board for timetable',()=>F('web:search')],
  ['Make the page run your script (reflected XSS)',()=>F('xss:ok')],
  ['Fix search.php on SRV-WEB: HTML-encode the output',()=>d('SRV-WEB').svc.web.app.patched.xss],
  ['Run the same test again: the text shows, nothing runs',()=>F('xss:blocked')]],
 hints:['STAFF-PC1 → Browser → intranet.moosa.local → Notice board → timetable. The address bar shows /search?q=timetable.','Search for  <script>alert(1)<\/script>  or  <img src=x onerror=alert(1)>. The page puts it straight into the HTML.','SRV-WEB → Web app tab: pick htmlspecialchars, Deploy, then search for the same text again.']},
{id:'m29',title:'Lock down the edge router',lvl:'Device hardening',who:'Auditor',
 story:'An external auditor is coming on Monday. Her checklist for R1: a legal warning banner, no readable passwords in the config, idle sessions that log out by themselves, no 30-second freezes when someone mistypes a command, and protection against password guessing.',
 goals:[['Console into R1 and set a login banner (banner motd)',()=>!!d('R1').banner],
  ['Encrypt plain-text passwords in the config',()=>!!d('R1').pwEnc],
  ['Idle console and VTY sessions log out within 10 minutes',()=>{const T=d('R1').execTO||{};return['con','vty'].every(k=>T[k]&&(T[k].m>0||T[k].s>0)&&T[k].m*60+T[k].s<=600)}],
  ['Stop typos being looked up as host names',()=>!!d('R1').noLookup],
  ['Block logins for a while after repeated failures, then check it with show login',()=>!!d('R1').block&&F('cmd:R1:show login')]],
 hints:['Plug the console cable (5) into R1. In config mode:  banner motd #Authorised staff only. Activity is logged.#','service password-encryption  then  line console 0  →  exec-timeout 5 0, and the same under  line vty 0 4.','no ip domain-lookup   and   login block-for 120 attempts 3 within 60. Back in privileged mode run  show login.']},
{id:'m30',title:'Neighbours from another vendor',lvl:'LLDP',who:'Network team',
 story:'Next month a new switch from a different vendor joins the network. It does not speak CDP, the Cisco-only neighbour protocol, but everyone speaks LLDP. Turn LLDP on for CORE and ASW1 and prove they can see each other through it.',
 goals:[['Look at the neighbours CORE knows through CDP today',()=>F('cmd:CORE:show cdp neighbors')],
  ['Turn on LLDP on CORE and on ASW1',()=>!!d('CORE').lldp&&!!d('ASW1').lldp],
  ['On CORE, show the LLDP neighbours: ASW1 must be listed',()=>F('lldp:CORE')&&!!d('ASW1').lldp]],
 hints:['Console into CORE, then  show cdp neighbors.','In config mode on both switches:  lldp run','On CORE:  show lldp neighbors. A neighbour only shows up when LLDP runs on both ends.']},
{id:'m31',title:'Stop typing, start scripting',lvl:'Automation: RESTCONF',who:'IT manager',
 story:'Imran: "Next year we will have thirty routers. Nobody is going to console into each one to change a description." Turn on RESTCONF on R1, read its interfaces as JSON from STAFF-PC1, then change one through the API instead of the CLI.',
 goals:[['On R1: HTTPS server, RESTCONF, and a privilege 15 user for the API',()=>{const r=d('R1');return r.https&&r.restconf&&Object.values(r.users).some(u=>u.priv>=15)}],
  ['From STAFF-PC1, read R1\'s interfaces as JSON with curl',()=>F('rest:GET:R1')],
  ['Through the API, set the description of Gi0/1 to mention the API',()=>F('rest:PATCH:R1')&&/api/i.test(NL.ifByName(d('R1'),'Gi0/1').desc)],
  ['Back on R1, find the new description in the running config',()=>F('cmd:R1:show run')&&F('rest:PATCH:R1')]],
 hints:['Console into R1, config mode:  username api privilege 15 secret Api#2026   ip http secure-server   restconf','On STAFF-PC1:  curl -k -u api:Api#2026 https://10.0.0.1/restconf/data/ietf-interfaces:interfaces   (-k accepts the self-signed certificate)','curl -k -u api:Api#2026 -X PATCH -d \'{"ietf-interfaces:interface":{"description":"Uplink to CORE - set by API"}}\' https://10.0.0.1/restconf/data/ietf-interfaces:interfaces/interface=GigabitEthernet0%2F1   then on R1: show running-config']},
{id:'fix',title:'Troubleshooting shift',lvl:'Random fault',who:'Staff office',story:'',goals:[],hints:[],
 setup(){const pool=FAULTS.filter(f=>f.id!==lastFault);const f=pool[Math.floor(Math.random()*pool.length)];lastFault=f.id;f.brk();this.fault=f.id;this.who=f.who;this.story=f.story+' Find the cause and fix it properly; a workaround on the PC does not count.';
  this.goals=[[f.goal,f.ok],['The real cause is fixed',f.root]];this.hints=f.hints;this.go=null}},
{id:'sandbox',title:'Free play',lvl:'Sandbox',who:'You',story:'The whole office network works. Break it, rebuild it, trace packets, try your own designs.',setup(){},goals:[],hints:['Try: traceroute 8.8.8.8 from a staff PC, then watch the packets in the map view (M).']}
];
// Guide arrow: which device each goal happens at. A function gets {carry:'DEVICE the held cable starts at'}.
const GO={m1:[c=>c.carry==='RECEPTION'?'ASW2':'RECEPTION','RECEPTION','RECEPTION'],
 m2:['CORE','CORE','STAFF-PC1','STAFF-PC1'],m3:['ASW1','ASW1','GUEST-KIOSK','GUEST-KIOSK'],m4:['R1','R1','R1','STAFF-PC1'],
 m5:['STAFF-PC2','SRV-DNS','STAFF-PC2'],m6:['AP1','LAPTOP','LAPTOP'],m7:['CORE','CORE','CORE','GUEST-KIOSK'],
 m8:[c=>c.carry==='CORE'?'ASW2':'CORE','ASW2','RECEPTION','RECEPTION'],
 m9:['ASW1','GUEST-KIOSK',c=>c.carry==='LAPTOP'?'ASW1':'LAPTOP',c=>c.carry==='GUEST-KIOSK'?'ASW1':'GUEST-KIOSK'],m10:['CORE','CORE','CORE','STAFF-PC1'],m12:['R1','R1','CORE','STAFF-PC1'],m13:[c=>c.carry==='R1'?'ASW2':'R1','R1','R1','RECEPTION'],m14:[c=>c.carry==='ASW1'?'ASW2':'ASW1','ASW1','CORE','RECEPTION'],m31:['R1','STAFF-PC1','STAFF-PC1','R1'],m29:['R1','R1','R1','R1','R1'],m30:['CORE','ASW1','CORE'],m27:['STAFF-PC1','STAFF-PC1','SRV-WEB','STAFF-PC1'],m28:['STAFF-PC1','STAFF-PC1','SRV-WEB','STAFF-PC1'],m25:['FW1','FW1','FW1','R1'],m26:['SRV-DNS','SRV-DNS','ASW1','STAFF-PC3'],m23:['SRV-DNS','CORE','R1','SRV-DNS'],m24:['SRV-DNS','CORE','CORE','SRV-DNS'],m21:['STAFF-PC2','ASW1','ASW1','STAFF-PC2'],m22:['STAFF-PC1','ASW1','ASW1','STAFF-PC1'],m19:['CORE','CORE','STAFF-PC1','STAFF-PC1'],m20:['R1','CORE','R1','STAFF-PC1'],m16:['CORE','CORE','STAFF-PC1','SRV-DNS'],m17:['R1','FW1','ISP-ONT'],m18:['CORE','CORE','R1','CORE'],m15:[c=>c.carry==='CORE'?'ASW1':'CORE','ASW1','CORE','STAFF-PC1'],
 m11:[c=>c.carry==='ASW1'?'ASW2':'ASW1','ASW2','RECEPTION']};
// a port-security violation means the kiosk must prove it works again afterwards
NL.on(t=>{if(t==='psviol')delete NL.S.flags['http:GUEST-KIOSK:example.com'];if(t==='hsrp')delete NL.S.flags['http:STAFF-PC1:example.com']});
for(const m of MISSIONS)m.go=GO[m.id]||[];
return{build,MISSIONS,probe,reportOk}})();
