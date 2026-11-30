import { useEffect, useState, type ReactElement } from 'react';
import { RotateIcon } from './icons';

/** Asks phone players to turn the device sideways; the game is designed landscape-first. */
export function RotateHint(): ReactElement | null {
  const query = '(orientation: portrait) and (pointer: coarse)';
  const [portrait, setPortrait] = useState(() => typeof matchMedia === 'function' && matchMedia(query).matches);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const mq = matchMedia(query);
    const onChange = (): void => setPortrait(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  if (!portrait) return null;
  return (
    <div className="rotate-hint" role="alert">
      <RotateIcon size={56} />
      <p>Turn your phone sideways to play.</p>
    </div>
  );
}
