# ZZZ Disk Optimizer

A [Zenless Zone Zero](https://zenless.hoyoverse.com/) drive-disk optimizer in the spirit of
[hsr-optimizer](https://github.com/fribbels/hsr-optimizer), but built around a **self-calculated
disk value** model instead of relic sorting: every drive disk is scored for what its stats are
*actually worth* to each agent (mains, subs, smart caps, set viability), and the optimizer then
assembles the best 6-disk loadouts from your inventory.

Inspired by the disk-optimizer concept, not a fork — separate implementation, separate scoring.

## Quick start

```bash
npm install
npm start          # dev server on :3001
# or
npm run build && npm run preview
```

1. **Import** a [fairy](../fairy) `ZOD` export (`fairy-export-*.json`) on the Import page.
2. **Agents** → click an agent to open its build page: Prydwen recommendations, your current
   equipment scored, and the optimizer.
3. **Run optimizer** → ranked builds (disc value + set viability), diff vs what's equipped,
   one-click **Equip** to apply in the app's copy of your data.
4. **Disks** → every disk in the account with per-agent value and "best fits" badges across all
   owned agents; trash/lock triage happens here.

Data persists in `localStorage` (imported inventory + settings). The original game files are
never modified.

## What's in a "value"

Every stat is normalized to an **effective % of agent power** so flat and % stats can be compared:

| Stat | Conversion |
|---|---|
| ATK% / HP% / DEF% / CRIT / PEN Ratio / Element DMG / Impact / Mastery / ER | used as-is |
| flat ATK / HP / DEF | ÷ the agent's level-60 base stat (from Prydwen) |
| flat PEN | ÷ enemy DEF reference (settings, default 800) |
| Anomaly Proficiency | ÷ AP reference budget (settings, default 150) |

**Disk value** = `Σ substat rolls × roll value × weight` + `main stat value × main weight`, where
weights come from the agent's Prydwen priority strings:

- The top priority group starts at `baseWeight` (100).
- `=` keeps the same weight, `>=` multiplies by `geMultiplier` (0.85), `>` by `gtMultiplier` (0.7).
- `(Until 80%)`-style notes become **smart caps**: rolls of a stat beyond its cap only count for
  40% (so e.g. Miyabi's 80% CRIT Rate target naturally devalues overflow crit).

Main-stat priorities (Prydwen "Disk 4 / 5 / 6" strings) are parsed the same way; slots 1–3 have
fixed mains and always score at full weight.

**Build score** = Σ disk values + **set viability**: Prydwen lists each agent's best sets with
measured percentages (`Branch & Blade Song (4-PC) 100.00%`) and 2-PC partners (★ = recommended).
A perfect 4-PC contributes `set4Points` (60), a perfect 2-PC `set2Points` (25); percentages scale
them. Sets Prydwen doesn't list fall back to a neutral viability. All decompositions of a build's
six disks (4+2, 2+2+2, …) are evaluated and the best is used.

## How the optimizer searches

`runOptimizer` (in a Web Worker) is template-driven rather than brute force:

1. For each slot it keeps the **best disk per set** (plus per-slot overall bests, respecting
   trash/lock/level filters and `keep current`).
2. It enumerates **set templates** — `4PC X`, `4PC X + 2PC Y`, `2+2`, `2+2+2`, plus free slots —
   and every placement of the required pieces across the six slots.
3. Each template placement fills the remaining slots with their single best disks, the six chosen
   disks are re-scored with their *actually realized* set pattern (smart caps applied in canonical
   slot order) and inserted into the top-N table.

This is exact over the dominant strategy space (there's never a reason to take a worse disk from
a set your template already requires) and runs in **~80 ms over 3,000 disks**, so you can tweak
filters freely.

## Data sources

- **Agent builds** (recommended sets + %, main/sub stat priorities, endgame stat targets, base
  stats): [`prydwen.gg/zenless`](https://www.prydwen.gg/zenless/characters/miyabi) per-agent
  guides, scraped into `src/data/agents.json` (38 agents; slugs + `prydwenUrl` per entry).
  Raw scrapes kept in `docs/research/`.
- **Set effects**: [prydwen.gg/zenless/disk-drives](https://www.prydwen.gg/zenless/disk-drives).
- **Substat roll values & growth** (S/A/B): [Prydwen disk stats guide](https://www.prydwen.gg/zenless/guides/disk-drives-stats),
  cross-checked against [BWIKI](https://wiki.biligame.com/zzz/%E9%A9%B1%E5%8A%A8%E7%9B%98) and
  [yuanaruru ZZZ wiki](https://yuanaruru.com/zzz-wiki/systems/drive-disc-stats) (all agree:
  e.g. S-rank crit rate roll 2.4%, PEN 9, ATK 19; mains like slot-4 crit main 6%→24%).
- **Main-stat init + per-level growth** (all rarities): BWIKI (Prydwen's table is incomplete for
  everything but HP; BWIKI matches the flat values Prydwen does publish).

Disc substat values are computed from the export's roll counts: a fresh substat shows one roll,
each `+n` adds a fixed roll (`value = upgrades × per-roll increment`) — matching how ZZZ's static
substat rolls work.

## Import format (ZOD)

```jsonc
{
  "format": "ZOD", "version": 1, "source": "ZZZ Packet Capture", "playerUid": 1000116480,
  "characters": [ { "key": "Miyabi", "level": 60, "mindscape": 0, "wengineKey": "…", … } ],
  "discs":      [ { "setKey": "BranchBladeSong", "slotKey": "5", "level": 12, "rarity": "S",
                    "mainStatKey": "ice_dmg_", "location": "Miyabi", "lock": true, "trash": false,
                    "substats": [ { "key": "crit_", "upgrades": 3 }, … ], "uid": 318 } ],
  "wengines":   [ … ]
}
```

Anything with `characters` + `discs` arrays in this shape is accepted. `Billy` is mapped to the
Starlight Billy guide (`billy-starlight`); agents without guide data still import and show raw
inventory info.

## Development

```bash
npm test           # vitest: weight parsing, scoring sanity, optimizer end-to-end
npx vite-node scripts/check.run.ts   # full-pipeline smoke run against the real export
npm run build      # tsc + vite build
```

Layout: `src/lib` (pure logic: importer, stat tables, priority-weight parser, scoring, optimizer),
`src/worker` (worker wrapper for the search), `src/store.ts` (zustand + localStorage),
`src/pages` (Import / Agents / Agent detail / Disks / Settings), `src/data` (generated JSON),
`docs/research` (raw scraped source pages).

## Notes & limitations

- 4-piece set effects are conditional by design; they're scored through Prydwen's measured
  viability, not simulated. 2-piece flat panel bonuses *are* included in stat aggregates.
- "Best panel" numbers are approximate (level-60 base stats + disks + 2-PC flats; W-Engine and
  buffs not included).
- localStorage quota (~5 MB) applies to the persisted inventory copy.
