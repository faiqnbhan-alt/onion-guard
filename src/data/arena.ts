/** Arena graph. Positions are in world units; the Data Vault is the origin. */
export type Zone = 'internet' | 'dmz' | 'lan' | 'core';
export type CableId = 'telnet' | 'http' | 'ftp' | 'wifi';
export type SlotId = `${'w' | 'n' | 'e'}${1 | 2 | 3}`;
export type LaneId = 'w' | 'n' | 'e';

export interface NodeDef { id: string; x: number; z: number; zone: Zone; kind: 'device' | 'slot' | 'spawn' | 'joint' }
export interface EdgeDef {
  id: string; a: string; b: string;
  cable?: CableId;
  /** Extra curve points between a and b. */
  via?: [number, number][];
}

const n = (id: string, x: number, z: number, zone: Zone, kind: NodeDef['kind'] = 'device'): NodeDef => ({ id, x, z, zone, kind });

export const RADII = { core: 3.1, lan: 11.4, dmz: 16, internet: 21 } as const;
/** Each ring is a step up: the diorama reads as a cut onion. */
export const LEVEL: Record<Zone, number> = { internet: 0, dmz: 0.7, lan: 1.4, core: 2.1 };

export const NODES: NodeDef[] = [
  n('vault', 0, 0, 'core'),
  // Internet
  n('inetN', 0, -19.6, 'internet', 'spawn'),
  n('inetW', -17.6, -9.2, 'internet', 'spawn'),
  n('inetE', 17.6, -9.2, 'internet', 'spawn'),
  n('byod', -11.2, 13.6, 'internet', 'spawn'),
  n('mobile', 11.2, 13.6, 'internet', 'spawn'),
  // Tower slots
  n('n1', 0, -17, 'internet', 'slot'), n('n2', 0, -14.4, 'dmz', 'slot'), n('n3', 0, -10.9, 'lan', 'slot'),
  n('w1', -15.1, -9.3, 'internet', 'slot'), n('w2', -11.6, -9.2, 'dmz', 'slot'), n('w3', -6.2, -8.7, 'lan', 'slot'),
  n('e1', 15.1, -9.3, 'internet', 'slot'), n('e2', 11.6, -9.2, 'dmz', 'slot'), n('e3', 6.2, -8.7, 'lan', 'slot'),
  n('nj', 0, -12.7, 'dmz', 'joint'),
  // DMZ pads
  n('webDmz', 5.2, -13, 'dmz'),
  n('honeypot', -5.2, -13, 'dmz'),
  // LAN
  n('router', 0, -8.2, 'lan'),
  n('s1', 0, -5.2, 'lan'), n('s2', 5, -0.6, 'lan'), n('s3', -5, -0.6, 'lan'),
  n('webLan', 4.2, -5.4, 'lan'),
  n('file', 9.4, -2.6, 'lan'), n('dns', 9.2, 2.6, 'lan'),
  n('hr', -9.4, -2.6, 'lan'), n('finance', -9.2, 2.6, 'lan'),
  n('ap', -7.2, 7.2, 'lan'), n('power', 0, 8.6, 'lan'),
];

