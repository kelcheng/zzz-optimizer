import type {
  Disc,
  OptimizerOptions,
  OptimizerResult,
  ScoringSettings,
} from '../types';
import {
  aggregateStats,
  bestSetPattern,
  buildSetViability,
  scoreDisc,
  type AgentContext,
} from './scoring';
import { mainStatValue, maxLevel, subRollValue } from './statValues';

export interface OptimizerRunInput {
  discs: Disc[];
  ctx: AgentContext;
  settings: ScoringSettings;
  options: OptimizerOptions;
}

function num(v: string | undefined): number {
  if (!v) return 0;
  const m = v.replace(/[+,%]/g, '').match(/[\d.]+/);
  return m ? parseFloat(m[0]) : 0;
}

interface SlotPool {
  slot: string;
  /** Best disc per set in this slot (after filters). */
  bestBySet: Map<string, { disc: Disc; value: number }>;
  /** Best disc overall in this slot. */
  bestAny: { disc: Disc; value: number } | null;
  /** Forced disc when keepCurrent is on. */
  forced: { disc: Disc; value: number } | null;
}

const SLOT_KEYS = ['1', '2', '3', '4', '5', '6'];

/**
 * Template-driven exact-over-dominant-cases search.
 *
 * For every set template (4PC F + 2PC T combinations, plus "free"), each unfilled
 * slot is assigned the single best disc from the role's set (or any set for free
 * slots). Because a disc belongs to exactly one slot, this decomposes the problem
 * and evaluates every plausible build in milliseconds. The six chosen discs are
 * then scored with their *actual* realized set pattern (so accidental pairs are
 * counted) with smart-caps applied in canonical slot order.
 */
