import type { SetEffect } from '../types';
import setsData from '../data/sets.json';

export const SETS: SetEffect[] = setsData as SetEffect[];

export const SET_BY_KEY: Record<string, SetEffect> = Object.assign(
  Object.create(null),
  Object.fromEntries(SETS.map((s) => [s.key, s])),
);

/**
 * Flat panel-stat bonuses granted by 2-piece set effects (parsed from Prydwen text).
 * Conditional 4-pc effects are intentionally excluded — they are scored through the
 * per-agent set-viability lists instead.
 */
export const SET_TWO_PIECE_STATS: Record<string, Record<string, number>> = {
  AstralVoice: { atk_: 10 },
  BloodwingNocturne: { enerRegen_: 20 },
  BranchBladeSong: { crit_dmg_: 16 },
  BunnyInWonderland: { hp_: 10 },
  ChaosJazz: { anomProf: 30 },
  ChaoticMetal: { ether_dmg_: 10 },
  DawnsBloom: {},
  FangedMetal: { physical_dmg_: 10 },
  FeatheredFate: { anomProf: 30 },
  FreedomBlues: { anomProf: 30 },
  HormonePunk: { atk_: 10 },
  InfernoMetal: { fire_dmg_: 10 },
  KingOfTheSummit: {},
  MonumentOfTheStar: { def_: 16 },
  MoonlightLullaby: { enerRegen_: 20 },
  NotesFromTheChained: { ice_dmg_: 10 },
  PhaethonsMelody: { anomMas_: 8 },
  PolarMetal: { ice_dmg_: 10 },
  ProtoPunk: {},
  PufferElectro: { pen_: 8 },
  ShadowHarmony: {},
  ShiningAria: { ether_dmg_: 10 },
  ShockstarDisco: { impact_: 6 },
  SoulRock: { def_: 16 },
  SwingJazz: { enerRegen_: 20 },
  TheSkyAblaze: { ether_dmg_: 10 },
  ThornedRose: { def_: 16 },
  ThunderMetal: { electric_dmg_: 10 },
  WhiteWaterBallad: { physical_dmg_: 10 },
  WoodpeckerElectro: { crit_: 8 },
  WutheringSalon: { wind_dmg_: 10 },
  YunkuiTales: { hp_: 10 },
};

export const ATTRIBUTE_COLORS: Record<string, string> = {
  Physical: '#e8e8e8',
  Fire: '#ff6b4a',
  Ice: '#5ec8ff',
  Electric: '#b06bff',
  Ether: '#4affd4',
  Wind: '#8dff5a',
};

export const SPECIALTY_ICONS: Record<string, string> = {
  Attack: '⚔️',
  Stun: '💫',
  Anomaly: '🌀',
  Support: '🛡️',
  Defence: '🧱',
  Rupture: '💥',
  Armorer: '🔧',
};

export const STAT_NAMES: Record<string, string> = {
  hp: 'HP',
  atk: 'ATK',
  def: 'DEF',
  hp_: 'HP%',
  atk_: 'ATK%',
  def_: 'DEF%',
  crit_: 'CRIT Rate',
  crit_dmg_: 'CRIT DMG',
  pen: 'PEN (flat)',
  pen_: 'PEN Ratio',
  anomProf: 'Anomaly Prof',
  anomMas_: 'Anomaly Mastery',
  impact_: 'Impact',
  enerRegen_: 'Energy Regen',
  physical_dmg_: 'Physical DMG',
  fire_dmg_: 'Fire DMG',
  ice_dmg_: 'Ice DMG',
  electric_dmg_: 'Electric DMG',
  ether_dmg_: 'Ether DMG',
  wind_dmg_: 'Wind DMG',
};

export const SUBSTAT_ORDER = ['atk_', 'hp_', 'def_', 'crit_', 'crit_dmg_', 'pen', 'anomProf', 'atk', 'hp', 'def'];

export const SET_NAME_ORDER = SETS.slice().sort((a, b) => a.name.localeCompare(b.name));
