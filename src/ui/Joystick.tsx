import { useEffect, useRef, useState, type PointerEvent, type ReactElement } from 'react';
import { useGame } from '../app/GameContext';
import { useT } from './useT';

const RADIUS = 56;

interface Origin {
  clientX: number;
  clientY: number;
  left: number;
  top: number;
}

/**
 * Floating virtual joystick. Press anywhere in the left zone and drag; the base appears
 * under the thumb. Feeds a normalized vector into the unified input system.
 */
export function Joystick(): ReactElement {
  const { commands } = useGame();
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const pointer = useRef<number | null>(null);
  const t = useT();
  // Hidden mid-walk (for instance when placing starts): stop walking.
  useEffect(() => () => commands.setStick(0, 0), [commands]);

  const update = (e: PointerEvent<HTMLDivElement>, o: Origin): void => {
    let dx = e.clientX - o.clientX;
    let dy = e.clientY - o.clientY;
    const d = Math.hypot(dx, dy);
    if (d > RADIUS) {
      dx = (dx / d) * RADIUS;
      dy = (dy / d) * RADIUS;
    }
    setKnob({ x: dx, y: dy });
    commands.setStick(dx / RADIUS, -dy / RADIUS);
  };

  const end = (): void => {
    pointer.current = null;
    setOrigin(null);
    setKnob({ x: 0, y: 0 });
    commands.setStick(0, 0);
  };

  return (
    <div
      className="joystick-zone"
      aria-label={t('Movement area: press and drag to walk')}
      onPointerDown={(e) => {
        if (pointer.current !== null) return;
        pointer.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        const rect = e.currentTarget.getBoundingClientRect();
        const o = { clientX: e.clientX, clientY: e.clientY, left: e.clientX - rect.left, top: e.clientY - rect.top };
        setOrigin(o);
        update(e, o);
      }}
      onPointerMove={(e) => {
        if (e.pointerId === pointer.current && origin) update(e, origin);
      }}
      onPointerUp={(e) => e.pointerId === pointer.current && end()}
      onPointerCancel={(e) => e.pointerId === pointer.current && end()}
    >
      <div className={`joystick${origin ? ' is-active' : ''}`} data-tour="joystick" style={origin ? { left: origin.left, top: origin.top } : undefined}>
        <div className="joystick__knob" style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
      </div>
    </div>
  );
}
