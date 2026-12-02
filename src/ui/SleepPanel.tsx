import type { ReactElement } from 'react';
import { useGame } from '../app/GameContext';
import { useUi, type PanelView } from '../app/uiStore';

/** Confirmation before sleeping. Nothing happens until the player chooses Sleep. */
export function SleepPanel({ view }: { view: Extract<PanelView, { kind: 'sleep' }> }): ReactElement {
  const { commands } = useGame();
  const span = view.hours > 0 ? `${view.hours} h${view.minutes ? ` ${view.minutes} min` : ''}` : `${view.minutes} min`;
  return (
    <div className="sleep">
      <p className="sleep__times">
        It’s <strong>{view.nowLabel}</strong>. You’ll wake at <strong>{view.wakeLabel}</strong>, {span} later.
      </p>
      <p className="hint">While you sleep, crops keep growing, rain still waters them, workers keep working, and animals and buildings finish what they’re doing. Nothing is lost.</p>
      <div className="button-row sleep__actions">
        <button className="btn btn--secondary" onClick={() => commands.closePanel()}>
          Stay up
        </button>
        <button className="btn btn--primary" onClick={() => void commands.sleep()}>
          Sleep
        </button>
      </div>
    </div>
  );
}

/** A soft dawn screen after sleeping, with what changed overnight. Tap to continue. */
export function WakeOverlay(): ReactElement | null {
  const { store, commands } = useGame();
  const wake = useUi(store, (s) => s.wake);
  if (!wake) return null;
  return (
    <button className="wake" onClick={() => commands.dismissWake()} aria-label="Good morning. Tap to continue.">
      <span className="wake__time">{wake.time}</span>
      <span className="wake__title">Good morning!</span>
      {wake.lines.map((l) => (
        <span key={l} className="wake__line">
          {l}
        </span>
      ))}
    </button>
  );
}
