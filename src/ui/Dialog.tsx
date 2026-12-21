import { useEffect, useRef, type ReactElement, type ReactNode } from 'react';
import { swallowGhostClick } from '../input/ghostClick';
import { CloseIcon } from './icons';
import { useT } from './useT';

/**
 * Accessible modal panel used for confirmations, settings and about. `sheet` (v1.14) docks it
 * down the left side of the screen without dimming the world beside it (the market stall, so
 * the buyers walking up and waiting in line stay in view).
 */
export function Dialog({ title, onClose, children, actions, wide, headerExtra, sheet }: { title: string; onClose: () => void; children: ReactNode; actions?: ReactNode; wide?: boolean; headerExtra?: ReactNode; sheet?: boolean }): ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  const t = useT();
  // The latest close handler, so the setup below runs once per opening. Callers pass a new
  // function on every render; re-running the setup each time used to pull keyboard focus
  // back to the first button several times a second in panels that update live.
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('button, [href], input, select')?.focus();
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closeRef.current();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      previous?.focus?.();
    };
  }, []);

  return (
    <div
      className={`scrim${sheet ? ' scrim--sheet' : ''}`}
      onPointerDown={(e) => {
        if (e.target !== e.currentTarget) return;
        // Closed at the press: the tap's click must not press what was behind the dialog.
        swallowGhostClick(e.pointerId);
        onClose();
      }}
    >
      <div ref={ref} className={`panel dialog${wide ? ' dialog--wide' : ''}${sheet ? ' dialog--sheet' : ''}`} role="dialog" aria-modal="true" aria-labelledby="dialog-title">
        <div className="dialog__head">
          <h2 id="dialog-title">{title}</h2>
          {headerExtra && <span className="dialog__extra">{headerExtra}</span>}
          <button className="icon-button" onClick={onClose} aria-label={t('Close')}>
            <CloseIcon size={20} />
          </button>
        </div>
        <div className="dialog__body scroll-area">{children}</div>
        {actions && <div className="dialog__actions">{actions}</div>}
      </div>
    </div>
  );
}
