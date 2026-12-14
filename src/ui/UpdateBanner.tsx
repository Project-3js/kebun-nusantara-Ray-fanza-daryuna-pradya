import { useState, type ReactElement } from 'react';
import { useGame } from '../app/GameContext';
import { useUi } from '../app/uiStore';
import { applyUpdate } from '../pwa/registerServiceWorker';
import { useT } from './useT';

/** Offers a downloaded new version. The farm is saved before switching. */
export function UpdateBanner(): ReactElement | null {
  const { store, commands } = useGame();
  const t = useT();
  const ready = useUi(store, (s) => s.pwa.updateReady);
  const [busy, setBusy] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  if (!ready || dismissed) return null;
  return (
    <div className="panel update-banner" role="status">
      <span>{t('A new version of the game is ready.')}</span>
      <button
        className="btn btn--primary btn--small"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          void applyUpdate(() => commands.saveNow());
        }}
      >
        {busy ? t('Saving…') : t('Update now')}
      </button>
      <button className="link-button" onClick={() => setDismissed(true)}>
        {t('Later')}
      </button>
    </div>
  );
}
