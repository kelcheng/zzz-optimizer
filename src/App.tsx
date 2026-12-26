import { useApp } from './store';
import type { Route } from './types';
import ImportPage from './pages/ImportPage';
import AgentsPage from './pages/AgentsPage';
import AgentPage from './pages/AgentPage';
import DisksPage from './pages/DisksPage';
import SettingsPage from './pages/SettingsPage';

const NAV: Array<{ label: string; route: Route }> = [
  { label: '📥 Import', route: { page: 'import' } },
  { label: '🧑‍🚀 Agents', route: { page: 'agents' } },
  { label: '💿 Disks', route: { page: 'disks' } },
  { label: '⚙️ Settings', route: { page: 'settings' } },
];

export default function App() {
  const route = useApp((s) => s.route);
  const setRoute = useApp((s) => s.setRoute);
  const importData = useApp((s) => s.importData);
  const summary = useApp((s) => s.importSummary);

  const active = (label: string) => NAV.find((n) => n.label.includes(label))?.route.page === route.page;

  let page: React.ReactNode;
  switch (route.page) {
    case 'import':
      page = <ImportPage />;
      break;
    case 'agents':
      page = importData ? <AgentsPage /> : <MissingImport />;
      break;
    case 'agent':
      page = importData ? <AgentPage agentKey={route.key} /> : <MissingImport />;
      break;
    case 'disks':
      page = importData ? <DisksPage /> : <MissingImport />;
      break;
    case 'settings':
      page = <SettingsPage />;
      break;
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="logo">
          ZZZ Optimizer
          <small>Drive disk build planner</small>
        </div>
        {NAV.map((n) => (
          <button
            key={n.label}
            className={'nav-btn' + (active(n.label.split(' ')[1]) ? ' active' : '')}
            onClick={() => setRoute(n.route)}
          >
            {n.label}
          </button>
        ))}
        <div style={{ flex: 1 }} />
        {summary && (
          <div className="muted small" style={{ padding: '0 10px' }}>
            UID {summary.playerUid}
            <br />
            {summary.discs.toLocaleString()} disks · {summary.characters} agents
            <br />
            <button className="btn small danger" style={{ marginTop: 8 }} onClick={() => useApp.getState().clearImport()}>
              Clear data
            </button>
          </div>
        )}
      </aside>
      <main className="content">{page}</main>
    </div>
  );
}

function MissingImport() {
  const setRoute = useApp((s) => s.setRoute);
  return (
    <div className="card">
      <h1>No inventory imported</h1>
      <p className="muted">
        Load a <b>fairy</b> (ZOD) JSON export to see your agents and optimize their drive disks.
      </p>
      <button className="btn primary" onClick={() => setRoute({ page: 'import' })}>
        Go to Import
      </button>
    </div>
  );
}
