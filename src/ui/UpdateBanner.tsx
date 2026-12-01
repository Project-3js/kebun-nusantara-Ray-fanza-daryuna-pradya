import { useState, type ReactElement } from 'react';
import { useGame } from '../app/GameContext';
import { useUi } from '../app/uiStore';
import { applyUpdate } from '../pwa/registerServiceWorker';

/** Offers a downloaded new version. The farm is saved before switching. */
export function UpdateBanner(): ReactElement | null {
  const { store, commands } = useGame();
  const ready = useUi(store, (s) => s.pwa.updateReady);
  const [busy, setBusy] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  if (!ready || dismissed) return null;
  return (
    <div className="panel update-banner" role="status">
      <span>A new version of the game is ready.</span>
      <button
        className="btn btn--primary btn--small"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void applyUpdate(() => commands.saveNow());
        }}
      >
        {busy ? 'Saving…' : 'Update now'}
      </button>
      <button className="link-button" onClick={() => setDismissed(true)}>
        Later
      </button>
    </div>
  );
}
