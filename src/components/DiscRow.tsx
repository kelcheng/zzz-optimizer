import type { AgentContext } from '../lib/scoring';
import { STAT_NAMES, SET_BY_KEY } from '../lib/aliases';
import { mainStatValue, subRollValue } from '../lib/statValues';
import type { Disc, ScoringSettings } from '../types';

export function DiscRow({
  disc,
  ctx,
  settings,
  score,
  showScore = true,
}: {
  disc: Disc;
  ctx: AgentContext;
  settings: ScoringSettings;
  score?: { subValue: number; mainValue: number; total: number };
  showScore?: boolean;
}) {
  const set = SET_BY_KEY[disc.setKey];
  const level = settings.assumeMaxLevel ? (disc.rarity === 'S' ? 15 : disc.rarity === 'A' ? 12 : 9) : disc.level;
  const mainVal = mainStatValue(disc.mainStatKey, disc.rarity, level);
  const subs = disc.substats
    .filter((s) => s.key)
    .sort(
      (a, b) =>
        (ctx.weights.sub[b.key] ?? 0) - (ctx.weights.sub[a.key] ?? 0) ||
        b.upgrades - a.upgrades,
    );
  return (
    <div className="disc-line">
      <span className="slot">#{disc.slotKey}</span>
      <span style={{ minWidth: 150 }}>
        {set?.name ?? disc.setKey}{' '}
        <span className="muted">
          {disc.rarity}+{disc.level}
          {settings.assumeMaxLevel && disc.level !== level ? ` (→+${level})` : ''}
        </span>
      </span>
      <span>
        {STAT_NAMES[disc.mainStatKey] ?? disc.mainStatKey}{' '}
        <b className="value-sub">
          {mainVal.toFixed(disc.mainStatKey.endsWith('_') ? 1 : 0)}
          {disc.mainStatKey.endsWith('_') ? '%' : ''}
        </b>
      </span>
      <span className="sub-chips" style={{ flex: 1 }}>
        {subs.map((s) => {
          const w = ctx.weights.sub[s.key] ?? 0;
          const cls = w >= 90 ? 'hot' : w > 0 ? 'warm' : 'cold';
          const val = subRollValue(s.key, disc.rarity) * s.upgrades;
          return (
            <span key={s.key} className={`chip ${cls}`}>
              {STAT_NAMES[s.key] ?? s.key} {val.toFixed(s.key.endsWith('_') ? 1 : 0)}
              {s.key.endsWith('_') ? '%' : ''} +{s.upgrades}
            </span>
          );
        })}
      </span>
      {showScore && score && (
        <span className="value" title={`substats ${score.subValue.toFixed(1)} + main ${score.mainValue.toFixed(1)}`}>
          {score.total.toFixed(1)}
        </span>
      )}
    </div>
  );
}
