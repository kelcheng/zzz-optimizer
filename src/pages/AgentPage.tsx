import { useMemo, useState } from 'react';
import { AGENT_META_BY_KEY, useApp } from '../store';
import { useAgentContexts, computeCurrentBuild } from '../hooks/useBuilds';
import { ATTRIBUTE_COLORS, SPECIALTY_ICONS, SET_NAME_ORDER, SET_BY_KEY, STAT_NAMES } from '../lib/aliases';
import { aggregateStats, scoreDisc, targetsStatus, type AgentContext } from '../lib/scoring';
import { runOptimizerAsync, type OptimizerResponse } from '../worker/optimizerClient';
import { DiscRow } from '../components/DiscRow';
import type { OptimizerOptions, OptimizerResult, ScoringSettings } from '../types';

export default function AgentPage({ agentKey }: { agentKey: string }) {
  const importData = useApp((s) => s.importData)!;
  const scoring = useApp((s) => s.scoring);
  const setRoute = useApp((s) => s.setRoute);
  const applyBuild = useApp((s) => s.applyBuild);
  const ctxs = useAgentContexts();

  const meta = AGENT_META_BY_KEY[agentKey] ?? null;
  const char = importData.characters.find((c) => c.key === agentKey);
  const ctx = ctxs.get(agentKey);

  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [optResult, setOptResult] = useState<(OptimizerResponse & { agentKey: string }) | null>(null);
  const [expanded, setExpanded] = useState<number>(0);
  const [opts, setOpts] = useState<OptimizerOptions>({
    agentKey,
    excludeTrash: true,
    includeLocked: true,
    keepCurrent: false,
    excludeEquippedOthers: false,
    fourSetFilter: [],
    twoSetFilter: [],
    minLevel: 0,
    candidatesPerSlot: 25,
    resultCount: 10,
  });

  const current = useMemo(
    () => (ctx ? computeCurrentBuild(importData.discs, agentKey, ctx, scoring) : null),
    [importData, ctx, agentKey, scoring],
  );

  const slotBestBound = useMemo(() => {
    if (!ctx) return null;
    let total = 0;
    const chosen = [];
    for (const slot of ['1', '2', '3', '4', '5', '6']) {
      const pool = importData.discs.filter((d) => d.slotKey === slot);
      let bestV = -1;
      let bestD = null as (typeof pool)[number] | null;
      for (const d of pool) {
        const v = scoreDisc(d, ctx, scoring).total;
        if (v > bestV) {
          bestV = v;
          bestD = d;
        }
      }
      if (bestD) {
        total += bestV;
        chosen.push(bestD);
      }
    }
    return { total, chosen };
  }, [importData, ctx, scoring]);

  const statStatus = useMemo(() => {
    if (!meta || !ctx || !current) return [];
    const stats = aggregateStats(current.discs, ctx);
    return targetsStatus(meta, stats);
  }, [meta, ctx, current]);

  if (!meta || !ctx) {
    return (
      <div className="card">
        <h1>{agentKey}</h1>
        <p className="muted">
          No Prydwen build data for this agent key{char ? ' — it is in your import but not in our guide list.' : '.'}
        </p>
        <button className="btn" onClick={() => setRoute({ page: 'agents' })}>← Back to agents</button>
      </div>
    );
  }

  const runOpt = async () => {
    setRunning(true);
    setProgress(0);
    try {
      const res = await runOptimizerAsync(importData.discs, ctx, scoring, { ...opts, agentKey }, (p) =>
        setProgress(p),
      );
      setOptResult({ ...res, agentKey });
    } catch (e) {
      setOptResult({ results: [], complete: false, evaluated: 0, ms: 0, agentKey });
      console.error(e);
    }
    setRunning(false);
    setProgress(null);
  };

  const results = optResult && optResult.agentKey === agentKey ? optResult.results : [];
  const equipDiscs = current!.discs;
  const wengine = importData.wengines.find((w) => w.location === agentKey);

  return (
    <div>
      <div className="toolbar">
        <button className="btn" onClick={() => setRoute({ page: 'agents' })}>← Agents</button>
        <h1 style={{ margin: 0 }}>
          {meta.name}{' '}
          <span className="attr" style={{ color: ATTRIBUTE_COLORS[meta.attribute] ?? '#ccc', fontSize: 14 }}>
            {meta.attribute}
          </span>{' '}
          <span className="muted" style={{ fontSize: 13 }}>
            {SPECIALTY_ICONS[meta.specialty] ?? ''} {meta.specialty} · {meta.rarity} · {char ? `Lv ${char.level} · M${char.mindscape}` : 'not owned'}
          </span>
        </h1>
        <a href={meta.prydwenUrl} target="_blank" rel="noreferrer">Prydwen guide ↗</a>
      </div>

      <div className="two-col">
        <div>
          <div className="card">
            <h2 style={{ marginTop: 0 }}>Recommended drive disks <span className="muted small">(Prydwen)</span></h2>
            {meta.sets.map((s, i) => (
              <div key={i} style={{ marginBottom: 10 }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}>
                  <b>{SET_BY_KEY[s.set!]?.name ?? s.set}</b>
                  <span className="tag">4-PC</span>
                  {s.pct != null && <span className="value">{s.pct.toFixed(1)}%</span>}
                  {s.rank != null && s.pct == null && <span className="pill">#{s.rank}</span>}
                </div>
                <div className="muted small">{s.desc}</div>
                {s.twos.length > 0 && (
                  <div className="small" style={{ marginTop: 3 }}>
                    <span className="muted">2-PC partners: </span>
                    {s.twos.map((t) => (
                      <span key={t.set} className={`pill`} style={{ marginRight: 4, color: t.recommended ? 'var(--yellow)' : undefined }}>
                        {SET_BY_KEY[t.set]?.name ?? t.set}
                        {t.recommended ? ' ★' : ''}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="card">
            <h2 style={{ marginTop: 0 }}>Main stats & substat priority</h2>
            <table>
              <tbody>
                <tr><td className="muted">Disk 4</td><td>{meta.mainStats['4'] || '—'}</td></tr>
                <tr><td className="muted">Disk 5</td><td>{meta.mainStats['5'] || '—'}</td></tr>
                <tr><td className="muted">Disk 6</td><td>{meta.mainStats['6'] || '—'}</td></tr>
                <tr><td className="muted">Substats</td><td>{meta.substatPriority}</td></tr>
              </tbody>
            </table>
            <h3>Substat weights (computed)</h3>
            <SubWeightBar ctx={ctx} />
            {Object.keys(ctx.weights.caps).length > 0 && (
              <p className="small muted">
                Smart caps active: {Object.entries(ctx.weights.caps).map(([k, v]) => `${STAT_NAMES[k]} ≤ ${v}`).join(', ')} — rolls beyond the cap are worth 40%.
              </p>
            )}
          </div>

          {meta.sets.some((s) => s.desc) && (
            <div className="card">
              <h2 style={{ marginTop: 0 }}>Set notes</h2>
              {statStatus.length > 0 ? (
                <table>
                  <thead>
                    <tr><th>Endgame stat target</th><th>Prydwen</th><th>Your build now</th></tr>
                  </thead>
                  <tbody>
                    {statStatus.map((t, i) => (
                      <tr key={i}>
                        <td>{t.label}</td>
                        <td className="muted">{t.target}</td>
                        <td className={t.met ? 'pos' : 'neg'}>{formatStat(t.label, t.value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="muted small">No numeric endgame targets published for this agent.</p>
              )}
            </div>
          )}
        </div>

        <div>
          <div className="card">
            <h2 style={{ marginTop: 0 }}>Currently equipped</h2>
            {equipDiscs.length === 0 && <p className="muted small">Nothing equipped — run the optimizer below to find a build.</p>}
            {equipDiscs.map((d) => (
              <DiscRow key={d.uid} disc={d} ctx={ctx} settings={scoring} score={scoreDisc(d, ctx, scoring)} />
            ))}
            <div style={{ marginTop: 10 }}>
              <div className="kv"><span>Stat value (mains + subs)</span><b>{current!.discValue.toFixed(1)}</b></div>
              <div className="kv"><span>Set value</span><b>{current!.setValue.toFixed(1)}</b></div>
              <div className="kv" style={{ fontSize: 14 }}><span>Total</span><b>{current!.total.toFixed(1)}</b></div>
            </div>
            {slotBestBound && (
              <p className="muted small">
                Slot-best ceiling (ignoring set coherence): <b>{slotBestBound.total.toFixed(1)}</b>
                {current && current.total > 0 ? ` — current build is at ${((current.total / slotBestBound.total) * 100).toFixed(0)}%` : ''}
              </p>
            )}
            {wengine && <p className="small muted">W-engine equipped: {wengine.key} (Lv {wengine.level}, P{wengine.phase})</p>}
          </div>

          <div className="card">
            <h2 style={{ marginTop: 0 }}>Optimize</h2>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              <label className="check small"><input type="checkbox" checked={opts.excludeTrash} onChange={(e) => setOpts({ ...opts, excludeTrash: e.target.checked })} /> exclude 🗑 trash</label>
              <label className="check small"><input type="checkbox" checked={opts.includeLocked} onChange={(e) => setOpts({ ...opts, includeLocked: e.target.checked })} /> allow 🔒 locked</label>
              <label className="check small"><input type="checkbox" checked={opts.keepCurrent} onChange={(e) => setOpts({ ...opts, keepCurrent: e.target.checked })} /> keep current</label>
              <label className="check small"><input type="checkbox" checked={opts.excludeEquippedOthers} onChange={(e) => setOpts({ ...opts, excludeEquippedOthers: e.target.checked })} /> exclude others' equipped</label>
            </div>
            <div className="toolbar" style={{ marginTop: 8 }}>
              <label className="small">
                4-PC set{' '}
                <select
                  value={opts.fourSetFilter[0] ?? ''}
                  onChange={(e) => setOpts({ ...opts, fourSetFilter: e.target.value ? [e.target.value] : [] })}
                >
                  <option value="">any</option>
                  {SET_NAME_ORDER.map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}
                </select>
              </label>
              <label className="small">
                min level{' '}
                <select value={opts.minLevel} onChange={(e) => setOpts({ ...opts, minLevel: Number(e.target.value) })}>
                  {[0, 3, 6, 9, 12, 15].map((l) => <option key={l} value={l}>{l}</option>)}
                </select>
              </label>
              <button className="btn primary" disabled={running} onClick={runOpt}>
                {running ? `Searching… ${progress ? progress.toLocaleString() : ''}` : 'Run optimizer'}
              </button>
            </div>
            {optResult && optResult.agentKey === agentKey && results.length > 0 && (
              <div className="small muted">
                {optResult.evaluated.toLocaleString()} builds evaluated in {optResult.ms} ms
                {!optResult.complete && <span className="neg"> — search hit the node limit; results may be incomplete</span>}
              </div>
            )}
            {results.length > 0 ? (
              <table style={{ marginTop: 10 }}>
                <thead>
                  <tr><th>#</th><th>Total</th><th>Disks</th><th>Set</th><th>Swaps</th><th></th></tr>
                </thead>
                <tbody>
                  {results.map((r, i) => (
                    <ResultRow
                      key={i}
                      rank={i + 1}
                      result={r}
                      ctx={ctx}
                      scoring={scoring}
                      expanded={expanded === i}
                      onToggle={() => setExpanded(expanded === i ? -1 : i)}
                      onApply={() => {
                        applyBuild(agentKey, r);
                      }}
                      currentUids={new Set(equipDiscs.map((d) => d.uid))}
                    />
                  ))}
                </tbody>
              </table>
            ) : optResult && optResult.agentKey === agentKey && !running ? (
              <p className="muted small">No results — every pattern was filtered out.</p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function SubWeightBar({ ctx }: { ctx: AgentContext }) {
  const entries = Object.entries(ctx.weights.sub).sort((a, b) => b[1] - a[1]);
  if (entries.length === 0) return <p className="muted small">No substat priority available.</p>;
  const max = entries[0][1] || 1;
  return (
    <div>
      {entries.map(([k, w]) => (
        <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
          <span style={{ width: 120 }} className="small">{STAT_NAMES[k] ?? k}</span>
          <div className="bar" style={{ flex: 1 }}>
            <div style={{ width: `${(w / max) * 100}%` }} />
          </div>
          <b className="value" style={{ width: 44, textAlign: 'right' }}>{w.toFixed(0)}</b>
        </div>
      ))}
    </div>
  );
}

function formatStat(label: string, value: number): string {
  const keyMap: Record<string, string> = {
    ATK: 'atk', HP: 'hp', DEF: 'def', IMPACT: 'impact_', 'Energy Regen': 'enerRegen_',
  };
  const k = keyMap[label] ?? label;
  if (label.startsWith('CRIT') || label === 'PEN RATIO' || k.endsWith('_')) return value.toFixed(1) + '%';
  return value.toFixed(0);
}

function ResultRow({
  rank,
  result,
  ctx,
  scoring,
  expanded,
  onToggle,
  onApply,
  currentUids,
}: {
  rank: number;
  result: OptimizerResult;
  ctx: AgentContext;
  scoring: ScoringSettings;
  expanded: boolean;
  onToggle: () => void;
  onApply: () => void;
  currentUids: Set<number>;
}) {
  const pat = result.setPattern;
  return (
    <>
      <tr style={{ cursor: 'pointer' }} onClick={onToggle}>
        <td>{expanded ? '▾' : '▸'} {rank}</td>
        <td className="value">{result.totalScore.toFixed(1)}</td>
        <td>{result.discValue.toFixed(1)}</td>
        <td className="small">
          {pat.four ? `${SET_BY_KEY[pat.four]?.name ?? pat.four} 4` : ''}
          {pat.twos.map((t) => SET_BY_KEY[t]?.name ?? t).join(' + ')}
        </td>
        <td className={result.changedFromCurrent === 0 ? 'pos' : ''}>{result.changedFromCurrent}</td>
        <td>
          <button
            className="btn small"
            onClick={(e) => {
              e.stopPropagation();
              onApply();
            }}
          >
            Equip
          </button>
        </td>
      </tr>
      {expanded && (
        <tr className="result-row">
          <td colSpan={6}>
            {result.discs.map((bd) => (
              <div key={bd.disc.uid} style={{ display: 'flex', alignItems: 'center' }}>
                <span style={{ width: 60 }} className={currentUids.has(bd.disc.uid) ? 'pos small' : 'small muted'}>
                  {currentUids.has(bd.disc.uid) ? 'keeps' : 'swap-in'}
                </span>
                <div style={{ flex: 1 }}>
                  <DiscRow disc={bd.disc} ctx={ctx} settings={scoring} score={{ ...bd, total: bd.subValue + bd.mainValue }} />
                </div>
              </div>
            ))}
            <div className="small muted" style={{ marginTop: 6 }}>
              Est. panel: {Object.entries(result.stats)
                .filter(([k]) => ['atk_', 'hp_', 'def_', 'crit_', 'crit_dmg_', 'pen_', 'anomProf'].includes(k))
                .map(([k, v]) => `${STAT_NAMES[k]} ${(v).toFixed(1)}${k.endsWith('_') ? '%' : ''}`)
                .join(' · ')}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
