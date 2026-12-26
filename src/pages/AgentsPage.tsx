import { useMemo, useState } from 'react';
import { AGENT_METAS, useApp } from '../store';
import { useAgentContexts, computeCurrentBuild } from '../hooks/useBuilds';
import { ATTRIBUTE_COLORS, SPECIALTY_ICONS } from '../lib/aliases';
import type { AgentMeta } from '../types';

export default function AgentsPage() {
  const importData = useApp((s) => s.importData)!;
  const scoring = useApp((s) => s.scoring);
  const setRoute = useApp((s) => s.setRoute);
  const ctxs = useAgentContexts();
  const [sortBy, setSortBy] = useState<'value' | 'name' | 'level'>('value');
  const [showUnowned, setShowUnowned] = useState(false);

  const ownedKeys = useMemo(() => new Set(importData.characters.map((c) => c.key)), [importData]);
  const metaByKey = useMemo(() => new Map(AGENT_METAS.map((m) => [m.key, m])), []);

  const rows = useMemo(() => {
    const items = importData.characters.map((c) => {
      const meta: AgentMeta | null = metaByKey.get(c.key) ?? null;
      const ctx = meta ? ctxs.get(meta.key) : undefined;
      const build = ctx ? computeCurrentBuild(importData.discs, c.key, ctx, scoring) : null;
      return { char: c, meta, build };
    });
    if (showUnowned) {
      for (const meta of AGENT_METAS) {
        if (!ownedKeys.has(meta.key)) {
          const ctx = ctxs.get(meta.key)!;
          items.push({ char: { key: meta.key, level: 0 } as never, meta, build: null });
          void ctx;
        }
      }
    }
    items.sort((a, b) => {
      if (sortBy === 'name') return (a.meta?.name ?? a.char.key).localeCompare(b.meta?.name ?? b.char.key);
      if (sortBy === 'level') return b.char.level - a.char.level;
      return (b.build?.total ?? -1) - (a.build?.total ?? -1);
    });
    return items;
  }, [importData, ctxs, scoring, sortBy, showUnowned, ownedKeys, metaByKey]);

  return (
    <div>
      <h1>Agents</h1>
      <div className="toolbar">
        <label className="muted small">
          Sort{' '}
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)}>
            <option value="value">Build value</option>
            <option value="name">Name</option>
            <option value="level">Level</option>
          </select>
        </label>
        <label className="check small">
          <input type="checkbox" checked={showUnowned} onChange={(e) => setShowUnowned(e.target.checked)} />
          Show unowned agents
        </label>
        <span className="muted small">{rows.length} shown</span>
      </div>
      <div className="grid agents-grid">
        {rows.map(({ char, meta, build }) => {
          const attrColor = meta ? (ATTRIBUTE_COLORS[meta.attribute] ?? '#ccc') : '#888';
          return (
            <div
              key={char.key}
              className="card agent-card"
              style={{ opacity: meta ? 1 : 0.75 }}
              onClick={() => setRoute({ page: 'agent', key: char.key })}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <span className="name">{meta?.name ?? char.key}</span>
                <span className="muted small">Lv {char.level || '—'}</span>
              </div>
              <div style={{ margin: '2px 0 8px' }}>
                <span className="attr" style={{ color: attrColor }}>{meta?.attribute ?? '?'}</span>
                <span className="muted small"> · {SPECIALTY_ICONS[meta?.specialty ?? ''] ?? ''} {meta?.specialty ?? 'Unknown'}</span>
                {meta?.rarity && <span className="tag" style={{ marginLeft: 8 }}>{meta.rarity}</span>}
                {char.mindscape > 0 && <span className="tag" style={{ marginLeft: 6 }}>M{char.mindscape}</span>}
              </div>
              {build ? (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                    <span className="value">
                      {build.total.toFixed(1)} <span className="muted small">pts</span>
                    </span>
                    <span className="muted small">{build.slotsFilled}/6 disks</span>
                  </div>
                  <div className="bar" style={{ marginTop: 6 }}>
                    <div style={{ width: `${Math.min(100, (build.total / 650) * 100)}%` }} />
                  </div>
                  <div className="muted small" style={{ marginTop: 6 }}>
                    {build.setPattern.four
                      ? `${build.setPattern.four} 4pc`
                      : build.setPattern.twos.length > 0
                        ? build.setPattern.twos.join(' + ')
                        : 'no set bonus'}
                    {build.slotsFilled < 6 ? ` · +${6 - build.slotsFilled} missing` : ''}
                  </div>
                </>
              ) : (
                <div className="muted small">{meta ? 'Not owned — no disks equipped' : 'No guide data — import shows basic info only'}</div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
