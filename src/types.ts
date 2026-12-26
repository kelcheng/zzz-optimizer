export type Rarity = 'S' | 'A' | 'B';
export type SlotKey = '1' | '2' | '3' | '4' | '5' | '6';

export interface SubStat {
  key: string; // '' means empty substat slot
  upgrades: number; // total rolls (1 = fresh base roll)
}

export interface Disc {
  uid: number;
  setKey: string;
  slotKey: SlotKey;
  level: number;
  rarity: Rarity;
  mainStatKey: string;
  location: string; // agent key the disc is equipped on ('' = bag)
  lock: boolean;
  trash: boolean;
  substats: SubStat[];
}

export interface Character {
  key: string;
  level: number;
  mindscape: number;
  promotion: number;
  core: number;
  dodge: number;
  basic: number;
  chain: number;
  special: number;
  assist: number;
  potential: number;
  wengineKey: string;
  wenginePhase: number;
  id: string;
  uid: number;
}

export interface WEngine {
  key: string;
  level: number;
  modification: number;
  phase: number;
  location: string;
  lock: boolean;
  id: string;
  uid: number;
}

export interface FairyExport {
  format: string; // "ZOD"
  version: number;
  source: string;
  playerUid: number;
  characters: Character[];
  discs: Disc[];
  wengines: WEngine[];
}

export interface SetTwoOption {
  set: string;
  recommended: boolean;
}

export interface SetOption {
  set: string;
  pct: number | null; // Prydwen measured % when available
  rank: number | null; // ordinal rank when the page shows ranks
  desc: string;
  twos: SetTwoOption[];
}

export interface StatTarget {
  value: string;
  note: string;
}

export interface AgentMeta {
  key: string; // fairy export character key
  slug: string;
  name: string;
  attribute: string;
  specialty: string;
  rarity: string;
  stats60: Record<string, string>; // key -> displayed value at lv60 (from Prydwen)
  sets: SetOption[];
  mainStats: Record<string, string>; // slot 4/5/6 -> priority string
  substatPriority: string;
  statTargets: Record<string, StatTarget>;
  prydwenUrl: string;
}

export interface SetEffect {
  key: string;
  name: string;
  pc2: string;
  pc4: string;
}

export interface ScoringSettings {
  /** Weight of the first (top) substat group. */
  baseWeight: number;
  /** Multiplier when a group is separated by ">=" (soft drop). */
  geMultiplier: number;
  /** Multiplier when a group is separated by ">" (hard drop). */
  gtMultiplier: number;
  /** Flat stat -> % conversion: divisor for flat PEN (enemy DEF reference). */
  enemyDef: number;
  /** Flat stat -> % conversion: divisor for Anomaly Proficiency. */
  anomProfRef: number;
  /** Points added for the best 4-pc option in a build. */
  set4Points: number;
  /** Points added per good 2-pc option in a build. */
  set2Points: number;
  /** Whether to apply "smart caps": devalue a stat once its agent target is exceeded. */
  smartCaps: boolean;
  /** When scoring, pretend discs are at their max level (potential scoring). */
  assumeMaxLevel: boolean;
}

export const DEFAULT_SCORING: ScoringSettings = {
  baseWeight: 100,
  geMultiplier: 0.85,
  gtMultiplier: 0.7,
  enemyDef: 800,
  anomProfRef: 150,
  set4Points: 60,
  set2Points: 25,
  smartCaps: true,
  assumeMaxLevel: false,
};

export interface AgentWeights {
  /** Substat key -> weight (0-100 scale). */
  sub: Record<string, number>;
  /** Slot ("4"|"5"|"6") -> main stat key -> weight. */
  main: Record<string, Record<string, number>>;
  /** Substat key -> soft cap value (stat screen value at which extra rolls decay). */
  caps: Record<string, number>;
}

export interface SetPattern {
  four: string | null;
  twos: string[];
}

export interface DiscScore {
  disc: Disc;
  subValue: number;
  mainValue: number;
  total: number;
}

export interface OptimizerOptions {
  agentKey: string;
  /** Exclude discs marked trash. */
  excludeTrash: boolean;
  /** Locked discs are still usable (they're just protected in-game). */
  includeLocked: boolean;
  /** Keep the agent's currently equipped discs fixed. */
  keepCurrent: boolean;
  /** Exclude discs equipped on other agents. */
  excludeEquippedOthers: boolean;
  /** Only consider these 4-pc set keys (empty = all). */
  fourSetFilter: string[];
  /** Only consider these 2-pc set keys (empty = all). */
  twoSetFilter: string[];
  /** Minimum enhancement level filter. */
  minLevel: number;
  /** Max candidates kept per slot (search space control). */
  candidatesPerSlot: number;
  /** Number of best builds to keep. */
  resultCount: number;
}

export interface BuildDisc {
  disc: Disc;
  subValue: number;
  mainValue: number;
}

export interface OptimizerResult {
  totalScore: number;
  discValue: number;
  setValue: number;
  setPattern: SetPattern;
  discs: BuildDisc[];
  stats: Record<string, number>;
  changedFromCurrent: number;
}

export type Route =
  | { page: 'import' }
  | { page: 'agents' }
  | { page: 'agent'; key: string }
  | { page: 'disks' }
  | { page: 'settings' };
