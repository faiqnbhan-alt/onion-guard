# ONION GUARD: 3D Cyber Defense

A 3D browser game where you protect a Data Vault by building defence in depth, one layer at a time.

**Play:** https://faiqnbhan-alt.github.io/onion-guard/ · about 8 minutes · mouse or touch · English and Bahasa Melayu

[English](#english) · [Bahasa Melayu](#bahasa-melayu)

## English

### How to play

1. **Plan.** Read the list of incoming threats. Each one says *Covered* or *Exposed*. Click it to see its path.
2. **Build.** Click a cable, a tower slot or a device, then choose a defence.
3. **Launch.** Keep Confidentiality, Integrity and Availability above zero.
4. **Learn.** Every breach shows its cause, the fix and the slide that explains it.

There are five waves. The same five quiz questions come before and after, so you can see what you learned.

### Controls

| Action | Control |
|---|---|
| Select a cable, slot, device or moving packet | Click or tap |
| Turn the arena | Drag |
| Zoom | Scroll or pinch |
| Pause or resume a wave | `Space` |
| Normal or double speed | `1` / `2` |
| Close a panel | `Esc` |
| Mute | `M` |

Is the game slow? Press the battery button for low-power graphics.

### Concepts

| What you do | Concept | Slide |
|---|---|---|
| Build Edge Router, Firewall and IPS towers | Lines of defence | 12, 13 |
| Mix tower types on one lane | Layering and diversity | 16 |
| Harden TELNET to SSH | Encrypted remote management | 64 |
| Harden HTTP to HTTPS | TLS | 69 |
| Harden FTP to FTPS | TLS for file transfer | 70 |
| Harden WEP to WPA3 | Wireless security | 79 |
| Move the Web Server to the DMZ | Demilitarized zone | 74 |
| Split HR and Finance into VLANs | Segmentation and limiting | 73, 16 |
| Turn on Zero Trust | Monitor every user | 76 |
| Filter an ICMP flood | ICMP filtering | 61 |
| Close unused ports | Expose only necessary ports | 58 |
| Hide service banners | Obscurity | 17 |
| Remove old, confusing settings | Simplicity | 17 |
| Survive the "artichoke era" wave | Borderless networks, BYOD | 15, 27 |
| Watch the downtime counter | Five Nines | 96 |
| Add an STP backup link | Spanning Tree Protocol | 103 |
| Add a standby router | First-hop redundancy | 106 |
| Add a standby switch or server | N+1 redundancy | 99 |
| Add a second power feed or a UPS | Redundant power | 115 |
| Deploy a honeypot | Deception technology | 134 |
| Set up a DNS sinkhole | Blocking malicious hostnames | 134 |

Slide numbers refer to the Cisco Cybersecurity Essentials 3.0 deck for Modules 11 and 12.
The slides are Cisco material and are not included here.
[docs/CONCEPT_AUDIT.md](docs/CONCEPT_AUDIT.md) lists every simplification the game makes.

## Bahasa Melayu

Permainan 3D dalam pelayar. Lindungi Peti Data dengan membina pertahanan berlapis, selapis demi selapis.

### Cara bermain

1. **Rancang.** Baca senarai ancaman. Setiap satu bertanda *Dilindungi* atau *Terdedah*. Klik untuk melihat laluannya.
2. **Bina.** Klik kabel, slot menara atau peranti, kemudian pilih pertahanan.
3. **Lancar.** Pastikan Kerahsiaan, Integriti dan Ketersediaan tidak jatuh ke sifar.
4. **Belajar.** Setiap pencerobohan menunjukkan punca, cara membaikinya dan slaid yang menerangkannya.

Terdapat lima gelombang. Lima soalan kuiz yang sama diberi sebelum dan selepas, supaya anda nampak apa yang dipelajari.

### Kawalan

| Tindakan | Kawalan |
|---|---|
| Pilih kabel, slot, peranti atau paket bergerak | Klik atau sentuh |
| Pusingkan arena | Seret |
| Zum | Tatal atau cubit |
| Jeda atau sambung gelombang | `Space` |
| Kelajuan biasa atau dua kali ganda | `1` / `2` |
| Tutup panel | `Esc` |
| Senyapkan | `M` |

Permainan perlahan? Tekan butang bateri untuk grafik kuasa rendah.

### Konsep

| Tindakan anda | Konsep | Slaid |
|---|---|---|
| Bina menara Penghala Pinggir, Firewall dan IPS | Barisan pertahanan | 12, 13 |
| Campurkan jenis menara pada satu lorong | Perlapisan dan kepelbagaian | 16 |
| Kukuhkan TELNET kepada SSH | Pengurusan jauh yang disulitkan | 64 |
| Kukuhkan HTTP kepada HTTPS | TLS | 69 |
| Kukuhkan FTP kepada FTPS | TLS untuk pemindahan fail | 70 |
| Kukuhkan WEP kepada WPA3 | Keselamatan wayarles | 79 |
| Pindahkan Pelayan Web ke DMZ | Zon DMZ | 74 |
| Asingkan HR dan Kewangan dengan VLAN | Segmentasi dan pengehadan | 73, 16 |
| Hidupkan Zero Trust | Pantau setiap pengguna | 76 |
| Tapis banjir ICMP | Penapisan ICMP | 61 |
| Tutup port tidak digunakan | Dedahkan port yang perlu sahaja | 58 |
| Sembunyikan sepanduk perkhidmatan | Penyembunyian | 17 |
| Buang tetapan lama yang mengelirukan | Keringkasan | 17 |
| Harungi gelombang "era artichoke" | Rangkaian tanpa sempadan, BYOD | 15, 27 |
| Perhatikan kiraan masa henti | Five Nines | 96 |
| Tambah pautan sandaran STP | Spanning Tree Protocol | 103 |
| Tambah penghala sandaran | Lewahan hop pertama | 106 |
| Tambah suis atau pelayan sandaran | Lewahan N+1 | 99 |
| Tambah suapan kuasa kedua atau UPS | Kuasa lewahan | 115 |
| Pasang honeypot | Teknologi penipuan (deception) | 134 |
| Sediakan DNS sinkhole | Menyekat nama hos berniat jahat | 134 |

Nombor slaid merujuk kepada slaid Cisco Cybersecurity Essentials 3.0, Modul 11 dan 12.
Slaid tersebut ialah bahan Cisco dan tidak disertakan di sini.

## Run it locally

Needs Node.js 22 or newer.

```
npm install
npm run dev
```

`npm test` plays whole campaigns without a screen. `npm run build` checks the word limits and types, then builds to `dist/`.

## Deploy

1. Push the project to the `main` branch of a public GitHub repository.
2. In **Settings → Pages**, set **Source** to **GitHub Actions**.
3. The workflow in `.github/workflows/deploy.yml` tests, builds and publishes on every push.

## Privacy

There is no backend. Quiz results stay in your browser. The debrief can export them as a CSV file with no personal data.

## Built with

Three.js, TypeScript, Vite and Tailwind CSS. All 3D models and sounds are generated in code.
