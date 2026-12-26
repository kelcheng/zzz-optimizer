import { useMemo } from 'react';
import { AGENT_METAS, useApp } from '../store';
import { buildAgentContext, bestSetPattern, buildSetViability, type AgentContext } from '../lib/scoring';
import type { AgentMeta, Disc, ScoringSettings, SetPattern } from '../types';
import { scoreDisc } from '../lib/scoring';

export function useAgentContexts(): Map<string, AgentContext> {
  const scoring = useApp((s) => s.scoring);
  return useMemo(() => {
    const m = new Map<string, AgentContext>();
    for (const meta of AGENT_METAS) m.set(meta.key, buildAgentContext(meta, scoring));
    return m;
  }, [scoring]);
}

export interface CurrentBuild {
  discs: Disc[];
  subValue: number;
  mainValue: number;
  discValue: number;
  setValue: number;
  total: number;
  setPattern: SetPattern;
  slotsFilled: number;
}

export function computeCurrentBuild(
  discs: Disc[],
  agentKey: string,
  ctx: AgentContext,
  settings: ScoringSettings,
): CurrentBuild {
  const equipped = discs.filter((d) => d.location === agentKey);
  let subValue = 0;
  let mainValue = 0;
  for (const d of equipped) {
    const s = scoreDisc(d, ctx, settings);
    subValue += s.subValue;
    mainValue += s.mainValue;
  }
  const { pattern, score } = bestSetPattern(equipped, buildSetViability(ctx.meta), settings);
  return {
    discs: equipped,
    subValue,
    mainValue,
    discValue: subValue + mainValue,
    setValue: score,
    total: subValue + mainValue + score,
    setPattern: pattern,
    slotsFilled: equipped.length,
  };
}

export function ownedAgents(
  metas: AgentMeta[],
  characters: { key: string }[],
): { meta: AgentMeta | null; key: string }[] {
  return characters.map((c) => ({ meta: metas.find((m) => m.key === c.key) ?? null, key: c.key }));
}
