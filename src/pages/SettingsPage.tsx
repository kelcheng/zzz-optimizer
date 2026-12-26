import { useApp } from '../store';
import { DEFAULT_SCORING } from '../types';
import type { ScoringSettings } from '../types';

const FIELDS: Array<{ key: keyof ScoringSettings; label: string; hint: string; step?: number }> = [
  {
    key: 'baseWeight',
    label: 'Top substat weight',
    hint: 'Weight of the highest-priority substat group (scale reference).',
    step: 5,
  },
  {
    key: 'geMultiplier',
    label: '">=" multiplier',
    hint: 'A group linked by ">=" keeps this share of the previous weight (soft drop).',
    step: 0.05,
  },
  {
    key: 'gtMultiplier',
    label: '">" multiplier',
    hint: 'A group linked by ">" keeps this share of the previous weight (hard drop).',
    step: 0.05,
  },
  {
    key: 'enemyDef',
    label: 'Enemy DEF reference',
    hint: 'Flat PEN is valued as % of this enemy DEF when converting to effective %.',
    step: 50,
  },
  {
    key: 'anomProfRef',
    label: 'Anomaly Proficiency reference',
    hint: 'Flat Anomaly Proficiency is valued as % of this reference total.',
    step: 10,
  },
  {
    key: 'set4Points',
    label: '4-PC set value (points)',
    hint: 'A perfect (100%) 4-piece set option contributes this many points to a build.',
    step: 5,
  },
  {
    key: 'set2Points',
    label: '2-PC set value (points)',
    hint: 'A recommended 2-piece option contributes this many points.',
    step: 5,
  },
];

export default function SettingsPage() {
  const scoring = useApp((s) => s.scoring);
  const setScoring = useApp((s) => s.setScoring);

  return (
    <div>
      <h1>Scoring settings</h1>
      <div className="card">
        <p className="muted small">
          Every disk is converted to a self-calculated <b>value</b>: each substat roll contributes{' '}
          <code>rolls × roll-value × weight</code>, where weights come from the agent's Prydwen priority string
          (groups after <code>&gt;=</code> or <code>&gt;</code> drop by the multipliers below, <code>=</code> keeps
          the same weight). Flat stats (ATK/HP/DEF/PEN/AP) are first converted to an effective % so they can be
          compared with % stats. Main stats are weighted from the agent's Disk&nbsp;4/5/6 priority. Build score adds{' '}
          set-viability points from the agent's Prydwen set list (percentage scores when available, otherwise rank).
        </p>
        <table>
          <tbody>
            {FIELDS.map((f) => (
              <tr key={f.key}>
                <td style={{ width: 220 }}><b>{f.label}</b></td>
                <td className="muted small">{f.hint}</td>
                <td style={{ width: 110 }}>
                  <input
                    type="number"
                    step={f.step ?? 1}
                    value={scoring[f.key] as number}
                    onChange={(e) => setScoring({ [f.key]: Number(e.target.value) } as Partial<ScoringSettings>)}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div style={{ display: 'flex', gap: 20, marginTop: 12 }}>
          <label className="check small">
            <input
              type="checkbox"
              checked={scoring.smartCaps}
              onChange={(e) => setScoring({ smartCaps: e.target.checked })}
            />
            Smart caps — once a capped stat (e.g. CRIT Rate "Until 80%") is exceeded, further rolls of it count for 40%
          </label>
          <label className="check small">
            <input
              type="checkbox"
              checked={scoring.assumeMaxLevel}
              onChange={(e) => setScoring({ assumeMaxLevel: e.target.checked })}
            />
            Potential scoring — value every disk as if fully enhanced (+15/+12/+9)
          </label>
        </div>
        <button className="btn" style={{ marginTop: 12 }} onClick={() => setScoring({ ...DEFAULT_SCORING })}>
          Reset to defaults
        </button>
      </div>
    </div>
  );
}
