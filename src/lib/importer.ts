import type { Character, Disc, FairyExport, Rarity, SlotKey, WEngine } from '../types';
import { SET_BY_KEY } from './aliases';

export interface ImportError {
  message: string;
}

/** Case/space-insensitive map of every known set key, so casing variants in exports still match. */
const CANON_SET_KEYS: Record<string, string> = Object.fromEntries(
  Object.keys(SET_BY_KEY).map((k) => [k.toLowerCase(), k]),
);

function normalizeSetKey(raw: string): string {
  const compact = raw.replace(/[^a-zA-Z]/g, '').toLowerCase();
  return CANON_SET_KEYS[compact] ?? CANON_SET_KEYS[raw.toLowerCase()] ?? raw;
}

function isRarity(v: unknown): v is Rarity {
  return v === 'S' || v === 'A' || v === 'B';
}

/**
 * Parse a fairy "ZOD" export (or similar shape) into a normalized FairyExport.
 * Accepts the exact fairy schema and tolerates missing optional fields.
 */
export function parseFairyExport(raw: unknown): { data?: FairyExport; error?: ImportError } {
  if (typeof raw !== 'object' || raw === null) {
    return { error: { message: 'File is not a JSON object.' } };
  }
  const obj = raw as Record<string, unknown>;

  const format = typeof obj.format === 'string' ? obj.format : '';
  const looksLikeZod = format.toUpperCase() === 'ZOD';
  const hasCoreArrays = Array.isArray(obj.characters) && Array.isArray(obj.discs);
  if (!looksLikeZod && !hasCoreArrays) {
    return {
      error: {
        message:
          'Not a recognizable fairy/ZOD export: expected an object with "characters" and "discs" arrays (format "ZOD").',
      },
    };
  }

  const discs: Disc[] = [];
  for (const d of (obj.discs as unknown[]) ?? []) {
    const dd = d as Record<string, unknown>;
    if (typeof dd !== 'object' || dd === null) continue;
    const slotKey = String(dd.slotKey ?? '');
    if (!['1', '2', '3', '4', '5', '6'].includes(slotKey)) continue;
    const rarity: Rarity = isRarity(dd.rarity) ? dd.rarity : 'S';
    const subs = Array.isArray(dd.substats) ? (dd.substats as Record<string, unknown>[]) : [];
    discs.push({
      uid: Number(dd.uid ?? Math.random() * 1e9),
      setKey: normalizeSetKey(String(dd.setKey ?? '')),
      slotKey: slotKey as SlotKey,
      level: Number(dd.level ?? 0),
      rarity,
      mainStatKey: String(dd.mainStatKey ?? ''),
      location: String(dd.location ?? ''),
      lock: Boolean(dd.lock),
      trash: Boolean(dd.trash),
      substats: subs.map((s) => ({
        key: String(s.key ?? ''),
        upgrades: Number(s.upgrades ?? 0),
      })),
    });
  }

  const characters: Character[] = [];
  for (const c of (obj.characters as unknown[]) ?? []) {
    const cc = c as Record<string, unknown>;
    if (typeof cc !== 'object' || cc === null) continue;
    characters.push({
      key: String(cc.key ?? ''),
      level: Number(cc.level ?? 1),
      mindscape: Number(cc.mindscape ?? 0),
      promotion: Number(cc.promotion ?? 0),
      core: Number(cc.core ?? 0),
      dodge: Number(cc.dodge ?? 0),
      basic: Number(cc.basic ?? 0),
      chain: Number(cc.chain ?? 0),
      special: Number(cc.special ?? 0),
      assist: Number(cc.assist ?? 0),
      potential: Number(cc.potential ?? 0),
      wengineKey: String(cc.wengineKey ?? ''),
      wenginePhase: Number(cc.wenginePhase ?? 1),
      id: String(cc.id ?? cc.key ?? ''),
      uid: Number(cc.uid ?? 0),
    });
  }

  const wengines: WEngine[] = [];
  for (const w of (obj.wengines as unknown[]) ?? []) {
    const ww = w as Record<string, unknown>;
    if (typeof ww !== 'object' || ww === null) continue;
    wengines.push({
      key: String(ww.key ?? ''),
      level: Number(ww.level ?? 1),
      modification: Number(ww.modification ?? 0),
      phase: Number(ww.phase ?? 1),
      location: String(ww.location ?? ''),
      lock: Boolean(ww.lock),
      id: String(ww.id ?? ''),
      uid: Number(ww.uid ?? 0),
    });
  }

  if (characters.length === 0) {
    return { error: { message: 'Export contains no characters — nothing to optimize.' } };
  }
  if (discs.length === 0) {
    return { error: { message: 'Export contains no drive discs — nothing to optimize.' } };
  }

  return {
    data: {
      format: format || 'ZOD',
      version: Number(obj.version ?? 1),
      source: String(obj.source ?? ''),
      playerUid: Number(obj.playerUid ?? 0),
      characters,
      discs,
      wengines,
    },
  };
}
