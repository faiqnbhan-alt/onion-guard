import type { CableId } from './arena';

export type ThreatKind =
  | 'sniffer' | 'intruder' | 'worm' | 'probe' | 'icmp' | 'rogue' | 'insider' | 'lookup'
  | 'cut' | 'blackout' | 'routerfail' | 'switchfail' | 'serverfail';

export interface WaveEntry {
  /** Stable id, used by the preview and by tests. */
  id: string;
  at: number;
  kind: ThreatKind;
  count?: number;
  gap?: number;
  /** Where packets enter. */
  from?: string;
  /** First node attacked. */
  target?: string;
  cable?: CableId;
  /** How many *different* layers are needed to stop it. */
  strength?: number;
  duration?: number;
  hidden?: boolean;
}

export interface WaveDef { n: number; concept: string; minTime: number; income: number; entries: WaveEntry[] }

export const WAVES: WaveDef[] = [
  { n: 1, concept: 'ssh', minTime: 30, income: 110, entries: [
    { id: 'a', at: 2, kind: 'sniffer', cable: 'telnet', count: 3, gap: 9 },
    { id: 'b', at: 8, kind: 'intruder', from: 'inetN', target: 'web', count: 4, gap: 4, strength: 1 },
    { id: 'c', at: 13, kind: 'sniffer', cable: 'http', count: 2, gap: 9 },
  ] },
  { n: 2, concept: 'vlan', minTime: 34, income: 130, entries: [
    { id: 'a', at: 2, kind: 'worm', from: 'inetN', target: 'web', count: 4, gap: 7, strength: 3 },
    { id: 'b', at: 8, kind: 'intruder', from: 'inetE', target: 'file', count: 4, gap: 4, strength: 1 },
    { id: 'c', at: 14, kind: 'sniffer', cable: 'ftp', count: 2, gap: 8 },
  ] },
  { n: 3, concept: 'spof', minTime: 50, income: 150, entries: [
    { id: 'a', at: 4, kind: 'cut', duration: 13 },
    { id: 'b', at: 12, kind: 'intruder', from: 'inetW', target: 'vault', count: 3, gap: 4, strength: 2 },
    { id: 'c', at: 21, kind: 'routerfail', duration: 12 },
    { id: 'd', at: 30, kind: 'icmp', from: 'inetN', target: 'router', count: 36, gap: 0.22 },
    { id: 'e', at: 42, kind: 'blackout', duration: 11 },
  ] },
  { n: 4, concept: 'artichoke', minTime: 42, income: 170, entries: [
    { id: 'a', at: 2, kind: 'rogue', from: 'byod', target: 'finance', count: 4, gap: 5 },
    { id: 'b', at: 5, kind: 'probe', from: 'inetN', target: 'web', count: 2, gap: 12 },
    { id: 'c', at: 10, kind: 'rogue', from: 'mobile', target: 'dns', count: 3, gap: 6 },
    { id: 'd', at: 12, kind: 'probe', from: 'inetE', target: 'file', count: 2, gap: 12 },
    { id: 'e', at: 16, kind: 'sniffer', cable: 'wifi', count: 2, gap: 8 },
    { id: 'f', at: 28, kind: 'switchfail', duration: 11, hidden: true },
  ] },
  { n: 5, concept: 'honeypot', minTime: 60, income: 0, entries: [
    { id: 'a', at: 2, kind: 'probe', from: 'inetN', target: 'web', count: 2, gap: 5 },
    { id: 'i', at: 4, kind: 'probe', from: 'inetE', target: 'file', count: 1 },
    { id: 'b', at: 5, kind: 'lookup', from: 'finance', target: 'dns', count: 5, gap: 6 },
    { id: 'c', at: 12, kind: 'worm', from: 'inetN', target: 'web', count: 4, gap: 6, strength: 3 },
    { id: 'd', at: 20, kind: 'intruder', from: 'inetE', target: 'file', count: 4, gap: 4, strength: 2 },
    { id: 'e', at: 26, kind: 'insider', from: 'hr', target: 'file', count: 3, gap: 6, hidden: true },
    { id: 'f', at: 34, kind: 'serverfail', duration: 11, hidden: true },
    { id: 'g', at: 44, kind: 'icmp', from: 'inetN', target: 'router', count: 36, gap: 0.22, hidden: true },
    { id: 'h', at: 50, kind: 'cut', duration: 9 },
  ] },
];

/** Concept shown for each threat in previews, X-ray badges and toasts. */
export const THREAT_CONCEPT: Record<ThreatKind, string> = {
  sniffer: 'ssh', intruder: 'layering', worm: 'vlan', probe: 'portscan', icmp: 'icmp', rogue: 'artichoke',
  insider: 'zerotrust', lookup: 'sinkhole', cut: 'stp', blackout: 'power', routerfail: 'fhrp',
  switchfail: 'nplus1', serverfail: 'nplus1',
};
