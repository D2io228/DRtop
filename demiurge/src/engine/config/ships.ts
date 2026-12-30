import { BOAT, BOATS, type BoatDef, type BoatKey } from './boats';

/** What a shipwright knows how to build: a model for one of the four uses in BOATS. */
export interface ShipDef extends BoatDef {
  readonly role: BoatKey;
  /** It can only be built where there is a shipyard. */
  readonly yard?: true;
  /** Cannons along one side. */
  readonly guns?: number;
}

const [boat, barge, galley, ferry] = BOATS;

/** Saved by number: only append. The first four are the oldest seaworthy ones of each use, in the order of BOATS. */
export const SHIPS = [
  { ...boat, key: 'boat', role: 'fisher' },
  { ...barge, key: 'barge', role: 'trader' },
  { ...galley, key: 'galley', role: 'warship' },
  { ...ferry, key: 'ferry', role: 'transport' },
  { key: 'raft', role: 'fisher', long: 2.1, wide: 1.1, speed: 1.6, pull: 1.2, turn: 1.4, sail: 0.3, crew: [1, 2], room: 0, hold: 44, strong: 0.7, waves: 0.36, wood: 7, work: 16, era: 0 },
  { key: 'cog', role: 'trader', yard: true, long: 4.1, wide: 1.9, speed: 2.8, pull: 0.9, turn: 1, sail: 0.85, crew: [2, 5], room: 2, hold: 180, strong: 2.8, waves: 0.95, wood: 52, work: 95, era: 5 },
  { key: 'caravel', role: 'trader', yard: true, long: 4.6, wide: 1.6, speed: 3.6, pull: 1.2, turn: 1.3, sail: 0.9, crew: [3, 6], room: 2, hold: 200, strong: 3, waves: 1.15, wood: 62, work: 115, era: 7 },
  { key: 'carrack', role: 'transport', yard: true, long: 5.4, wide: 2.1, speed: 2.9, pull: 0.7, turn: 0.9, sail: 0.85, crew: [3, 6], room: 34, hold: 110, strong: 4, waves: 1.15, wood: 84, work: 140, era: 6 },
  { key: 'galleon', role: 'warship', yard: true, guns: 4, long: 5.8, wide: 1.9, speed: 3.5, pull: 1, turn: 1.1, sail: 0.85, crew: [6, 14], room: 0, hold: 60, strong: 5, waves: 1.1, wood: 96, work: 160, era: 7 },
  { key: 'shipOfLine', role: 'warship', yard: true, guns: 9, long: 6.4, wide: 2.1, speed: 3.3, pull: 0.8, turn: 0.9, sail: 0.9, crew: [10, 20], room: 0, hold: 80, strong: 8, waves: 1.3, wood: 150, work: 230, era: 8 },
] as const satisfies readonly ShipDef[];
export type ShipKey = (typeof SHIPS)[number]['key'];
export const SHIP = Object.fromEntries(SHIPS.map(({ key }, n) => [key, n])) as Record<ShipKey, number>;
export const SHIP_DEFS: readonly ShipDef[] = SHIPS;
/** BOAT a model is used as. */
export const ROLE_OF: Uint8Array = Uint8Array.from(SHIPS, ({ role }) => BOAT[role]);
/** The models for each use, the best ones first. */
export const MODELS_FOR: ReadonlyArray<readonly number[]> = BOATS.map(({ key }) => SHIP_DEFS.flatMap(({ role }, n) => (role === key ? [n] : [])).sort((a, b) => SHIP_DEFS[b].wood - SHIP_DEFS[a].wood));
