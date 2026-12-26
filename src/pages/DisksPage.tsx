import { useMemo, useState } from 'react';
import { AGENT_METAS, useApp } from '../store';
import { useAgentContexts } from '../hooks/useBuilds';
import { SET_BY_KEY, SET_NAME_ORDER, STAT_NAMES } from '../lib/aliases';
import { SetFilterDropdown } from '../components/SetFilterDropdown';
import { scoreDisc } from '../lib/scoring';
import { formatStatValue, mainStatValue, subStatValue } from '../lib/statValues';
import type { Disc } from '../types';

const ALL_SET_KEYS = new Set(SET_NAME_ORDER.map((s) => s.key));

const SORTED_AGENT_METAS = [...AGENT_METAS].sort((a, b) => a.name.localeCompare(b.name));

const PAGE_SIZE = 60;

type SortKey = 'set' | 'slot' | 'rank' | 'level' | 'main' | 'mainVal' | 'value';

const RARITY_RANK: Record<string, number> = { S: 3, A: 2, B: 1 };

function rankScore(d: Disc): number {
  return RARITY_RANK[d.rarity] ?? 0;
}

export default function DisksPage() {
  const importData = useApp((s) => s.importData)!;
  const scoring = useApp((s) => s.scoring);
  const disksAgent = useApp((s) => s.disksAgent);
  const setDisksAgent = useApp((s) => s.setDisksAgent);
  const toggleTrash = useApp((s) => s.toggleTrash);
  const toggleLock = useApp((s) => s.toggleLock);
  const ctxs = useAgentContexts();

  const [slots, setSlots] = useState<Set<string>>(new Set());
  const [selectedSets, setSelectedSets] = useState<Set<string>>(new Set(ALL_SET_KEYS));
  const [rarityFilter, setRarityFilter] = useState('');
  const [hideTrash, setHideTrash] = useState(false);
  const [hideLocked, setHideLocked] = useState(false);
  const [onlyBag, setOnlyBag] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('value');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(0);

  const clickSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir(sortDir === 'desc' ? 'asc' : 'desc');
    } else {
      setSortKey(key);
      setSortDir(key === 'set' || key === 'main' ? 'asc' : 'desc');
    }
    setPage(0);
  };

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
    if (selectedSets.size < ALL_SET_KEYS.size) list = list.filter((d) => selectedSets.has(d.setKey));
    if (slots.size > 0) list = list.filter((d) => slots.has(d.slotKey));
    if (rarityFilter) list = list.filter((d) => d.rarity === rarityFilter);
    if (hideTrash) list = list.filter((d) => !d.trash);
    if (hideLocked) list = list.filter((d) => !d.lock);
    if (onlyBag) list = list.filter((d) => d.location === '');
    const arr = [...list];
    const dir = sortDir === 'asc' ? 1 : -1;
    arr.sort((a, b) => {
      let r = 0;
      switch (sortKey) {
        case 'set':
          r = (SET_BY_KEY[a.setKey]?.name ?? a.setKey).localeCompare(SET_BY_KEY[b.setKey]?.name ?? b.setKey);
          break;
        case 'slot':
          r = Number(a.slotKey) - Number(b.slotKey);
          break;
        case 'rank':
          r = rankScore(a) - rankScore(b);
          break;
        case 'level':
          r = a.level - b.level;
          break;
        case 'main':
          r = (STAT_NAMES[a.mainStatKey] ?? a.mainStatKey).localeCompare(STAT_NAMES[b.mainStatKey] ?? b.mainStatKey);
          break;
        case 'mainVal':
          r =
            mainStatValue(a.mainStatKey, a.rarity, a.level) - mainStatValue(b.mainStatKey, b.rarity, b.level);
          break;
        case 'value':
          r = (scoredAll.get(a.uid) ?? -1) - (scoredAll.get(b.uid) ?? -1);
          break;
      }
      if (r === 0 && sortKey !== 'value') r = (scoredAll.get(a.uid) ?? -1) - (scoredAll.get(b.uid) ?? -1);
      return r * dir;
    });
    return arr;
  }, [importData, selectedSets, slots, rarityFilter, hideTrash, hideLocked, onlyBag, sortKey, sortDir, scoredAll]);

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
            Agent:{' '}
            <select value={disksAgent} onChange={(e) => setDisksAgent(e.target.value)}>
              {SORTED_AGENT_METAS.map((m) => <option key={m.key} value={m.key}>{m.name}</option>)}
            </select>
          </label>
          <span className="muted small">Slot</span>
          {['1', '2', '3', '4', '5', '6'].map((s) => (
            <button
              key={s}
              className={'btn small' + (slots.has(s) ? ' primary' : '')}
              onClick={() => toggleSlot(s)}
            >
              {s}
            </button>
          ))}
          <SetFilterDropdown
            sets={SET_NAME_ORDER}
            selected={selectedSets}
            onChange={(next) => {
              setSelectedSets(next);
              setPage(0);
            }}
          />
          <select value={rarityFilter} onChange={(e) => setRarityFilter(e.target.value)}>
            <option value="">Any rank</option>
            <option>S</option><option>A</option><option>B</option>
          </select>
          <label className="check small"><input type="checkbox" checked={hideTrash} onChange={(e) => setHideTrash(e.target.checked)} /> hide 🗑</label>
          <label className="check small"><input type="checkbox" checked={hideLocked} onChange={(e) => setHideLocked(e.target.checked)} /> hide 🔒</label>
          <label className="check small"><input type="checkbox" checked={onlyBag} onChange={(e) => setOnlyBag(e.target.checked)} /> bag only</label>
          <span className="muted small">{filtered.length.toLocaleString()} disks</span>
        </div>

        <table>
          <thead>
            <tr>
              <th></th>
              <SortHeader label="Set" col="set" sortKey={sortKey} sortDir={sortDir} onClick={clickSort} />
              <SortHeader label="Slot" col="slot" sortKey={sortKey} sortDir={sortDir} onClick={clickSort} />
              <SortHeader label="Rank" col="rank" sortKey={sortKey} sortDir={sortDir} onClick={clickSort} />
              <SortHeader label="Lvl" col="level" sortKey={sortKey} sortDir={sortDir} onClick={clickSort} />
              <SortHeader label="Main stat" col="main" sortKey={sortKey} sortDir={sortDir} onClick={clickSort} />
              <SortHeader label="Main value" col="mainVal" sortKey={sortKey} sortDir={sortDir} onClick={clickSort} />
              <th>Substats</th>
              <SortHeader label={`Value${ctx ? ` (${ctx.meta.name})` : ''}`} col="value" sortKey={sortKey} sortDir={sortDir} onClick={clickSort} />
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

function SortHeader({
  label,
  col,
  sortKey,
  sortDir,
  onClick,
}: {
  label: string;
  col: SortKey;
  sortKey: SortKey;
  sortDir: 'asc' | 'desc';
  onClick: (key: SortKey) => void;
}) {
  const active = sortKey === col;
  return (
    <th
      className={'sortable' + (active ? ' active' : '')}
      onClick={() => onClick(col)}
      title="Click to sort"
    >
      {label}{' '}
      <span className="sort-arrow">{active ? (sortDir === 'desc' ? '▼' : '▲') : ''}</span>
    </th>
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
      <td>{disc.rarity}</td>
      <td>+{disc.level}</td>
      <td>{STAT_NAMES[disc.mainStatKey] ?? disc.mainStatKey}</td>
      <td>
        <b>{formatStatValue(disc.mainStatKey, mainStatValue(disc.mainStatKey, disc.rarity, disc.level))}</b>
      </td>
      <td>
        <span className="sub-chips">
          {disc.substats.filter((s) => s.key).map((s) => (
            <span key={s.key} className="chip">
              {STAT_NAMES[s.key] ?? s.key} +{s.upgrades}: {formatStatValue(s.key, subStatValue(s.key, disc.rarity, s.upgrades))}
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
