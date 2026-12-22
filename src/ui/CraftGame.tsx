import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactElement } from 'react';
import { useGame } from '../app/GameContext';
import { useUi, type RecipeView } from '../app/uiStore';
import {
  GRIND,
  GRIND_START,
  POUND,
  POUND_START,
  ROAST,
  ROAST_START,
  TURN,
  TURN_START,
  grindDone,
  grindMove,
  grindProgress,
  grindScore,
  poundDone,
  poundHeight,
  poundProgress,
  poundScore,
  poundTap,
  qualityOf,
  STREAK_EVERY,
  roastDone,
  roastProgress,
  roastScore,
  roastStep,
  turnDone,
  turnLift,
  turnMove,
  turnPaceLabel,
  turnProgress,
  turnScore,
  type CraftKind,
  type CraftQuality,
} from '../crafting/minigames';
import { mark } from '../i18n/i18n';
import { ItemIcon } from './ItemIcon';
import { useT } from './useT';

/**
 * Making a recipe by hand (v1.12): a short task drawn in the building's panel, different in
 * each kind of workshop. The rules live in crafting/minigames; this draws them and feeds them
 * the finger, the mouse or the keys. When the task is done the game makes the batch at once.
 */

const TITLE: Record<CraftKind, string> = {
  pound: mark('Pound it in the lesung'),
  turn: mark('Turn the millstone'),
  grind: mark('Grind it on the cobek'),
  roast: mark('Keep the fire right'),
};

const HOW_TOUCH: Record<CraftKind, string> = {
  pound: mark('Tap when the pestle is at the top.'),
  turn: mark('Go round the stone with your finger. Steady: not too fast.'),
  grind: mark('Swipe left and right across the cobek, in an easy rhythm.'),
  roast: mark('Hold the button to fan the fire. Keep the heat in the green.'),
};

const HOW_KEYS: Record<CraftKind, string> = {
  pound: mark('Click, or press E or Space, when the pestle is at the top.'),
  turn: mark('Drag round the stone with the mouse. Steady: not too fast.'),
  grind: mark('Drag left and right across the cobek, or press ← and → in turn, in an easy rhythm.'),
  roast: mark('Hold the button, E or Space to fan the fire. Keep the heat in the green.'),
};

const RESULT: Record<CraftQuality, string> = {
  great: mark('Perfect! One extra.'),
  good: mark('Well done!'),
  rough: mark('A bit rough, but it’s made.'),
};

type StageProps = { onDone: (score: number) => void };

