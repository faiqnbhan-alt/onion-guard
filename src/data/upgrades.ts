import type { CableId } from './arena';

export type TowerType = 'router' | 'firewall' | 'ips';
export const TOWERS: Record<TowerType, { cost: number; concept: string }> = {
  router: { cost: 50, concept: 'edgerouter' },
  firewall: { cost: 60, concept: 'firewall' },
  ips: { cost: 70, concept: 'ips' },
};

export interface UpgradeDef {
  id: string;
  /** Node whose panel offers it. */
  node: string;
  cost: number;
  unlock: number;
  concept: string;
  /** Counts toward the node's 3-configuration limit (Slide 17). */
  config: boolean;
  /** Owned from the start; can only be removed. */
  legacy?: boolean;
}

const u = (id: string, node: string, cost: number, unlock: number, concept: string, config = true, legacy = false): UpgradeDef =>
  ({ id, node, cost, unlock, concept, config, legacy });

export const UPGRADES: Record<string, UpgradeDef> = Object.fromEntries([
  u('web_dmz', 'web', 60, 2, 'dmz', false),
  u('web_ports', 'web', 20, 4, 'closeports'),
  u('web_banner', 'web', 20, 4, 'obscurity'),
  u('file_login', 'file', 0, 1, 'simplicity', true, true),
  u('file_rules', 'file', 0, 1, 'simplicity', true, true),
  u('file_ports', 'file', 20, 4, 'closeports'),
  u('file_banner', 'file', 20, 4, 'obscurity'),
  u('file_standby', 'file', 60, 5, 'nplus1'),
  u('router_standby', 'router', 60, 3, 'fhrp'),
  u('vlan', 's1', 70, 2, 'vlan'),
  u('zerotrust', 's1', 110, 4, 'zerotrust'),
  u('switch_standby', 's1', 60, 4, 'nplus1'),
  u('stp', 'backup', 50, 3, 'stp', false),
  u('ups', 'power', 40, 3, 'ups'),
  u('power_feed', 'power', 90, 3, 'power'),
  u('honeypot', 'honeypot', 80, 4, 'honeypot', false),
  u('sinkhole', 'dns', 60, 5, 'sinkhole'),
].map((x) => [x.id, x]));

export const HARDEN_COST: Record<CableId, number> = { telnet: 40, http: 40, ftp: 40, wifi: 50 };
export const CONFIG_LIMIT = 3;

/** Cards (SHOULD tier). Effect and takeaway text live in i18n under card.<id>. */
export interface CardDef { id: string; rarity: 'common' | 'rare' | 'epic'; concept: string; grants?: string; from: number }
export const CARDS: CardDef[] = [
  { id: 'honeynet', rarity: 'epic', concept: 'honeypot', from: 3 },
  { id: 'ztmesh', rarity: 'epic', concept: 'zerotrust', from: 3 },
  { id: 'feed', rarity: 'epic', concept: 'power', grants: 'power_feed', from: 2 },
  { id: 'standby', rarity: 'rare', concept: 'fhrp', grants: 'router_standby', from: 2 },
  { id: 'spares', rarity: 'rare', concept: 'nplus1', from: 2 },
  { id: 'tlskit', rarity: 'rare', concept: 'https', from: 1 },
  { id: 'dmzplan', rarity: 'common', concept: 'dmz', grants: 'web_dmz', from: 1 },
  { id: 'mixed', rarity: 'common', concept: 'diversity', from: 1 },
];
