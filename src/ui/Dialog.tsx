import { useEffect, useRef, type ReactElement, type ReactNode } from 'react';
import { CloseIcon } from './icons';

/** Accessible modal panel used for confirmations, settings and about. */
export function Dialog({ title, onClose, children, actions, wide, headerExtra }: { title: string; onClose: () => void; children: ReactNode; actions?: ReactNode; wide?: boolean; headerExtra?: ReactNode }): ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>('button, [href], input, select')?.focus();
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      previous?.focus?.();
    };
  }, [onClose]);

  return (
    <div className="scrim" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className={`panel dialog${wide ? ' dialog--wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby="dialog-title">
        <div className="dialog__head">
          <h2 id="dialog-title">{title}</h2>
          {headerExtra && <span className="dialog__extra">{headerExtra}</span>}
          <button className="icon-button" onClick={onClose} aria-label="Close">
            <CloseIcon size={20} />
          </button>
        </div>
        <div className="dialog__body">{children}</div>
        {actions && <div className="dialog__actions">{actions}</div>}
      </div>
    </div>
  );
}