export function runOptimizer(
  input: OptimizerRunInput,
  onProgress?: (processed: number) => void,
): { results: OptimizerResult[]; complete: boolean; evaluated: number } {
  const { ctx, settings, options } = input;
  const sv = buildSetViability(ctx.meta);

  // ---- 1. Slot pools.
  const pools: SlotPool[] = SLOT_KEYS.map((slot) => {
    let pool = input.discs.filter((d) => d.slotKey === slot);
    if (options.excludeTrash) pool = pool.filter((d) => !d.trash);
    if (!options.includeLocked) pool = pool.filter((d) => !d.lock);
    if (options.minLevel > 0) pool = pool.filter((d) => d.level >= options.minLevel);
    if (options.excludeEquippedOthers) pool = pool.filter((d) => d.location === '' || d.location === ctx.meta.key);

    let forced: SlotPool['forced'] = null;
    if (options.keepCurrent) {
      const eq = pool.filter((d) => d.location === ctx.meta.key);
      if (eq.length > 0) {
        let bf: { disc: Disc; value: number } | null = null;
        for (const d of eq) {
          const v = scoreDisc(d, ctx, settings).total;
          if (!bf || v > bf.value) bf = { disc: d, value: v };
        }
        forced = bf;
      }
    }

    const bestBySet = new Map<string, { disc: Disc; value: number }>();
    for (const d of pool) {
      const v = scoreDisc(d, ctx, settings).total;
      const cur = bestBySet.get(d.setKey);
      if (!cur || v > cur.value) bestBySet.set(d.setKey, { disc: d, value: v });
    }
    let bestAny: SlotPool['bestAny'] = null;
    for (const b of bestBySet.values()) {
      if (!bestAny || b.value > bestAny.value) bestAny = b;
    }
    return { slot, bestBySet, bestAny, forced };
  });

  if (pools.some((p) => (!p.forced && p.bestBySet.size === 0))) {
    return { results: [], complete: true, evaluated: 0 };
  }

  const allSets = new Set<string>();
  for (const p of pools) for (const k of p.bestBySet.keys()) allSets.add(k);
  const fourOptions = options.fourSetFilter.length > 0 ? options.fourSetFilter.filter((s) => allSets.has(s)) : [...allSets];
  const twoPool = options.twoSetFilter.length > 0 ? options.twoSetFilter.filter((s) => allSets.has(s)) : [...allSets];

  // ---- 2. Smart-cap running tracker.
  const capKeys = Object.keys(ctx.weights.caps);
  const discCapAmounts = new Map<number, Record<string, number>>();
  for (const d of input.discs) {
    if (capKeys.length === 0) break;
    const m: Record<string, number> = {};
    for (const k of capKeys) {
      let amount = 0;
      if (d.mainStatKey === k) {
        amount += mainStatValue(k, d.rarity, settings.assumeMaxLevel ? maxLevel(d.rarity) : d.level);
      }
      for (const s of d.substats) {
        if (s.key === k) amount += subRollValue(k, d.rarity) * s.upgrades;
      }
      m[k] = amount;
    }
    discCapAmounts.set(d.uid, m);
  }

  // ---- 3. Evaluation of a concrete 6-disc selection.
  const results: OptimizerResult[] = [];
  const seenSigs = new Set<string>();
  let evaluated = 0;

  const evaluateCombo = (chosen: Disc[]) => {
    evaluated++;
    if (evaluated % 50000 === 0 && onProgress) onProgress(evaluated);
    const sig = chosen.map((d) => d.uid).sort((a, b) => a - b).join(',');
    if (seenSigs.has(sig)) return;

    const { pattern, score: setScore } = bestSetPattern(chosen, sv, settings);
    if (options.fourSetFilter.length > 0 && (pattern.four === null || !options.fourSetFilter.includes(pattern.four))) {
      return;
    }
    if (options.twoSetFilter.length > 0 && pattern.twos.some((t) => !options.twoSetFilter.includes(t))) {
      return;
    }

    // Capped disc scoring in canonical slot order.
    const running: Record<string, number> = {};
    for (const k of capKeys) running[k] = num(ctx.meta.stats60?.[k]);
    let discValue = 0;
    const parts: { disc: Disc; subValue: number; mainValue: number }[] = [];
    for (const d of chosen) {
      const s = scoreDisc(d, ctx, settings, capKeys.length > 0 ? running : undefined);
      discValue += s.total;
      parts.push({ disc: d, subValue: s.subValue, mainValue: s.mainValue });
      const added = discCapAmounts.get(d.uid);
      if (added) for (const k of capKeys) running[k] += added[k];
    }

    const total = discValue + setScore;
    if (results.length >= options.resultCount && total <= results[results.length - 1].totalScore) return;
    // Insert sorted; dedupe by sig.
    for (const r of results) {
      if ((r as OptimizerResult & { sig?: string }).sig === sig) return;
    }
    let changed = 0;
    for (const d of chosen) if (d.location !== ctx.meta.key) changed++;
    const res: OptimizerResult & { sig: string } = {
      totalScore: total,
      discValue,
      setValue: setScore,
      setPattern: pattern,
      discs: parts,
      stats: aggregateStats(chosen, ctx),
      changedFromCurrent: changed,
      sig,
    };
    results.push(res);
    results.sort((a, b) => b.totalScore - a.totalScore);
    if (results.length > options.resultCount) results.pop();
    seenSigs.add(sig);
  };

  // ---- 4. Template enumeration with slot-role assignment.
  const valueOf = (p: SlotPool, roleSet: string | null): { disc: Disc; value: number } | null => {
    if (p.forced) return p.forced;
    if (roleSet) return p.bestBySet.get(roleSet) ?? null;
    return p.bestAny;
  };

  // Recursively assign roles to slots for one template (quota-ordered set pieces,
  // remaining slots stay free). Try every placement of the quota pieces across slots.
  const runTemplate = (four: string | null, twos: string[]) => {
    const roles: (string | null)[] = new Array(6).fill(null);
    const quotas: string[] = [];
    if (four) quotas.push(four, four, four, four);
    for (const t of twos) quotas.push(t, t);

    const fill = (slotIdx: number, qi: number) => {
      if (slotIdx === 6) {
        if (qi !== quotas.length) return;
        const picks: Disc[] = [];
        for (let s = 0; s < 6; s++) {
          const pick = valueOf(pools[s], roles[s]);
          if (!pick) return;
          picks.push(pick.disc);
        }
        evaluateCombo(picks);
        return;
      }
      const pool = pools[slotIdx];
      const remainingSlots = 6 - slotIdx - 1;
      const remainingQuotas = quotas.length - qi;
      // Assign the next quota piece to this slot.
      if (qi < quotas.length && (pool.forced || pool.bestBySet.has(quotas[qi]))) {
        roles[slotIdx] = quotas[qi];
        fill(slotIdx + 1, qi + 1);
        roles[slotIdx] = null;
      }
      // Leave this slot free if the remaining quota still fits in the remaining slots.
      if (remainingQuotas <= remainingSlots) {
        roles[slotIdx] = null;
        fill(slotIdx + 1, qi);
      }
    };
    fill(0, 0);
  };

  // Templates:
  runTemplate(null, []); // fully free
  for (const f of fourOptions) {
    runTemplate(f, []);
    for (const t of twoPool) {
      if (t === f) continue;
      runTemplate(f, [t]);
    }
    // Two 2pc + one 4pc exceeds 6 slots — skip.
  }
  for (const t of twoPool) runTemplate(null, [t]);
  for (let i = 0; i < twoPool.length; i++) {
    for (let j = i + 1; j < twoPool.length; j++) {
      runTemplate(null, [twoPool[i], twoPool[j]]);
    }
  }
  for (let i = 0; i < twoPool.length; i++) {
    for (let j = i + 1; j < twoPool.length; j++) {
      for (let k = j + 1; k < twoPool.length; k++) {
        runTemplate(null, [twoPool[i], twoPool[j], twoPool[k]]);
      }
    }
  }

  return { results, complete: true, evaluated };
}
