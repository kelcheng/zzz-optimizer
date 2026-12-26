import { describe, expect, it } from 'vitest';
import { parsePriority } from '../src/lib/weights';
import { buildAgentContext, buildSetViability, scoreDisc, bestSetPattern } from '../src/lib/scoring';
import { runOptimizer } from '../src/lib/optimizer';
import { DEFAULT_SCORING, type AgentMeta, type Disc, type OptimizerOptions, type ScoringSettings } from '../src/types';
import agentsData from '../src/data/agents.json';

const metas = agentsData as unknown as AgentMeta[];
const S: ScoringSettings = { ...DEFAULT_SCORING };

function disc(partial: Partial<Disc>): Disc {
  return {
    uid: Math.floor(Math.random() * 1e9),
    setKey: 'HormonePunk',
    slotKey: '1',
    level: 15,
    rarity: 'S',
    mainStatKey: 'hp',
    location: '',
    lock: false,
    trash: false,
    substats: [
      { key: 'crit_', upgrades: 1 },
      { key: 'atk_', upgrades: 1 },
      { key: '', upgrades: 0 },
      { key: '', upgrades: 0 },
    ],
    ...partial,
  };
}

describe('parsePriority', () => {
  it('assigns tiered weights with = / >= / >', () => {
    const { weights } = parsePriority('CRIT RATE = CRIT DMG >= ATK% > PEN', S);
    expect(weights['crit_']).toBe(100);
    expect(weights['crit_dmg_']).toBe(100);
    expect(weights['atk_']).toBeCloseTo(85);
    expect(weights['pen']).toBeCloseTo(59.5);
  });

  it('extracts smart caps from notes', () => {
    const { weights, caps } = parsePriority('CRIT RATE (Until 80%) >= CRIT DMG = ATK% > Anomaly Proficiency', S);
    expect(caps['crit_']).toEqual({ value: 80, isPercent: true });
    expect(weights['anomProf']).toBeCloseTo(59.5);
  });

  it('handles slashes, typos and flat aliases', () => {
    const { weights } = parsePriority("ATK%/Flat ATK (until 3000 ATK) > CRIT Rate = Crit DMG > Flat PEN", S);
    expect(weights['atk_']).toBe(100);
    expect(weights['atk']).toBe(100);
    expect(weights['pen']).toBeLessThan(100);
  });
});

describe('scoring', () => {
  const miyabi = metas.find((m) => m.key === 'Miyabi')!;
  const ctx = buildAgentContext(miyabi, S);

  it('rates a crit substat disc above a junk-substat disc', () => {
    const good = disc({
      slotKey: '4',
      mainStatKey: 'crit_dmg_',
      substats: [
        { key: 'crit_', upgrades: 5 },
        { key: 'crit_dmg_', upgrades: 4 },
        { key: 'atk_', upgrades: 2 },
        { key: 'pen', upgrades: 1 },
      ],
    });
    const bad = disc({
      slotKey: '4',
      mainStatKey: 'hp_',
      substats: [
        { key: 'hp', upgrades: 5 },
        { key: 'def', upgrades: 4 },
        { key: 'def_', upgrades: 2 },
        { key: 'hp_', upgrades: 1 },
      ],
    });
    const g = scoreDisc(good, ctx, S).total;
    const b = scoreDisc(bad, ctx, S).total;
    expect(g).toBeGreaterThan(b * 2);
  });

  it('smart caps reduce value once the crit cap is passed', () => {
    const running = { crit_: 79 };
    const withCap = scoreDisc(
      disc({ substats: [{ key: 'crit_', upgrades: 4 }, { key: '', upgrades: 0 }, { key: '', upgrades: 0 }, { key: '', upgrades: 0 }] }),
      ctx,
      S,
      running,
    ).subValue;
    const withoutCap = scoreDisc(
      disc({ substats: [{ key: 'crit_', upgrades: 4 }, { key: '', upgrades: 0 }, { key: '', upgrades: 0 }, { key: '', upgrades: 0 }] }),
      ctx,
      S,
    ).subValue;
    expect(withCap).toBeLessThan(withoutCap);
  });

  it('set viability follows the Prydwen list', () => {
    const sv = buildSetViability(miyabi);
    expect(sv.four('BranchBladeSong')).toBeCloseTo(1); // 100% best
    expect(sv.four('AstralVoice')).toBeLessThan(0.9); // not recommended as 4pc
    expect(sv.two('PolarMetal')).toBe(1); // recommended 2pc partner
  });
});

describe('optimizer', () => {
  it('finds a valid 6-disc build respecting set filters', () => {
    const miyabi = metas.find((m) => m.key === 'Miyabi')!;
    const ctx = buildAgentContext(miyabi, S);
    // Synthetic inventory: 20 discs per slot with varied sets.
    const sets = ['HormonePunk', 'WoodpeckerElectro', 'PolarMetal', 'AstralVoice', 'FangedMetal'];
    const discs: Disc[] = [];
    for (let slot = 1; slot <= 6; slot++) {
      for (let i = 0; i < 12; i++) {
        discs.push(
          disc({
            slotKey: String(slot) as Disc['slotKey'],
            setKey: sets[i % sets.length],
            uid: slot * 100 + i,
            mainStatKey: slot === 4 ? 'crit_' : slot === 5 ? 'atk_' : 'hp',
            substats: [
              { key: 'crit_', upgrades: (i % 4) + 1 },
              { key: 'crit_dmg_', upgrades: (i % 3) + 1 },
              { key: 'atk_', upgrades: (i % 2) + 1 },
              { key: 'pen', upgrades: 1 },
            ],
          }),
        );
      }
    }
    const options: OptimizerOptions = {
      agentKey: 'Miyabi',
      excludeTrash: true,
      includeLocked: true,
      keepCurrent: false,
      excludeEquippedOthers: false,
      fourSetFilter: ['WoodpeckerElectro'],
      twoSetFilter: [],
      minLevel: 0,
      candidatesPerSlot: 25,
      resultCount: 5,
    };
    const { results, complete } = runOptimizer({ discs, ctx, settings: S, options });
    expect(complete).toBe(true);
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].setPattern.four).toBe('WoodpeckerElectro');
    // Each slot used exactly once.
    const usedSlots = results[0].discs.map((d) => d.disc.slotKey);
    expect(new Set(usedSlots).size).toBe(6);
  });

  it('bestSetPattern prefers 4pc+2pc over broken sets', () => {
    const miyabi = metas.find((m) => m.key === 'Miyabi')!;
    const ctx = buildAgentContext(miyabi, S);
    const sv = buildSetViability(miyabi);
    const discs = [
      ...[1, 2, 3, 4].map((n) => disc({ setKey: 'WoodpeckerElectro', uid: n, slotKey: String(n) as Disc['slotKey'] })),
      disc({ setKey: 'PolarMetal', uid: 5, slotKey: '5' }),
      disc({ setKey: 'PolarMetal', uid: 6, slotKey: '6' }),
    ];
    const { pattern } = bestSetPattern(discs, sv, S);
    expect(pattern.four).toBe('WoodpeckerElectro');
    expect(pattern.twos).toContain('PolarMetal');
  });
});
