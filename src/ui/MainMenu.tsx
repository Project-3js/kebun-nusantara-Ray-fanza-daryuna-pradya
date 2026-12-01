import { useState, type ReactElement } from 'react';
import { useGame } from '../app/GameContext';
import { useUi } from '../app/uiStore';
import { APP_VERSION, GAME_TITLE } from '../config/gameConfig';
import { Dialog } from './Dialog';
import { SettingsPanel } from './SettingsPanel';
import { promptInstall } from '../pwa/registerServiceWorker';

function timeAgo(ts: number | null): string | null {
  if (!ts) return null;
  const mins = Math.round((Date.now() - ts) / 60000);
  if (mins < 1) return 'Saved just now';
  if (mins < 60) return `Saved ${mins} minute${mins === 1 ? '' : 's'} ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `Saved ${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.round(hours / 24);
  return `Saved ${days} day${days === 1 ? '' : 's'} ago`;
}

export function MainMenu(): ReactElement {
  const { store, commands } = useGame();
  const hasSave = useUi(store, (s) => s.hasSave);
  const saveProblem = useUi(store, (s) => s.saveProblem);
  const lastSavedAt = useUi(store, (s) => s.lastSavedAt);
  const pwa = useUi(store, (s) => s.pwa);
  const [dialog, setDialog] = useState<'none' | 'confirm' | 'settings' | 'about'>('none');
  const [busy, setBusy] = useState(false);

  const start = async (fn: () => Promise<void>): Promise<void> => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const onNewGame = (): void => {
    if (hasSave || saveProblem) setDialog('confirm');
    else void start(() => commands.newGame());
  };

  const [titleTop, titleBottom] = GAME_TITLE.split(' ');

  return (
    <div className="menu">
      <div className="menu__scrim" aria-hidden="true" />
      <main className="menu__content">
        <h1 className="menu__title">
          <span>{titleTop}</span>
          <span>{titleBottom}</span>
        </h1>
        <p className="menu__tagline">A tropical plantation, one plot at a time. Till the lowland soil, plant corn, chili and tomatoes, and watch them grow, even while you’re away.</p>
        <nav className="menu__buttons" aria-label="Main menu">
          <button className={`btn ${hasSave ? 'btn--primary' : 'btn--secondary'}`} disabled={!hasSave || busy} onClick={() => void start(() => commands.continueGame())}>
            Continue
          </button>
          <button className={`btn ${hasSave ? 'btn--secondary' : 'btn--primary'}`} disabled={busy} onClick={onNewGame}>
            New game
          </button>
          <div className="menu__row">
            <button className="btn btn--quiet" onClick={() => setDialog('settings')}>
              Settings
            </button>
            <button className="btn btn--quiet" onClick={() => setDialog('about')}>
              About
            </button>
          </div>
        </nav>
        {hasSave && lastSavedAt ? <p className="menu__meta">{timeAgo(lastSavedAt)}</p> : null}
        {(pwa.offlineReady || pwa.canInstall) && (
          <div className="menu__pwa">
            {pwa.offlineReady && <span className="menu__meta">Ready to play offline</span>}
            {pwa.canInstall && (
              <button className="btn btn--quiet btn--small" onClick={() => void promptInstall()}>
                Install app
              </button>
            )}
          </div>
        )}
        {saveProblem && (
          <p className="menu__warning" role="status">
            {saveProblem}
          </p>
        )}
      </main>

      {dialog === 'confirm' && (
        <Dialog
          title="Start a new farm?"
          onClose={() => setDialog('none')}
          actions={
            <>
              <button className="btn btn--secondary" onClick={() => setDialog('none')}>
                Keep my farm
              </button>
              <button
                className="btn btn--danger"
                onClick={() => {
                  setDialog('none');
                  void start(() => commands.newGame());
                }}
              >
                Start new farm
              </button>
            </>
          }
        >
          <p>Your current farm will be replaced. This can’t be undone.</p>
        </Dialog>
      )}
      {dialog === 'settings' && (
        <Dialog title="Settings" onClose={() => setDialog('none')}>
          <SettingsPanel allowImport />
        </Dialog>
      )}
      {dialog === 'about' && (
        <Dialog title={`About ${GAME_TITLE}`} onClose={() => setDialog('none')}>
          <p>
            A cozy 3D farming game set in an Indonesian tropical plantation. This early build covers the first farming loop: tilling, planting, watering, composting and harvesting in the Tropical Lowland.
          </p>
          <p>Highland coffee and tea, the spice garden, the fruit orchard, markets and workers are planned for later updates.</p>
          <p className="hint">Version {APP_VERSION}. All 3D models and sounds are generated in code for this game. Typeface: Plus Jakarta Sans by Tokotype, SIL Open Font License.</p>
        </Dialog>
      )}
    </div>
  );
}
