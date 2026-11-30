import type { ReactElement } from 'react';
import { useGame } from '../app/GameContext';
import { useUi } from '../app/uiStore';
import type { GraphicsQuality } from '../game/state';

const QUALITY_OPTIONS: Array<{ value: GraphicsQuality; label: string }> = [
  { value: 'auto', label: 'Auto' },
  { value: 'high', label: 'High' },
  { value: 'balanced', label: 'Balanced' },
  { value: 'low', label: 'Low' },
];

export function SettingsPanel(): ReactElement {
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
      <p className="hint">Sound settings arrive with the audio update.</p>
    </div>
  );
}
