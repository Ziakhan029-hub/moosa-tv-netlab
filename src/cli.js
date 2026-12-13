/* ===== CLI: IOS-style for network devices, Windows-style for hosts ===== */
const CLI=(()=>{const{ip2n:I,n2ip:N,len2mask,mask2len,S}=NL;
const pad=(s,n)=>(String(s)+' '.repeat(n)).slice(0,Math.max(n,String(s).length));
function sess(d){if(!d.sess)d.sess={mode:NL.isHostT(d.type)||d.type==='isp'?'host':'user',ifs:[],pool:null,vlan:null,hist:[],busy:false};return d.sess}
function act(d){const s=sess(d);if(s.mode==='host'&&s.remote&&!s.await)return{d:s.remote.dev,s:s.remote.s};return{d,s}}
function prompt(d){const A=act(d);if(A.s.await)return A.s.await.prompt;return promptOf(A.d,A.s)}
const secret=d=>{const A=act(d);return !!(A.s.await&&A.s.await.secret)};
function promptOf(d,s){const h=d.name;if(s.mode==='host'&&d.type==='isp')return 'outside-user@internet:~$ ';return{nacl:h+(s.nacl&&s.nacl.type==='standard'?'(config-std-nacl)#':'(config-ext-nacl)#'),router:h+'(config-router)#',line:h+'(config-line)#',host:'C:\\Users\\'+(d.type==='server'?'Administrator':'staff')+'>',user:h+'>',priv:h+'#',config:h+'(config)#',if:h+(s.ifs.length>1?'(config-if-range)#':'(config-if)#'),vlan:h+'(config-vlan)#',pool:h+'(dhcp-config)#'}[s.mode]}
const flag=k=>{S.flags[k]=true;NL.emit('flags')};

/* ---------- interface name parsing ---------- */
function getIf(d,toks,i,create){const a=toks[i];if(!a)return null;let s=a,used=1;
 if(/^[a-z]+$/i.test(a)&&toks[i+1]&&/^[\d\/\-.]+$/.test(toks[i+1])){s=a+toks[i+1];used=2}
 const m=s.toLowerCase().match(/^(v|vl|vla|vlan)(\d+)$/);
 if(m&&NL.isSwitchT(d.type)){const v=+m[1+1];return{f:NL.svi(d,v,create),used,svi:v}}
 const po=s.toLowerCase().match(/^(po|port-channel|port|portc\w*)(\d+)$/);
 if(po&&NL.isSwitchT(d.type)){const M=d.ifs.filter(f=>f.ec&&f.ec.group===+po[2]);return{f:M.length?{isPo:true,name:'Po'+po[2],members:M}:null,used}}
 const sm=s.match(/^(.*\d)\.(\d+)$/);if(sm&&d.type==='router'){const par=NL.ifByName(d,sm[1]);return{f:par?NL.sub(par,+sm[2],create):null,used}}
 return{f:NL.ifByName(d,s),used}}
function ifRange(d,rest){const out=[];for(const part of rest.split(',')){const t=part.trim().replace(/\s*-\s*/,'-');const m=t.match(/^([a-z]+)\s*([\d\/]*\/)?(\d+)(?:-(\d+))?$/i);if(!m)return null;
 const[,p,mid,a,b]=m;for(let i=+a;i<=+(b||a);i++){const f=NL.ifByName(d,p+(mid||'')+i);if(!f)return null;out.push(f)}}return out}

/* ---------- command table ---------- */
const C=[];const add=(modes,pat,fn,help)=>C.push({modes:modes.split(' '),w:pat.split(' '),fn,help:help||''});
const EX='user priv',PR='priv',CF='config',IF='if';
const isKw=w=>!w.startsWith('<');
function match(cmd,toks,d){const args=[];let i=0;
 for(let k=0;k<cmd.w.length;k++){const w=cmd.w[k];const t=toks[i];
  if(w==='<rest>'){const r=toks.slice(i).join(' ');if(!r&&!cmd.w[k].endsWith('?'))return{fail:i,inc:true};args.push(r);i=toks.length;continue}
  if(w==='[rest]'){args.push(toks.slice(i).join(' '));i=toks.length;continue}
  if(t===undefined)return{fail:i,inc:true};
  if(w==='<if>'){const r=getIf(d,toks,i,true);if(!r||!r.f)return{fail:i};args.push(r.f);i+=r.used;continue}
  if(w==='<ip>'||w==='<mask>'){const n=I(t);if(n===null)return{fail:i};args.push(n);i++;continue}
  if(w==='<n>'){if(!/^\d+$/.test(t))return{fail:i};args.push(+t);i++;continue}
  if(w==='<word>'){args.push(t);i++;continue}
  const opts=w.split('|');const hit=opts.find(o=>o.toLowerCase().startsWith(t.toLowerCase()));if(!hit)return{fail:i};
  if(opts.length>1)args.push(hit);i++}
 if(i<toks.length)return{fail:i};return{args}}

/* exec */
add('user','enable',(d,s,a,o)=>{if(d.enSecret){s.await={prompt:'Password: ',secret:true,fn:(l,o)=>{if(l===d.enSecret)s.mode='priv';else o('% Access denied')}};return}if(s.vty)return o('% No password set');s.mode='priv'},'Turn on privileged commands');
add(PR,'disable',(d,s)=>{s.mode='user'},'Turn off privileged commands');
add(PR,'configure terminal',(d,s,a,o)=>{s.mode='config';o('Enter configuration commands, one per line.  End with CNTL/Z.')},'Enter configuration mode');
add(EX,'ping <rest>',(d,s,a,o)=>iosPing(d,a[0],o),'Send echo messages');
add(EX,'traceroute <rest>',(d,s,a,o)=>iosTrace(d,a[0],o),'Trace route to destination');
add(EX,'show ip interface brief',(d,s,a,o)=>{flag('cmd:'+d.name+':show ip interface brief');o(showIpBrief(d))},'Brief summary of IP status');
add(EX,'show running-config',(d,s,a,o)=>{flag('cmd:'+d.name+':show run');o(runConf(d))},'Current operating configuration');
add(EX,'show startup-config',(d,s,a,o)=>o(d.startup||'startup-config is not present'),'Contents of startup configuration');
add(EX,'show ip route',(d,s,a,o)=>o(showRoute(d)),'IP routing table');
add(EX,'show ip arp',(d,s,a,o)=>o(showArp(d)),'IP ARP table');
add(EX,'show arp',(d,s,a,o)=>o(showArp(d)),'ARP table');
add(EX,'show mac address-table',(d,s,a,o)=>o(showMac(d)),'MAC forwarding table');
add(EX,'show vlan brief',(d,s,a,o)=>{flag('cmd:'+d.name+':show vlan');o(showVlan(d))},'VLAN summary');
add(EX,'show vlan',(d,s,a,o)=>{flag('cmd:'+d.name+':show vlan');o(showVlan(d))},'VLAN information');
add(EX,'show interfaces status',(d,s,a,o)=>o(showStatus(d)),'Port status');
add(EX,'show interfaces trunk',(d,s,a,o)=>o(showTrunk(d)),'Trunk ports');
add(EX,'show interfaces <if>',(d,s,a,o)=>o(showIf(d,a[0])),'Interface details');
add(EX,'show ip dhcp binding',(d,s,a,o)=>o(showBind(d)),'DHCP address bindings');
add(EX,'show ip nat translations',(d,s,a,o)=>o(showNat(d)),'NAT translation table');
add(EX,'show access-lists',(d,s,a,o)=>o(showAcl(d)),'Access lists');
add(EX,'show cdp neighbors',(d,s,a,o)=>{flag('cmd:'+d.name+':show cdp neighbors');o(d.noCdp?'% CDP is not enabled':showCdp(d))},'Directly connected neighbours');
add(EX,'show lldp neighbors',(d,s,a,o)=>{if(!d.lldp)return o('% LLDP is not enabled');flag('lldp:'+d.name);o(showLldp(d))},'LLDP neighbours (any vendor)');
add(EX,'show login',(d,s,a,o)=>(flag('cmd:'+d.name+':show login'),o(d.block?`     A login delay of 1 seconds is applied.\n     All successful login is logged.\n\n     Router enabled to watch for login Attacks.\n     If more than ${d.block.tries} login failures occur in ${d.block.within} seconds or less,\n     logins will be disabled for ${d.block.secs} seconds.\n\n     Router presently in ${d.quiet&&NL.S.now<d.quiet?'Quiet-Mode. Will remain in Quiet-Mode for '+Math.ceil(d.quiet-NL.S.now)+' seconds.':'Normal-Mode.'}\n     Total login failures: ${(d.lfail||[]).length}`:'     No login delay has been applied.\n     No Quiet-Mode access list has been configured.\n\n     Router NOT enabled to watch for login Attacks')),'Login protection status');
add(EX,'show port-security interface <if>',(d,s,a,o)=>o(showPsIf(d,a[0])),'Port security on one port');
add(EX,'show port-security address',(d,s,a,o)=>o(showPsAddr(d)),'Secure MAC addresses');
add(EX,'show port-security',(d,s,a,o)=>{flag('cmd:'+d.name+':show port-security');o(showPs(d))},'Port security summary');
add(EX,'show ip ssh',(d,s,a,o)=>o(d.rsa?`SSH Enabled - version 2.0\nAuthentication timeout: 120 secs; Authentication retries: 3\nVTY login: ${d.vty.login||'not set'} · transport input: ${d.vty.transport}`:'%SSH has not been enabled'),'SSH server status');
add(EX,'show ip ospf neighbor',(d,s,a,o)=>{flag('cmd:'+d.name+':show ip ospf neighbor');if(!d.ospf)return o('% OSPF is not running');let t='Neighbor ID     Pri   State           Dead Time   Address         Interface\n';
 for(const n of NL.nbrsOf(d))if(!n.bad)t+=pad(N(NL.rid(n.dev)),16)+pad('1',6)+pad('FULL/  -',16)+pad('00:00:3'+(5+((n.ip>>>0)%5)),12)+pad(N(n.ip),16)+n.ifc.name+'\n';o(t)},'OSPF neighbors');
add(EX,'show ip ospf interface brief',(d,s,a,o)=>{if(!d.ospf)return o('% OSPF is not running');let t='Interface    PID   Area            IP Address/Mask    Cost  State Nbrs F/C\n';const nb=NL.nbrsOf(d);
 for(const x of NL.ospfIfs(d))t+=pad(x.f.name,13)+pad(d.ospf.pid,6)+pad(x.area,16)+pad(N(x.f.ip)+'/'+mask2len(x.f.mask),19)+pad(x.f.ospfCost||1,6)+pad(x.passive?'DR':'P2P',6)+nb.filter(n=>!n.bad&&n.ifc===x.f).length+'/'+nb.filter(n=>!n.bad&&n.ifc===x.f).length+'\n';o(t)},'Interfaces running OSPF');
add(EX,'show ip protocols',(d,s,a,o)=>{if(!d.ospf)return o('*** IP Routing is NSF aware ***\n(no routing protocol running)');const O=d.ospf;
 o(`Routing Protocol is "ospf ${O.pid}"\n  Router ID ${N(NL.rid(d))}\n  Routing for Networks:\n${O.nets.map(x=>`    ${N(x.ip)} ${N(x.wc)} area ${x.area}`).join('\n')}\n  Passive Interface(s):\n${O.passive.map(p=>'    '+p).join('\n')||'    (none)'}\n  Distance: (default is 110)`)},'Routing protocols');
add(EX,'show spanning-tree [rest]',(d,s,a,o)=>{flag('cmd:'+d.name+':show spanning-tree');o(showStp(d))},'Spanning tree state');
add(EX,'show etherchannel summary',(d,s,a,o)=>{flag('cmd:'+d.name+':show etherchannel');o(showEc(d))},'EtherChannel bundles');
add(EX,'show standby brief',(d,s,a,o)=>{flag('cmd:'+d.name+':show standby');NL.hsrpWatch();let t='                     P indicates configured to preempt.\n                     |\nInterface   Grp  Pri P State   Active          Standby         Virtual IP\n';
 for(const f of NL.l3ifs(d))if(f.hsrp){const act=f.hsrpState==='Active'?'local':f.hsrpPeer&&f.hsrpPeer.hsrpState==='Active'?N(f.hsrpPeer.ip):'unknown';const sb=f.hsrpState==='Standby'?'local':f.hsrpPeer&&f.hsrpPeer.hsrpState==='Standby'?N(f.hsrpPeer.ip):'unknown';
  t+=pad(f.name.replace('Vlan','Vl'),12)+pad(f.hsrp.grp,5)+pad(f.hsrp.prio,4)+pad(f.hsrp.preempt?'P':' ',2)+pad(f.hsrpState||'Init',8)+pad(act,16)+pad(sb,16)+N(f.hsrp.vip)+'\n'}o(t)},'HSRP summary');
add(EX,'show version',(d,s,a,o)=>o(`NetLab OS Software, ${d.model}\nUptime is ${Math.floor(S.now/60)} minutes\n${d.ifs.filter(f=>f.kind!=='wifi').length} interfaces\nConfiguration register is 0x2102`),'System version');
add(PR,'copy running-config startup-config',(d,s,a,o)=>{d.startup=runConf(d);d.saved=true;o('Destination filename [startup-config]?\nBuilding configuration...\n[OK]')},'Save the configuration');
add(PR,'write memory',(d,s,a,o)=>{d.startup=runConf(d);d.saved=true;o('Building configuration...\n[OK]')},'Save the configuration');
add(PR,'clear ip nat translation *',(d,s,a,o)=>{d.nat.table.clear()},'Clear NAT table');
add(PR,'clear mac address-table',(d)=>{d.mact.clear()},'Clear MAC table');
add(PR,'clear arp-cache',(d)=>{d.arp.clear()},'Clear ARP cache');
add(EX,'exit',(d,s)=>{s.mode='user'},'Exit');
/* config */
add(CF,'hostname <word>',(d,s,a)=>{d.name=a[0];NL.emit('rename',d)},'Set system name');
add(CF+' '+IF,'interface range <rest>',(d,s,a,o)=>{const L=ifRange(d,a[0]);if(!L||!L.length)return o('% Invalid interface range');s.ifs=L;s.mode='if'},'Configure a range of interfaces');
add(CF+' '+IF,'interface <if>',(d,s,a,o)=>{s.ifs=a[0].members?a[0].members.slice():[a[0]];s.mode='if'},'Select an interface');
add(CF,'ip domain-name <word>',(d,s,a)=>{d.domain=a[0];NL.emit('cfg',d)},'Domain name (needed for RSA keys)');
add(CF,'ip domain name <word>',(d,s,a)=>{d.domain=a[0];NL.emit('cfg',d)},'Domain name (needed for RSA keys)');
add(CF,'no ip domain-name [rest]',(d)=>{d.domain=''},'Remove the domain name');
add(CF,'crypto key generate rsa [rest]',(d,s,a,o)=>{if(!d.domain)return o('% Please define a domain-name first.');const bits=+((a[0]||'').match(/\d{3,4}/)||[1024])[0];if(bits<768)o('% SSH version 2 needs a modulus of 768 bits or more.');
 o(`The name for the keys will be: ${d.name}.${d.domain}\n% The key modulus size is ${bits} bits\n% Generating ${bits} bit RSA keys, keys will be non-exportable...\n[OK] (elapsed time was 1 seconds)\n%SSH-5-ENABLED: SSH 2.0 has been enabled`);d.rsa=bits>=768;flag('rsa:'+d.name);NL.emit('cfg',d)},'Make the RSA keys that turn on SSH');
add(CF,'crypto key zeroize rsa',(d,s,a,o)=>{d.rsa=false;o('%SSH-5-DISABLED: SSH 2.0 has been disabled')},'Delete the RSA keys');
add(CF,'ip ssh version <n>',(d,s,a,o)=>{if(a[0]!==2&&a[0]!==1)return o('% Version must be 1 or 2')},'SSH protocol version');
add(CF,'username <word> privilege <n> secret <word>',(d,s,a)=>{d.users[a[0]]={secret:a[2],priv:a[1]};NL.emit('cfg',d)},'Local user with a privilege level');
add(CF,'username <word> secret <word>',(d,s,a)=>{d.users[a[0]]={secret:a[1],priv:1};NL.emit('cfg',d)},'Local user (hashed secret)');
add(CF,'username <word> password <word>',(d,s,a)=>{d.users[a[0]]={secret:a[1],priv:1,plain:true};NL.emit('cfg',d)},'Local user (plain password)');
add(CF,'no username <word>',(d,s,a)=>{delete d.users[a[0]];NL.emit('cfg',d)},'Delete a local user');
add(CF,'enable secret <word>',(d,s,a)=>{d.enSecret=a[0]},'Password for enable');
add(CF,'enable password <word>',(d,s,a)=>{d.enSecret=a[0]},'Password for enable');
add(CF,'no enable secret',(d)=>{d.enSecret=''},'Remove the enable password');
add(CF,'line vty <n> <n>',(d,s,a,o)=>{if(d.type!=='switch'&&d.type!=='l3switch'&&d.type!=='router')return o('% No VTY lines on this device');s.line='vty';s.mode='line'},'Remote login lines (SSH/Telnet)');
add(CF,'line console <n>',(d,s)=>{s.line='con';s.mode='line'},'The console port');
add('line','line console <n>',(d,s)=>{s.line='con'},'Switch to the console line');add('line','line vty <n> <n>',(d,s)=>{s.line='vty'},'Switch to the VTY lines');
add('line','login local',(d,s)=>{if(s.line==='vty'){d.vty.login='local';NL.emit('cfg',d)}},'Check usernames and secrets from this device');
add('line','login',(d,s,a,o)=>{if(s.line==='vty'){if(!d.vty.pass)o('% Login disabled on line, until \'password\' is set');d.vty.login='line'}},'Check the line password');
add('line','no login',(d,s)=>{if(s.line==='vty')d.vty.login=null},'No login check');
add('line','password <word>',(d,s,a)=>{if(s.line==='vty')d.vty.pass=a[0]},'Line password');
add('line','transport input <rest>',(d,s,a,o)=>{if(s.line!=='vty')return;const w=a[0].toLowerCase().split(/\s+/);if(w.some(x=>!/^(ssh|telnet|all|none)$/.test(x)))return o('% Use ssh, telnet, all or none');d.vty.transport=w.includes('all')||w.includes('ssh')&&w.includes('telnet')?'all':w[0];NL.emit('cfg',d)},'Which protocols may log in');
add('line','exec-timeout <rest>',(d,s,a,o)=>{const w=a[0].split(/\s+/).map(Number);if(w.some(isNaN)||w[0]>35791)return o('% Usage: exec-timeout <minutes> [seconds]');d.execTO=d.execTO||{};d.execTO[s.line]={m:w[0],s:w[1]||0};NL.emit('cfg',d)},'Log out an idle session after this many minutes');
add('line','no exec-timeout',(d,s)=>{d.execTO=d.execTO||{};delete d.execTO[s.line];NL.emit('cfg',d)},'Default timeout (10 minutes)');
add(CF,'banner motd <rest>',(d,s,a,o)=>{let t=a[0].trim();const c=t[0];if(c&&t.length>1&&t.endsWith(c)&&!/[A-Za-z0-9]/.test(c))t=t.slice(1,-1);else if(/^[A-Za-z0-9]/.test(c))return o('% Put the text between delimiter characters, for example: banner motd #Authorised users only#');d.banner=t.trim();NL.emit('cfg',d)},'Message shown before login');
add(CF,'no banner motd',(d)=>{d.banner='';NL.emit('cfg',d)},'Remove the login banner');
add(CF,'service password-encryption',(d)=>{d.pwEnc=true;NL.emit('cfg',d)},'Hide plain-text passwords in the config (type 7)');
add(CF,'no service password-encryption',(d)=>{d.pwEnc=false;NL.emit('cfg',d)},'Show plain-text passwords');
add(CF,'no ip domain-lookup',(d)=>{d.noLookup=true;NL.emit('cfg',d)},'Do not treat typos as host names');
add(CF,'ip domain-lookup',(d)=>{d.noLookup=false;NL.emit('cfg',d)},'Treat unknown words as host names');
add(CF,'security passwords min-length <n>',(d,s,a,o)=>{if(a[0]<1||a[0]>16)return o('% Length 1-16');d.pwMin=a[0];NL.emit('cfg',d)},'Shortest password allowed');
add(CF,'login block-for <n> attempts <n> within <n>',(d,s,a,o)=>{d.block={secs:a[0],tries:a[1],within:a[2]};d.lfail=[];d.quiet=0;NL.emit('cfg',d)},'Stop all logins for a while after repeated failures');
add(CF,'no login block-for',(d)=>{d.block=null;d.quiet=0;NL.emit('cfg',d)},'Turn off login blocking');
add(CF,'ip http secure-server',(d)=>{d.https=true;NL.emit('cfg',d)},'HTTPS server (needed for RESTCONF)');add(CF,'no ip http secure-server',(d)=>{d.https=false;NL.emit('cfg',d)},'Turn off the HTTPS server');
add(CF,'ip http authentication local',(d)=>{d.httpAuth='local'},'Check web logins against local usernames');
add(CF,'restconf',(d,s,a,o)=>{d.restconf=true;if(!d.https)o('% RESTCONF is on, but it needs the HTTPS server too: ip http secure-server');NL.emit('cfg',d)},'Serve the YANG data model over HTTPS');add(CF,'no restconf',(d)=>{d.restconf=false;NL.emit('cfg',d)},'Turn off RESTCONF');
add(EX,'show platform software yang-management process',(d,s,a,o)=>o(`confd            : ${d.restconf?'Running':'Not Running'}\nnesd             : ${d.restconf?'Running':'Not Running'}\nnginx            : ${d.restconf&&d.https?'Running':'Not Running'}\nrestconf         : ${d.restconf?'Running':'Not Running'}`),'Is RESTCONF running?');
add(CF,'lldp run',(d)=>{d.lldp=true;NL.emit('cfg',d)},'Turn on LLDP (open standard neighbour discovery)');
add(CF,'no lldp run',(d)=>{d.lldp=false;NL.emit('cfg',d)},'Turn off LLDP');
add(CF,'no cdp run',(d)=>{d.noCdp=true;NL.emit('cfg',d)},'Turn off CDP');
add(CF,'cdp run',(d)=>{d.noCdp=false;NL.emit('cfg',d)},'Turn on CDP');
add('line','logging synchronous',()=>{},'Keep log messages tidy');
add(CF,'router ospf <n>',(d,s,a,o)=>{if(d.type!=='router'&&d.type!=='l3switch')return o('% OSPF needs a router or a Layer 3 switch');if(!d.ipRouting)return o('% IP routing not enabled');
 if(!d.ospf)d.ospf={pid:a[0],rid:0,nets:[],passive:[],dio:false};else if(d.ospf.pid!==a[0])return o(`% OSPF process ${d.ospf.pid} is already running (one process in this lab)`);s.mode='router';NL.emit('cfg',d)},'Start OSPF');
add(CF,'no router ospf <n>',(d)=>{d.ospf=null;NL.emit('cfg',d)},'Stop OSPF');
add('router','network <ip> <ip> area <n>',(d,s,a)=>{if(!d.ospf.nets.some(x=>x.ip===a[0]&&x.wc===a[1]))d.ospf.nets.push({ip:a[0],wc:a[1],area:a[2]});else d.ospf.nets.find(x=>x.ip===a[0]&&x.wc===a[1]).area=a[2];NL.emit('cfg',d)},'Run OSPF on matching interfaces');
add('router','no network <ip> <ip> area <n>',(d,s,a)=>{d.ospf.nets=d.ospf.nets.filter(x=>!(x.ip===a[0]&&x.wc===a[1]));NL.emit('cfg',d)},'Remove a network statement');
add('router','router-id <ip>',(d,s,a,o)=>{d.ospf.rid=a[0];o('% OSPF: Reload or use "clear ip ospf process" command, for this to take effect')},'Fixed router ID');
add('router','passive-interface <if>',(d,s,a)=>{if(!d.ospf.passive.includes(a[0].name))d.ospf.passive.push(a[0].name);NL.emit('cfg',d)},'Advertise but send no hellos');
add('router','no passive-interface <if>',(d,s,a)=>{d.ospf.passive=d.ospf.passive.filter(n=>n!==a[0].name);NL.emit('cfg',d)},'Send hellos again');
add('router','default-information originate',(d,s,a,o)=>{d.ospf.dio=true;if(!d.routes.some(r=>r.mask===0))o('% Note: no default route here yet, so nothing is advertised');NL.emit('cfg',d)},'Share this device\'s default route');
add('router','no default-information originate',(d)=>{d.ospf.dio=false;NL.emit('cfg',d)},'Stop sharing the default route');
add(IF,'ip ospf cost <n>',(d,s,a)=>each(s,f=>{f.ospfCost=a[0];NL.emit('cfg',d)}),'OSPF cost of this link');
add(PR,'clear ip ospf process',(d,s,a,o)=>{o('Reset ALL OSPF processes? [no]: yes');d.nbrs=[];NL.ospfWatch()},'Restart OSPF');
const stpOk=(d,o)=>{if(d.type!=='switch'&&d.type!=='l3switch'){o('% Spanning tree runs on switches');return false}return true};
add(CF,'spanning-tree vlan <n> priority <n>',(d,s,a,o)=>{if(!stpOk(d,o))return;if(a[1]%4096||a[1]>61440)return o('% Bridge Priority must be in increments of 4096.\n% Allowed values are:\n  0     4096  8192  12288 16384 20480 24576 28672\n  32768 36864 40960 45056 49152 53248 57344 61440');d.stp.prio=a[1];NL.emit('cfg',d)},'Bridge priority (lower wins root)');
add(CF,'spanning-tree vlan <n> root primary|secondary',(d,s,a,o)=>{if(!stpOk(d,o))return;NL.stpRun();const r=d.rootDev;if(a[1]==='secondary'){d.stp.prio=28672}else{d.stp.prio=r&&r!==d&&r.stp.prio<=24576?Math.max(0,r.stp.prio-4096):24576}o(`% Bridge priority set to ${d.stp.prio}`);NL.emit('cfg',d)},'Make this switch the root bridge');
add(CF,'spanning-tree mode rapid-pvst|pvst|mst',(d,s,a)=>{d.stp.mode=a[0]},'Spanning tree flavour');
add(CF,'no spanning-tree vlan <n>',(d,s,a,o)=>{if(!stpOk(d,o))return;d.stp.on=false;o('% Spanning tree is now OFF on this switch. A loop will cause a broadcast storm.');NL.emit('cfg',d)},'Turn spanning tree off');
add(CF,'spanning-tree vlan <n>',(d,s,a,o)=>{if(!stpOk(d,o))return;d.stp.on=true;NL.emit('cfg',d)},'Turn spanning tree on');
add(CF,'ip access-list standard|extended <word>',(d,s,a,o)=>{const k=aclKey(a[1]);if(d.acls[k]&&d.acls[k].type&&d.acls[k].type!==a[0])return o(`% ${a[1]} is already a ${d.acls[k].type} list`);if(!d.acls[k]){d.acls[k]=[];d.acls[k].type=a[0]}s.nacl={name:k,type:a[0]};s.mode='nacl';NL.emit('cfg',d)},'Named access list');
add(CF,'no ip access-list standard|extended <word>',(d,s,a)=>{delete d.acls[aclKey(a[1])];NL.emit('cfg',d)},'Delete a named access list');
add('nacl','permit <rest>',(d,s,a,o)=>aclAdd(d,s.nacl.name,'permit '+a[0],o,s.nacl.type),'Allow matching traffic');
add('nacl','deny <rest>',(d,s,a,o)=>aclAdd(d,s.nacl.name,'deny '+a[0],o,s.nacl.type),'Block matching traffic');
add('nacl','remark <rest>',()=>{},'A comment');
add('nacl','no <n>',(d,s,a,o)=>{const L=d.acls[s.nacl.name];const i=a[0]/10-1;if(!L||!L[i])return o('% No entry with that sequence number');L.splice(i,1);NL.emit('cfg',d)},'Delete entry by sequence number');
add('line','access-class <word> in',(d,s,a)=>{if(s.line==='vty'){d.vty.acl=aclKey(a[0]);NL.emit('cfg',d)}},'Who may log in to these lines');
add('line','no access-class <word> in',(d,s)=>{if(s.line==='vty')d.vty.acl=null},'Remove the access-class');
const natR=(d,o)=>{if(d.type!=='router'){o('% NAT is configured on the router');return false}return true};
const addStatic=(d,x)=>{d.nat.statics=d.nat.statics.filter(z=>!(z.g===x.g&&(z.gport||0)===(x.gport||0)));d.nat.statics.push(x);NL.emit('cfg',d)};
add(CF,'ip nat inside source static tcp <ip> <n> interface <if> <n>',(d,s,a,o)=>{if(!natR(d,o))return;if(!a[2].ip)return o('% That interface has no IP address');addStatic(d,{proto:'tcp',in:a[0],inPort:a[1],g:a[2].ip,gport:a[3]})},'Port forward to the interface address');
add(CF,'ip nat inside source static tcp <ip> <n> <ip> <n>',(d,s,a,o)=>{if(natR(d,o))addStatic(d,{proto:'tcp',in:a[0],inPort:a[1],g:a[2],gport:a[3]})},'Port forward (static PAT)');
add(CF,'ip nat inside source static <ip> <ip>',(d,s,a,o)=>{if(natR(d,o))addStatic(d,{in:a[0],g:a[1]})},'One-to-one static NAT');
add(CF,'no ip nat inside source static [rest]',(d,s,a)=>{const ips=(a[0].match(/\d+\.\d+\.\d+\.\d+/g)||[]).map(I);d.nat.statics=d.nat.statics.filter(z=>!ips.includes(z.in));NL.emit('cfg',d)},'Remove static NAT');
add(CF,'vlan <n>',(d,s,a,o)=>{if(!NL.isSwitchT(d.type))return o('% VLANs need a switch');if(a[0]<1||a[0]>4094)return o('% Bad VLAN id');if(!d.vlans.has(a[0]))d.vlans.set(a[0],'VLAN'+String(a[0]).padStart(4,'0'));s.vlan=a[0];s.mode='vlan';NL.emit('cfg',d)},'Create or edit a VLAN');
add(CF,'no vlan <n>',(d,s,a,o)=>{if(a[0]===1)return o('%Default VLAN 1 may not be deleted.');d.vlans.delete(a[0]);NL.emit('cfg',d)},'Delete a VLAN');
add(CF,'ip routing',(d,s,a,o)=>{if(d.type!=='l3switch'&&d.type!=='router')return o('% This switch cannot route (Layer 2 only)');d.ipRouting=true},'Enable IP routing');
add(CF,'no ip routing',(d)=>{if(d.type==='l3switch')d.ipRouting=false},'Disable IP routing');
add(CF,'ip route <ip> <mask> <ip>',(d,s,a,o)=>{if(!NL.validMask(a[1]))return o('% Inconsistent address and mask');if(!d.routes.some(r=>r.net===a[0]&&r.mask===a[1]&&r.via===a[2]))d.routes.push({net:(a[0]&a[1])>>>0,mask:a[1],via:a[2]});NL.emit('cfg',d)},'Add a static route');
add(CF,'no ip route <ip> <mask> <ip>',(d,s,a)=>{d.routes=d.routes.filter(r=>!(r.net===a[0]&&r.mask===a[1]&&r.via===a[2]));NL.emit('cfg',d)},'Remove a static route');
add(CF,'no ip route <ip> <mask>',(d,s,a)=>{d.routes=d.routes.filter(r=>!(r.net===a[0]&&r.mask===a[1]));NL.emit('cfg',d)},'Remove static routes');
add(CF,'ip default-gateway <ip>',(d,s,a)=>{d.gw=a[0]},'Gateway for a Layer 2 switch');
add(CF,'ip dhcp pool <word>',(d,s,a,o)=>{let p=d.pools.find(x=>x.name===a[0]);if(!p){p={name:a[0]};d.pools.push(p)}s.pool=p;s.mode='pool'},'Create a DHCP pool');
add(CF,'no ip dhcp pool <word>',(d,s,a)=>{d.pools=d.pools.filter(x=>x.name!==a[0])},'Delete a DHCP pool');
add(CF,'ip dhcp excluded-address <ip> [rest]',(d,s,a)=>{const b=I(a[1])||a[0];d.excl.push([a[0],b])},'Addresses DHCP must not hand out');
add(CF,'ip nat inside source list <n> interface <if> overload',(d,s,a,o)=>{if(d.type!=='router')return o('% NAT is configured on the router');d.nat.over=true;d.nat.list=a[0];d.nat.ifc=a[1].name;NL.emit('cfg',d)},'PAT: share the outside address');
add(CF,'no ip nat inside source list <n> interface <if> overload',(d)=>{d.nat.over=false;d.nat.list=null},'Remove PAT');
add(CF,'no ip nat inside source [rest]',(d)=>{d.nat.over=false;d.nat.list=null},'Remove PAT');
add(CF,'access-list <n> <rest>',(d,s,a,o)=>aclAdd(d,a[0],a[1],o),'Add an access-list entry');
add(CF,'no access-list <n>',(d,s,a)=>{delete d.acls[a[0]];NL.emit('cfg',d)},'Delete an access list');
add(CF+' '+IF+' vlan pool line router nacl','do <rest>',(d,s,a,o)=>{const m=s.mode;s.mode='priv';const r=run(d,a[0],o,true,s);s.mode=m;return r},'Run an exec command');
add(CF+' '+IF+' vlan pool line router nacl','end',(d,s)=>{s.mode='priv';s.ifs=[];NL.log(d,null,'link','%SYS-5-CONFIG_I: Configured from console by '+(d.sess&&d.sess.remote?'vty0':'console'))},'Back to privileged mode');
add(CF,'exit',(d,s)=>{s.mode='priv'},'Exit configuration mode');
add(IF+' vlan pool line router nacl','exit',(d,s)=>{s.mode='config';s.ifs=[]},'Exit to global configuration');
/* interface */
const each=(s,fn)=>{for(const f of s.ifs)fn(f)};
const needL3=(f,o)=>{if(f.sw){o(`% ${f.name} is a switch port. Use "no switchport" first (L3 switch) or configure an SVI (interface vlan X).`);return false}return true};
add(IF,'ip address <ip> <mask>',(d,s,a,o)=>each(s,f=>{if(!needL3(f,o))return;if(!NL.validMask(a[1]))return o('% Bad mask');
 const clash=NL.l3ifs(d).find(x=>x!==f&&x.ip&&x.mask&&NL.same(x.ip,a[0],x.mask));if(clash)return o(`% ${N(a[0])} overlaps with ${clash.name}`);f.ip=a[0];f.mask=a[1];f.dhcpc=false;NL.emit('cfg',d)}),'Set the IP address');
add(IF,'ip address dhcp',(d,s,a,o)=>each(s,f=>{if(!needL3(f,o))return;f.dhcpc=true;NL.dhcpStart(d,f)}),'Get the address from DHCP');
add(IF,'no ip address',(d,s)=>each(s,f=>{f.ip=0;f.mask=0;NL.emit('cfg',d)}),'Remove the IP address');
add(IF,'shutdown',(d,s,a,o)=>each(s,f=>{f.admin=false;f.err=false;const m=`%LINK-5-CHANGED: Interface ${f.name}, changed state to administratively down`;o(m);NL.log(d,f,'drop',m,null,true);NL.emit('links')}),'Disable the interface');
add(IF,'no shutdown',(d,s,a,o)=>each(s,f=>{f.admin=true;const up=NL.ifUp(f);o(`%LINK-5-CHANGED: Interface ${f.name}, changed state to ${up?'up':'down'}`);if(up)o(`%LINEPROTO-5-UPDOWN: Line protocol on Interface ${f.name}, changed state to up`);NL.emit('links');if(f.link){const p=NL.peer(f);if(p&&NL.isHostT(p.dev.type)&&p.dev.dhcp)NL.later(1,()=>NL.dhcpStart(p.dev,p))}}),'Enable the interface');
add(IF,'description <rest>',(d,s,a)=>each(s,f=>{f.desc=a[0]}),'Interface description');
add(IF,'switchport mode access|trunk',(d,s,a,o)=>each(s,f=>{if(!f.sw)return o('% Not a switch port');f.sw.mode=a[0];NL.emit('cfg',d)}),'Access or trunk');
add(IF,'switchport access vlan <n>',(d,s,a,o)=>each(s,f=>{if(!f.sw)return o('% Not a switch port');if(!d.vlans.has(a[0])){d.vlans.set(a[0],'VLAN'+String(a[0]).padStart(4,'0'));o(`% Access VLAN does not exist. Creating vlan ${a[0]}`)}f.sw.vlan=a[0];NL.emit('cfg',d)}),'Set the access VLAN');
add(IF,'switchport trunk allowed vlan <rest>',(d,s,a,o)=>each(s,f=>{if(!f.sw)return;const t=a[0].trim();if(/^all$/i.test(t)){f.sw.allowed=null;return}
 let base=[],str=t;const m=t.match(/^(add|remove)\s+(.*)$/i);if(m){base=f.sw.allowed?f.sw.allowed.slice():[];str=m[2]}
 const L=[];for(const x of str.split(',')){const r=x.trim().split('-').map(Number);for(let v=r[0];v<=(r[1]||r[0]);v++)L.push(v)}
 if(m&&m[1].toLowerCase()==='remove'){if(!f.sw.allowed){base=[];for(let v=1;v<=4094;v++)base.push(v)}f.sw.allowed=base.filter(v=>!L.includes(v))}else f.sw.allowed=[...new Set(base.concat(L))].sort((a,b)=>a-b);NL.emit('cfg',d)}),'VLANs carried on the trunk');
add(IF,'switchport trunk native vlan <n>',(d,s,a)=>each(s,f=>{if(f.sw)f.sw.native=a[0]}),'Native (untagged) VLAN');
add(IF,'switchport trunk encapsulation dot1q',()=>{},'802.1Q tagging');
add(IF,'switchport nonegotiate',()=>{},'Turn off DTP');
add(IF,'no switchport',(d,s,a,o)=>each(s,f=>{if(d.type!=='l3switch')return o('% Only a Layer 3 switch has routed ports');if(f.sw){f._sw=f.sw;f.sw=null;NL.emit('cfg',d)}}),'Make it a routed port');
add(IF,'switchport',(d,s)=>each(s,f=>{if(!f.sw&&f._sw){f.sw=f._sw;f.ip=0;f.mask=0;NL.emit('cfg',d)}}),'Make it a switch port again');
add(IF,'ip helper-address <ip>',(d,s,a,o)=>each(s,f=>{if(!needL3(f,o))return;f.helper=a[0]}),'DHCP relay to a server');
add(IF,'no ip helper-address [rest]',(d,s)=>each(s,f=>{f.helper=0}),'Remove DHCP relay');
add(IF,'ip nat inside|outside',(d,s,a,o)=>each(s,f=>{if(d.type!=='router')return o('% NAT is configured on the router');f.nat=a[0];NL.emit('cfg',d)}),'NAT side of this interface');
add(IF,'no ip nat inside|outside',(d,s)=>each(s,f=>{f.nat=null}),'Remove NAT side');
add(IF,'ip access-group <word> in|out',(d,s,a,o)=>each(s,f=>{a[0]=aclKey(a[0]);if(!needL3(f,o))return;if(a[1]==='in')f.aclIn=a[0];else f.aclOut=a[0];if(!d.acls[a[0]])o(`% Warning: access-list ${a[0]} does not exist yet (everything is permitted until it does)`);NL.emit('cfg',d)}),'Apply an ACL');
add(IF,'no ip access-group <word> in|out',(d,s,a)=>each(s,f=>{if(a[1]==='in')f.aclIn=null;else f.aclOut=null;NL.emit('cfg',d)}),'Remove an ACL');
add(IF,'no ip access-group [rest]',(d,s)=>each(s,f=>{f.aclIn=null;f.aclOut=null}),'Remove ACLs');
const psOk=(f,o)=>{if(!f.ps){o('% Port security works on switch access ports');return false}if(f.sw.mode!=='access'){o(`Command rejected: ${f.name} is a trunk port.`);return false}return true};
add(IF,'switchport port-security',(d,s,a,o)=>each(s,f=>{if(psOk(f,o)){f.ps.on=true;NL.emit('cfg',d)}}),'Turn on port security');
add(IF,'no switchport port-security',(d,s)=>each(s,f=>{if(f.ps){f.ps.on=false;f.ps.macs=[];f.err=false;NL.emit('cfg',d);NL.emit('links')}}),'Turn off port security');
add(IF,'switchport port-security maximum <n>',(d,s,a,o)=>each(s,f=>{if(!psOk(f,o))return;if(a[0]<1||a[0]>132)return o('% Maximum is 1 to 132');f.ps.max=a[0];NL.emit('cfg',d)}),'How many MACs may use the port');
add(IF,'switchport port-security mac-address sticky',(d,s,a,o)=>each(s,f=>{if(!psOk(f,o))return;f.ps.sticky=true;for(const m of f.ps.macs)m.sticky=true;NL.emit('cfg',d)}),'Remember learned MACs in the config');
add(IF,'no switchport port-security mac-address sticky',(d,s)=>each(s,f=>{if(f.ps){f.ps.sticky=false;f.ps.macs=f.ps.macs.filter(m=>m.static)}}),'Stop sticky learning');
add(IF,'switchport port-security mac-address <word>',(d,s,a,o)=>each(s,f=>{if(!psOk(f,o))return;const m=a[0].toLowerCase().replace(/[.\-:]/g,'').replace(/(..)(?!$)/g,'$1:');if(!/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/.test(m))return o('% Invalid MAC address');if(!f.ps.macs.some(x=>x.mac===m))f.ps.macs.push({mac:m,static:true});NL.emit('cfg',d)}),'Allow one MAC address');
add(IF,'switchport port-security violation shutdown|restrict|protect',(d,s,a,o)=>each(s,f=>{if(psOk(f,o)){f.ps.viol=a[0];NL.emit('cfg',d)}}),'What to do with an unknown MAC');
add(IF,'encapsulation dot1Q <n>',(d,s,a,o)=>each(s,f=>{if(!f.isSub)return o('% Configure encapsulation on a subinterface (for example interface g0/2.10)');if(a[0]<1||a[0]>4094)return o('% Bad VLAN id');f.vlan=a[0];NL.emit('cfg',d)}),'802.1Q VLAN for this subinterface');
add(IF,'channel-group <n> mode active|passive|on|desirable|auto',(d,s,a,o)=>{if(!NL.isSwitchT(d.type))return o('% EtherChannel needs switch ports');each(s,f=>{if(!f.sw)return o(`% ${f.name} is not a switch port`);f.ec={group:a[0],mode:a[1]}});o(`Creating a port-channel interface Port-channel ${a[0]}`);NL.emit('cfg',d);NL.emit('links')},'Bundle ports into an EtherChannel');
add(IF,'no channel-group',(d,s)=>{each(s,f=>{f.ec=null});NL.emit('cfg',d);NL.emit('links')},'Take ports out of the bundle');
add(IF,'spanning-tree portfast',(d,s,a,o)=>{each(s,f=>{if(f.sw)f.portfast=true});o('%Warning: portfast should only be enabled on ports connected to a single host.')},'Skip listening/learning on host ports');
add(IF,'no spanning-tree portfast',(d,s)=>each(s,f=>{f.portfast=false}),'Normal STP start-up');
add(IF,'spanning-tree bpduguard enable',(d,s)=>{each(s,f=>{if(f.sw)f.bpduguard=true});NL.emit('cfg',d)},'Shut the port if a switch appears');
add(IF,'no spanning-tree bpduguard enable',(d,s)=>each(s,f=>{f.bpduguard=false}),'Turn off BPDU guard');
const hs=(f,g)=>{if(!f.hsrp||f.hsrp.grp!==g)f.hsrp={grp:g,vip:0,prio:100,preempt:false};return f.hsrp};
add(IF,'standby <n> ip <ip>',(d,s,a,o)=>each(s,f=>{if(!needL3(f,o))return;if(!f.ip)return o('% Give the interface an IP address first');if(!NL.same(f.ip,a[1],f.mask))return o(`% ${N(a[1])} is not in the subnet of ${f.name}`);if(a[1]===f.ip)return o('% Address already in use on this interface: the virtual IP must be a free address');hs(f,a[0]).vip=a[1];NL.emit('cfg',d)}),'HSRP virtual gateway address');
add(IF,'standby <n> priority <n>',(d,s,a,o)=>each(s,f=>{if(a[1]>255)return o('% Priority is 0 to 255');hs(f,a[0]).prio=a[1];NL.emit('cfg',d)}),'Higher priority becomes Active');
add(IF,'standby <n> preempt',(d,s,a)=>each(s,f=>{hs(f,a[0]).preempt=true;NL.emit('cfg',d)}),'Take over when this router is better');
add(IF,'no standby <n> [rest]',(d,s)=>each(s,f=>{f.hsrp=null;f.hsrpState=null;NL.emit('cfg',d)}),'Remove HSRP');
add(IF,'speed auto|10|100|1000',()=>{},'Port speed');
add(IF,'duplex auto|full|half',()=>{},'Duplex');
/* vlan */
add('vlan','name <word>',(d,s,a)=>{d.vlans.set(s.vlan,a[0]);NL.emit('cfg',d)},'VLAN name');
/* pool */
add('pool','network <ip> <mask>',(d,s,a)=>{s.pool.net=(a[0]&a[1])>>>0;s.pool.mask=a[1]},'Pool subnet');
add('pool','default-router <ip>',(d,s,a)=>{s.pool.gw=a[0]},'Gateway handed to clients');
add('pool','dns-server <ip>',(d,s,a)=>{s.pool.dns=a[0]},'DNS server handed to clients');

const aclKey=w=>/^\d+$/.test(String(w))?+w:w;
function aclAdd(d,n,rest,o,type){const t=rest.trim().split(/\s+/);const act=(t.shift()||'').toLowerCase();
 if(!/^(permit|deny)$/.test(act))return o('% Use: access-list N permit|deny ...');
 const wc=(t)=>{const a=t.shift();if(a===undefined)return null;if(a==='any')return{any:true};if(a==='host'){const h=I(t.shift());return h===null?null:{ip:h,wc:0}}
  const ip=I(a);if(ip===null)return null;const nx=t[0]!==undefined&&I(t[0])!==null?I(t.shift()):0;return{ip,wc:nx}};
 const std=type?type==='standard':n<100;let r;if(std){const src=wc(t);if(!src)return o('% Invalid source');r={action:act,src}}
 else{const proto=(t.shift()||'').toLowerCase();if(!/^(ip|tcp|udp|icmp)$/.test(proto))return o('% Protocol must be ip, tcp, udp or icmp');
  const src=wc(t),dst=wc(t);if(!src||!dst)return o('% Invalid address');let port=0;
  if(t[0]==='eq'){t.shift();const p=t.shift();port={www:80,http:80,domain:53,dns:53,bootps:67,bootpc:68}[p]||+p}r={action:act,ext:true,proto,src,dst,port}}
 if(!d.acls[n]){d.acls[n]=[];if(type)d.acls[n].type=type}d.acls[n].push(r);NL.emit('cfg',d)}
const wcs=w=>w.any?'any':w.wc===0?'host '+N(w.ip):N(w.ip)+' '+N(w.wc);
const aclLine=(n,r)=>`access-list ${n} ${r.action} ${r.ext?r.proto+' ':''}${wcs(r.src)}${r.ext?' '+wcs(r.dst):''}${r.port?' eq '+r.port:''}`;

/* ---------- show output ---------- */
function stat(f){if(!f.admin)return['administratively down','down'];if(f.err)return['down','down (err-disabled)'];const u=NL.ifUp(f);return[u?'up':'down',u?'up':'down']}
function showIpBrief(d){let s='Interface              IP-Address      OK? Method Status                Protocol\n';
 const L=d.ifs.filter(f=>f.kind!=='wifi').concat([...d.svis.values()],[...d.subs.values()]);
 for(const f of L){const[a,b]=stat(f);s+=pad(f.name,23)+pad(f.ip?N(f.ip):'unassigned',16)+'YES '+pad(f.dhcpc?'DHCP':f.ip?'manual':'unset',7)+pad(a,22)+b+'\n'}return s}
function showRoute(d){if(!d.ipRouting&&d.type!=='router')return 'Default gateway is '+(d.gw?N(d.gw):'not set')+'\n\nHost routing (no IP routing on this device)';
 let s='Codes: C - connected, S - static, O - OSPF, E2 - OSPF external type 2, * - candidate default\n\n';const rs=NL.routesOf(d);const def=rs.find(r=>r.mask===0);
 s+='Gateway of last resort is '+(def?N(def.via)+' to network 0.0.0.0':'not set')+'\n\n';
 rs.sort((a,b)=>a.net-b.net||b.mask-a.mask);
 for(const r of rs){const p=N(r.net)+'/'+mask2len(r.mask);s+=r.type==='C'?`C       ${p} is directly connected, ${r.ifc.name}\n`:r.type[0]==='O'?`${r.type==='O*E2'?'O*E2':'O   '}    ${p} [110/${r.cost}] via ${N(r.via)}, ${r.ifc?r.ifc.name:''}\n`:`S${r.mask===0?'*':' '}      ${p} [1/0] via ${N(r.via)}\n`}return s}
function showArp(d){let s='Protocol  Address          Age (min)  Hardware Addr      Type   Interface\n';
 for(const f of NL.l3ifs(d))if(f.ip)s+='Internet  '+pad(N(f.ip),17)+pad('-',11)+pad(f.mac,19)+'ARPA   '+f.name+'\n';
 for(const[ip,e]of d.arp)s+='Internet  '+pad(N(ip),17)+pad(Math.floor((S.now-e.t)/60),11)+pad(e.mac,19)+'ARPA   '+e.ifc.name+'\n';return s}
function showMac(d){if(!NL.isSwitchT(d.type))return '% Not a switch';let s='          Mac Address Table\n-------------------------------------------\nVlan    Mac Address         Type        Ports\n----    -----------         --------    -----\n';
 for(const[k,e]of d.mact){const[v,m]=k.split('|');s+=pad(v,8)+pad(m,20)+pad('DYNAMIC',12)+e.ifc.name+'\n'}return s+`Total Mac Addresses for this criterion: ${d.mact.size}`}
function showVlan(d){if(!NL.isSwitchT(d.type))return '% Not a switch';let s='VLAN Name                             Status    Ports\n---- -------------------------------- --------- -------------------------------\n';
 for(const[v,n]of[...d.vlans].sort((a,b)=>a[0]-b[0])){const ps=d.ifs.filter(f=>f.sw&&f.sw.mode==='access'&&f.sw.vlan===v).map(f=>f.name);
  const lines=[];for(let i=0;i<ps.length;i+=4)lines.push(ps.slice(i,i+4).join(', '));s+=pad(v,5)+pad(n,33)+pad('active',10)+(lines[0]||'')+'\n';for(const l of lines.slice(1))s+=' '.repeat(48)+l+'\n'}
 const orphan=[...new Set(d.ifs.filter(f=>f.sw&&f.sw.mode==='access'&&!d.vlans.has(f.sw.vlan)).map(f=>f.sw.vlan))];
 if(orphan.length)s+=`\n! Ports assigned to missing VLAN(s) ${orphan.join(', ')} are inactive`;return s}
function showStatus(d){let s='Port       Name               Status       Vlan       Duplex  Speed Type\n';
 for(const f of d.ifs){if(f.kind==='wifi')continue;const st=!f.admin?'disabled':f.err?'err-disabled':NL.ifUp(f)?'connected':'notconnect';const v=!f.sw?'routed':f.sw.mode==='trunk'?'trunk':f.sw.vlan;
  s+=pad(f.name,11)+pad((f.desc||'').slice(0,18),19)+pad(st,13)+pad(v,11)+pad('a-full',8)+pad(f.kind==='fiber'?'a-1000':f.name.startsWith('Fa')?'a-100':'a-1000',7)+(f.kind==='fiber'?'1000BaseSX SFP':'10/100/1000BaseTX')+'\n'}return s}
function showTrunk(d){const T=d.ifs.filter(f=>f.sw&&f.sw.mode==='trunk');if(!T.length)return 'No trunk ports.';let s='Port        Mode         Encapsulation  Status        Native vlan\n';
 for(const f of T)s+=pad(f.name,12)+pad('on',13)+pad('802.1q',15)+pad(NL.ifUp(f)?'trunking':'not-trunking',14)+f.sw.native+'\n';
 s+='\nPort        Vlans allowed on trunk\n';for(const f of T)s+=pad(f.name,12)+(f.sw.allowed?f.sw.allowed.join(','):'1-4094')+'\n';return s}
function showIf(d,f){if(!f)return '% Invalid interface';const[a,b]=stat(f);const p=NL.peer(f);
 return `${f.name} is ${a}, line protocol is ${b}\n  Hardware is ${f.kind==='fiber'?'1000BaseSX SFP':f.isSvi?'EtherSVI':'Gigabit Ethernet'}, address is ${f.mac}\n`+(f.ip?`  Internet address is ${N(f.ip)}/${mask2len(f.mask)}\n`:'')+(f.desc?`  Description: ${f.desc}\n`:'')+(p?`  Connected to ${p.dev.name} ${p.name} (${f.link.kind==='fiber'?'fiber':f.link.kind==='xo'?'Cat6 crossover':'Cat6 straight-through'})\n`:'')+(f.link&&f.link.bad?`  No link: ${f.link.bad}\n`:'')+(f.err?'  Err-disabled by port security. Remove the cause, then shutdown and no shutdown.\n':'')+`  ${f.rx} packets input, ${f.tx} packets output`}
const psPorts=d=>d.ifs.filter(f=>f.ps&&f.ps.on);
function showPs(d){if(!NL.isSwitchT(d.type))return '% Not a switch';let s='Secure Port  MaxSecureAddr  CurrentAddr  SecurityViolation  Security Action\n               (Count)       (Count)          (Count)\n---------------------------------------------------------------------------\n';
 for(const f of psPorts(d))s+=pad(f.name,13)+pad(f.ps.max,15)+pad(f.ps.macs.length,13)+pad(f.ps.count,19)+f.ps.viol[0].toUpperCase()+f.ps.viol.slice(1)+'\n';
 return s+'---------------------------------------------------------------------------\nTotal Addresses in System : '+psPorts(d).reduce((n,f)=>n+f.ps.macs.length,0)}
function showPsIf(d,f){if(!f||!f.ps)return '% Invalid interface';const P=f.ps;
 return `Port Security              : ${P.on?'Enabled':'Disabled'}\nPort Status                : ${!P.on?'Secure-down':f.err?'Secure-shutdown':NL.ifUp(f)?'Secure-up':'Secure-down'}\nViolation Mode             : ${P.viol[0].toUpperCase()+P.viol.slice(1)}\nMaximum MAC Addresses      : ${P.max}\nTotal MAC Addresses        : ${P.macs.length}\nConfigured MAC Addresses   : ${P.macs.filter(m=>m.static).length}\nSticky MAC Addresses       : ${P.macs.filter(m=>m.sticky).length}\nLast Source Address        : ${P.last||(P.macs[0]||{}).mac||'0000.0000.0000'}\nSecurity Violation Count   : ${P.count}`}
function showPsAddr(d){let s='          Secure Mac Address Table\n-----------------------------------------------------------\nVlan    Mac Address         Type                     Ports\n----    -----------         ----                     -----\n';
 for(const f of psPorts(d))for(const m of f.ps.macs)s+=pad(f.sw.vlan,8)+pad(m.mac,20)+pad(m.static?'SecureConfigured':m.sticky?'SecureSticky':'SecureDynamic',25)+f.name+'\n';return s}
const U6=a=>NL.fmt6(a).toUpperCase();
const v6R=(d,o)=>{if(d.type!=='router'&&d.type!=='l3switch'){o('% IPv6 routing needs a router or a Layer 3 switch');return false}return true};
add(CF,'ipv6 unicast-routing',(d,s,a,o)=>{if(!v6R(d,o))return;d.v6route=true;NL.emit('cfg',d)},'Route IPv6 and send Router Advertisements');
add(CF,'no ipv6 unicast-routing',(d)=>{d.v6route=false;NL.emit('cfg',d)},'Stop routing IPv6');
add(CF,'ipv6 route <word> <word> [rest]',(d,s,a,o)=>{if(!v6R(d,o))return;const P=NL.parse6p(a[0]);if(!P)return o('% Invalid prefix. Use the form 2001:db8:acad::/48 or ::/0');
 let via,ifName;const w=[a[1],...a[2].split(/\s+/).filter(Boolean)];for(const x of w){const v=NL.parse6(x);if(v!==null){via=v;continue}const r=getIf(d,[x],0,false);if(r&&r.f){ifName=r.f.name;continue}return o(`% Invalid next hop: ${x}`)}
 if(via===undefined&&!ifName)return o('% Give a next-hop address or an exit interface');if(via!==undefined&&NL.isLL(via)&&!ifName)return o('% Interface has to be specified for a link-local nexthop');
 const p=NL.net6(P.a,P.len);d.r6=d.r6.filter(r=>!(r.p===p&&r.len===P.len));d.r6.push({p,len:P.len,via,ifName});NL.emit('cfg',d)},'Static IPv6 route');
add(CF,'no ipv6 route <word> [rest]',(d,s,a,o)=>{const P=NL.parse6p(a[0]);if(!P)return o('% Invalid prefix');const p=NL.net6(P.a,P.len);d.r6=d.r6.filter(r=>!(r.p===p&&r.len===P.len));NL.emit('cfg',d)},'Remove a static IPv6 route');
add(IF,'ipv6 address <word> [rest]',(d,s,a,o)=>each(s,f=>{if(!needL3(f,o))return;const P=NL.parse6p(a[0]);if(!P)return o('% Invalid IPv6 address. Use the form 2001:db8:acad:10::1/64');
 const eui=/^eui/i.test(a[1]||'');if(/^link/i.test(a[1]||''))return o('% Link-local addresses are built automatically from the MAC (FE80::/10 + EUI-64)');
 if(eui&&P.len!==64)return o('% EUI-64 needs a /64 prefix');const A=eui?NL.net6(P.a,64)|NL.eui64(f.mac):P.a;
 if(NL.isLL(A))return o('% FE80:: addresses are link-local; give a global address such as 2001:db8:...');
 for(const g of NL.l3ifs(d))if(g!==f)for(const x of NL.glob6(g))if(NL.net6(x.a,Math.min(x.len,P.len))===NL.net6(A,Math.min(x.len,P.len)))return o(`% ${U6(NL.net6(A,P.len))}/${P.len} overlaps with ${g.name}`);
 f.v6=(f.v6||[]).filter(x=>NL.net6(x.a,x.len)!==NL.net6(A,P.len));f.v6.push({a:A,len:P.len,eui});NL.emit('cfg',d)}),'IPv6 address for this interface');
add(IF,'no ipv6 address [rest]',(d,s,a)=>each(s,f=>{const P=NL.parse6p(a[0]);f.v6=P?(f.v6||[]).filter(x=>x.a!==P.a&&NL.net6(x.a,x.len)!==NL.net6(P.a,P.len)):[];NL.emit('cfg',d)}),'Remove IPv6 addresses');
add(IF,'ipv6 enable',(d,s,a,o)=>each(s,f=>{if(!needL3(f,o))return;f.v6en=true;NL.emit('cfg',d)}),'Link-local IPv6 only');
add(IF,'no ipv6 enable',(d,s)=>each(s,f=>{f.v6en=false;NL.emit('cfg',d)}),'Turn off link-local IPv6');
add(EX,'show ipv6 interface brief',(d,s,a,o)=>{flag('cmd:'+d.name+':show ipv6 int');let t='';for(const f of NL.l3ifs(d)){if(f.kind==='wifi')continue;const A=NL.addrs6(f);const st=!f.admin?'administratively down/down':NL.ifUp(f)?'up/up':'down/down';
 t+=pad(f.name,23)+'['+st+']\n'+(A.length?A.map(x=>'    '+U6(x.a)+'\n').join(''):'    unassigned\n')}o(t)},'IPv6 addresses per interface');
add(EX,'show ipv6 route',(d,s,a,o)=>{flag('cmd:'+d.name+':show ipv6 route');const R=NL.routes6(d);let t=`IPv6 Routing Table - default - ${R.length} entries\nCodes: C - Connected, L - Local, S - Static, ND - ND Default\n`;
 const ord={S:0,ND:0,C:1,L:2};R.sort((x,y)=>(x.p<y.p?-1:x.p>y.p?1:0)||ord[x.type]-ord[y.type]);
 for(const r of R){t+=pad(r.type,4)+U6(r.p)+'/'+r.len+` [${r.type==='S'?'1/0':r.type==='ND'?'2/0':'0/0'}]\n     via `+(r.type==='C'?r.ifc.name+', directly connected':r.type==='L'?r.ifc.name+', receive':(r.via!==undefined?U6(r.via):'')+(r.ifName?', '+r.ifName:''))+'\n'}
 if(!d.v6route&&!R.length)t+='(empty: no IPv6 addresses configured)\n';o(t)},'IPv6 routing table');
add(EX,'show ipv6 neighbors',(d,s,a,o)=>{let t='IPv6 Address                              Age Link-layer Addr State Interface\n';for(const[k,v]of d.nd)t+=pad(U6(k),42)+pad(Math.floor((NL.S.now-v.t)/60),4)+pad(v.mac.replace(/:/g,'').replace(/(....)(?=.)/g,'$1.'),15)+pad('REACH',6)+v.ifc.name+'\n';o(t)},'IPv6 neighbor cache (NDP)');
async function iosPing6(d,t,o){const a=NL.parse6(t.trim().split(/\s+/)[0]);o(`Type escape sequence to abort.\nSending 5, 100-byte ICMP Echos to ${U6(a)}, timeout is 2 seconds:`);
 let ok=0;for(let i=1;i<=5;i++){const r=await NL.ping6(d,a,{seq:i});const c=r.err==='noroute'?'%':r.err?'.':r.type==='reply'?'!':r.type==='unreach'?'U':'.';if(c==='%'){o('% No valid route for destination');return}if(c==='!')ok++;o(c,'inline')}
 o(`\nSuccess rate is ${ok*20} percent (${ok}/5)`)}
const swOnly=(d,o)=>{if(!NL.isSwitchT(d.type)||d.type==='ap'){o('% DHCP snooping and ARP inspection run on switches');return false}return true};
const vlArg=(w,o)=>{const L=NL.vlRange(w);if(!L||!L.length){o('% Give VLANs like 10 or 10,20 or 10-20');return null}return L};
add(CF,'ip dhcp snooping',(d,s,a,o)=>{if(!swOnly(d,o))return;d.snoop.on=true;NL.emit('cfg',d)},'Turn on DHCP snooping globally');
add(CF,'no ip dhcp snooping',(d)=>{d.snoop.on=false;NL.emit('cfg',d)},'Turn off DHCP snooping');
add(CF,'ip dhcp snooping vlan <word>',(d,s,a,o)=>{if(!swOnly(d,o))return;const L=vlArg(a[0],o);if(!L)return;d.snoop.vlans=[...new Set(d.snoop.vlans.concat(L))].sort((x,y)=>x-y);if(!d.snoop.on)o('% Note: snooping also needs the global command "ip dhcp snooping"');NL.emit('cfg',d)},'Snoop DHCP on these VLANs');
add(CF,'no ip dhcp snooping vlan <word>',(d,s,a,o)=>{const L=vlArg(a[0],o);if(!L)return;d.snoop.vlans=d.snoop.vlans.filter(v=>!L.includes(v));NL.emit('cfg',d)},'Stop snooping on these VLANs');
add(CF,'ip dhcp snooping information option',()=>{},'Insert option 82 (default)');
add(CF,'no ip dhcp snooping information option',()=>{},'Do not insert option 82');
add(CF,'ip arp inspection vlan <word>',(d,s,a,o)=>{if(!swOnly(d,o))return;const L=vlArg(a[0],o);if(!L)return;d.dai.vlans=[...new Set(d.dai.vlans.concat(L))].sort((x,y)=>x-y);if(!d.snoop.on||!L.every(v=>d.snoop.vlans.includes(v)))o('% Warning: ARP inspection checks the DHCP snooping bindings. Without snooping on these VLANs every untrusted ARP is dropped.');NL.emit('cfg',d)},'Dynamic ARP Inspection on these VLANs');
add(CF,'no ip arp inspection vlan <word>',(d,s,a,o)=>{const L=vlArg(a[0],o);if(!L)return;d.dai.vlans=d.dai.vlans.filter(v=>!L.includes(v));NL.emit('cfg',d)},'Turn off ARP inspection');
add(IF,'ip dhcp snooping trust',(d,s,a,o)=>each(s,f=>{if(!f.sw)return o(`% ${f.name} is not a switch port`);f.dhcpTrust=true;NL.emit('cfg',d)}),'DHCP servers may answer through this port');
add(IF,'no ip dhcp snooping trust',(d,s)=>each(s,f=>{f.dhcpTrust=false;NL.emit('cfg',d)}),'Untrust this port');
add(IF,'ip dhcp snooping limit rate <n>',()=>{},'Limit DHCP packets per second');
add(IF,'ip arp inspection trust',(d,s,a,o)=>each(s,f=>{if(!f.sw)return o(`% ${f.name} is not a switch port`);f.arpTrust=true;NL.emit('cfg',d)}),'Do not inspect ARP on this port');
add(IF,'no ip arp inspection trust',(d,s)=>each(s,f=>{f.arpTrust=false;NL.emit('cfg',d)}),'Inspect ARP on this port');
add(EX,'show ip dhcp snooping binding',(d,s,a,o)=>{flag('cmd:'+d.name+':show snooping binding');let t='MacAddress          IpAddress        Lease(sec)  Type           VLAN  Interface\n------------------  ---------------  ----------  -------------  ----  --------------------\n';
 for(const[m,b]of d.snoop.binds)t+=pad(m.toUpperCase(),20)+pad(N(b.ip),17)+pad(86400-Math.floor(NL.S.now-b.t),12)+pad('dhcp-snooping',15)+pad(b.vlan,6)+b.ifc+'\n';o(t+'Total number of bindings: '+d.snoop.binds.size)},'Who got which address on which port');
add(EX,'show ip dhcp snooping',(d,s,a,o)=>{flag('cmd:'+d.name+':show snooping');let t=`Switch DHCP snooping is ${d.snoop.on?'enabled':'disabled'}\nDHCP snooping is configured on following VLANs:\n${d.snoop.vlans.join(',')||'none'}\nPackets dropped on untrusted ports: ${d.snoop.drops}\n\nInterface                  Trusted    Allow option    Rate limit (pps)\n-----------------------    -------    ------------    ----------------\n`;
 for(const f of d.ifs)if(f.dhcpTrust)t+=pad(f.name,27)+pad('yes',11)+pad('yes',16)+'unlimited\n';o(t)},'Snooping state and trusted ports');
add(EX,'show ip arp inspection',(d,s,a,o)=>{flag('cmd:'+d.name+':show arp inspection');let t=' Vlan     Configuration    Operation   ACL Match          Static ACL\n ----     -------------    ---------   ---------          ----------\n';
 for(const v of d.dai.vlans)t+=' '+pad(v,9)+pad('Enabled',17)+pad('Active',12)+'\n';t+=`\n Dropped (no binding): ${d.dai.drops}\n\n Interface        Trust State\n ---------------  -----------\n`;for(const f of d.ifs)if(f.sw&&NL.linkUp(f))t+=' '+pad(f.name,17)+(f.arpTrust?'Trusted':'Untrusted')+'\n';o(t)},'ARP inspection state and drops');
const LVL=['emergencies','alerts','critical','errors','warnings','notifications','informational','debugging'];
const netOnly=(d,o)=>{if(NL.isHostT(d.type)){o('% Not supported here');return false}return true};
add(CF,'logging host <ip>',(d,s,a,o)=>{if(!netOnly(d,o))return;if(!d.logging.hosts.includes(a[0]))d.logging.hosts.push(a[0]);NL.emit('cfg',d)},'Send syslog messages to this server');
add(CF,'no logging host <ip>',(d,s,a)=>{d.logging.hosts=d.logging.hosts.filter(h=>h!==a[0]);NL.emit('cfg',d)},'Stop sending syslog to this server');
add(CF,'logging trap <word>',(d,s,a,o)=>{const w=a[0].toLowerCase();let n=/^\d$/.test(w)?+w:LVL.findIndex(l=>l.startsWith(w));if(n<0||n>7)return o('% Levels: 0 emergencies … 6 informational, 7 debugging');d.logging.trap=n;NL.emit('cfg',d)},'Lowest severity sent to the syslog server');
add(CF,'service timestamps log datetime [rest]',()=>{},'Time-stamp log messages (on by default here)');
add(CF,'ntp server <ip>',(d,s,a,o)=>{if(!netOnly(d,o))return;if(!d.ntp.servers.includes(a[0]))d.ntp.servers.push(a[0]);d.ntp.last=-99;NL.emit('cfg',d)},'Take the time from this NTP server');
add(CF,'no ntp server <ip>',(d,s,a)=>{d.ntp.servers=d.ntp.servers.filter(h=>h!==a[0]);NL.ntpWatch();NL.emit('cfg',d)},'Stop using this NTP server');
add(CF,'snmp-server community <word> ro|rw [rest]',(d,s,a,o)=>{if(!netOnly(d,o))return;const acl=(a[2]||'').trim();d.snmp.comms[a[0]]={mode:a[1],acl:acl?(/^\d+$/.test(acl)?+acl:acl):null};NL.emit('cfg',d)},'SNMP v2c community (a shared password)');
add(CF,'no snmp-server community <word> [rest]',(d,s,a,o)=>{if(!d.snmp.comms[a[0]])return o(`% Community ${a[0]} does not exist`);delete d.snmp.comms[a[0]];NL.emit('cfg',d)},'Remove an SNMP community');
add(CF,'snmp-server location <rest>',(d,s,a)=>{d.snmp.loc=a[0];NL.emit('cfg',d)},'Where the device is');
add(CF,'snmp-server contact <rest>',(d,s,a)=>{d.snmp.contact=a[0];NL.emit('cfg',d)},'Who looks after it');
add(EX,'show clock',(d,s,a,o)=>{flag('cmd:'+d.name+':show clock');o(NL.clockStr(d,true))},'Device clock');
add(EX,'show ntp status',(d,s,a,o)=>{flag('cmd:'+d.name+':show ntp');const n=d.ntp;o(n.synced?`Clock is synchronized, stratum ${n.stratum}, reference is ${N(n.ref)}\nnominal freq is 250.0000 Hz, actual freq is 250.0000 Hz, precision is 2**10\nreference time is ${NL.clockStr(d)}`:`Clock is unsynchronized, stratum 16, no reference clock${n.servers.length?'\n(waiting for an answer from '+n.servers.map(N).join(', ')+')':''}`)},'NTP sync state');
add(EX,'show ntp associations',(d,s,a,o)=>{const n=d.ntp;let t='  address         ref clock       st   when   poll reach  delay  offset   disp\n';for(const h of n.servers){const on=n.synced&&n.ref===h;t+=(on?'*~':' ~')+pad(N(h),16)+pad(on?'.GPS.':'.INIT.',16)+pad(on?n.stratum-1:16,5)+pad(on?Math.floor(NL.S.now-n.last):'-',7)+pad(64,7)+pad(on?377:0,6)+pad(on?'1.2':'0.0',7)+pad(on?'0.3':'0.0',9)+(on?'1.1':'15937.')+'\n'}o(t+' * sys.peer, # selected, + candidate, - outlyer, x falseticker, ~ configured')},'NTP servers');
add(EX,'show logging',(d,s,a,o)=>{flag('cmd:'+d.name+':show logging');const L=d.logging;let t=`Syslog logging: enabled\n    Console logging: level debugging\n    Buffer logging:  level debugging\n    Trap logging: level ${LVL[L.trap]}, ${L.sent} message lines logged\n`;for(const h of L.hosts)t+=`        Logging to ${N(h)}  (udp port 514)\n`;
 t+='\nLog Buffer:\n'+NL.S.log.filter(x=>x.dev===d.name&&x.text[0]==='%').slice(-20).map(x=>x.text).join('\n');o(t)},'Local log buffer and syslog targets');
add(EX,'show snmp community',(d,s,a,o)=>{const E=Object.entries(d.snmp.comms);o(E.length?E.map(([c,v])=>`Community name: ${c}\nCommunity Index: ${c}\nstorage-type: nonvolatile        active\nAccess: ${v.mode==='rw'?'read-write':'read-only'}${v.acl?'\nAccess-list: '+v.acl:''}\n`).join('\n'):'% SNMP agent not enabled (no communities)')},'SNMP communities');
function showStp(d){if(d.type!=='switch'&&d.type!=='l3switch')return '% Not a switch';NL.stpRun();if(!d.stp.on)return 'Spanning tree instance(s) for vlan 1 does not exist.';const r=d.rootDev||d;
 let t=`VLAN0001\n  Spanning tree enabled protocol ${d.stp.mode==='rapid-pvst'?'rstp':'ieee'}\n  Root ID    Priority    ${r.stp.prio+1}\n             Address     ${NL.bmac(r)}\n`+(r===d?'             This bridge is the root\n':`             Cost        ${d.rootCost}\n             Port        ${d.rootPort?d.rootPort.name:'-'} (${r.name})\n`)+
 `\n  Bridge ID  Priority    ${d.stp.prio+1}  (priority ${d.stp.prio} sys-id-ext 1)\n             Address     ${NL.bmac(d)}\n\nInterface           Role Sts Cost      Prio.Nbr Type\n------------------- ---- --- --------- -------- --------------------------------\n`;
 for(const f of d.ifs){if(!f.sw||!NL.linkUp(f)||!f.role)continue;t+=pad(f.name,20)+pad(f.role,5)+pad(f.stp,4)+pad(f.bun?3:/^Fa/.test(f.name)?19:4,10)+pad('128.'+(d.ifs.indexOf(f)+1),9)+(f.portfast?'P2p Edge':'P2p')+(f.bun?' (in '+f.bun.split(':')[1].replace(/^/,'Po')+')':'')+'\n'}return t}
function showEc(d){const G=new Map();for(const f of d.ifs)if(f.ec){if(!G.has(f.ec.group))G.set(f.ec.group,[]);G.get(f.ec.group).push(f)}NL.stpRun();
 let t='Flags:  D - down        P - bundled in port-channel\n        I - stand-alone s - suspended\n        S - Layer2      U - in use\n\nNumber of channel-groups in use: '+G.size+'\nGroup  Port-channel  Protocol    Ports\n------+-------------+-----------+-----------------------------------------------\n';
 for(const[g,M]of G){const up=M.some(f=>f.ecSt==='P');const pr={active:'LACP',passive:'LACP',desirable:'PAgP',auto:'PAgP',on:'-'}[M[0].ec.mode];t+=pad(g,7)+pad('Po'+g+'(S'+(up?'U':'D')+')',14)+pad(pr,12)+M.map(f=>f.name+'('+f.ecSt+')').join('  ')+'\n'}return G.size?t:t+'(no channel groups)'}
function showBind(d){let s='IP address       Client-ID/Hardware address  Lease expiration  Type\n';for(const p of d.pools)for(const[m,ip]of Object.entries(p.leases||{}))s+=pad(N(ip),17)+pad(m,28)+pad('1 day',18)+'Automatic\n';return s}
function showNat(d){let s='Pro  Inside global         Inside local          Outside global\n';for(const z of d.nat.statics)s+=pad(z.proto||'---',5)+pad(N(z.g)+(z.proto?':'+z.gport:''),22)+pad(N(z.in)+(z.proto?':'+z.inPort:''),22)+'---\n';for(const[k,e]of d.nat.table)s+=pad(e.proto,5)+pad(N(e.pub)+':'+k.slice(1),22)+pad(N(e.ip)+':'+(e.port||e.id),22)+N(e.dst)+'\n';return d.nat.table.size||d.nat.statics.length?s:s+'(empty: no traffic has been translated yet)'}
function showAcl(d){const ks=Object.keys(d.acls);if(!ks.length)return 'No access lists configured.';let s='';for(const n of ks){const T=d.acls[n].type||(+n<100?'standard':'extended');s+=`${T==='standard'?'Standard':'Extended'} IP access list ${n}\n`;d.acls[n].forEach((r,i)=>{s+=`    ${(i+1)*10} ${aclLine(n,r).replace(/^access-list \S+ /,'')}${r.hits?` (${r.hits} matches)`:''}\n`})}return s}
function showLldp(d){let s='Capability codes: (R) Router, (B) Bridge, (S) Station\n\nDevice ID           Local Intf     Hold-time  Capability      Port ID\n';let n=0;for(const f of d.ifs){const p=NL.peer(f);if(!p||!NL.linkUp(f)||!p.dev.lldp)continue;n++;const cap=p.dev.type==='router'?'R':NL.isSwitchT(p.dev.type)?'B':p.dev.type==='l3switch'?'B,R':'S';s+=pad(p.dev.name,20)+pad(f.name,15)+pad('120',11)+pad(cap,16)+p.name+'\n'}return s+`\nTotal entries displayed: ${n}`}
function showCdp(d){let s='Device ID        Local Intrfce     Platform           Port ID\n';for(const f of d.ifs){const p=NL.peer(f);if(!p||!NL.linkUp(f))continue;s+=pad(p.dev.name,17)+pad(f.name,18)+pad(p.dev.model.split(' ')[0],19)+p.name+'\n'}return s}
const t7=p=>{const k='dsfd;kfoA,.iyewrkldJKD';let o='08';for(let i=0;i<p.length;i++)o+=(p.charCodeAt(i)^k.charCodeAt((8+i)%k.length)).toString(16).padStart(2,'0').toUpperCase();return o};
function runConf(d){const L=['Building configuration...','','Current configuration:','!','hostname '+d.name,'!'];
 if(d.pwEnc)L.splice(4,0,'service password-encryption');if(d.https)L.push('ip http secure-server');if(d.httpAuth)L.push('ip http authentication local');if(d.restconf)L.push('restconf');if(d.noLookup)L.push('no ip domain-lookup');if(d.pwMin)L.push('security passwords min-length '+d.pwMin);if(d.block)L.push(`login block-for ${d.block.secs} attempts ${d.block.tries} within ${d.block.within}`);if(d.lldp)L.push('lldp run');if(d.noCdp)L.push('no cdp run');
 if(d.enSecret)L.push('enable secret 5 $1$mERr$'+btoa(d.enSecret).replace(/=/g,'').slice(0,18),'!');
 for(const[u,x]of Object.entries(d.users||{}))L.push(`username ${u}${x.priv>1?' privilege '+x.priv:''} ${x.plain?(d.pwEnc?'password 7 '+t7(x.secret):'password 0 '+x.secret):'secret 5 $1$'+btoa(x.secret).replace(/=/g,'').slice(0,16)}`);
 if(d.domain)L.push('ip domain-name '+d.domain);if(d.rsa)L.push('ip ssh version 2');if(d.domain||d.rsa||Object.keys(d.users||{}).length)L.push('!');
 if(d.type==='l3switch'&&d.ipRouting)L.push('ip routing','!');
 if(d.v6route)L.push('ipv6 unicast-routing','!');
 if(d.logging.trap!==6)L.push('logging trap '+LVL[d.logging.trap]);for(const h of d.logging.hosts)L.push('logging host '+N(h));
 for(const[c,v]of Object.entries(d.snmp.comms))L.push(`snmp-server community ${c} ${v.mode.toUpperCase()}${v.acl?' '+v.acl:''}`);if(d.snmp.loc)L.push('snmp-server location '+d.snmp.loc);if(d.snmp.contact)L.push('snmp-server contact '+d.snmp.contact);
 for(const h of d.ntp.servers)L.push('ntp server '+N(h));
 if(d.snoop.vlans.length)L.push('ip dhcp snooping vlan '+d.snoop.vlans.join(','));if(d.snoop.on)L.push('ip dhcp snooping');if(d.dai.vlans.length)L.push('ip arp inspection vlan '+d.dai.vlans.join(','));
 for(const p of d.pools){L.push('ip dhcp pool '+p.name);if(p.mask)L.push(' network '+N(p.net)+' '+N(p.mask));if(p.gw)L.push(' default-router '+N(p.gw));if(p.dns)L.push(' dns-server '+N(p.dns));L.push('!')}
 if(NL.isSwitchT(d.type))for(const[v,n]of d.vlans)if(v!==1)L.push('vlan '+v,' name '+n,'!');
 if(d.type==='switch'||d.type==='l3switch'){if(d.stp.mode!=='pvst')L.push('spanning-tree mode '+d.stp.mode);if(!d.stp.on)L.push('no spanning-tree vlan 1');if(d.stp.prio!==32768)L.push('spanning-tree vlan 1 priority '+d.stp.prio);L.push('!')}
 for(const f of d.ifs.concat([...d.svis.values()],[...d.subs.values()])){if(f.kind==='wifi')continue;L.push('interface '+f.name);if(f.desc)L.push(' description '+f.desc);if(f.isSub&&f.vlan)L.push(' encapsulation dot1Q '+f.vlan);if(f.ec)L.push(` channel-group ${f.ec.group} mode ${f.ec.mode}`);if(f.portfast)L.push(' spanning-tree portfast');if(f.bpduguard)L.push(' spanning-tree bpduguard enable');
  if(f.sw){if(f.sw.mode==='trunk'){L.push(' switchport mode trunk');if(f.sw.allowed)L.push(' switchport trunk allowed vlan '+f.sw.allowed.join(','));if(f.sw.native!==1)L.push(' switchport trunk native vlan '+f.sw.native)}else{if(f.sw.vlan!==1)L.push(' switchport access vlan '+f.sw.vlan);L.push(' switchport mode access')}}
  else{if(d.type==='l3switch'&&!f.isSvi)L.push(' no switchport');L.push(f.dhcpc?' ip address dhcp':f.ip?' ip address '+N(f.ip)+' '+N(f.mask):' no ip address')}
  if(f.ps&&f.ps.on){L.push(' switchport port-security');if(f.ps.max!==1)L.push(' switchport port-security maximum '+f.ps.max);if(f.ps.viol!=='shutdown')L.push(' switchport port-security violation '+f.ps.viol);if(f.ps.sticky)L.push(' switchport port-security mac-address sticky');
   for(const m of f.ps.macs)if(m.sticky||m.static)L.push(' switchport port-security mac-address '+(m.sticky?'sticky ':'')+m.mac)}
  if(f.hsrp&&f.hsrp.vip){L.push(` standby ${f.hsrp.grp} ip ${N(f.hsrp.vip)}`);if(f.hsrp.prio!==100)L.push(` standby ${f.hsrp.grp} priority ${f.hsrp.prio}`);if(f.hsrp.preempt)L.push(` standby ${f.hsrp.grp} preempt`)}
  if(f.dhcpTrust)L.push(' ip dhcp snooping trust');if(f.arpTrust)L.push(' ip arp inspection trust');
  if(f.v6en&&!(f.v6||[]).length)L.push(' ipv6 enable');for(const x of f.v6||[])L.push(' ipv6 address '+(x.eui?U6(NL.net6(x.a,64))+'/64 eui-64':U6(x.a)+'/'+x.len));
  if(f.helper)L.push(' ip helper-address '+N(f.helper));if(f.nat)L.push(' ip nat '+f.nat);if(f.aclIn)L.push(' ip access-group '+f.aclIn+' in');if(f.aclOut)L.push(' ip access-group '+f.aclOut+' out');
  if(!f.admin)L.push(' shutdown');L.push('!')}
 if(d.nat.over)L.push(`ip nat inside source list ${d.nat.list} interface ${d.nat.ifc} overload`);
 for(const z of d.nat.statics)L.push(z.proto?`ip nat inside source static tcp ${N(z.in)} ${z.inPort} ${N(z.g)} ${z.gport}`:`ip nat inside source static ${N(z.in)} ${N(z.g)}`);
 if(d.ospf){const O=d.ospf;L.push('router ospf '+O.pid);if(O.rid)L.push(' router-id '+N(O.rid));for(const p of O.passive)L.push(' passive-interface '+p);for(const x of O.nets)L.push(` network ${N(x.ip)} ${N(x.wc)} area ${x.area}`);if(O.dio)L.push(' default-information originate');L.push('!')}
 for(const r of d.routes)L.push('ip route '+N(r.net)+' '+N(r.mask)+' '+N(r.via));
 for(const r of d.r6)L.push('ipv6 route '+U6(r.p)+'/'+r.len+(r.ifName?' '+r.ifName:'')+(r.via!==undefined?' '+U6(r.via):''));
 if(d.type==='switch'&&d.gw)L.push('ip default-gateway '+N(d.gw));
 for(const n of Object.keys(d.acls)){const A=d.acls[n];if(A.type){L.push(`ip access-list ${A.type} ${n}`);for(const r of A)L.push(aclLine(n,r).replace(/^access-list \S+ /,' '))}else for(const r of A)L.push(aclLine(n,r))}
 if(d.type==='switch'||d.type==='l3switch'||d.type==='router'){const V=d.vty;const TO=d.execTO||{},eto=k=>TO[k]?[` exec-timeout ${TO[k].m} ${TO[k].s}`]:[];if(d.banner)L.push(`banner motd ^C${d.banner}^C`);L.push('!','line con 0',...eto('con'),' logging synchronous','line vty 0 4',...eto('vty'));if(V.pass)L.push(d.pwEnc?' password 7 '+t7(V.pass):' password '+V.pass);if(V.acl)L.push(' access-class '+V.acl+' in');L.push(V.login==='local'?' login local':V.login?' login':' no login');if(V.transport!=='all')L.push(' transport input '+V.transport)}
 L.push('!','end');return L.join('\n')}

/* ---------- ping / traceroute ---------- */
const rtt=()=>Math.max(1,Math.round(1+Math.random()*3));
async function target(d,t,o){t=(t||'').trim().split(/\s+/)[0];if(!t){o('% Incomplete command.');return null}const n=I(t);if(n!==null)return n;
 if(!d.dns&&!NL.isHostT(d.type)){o(`Translating "${t}"...domain server (255.255.255.255)\n% Unrecognized host or address, or protocol not running.`);return null}
 const r=await NL.resolve(d,t);if(r.err){o(NL.isHostT(d.type)?`Ping request could not find host ${t}. Please check the name and try again.`:`% Unrecognized host or address: ${t}`);if(r.err==='nx'||r.err==='timeout')flag('nslookup-fail');return null}return r.ip}
async function iosPing(d,t,o){if(NL.parse6((t||'').trim().split(/\s+/)[0])!==null)return iosPing6(d,t,o);const ip=await target(d,t,o);if(ip===null)return;o(`Type escape sequence to abort.\nSending 5, 100-byte ICMP Echos to ${N(ip)}, timeout is 2 seconds:`);
 let line='',ok=0;for(let i=1;i<=5;i++){const r=await NL.ping(d,ip,{seq:i});const c=r.err?'.':r.type===0?'!':r.type===3?'U':'.';if(c==='!')ok++;line+=c;o(c,'inline')}
 o(`\nSuccess rate is ${ok*20} percent (${ok}/5)`)}
async function iosTrace(d,t,o){const ip=await target(d,t,o);if(ip===null)return;o(`Type escape sequence to abort.\nTracing the route to ${N(ip)}\n`);
 for(let h=1;h<=12;h++){const r=await NL.ping(d,ip,{ttl:h,seq:100+h});if(r.err){o(`  ${h}   *    *    *`);if(h>=4&&r.err)break;continue}o(`  ${h} ${N(r.from)} ${rtt()} msec ${rtt()} msec ${rtt()} msec`);if(r.type===0||r.type===3)break}}

/* ---------- Windows-style host shell ---------- */
async function hostCmd(d,line,o){const t=line.trim().split(/\s+/);const c=(t[0]||'').toLowerCase();const f=d.ifs.find(x=>x.kind==='wifi'&&x.link)||d.ifs[0];
 const flagCmd=()=>flag('cmd:'+d.name+':'+c);
 if(!c)return;
 if(c==='help'||c==='?')return o('Commands: ipconfig [/all | /renew | /renew6 | /release], ping <host or IPv6> [-n N], tracert <host>, nslookup <name>, arp -a, arp -d, snmpwalk / snmpget -v2c -c <community> <ip>, snmpset -v2c -c <community> <ip> sysLocation.0 s "text", syslog (on a syslog server), curl <url>, ssh -l <user> <host>, telnet <host>, hostname, getmac, cls');
 if(c==='ssh'||c==='telnet')return vtyCmd(d,c,t.slice(1),o);
 if(c==='cls')return o('','clear');
 if(c==='hostname')return o(d.name);
 if(c==='getmac')return o(d.ifs.map(x=>x.mac.replace(/:/g,'-').toUpperCase()+'   '+x.name).join('\n'));
 if(c==='ipconfig'){flagCmd();const a=(t[1]||'').toLowerCase();
  if(a==='/renew6'){for(const x of d.ifs)NL.sendRS(d,x);o('Sent a Router Solicitation. Waiting for a Router Advertisement...');await new Promise(res=>{const t0=S.now;const iv=setInterval(()=>{if(S.now-t0>1.5){clearInterval(iv);res()}},50)})}
  else if(a==='/release'){f.ip=0;f.mask=0;d.gw=0;NL.emit('cfg',d);return o(`Ethernet adapter ${f.name}: address released.`)}
  if(a==='/renew'){if(!d.dhcp)return o('The adapter uses a static address. Switch it to DHCP in the IP settings tab first.');if(!NL.linkUp(f))return o(`An error occurred while renewing interface ${f.name}: the media is disconnected.`);
   o('Renewing...');NL.dhcpStart(d,f);const t0=S.now;await new Promise(res=>{const iv=setInterval(()=>{if(d.dhcpState&&(d.dhcpState.phase==='bound'||d.dhcpState.phase==='failed')||S.now-t0>60){clearInterval(iv);res()}},100)});
   if(d.dhcpState.phase!=='bound')o('An error occurred while renewing: unable to contact your DHCP server. Request has timed out.');}
  let s='\nWindows IP Configuration\n';for(const x of d.ifs){const name=x.kind==='wifi'?'Wireless LAN adapter Wi-Fi':'Ethernet adapter Ethernet';
   s+=`\n${name}:\n\n`;if(!NL.linkUp(x)){s+='   Media State . . . . . . . . . . . : Media disconnected\n';continue}
   if(a==='/all')s+=`   Physical Address. . . . . . . . . : ${x.mac.replace(/:/g,'-').toUpperCase()}\n   DHCP Enabled. . . . . . . . . . . : ${d.dhcp?'Yes':'No'}\n`;
   const apipa=x.ip&&N(x.ip).startsWith('169.254.');
   for(const v of NL.glob6(x))s+=`   IPv6 Address. . . . . . . . . . . : ${NL.fmt6(v.a)}\n`;s+=`   Link-local IPv6 Address . . . . . : ${NL.fmt6(NL.llOf(x))}%${11+d.ifs.indexOf(x)}\n`;
   const g6=d.gw6&&d.gw6.ifc===x?NL.fmt6(d.gw6.a)+'%'+(11+d.ifs.indexOf(x)):'';
   s+=`   ${apipa?'Autoconfiguration IPv4 Address':'IPv4 Address. . . . . . . . . . .'} : ${x.ip?N(x.ip):'0.0.0.0'}\n   Subnet Mask . . . . . . . . . . . : ${N(x.mask)}\n   Default Gateway . . . . . . . . . : ${g6?g6+(d.gw?'\n                                       '+N(d.gw):''):d.gw?N(d.gw):''}\n`;
   if(a==='/all'){if(d.dhcp&&d.dhcpSrv)s+=`   DHCP Server . . . . . . . . . . . : ${N(d.dhcpSrv)}\n`;s+=`   DNS Servers . . . . . . . . . . . : ${d.dns?N(d.dns):''}\n`}}return o(s)}
 if(c==='ping'){flagCmd();let n=4;const i=t.indexOf('-n');if(i>0){n=Math.min(20,+t[i+1]||4);t.splice(i,2)}if(t[1]==='-6')t.splice(1,1);
  const a6=NL.parse6(t[1]||'');if(a6!==null){const A=NL.fmt6(a6);o(`\nPinging ${A} with 32 bytes of data:`);let ok=0;
   for(let k=1;k<=n;k++){const r=await NL.ping6(d,a6,{seq:k});if(r.err==='noroute'){o('PING: transmit failed. General failure.');continue}if(r.err){o('Request timed out.');continue}
    if(r.type==='reply'){ok++;o(`Reply from ${A}: time=${rtt()}ms`)}else o(`Reply from ${NL.fmt6(r.from)}: ${r.type==='timex'?'TTL expired in transit.':'Destination net unreachable.'}`)}
   return o(`\nPing statistics for ${A}:\n    Packets: Sent = ${n}, Received = ${ok}, Lost = ${n-ok} (${Math.round((n-ok)*100/n)}% loss)`)}const ip=await target(d,t[1],o);if(ip===null)return;
  o(`\nPinging ${t[1]}${t[1]!==N(ip)?' ['+N(ip)+']':''} with 32 bytes of data:`);let ok=0,lost=0;
  for(let k=1;k<=n;k++){const r=await NL.ping(d,ip,{seq:k});if(r.err==='noroute'){o('PING: transmit failed. General failure.');lost++;continue}
   if(r.err){o('Request timed out.');lost++;continue}if(r.type===0){ok++;o(`Reply from ${N(r.from)}: bytes=32 time=${rtt()}ms TTL=${r.ttl}`)}else{lost++;o(`Reply from ${N(r.from)}: ${r.type===11?'TTL expired in transit.':'Destination host unreachable.'}`)}}
  return o(`\nPing statistics for ${N(ip)}:\n    Packets: Sent = ${n}, Received = ${ok}, Lost = ${n-ok} (${Math.round((n-ok)*100/n)}% loss)`)}
 if(c==='tracert'||c==='traceroute'){flagCmd();const ip=await target(d,t[1],o);if(ip===null)return;o(`\nTracing route to ${t[1]} [${N(ip)}]\nover a maximum of 15 hops:\n`);
  for(let h=1;h<=15;h++){const r=await NL.ping(d,ip,{ttl:h,seq:200+h});if(r.err){o(`  ${h}     *        *        *     Request timed out.`);if(h>=4)break;continue}
   o(`  ${h}    ${rtt()} ms    ${rtt()} ms    ${rtt()} ms  ${N(r.from)}`);if(r.type!==11)break}return o('\nTrace complete.')}
 if(c==='syslog'){flagCmd();const L=d.svc.syslog;if(!L||!L.on)return o(`'syslog' is not recognized: this computer does not run a syslog collector.`);const n=Math.min(40,+(t[1]||25)||25);
  if(!L.msgs.length)return o('Syslog collector (UDP 514): no messages received yet.');return o('Syslog collector (UDP 514), last '+Math.min(n,L.msgs.length)+' of '+L.msgs.length+' messages:\n\n'+L.msgs.slice(-n).map(m=>`${pad(N(m.from),14)} ${m.ts}: ${m.text}`).join('\n'))}
 if(c==='snmpwalk'||c==='snmpget'||c==='snmpset'){flagCmd();const ci=t.indexOf('-c');const comm=ci>0?t[ci+1]:null;const rest=t.slice(1).filter((x,i,A)=>!/^-c$|^-v/.test(x)&&A[i-1]!=='-c');const ip=I(rest[0]||'');
  if(!comm||ip===null)return o(`Usage: ${c} -v2c -c <community> <ip>${c==='snmpset'?' sysLocation.0 s "text"':''}`);
  const set=c==='snmpset';const oid=set?(rest[1]||'').replace(/\.0$/,''):null;const val=set?line.replace(/^.*?\s[sS]\s+/,'').replace(/^"|"$/g,''):null;
  const r=await NL.snmpReq(d,ip,comm,set?'set':'get',oid,val);const tgt=NL.S.devs.find(x=>NL.l3ifs(x).some(f=>f.ip===ip));
  if(!r.ans){flag('snmpfail:'+d.name+'>'+(tgt?tgt.name:N(ip))+':'+comm);return o(r.err==='noroute'?'snmp: no route to host':`Timeout: No Response from ${N(ip)}`)}
  flag('snmp:'+d.name+'>'+(tgt?tgt.name:N(ip))+':'+comm);
  if(set){if(!r.ok)return o(`Error in packet.\nReason: ${r.err}\nFailed object: SNMPv2-MIB::${oid}.0`);return o(`SNMPv2-MIB::${oid}.0 = STRING: ${val}`)}
  const D=r.data;let s=`SNMPv2-MIB::sysDescr.0 = STRING: ${D.descr}\nSNMPv2-MIB::sysUpTime.0 = Timeticks: (${D.up})\nSNMPv2-MIB::sysContact.0 = STRING: ${D.contact}\nSNMPv2-MIB::sysName.0 = STRING: ${D.name}\nSNMPv2-MIB::sysLocation.0 = STRING: ${D.loc}\n`;
  if(c==='snmpwalk')D.ifs.forEach((f,i)=>{s+=`IF-MIB::ifDescr.${i+1} = STRING: ${f.n}\nIF-MIB::ifOperStatus.${i+1} = INTEGER: ${f.up?'up(1)':'down(2)'}\n`});return o(s)}
 if(c==='nslookup'){flagCmd();if(!t[1])return o('Usage: nslookup <name>');if(!d.dns)return o('*** Default servers are not available');o(`Server:  ${N(d.dns)}\n`);
  const r=await NL.resolve(d,t[1]);if(r.err){flag('nslookup-fail');return o(r.err==='nx'?`*** ${N(d.dns)} can't find ${t[1]}: Non-existent domain`:'DNS request timed out.\n    timeout was 2 seconds.')}
  return o(`Name:    ${t[1]}\nAddress:  ${N(r.ip)}`)}
 if(c==='arp'){flagCmd();if(/^-d$/i.test(t[1]||'')){d.arp.clear();return o('')}if(!d.arp.size)return o('No ARP Entries Found.');let s=`\nInterface: ${N(f.ip)} --- 0x${f.name==='wlan0'?'c':'b'}\n  Internet Address      Physical Address      Type\n`;for(const[ip,e]of d.arp)s+='  '+pad(N(ip),22)+pad(e.mac.replace(/:/g,'-'),22)+'dynamic\n';return o(s)}
 if(c==='curl'&&(/\s-(k|u|X|d|H|-data|-insecure|-user|-request|-header)\b/.test(' '+line)||/https:\/\//i.test(line))){const T=[];line.replace(/'([^']*)'|"((?:[^"\\]|\\.)*)"|(\S+)/g,(m0,a1,a2,a3)=>{T.push(a1!==undefined?a1:a2!==undefined?a2.replace(/\\"/g,'"'):a3)});
  const O={method:'GET'};let url='',k=false;for(let i=1;i<T.length;i++){const x=T[i];if(x==='-k'||x==='--insecure')k=true;else if(x==='-u'||x==='--user')O.auth=T[++i];else if(x==='-X'||x==='--request')O.method=T[++i];else if(x==='-H'||x==='--header')i++;else if(x==='-d'||x==='--data'||x==='--data-raw'){O.body=T[++i];if(O.method==='GET')O.method='POST'}else if(x==='-i'||x==='-s'||x==='-v'){}else url=x}
  if(!url)return o('curl: no URL specified');if(/^https:/i.test(url)&&!k)return o('curl: (60) SSL certificate problem: self-signed certificate\nThe device uses a self-signed certificate. In a lab, add -k to skip the check.');
  const r=await NL.http(d,url,O);if(r.err)return o(r.err==='refused'?`curl: (7) Failed to connect to ${url.split('/')[2]} port ${/^https/i.test(url)?443:80}: Connection refused`:r.err==='timeout'?'curl: (28) Connection timed out':`curl: (6) Could not resolve host or no route (${r.err})`);
  if(r.json!==undefined)return o(`HTTP/1.1 ${r.status} ${({200:'OK',204:'No Content',400:'Bad Request',401:'Unauthorized',403:'Forbidden',404:'Not Found',405:'Method Not Allowed'})[r.status]||''}\nContent-Type: application/yang-data+json\n`+(r.json===null?'':'\n'+JSON.stringify(r.json,null,2)));
  return o(`HTTP/1.1 ${r.status||200}\n\n<html><title>${r.title}</title><body>${r.body}</body></html>`)}
 if(c==='curl'||c==='start'){if(!t[1])return o('Usage: curl <url>');const r=await NL.http(d,t[1]);if(r.ok&&r.app){const A=r.app;return o(A.kind==='login'?(A.ok?`HTTP ${r.status}: signed in as ${A.as} (${A.role})`:`HTTP ${r.status}: sign-in page`+(A.user!==undefined?' - wrong username or password':''))+(A.sql?'\n<!-- debug SQL: '+A.sql+' -->':'')+(A.err?'\n'+A.err:''):A.kind==='search'?`<h2>Results for ${A.encoded?A.q.replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch])):A.q}</h2>\n`+A.hits.map(h=>'<li>'+h+'</li>').join('\n'):`<html><title>${r.title}</title><body>${r.body}</body></html>`)}if(r.err)return o(`curl: (${r.err==='nx'?6:7}) ${r.err==='nx'?'Could not resolve host':r.err==='refused'?'Connection refused':r.err==='nodns'?'No DNS server set':'Failed to connect: timed out'}`);
  return o(`<html><title>${r.title}</title>\n<body>${r.body}</body></html>`)}
 return o(`'${t[0]}' is not recognized as an internal or external command. Type help.`)}

async function vtyCmd(d,kind,args,o){const s=sess(d);let user='',host='';
 for(let i=0;i<args.length;i++){if(args[i]==='-l'){user=args[++i]||'';continue}if(args[i].includes('@')){[user,host]=args[i].split('@');continue}if(!host)host=args[i]}
 if(!host)return o(kind==='ssh'?'usage: ssh -l <user> <host>   or   ssh <user>@<host>':'usage: telnet <host>');
 if(kind==='ssh'&&!user)return o('ssh needs a username: ssh -l admin '+host);
 const ip=await target(d,host,o);if(ip===null)return;const port=kind==='ssh'?22:23;if(kind==='telnet')o(`Connecting To ${host}...`);
 const r=await NL.vtyOpen(d,ip,kind);
 if(r.err)return o(kind==='ssh'?`ssh: connect to host ${host} port ${port}: ${r.err==='noroute'?'Network is unreachable':'Connection timed out'}`:`Could not open connection to the host, on port ${port}: Connect failed`);
 if(!r.ok){flag('vtyfail:'+d.name+':'+kind);const M={refused:kind==='ssh'?'Connection refused':'Connect failed: connection refused',nokeys:'Connection refused (the device has no RSA keys yet, so its SSH server is off)',
   nologin:'Connection closed by remote host (its VTY lines need "login local" for SSH)',nousers:'Permission denied (the device has no local usernames)',acl:'Connection refused (an access-class on its VTY lines does not allow your address)',nopass:'Password required, but none set',quiet:'Connection refused (the device is in Quiet-Mode after too many failed logins)'};
  return o(kind==='ssh'?`ssh: connect to host ${host} port ${port}: ${M[r.why]||'Connection refused'}`:`\n${M[r.why]||'Connection refused'}\n\nConnection to host lost.`)}
 const t=r.dev;if(!t)return o('Connection closed.');
 const open=u=>{s.remote={dev:t,ip:host,kind,s:{mode:u&&u.priv>=15?'priv':'user',ifs:[],pool:null,vlan:null,hist:[],busy:false,vty:true}};flag(kind+':'+d.id+'>'+t.id);
  o(`\n${kind==='ssh'?'Encrypted (SSH 2.0) session':'Telnet session (sent in clear text)'} to ${t.name}. Type exit to disconnect.\n`+(t.banner?'\n'+t.banner+'\n':''))};
 const pw=(who,ok)=>{s.await={prompt:who,secret:true,fn:(l,o)=>{if(ok(l))return;NL.loginFail(t,{src:(d.ifs.find(x=>x.ip)||{ip:0}).ip});o(kind==='ssh'?'Permission denied, please try again.':'% Login invalid')}}};
 if(r.login==='local'){if(kind==='ssh')return pw(`${user}@${host}'s password: `,l=>{const u=t.users[user];if(u&&u.secret===l){open(u);return true}});
  s.await={prompt:'Username: ',fn:(u1,o)=>{user=u1;pw('Password: ',l=>{const u=t.users[user];if(u&&u.secret===l){open(u);return true}})}};return}
 if(r.login==='line')return pw('Password: ',l=>{if(l===t.vty.pass){open(null);return true}});
 open(null)}

/* ---------- dispatcher ---------- */
function run(d,line,o,inner,so){let s=so;if(!s){const A=act(d);if(A.s.await){const w=A.s.await;A.s.await=null;return w.fn(line,o)}
  const H=sess(d);if(A.d!==d&&/^(exit|logout|quit)$/i.test(line.trim())&&(A.s.mode==='user'||A.s.mode==='priv')){H.hist.push(line);o(`\nConnection to ${H.remote.ip} closed.`);H.remote=null;return}
  if(A.d!==d){if(line.trim()){H.hist.push(line);if(H.hist.length>60)H.hist.shift()}inner=true}d=A.d;s=A.s}
 line=line.replace(/\s+$/,'');if(!line.trim())return;
 if(!inner){s.hist.push(line);if(s.hist.length>60)s.hist.shift()}
 if(s.mode==='host')return hostCmd(d,line,o);
 const toks=line.trim().split(/\s+/);
 if(toks[toks.length-1].endsWith('?'))return o(help(d,line,s));
 const cands=C.filter(c=>c.modes.includes(s.mode));let best=-1,inc=false;
 for(const c of cands){const r=match(c,toks,d);if(r.args){d.saved=false;return c.fn(d,s,r.args,o)}if(r.inc&&r.fail>=toks.length)inc=true;if(r.fail>best)best=r.fail}
 if(s.mode==='priv'||s.mode==='user'){const w=toks[0].toLowerCase();if(s.mode==='user'&&['configure','show','copy','write'].some(k=>k.startsWith(w))&&w.length>1){if(w.startsWith('sh')||w.startsWith('show')){}else return o('% Use "enable" first to reach privileged mode (#).')}}
 if(inc)return o('% Incomplete command.');
 if((s.mode==='user'||s.mode==='priv')&&toks.length===1&&best<=0&&!d.noLookup&&/^[a-z][\w-]*$/i.test(toks[0])){flag('lookup:'+d.name);return o(`Translating "${toks[0]}"...domain server (255.255.255.255)\n% Bad IP address or host name\n% Unknown command or computer name, or unable to find computer address\n(this took 30 seconds on a real device: "no ip domain-lookup" stops it)`)}
 const pos=toks.slice(0,Math.max(0,best)).join(' ').length+(best>0?1:0);
 return o(' '.repeat(promptOf(d,s).length+pos)+'^\n% Invalid input detected at \'^\' marker.')}
function help(d,line,s){s=s||sess(d);const toks=line.trim().replace(/\?$/,'').split(/\s+/).filter(Boolean);const partial=!/\s\?$/.test(line)&&!/^\?$/.test(line.trim());
 const prefix=partial?toks.pop()||'':'';const out=new Map();
 for(const c of C.filter(c=>c.modes.includes(s.mode))){let ok=true;for(let i=0;i<toks.length;i++){const w=c.w[i];if(!w){ok=false;break}if(isKw(w)&&!w.split('|').some(o=>o.startsWith(toks[i].toLowerCase()))){ok=false;break}}
  if(!ok)continue;const w=c.w[toks.length];if(!w){out.set('<cr>','');continue}for(const k of w.split('|'))if(k.startsWith(prefix))out.set(k,c.w.length===toks.length+1?c.help:'')}
 if(!out.size)return '% Unrecognized command';return [...out].map(([k,h])=>'  '+pad(k,24)+h).join('\n')}
function complete(d,line){const A=act(d);d=A.d;const s=A.s;if(s.mode==='host'||s.await)return line;const toks=line.split(/\s+/);const last=toks.pop();if(!last)return line;
 const set=new Set();for(const c of C.filter(c=>c.modes.includes(s.mode))){const w=c.w[toks.length];if(!w||!isKw(w))continue;let ok=true;for(let i=0;i<toks.length;i++){const k=c.w[i];if(isKw(k)&&!k.split('|').some(o=>o.startsWith(toks[i].toLowerCase()))){ok=false;break}}if(ok)for(const k of w.split('|'))if(k.startsWith(last.toLowerCase()))set.add(k)}
 if(set.size===1)return toks.concat([[...set][0]]).join(' ')+' ';return line}
function cmds(mode){return C.filter(c=>c.modes.includes(mode)).map(c=>c.w.join(' '))}
return{run,prompt,sess,act,secret,complete,runConf,showIpBrief,cmds,aclLine}})();
