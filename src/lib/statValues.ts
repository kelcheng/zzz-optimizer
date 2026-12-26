import statsData from '../data/stats.json';
import type { Rarity } from '../types';

interface SubRollTable {
  subRoll: Record<string, Record<Rarity, number>>;
  main: Record<string, { slot: number; S: number[]; A: number[]; B: number[] }>;
}

const TABLE = statsData as unknown as SubRollTable;

/** Value added per substat roll (upgrade) for a disc rarity. */
export function subRollValue(key: string, rarity: Rarity): number {
  return TABLE.subRoll[key]?.[rarity] ?? 0;
}

/**
 * Display value of a substat: `upgrades` from ZOD exports already counts the
 * initial roll (a +0 disc has upgrades=1), so the in-game value is roll × upgrades.
 */
export function subStatValue(key: string, rarity: Rarity, upgrades: number): number {
  return subRollValue(key, rarity) * upgrades;
}

/** Format a stat value for display: % suffix for percent stats, trimmed decimals. */
export function formatStatValue(key: string, value: number): string {
  const rounded = Math.round(value * 100) / 100;
  const s = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/0$/, '');
  return isFlatStat(key) ? s : s + '%';
}

/** Max enhancement level for a rarity. */
export function maxLevel(rarity: Rarity): number {
  return rarity === 'S' ? 15 : rarity === 'A' ? 12 : 9;
}

/** Main stat value at a given level: init + growth × level. */
export function mainStatValue(key: string, rarity: Rarity, level: number): number {
  const entry = TABLE.main[key];
  if (!entry) return 0;
  const [init, grow] = entry[rarity];
  return init + grow * level;
}

/** Whether a main stat is a flat value (needs base-stat conversion). */
export function isFlatStat(key: string): boolean {
  return key === 'hp' || key === 'atk' || key === 'def' || key === 'pen' || key === 'anomProf';
}

/**
 * Convert a stat amount into an "effective % of agent power" so flat and % stats
 * can be compared. Flat ATK/HP/DEF become % of the agent's level-60 base stat;
 * flat PEN is % enemy DEF shred vs a reference DEF; Anomaly Proficiency is %
 * of a reference AP budget.
 */
export function effectivePct(
  key: string,
  amount: number,
  base: { hp: number; atk: number; def: number },
  enemyDef: number,
  anomProfRef: number,
): number {
  if (amount === 0) return 0;
  switch (key) {
    case 'atk':
      return base.atk > 0 ? (amount / base.atk) * 100 : 0;
    case 'hp':
      return base.hp > 0 ? (amount / base.hp) * 100 : 0;
    case 'def':
      return base.def > 0 ? (amount / base.def) * 100 : 0;
    case 'pen':
      return enemyDef > 0 ? (amount / enemyDef) * 100 : 0;
    case 'anomProf':
      return anomProfRef > 0 ? (amount / anomProfRef) * 100 : 0;
    default:
      return amount; // already a % stat
  }
}
