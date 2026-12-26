import { useCallback, useRef, useState } from 'react';
import { AGENT_META_BY_KEY, useApp } from '../store';

export default function ImportPage() {
  const importText = useApp((s) => s.importText);
  const importData = useApp((s) => s.importData);
  const importName = useApp((s) => s.importName);
  const error = useApp((s) => s.importError);
  const summary = useApp((s) => s.importSummary);
  const [over, setOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback(
    (file: File) => {
      file.text().then((text) => importText(file.name, text));
    },
    [importText],
  );

  const unknownAgents = importData
    ? importData.characters.filter((c) => !AGENT_META_BY_KEY[c.key]).map((c) => c.key)
    : [];

  return (
    <div>
      <h1>Import inventory</h1>
      <div
        className={'dropzone' + (over ? ' over' : '')}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const f = e.dataTransfer.files?.[0];
          if (f) handleFile(f);
        }}
      >
        <p style={{ fontSize: 16 }}>Drop a <b>fairy</b> export here</p>
        <p className="muted">
          <b>ZOD</b> JSON — e.g. <span className="pill">fairy-export-1798288141.json</span>
        </p>
        <input
          ref={inputRef}
          type="file"
          accept=".json,application/json"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
            e.currentTarget.value = '';
          }}
        />
        <button className="btn" onClick={(e) => { e.stopPropagation(); inputRef.current?.click(); }}>
          Choose file…
        </button>
      </div>
      {error && (
        <div className="card" style={{ borderColor: 'var(--red)' }}>
          <b className="neg">Import failed</b>
          <div className="muted">{error}</div>
        </div>
      )}
      {importData && summary && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Loaded: {importName || 'inventory'}</h2>
          <div className="stat-grid">
            <div className="kv"><span>Format</span><b>{importData.format}</b></div>
            <div className="kv"><span>Player UID</span><b>{summary.playerUid}</b></div>
            <div className="kv"><span>Agents</span><b>{summary.characters}</b></div>
            <div className="kv"><span>Drive disks</span><b>{summary.discs.toLocaleString()}</b></div>
            <div className="kv"><span>W-engines</span><b>{summary.wengines}</b></div>
          </div>
          {unknownAgents.length > 0 && (
            <p className="small muted" style={{ marginBottom: 0 }}>
              No guide data yet for: {unknownAgents.join(', ')}
            </p>
          )}
        </div>
      )}
      <div className="card">
        <h3>Where does this file come from?</h3>
        <p className="muted small">
          <b>fairy</b> captures your Zenless Zone
          Zero account from the login handshake and exports every agent, W-engine and drive disk as a <b>ZOD</b> JSON
          file (the same format used by{' '}
          <a href="https://github.com/frzyc/zenless-optimizer" target="_blank" rel="noreferrer">Zenless Optimizer</a>).
          Agent build references (recommended sets, main/sub stat priorities, endgame targets) are sourced from{' '}
          <a href="https://www.prydwen.gg/zenless/" target="_blank" rel="noreferrer">prydwen.gg/zenless</a>.
        </p>
      </div>
    </div>
  );
}
