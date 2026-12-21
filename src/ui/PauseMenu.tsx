import { useState, type ReactElement } from 'react';
import { useGame } from '../app/GameContext';
import { useUi } from '../app/uiStore';
import { Dialog } from './Dialog';
import { GuideIcon, HammerIcon, JournalIcon, SettingsIcon } from './icons';
import { SettingsPanel } from './SettingsPanel';
import { useT } from './useT';

/**
 * The Menu (v1.12; it was the pause menu): the game waits while it is open. It holds what used
 * to be buttons along the top of the screen (the Guide, the Journal, Build) besides Settings,
 * the tutorial again and saving to the title, so the screen itself stays clear.
 */
export function PauseMenu(): ReactElement {
  const { store, commands } = useGame();
  const badge = useUi(store, (s) => s.journalBadge);
  const level = useUi(store, (s) => s.level);
  const xpRatio = useUi(store, (s) => s.xpRatio);
  const xpInto = useUi(store, (s) => s.xpInto);
  const xpNeeded = useUi(store, (s) => s.xpNeeded);
  const regionName = useUi(store, (s) => s.regionName);
  const saving = useUi(store, (s) => s.saving);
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

  /** Back to the farm, with something open on it. */
  const open = (then: () => void): void => {
    commands.resume();
    then();
  };

  return (
    <Dialog title={t('Menu')} onClose={() => commands.resume()}>
      {/* v1.13: the farmer's level and the save, said in words, here rather than on the screen. */}
      <div className="menu-status">
        <div className="menu-status__level" aria-label={t('Level {level}, {into} of {needed} XP to the next level', { level, into: xpInto, needed: xpNeeded })}>
          <strong>{t('Level {level}', { level })}</strong>
          <span className="menu-status__bar">
            <span style={{ width: `${Math.round(xpRatio * 100)}%` }} />
          </span>
          <span className="menu-status__xp">
            {t('{into} / {needed} XP', { into: xpInto, needed: xpNeeded })}
            <span className="menu-status__xp-more"> {t('to the next level')}</span>
          </span>
        </div>
        <div className="menu-status__save">
          <span>{regionName}</span>
          <span className={`menu-status__saved menu-status__saved--${saving}`}>{saving === 'error' ? t('Last save failed') : saving === 'saving' ? t('Saving…') : t('Saved automatically')}</span>
        </div>
      </div>
      <div className="pause-list">
        <button className="btn btn--primary" onClick={() => commands.resume()}>
          {t('Resume')}
        </button>
        <div className="menu-grid">
          <button className="menu-tile" onClick={() => open(() => commands.openGuide())}>
            <GuideIcon size={24} />
            <span>{t('Guide')}</span>
          </button>
          <button className="menu-tile" onClick={() => open(() => commands.toggleJournal(true))} aria-label={badge ? t('Journal, {n} rewards ready', { n: badge }) : t('Journal')}>
            <JournalIcon size={24} />
            <span>{t('Journal')}</span>
            {badge > 0 && <span className="badge">{badge}</span>}
          </button>
          <button className="menu-tile" onClick={() => open(() => commands.openBuildMenu())}>
            <HammerIcon size={24} />
            <span>{t('Build')}</span>
          </button>
          <button className="menu-tile" onClick={() => setView('settings')}>
            <SettingsIcon size={24} />
            <span>{t('Settings')}</span>
          </button>
        </div>
        <button className="btn btn--secondary" onClick={() => commands.replayTutorial()}>
          {t('Replay the tutorial')}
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