/** Milliseconds since the stage began, redrawn every frame while it runs. */
function useStageClock(running: boolean): { ms: number; since: (stamp?: number) => number } {
  const start = useRef(0);
  const [ms, setMs] = useState(0);
  useEffect(() => {
    start.current = performance.now();
  }, []);
  useEffect(() => {
    if (!running) return;
    let id = 0;
    const tick = (): void => {
      setMs(performance.now() - start.current);
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [running]);
  // Input is timed by when it happened (the event's time stamp), not when it is handled, so a
  // busy frame does not bunch a finger's moves together.
  const since = useCallback((stamp?: number) => (stamp ?? performance.now()) - start.current, []);
  return { ms, since };
}

/** Keeps the latest callback without re-subscribing listeners. */
function useLatest<T>(value: T): { current: T } {
  const ref = useRef(value);
  useEffect(() => {
    ref.current = value;
  });
  return ref;
}

function Progress({ value }: { value: number }): ReactElement {
  const t = useT();
  return (
    <div className="craft__progress" role="progressbar" aria-label={t('Progress')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
      <span style={{ width: `${Math.round(value * 100)}%` }} />
    </div>
  );
}

// ---------------------------------------------------------------- pound

function PoundStage({ onDone }: StageProps): ReactElement {
  const t = useT();
  const done = useLatest(onDone);
  const [state, setState] = useState(POUND_START);
  const stateRef = useRef(POUND_START);
  const [flash, setFlash] = useState<{ kind: 'hit' | 'miss'; at: number } | null>(null);
  const finished = poundDone(state);
  const { ms, since } = useStageClock(!finished);
  const stage = useRef<HTMLDivElement>(null);
  const tap = useCallback((stamp?: number) => {
    const at = since(stamp);
    const r = poundTap(stateRef.current, at);
    if (r.result === 'ignored') return;
    stateRef.current = r.state;
    setState(r.state);
    setFlash({ kind: r.result, at });
    if (poundDone(r.state)) done.current(poundScore(r.state));
  }, [since, done]);
  useEffect(() => {
    stage.current?.focus();
    const onKey = (e: KeyboardEvent): void => {
      if (e.repeat || !(e.code === 'Space' || e.key === 'e' || e.key === 'E')) return;
      e.preventDefault();
      tap(e.timeStamp);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tap]);
  const slam = flash !== null && ms - flash.at < 140;
  const h = slam ? 0 : poundHeight(ms);
  const top = 18;
  const range = 70;
  const y = top + (1 - h) * range;
  const bandH = (1 - POUND.highFrom) * 150;
  return (
    <div ref={stage} className="craft__stage craft__stage--pound" tabIndex={0} role="button" aria-label={t('Pound')} onPointerDown={(e) => {
      e.preventDefault();
      tap(e.timeStamp);
    }}>
      <svg viewBox="0 0 300 200" aria-hidden="true">
        <rect x="262" y="25" width="14" height="150" rx="7" fill="#efe2c4" />
        <rect x="262" y="25" width="14" height={bandH} rx="7" fill="#f2b632" />
        <path d={`M252 ${25 + (1 - h) * 150} l8 -6 v12z`} fill="#3b3127" />
        <rect x={143} y={y} width="14" height="112" rx="7" fill="#b88454" stroke="#7a5230" strokeWidth="2" />
        <path d="M60 150h180l-14 36H74z" fill="#8a5a33" stroke="#5e3b1f" strokeWidth="3" />
        <ellipse cx="150" cy="150" rx="90" ry="10" fill="#5e3b1f" />
        {Array.from({ length: 9 }, (_, i) => (
          <circle key={i} cx={95 + i * 14} cy={150 - (i % 2) * 3} r={state.hits > i / 2 ? 3.2 : 4.4} fill={state.hits > i / 2 ? '#f7f1dc' : '#d9b65c'} />
        ))}
        {flash && ms - flash.at < 420 && (
          <text x="150" y="40" textAnchor="middle" className={`craft__pop craft__pop--${flash.kind}`}>
            {flash.kind === 'hit' ? t('Thud!') : t('Missed')}
          </text>
        )}
      </svg>
      <Progress value={poundProgress(state)} />
    </div>
  );
}

// ---------------------------------------------------------------- turn

function TurnStage({ onDone }: StageProps): ReactElement {
  const t = useT();
  const done = useLatest(onDone);
  const [state, setState] = useState(TURN_START);
  const stateRef = useRef(TURN_START);
  const [movedAt, setMovedAt] = useState(-1e9);
  const finished = turnDone(state);
  const { ms, since } = useStageClock(!finished);
  const svg = useRef<SVGSVGElement>(null);
  const move = (e: ReactPointerEvent<SVGSVGElement>): void => {
    if (e.type === 'pointermove' && e.buttons === 0 && e.pointerType === 'mouse') return;
    const box = svg.current?.getBoundingClientRect();
    if (!box) return;
    const cx = box.left + box.width / 2;
    const cy = box.top + box.height * (105 / 200);
    const angle = Math.atan2(e.clientY - cy, e.clientX - cx);
    const at = since(e.timeStamp);
    const next = turnMove(stateRef.current, angle, at);
    if (next === stateRef.current) return;
    stateRef.current = next;
    setMovedAt(at);
    setState(next);
    if (turnDone(next)) done.current(turnScore(next));
  };
  const lift = (): void => {
    stateRef.current = turnLift(stateRef.current);
    setState(stateRef.current);
  };
  const moving = ms - movedAt < 300;
  const pace = moving ? state.pace : 0;
  const label = turnPaceLabel(pace);
  const rot = (state.turned * (state.dir || 1) * 180) / Math.PI;
  const circ = 2 * Math.PI * 84;
  const paceX = 40 + Math.min(1, pace / 2) * 220;
  return (
    <div className="craft__stage craft__stage--turn">
      <svg
        ref={svg}
        viewBox="0 0 300 200"
        role="img"
        aria-label={t('Millstone')}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e);
        }}
        onPointerMove={move}
        onPointerUp={lift}
        onPointerCancel={lift}
      >
        <circle cx="150" cy="105" r="84" fill="none" stroke="#efe2c4" strokeWidth="6" />
        <circle cx="150" cy="105" r="84" fill="none" stroke="#f2b632" strokeWidth="6" strokeDasharray={`${turnProgress(state) * circ} ${circ}`} transform="rotate(-90 150 105)" />
        <circle cx="150" cy="108" r="72" fill="#8f8a80" />
        <g transform={`rotate(${rot} 150 105)`}>
          <circle cx="150" cy="105" r="68" fill="#a7a197" stroke="#6f6a61" strokeWidth="3" />
          <circle cx="150" cy="105" r="12" fill="#6f6a61" />
          <path d="M150 45v20M150 145v20M90 105h20M190 105h20" stroke="#8a847a" strokeWidth="3" />
          <rect x="196" y="98" width="30" height="14" rx="7" fill="#8a5a33" />
          <circle cx="222" cy="105" r="10" fill="#b88454" stroke="#5e3b1f" strokeWidth="2" />
        </g>
        <rect x="40" y="188" width="220" height="7" rx="3.5" fill="#efe2c4" />
        <rect x={40 + (TURN.slowest / 2) * 220} y="188" width={((TURN.fastest - TURN.slowest) / 2) * 220} height="7" fill="#7fbf5a" />
        <circle cx={paceX} cy="191.5" r="6" fill="#3b3127" />
      </svg>
      <p className={`craft__pace craft__pace--${label}`}>{label === 'fast' ? t('Too fast: the flour spills!') : label === 'slow' ? t('Keep turning…') : t('Steady, good!')}</p>
      <Progress value={turnProgress(state)} />
    </div>
  );
}

// ---------------------------------------------------------------- grind

function GrindStage({ onDone }: StageProps): ReactElement {
  const t = useT();
  const done = useLatest(onDone);
  const [state, setState] = useState(GRIND_START);
  const stateRef = useRef(GRIND_START);
  const [x, setX] = useState(0.5);
  const finished = grindDone(state);
  const { since } = useStageClock(!finished);
  const svg = useRef<SVGSVGElement>(null);
  const push = useCallback(
    (to: number, stamp?: number) => {
      setX(to);
      const next = grindMove(stateRef.current, to, since(stamp));
      if (next === stateRef.current) return;
      stateRef.current = next;
      setState(next);
      if (grindDone(next)) done.current(grindScore(next));
    },
    [since, done],
  );
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.repeat) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') push(0, e.timeStamp);
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') push(1, e.timeStamp);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [push]);
  const move = (e: ReactPointerEvent<SVGSVGElement>): void => {
    if (e.type === 'pointermove' && e.buttons === 0 && e.pointerType === 'mouse') return;
    const box = svg.current?.getBoundingClientRect();
    if (!box) return;
    const left = box.left + box.width * (40 / 300);
    const width = box.width * (220 / 300);
    push(Math.min(1, Math.max(0, (e.clientX - left) / width)), e.timeStamp);
  };
  const p = grindProgress(state);
  const px = 40 + x * 220;
  const chunks = Math.round(10 * (1 - p));
  return (
    <div className="craft__stage craft__stage--grind">
      <svg
        ref={svg}
        viewBox="0 0 300 200"
        role="img"
        aria-label={t('Cobek')}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e);
        }}
        onPointerMove={move}
      >
        <rect x="40" y="40" width={300 * GRIND.edge * 0.73} height="8" rx="4" fill={state.side === -1 ? '#f2b632' : '#efe2c4'} />
        <rect x={260 - 300 * GRIND.edge * 0.73} y="40" width={300 * GRIND.edge * 0.73} height="8" rx="4" fill={state.side === 1 ? '#f2b632' : '#efe2c4'} />
        <ellipse cx="150" cy="150" rx="126" ry="40" fill="#4a4540" />
        <ellipse cx="150" cy="140" rx="116" ry="30" fill="#5c5650" />
        <ellipse cx="150" cy="142" rx={60 + p * 40} ry={12 + p * 8} fill="#c0392b" opacity={0.35 + p * 0.55} />
        {Array.from({ length: chunks }, (_, i) => (
          <circle key={i} cx={90 + ((i * 37) % 120)} cy={134 + ((i * 13) % 14)} r="5" fill={i % 3 === 0 ? '#e65a3a' : '#c0392b'} />
        ))}
        <g transform={`rotate(${(x - 0.5) * 30} ${px} 140)`}>
          <rect x={px - 9} y="66" width="18" height="78" rx="9" fill="#6f6a61" stroke="#3b3127" strokeWidth="2" />
        </g>
      </svg>
      <p className={`craft__pace craft__pace--${state.last ?? 'none'}`}>
        {state.last === 'rushed' ? t('Too fast: it splashes!') : state.last === 'slow' ? t('A little quicker.') : state.last === 'good' ? t('Good rhythm!') : t('Push it to one side, then the other.')}
      </p>
      <Progress value={p} />
    </div>
  );
}

