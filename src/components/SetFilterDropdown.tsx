import { useEffect, useMemo, useRef, useState } from 'react';
import { setIconUrl } from '../lib/setIcons';

export interface SetFilterDropdownProps {
  sets: Array<{ key: string; name: string }>;
  selected: Set<string>;
  onChange: (next: Set<string>) => void;
}

/**
 * Multi-select dropdown for drive disk sets:
 *   [All sets ▾]  →  search bar / [Select All] [Select None] / checkbox list
 */
export function SetFilterDropdown({ sets, selected, onChange }: SetFilterDropdownProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? sets.filter((s) => s.name.toLowerCase().includes(q)) : sets;
  }, [sets, query]);

  const total = sets.length;
  const label =
    selected.size === total ? 'All sets' : selected.size === 0 ? 'No sets' : `${selected.size}/${total} sets`;

  return (
    <div className="dd" ref={rootRef}>
      <button className="btn small" onClick={() => setOpen(!open)}>
        {label} ▾
      </button>
      {open && (
        <div className="dd-panel">
          <input
            type="text"
            className="dd-search"
            placeholder="Search sets…"
            value={query}
            autoFocus
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="dd-actions">
            <button className="btn small" onClick={() => onChange(new Set(sets.map((s) => s.key)))}>
              Select All
            </button>
            <button className="btn small" onClick={() => onChange(new Set())}>
              Select None
            </button>
          </div>
          <div className="dd-list">
            {visible.map((s) => (
              <label key={s.key} className="dd-item">
                <input
                  type="checkbox"
                  checked={selected.has(s.key)}
                  onChange={() => {
                    const next = new Set(selected);
                    if (next.has(s.key)) next.delete(s.key);
                    else next.add(s.key);
                    onChange(next);
                  }}
                />
                {setIconUrl(s.key) && <img src={setIconUrl(s.key)} alt="" className="set-icon" />}
                {s.name}
              </label>
            ))}
            {visible.length === 0 && <div className="muted small" style={{ padding: '6px 8px' }}>No matches</div>}
          </div>
        </div>
      )}
    </div>
  );
}
