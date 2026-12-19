# Demo video script (2:30)

Record the browser at 1920×1080 in full quality with sound on. Use 1× speed unless a shot says 2×.
Answer both quizzes honestly. Do not stage a low first score: film someone new to the topic if you want to show real improvement.

| Time | Length | On screen | Voice-over |
|---|---|---|---|
| 0:00 | 10 s | **Hook.** Title screen. The arena turns behind the title. | "Your data sits at the centre. Can you keep every attacker out, layer by layer?" |
| 0:10 | 30 s | **Plaintext.** Wave 1. Press "Skip tutorial", build the Firewall and launch without hardening TELNET. The drone sniffs it after four seconds: red flash and breach message. Pause, click the cable, harden it to SSH, resume. The next drone fails. | "Telnet sends passwords in plaintext, so this drone reads them. The game shows the cause, the fix and the slide. One click to SSH, and the next drone gets nothing." |
| 0:40 | 25 s | **Worm and VLAN.** Wave 2. Show the HR / Finance VLANs on the Core Switch, then launch. The worm infects one server and stops at the coloured segment. | "A worm gets in. Without segments it would spread everywhere. With VLANs, the infection stays in one place." |
| 1:05 | 25 s | **Cable cut and STP.** Wave 3 with the STP link bought. The trunk snaps, and the dotted link lights up and carries traffic. Point at the downtime counter. | "The main cable is cut. Spanning Tree unblocks the spare link and traffic flows again. The five nines target allows only 5.26 minutes a year." |
| 1:30 | 25 s | **Artichoke era.** Wave 4. Attackers enter from personal devices, past the towers. The Zero Trust sweep catches them at the switch. | "Borderless networks change the rules. Attackers pull off one leaf and skip the outer layers, so Zero Trust monitors everyone inside." |
| 1:55 | 20 s | **Honeypot.** Cut together two moments: in Wave 4 the honeypot lures a probe about eight seconds in, then the Wave 5 threat list opens with its hidden threats already revealed. | "A honeypot lures attackers and logs what they do. That intel reveals a hidden threat." |
| 2:15 | 15 s | **Debrief.** Before → After score, then mastered strategies with slide numbers. | "Same five questions, before and after. Every lesson points to its slide. This is Onion Guard." |

## Recording notes

- A fresh game cannot jump between waves. Play once from start to finish and cut the footage.
- This buying order was checked in a simulated run. It wins all five waves, and every shot above happens:
  1. Wave 1: Firewall in the middle slot of the Internet lane. Launch, then harden TELNET after the first breach.
  2. Wave 2: VLANs, FTP → FTPS, Firewall in the middle slot of the FTP lane.
  3. Wave 3: STP backup link, standby router, then a Firewall and an Edge Router on the TELNET lane.
  4. Wave 4: Honeypot, Zero Trust, HTTP → HTTPS, WEP → WPA3.
  5. Wave 5: Edge Router on the Internet lane, IPS on the FTP lane, DNS sinkhole.
- Skip the card choices, or expect small differences in credits.
- Say "lures and logs". Never say the honeypot "traps" an attacker.
- Say "weak encryption" for WEP, not "plaintext".
- Show no personal details: use a clean browser window without bookmarks or an account picture.
