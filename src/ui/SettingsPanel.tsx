import { useRef, useState, type ReactElement } from 'react';
import { useGame } from '../app/GameContext';
import { useUi } from '../app/uiStore';
import type { GraphicsQuality } from '../game/state';

const QUALITY_OPTIONS: Array<{ value: GraphicsQuality; label: string }> = [
  { value: 'auto', label: 'Auto' },
  { value: 'high', label: 'High' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'low', label: 'Low' },
];

function downloadText(text: string, name: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Export and import of save files, for backups and recovery. */
function FarmData({ allowImport }: { allowImport: boolean }): ReactElement {
  const { commands } = useGame();
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ text: string; summary: string } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  return (
    <fieldset className="field">
      <legend>Your farm</legend>
      <div className="button-row">
        <button
          className="btn btn--secondary btn--small"
          onClick={async () => {
            const text = await commands.exportSave();
            if (!text) {
              setMessage('There is no saved farm to export yet.');
              return;
            }
            downloadText(text, `kebun-nusantara-${new Date().toISOString().slice(0, 10)}.json`);
            setMessage('Save file downloaded. Keep it somewhere safe.');
          }}
        >
          Export save file
        </button>
        {allowImport && (
          <>
            <button className="btn btn--secondary btn--small" onClick={() => input.current?.click()}>
              Import save file
            </button>
            <input
              ref={input}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                const text = await file.text();
                const preview = commands.previewImport(text);
                if (!preview.ok) {
                  setMessage(preview.message);
                  return;
                }
                setPending({ text, summary: `Level ${preview.summary.level}, ${preview.summary.coins.toLocaleString('en-US')} coins, saved ${new Date(preview.summary.savedAt).toLocaleString()}` });
                setMessage(null);
              }}
            />
          </>
        )}
      </div>
      {pending && (
        <div className="import-confirm" role="alert">
          <p>
            Replace your farm with this one? <strong>{pending.summary}</strong>. Your current farm is kept as the backup.
          </p>
          <div className="button-row">
            <button className="btn btn--secondary btn--small" onClick={() => setPending(null)}>
              Keep my farm
            </button>
            <button
              className="btn btn--danger btn--small"
              onClick={async () => {
                const ok = await commands.importSave(pending.text);
                setPending(null);
                setMessage(ok ? 'Imported. Press Continue to play.' : 'The save couldn’t be imported.');
              }}
            >
              Use this save
            </button>
          </div>
        </div>
      )}
      {message && <p className="hint">{message}</p>}
      <p className="hint">Your farm is saved automatically in this browser. A save file is a backup you can restore here or on another device.</p>
    </fieldset>
  );
}

export function SettingsPanel({ allowImport = false }: { allowImport?: boolean }): ReactElement {
  const { store, commands } = useGame();
  const settings = useUi(store, (s) => s.settings);
  return (
    <div className="settings">
      <fieldset className="field">
        <legend>Graphics quality</legend>
        <div className="segmented" role="radiogroup" aria-label="Graphics quality">
          {QUALITY_OPTIONS.map((o) => (
            <button key={o.value} role="radio" aria-checked={settings.graphicsQuality === o.value} className={settings.graphicsQuality === o.value ? 'is-on' : ''} onClick={() => void commands.updateSettings({ graphicsQuality: o.value })}>
              {o.label}
            </button>
          ))}
        </div>
        <p className="hint">Lower quality runs smoother on older phones. Changes to plant density apply the next time you open the game.</p>
      </fieldset>
      <label className="field">
        <span className="field__label">
          Camera speed <output>{Math.round(settings.cameraSensitivity * 100)}%</output>
        </span>
        <input type="range" min={0.4} max={2} step={0.1} value={settings.cameraSensitivity} onChange={(e) => void commands.updateSettings({ cameraSensitivity: Number(e.target.value) })} />
      </label>
      <label className="toggle">
        <input type="checkbox" checked={settings.invertCameraY} onChange={(e) => void commands.updateSettings({ invertCameraY: e.target.checked })} />
        <span>Invert vertical camera</span>
      </label>
      <label className="toggle">
        <input type="checkbox" checked={settings.muted} onChange={(e) => void commands.updateSettings({ muted: e.target.checked })} />
        <span>Mute all sound</span>
      </label>
      <label className="field">
        <span className="field__label">
          Volume <output>{Math.round(settings.masterVolume * 100)}%</output>
        </span>
        <input type="range" min={0} max={1} step={0.05} value={settings.masterVolume} disabled={settings.muted} onChange={(e) => void commands.updateSettings({ masterVolume: Number(e.target.value) })} />
      </label>
      <label className="field">
        <span className="field__label">
          Nature sounds <output>{Math.round(settings.ambienceVolume * 100)}%</output>
        </span>
        <input type="range" min={0} max={1} step={0.05} value={settings.ambienceVolume} disabled={settings.muted} onChange={(e) => void commands.updateSettings({ ambienceVolume: Number(e.target.value) })} />
      </label>
      <label className="toggle">
        <input type="checkbox" checked={settings.showStats} onChange={(e) => void commands.updateSettings({ showStats: e.target.checked })} />
        <span>Show performance stats</span>
      </label>
      <FarmData allowImport={allowImport} />
    </div>
  );
}
