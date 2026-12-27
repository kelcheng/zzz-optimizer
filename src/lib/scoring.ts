import type {
  AgentMeta,
  AgentWeights,
  Disc,
  ScoringSettings,
  SetPattern,
} from '../types';
import { parsePriority } from './weights';
import { SET_BY_KEY, SET_TWO_PIECE_STATS } from './aliases';
import { effectivePct, mainStatValue, maxLevel, subRollValue } from './statValues';

export interface AgentContext {
  meta: AgentMeta;
  weights: AgentWeights;
  base: { hp: number; atk: number; def: number };
}

function num(v: string | undefined): number {
  if (!v) return 0;
  const m = v.replace(/[+,%]/g, '').match(/[\d.]+/);
  return m ? parseFloat(m[0]) : 0;
}

/** Build the weight tables for an agent from Prydwen priorities + user settings. */
export function buildAgentContext(meta: AgentMeta, settings: ScoringSettings): AgentContext {
  const subRes = parsePriority(meta.substatPriority ?? '', settings);
  const sub = subRes.weights;
  const caps: Record<string, number> = {};

  // Stat-screen soft caps from "(Until 80%)" style notes.
  for (const [key, note] of Object.entries(subRes.caps)) {
    const isPercentStat = key.endsWith('_') || key === 'anomMas_' || key === 'impact_';
    if (isPercentStat && note.isPercent) caps[key] = note.value;
  }
  // Fallback soft cap for CRIT Rate from endgame stat targets (lowest number in range).
  if (!caps['crit_']) {
    for (const [label, target] of Object.entries(meta.statTargets)) {
      if (/^crit.*rate/i.test(label)) {
        const v = num(target.value);
        if (v > 0 && v <= 100) caps['crit_'] = v;
        break;
      }
    }
  }

  const main: Record<string, Record<string, number>> = {
    '1': { hp: settings.baseWeight },
    '2': { atk: settings.baseWeight },
    '3': { def: settings.baseWeight },
  };
  for (const slot of ['4', '5', '6'] as const) {
    const raw = meta.mainStats[slot] ?? '';
    main[slot] = parsePriority(raw, settings).weights;
  }

  const base = {
    hp: num(meta.stats60?.hp),
    atk: num(meta.stats60?.atk),
    def: num(meta.stats60?.def),
  };
  // If Prydwen base stats are missing for an agent, use a neutral 1000/100/100 proxy
  // (flat stats then just need consistent scaling).
  if (base.hp <= 0) base.hp = 8000;
  if (base.atk <= 0) base.atk = 800;
  if (base.def <= 0) base.def = 600;

  return { meta, weights: { sub, main, caps }, base };
}

/** Score one disc for one agent. mainPctCap tracks cumulative capped-stat values. */
export function scoreDisc(
  disc: Disc,
  ctx: AgentContext,
  settings: ScoringSettings,
  cappedRunning?: Record<string, number>,
): { subValue: number; mainValue: number; total: number } {
  const eff = (key: string, amount: number) =>
    effectivePct(key, amount, ctx.base, settings.enemyDef, settings.anomProfRef);

  let subValue = 0;
  for (const s of disc.substats) {
    if (!s.key || s.upgrades <= 0) continue;
    const w = ctx.weights.sub[s.key] ?? 0;
    if (w === 0) continue;
    let amount = subRollValue(s.key, disc.rarity) * s.upgrades;
    if (settings.assumeMaxLevel && disc.rarity === 'S') {
      // Potential: assume every roll landed on the best stat? No — keep the disc
      // as-is for subrolls; only the main stat scales with level.
    }
    const pct = eff(s.key, amount);
    if (settings.smartCaps && cappedRunning) {
      const cap = ctx.weights.caps[s.key];
      if (cap !== undefined) {
        const below = Math.min(Math.max(cap - cappedRunning[s.key], 0), pct);
        const above = pct - below;
        subValue += ((w / 100) * (below + above * 0.4));
        continue;
      }
    }
    subValue += (w / 100) * pct;
  }

  const level = settings.assumeMaxLevel ? maxLevel(disc.rarity) : disc.level;
  const mainVal = mainStatValue(disc.mainStatKey, disc.rarity, level);
  const mainW = (ctx.weights.main[disc.slotKey]?.[disc.mainStatKey] ?? 0);
  const mainValue = mainW > 0 ? (mainW / 100) * eff(disc.mainStatKey, mainVal) : 0;

  return { subValue, mainValue, total: subValue + mainValue };
}

