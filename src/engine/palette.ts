/** One colour meaning everywhere: red = untrusted, amber = exposed, cyan = trusted, green = users, violet = deception. */
export const C = {
  bg: 0x0c1118, slate: 0x1a222d, slateHi: 0x232e3c, body: 0x50637a, dark: 0x222d3a, light: 0xb4c3d4,
  internet: 0xff4b55, dmz: 0xffab2e, lan: 0x35bff5, core: 0xe9f6ff,
  user: 0x46e28d, decoy: 0xa98bff, link: 0x3f6f9b, idle: 0x566577, strong: 0x2fe6ff,
} as const;

export const THREAT_COLOR: Record<string, number> = {
  user: C.user, sniffer: 0xff5f6b, intruder: 0xff3b47, worm: 0xff4fc3, probe: 0xffe14d, icmp: 0xff7a2f, rogue: 0xff6a4a,
  insider: 0xffffff, lookup: 0xc28bff, cut: 0xff3b47, blackout: 0xff3b47, routerfail: 0xff3b47, switchfail: 0xff3b47, serverfail: 0xff3b47,
};
export const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
