import type { CableId, SlotId } from '../data/arena';
import type { TowerType } from '../data/upgrades';
import type { Strategy } from '../data/concepts';
import type { ThreatKind, WaveEntry } from '../data/waves';

export type Phase = 'title' | 'plan' | 'defend' | 'won' | 'lost' | 'debrief';
export type PacketKind = 'user' | 'intruder' | 'worm' | 'probe' | 'icmp' | 'rogue' | 'insider' | 'lookup';

/** Everything that survives between waves. Plain data, so a wave can be retried from a clone. */
export interface Persist {
  wave: number;
  credits: number;
  c: number; i: number; a: number;
  peakA: number;
  downtime: number;
  score: number;
  streak: number;
  peakCombo: number;
  blocked: number;
  breaches: number;
  intel: number;
  towers: Partial<Record<SlotId, TowerType>>;
  hardened: CableId[];
  owned: string[];
  cards: string[];
  freeHarden: number;
  exposed: { node: 'web' | 'file'; banner: boolean }[];
  /** Waves each node has spent over the configuration limit. */
  over: Record<string, number>;
  badges: Record<Strategy, boolean>;
  met: string[];
}

export interface Packet {
  id: number;
  kind: PacketKind;
  /** Last node reached. */
  node: string;
  /** Edge being crossed, or null while deciding or waiting at a node. */
  edge: string | null;
  /** True when crossing the edge from b to a. */
  rev: boolean;
  d: number;
  speed: number;
  target: string;
  strength: number;
  seen: TowerType[];
  wait: number;
  internal: boolean;
  stage: 'leaf' | 'heart';
  tamper: boolean;
  decoy: boolean;
  wobble: number;
}

export interface Drone { id: number; cable: CableId; t: number; u: number; state: 'in' | 'sniff' | 'out'; seenStrong: boolean }

export type Tone = 'breach' | 'good' | 'info' | 'warn';

export type GameEvent =
  | { type: 'phase'; phase: Phase }
  | { type: 'toast'; tone: Tone; key: string; concept: string; at?: string; cable?: CableId }
  | { type: 'score'; at: string; value: number; label?: string }
  | { type: 'block'; at: string; kind: ThreatKind }
  | { type: 'breach'; at: string; cable?: CableId }
  | { type: 'peel'; at: string }
  | { type: 'deliver'; at: string }
  | { type: 'observe'; at: string }
  | { type: 'build'; id: string; at: string }
  | { type: 'badge'; id: Strategy }
  | { type: 'hazard'; kind: ThreatKind; on: boolean }
  | { type: 'reroute' }
  | { type: 'intel' }
  | { type: 'change' };

export interface PreviewItem { entry: WaveEntry; hidden: boolean; covered: boolean }
