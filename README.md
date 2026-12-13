# moosa.tv NetLab

A first-person 3D network simulator. Walk into an office and its server room, plug in Cat6 and fiber cables, configure routers and switches from a real-feeling command line, watch every packet travel, and close help-desk tickets.

**Play it:** https://ziakhan029-hub.github.io/moosa-tv-netlab/

## What's inside

- **Devices:** ISP fiber terminal, firewall, router, Layer 3 core switch, two access switches (24 RJ45 + SFP fiber ports), DNS/DHCP server, web server, staff PCs, guest kiosk, printer, ceiling Wi-Fi access point and a laptop.
- **Network engine:** Ethernet switching with MAC learning, VLANs and 802.1Q trunks, inter-VLAN routing, ARP, static routes, DHCP with relay, DNS, HTTP, ping and traceroute, NAT/PAT, access lists, a stateful firewall, Wi-Fi with a password, OSPF (neighbors, area checks, default-route sharing), router-on-a-stick subinterfaces (802.1Q), spanning tree (root election, root/designated/alternate ports, priority, BPDU guard, PortFast), EtherChannel (LACP, PAgP, static on), HSRP gateway fail-over, named ACLs with VTY access-class, static NAT and port forwarding, IPv6 dual stack (SLAAC with EUI-64, neighbor discovery, link-local addresses, static IPv6 routes), DHCP snooping with a binding table, Dynamic ARP Inspection, and live attacks to stop (a rogue DHCP server and an ARP-spoofing PC), syslog to a collector, NTP clock sync, SNMP v2c (snmpwalk, snmpget, snmpset, communities limited by ACL), and a SOC screen (O) with a live threat map, a security event feed with search, incident reports, live Internet attackers (SSH brute force, port scans, an attacker that changes address) and an infected PC beaconing to its controller, and an authorised pentest of the staff portal on SRV-WEB (SQL injection and reflected XSS, then patching the code with a prepared statement and output encoding), device hardening (login banner, service password-encryption, exec-timeout, `no ip domain-lookup`, `login block-for` quiet mode), LLDP, port security with sticky MACs and err-disable, SSH and Telnet with local users, and straight-through vs crossover wiring (auto-MDIX only on Gigabit ports).
- **Two command lines:** a Cisco IOS-style CLI on routers and switches (`enable`, `conf t`, `show ip int brief`, `?` help, Tab completion) and a Windows-style prompt on PCs (`ipconfig /renew`, `ping`, `tracert`, `nslookup`, `curl`).
- **Equipment bag (B):** hand, Cat6 straight-through, Cat6 crossover, fiber, console cable and a cable tester. Routers and switches have no screen: plug the console cable in, or SSH from a PC.
- **XP and ranks:** each ticket is worth 100 XP. Hints come in levels and cost 10, 20, 30 XP from that reward. Ranks go from Intern to Penetration Tester.
- **Career mode:** the tickets are grouped into seven jobs, from Help Desk Technician to Penetration Tester. Each job lists its skills; solving most of one job unlocks the next. "Copy skills summary" gives a plain-text record for a CV.
- **People in the office:** Sara at the front desk, Ayesha in the staff office, Mrs. Nadia the principal and Imran the IT manager. Walk up and press E to talk; whoever raised the current ticket tells you about it.
- **Languages:** English, Urdu and Arabic for the interface (Settings → Language). In the Claude version the tickets are translated too; commands, addresses and device names stay in English.
- **Lab (L) in free play:** add routers, switches, Layer 3 switches, firewalls, servers, PCs and laptops (up to 8) to the lab bench in the workshop; they show up on the map too. Save the whole network to three slots, or copy it as text and load it later or on another computer.
- **Troubleshooting shift:** a random fault every time (a shut port, a wrong VLAN, a missing DHCP helper, a bad DNS record, a missing default route, NAT, an unplugged cable, a wrong gateway, an ACL, a moved server). Find the real cause; 30 XP per fix.
- **Subnetting drill:** ten timed questions per round (network, broadcast, host ranges, prefixes, masks, same-subnet checks) with the working shown for every answer.
- **Automation:** RESTCONF on the routers (`ip http secure-server`, `restconf`), read and change interfaces as JSON with `curl -k -u user:pass -X PATCH -d ...` from a PC.
- **See the traffic:** packets move along the real cables in 3D, on a live logical map (M) and in a packet capture (P) with each layer decoded.
- **31 tickets, a troubleshooting shift and free play:** cabling, CLI basics, VLANs, routing and NAT, DNS, Wi-Fi, ACL security, fiber trunks, port security, SSH, crossover links, OSPF, router-on-a-stick, spanning tree, EtherChannel, named ACLs, static NAT, HSRP, IPv6, DHCP snooping, ARP inspection, syslog/NTP, SNMP and two SOC investigations, two pentests, device hardening, LLDP and RESTCONF automation. Goals tick off as you meet them.
- **AI mentor (H):** a side chat that reads your live network and answers in English or Urdu. It needs Claude; on this GitHub Pages copy it falls back to built-in checks and hints.

## Controls

`W A S D` walk · mouse look · click use · `E` open a device · `1–6` tools (hand, straight, crossover, fiber, console, tester) · `B` bag · `M` map · `O` SOC · `P` packets · `H` mentor · `Esc` close

An amber arrow at the top of the screen and a pin over the device show where the next step of the ticket happens. Turn it off in Settings.

## Build

No dependencies. The source is split into `src/` (engine, scenario, CLI, WebGL2 renderer, world, UI). Run:

```sh
./build.sh
```

It writes `index.html` (this page) and `dist/netlab.html` (the Claude artifact version).

Graphics are a hand-written WebGL2 renderer: shadow maps, HDR bloom, ACES tone mapping and procedural materials. Everything is built in code; there are no 3D model files.

## License

© 2026 Zia Khan (ziak6666@gmail.com). All rights reserved. The code is public to view only; see [LICENSE](LICENSE).
