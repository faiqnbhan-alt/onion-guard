/** Same five questions before Wave 1 and in the debrief. Option 0 is correct; the UI shuffles. */
export interface QuizItem { concept: string; qEN: string; qBM: string; optsEN: [string, string, string]; optsBM: [string, string, string] }

export const QUIZ: QuizItem[] = [
  { concept: 'ssh',
    qEN: 'What should replace Telnet for managing devices?',
    qBM: 'Apakah yang patut menggantikan Telnet untuk mengurus peranti?',
    optsEN: ['SSH', 'FTP', 'HTTP'], optsBM: ['SSH', 'FTP', 'HTTP'] },
  { concept: 'diversity',
    qEN: 'Why should defence layers be different from each other?',
    qBM: 'Mengapa lapisan pertahanan perlu berbeza antara satu sama lain?',
    optsEN: ['One technique cannot beat them all', 'They cost less to buy', 'They make the network faster'],
    optsBM: ['Satu teknik tidak dapat menewaskan semuanya', 'Kosnya lebih murah', 'Rangkaian menjadi lebih laju'] },
  { concept: 'dmz',
    qEN: 'Where is a public web server usually placed?',
    qBM: 'Di manakah pelayan web awam biasanya diletakkan?',
    optsEN: ['In the DMZ', 'In the HR VLAN', 'Beside the internal database'],
    optsBM: ['Di dalam DMZ', 'Di dalam VLAN HR', 'Di sebelah pangkalan data dalaman'] },
  { concept: 'stp',
    qEN: 'The main link fails. What does STP do?',
    qBM: 'Pautan utama gagal. Apakah yang dilakukan oleh STP?',
    optsEN: ['Unblocks the redundant path', 'Encrypts the broken link', 'Shuts down every switch'],
    optsBM: ['Membuka laluan lebihan yang disekat', 'Menyulitkan pautan yang rosak', 'Menutup semua suis'] },
  { concept: 'honeypot',
    qEN: 'What is a honeypot for?',
    qBM: 'Apakah tujuan honeypot?',
    optsEN: ['Luring attackers and logging their activity', 'Storing password backups', 'Speeding up DNS lookups'],
    optsBM: ['Menarik penyerang dan merekod aktiviti mereka', 'Menyimpan sandaran kata laluan', 'Mempercepat carian DNS'] },
];
