import type { ReactElement } from 'react';
import { useGame } from '../app/GameContext';
import { useUi, type PanelView } from '../app/uiStore';
import { useT } from './useT';

/** Confirmation before sleeping. Nothing happens until the player chooses Sleep. */
export function SleepPanel({ view }: { view: Extract<PanelView, { kind: 'sleep' }> }): ReactElement {
  const { commands } = useGame();
  const t = useT();
  const span = view.hours > 0 ? (view.minutes ? t('{h} h {m} min', { h: view.hours, m: view.minutes }) : t('{h} h', { h: view.hours })) : t('{m} min', { m: view.minutes });
  return (
    <div className="sleep">
      <p className="sleep__times">
        {t('It’s')} <strong>{view.nowLabel}</strong>. {t('You’ll wake at')} <strong>{view.wakeLabel}</strong>, {t('{span} later.', { span })}
      </p>
      <p className="hint">{t('While you sleep, crops keep growing, rain still waters them, workers keep working, and animals and buildings finish what they’re doing. Nothing is lost.')}</p>
      <div className="button-row sleep__actions">
        <button className="btn btn--secondary" onClick={() => commands.closePanel()}>
          {t('Stay up')}
        </button>
        <button className="btn btn--primary" onClick={() => void commands.sleep()}>
          {t('Sleep')}
        </button>
      </div>
    </div>
  );
}

/** Night falls over the screen while the farmer sleeps (always rendered, so it can fade). */
export function SleepVeil(): ReactElement {
  const { store } = useGame();
  const asleep = useUi(store, (s) => s.sleeping === 'asleep');
  const t = useT();
  return (
    <div className={`sleep-veil${asleep ? ' is-on' : ''}`} aria-hidden={!asleep} role="status">
      {asleep && <span className="sleep-veil__text">{t('Sleeping…')}</span>}
    </div>
  );
}

/**
 * A soft dawn after sleeping, with what changed overnight, see-through enough to show the
 * farmer still in bed. Tap (or wait) to get up.
 */
export function WakeOverlay(): ReactElement | null {
  const { store, commands } = useGame();
  const wake = useUi(store, (s) => s.wake);
  const t = useT();
  if (!wake) return null;
  return (
    <button className="wake" onClick={() => commands.dismissWake()} aria-label={t('Good morning. Tap to continue.')}>
      <span className="wake__card">
        <span className="wake__time">{wake.time}</span>
        <span className="wake__title">{t('Good morning!')}</span>
        {wake.lines.map((l) => (
          <span key={l} className="wake__line">
            {l}
          </span>
        ))}
      </span>
    </button>
  );
}
