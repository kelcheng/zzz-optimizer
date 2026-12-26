import { readFileSync } from 'fs';
import { parseFairyExport } from '../src/lib/importer';
import agentsData from '../src/data/agents.json';
import { buildAgentContext, scoreDisc, aggregateStats, targetsStatus } from '../src/lib/scoring';
import { runOptimizer } from '../src/lib/optimizer';
import { DEFAULT_SCORING, type AgentMeta, type OptimizerOptions } from '../src/types';

const raw = JSON.parse(readFileSync(new URL('../fairy-export-1798288141.json', import.meta.url), 'utf8'));
const { data, error } = parseFairyExport(raw);
if (!data) {
  console.error('import failed', error);
  process.exit(1);
}
console.log('imported', data.characters.length, 'characters,', data.discs.length, 'discs,', data.wengines.length, 'wengines');

const metas = agentsData as unknown as AgentMeta[];
console.log('agent metas', metas.length);

// Print parsed priority weights for a few agents.
for (const key of ['Miyabi', 'Nicole', 'Caesar', 'Trigger']) {
  const meta = metas.find((m) => m.key === key)!;
  const ctx = buildAgentContext(meta, DEFAULT_SCORING);
  console.log(`\n--- ${key} (${meta.attribute} ${meta.specialty}) ---`);
  console.log('sub weights:', Object.fromEntries(Object.entries(ctx.weights.sub).map(([k, v]) => [k, Math.round(v)])));
  console.log('caps:', ctx.weights.caps);
  console.log('mains 4:', ctx.weights.main['4']);
}

// Run the real optimizer for Miyabi.
const miyabi = metas.find((m) => m.key === 'Miyabi')!;
const ctx = buildAgentContext(miyabi, DEFAULT_SCORING);
const options: OptimizerOptions = {
  agentKey: 'Miyabi',
  excludeTrash: true,
  includeLocked: true,
  keepCurrent: false,
  excludeEquippedOthers: false,
  fourSetFilter: [],
  twoSetFilter: [],
  minLevel: 0,
  candidatesPerSlot: 25,
  resultCount: 5,
};
const t0 = Date.now();
const { results, complete, evaluated } = runOptimizer({ discs: data.discs, ctx, settings: DEFAULT_SCORING, options });
console.log(`\nOptimizer: ${evaluated} leaves, complete=${complete}, ${Date.now() - t0}ms`);
for (const r of results) {
  console.log(
    `  total=${r.totalScore.toFixed(1)} discs=${r.discValue.toFixed(1)} set=${r.setValue.toFixed(1)}`,
    JSON.stringify(r.setPattern),
    `swaps=${r.changedFromCurrent}`,
    `uids=[${r.discs.map((d) => d.disc.uid).join(',')}]`,
  );
}
if (results[0]) {
  const stats = aggregateStats(results[0].discs.map((d) => d.disc), ctx);
  console.log('top build stats:', stats);
  console.log('targets:', targetsStatus(miyabi, stats).slice(0, 4));
}
