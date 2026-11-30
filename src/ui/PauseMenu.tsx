import { useState, type ReactElement } from 'react';
import { useGame } from '../app/GameContext';
import { Dialog } from './Dialog';
import { SettingsPanel } from './SettingsPanel';

export function PauseMenu(): ReactElement {
  const { commands } = useGame();
  const [view, setView] = useState<'menu' | 'settings'>('menu');
  const [busy, setBusy] = useState(false);

  if (view === 'settings') {
    return (
      <Dialog title="Settings" onClose={() => setView('menu')}>
        <SettingsPanel />
      </Dialog>
    );
  }

  return (
    <Dialog title="Paused" onClose={() => commands.resume()}>
      <div className="pause-list">
        <button className="btn btn--primary" onClick={() => commands.resume()}>
          Resume
        </button>
        <button className="btn btn--secondary" onClick={() => commands.replayTutorial()}>
          Replay the tutorial
        </button>
        <button className="btn btn--secondary" onClick={() => setView('settings')}>
          Settings
        </button>
        <button
          className="btn btn--quiet"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void commands.quitToMenu().finally(() => setBusy(false));
          }}
        >
          Save and return to title
        </button>
      </div>
      <p className="hint">Your farm saves automatically. Crops keep growing while the game is closed.</p>
    </Dialog>
  );
}
