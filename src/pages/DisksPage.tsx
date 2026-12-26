import { useMemo, useState } from 'react';
import { AGENT_METAS, useApp } from '../store';
import { useAgentContexts } from '../hooks/useBuilds';
import { SET_BY_KEY, STAT_NAMES } from '../lib/aliases';
import { scoreDisc } from '../lib/scoring';
import type { Disc } from '../types';

const PAGE_SIZE = 60;

export default function DisksPage() {
  const importData = useApp((s) => s.importData)!;
  const scoring = useApp((s) => s.scoring);
  const disksAgent = useApp((s) => s.disksAgent);
  const setDisksAgent = useApp((s) => s.setDisksAgent);
  const toggleTrash = useApp((s) => s.toggleTrash);
  const toggleLock = useApp((s) => s.toggleLock);
  const ctxs = useAgentContexts();

  const [search, setSearch] = useState('');
  const [slots, setSlots] = useState<Set<string>>(new Set());
  const [setFilter, setSetFilter] = useState('');
  const [rarityFilter, setRarityFilter] = useState('');
  const [hideTrash, setHideTrash] = useState(false);
  const [hideLocked, setHideLocked] = useState(false);
  const [onlyBag, setOnlyBag] = useState(false);
  const [sortBy, setSortBy] = useState<'value' | 'level' | 'set'>('value');
  const [page, setPage] = useState(0);

  const ctx = ctxs.get(disksAgent);
  const ownedAgentKeys = useMemo(
    () => new Set(importData.characters.map((c) => c.key).filter((k) => ctxs.has(k))),
    [importData, ctxs],
  );

  const scoredAll = useMemo(() => {
    if (!ctx) return new Map<number, number>();
    const m = new Map<number, number>();
    for (const d of importData.discs) m.set(d.uid, scoreDisc(d, ctx, scoring).total);
    return m;
  }, [importData, ctx, scoring]);

  const filtered = useMemo(() => {
    let list = importData.discs;
    if (setFilter) list = list.filter((d) => d.setKey === setFilter);
    if (slots.size > 0) list = list.filter((d) => slots.has(d.slotKey));
    if (rarityFilter) list = list.filter((d) => d.rarity === rarityFilter);
    if (hideTrash) list = list.filter((d) => !d.trash);
    if (hideLocked) list = list.filter((d) => !d.lock);
    if (onlyBag) list = list.filter((d) => d.location === '');
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((d) =>
        (SET_BY_KEY[d.setKey]?.name ?? d.setKey).toLowerCase().includes(q) ||
        (STAT_NAMES[d.mainStatKey] ?? d.mainStatKey).toLowerCase().includes(q) ||
        String(d.uid) === q,
      );
    }
    const arr = [...list];
    arr.sort((a, b) => {
      if (sortBy === 'level') return b.level - a.level || (scoredAll.get(b.uid) ?? 0) - (scoredAll.get(a.uid) ?? 0);
      if (sortBy === 'set') return a.setKey.localeCompare(b.setKey) || (scoredAll.get(b.uid) ?? 0) - (scoredAll.get(a.uid) ?? 0);
      return (scoredAll.get(b.uid) ?? 0) - (scoredAll.get(a.uid) ?? 0);
    });
    return arr;
  }, [importData, setFilter, slots, rarityFilter, hideTrash, hideLocked, onlyBag, search, sortBy, scoredAll]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageSafe = Math.min(page, pageCount - 1);
  const pageDiscs = filtered.slice(pageSafe * PAGE_SIZE, pageSafe * PAGE_SIZE + PAGE_SIZE);

  const viability = useMemo(() => {
    const out = new Map<number, Array<{ key: string; name: string; v: number }>>();
    for (const d of pageDiscs) {
      const scores: Array<{ key: string; name: string; v: number }> = [];
      for (const meta of AGENT_METAS) {
        if (!ownedAgentKeys.has(meta.key)) continue;
        const c = ctxs.get(meta.key);
        if (!c) continue;
        const v = scoreDisc(d, c, scoring).total;
        if (v > 0) scores.push({ key: meta.key, name: meta.name, v });
      }
      scores.sort((a, b) => b.v - a.v);
      out.set(d.uid, scores.slice(0, 3));
    }
    return out;
  }, [pageDiscs, ownedAgentKeys, ctxs, scoring]);

  const toggleSlot = (s: string) => {
    const next = new Set(slots);
    if (next.has(s)) next.delete(s);
    else next.add(s);
    setSlots(next);
    setPage(0);
  };

  return (
    <div>
      <h1>Drive disks</h1>
      <div className="card">
        <div className="toolbar">
          <label className="small">
            Score for{' '}
            <select value={disksAgent} onChange={(e) => setDisksAgent(e.target.value)}>
              {AGENT_METAS.map((m) => <option key={m.key} value={m.key}>{m.name}</option>)}
            </select>
          </label>
          <input
            type="text"
            placeholder="Search set / main stat / uid"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(0); }}
            style={{ width: 200 }}
          />
          {['1', '2', '3', '4', '5', '6'].map((s) => (
            <button
              key={s}
              className={'btn small' + (slots.has(s) ? ' primary' : '')}
              onClick={() => toggleSlot(s)}
            >
              {s}
            </button>
          ))}
          <select value={setFilter} onChange={(e) => { setSetFilter(e.target.value); setPage(0); }}>
            <option value="">All sets</option>
            {Object.values(SET_BY_KEY).sort((a, b) => a.name.localeCompare(b.name)).map((s) => (
              <option key={s.key} value={s.key}>{s.name}</option>
            ))}
          </select>
          <select value={rarityFilter} onChange={(e) => setRarityFilter(e.target.value)}>
            <option value="">Any rank</option>
            <option>S</option><option>A</option><option>B</option>
          </select>
          <label className="check small"><input type="checkbox" checked={hideTrash} onChange={(e) => setHideTrash(e.target.checked)} /> hide 🗑</label>
          <label className="check small"><input type="checkbox" checked={hideLocked} onChange={(e) => setHideLocked(e.target.checked)} /> hide 🔒</label>
          <label className="check small"><input type="checkbox" checked={onlyBag} onChange={(e) => setOnlyBag(e.target.checked)} /> bag only</label>
          <label className="small">
            sort{' '}
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)}>
              <option value="value">value</option>
              <option value="level">level</option>
              <option value="set">set</option>
            </select>
          </label>
          <span className="muted small">{filtered.length.toLocaleString()} disks</span>
        </div>

        <table>
          <thead>
            <tr>
              <th></th>
              <th>Set</th>
              <th>Slot</th>
              <th>Rank/Lvl</th>
              <th>Main stat</th>
              <th>Substats</th>
              <th title={`Value for ${ctx?.meta.name ?? ''}`}>Value</th>
              <th>Best fits (all agents)</th>
              <th>On</th>
            </tr>
          </thead>
          <tbody>
            {pageDiscs.map((d) => (
              <DiscTableRow
                key={d.uid}
                disc={d}
                value={scoredAll.get(d.uid)}
                viability={viability.get(d.uid) ?? []}
                onTrash={() => toggleTrash(d.uid)}
                onLock={() => toggleLock(d.uid)}
              />
            ))}
          </tbody>
        </table>
        <div className="pager">
          <button className="btn small" disabled={pageSafe === 0} onClick={() => setPage(pageSafe - 1)}>←</button>
          <span className="small muted">page {pageSafe + 1} / {pageCount}</span>
          <button className="btn small" disabled={pageSafe >= pageCount - 1} onClick={() => setPage(pageSafe + 1)}>→</button>
        </div>
      </div>
    </div>
  );
}

