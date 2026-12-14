import { useState, type ReactElement } from 'react';
import { useGame } from '../app/GameContext';
import { Dialog } from './Dialog';
import { SettingsPanel } from './SettingsPanel';
import { useT } from './useT';

export function PauseMenu(): ReactElement {
  const { commands } = useGame();
  const t = useT();
  const [view, setView] = useState<'menu' | 'settings'>('menu');
  const [busy, setBusy] = useState(false);

  if (view === 'settings') {
    return (
      <Dialog title={t('Settings')} onClose={() => setView('menu')}>
        <SettingsPanel />
      </Dialog>
    );
  }

  return (
    <Dialog title={t('Paused')} onClose={() => commands.resume()}>
      <div className="pause-list">
        <button className="btn btn--primary" onClick={() => commands.resume()}>
          {t('Resume')}
        </button>
        <button className="btn btn--secondary" onClick={() => commands.replayTutorial()}>
          {t('Replay the tutorial')}
        </button>
        <button className="btn btn--secondary" onClick={() => setView('settings')}>
          {t('Settings')}
        </button>
        <button
          className="btn btn--quiet"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void commands.quitToMenu().finally(() => setBusy(false));
          }}
        >
          {t('Save and return to title')}
        </button>
      </div>
      <p className="hint">{t('Your farm saves automatically. Crops keep growing while the game is closed.')}</p>
    </Dialog>
  );
}