/** Weighted value of one disc, ignoring caps (for ranking/candidates). */
export function quickDiscValue(disc: Disc, ctx: AgentContext, settings: ScoringSettings): number {
  return scoreDisc(disc, ctx, settings).total;
}

export interface SetViability {
  /** Score 0..1 of using `setKey` as the 4-piece set. */
  four(setKey: string): number;
  /** Score 0..1 of using `setKey` as a 2-piece set. */
  two(setKey: string): number;
}

export function buildSetViability(meta: AgentMeta): SetViability {
  const fourMap = new Map<string, number>();
  const twoMap = new Map<string, number>();
  for (const opt of meta.sets ?? []) {
    if (!opt.set) continue;
    let v: number;
    if (opt.pct != null) v = Math.min(1, opt.pct / 100);
    else if (opt.rank != null) v = Math.max(0.7, 1 - 0.05 * (opt.rank - 1));
    else v = 0.9;
    const cur = fourMap.get(opt.set);
    if (cur === undefined || v > cur) fourMap.set(opt.set, v);
    for (const t of opt.twos) {
      const tv = t.recommended ? 1 : 0.8;
      const cur2 = twoMap.get(t.set);
      if (cur2 === undefined || tv > cur2) twoMap.set(t.set, tv);
    }
  }
  return {
    four(setKey: string): number {
      return fourMap.get(setKey) ?? 0.3;
    },
    two(setKey: string): number {
      // A recommended-as-4pc set used as 2pc is still decent.
      const as4 = fourMap.get(setKey);
      const base = twoMap.get(setKey);
      if (base !== undefined) return base;
      if (as4 !== undefined) return Math.min(0.85, as4 * 0.85);
      return 0.3;
    },
  };
}

/** Enumerate every way to decompose 6 set-counts into (4pc | 2pc × n) patterns. */
export function enumerateSetPatterns(counts: Record<string, number>): SetPattern[] {
  const patterns: SetPattern[] = [];
  const sets = Object.keys(counts).filter((s) => counts[s] >= 2);
  const fours = Object.keys(counts).filter((s) => counts[s] >= 4);

  const enumTwos = (idx: number, remaining: Record<string, number>, picked: string[], acc: string[][]) => {
    if (idx === sets.length) {
      acc.push([...picked]);
      return;
    }
    const s = sets[idx];
    if (remaining[s] >= 2 && picked.length < 3) {
      remaining[s] -= 2;
      picked.push(s);
      enumTwos(idx + 1, remaining, picked, acc);
      picked.pop();
      remaining[s] += 2;
    }
    enumTwos(idx + 1, remaining, picked, acc);
  };

  // Option A: pick a 4pc set.
  for (const f of fours) {
    const remaining: Record<string, number> = { ...counts };
    remaining[f] -= 4;
    const twoAcc: string[][] = [];
    enumTwos(0, remaining, [], twoAcc);
    for (const twos of twoAcc) patterns.push({ four: f, twos });
  }
  // Option B: no 4pc, only 2pcs.
  const twoAcc: string[][] = [];
  enumTwos(0, { ...counts }, [], twoAcc);
  for (const twos of twoAcc) patterns.push({ four: null, twos });
  return patterns;
}

