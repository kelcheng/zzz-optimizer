import { useEffect, useMemo, useRef, useState } from 'react';
import { AGENT_METAS, useApp } from '../store';
import { useAgentContexts } from '../hooks/useBuilds';
import { SET_BY_KEY, SET_NAME_ORDER, STAT_NAMES } from '../lib/aliases';
import { SetFilterDropdown } from '../components/SetFilterDropdown';
import { scoreDisc } from '../lib/scoring';
import { formatStatValue, mainStatValue, subStatValue } from '../lib/statValues';
import { setIconUrl } from '../lib/setIcons';
import type { Disc } from '../types';

const ALL_SET_KEYS = new Set(SET_NAME_ORDER.map((s) => s.key));

const SORTED_AGENT_METAS = [...AGENT_METAS].sort((a, b) => a.name.localeCompare(b.name));

const AGENT_NAME_BY_KEY = new Map(AGENT_METAS.map((m) => [m.key, m.name]));

const PAGE_SIZE = 60;

/** Substat column order: flat HP/DEF/ATK, HP%/DEF%/ATK%, CRIT/CRIT DMG/Anomaly Prof, PEN. */
const SUBSTAT_COLUMNS = ['hp', 'def', 'atk', 'hp_', 'def_', 'atk_', 'crit_', 'crit_dmg_', 'anomProf', 'pen'] as const;

const SUB_COL_LABELS: Record<string, string> = {
  hp: 'HP',
  def: 'DEF',
  atk: 'ATK',
  hp_: 'HP%',
  def_: 'DEF%',
  atk_: 'ATK%',
  crit_: 'CRIT Rate',
  crit_dmg_: 'CRIT DMG',
  anomProf: 'Anom. Prof',
  pen: 'PEN',
};

type SortKey = 'set' | 'slot' | 'rank' | 'level' | 'main' | 'mainVal' | 'value' | `sub:${string}`;

const RARITY_RANK: Record<string, number> = { S: 3, A: 2, B: 1 };

function subOf(d: Disc, key: string): { upgrades: number; value: number } | undefined {
  const s = d.substats.find((x) => x.key === key);
  if (!s) return undefined;
  return { upgrades: s.upgrades, value: subStatValue(key, d.rarity, s.upgrades) };
}