export const EDGES: EdgeDef[] = [
  { id: 'n0', a: 'inetN', b: 'n1', cable: 'http' },
  { id: 'nA', a: 'n1', b: 'n2', cable: 'http' },
  { id: 'nB', a: 'n2', b: 'nj', cable: 'http' },
  { id: 'nC', a: 'nj', b: 'n3', cable: 'http' },
  { id: 'nD', a: 'n3', b: 'router', cable: 'http' },
  { id: 'webDmzL', a: 'nj', b: 'webDmz', cable: 'http' },
  { id: 'honeyL', a: 'nj', b: 'honeypot' },
  { id: 'w0', a: 'inetW', b: 'w1', cable: 'telnet' },
  { id: 'wA', a: 'w1', b: 'w2', cable: 'telnet' },
  { id: 'wB', a: 'w2', b: 'w3', cable: 'telnet' },
  { id: 'wC', a: 'w3', b: 'router', cable: 'telnet' },
  { id: 'e0', a: 'inetE', b: 'e1', cable: 'ftp' },
  { id: 'eA', a: 'e1', b: 'e2', cable: 'ftp' },
  { id: 'eB', a: 'e2', b: 'e3', cable: 'ftp' },
  { id: 'eC', a: 'e3', b: 'router', cable: 'ftp' },
  { id: 'core', a: 'router', b: 's1' },
  { id: 'webLanL', a: 's1', b: 'webLan', cable: 'http' },
  { id: 'trunk', a: 's1', b: 's2' },
  { id: 'trunkL', a: 's1', b: 's3' },
  // Slide 104: the redundant trunk between two switches, blocked until needed.
  { id: 'backup', a: 's3', b: 's2', via: [[-3.6, 3.2], [0, 4.5], [3.6, 3.2]] },
  { id: 'vaultL', a: 's2', b: 'vault' },
  { id: 'fileL', a: 's2', b: 'file' },
  { id: 'dnsL', a: 's2', b: 'dns' },
  { id: 'hrL', a: 's3', b: 'hr' },
  { id: 'finL', a: 's3', b: 'finance' },
  { id: 'wifi0', a: 'byod', b: 'ap', cable: 'wifi' },
  { id: 'wifiL', a: 'ap', b: 's3' },
  { id: 'mob0', a: 'mobile', b: 's2', via: [[8.2, 9.2], [6.2, 4]] },
];

export const NODE: Record<string, NodeDef> = Object.fromEntries(NODES.map((x) => [x.id, x]));
export const EDGE: Record<string, EdgeDef> = Object.fromEntries(EDGES.map((x) => [x.id, x]));

export const EDGE_LEN: Record<string, number> = Object.fromEntries(
  EDGES.map((e) => {
    const pts: [number, number][] = [[NODE[e.a].x, NODE[e.a].z], ...(e.via ?? []), [NODE[e.b].x, NODE[e.b].z]];
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    return [e.id, len];
  }),
);

export const ADJ: Record<string, { edge: string; to: string }[]> = {};
for (const e of EDGES) {
  (ADJ[e.a] ??= []).push({ edge: e.id, to: e.b });
  (ADJ[e.b] ??= []).push({ edge: e.id, to: e.a });
}

export const LANES: Record<LaneId, { spawn: string; slots: SlotId[]; cable: CableId }> = {
  w: { spawn: 'inetW', slots: ['w1', 'w2', 'w3'], cable: 'telnet' },
  n: { spawn: 'inetN', slots: ['n1', 'n2', 'n3'], cable: 'http' },
  e: { spawn: 'inetE', slots: ['e1', 'e2', 'e3'], cable: 'ftp' },
};
export const SLOTS: SlotId[] = ['w1', 'w2', 'w3', 'n1', 'n2', 'n3', 'e1', 'e2', 'e3'];

export interface CableDef { id: CableId; weak: string; strong: string; concept: string; unlock: number; hover: string; tag: string }
/** Port numbers appear only where the slides give them (22, 23, 80). */
export const CABLES: Record<CableId, CableDef> = {
  telnet: { id: 'telnet', weak: 'TELNET :23', strong: 'SSH :22', concept: 'ssh', unlock: 1, hover: 'wA', tag: 'wB' },
  http: { id: 'http', weak: 'HTTP :80', strong: 'HTTPS (TLS)', concept: 'https', unlock: 1, hover: 'nA', tag: 'nA' },
  ftp: { id: 'ftp', weak: 'FTP', strong: 'FTPS (TLS)', concept: 'ftps', unlock: 1, hover: 'eA', tag: 'eB' },
  wifi: { id: 'wifi', weak: 'WEP', strong: 'WPA3', concept: 'wpa3', unlock: 4, hover: 'wifi0', tag: 'wifi0' },
};