/** Score of a concrete set pattern (counts already realized by the 6 discs). */
export function scoreSetPattern(
  pattern: SetPattern,
  sv: SetViability,
  settings: ScoringSettings,
): number {
  let s = 0;
  if (pattern.four) s += settings.set4Points * sv.four(pattern.four);
  for (const t of pattern.twos) s += settings.set2Points * sv.two(t);
  return s;
}

/** Best set pattern + its score for a concrete selection of 6 discs. */
export function bestSetPattern(
  discs: Disc[],
  sv: SetViability,
  settings: ScoringSettings,
): { pattern: SetPattern; score: number } {
  // Null-prototype: disc setKeys come from user import files.
  const counts: Record<string, number> = Object.create(null);
  for (const d of discs) counts[d.setKey] = (counts[d.setKey] ?? 0) + 1;
  let best: { pattern: SetPattern; score: number } = { pattern: { four: null, twos: [] }, score: 0 };
  for (const p of enumerateSetPatterns(counts)) {
    const s = scoreSetPattern(p, sv, settings);
    if (s > best.score) best = { pattern: p, score: s };
  }
  return best;
}

/** Aggregate panel stats (approximate: level-60 base + disc mains + disc subs + 2pc flats). */
export function aggregateStats(discs: Disc[], ctx: AgentContext): Record<string, number> {
  const stats: Record<string, number> = Object.assign(Object.create(null), {
    hp: ctx.base.hp,
    atk: ctx.base.atk,
    def: ctx.base.def,
    crit_: 5,
    crit_dmg_: 50,
    pen_: 0,
    anomProf: 0,
    anomMas_: 0,
    impact_: 100,
    enerRegen_: 1.2,
  });
  for (const d of discs) {
    const m = mainStatValue(d.mainStatKey, d.rarity, d.level);
    stats[d.mainStatKey] = (stats[d.mainStatKey] ?? 0) + m;
    for (const s of d.substats) {
      if (!s.key) continue;
      stats[s.key] = (stats[s.key] ?? 0) + subRollValue(s.key, d.rarity) * s.upgrades;
    }
  }
  const counts: Record<string, number> = Object.create(null);
  for (const d of discs) counts[d.setKey] = (counts[d.setKey] ?? 0) + 1;
  for (const [setKey, c] of Object.entries(counts)) {
    const bonus = SET_TWO_PIECE_STATS[setKey];
    if (!bonus) continue;
    const groups = Math.floor(c / 2);
    for (const [k, v] of Object.entries(bonus)) {
      stats[k] = (stats[k] ?? 0) + v * groups;
    }
  }
  return stats;
}

/** Compare an aggregate stat block against the agent's Prydwen endgame targets. */
export function targetsStatus(
  meta: AgentMeta,
  stats: Record<string, number>,
): Array<{ label: string; target: string; value: number; met: boolean | null }> {
  const map: Record<string, string> = {
    ATK: 'atk',
    HP: 'hp',
    DEF: 'def',
    'CRIT RATE': 'crit_',
    'CRIT RATE ': 'crit_',
    'CRIT DMG': 'crit_dmg_',
    'Anomaly Mastery': 'anomMas_',
    'Anomaly Proficiency': 'anomProf',
    'Energy Regen': 'enerRegen_',
    IMPACT: 'impact_',
    'PEN RATIO': 'pen_',
  };
  const out: Array<{ label: string; target: string; value: number; met: boolean | null }> = [];
  for (const [label, target] of Object.entries(meta.statTargets ?? {})) {
    const key = map[label.toUpperCase()] ?? map[label];
    if (!key) continue;
    const nums = target.value.match(/[\d.]+/g);
    if (!nums) continue;
    const want = parseFloat(nums[0]);
    const have = stats[key] ?? 0;
    const isPct = target.value.includes('%');
    out.push({ label, target: target.value, value: have, met: have + 0.001 >= want });
    void isPct;
  }
  return out;
}

export function setDisplayName(key: string): string {
  return SET_BY_KEY[key]?.name ?? key;
}
