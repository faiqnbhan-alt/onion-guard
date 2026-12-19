# Concept audit

Source of truth: *Cybersecurity Essentials 3.0*, Modules 11 and 12 (the Week 4 slide deck, 141 slides).
"Slide n" is the page number in that PDF. The deck is Cisco material, so it is not in this repository.

All concept text and slide numbers live in [`src/data/concepts.ts`](../src/data/concepts.ts).

## 1. Mechanics and their slides

| Game mechanic | Concept | Slide | What the slide supports | Simplification in the game |
|---|---|---|---|---|
| Four rings around a Data Vault | Data as the greatest asset; security onion | 4, 14 | Data is the greatest asset. Attackers peel defences layer by layer. | The rings are a picture of depth, not a real topology. |
| Internet / DMZ / LAN colours | Zones of risk | 75 | Risk is high on the Internet, medium-high in the DMZ, low in the LAN. | The extranet zone is left out. |
| Edge Router tower | First line of defence | 12 | Rules allow or deny traffic before the firewall. | It can be placed in any slot on a lane, not only at the edge. |
| Firewall tower | Second line of defence | 12 | Extra filtering and tracking of connection state. | Each tower removes one point of attacker "strength". |
| IPS tower | Another kind of device | 13 | IPS is listed beside routers and firewalls. | The slide does not explain how an IPS works. "Detects and prevents" comes from its name. |
| A second tower of the same type does nothing new | Diversity | 16 | If layers are the same, one technique works on all of them. | The rule is absolute in the game: a repeated type never stops the same packet. |
| Layering badge | Layering | 16 | Several defences work together as one barrier. | Earned by a block on a lane with two different tower types. |
| Wave 4 attackers enter through BYOD | Security artichoke; BYOD | 15, 27 | Borderless networks let attackers remove only certain leaves. BYOD needs a set access level. | Personal devices bypass the tower lanes completely. |
| Telnet → SSH | Secure remote management | 64 | Telnet uses plaintext and port 23. SSH encrypts and uses port 22. | One click replaces the protocol. |
| HTTP → HTTPS | SSL/TLS | 69 | HTTP is open to monitoring and uses port 80. TLS prevents eavesdropping and tampering. | No certificates are shown. |
| FTP → FTPS | TLS for file transfer | 70 | FTP uses a plaintext username and password. FTPS adds TLS and SSL support. | No port number is shown, because the slide gives none. |
| WEP → WPA3 | Wireless security | 78, 79, 80 | WEP was weak and was replaced. WPA3 keeps strong cryptography and improves key exchange. | WEP is called *weak encryption*, never plaintext. WPA and WPA2 are skipped. |
| Sniffer drones | Eavesdropping on weak links | 64, 69, 70, 80 | These protocols expose traffic or logins. | Encryption stops the drone fully. Slide 67 notes an SSH session can still be tracked by IP address. |
| Move the Web Server to the DMZ | DMZ; internal system compromise | 74, 11 | Web servers are usually placed in the DMZ so the internal network is not compromised. | A breach there can never reach the LAN. Real DMZs reduce the risk and do not remove it. |
| HR / Finance VLANs | VLAN segmentation; limiting | 73, 16 | VLANs separate groups with sensitive data. The slide's example is HR. | "Finance" is our own second group. Calling a VLAN "limiting" is our link between two slides. |
| Worm spreading between departments | Why segmentation matters | 73, 76, 121–122 | Trusted users can move through a network. Stuxnet is the slide's worm, and segregating networks is the advice. | The slides do not describe an office worm spreading east-west. This is the game's dramatisation. |
| Zero Trust sweep | Zero Trust | 76 | All users are monitored constantly, whatever their status or role. | Monitoring is shown as "detect and stop". |
| Malicious insider | Insider attack | 11, 76 | A bank employee can mount an attack from inside. | Stopped at a switch by VLANs or Zero Trust. |
| ICMP flood | ICMP filtering | 61 | ICMP can be used for DoS. Many networks filter ICMP requests. | The router filters five of every six packets. |
| Recon Probe | Port scanner | 58 | Scanners message each port and learn which are open. | Probes pass towers, because the slides never say towers stop a scan. |
| Close unused ports | Only necessary ports | 58, 59 | Only necessary ports should be exposed. | One click per server. |
| Hide service banners | Obscurity | 17 | Do not reveal the OS, type or make of equipment. | "Banner" is our word for the place where that information leaks. |
| Configuration limit and MISCONFIG | Simplicity | 17 | Complexity does not guarantee security, and staff may not understand it. | The limit of three and the failure chance are game rules, not figures from the slides. |
| Availability bar and downtime counter | Five Nines | 96 | 99.999% means less than 5.26 minutes of downtime a year. | One fully halted second costs 0.25 minutes of the yearly budget. |
| Wave 3 outages | Single point of failure | 98 | If that one part fails, the entire system fails. | Failures are scheduled and are announced in the plan phase. |
| STP backup link | Spanning Tree Protocol | 103, 104 | Redundant paths are blocked, then unblocked when a cable or switch fails. | Two switches and one spare link. Switchover takes 1.2 seconds, since Slide 108 says it may not be immediate. |
| Standby router | First-hop redundancy | 105, 106 | A standby router takes over when periodic messages stop. | The virtual IP address is not shown. |
| Standby switch and file server | N+1 redundancy | 99 | Each component needs at least one backup. | Short switchover delay. |
| Second power feed | Redundant power | 115 | Two or more feeds from two or more substations. | The change of feed is instant. |
| UPS battery | UPS | 115 | A UPS lets systems shut down gracefully. | It runs four seconds and then shuts down. Without it, systems restart four seconds slower. It never prevents the outage. |
| Honeypot | Deception technology | 134 | A decoy lures attackers, logs activity and distracts them from real resources. | Sits in the DMZ and affects only the north lane. Watches one attacker every eight seconds. The game never says it "trapped" anyone. |
| Intel reveals hidden threats | Learning an attacker's methods | 134 | Deception helps to learn methods and to warn of potential attacks. | Intel is a counter that uncovers hidden entries in the threat list. |
| Honeynet card | Honeynet | 134 | A honeynet is a collection of honeypots. | Removes the one-attacker limit. |
| DNS sinkhole | Malicious hostnames | 134 | Prevents hostnames for specified URLs from resolving. | Stops every "Malicious Lookup". |

