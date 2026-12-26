import type { AgentContext } from '../lib/scoring';
import type { OptimizerOptions, OptimizerResult, ScoringSettings, Disc } from '../types';

export interface OptimizerResponse {
  results: OptimizerResult[];
  complete: boolean;
  evaluated: number;
  ms: number;
}

let worker: Worker | null = null;

function getWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('./optimizer.worker.ts', import.meta.url), { type: 'module' });
  }
  return worker;
}

let reqId = 0;

export function runOptimizerAsync(
  discs: Disc[],
  ctx: AgentContext,
  settings: ScoringSettings,
  options: OptimizerOptions,
  onProgress?: (processed: number) => void,
): Promise<OptimizerResponse> {
  return new Promise((resolve, reject) => {
    const w = getWorker();
    const id = ++reqId;
    const handler = (e: MessageEvent) => {
      const data = e.data as { type: string; id: number; processed?: number };
      if (data.id !== id) return;
      if (data.type === 'progress') {
        onProgress?.(data.processed ?? 0);
        return;
      }
      if (data.type === 'done') {
        w.removeEventListener('message', handler);
        resolve(data as unknown as OptimizerResponse);
      }
    };
    const errorHandler = (err: ErrorEvent) => {
      w.removeEventListener('message', handler);
      reject(new Error(err.message ?? 'Optimizer worker crashed'));
    };
    w.addEventListener('message', handler);
    w.addEventListener('error', errorHandler);
    w.postMessage({ id, discs, ctx, settings, options });
  });
}
