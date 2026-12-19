/**
 * Single source of concept text. `slide` = page in reference/Cybersecurity_Week_4.pdf.
 * Takeaways are ≤12 words in both languages (checked by scripts/check-words.ts).
 */
export interface Concept {
  id: string;
  slide: number;
  nameEN: string;
  nameBM: string;
  takeawayEN: string;
  takeawayBM: string;
}

const c = (
  id: string, slide: number, nameEN: string, nameBM: string, takeawayEN: string, takeawayBM: string,
): Concept => ({ id, slide, nameEN, nameBM, takeawayEN, takeawayBM });

const LIST = [
  // Module 11: Understanding Defense
  c('asset', 4, 'Critical asset', 'Aset kritikal',
    'Data is the greatest asset an organisation must protect.',
    'Data ialah aset terbesar yang mesti dilindungi organisasi.'),
  c('pivot', 11, 'Internal compromise', 'Pencerobohan dalaman',
    'Attackers use an exposed server to break into internal systems.',
    'Penyerang guna pelayan terdedah untuk menceroboh sistem dalaman.'),
  c('edgerouter', 12, 'Edge router', 'Penghala pinggir',
    'First line of defence: rules allow or deny traffic.',
    'Barisan pertahanan pertama: peraturan membenarkan atau menyekat trafik.'),
  c('firewall', 12, 'Firewall', 'Firewall',
    'Second line of defence: filters and tracks connection state.',
    'Barisan kedua: menapis dan menjejaki keadaan sambungan.'),
  c('ips', 13, 'Intrusion Prevention System', 'Sistem Pencegahan Pencerobohan',
    'An extra, different layer alongside routers and firewalls.',
    'Lapisan tambahan yang berbeza daripada penghala dan firewall.'),
  c('onion', 14, 'Security onion', 'Bawang keselamatan',
    'Attackers must peel defences layer by layer to reach data.',
    'Penyerang perlu mengupas pertahanan selapis demi selapis untuk sampai ke data.'),
  c('artichoke', 15, 'Security artichoke', 'Artichoke keselamatan',
    'Borderless networks let attackers remove only certain leaves.',
    'Rangkaian tanpa sempadan membolehkan penyerang membuang daun tertentu sahaja.'),
  c('layering', 16, 'Layering', 'Perlapisan',
    'Multiple defences work together as one barrier.',
    'Pelbagai pertahanan bekerjasama sebagai satu halangan.'),
  c('limiting', 16, 'Limiting', 'Pengehadan',
    'Give each user only the access their job requires.',
    'Beri pengguna akses yang diperlukan untuk tugas mereka sahaja.'),
  c('diversity', 16, 'Diversity', 'Kepelbagaian',
    'Different layers stop one technique from beating them all.',
    'Lapisan berbeza menghalang satu teknik menewaskan semuanya.'),
  c('obscurity', 17, 'Obscurity', 'Penyembunyian',
    'Never reveal the OS, type or make of equipment.',
    'Jangan dedahkan OS, jenis atau jenama peralatan.'),
  c('simplicity', 17, 'Simplicity', 'Keringkasan',
    'Complexity is not security.',
    'Kerumitan bukan keselamatan.'),
  c('byod', 27, 'BYOD', 'BYOD',
    'Personal devices access company systems, so set their access level.',
    'Peranti peribadi mengakses sistem syarikat, maka tetapkan tahap aksesnya.'),
  // Module 12: System and Network Defense
  c('portscan', 58, 'Port scanner', 'Pengimbas port',
    'Scanners message each port to find which are open.',
    'Pengimbas menghantar mesej ke setiap port untuk mencari yang terbuka.'),
  c('closeports', 58, 'Close unused ports', 'Tutup port tidak digunakan',
    'Expose only the ports a service really needs.',
    'Dedahkan hanya port yang benar-benar diperlukan oleh perkhidmatan.'),
  c('icmp', 61, 'ICMP filtering', 'Penapisan ICMP',
    'Many networks filter ICMP requests to prevent DoS attacks.',
    'Banyak rangkaian menapis permintaan ICMP untuk mencegah serangan DoS.'),
  c('ssh', 64, 'Telnet → SSH', 'Telnet → SSH',
    'Telnet sends passwords in plaintext. SSH encrypts them.',
    'Telnet menghantar kata laluan sebagai teks biasa. SSH menyulitkannya.'),
  c('https', 69, 'HTTP → HTTPS', 'HTTP → HTTPS',
    'TLS prevents eavesdropping and tampering on web traffic.',
    'TLS mencegah pengintipan dan pengubahan trafik web.'),
  c('ftps', 70, 'FTP → FTPS', 'FTP → FTPS',
    'FTP logins are plaintext. FTPS adds TLS protection.',
    'Log masuk FTP ialah teks biasa. FTPS menambah perlindungan TLS.'),
  c('vlan', 73, 'VLAN segmentation', 'Segmentasi VLAN',
    'VLANs separate sensitive groups from the rest of the network.',
    'VLAN memisahkan kumpulan sensitif daripada rangkaian lain.'),
  c('dmz', 74, 'DMZ', 'DMZ',
    'Public servers belong in the DMZ, away from internal nodes.',
    'Pelayan awam diletakkan di DMZ, jauh daripada nod dalaman.'),
  c('zones', 75, 'Zones of risk', 'Zon risiko',
    'Risk is high on the Internet, low inside the LAN.',
    'Risiko tinggi di Internet, rendah di dalam LAN.'),
  c('zerotrust', 76, 'Zero Trust', 'Zero Trust',
    'Constantly monitor every user, whatever their status or role.',
    'Pantau setiap pengguna berterusan, tanpa mengira status atau peranan.'),
  c('wpa3', 79, 'WEP → WPA3', 'WEP → WPA3',
    'WPA3 keeps strong cryptography and improves key exchange.',
    'WPA3 mengekalkan kriptografi kukuh dan menambah baik pertukaran kunci.'),
  c('wireless', 80, 'Wireless security', 'Keselamatan wayarles',
    'Secure wireless networks with authentication and encryption.',
    'Lindungi rangkaian wayarles dengan pengesahan dan penyulitan.'),
  c('fivenines', 96, 'Five Nines', 'Five Nines',
    '99.999% availability means under 5.26 minutes downtime yearly.',
    'Ketersediaan 99.999% bermaksud masa henti bawah 5.26 minit setahun.'),
  c('spof', 98, 'Single point of failure', 'Titik kegagalan tunggal',
    'If this one part fails, the entire system fails.',
    'Jika satu bahagian ini gagal, seluruh sistem gagal.'),
  c('nplus1', 99, 'N+1 redundancy', 'Lewahan N+1',
    'Every component has at least one backup standing by.',
    'Setiap komponen mempunyai sekurang-kurangnya satu sandaran bersedia.'),
  c('stp', 103, 'Spanning Tree (STP)', 'Spanning Tree (STP)',
    'STP blocks spare links, then unblocks them after a failure.',
    'STP menyekat pautan lebihan, kemudian membukanya selepas kegagalan.'),
  c('fhrp', 106, 'First-hop redundancy', 'Lewahan hop pertama',
    'Standby router takes over when periodic messages stop.',
    'Penghala sandaran mengambil alih apabila mesej berkala terhenti.'),
  c('ups', 115, 'UPS', 'UPS',
    'A UPS lets systems shut down gracefully, nothing more.',
    'UPS membolehkan sistem ditutup dengan teratur, tidak lebih daripada itu.'),
  c('power', 115, 'Redundant power', 'Kuasa lewahan',
    'Use two or more feeds from different electrical substations.',
    'Guna dua atau lebih suapan daripada pencawang elektrik berbeza.'),
  c('honeypot', 134, 'Honeypot', 'Honeypot',
    'A decoy server lures attackers and logs their activity.',
    'Pelayan umpan menarik penyerang dan merekod aktiviti mereka.'),
  c('sinkhole', 134, 'DNS sinkhole', 'DNS sinkhole',
    'Stops malicious hostnames from being resolved.',
    'Menghalang nama hos berniat jahat daripada diselesaikan.'),
] as const;

export const CONCEPTS: Record<string, Concept> = Object.fromEntries(LIST.map((x) => [x.id, x]));
export const CONCEPT_LIST: readonly Concept[] = LIST;

/** The five defence-in-depth strategies on Slides 16–17, in slide order. */
export const STRATEGIES = ['layering', 'limiting', 'diversity', 'obscurity', 'simplicity'] as const;
export type Strategy = (typeof STRATEGIES)[number];
