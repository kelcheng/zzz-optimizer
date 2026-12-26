import { runOptimizer, type OptimizerRunInput } from '../lib/optimizer';

interface RequestMessage extends OptimizerRunInput {
  id: number;
}

self.onmessage = (e: MessageEvent<RequestMessage>) => {
  const { id, discs, ctx, settings, options } = e.data;
  const t0 = Date.now();
  const out = runOptimizer({ discs, ctx, settings, options }, (processed) => {
    if (processed % 100000 === 0) {
      (self as unknown as Worker).postMessage({ type: 'progress', id, processed });
    }
  });
  (self as unknown as Worker).postMessage({ type: 'done', id, ...out, ms: Date.now() - t0 });
};
