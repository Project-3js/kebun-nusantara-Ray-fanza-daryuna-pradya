import { useState, type ReactElement } from 'react';
import { useGame } from '../app/GameContext';
import { useUi } from '../app/uiStore';
import { APP_VERSION, GAME_TITLE } from '../config/gameConfig';
import { LANGUAGES, LANGUAGE_NAMES } from '../i18n/i18n';
import { Dialog } from './Dialog';
import { SettingsPanel } from './SettingsPanel';
import { promptInstall } from '../pwa/registerServiceWorker';
import { useT } from './useT';

function timeAgo(ts: number | null, t: ReturnType<typeof useT>): string | null {
  if (!ts) return null;
  const mins = Math.round((Date.now() - ts) / 60000);
  if (mins < 1) return t('Saved just now');
  if (mins < 60) return mins === 1 ? t('Saved 1 minute ago') : t('Saved {n} minutes ago', { n: mins });
  const hours = Math.round(mins / 60);
  if (hours < 24) return hours === 1 ? t('Saved 1 hour ago') : t('Saved {n} hours ago', { n: hours });
  const days = Math.round(hours / 24);
  return days === 1 ? t('Saved 1 day ago') : t('Saved {n} days ago', { n: days });
}

/** The language switch on the title screen, so a new player can change it before starting. */
function LanguageSwitch(): ReactElement {
  const { store, commands } = useGame();
  const t = useT();
  const current = useUi(store, (s) => s.settings.language);
  return (
    <div className="segmented segmented--small menu__language" role="radiogroup" aria-label={t('Language')}>
      {LANGUAGES.map((l) => (
        <button key={l} role="radio" lang={l} aria-checked={current === l} className={current === l ? 'is-on' : ''} onClick={() => void commands.updateSettings({ language: l })}>
          {LANGUAGE_NAMES[l]}
        </button>
      ))}
    </div>
  );
}

export function MainMenu(): ReactElement {
  const { store, commands } = useGame();
  const t = useT();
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
      <LanguageSwitch />
      <main className="menu__content">
        <h1 className="menu__title">
          <span>{titleTop}</span>
          <span>{titleBottom}</span>
        </h1>
        <p className="menu__tagline">{t('A tropical plantation, one plot at a time. Till the lowland soil, plant corn, chili and tomatoes, and watch them grow, even while you’re away.')}</p>
        <nav className="menu__buttons" aria-label={t('Main menu')}>
          <button className={`btn ${hasSave ? 'btn--primary' : 'btn--secondary'}`} disabled={!hasSave || busy} onClick={() => void start(() => commands.continueGame())}>
            {t('Continue')}
          </button>
          <button className={`btn ${hasSave ? 'btn--secondary' : 'btn--primary'}`} disabled={busy} onClick={onNewGame}>
            {t('New game')}
          </button>
          <div className="menu__row">
            <button className="btn btn--quiet" onClick={() => setDialog('settings')}>
              {t('Settings')}
            </button>
            <button className="btn btn--quiet" onClick={() => setDialog('about')}>
              {t('About')}
            </button>
          </div>
        </nav>
        {hasSave && lastSavedAt ? <p className="menu__meta">{timeAgo(lastSavedAt, t)}</p> : null}
        {(pwa.offlineReady || pwa.canInstall) && (
          <div className="menu__pwa">
            {pwa.offlineReady && <span className="menu__meta">{t('Ready to play offline')}</span>}
            {pwa.canInstall && (
              <button className="btn btn--quiet btn--small" onClick={() => void promptInstall()}>
                {t('Install app')}
              </button>
            )}
          </div>
        )}
        {saveProblem && (
          <p className="menu__warning" role="status">
            {t(saveProblem)}
          </p>
        )}
      </main>

      {dialog === 'confirm' && (
        <Dialog
          title={t('Start a new farm?')}
          onClose={() => setDialog('none')}
          actions={
            <>
              <button className="btn btn--secondary" onClick={() => setDialog('none')}>
                {t('Keep my farm')}
              </button>
              <button
                className="btn btn--danger"
                onClick={() => {
                  setDialog('none');
                  void start(() => commands.newGame());
                }}
              >
                {t('Start new farm')}
              </button>
            </>
          }
        >
          <p>{t('Your current farm will be replaced. This can’t be undone.')}</p>
        </Dialog>
      )}
      {dialog === 'settings' && (
        <Dialog title={t('Settings')} onClose={() => setDialog('none')}>
          <SettingsPanel allowImport />
        </Dialog>
      )}
      {dialog === 'about' && (
        <Dialog title={t('About {title}', { title: GAME_TITLE })} onClose={() => setDialog('none')}>
          <p>{t('A cozy 3D farming game set in an Indonesian tropical plantation. Grow crops in four regions, from the lowland fields to highland coffee and tea, the spice garden and the fruit orchard.')}</p>
          <p>{t('Sell at the market, fill village orders, make sambal and flour, keep hens and goats, hire helpers, chop wood, and rest in the farmhouse at night. Your farm keeps growing while the game is closed.')}</p>
          <p className="hint">{t('Version {version}. All 3D models and sounds are generated in code for this game. Typeface: Plus Jakarta Sans by Tokotype, SIL Open Font License.', { version: APP_VERSION })}</p>
        </Dialog>
      )}
    </div>
  );
}