## 2. Rules that belong only to the game

These make the game playable. They are not security facts:

- Credits, score, combo multiplier, card rarity and card discounts.
- Attacker "strength": the number of *different* layers needed to stop it.
- The exact size of each loss to Confidentiality, Integrity and Availability.
- +12% repair between waves, and +60 credits with bars restored to at least 60% after a retry.
- Successful intruders alternate between stealing (Confidentiality) and altering (Integrity).
- A breached DMZ server costs less than a breached LAN server.

## 3. Places where the slides and the original plan differed

The slides won every time.

| Original plan | Slides | Game |
|---|---|---|
| Five Nines on Slide 97 | Slide 96. Slide 97 covers standardised systems and clustering. | Slide 96 |
| Router and firewall lines of defence on Slide 76 | Slide 12. Slide 76 covers traffic directions and Zero Trust. | Slide 12 |
| WEP treated as plaintext | Slide 78 describes weaker keys, not plaintext. | "Weak encryption" |
| Botnet beacons stopped by a sinkhole | Slide 134 only says hostname resolution is prevented. | "Malicious Lookup" |
| Closing unused ports cited to Slide 59 | Slide 59 is a DHCP checklist. The general rule is on Slide 58. | Slide 58 |

## 4. Known limits

- The slide text was checked from the PDF's text layer. Diagrams and animations were not compared.
- The Malay wording has not been checked by a lecturer or a native reviewer.
- The pre and post quiz has five items. It shows change for one player and is not a validated test.
