import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import type { FairyExport, Route, ScoringSettings, OptimizerResult } from './types';
import { DEFAULT_SCORING } from './types';
import { parseFairyExport } from './lib/importer';
import agentsData from './data/agents.json';
import type { AgentMeta } from './types';

export const AGENT_METAS: AgentMeta[] = agentsData as unknown as AgentMeta[];
export const AGENT_META_BY_KEY: Record<string, AgentMeta> = Object.fromEntries(
  AGENT_METAS.map((a) => [a.key, a]),
);

interface ImportSummary {
  characters: number;
  discs: number;
  wengines: number;
  playerUid: number;
}

interface AppState {
  route: Route;
  importData: FairyExport | null;
  importName: string;
  importError: string | null;
  importSummary: ImportSummary | null;
  scoring: ScoringSettings;
  /** Agent used for the per-disc value column on the Disks page. */
  disksAgent: string;

  setRoute: (r: Route) => void;
  importText: (name: string, text: string) => boolean;
  clearImport: () => void;
  toggleTrash: (uid: number) => void;
  toggleLock: (uid: number) => void;
  applyBuild: (agentKey: string, result: OptimizerResult) => void;
  setScoring: (s: Partial<ScoringSettings>) => void;
  setDisksAgent: (key: string) => void;
}

export const useApp = create<AppState>()(
  persist(
    (set, get) => ({
      route: { page: 'import' },
      importData: null,
      importName: '',
      importError: null,
      importSummary: null,
      scoring: DEFAULT_SCORING,
      disksAgent: '',

      setRoute: (route) => set({ route }),

      importText: (name, text) => {
        let json: unknown;
        try {
          json = JSON.parse(text);
        } catch (e) {
          set({ importError: `Invalid JSON: ${(e as Error).message}` });
          return false;
        }
        const { data, error } = parseFairyExport(json);
        if (!data) {
          set({ importError: error?.message ?? 'Unknown import error.' });
          return false;
        }
        const firstOwned = data.characters.find((c) => AGENT_META_BY_KEY[c.key])?.key ?? data.characters[0]?.key ?? '';
        set({
          importData: data,
          importName: name,
          importError: null,
          importSummary: {
            characters: data.characters.length,
            discs: data.discs.length,
            wengines: data.wengines.length,
            playerUid: data.playerUid,
          },
          disksAgent: get().disksAgent || firstOwned,
          route: { page: 'agents' },
        });
        return true;
      },

      clearImport: () =>
        set({ importData: null, importName: '', importSummary: null, importError: null, route: { page: 'import' } }),

      toggleTrash: (uid) => {
        const data = get().importData;
        if (!data) return;
        set({
          importData: {
            ...data,
            discs: data.discs.map((d) => (d.uid === uid ? { ...d, trash: !d.trash } : d)),
          },
        });
      },

      toggleLock: (uid) => {
        const data = get().importData;
        if (!data) return;
        set({
          importData: {
            ...data,
            discs: data.discs.map((d) => (d.uid === uid ? { ...d, lock: !d.lock } : d)),
          },
        });
      },

      applyBuild: (agentKey, result) => {
        const data = get().importData;
        if (!data) return;
        const inBuild = new Set(result.discs.map((d) => d.disc.uid));
        set({
          importData: {
            ...data,
            discs: data.discs.map((d) => {
              if (inBuild.has(d.uid)) return { ...d, location: agentKey };
              if (d.location === agentKey) return { ...d, location: '' };
              return d;
            }),
          },
        });
      },

      setScoring: (s) => set({ scoring: { ...get().scoring, ...s } }),
      setDisksAgent: (key) => set({ disksAgent: key }),
    }),
    {
      name: 'zzz-optimizer-store',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        importData: s.importData,
        importName: s.importName,
        scoring: s.scoring,
        disksAgent: s.disksAgent,
      }),
    },
  ),
);