// ---------------------------------------------------------------- roast

function RoastStage({ onDone }: StageProps): ReactElement {
  const t = useT();
  const done = useLatest(onDone);
  const [state, setState] = useState(ROAST_START);
  const stateRef = useRef(ROAST_START);
  const holding = useRef(false);
  const [held, setHeld] = useState(false);
  const [ms, setMs] = useState(0);
  // The fire is stepped every frame while the task runs.
  useEffect(() => {
    const start = performance.now();
    let prev = start;
    let id = 0;
    const tick = (): void => {
      const now = performance.now();
      const next = roastStep(stateRef.current, now - prev, holding.current, now - start);
      prev = now;
      stateRef.current = next;
      setState(next);
      setMs(now - start);
      if (roastDone(next)) done.current(roastScore(next));
      else id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [done]);
  const hold = useCallback((on: boolean) => {
    holding.current = on;
    setHeld(on);
  }, []);
  useEffect(() => {
    const down = (e: KeyboardEvent): void => {
      if (!(e.code === 'Space' || e.key === 'e' || e.key === 'E')) return;
      e.preventDefault();
      hold(true);
    };
    const up = (e: KeyboardEvent): void => {
      if (!(e.code === 'Space' || e.key === 'e' || e.key === 'E')) return;
      e.preventDefault();
      hold(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [hold]);
  const heat = state.heat;
  const burning = heat >= ROAST.burnAt;
  const gy = (v: number): number => 180 - v * 160;
  const flame = 8 + heat * 44;
  return (
    <div className="craft__stage craft__stage--roast">
      <svg viewBox="0 0 300 200" role="img" aria-label={t('Heat {n}%', { n: Math.round(heat * 100) })}>
        <rect x="24" y="20" width="16" height="160" rx="8" fill="#efe2c4" />
        <rect x="24" y={gy(ROAST.highest)} width="16" height={gy(ROAST.lowest) - gy(ROAST.highest)} fill="#7fbf5a" />
        <rect x="24" y="20" width="16" height={gy(ROAST.burnAt) - 20} rx="8" fill="#e06a4e" opacity="0.55" />
        <path d={`M44 ${gy(heat)} l9 -6 v12z`} fill="#3b3127" />
        <rect x="96" y="160" width="158" height="30" rx="6" fill="#8a5a33" />
        <rect x="104" y="156" width="142" height="8" rx="3" fill="#5e3b1f" />
        {[0, 1, 2, 3].map((i) => (
          <path key={i} d={`M${130 + i * 30} 158 q-9 ${-flame * 0.5} 0 ${-flame} q9 ${flame * 0.5} 0 ${flame}z`} fill={i % 2 ? '#f7c948' : '#f08a24'} opacity={0.75 + 0.25 * Math.sin(ms / 90 + i)} />
        ))}
        <path d="M80 94h190q-12 34-95 34t-95-34z" fill="#3b3127" />
        <path d="M262 98l28-8" stroke="#3b3127" strokeWidth="6" strokeLinecap="round" />
        <ellipse cx="175" cy="94" rx="88" ry="9" fill="#222" />
        {Array.from({ length: 7 }, (_, i) => (
          <circle key={i} cx={128 + i * 15} cy={92 - (i % 2) * 2} r="5" fill={burning ? '#3a2a1e' : state.cooked > (i + 1) * 400 ? '#9a6a35' : '#d9b65c'} />
        ))}
        {burning && <path d="M150 70q-8-12 0-24t0-24M190 70q-8-12 0-24t0-24" stroke="#7d7d7d" strokeWidth="5" fill="none" opacity="0.6" />}
        {burning && (
          <text x="175" y="26" textAnchor="middle" className="craft__pop craft__pop--miss">
            {t('Burning!')}
          </text>
        )}
      </svg>
      <button
        className={`btn btn--primary craft__fan${held ? ' is-held' : ''}`}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          hold(true);
        }}
        onPointerUp={() => hold(false)}
        onPointerCancel={() => hold(false)}
        onContextMenu={(e) => e.preventDefault()}
      >
        {t('Hold to fan the fire')}
      </button>
      <Progress value={roastProgress(state)} />
    </div>
  );
}

const STAGES: Record<CraftKind, (p: StageProps) => ReactElement> = { pound: PoundStage, turn: TurnStage, grind: GrindStage, roast: RoastStage };

/** The task for one recipe, then what came of it. */
export function CraftGame({ buildingId, recipe, onClose }: { buildingId: string; recipe: RecipeView; onClose: () => void }): ReactElement {
  const { commands, store } = useGame();
  const device = useUi(store, (s) => s.inputDevice);
  const streak = useUi(store, (s) => s.craftStreak);
  const t = useT();
  const [round, setRound] = useState(0);
  const [result, setResult] = useState<CraftQuality | null>(null);
  const Stage = STAGES[recipe.craft];
  const finish = useCallback(
    (score: number) => {
      const quality = qualityOf(score);
      setResult(quality);
      commands.makeByHand(buildingId, recipe.id, quality);
    },
    [commands, buildingId, recipe.id],
  );
  return (
    <section className={`craft craft--${recipe.craft}`} aria-label={t(TITLE[recipe.craft])}>
      <header className="craft__head">
        <ItemIcon itemId={recipe.output.itemId} color={recipe.output.color} size={30} />
        <div>
          <h3>{t(TITLE[recipe.craft])}</h3>
          <p>{recipe.output.name}</p>
        </div>
      </header>
      {result === null ? (
        <>
          <p className="craft__how">{t(device === 'touch' ? HOW_TOUCH[recipe.craft] : HOW_KEYS[recipe.craft])}</p>
          <Stage key={round} onDone={finish} />
          <button className="link-button" onClick={onClose}>
            {t('Stop')}
          </button>
        </>
      ) : (
        <div className={`craft__result craft__result--${result}`} role="status">
          <p className="craft__verdict">{t(RESULT[result])}</p>
          <p className="craft__made">
            <ItemIcon itemId={recipe.output.itemId} color={recipe.output.color} size={26} />+{recipe.output.quantity + (result === 'great' ? 1 + streak.bonus : 0)} {recipe.output.name}
          </p>
          {/* v1.13: perfect batches in a row; every third gives one more. */}
          <p className={`craft__streak${streak.bonus > 0 ? ' is-bonus' : ''}`} aria-label={t('Perfect in a row: {n}', { n: streak.count })}>
            <span className="craft__streak-dots" aria-hidden="true">
              {Array.from({ length: STREAK_EVERY }, (_, i) => (
                <span key={i} className={i < (streak.count === 0 ? 0 : ((streak.count - 1) % STREAK_EVERY) + 1) ? 'is-on' : ''} />
              ))}
            </span>
            {streak.bonus > 0
              ? t('{n} perfect in a row: one more for the streak!', { n: streak.count })
              : streak.count > 0
                ? t('Perfect in a row: {n}. {left} more for a bonus.', { n: streak.count, left: STREAK_EVERY - (streak.count % STREAK_EVERY) })
                : t('Three perfect in a row earn a bonus.')}
          </p>
          <div className="button-row">
            <button
              className="btn btn--primary btn--small"
              disabled={!recipe.canHandMake}
              title={recipe.handReason}
              onClick={() => {
                setResult(null);
                setRound((r) => r + 1);
              }}
            >
              {t('Make another')}
            </button>
            <button className="btn btn--secondary btn--small" onClick={onClose}>
              {t('Done')}
            </button>
          </div>
          {!recipe.canHandMake && recipe.handReason && <p className="hint">{recipe.handReason}</p>}
        </div>
      )}
    </section>
  );
}
