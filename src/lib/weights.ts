import type { ScoringSettings } from '../types';

// Longest-first token patterns (lowercase). Grouped by captured key.
const TOKEN_PATTERNS: Array<[string, string]> = [
  ['pen ratio %', 'pen_'],
  ['pen ratio', 'pen_'],
  ['crit rate %', 'crit_'],
  ['crit rate', 'crit_'],
  ['crit dmg %', 'crit_dmg_'],
  ['crit dmg', 'crit_dmg_'],
  ['crit damage', 'crit_dmg_'],
  ['anomaly proficiency', 'anomProf'],
  ['anomaly profiency', 'anomProf'],
  ['anomaly prof', 'anomProf'],
  ['anomaly mastery', 'anomMas_'],
  ['physical dmg %', 'physical_dmg_'],
  ['physical dmg', 'physical_dmg_'],
  ['electric dmg %', 'electric_dmg_'],
  ['electric dmg', 'electric_dmg_'],
  ['fire dmg %', 'fire_dmg_'],
  ['fire dmg', 'fire_dmg_'],
  ['ice dmg %', 'ice_dmg_'],
  ['ice dmg', 'ice_dmg_'],
  ['ether dmg %', 'ether_dmg_'],
  ['ether dmg', 'ether_dmg_'],
  ['wind dmg %', 'wind_dmg_'],
  ['wind dmg', 'wind_dmg_'],
  ['energy regen', 'enerRegen_'],
  ['impact %', 'impact_'],
  ['flat pen', 'pen'],
  ['flat atk', 'atk'],
  ['flat hp', 'hp'],
  ['flat def', 'def'],
  ['atk %', 'atk_'],
  ['hp %', 'hp_'],
  ['def %', 'def_'],
  ['atk%', 'atk_'],
  ['hp%', 'hp_'],
  ['def%', 'def_'],
  ['crit%', 'crit_'],
  ['impact', 'impact_'],
  ['pen', 'pen'],
  ['atk', 'atk'],
  ['hp', 'hp'],
  ['def', 'def'],
];

export interface CapNote {
  value: number;
  isPercent: boolean;
}

/** Parse a priority string like "CRIT RATE (Until 80%) >= CRIT DMG = ATK% > PEN" into weights. */
export function parsePriority(
  text: string,
  settings: Pick<ScoringSettings, 'baseWeight' | 'geMultiplier' | 'gtMultiplier'>,
): { weights: Record<string, number>; caps: Record<string, CapNote> } {
  const weights: Record<string, number> = {};
  const caps: Record<string, CapNote> = {};
  if (!text) return { weights, caps };

  let t = text.toLowerCase().replace(/&/g, ' ');

  // Pull out parenthetical notes and attach caps to the token right before them.
  const notes: CapNote[] = [];
  t = t.replace(/\(([^)]*)\)/g, (_full, inside: string) => {
    const m = inside.match(/(\d+(?:\.\d+)?)\s*%?/);
    const isPercent = /%/.test(inside);
    if (m) {
      const value = parseFloat(m[1]);
      if (value > 0) {
        const capNote: CapNote = { value, isPercent };
        const idx = notes.length;
        notes.push(capNote);
        return ` #CAP${idx}# `;
      }
    }
    return ' ';
  });

  // Normalize: ensure operators are space-delimited.
  t = t.replace(/=>/g, '>=').replace(/([><=]+)/g, ' $1 ');
  t = t.replace(/\/+/g, ' ');
  t = t.replace(/\s+/g, ' ').trim();

  // Tokenize.
  type Piece = { kind: 'stat'; key: string } | { kind: 'op'; op: string } | { kind: 'cap'; note: CapNote };
  const pieces: Piece[] = [];
  let i = 0;
  outer: while (i < t.length) {
    if (t[i] === ' ') {
      i++;
      continue;
    }
    if ('><='.includes(t[i])) {
      let op = '';
      while (i < t.length && '><='.includes(t[i])) op += t[i++];
      if (op === '>=' || op === '>' || op === '=') pieces.push({ kind: 'op', op });
      continue;
    }
    const rest = t.slice(i);
    // cap placeholder
    const capMatch = rest.match(/^#CAP(\d+)#/);
    if (capMatch) {
      const idx = parseInt(capMatch[1], 10);
      if (notes[idx]) pieces.push({ kind: 'cap', note: notes[idx] });
      i += capMatch[0].length;
      continue;
    }
    for (const [pat, key] of TOKEN_PATTERNS) {
      if (rest.startsWith(pat) && (rest.length === pat.length || !/[a-z0-9]/.test(rest[pat.length]))) {
        pieces.push({ kind: 'stat', key });
        i += pat.length;
        continue outer;
      }
    }
    i++; // skip unknown char
  }

  // Assign weights.
  let weight = settings.baseWeight;
  let prevStatKey: string | null = null;
  let pendingOp = '=';
  for (const p of pieces) {
    if (p.kind === 'op') {
      pendingOp = p.op;
      continue;
    }
    if (p.kind === 'cap') {
      if (prevStatKey && !caps[prevStatKey]) caps[prevStatKey] = p.note;
      continue;
    }
    if (pendingOp === '>') weight = weight * settings.gtMultiplier;
    else if (pendingOp === '>=') weight = weight * settings.geMultiplier;
    // '=': keep weight
    const existing = weights[p.key];
    weights[p.key] = existing === undefined ? weight : Math.max(existing, weight);
    prevStatKey = p.key;
    pendingOp = '=';
  }
  return { weights, caps };
}