export default function DisksPage() {
  const importData = useApp((s) => s.importData)!;
  const scoring = useApp((s) => s.scoring);
  const disksAgent = useApp((s) => s.disksAgent);
  const setDisksAgent = useApp((s) => s.setDisksAgent);
  const ctxs = useAgentContexts();

  const [slots, setSlots] = useState<Set<string>>(new Set());
  const [selectedSets, setSelectedSets] = useState<Set<string>>(new Set(ALL_SET_KEYS));
  const [rarityFilter, setRarityFilter] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('value');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(0);

  const barRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = barRef.current;
    if (!el) return;
    const sync = () => document.documentElement.style.setProperty('--toolbar-h', `${el.offsetHeight}px`);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => {
      ro.disconnect();
      document.documentElement.style.removeProperty('--toolbar-h');
    };
  }, []);

  const ctx = ctxs.get(disksAgent);
  const ownedAgentKeys = useMemo(
    () => new Set(importData.characters.map((c) => c.key).filter((k) => ctxs.has(k))),
    [importData, ctxs],
  );

  const clickSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir(sortDir === 'desc' ? 'asc' : 'desc');
    } else {
      setSortKey(key);
      setSortDir(key === 'set' || key === 'main' ? 'asc' : 'desc');
    }
    setPage(0);
  };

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
    const arr = [...list];
    const dir = sortDir === 'asc' ? 1 : -1;
    arr.sort((a, b) => {
      let r = 0;
      if (sortKey.startsWith('sub:')) {
        const key = sortKey.slice(4);
        const sa = subOf(a, key);
        const sb = subOf(b, key);
        r = (sa?.value ?? -1) - (sb?.value ?? -1);
        if (r === 0) r = (sa?.upgrades ?? -1) - (sb?.upgrades ?? -1);
      } else {
        switch (sortKey) {
          case 'set':
            r = (SET_BY_KEY[a.setKey]?.name ?? a.setKey).localeCompare(SET_BY_KEY[b.setKey]?.name ?? b.setKey);
            break;
          case 'slot':
            r = Number(a.slotKey) - Number(b.slotKey);
            break;
          case 'rank':
            r = (RARITY_RANK[a.rarity] ?? 0) - (RARITY_RANK[b.rarity] ?? 0);
            break;
          case 'level':
            r = a.level - b.level;
            break;
          case 'main':
            r = (STAT_NAMES[a.mainStatKey] ?? a.mainStatKey).localeCompare(STAT_NAMES[b.mainStatKey] ?? b.mainStatKey);
            break;
          case 'mainVal':
            r = mainStatValue(a.mainStatKey, a.rarity, a.level) - mainStatValue(b.mainStatKey, b.rarity, b.level);
            break;
          case 'value':
            r = (scoredAll.get(a.uid) ?? -1) - (scoredAll.get(b.uid) ?? -1);
            break;
        }
      }
      if (r === 0 && sortKey !== 'value') r = (scoredAll.get(a.uid) ?? -1) - (scoredAll.get(b.uid) ?? -1);
      return r * dir;
    });
    return arr;
  }, [importData, selectedSets, slots, rarityFilter, sortKey, sortDir, scoredAll]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pageSafe = Math.min(page, pageCount - 1);
  const pageDiscs = filtered.slice(pageSafe * PAGE_SIZE, pageSafe * PAGE_SIZE + PAGE_SIZE);

  /** Top 3 alternative agents per disc, excluding the currently selected agent. */
  const viability = useMemo(() => {
    const out = new Map<number, Array<{ key: string; name: string; v: number }>>();
    for (const d of pageDiscs) {
      const scores: Array<{ key: string; name: string; v: number }> = [];
      for (const meta of AGENT_METAS) {
        if (meta.key === disksAgent || !ownedAgentKeys.has(meta.key)) continue;
        const c = ctxs.get(meta.key);
        if (!c) continue;
        const v = scoreDisc(d, c, scoring).total;
        if (v > 0) scores.push({ key: meta.key, name: meta.name, v });
      }
      scores.sort((a, b) => b.v - a.v);
      out.set(d.uid, scores.slice(0, 3));
    }
    return out;
  }, [pageDiscs, disksAgent, ownedAgentKeys, ctxs, scoring]);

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
        <div className="toolbar filterbar" ref={barRef}>
          <label className="small">
            Agent:{' '}
            <select value={disksAgent} onChange={(e) => setDisksAgent(e.target.value)}>
              {SORTED_AGENT_METAS.map((m) => <option key={m.key} value={m.key}>{m.name}</option>)}
            </select>
          </label>
          <span className="small">Slot:</span>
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
          <span className="muted small">{filtered.length.toLocaleString()} disks</span>
        </div>

        <table className="disk-table">
          <thead>
            <tr>
              <SortHeader label="Set" col="set" sortKey={sortKey} sortDir={sortDir} onClick={clickSort} />
              <SortHeader label="Slot" col="slot" sortKey={sortKey} sortDir={sortDir} onClick={clickSort} />
              <SortHeader label="Rank" col="rank" sortKey={sortKey} sortDir={sortDir} onClick={clickSort} />
              <SortHeader label="Lvl" col="level" sortKey={sortKey} sortDir={sortDir} onClick={clickSort} />
              <SortHeader label="Main stat" col="main" sortKey={sortKey} sortDir={sortDir} onClick={clickSort} />
              <SortHeader label="Main value" col="mainVal" sortKey={sortKey} sortDir={sortDir} onClick={clickSort} />
              {SUBSTAT_COLUMNS.map((c) => (
                <SortHeader key={c} label={SUB_COL_LABELS[c]} col={`sub:${c}`} sortKey={sortKey} sortDir={sortDir} onClick={clickSort} />
              ))}
              <SortHeader label="Value" col="value" sortKey={sortKey} sortDir={sortDir} onClick={clickSort} />
              <th>Other Top 3</th>
              <th>Equipped</th>
            </tr>
          </thead>
          <tbody>
            {pageDiscs.map((d) => (
              <DiscTableRow
                key={d.uid}
                disc={d}
                value={scoredAll.get(d.uid)}
                viability={viability.get(d.uid) ?? []}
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

/** Vertical column of filled dots (0–5) marking substat enhancement stacks. */
function SubDots({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <span className="sub-dots" title={`+${n}`}>
      {Array.from({ length: Math.min(n, 5) }, (_, i) => <i key={i} />)}
    </span>
  );
}

function SetName({ setKey }: { setKey: string }) {
  const name = SET_BY_KEY[setKey]?.name ?? setKey;
  const icon = setIconUrl(setKey);
  return (
    <>
      {icon && <img src={icon} alt="" className="set-icon" />}
      {name}
    </>
  );
}

function DiscTableRow({
  disc,
  value,
  viability,
}: {
  disc: Disc;
  value: number | undefined;
  viability: Array<{ key: string; name: string; v: number }>;
}) {
  return (
    <tr>
      <td className="set-name"><SetName setKey={disc.setKey} /></td>
      <td>{disc.slotKey}</td>
      <td>{disc.rarity}</td>
      <td>+{disc.level}</td>
      <td>{STAT_NAMES[disc.mainStatKey] ?? disc.mainStatKey}</td>
      <td>
        <b>{formatStatValue(disc.mainStatKey, mainStatValue(disc.mainStatKey, disc.rarity, disc.level))}</b>
      </td>
      {SUBSTAT_COLUMNS.map((c) => {
        const s = subOf(disc, c);
        return (
          <td key={c} className="sub-cell">
            {s ? (
              <>
                <SubDots n={s.upgrades - 1} />
                {formatStatValue(c, s.value)}
              </>
            ) : (
              ''
            )}
          </td>
        );
      })}
      <td className="value">{value?.toFixed(1) ?? '—'}</td>
      <td className="small">
        {viability.map((v) => (
          <span key={v.key} className="pill" style={{ marginRight: 4 }}>
            {v.name} {v.v.toFixed(0)}
          </span>
        ))}
      </td>
      <td className="muted small">{disc.location ? AGENT_NAME_BY_KEY.get(disc.location) ?? disc.location : '—'}</td>
    </tr>
  );
}