function DiscTableRow({
  disc,
  value,
  viability,
  onTrash,
  onLock,
}: {
  disc: Disc;
  value: number | undefined;
  viability: Array<{ key: string; name: string; v: number }>;
  onTrash: () => void;
  onLock: () => void;
}) {
  return (
    <tr style={{ opacity: disc.trash ? 0.45 : 1 }}>
      <td style={{ whiteSpace: 'nowrap' }}>
        <button className="btn small" title={disc.lock ? 'Unlock' : 'Lock'} onClick={onLock}>
          {disc.lock ? '🔒' : '🔓'}
        </button>{' '}
        <button className="btn small" title={disc.trash ? 'Restore' : 'Mark trash'} onClick={onTrash}>
          {disc.trash ? '↩️' : '🗑'}
        </button>
      </td>
      <td>{SET_BY_KEY[disc.setKey]?.name ?? disc.setKey}</td>
      <td>{disc.slotKey}</td>
      <td>{disc.rarity}+{disc.level}</td>
      <td>{STAT_NAMES[disc.mainStatKey] ?? disc.mainStatKey}</td>
      <td>
        <span className="sub-chips">
          {disc.substats.filter((s) => s.key).map((s) => (
            <span key={s.key} className="chip">
              {STAT_NAMES[s.key] ?? s.key}{s.upgrades > 0 ? ` +${s.upgrades}` : ''}
            </span>
          ))}
        </span>
      </td>
      <td className="value">{value?.toFixed(1) ?? '—'}</td>
      <td className="small">
        {viability.map((v, i) => (
          <span key={v.key} className="pill" style={{ marginRight: 4, color: i === 0 ? 'var(--yellow)' : undefined }}>
            {v.name} {v.v.toFixed(0)}
          </span>
        ))}
      </td>
      <td className="muted small">{disc.location || '—'}</td>
    </tr>
  );
}
