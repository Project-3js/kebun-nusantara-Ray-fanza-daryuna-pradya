import { useRef, useState, type ReactElement } from 'react';
import { useGame } from '../app/GameContext';
import { useUi } from '../app/uiStore';
import type { GraphicsQuality } from '../game/state';
import { LANGUAGES, LANGUAGE_NAMES } from '../i18n/i18n';
import { useT } from './useT';
import { mark } from '../i18n/i18n';

const QUALITY_OPTIONS: Array<{ value: GraphicsQuality; label: string }> = [
  { value: 'auto', label: mark('Auto') },
  { value: 'high', label: mark('High') },
  { value: 'balanced', label: mark('Balanced') },
  { value: 'low', label: mark('Low') },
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
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ text: string; summary: string } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  return (
    <fieldset className="field">
      <legend>{t('Your farm')}</legend>
      <div className="button-row">
        <button
          className="btn btn--secondary btn--small"
          onClick={async () => {
            const text = await commands.exportSave();
            if (!text) {
              setMessage(t('There is no saved farm to export yet.'));
              return;
            }
            downloadText(text, `kebun-nusantara-${new Date().toISOString().slice(0, 10)}.json`);
            setMessage(t('Save file downloaded. Keep it somewhere safe.'));
          }}
        >
          {t('Export save file')}
        </button>
        {allowImport && (
          <>
            <button className="btn btn--secondary btn--small" onClick={() => input.current?.click()}>
              {t('Import save file')}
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
                  setMessage(t(preview.message));
                  return;
                }
                setPending({ text, summary: t('Level {level}, {coins} coins, saved {date}', { level: preview.summary.level, coins: preview.summary.coins.toLocaleString('en-US'), date: new Date(preview.summary.savedAt).toLocaleString() }) });
                setMessage(null);
              }}
            />
          </>
        )}
      </div>
      {pending && (
        <div className="import-confirm" role="alert">
          <p>
            {t('Replace your farm with this one?')} <strong>{pending.summary}</strong>. {t('Your current farm is kept as the backup.')}
          </p>
          <div className="button-row">
            <button className="btn btn--secondary btn--small" onClick={() => setPending(null)}>
              {t('Keep my farm')}
            </button>
            <button
              className="btn btn--danger btn--small"
              onClick={async () => {
                const ok = await commands.importSave(pending.text);
                setPending(null);
                setMessage(ok ? t('Imported. Press Continue to play.') : t('The save couldn’t be imported.'));
              }}
            >
              {t('Use this save')}
            </button>
          </div>
        </div>
      )}
      {message && <p className="hint">{message}</p>}
      <p className="hint">{t('Your farm is saved automatically in this browser. A save file is a backup you can restore here or on another device.')}</p>
    </fieldset>
  );
}

export function SettingsPanel({ allowImport = false }: { allowImport?: boolean }): ReactElement {
  const { store, commands } = useGame();
  const settings = useUi(store, (s) => s.settings);
  const t = useT();
  return (
    <div className="settings">
      <fieldset className="field">
        {/* Also in English, so a player who can't read the current language still finds it. */}
        <legend>{settings.language === 'en' ? t('Language') : `${t('Language')} / Language`}</legend>
        <div className="segmented segmented--two" role="radiogroup" aria-label={t('Language')}>
          {LANGUAGES.map((l) => (
            <button key={l} role="radio" lang={l} aria-checked={settings.language === l} className={settings.language === l ? 'is-on' : ''} onClick={() => void commands.updateSettings({ language: l })}>
              {LANGUAGE_NAMES[l]}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="field">
        <legend>{t('Graphics quality')}</legend>
        <div className="segmented" role="radiogroup" aria-label={t('Graphics quality')}>
          {QUALITY_OPTIONS.map((o) => (
            <button key={o.value} role="radio" aria-checked={settings.graphicsQuality === o.value} className={settings.graphicsQuality === o.value ? 'is-on' : ''} onClick={() => void commands.updateSettings({ graphicsQuality: o.value })}>
              {t(o.label)}
            </button>
          ))}
        </div>
        <p className="hint">{t('Lower quality runs smoother on older phones. Changes to plant density apply the next time you open the game.')}</p>
      </fieldset>
      <label className="toggle">
        <input type="checkbox" checked={settings.brightNights} onChange={(e) => void commands.updateSettings({ brightNights: e.target.checked })} />
        <span>{t('Brighter nights')}</span>
      </label>
      <label className="field">
        <span className="field__label">
          {t('Camera speed')} <output>{Math.round(settings.cameraSensitivity * 100)}%</output>
        </span>
        <input type="range" min={0.4} max={2} step={0.1} value={settings.cameraSensitivity} onChange={(e) => void commands.updateSettings({ cameraSensitivity: Number(e.target.value) })} />
      </label>
      <label className="toggle">
        <input type="checkbox" checked={settings.invertCameraY} onChange={(e) => void commands.updateSettings({ invertCameraY: e.target.checked })} />
        <span>{t('Invert vertical camera')}</span>
      </label>
      <label className="toggle">
        <input type="checkbox" checked={settings.muted} onChange={(e) => void commands.updateSettings({ muted: e.target.checked })} />
        <span>{t('Mute all sound')}</span>
      </label>
      <label className="field">
        <span className="field__label">
          {t('Volume')} <output>{Math.round(settings.masterVolume * 100)}%</output>
        </span>
        <input type="range" min={0} max={1} step={0.05} value={settings.masterVolume} disabled={settings.muted} onChange={(e) => void commands.updateSettings({ masterVolume: Number(e.target.value) })} />
      </label>
      <label className="field">
        <span className="field__label">
          {t('Nature sounds')} <output>{Math.round(settings.ambienceVolume * 100)}%</output>
        </span>
        <input type="range" min={0} max={1} step={0.05} value={settings.ambienceVolume} disabled={settings.muted} onChange={(e) => void commands.updateSettings({ ambienceVolume: Number(e.target.value) })} />
      </label>
      {/* v1.8: help for finding the way, for anyone who skipped the tutorial. */}
      <fieldset className="field">
        <legend>{t('Help')}</legend>
        <label className="toggle">
          <input type="checkbox" checked={settings.placeLabels} onChange={(e) => void commands.updateSettings({ placeLabels: e.target.checked })} />
          <span>{t('Place names over the farm')}</span>
        </label>
        <label className="toggle">
          <input type="checkbox" checked={settings.hints} onChange={(e) => void commands.updateSettings({ hints: e.target.checked })} />
          <span>{t('Tips while playing')}</span>
        </label>
        {settings.hintsSeen.length > 0 && (
          <button className="btn btn--secondary btn--small" onClick={() => void commands.resetHints()}>
            {t('Show every tip again')}
          </button>
        )}
      </fieldset>
      <label className="toggle">
        <input type="checkbox" checked={settings.showStats} onChange={(e) => void commands.updateSettings({ showStats: e.target.checked })} />
        <span>{t('Show performance stats')}</span>
      </label>
      <FarmData allowImport={allowImport} />
    </div>
  );
}
