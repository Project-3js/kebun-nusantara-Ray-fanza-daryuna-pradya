import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactElement } from 'react';
import { useGame } from '../app/GameContext';
import { useUi, type UiSnapshot, type UiStore } from '../app/uiStore';
import { TOOLS, type ToolId } from '../farming/farming';
import { BackpackIcon, CloseIcon, CloudIcon, DropIcon, MenuIcon, MoonIcon, RainIcon, RotateArrowIcon, SunIcon, TipIcon, ToolIcon, AutoIcon, RainySeasonIcon, DrySeasonIcon } from './icons';
import { Coins, FacilityPanel } from './FacilityPanel';
import { Joystick } from './Joystick';
import { TutorialCard, TutorialCoach } from './TutorialCoach';
import { ItemIcon } from './ItemIcon';
import { SEASON_ABOUT, SEASON_NAMES } from '../config/seasons';
import { useT } from './useT';
import { swallowGhostClick } from '../input/ghostClick';
import { mark } from '../i18n/i18n';
import { sowHole, sowMarker } from '../crafting/minigames';
import { TOOL_HELP, TOOL_LABEL, toolHintKey } from './toolHelp';


function TopBar(): ReactElement {
  const { store, commands } = useGame();
  const used = useUi(store, (s) => s.backpackUsed);
  const capacity = useUi(store, (s) => s.backpackCapacity);
  const saving = useUi(store, (s) => s.saving);
  const coins = useUi(store, (s) => s.coins);
  const level = useUi(store, (s) => s.level);
  const xpRatio = useUi(store, (s) => s.xpRatio);
  const xpInto = useUi(store, (s) => s.xpInto);
  const xpNeeded = useUi(store, (s) => s.xpNeeded);
  const regionName = useUi(store, (s) => s.regionName);
  const badge = useUi(store, (s) => s.journalBadge);
  const t = useT();
  return (
    <div className="topbar">
      <div className="topbar__left" data-tour="status">
        <div className="level-pill" style={{ '--xp': xpRatio.toFixed(3) } as CSSProperties} aria-label={t('Level {level}, {into} of {needed} XP to the next level', { level, into: xpInto, needed: xpNeeded })} title={`${xpInto} / ${xpNeeded} XP`}>
          <span className="level-pill__num">{level}</span>
          <span className="level-pill__bar">
            <span style={{ width: `${Math.round(xpRatio * 100)}%` }} />
          </span>
        </div>
        <div className="region-pill">
          <span className="region-pill__name">{regionName}</span>
          <span className={`save-dot save-dot--${saving}`} title={saving === 'error' ? t('Last save failed') : t('Progress saves automatically')} />
        </div>
        <div className="coin-pill">
          <Coins amount={coins} />
        </div>
        <EnvChip />
      </div>
      {/* v1.12: only the backpack stays up here; the Guide, the Journal, Build, Settings and the
          rest are in the Menu, which also pauses the game. */}
      <div className="topbar__actions">
        <button className="hud-button" data-tour="backpack" onClick={() => commands.toggleBackpack()} aria-label={t('Backpack, {used} of {capacity} slots used', { used, capacity })}>
          <BackpackIcon size={22} />
          <span className="hud-button__count">
            {used}/{capacity}
          </span>
        </button>
        <button className="hud-button" data-tour="menu" onClick={() => commands.pause()} aria-label={badge ? t('Menu, {n} rewards ready', { n: badge }) : t('Menu')}>
          <MenuIcon size={22} />
          {badge > 0 && <span className="badge">{badge}</span>}
        </button>
      </div>
    </div>
  );
}

const PERIOD_LABEL = { morning: mark('Morning'), afternoon: mark('Afternoon'), evening: mark('Evening'), night: mark('Night') } as const;

function EnvChip(): ReactElement {
  const { store } = useGame();
  const env = useUi(store, (s) => s.env);
  const t = useT();
  // v1.9: a tap explains the pill (phones have no hover titles); it closes by itself.
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const id = window.setTimeout(() => setOpen(false), 8000);
    return () => window.clearTimeout(id);
  }, [open]);
  const icon = env.weather === 'rain' ? <RainIcon size={18} /> : env.weather === 'cloudy' ? <CloudIcon size={18} /> : env.period === 'night' ? <MoonIcon size={18} /> : <SunIcon size={18} />;
  const period = t(PERIOD_LABEL[env.period]);
  const sky = env.weather === 'rain' ? t('raining') : env.weather === 'cloudy' ? t('cloudy') : env.period === 'night' ? t('clear') : t('sunny');
  const label = `${period}, ${sky}`;
  const season = env.season;
  const seasonName = t(SEASON_NAMES[season.id]);
  const seasonLabel = t('{season}, day {day} of {days}', { season: seasonName, day: season.day, days: season.days });
  return (
    <div className="env-wrap">
      <button type="button" className="env-pill" aria-label={`${seasonLabel}. ${env.time}, ${label}`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className={`env-pill__season env-pill__season--${season.id}`} title={season.next}>
          {season.id === 'rainy' ? <RainySeasonIcon size={18} /> : <DrySeasonIcon size={18} />}
          <span className="env-pill__season-name">{seasonName}</span>
          <span className="env-pill__season-day">{t('day {day}/{days}', { day: season.day, days: season.days })}</span>
        </span>
        <span className="env-pill__weather" title={env.next ?? undefined}>
          {icon}
          <span className="env-pill__time">{env.time}</span>
          <span className="env-pill__label">{label}</span>
        </span>
      </button>
      {open && (
        <div className="panel env-tip" role="status" onClick={() => setOpen(false)}>
          <p className="env-tip__title">
            {season.id === 'rainy' ? <RainySeasonIcon size={16} /> : <DrySeasonIcon size={16} />} {seasonLabel}
          </p>
          <p>{t(SEASON_ABOUT[season.id])}</p>
          <p className="env-tip__soft">{season.next}</p>
          <p className="env-tip__sky">
            {icon}
            <span>
              {env.time}, {label}
              {env.next ? ` · ${env.next}` : ''}
            </span>
          </p>
        </div>
      )}
    </div>
  );
}

function PlacementBar(): ReactElement | null {
  const { store, commands } = useGame();
  const placing = useUi(store, (s) => s.placing);
  const touch = useUi(store, (s) => s.inputDevice === 'touch');
  const t = useT();
  if (!placing) return null;
  return (
    <div className={`panel placement${placing.valid ? ' is-valid' : ' is-invalid'}`} role="region" aria-label={t('Placement')}>
      <p className="placement__title">{placing.moving ? t('Moving: {name}', { name: placing.name }) : t('Placing: {name}', { name: placing.name })}</p>
      <p className="placement__status">{placing.reason}</p>
      {/* Shown until the player has put the preview somewhere once. */}
      {!placing.anchored && <p className="placement__hint">{touch ? t('Drag on the screen to move it. The joystick walks; two fingers turn the camera.') : t('Click the ground to put it there, or walk with it.')}</p>}
      <div className="button-row">
        <button className="btn btn--secondary btn--small" onClick={() => commands.rotatePlacement()} aria-label={t('Rotate')}>
          <RotateArrowIcon size={18} /> {t('Turn')}
        </button>
        <button className="btn btn--primary btn--small" disabled={!placing.valid} onClick={() => commands.confirmPlacement()}>
          {t('Place')}
        </button>
        <button className="btn btn--quiet btn--small" onClick={() => commands.cancelPlacement()}>
          {t('Cancel')}
        </button>
      </div>
    </div>
  );
}

function StatsOverlay(): ReactElement | null {
  const { store } = useGame();
  const stats = useUi(store, (s) => s.stats);
  const t = useT();
  if (!stats) return null;
  return (
    <div className="stats" aria-label={t('Performance')}>
      {stats.fps} fps, {stats.calls} draws, {Math.round(stats.triangles / 1000)}k tris, {stats.scale}× res
    </div>
  );
}

/**
 * The quest and what to do next, in one small card (v1.10: it replaced the bigger quest card and
 * the suggestion tips that popped up beside it, so the screen stays clearer and the next step is
 * always there). After a while with nothing done, the card nudges instead of a new tip appearing.
 */
function QuestTracker(): ReactElement | null {
  const { store, commands } = useGame();
  const q = useUi(store, (s) => s.tracker);
  const tutorial = useUi(store, (s) => s.tutorial);
  const next = useUi(store, (s) => s.nextStep);
  const hint = useUi(store, (s) => s.hint);
  const t = useT();
  const nudge = hint?.kind === 'suggest';
  const step = nudge ? hint : next;
  if (tutorial || (!q && !step)) return null;
  return (
    <section className={`panel tracker${q?.done ? ' is-ready' : ''}${nudge ? ' is-nudge' : ''}`} aria-label={t('Current quest')}>
      {q && (
        <p className="tracker__quest">
          <span className="tracker__kicker">{t('Main quest')}</span> <b className="tracker__title">{q.title}</b> · {q.objective} <strong>{q.current}/{q.target}</strong>
        </p>
      )}
      {q?.done ? (
        <button className="btn btn--primary btn--small" onClick={() => commands.claimMainQuest(q.id)}>
          {t('Claim reward')}
        </button>
      ) : (
        step && (
          <div className="tracker__next" aria-live="polite">
            <p>
              <span className="tracker__arrow" aria-hidden="true">
                ➜
              </span>
              <span className="sr-only">{t('Next step')}: </span>
              {step.text}
            </p>
            {step.placeId && (
              <button className="btn btn--secondary btn--small" onClick={(e) => { e.currentTarget.blur(); commands.showPlace(step.placeId!); }}>
                {t('Show it')}
              </button>
            )}
          </div>
        )
      )}
    </section>
  );
}

function PlotCard(): ReactElement | null {
  const { store } = useGame();
  const card = useUi(store, (s) => s.plotCard);
  // The backpack opens over the same corner; showing both would overlap.
  const backpackOpen = useUi(store, (s) => s.backpackOpen);
  // While sowing, the row of holes takes its place (v1.12).
  const sowing = useUi(store, (s) => s.sowing !== null);
  const t = useT();
  if (!card || backpackOpen || sowing) return null;
  return (
    <section className={`panel plot-card${card.ready ? ' is-ready' : ''}${card.detailExtra ? ' plot-card--rich' : ''}`} aria-label={card.label ? t(card.label) : t('Plot details')}>
      <h2 className="plot-card__title">{card.title}</h2>
      <p className="plot-card__detail">{card.detail}</p>
      {card.lines && card.lines.length > 0 && (
        <ul className="plot-card__lines">
          {card.lines.map((l) => (
            <li key={l.text} className={[l.tone ? `is-${l.tone}` : '', l.extra ? 'is-extra' : ''].join(' ').trim() || undefined}>
              {l.tone === 'ok' ? '✓ ' : l.tone === 'missing' ? '✗ ' : ''}
              {l.text}
            </li>
          ))}
        </ul>
      )}
      {card.progress !== null && (
        <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(card.progress * 100)}>
          <div className="progress__fill" style={{ width: `${Math.round(card.progress * 100)}%` }} />
        </div>
      )}
      {card.watered !== null && (
        <div className="chips">
          <span className={`chip${card.watered ? ' is-on' : ''}`}>
            <DropIcon size={14} /> {card.rain ? t('Watered by rain') : card.watered ? t('Watered') : t('Not watered')}
          </span>
          <span className={`chip${card.fertilized ? ' is-on' : ''}`}>{card.fertilized ? t('Composted') : t('No compost')}</span>
        </div>
      )}
    </section>
  );
}

function Toolbar(): ReactElement {
  const { store, commands } = useGame();
  const tool = useUi(store, (s) => s.tool);
  const seeds = useUi(store, (s) => s.seedOptions);
  const selectedSeed = useUi(store, (s) => s.selectedSeedCropId);
  const fertilizer = useUi(store, (s) => s.fertilizerCount);
  const canWater = useUi(store, (s) => s.canWater);
  const canCapacity = useUi(store, (s) => s.canCapacity);
  const device = useUi(store, (s) => s.inputDevice);
  const t = useT();
  const [pickerOpen, setPickerOpen] = useState(false);
  const seed = seeds.find((s) => s.cropId === selectedSeed) ?? seeds[0];
  const wrap = useRef<HTMLDivElement>(null);
  const settings = useUi(store, (s) => s.settings);
  // v1.10: what a tool is for, the first time it is chosen and on a long press.
  const [tip, setTip] = useState<ToolId | null>(null);
  const press = useRef<{ timer: number; long: boolean }>({ timer: 0, long: false });
  useEffect(() => {
    if (!tip) return;
    const timer = window.setTimeout(() => setTip(null), 6000);
    return () => window.clearTimeout(timer);
  }, [tip]);
  const explainOnce = (id: ToolId): void => {
    const key = toolHintKey(id);
    if (!settings.hints || settings.hintsSeen.includes(key)) {
      setTip(null);
      return;
    }
    setTip(id);
    void commands.updateSettings({ hintsSeen: [...settings.hintsSeen, key] });
  };
  const helpText = (id: ToolId): string => t(TOOL_HELP[id].text, { n: TOOL_HELP[id].n ?? 0 });
  // v1.10: the seed list closes when the player touches anything else.
  useEffect(() => {
    if (!pickerOpen) return;
    const away = (e: PointerEvent): void => {
      if (wrap.current && e.target instanceof Node && !wrap.current.contains(e.target)) setPickerOpen(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [pickerOpen]);

  return (
    <div className="toolbar-wrap" ref={wrap}>
      {tip && !(tip === 'seeds' && pickerOpen) && (
        <div className="panel tool-tip" role="status">
          <b>{tip === 'seeds' && seed ? seed.name : t(TOOL_LABEL[tip])}</b> {helpText(tip)}
        </div>
      )}
      {pickerOpen && (
        <div className="panel seed-picker" role="menu" aria-label={t('Choose seeds')}>
          <p className="seed-picker__title">{t('Which seeds to plant?')}</p>
          {seeds.length === 0 && <p className="hint">{t('No seeds. Take free corn seeds from the crate by the gate.')}</p>}
          {seeds.map((s) => (
            <button
              key={s.cropId}
              role="menuitemradio"
              aria-checked={s.cropId === seed?.cropId}
              className={`seed-option${s.cropId === seed?.cropId ? ' is-on' : ''}`}
              onClick={() => {
                commands.selectSeed(s.cropId);
                setPickerOpen(false);
              }}
            >
              <ItemIcon itemId={s.cropId} color={s.color} size={26} />
              <span>{s.name}</span>
              <span className="seed-option__qty">{s.quantity}</span>
            </button>
          ))}
          <p className="seed-picker__more">{t('More kinds of seeds are sold at the market stall.')}</p>
        </div>
      )}
      <div className="toolbar" role="toolbar" aria-label={t('Tools')} data-tour="toolbar">
        {TOOLS.map((id, i) => {
          const active = tool === id;
          return (
            <button
              key={id}
              data-tour={`tool-${id}`}
              className={`tool${active ? ' is-on' : ''}`}
              aria-pressed={active}
              aria-label={id === 'seeds' && seed ? t('Seeds: {name}', { name: seed.name }) : id === 'can' ? t('Water: {n} of {max} left', { n: canWater, max: canCapacity }) : t(TOOL_LABEL[id])}
              aria-haspopup={id === 'seeds' ? 'menu' : undefined}
              aria-expanded={id === 'seeds' ? pickerOpen : undefined}
              title={device === 'desktop' ? helpText(id) : undefined}
              onPointerDown={() => {
                press.current.long = false;
                window.clearTimeout(press.current.timer);
                press.current.timer = window.setTimeout(() => {
                  press.current.long = true;
                  setPickerOpen(false);
                  setTip(id);
                }, 500);
              }}
              onPointerUp={() => window.clearTimeout(press.current.timer)}
              onPointerLeave={() => window.clearTimeout(press.current.timer)}
              onPointerCancel={() => window.clearTimeout(press.current.timer)}
              onContextMenu={(e) => e.preventDefault()}
              onClick={() => {
                // A long press only explains the tool.
                if (press.current.long) {
                  press.current.long = false;
                  return;
                }
                // v1.10: choosing Seeds opens the list of seeds at once, so the choice is seen.
                if (id === 'seeds') {
                  if (!active) commands.setTool(id);
                  setPickerOpen((o) => (active ? !o : true));
                } else {
                  commands.setTool(id);
                  setPickerOpen(false);
                }
                if (!active) explainOnce(id);
                else setTip(null);
              }}
            >
              {device === 'desktop' && <span className="tool__key">{i + 1}</span>}
              {id === 'auto' ? <AutoIcon size={22} /> : <ToolIcon tool={id} size={22} />}
              {id === 'seeds' ? (
                // v1.11: the ▾ sits after the seed's name (it was alone in the corner).
                <span className="tool__name">
                  <span className="tool__label">{seed ? seed.name : t(TOOL_LABEL[id])}</span>
                  <span className="tool__more" aria-hidden="true">
                    ▾
                  </span>
                </span>
              ) : (
                <span className="tool__label">{t(TOOL_LABEL[id])}</span>
              )}
              {id === 'seeds' && <span className="tool__badge" style={seed ? { background: seed.color } : undefined}>{seed?.quantity ?? 0}</span>}
              {id === 'fertilizer' && <span className="tool__badge tool__badge--soil">{fertilizer}</span>}
              {id === 'can' && (
                <>
                  <span className={`tool__badge tool__badge--water${canWater === 0 ? ' is-empty' : ''}`}>{canWater}</span>
                  {/* How full the can is, as a thin water line along the bottom of the button. */}
                  <span className="tool__level" aria-hidden="true">
                    <span style={{ width: `${canCapacity > 0 ? (canWater / canCapacity) * 100 : 0}%` }} />
                  </span>
                </>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const RING_C = 2 * Math.PI * 46;

/**
 * Chop progress: the saved hits so far, and during a swing a smooth fill up to the next hit,
 * timed to land with the axe. Only the start and end of each swing reach React.
 */
function ChopProgress({ store, done, total, variant }: { store: UiStore; done: number; total: number; variant: 'ring' | 'bar' }): ReactElement {
  const swing = useUi(store, (s) => s.chopSwing);
  const ref = useRef<(SVGCircleElement & HTMLSpanElement) | null>(null);
  const base = total > 0 ? done / total : 0;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const apply = (value: number, ms: number): void => {
      el.style.transition = ms > 0 ? `${variant === 'ring' ? 'stroke-dashoffset' : 'width'} ${ms}ms linear` : 'none';
      if (variant === 'ring') el.style.strokeDashoffset = String(RING_C * (1 - value));
      else el.style.width = `${value * 100}%`;
    };
    if (swing) {
      apply(base, 0);
      void el.getBoundingClientRect();
      apply(swing.to, swing.ms);
    } else apply(base, 160);
  }, [swing, base, variant]);
  if (variant === 'ring') {
    return (
      <svg className="chop-ring" viewBox="0 0 100 100" aria-hidden="true">
        <circle className="chop-ring__track" cx="50" cy="50" r="46" />
        <circle ref={ref} className="chop-ring__fill" cx="50" cy="50" r="46" strokeDasharray={RING_C} />
      </svg>
    );
  }
  return (
    <span className="prompt__progress" aria-hidden="true">
      <span ref={ref} className="prompt__progress-fill" />
    </span>
  );
}

/**
 * Press-and-hold handlers for an on-screen control. The press acts at once (so ordinary
 * actions feel immediate) and the hold lasts until the finger or mouse button is released
 * anywhere, even if the control changes or goes away meanwhile. The click the browser sends
 * when the finger lifts is swallowed: by then a panel may have opened under it (v1.6.1).
 */
function useHoldControl(control: string, holdable: boolean): Record<string, unknown> {
  const { commands } = useGame();
  const release = useRef<(() => void) | null>(null);
  const stop = (): void => {
    release.current?.();
    release.current = null;
  };
  // When the prompt stops being a hold action (the tree fell), let go.
  useEffect(() => {
    if (!holdable) stop();
  });
  useEffect(() => stop, []);
  return {
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      stop();
      commands.holdInteract(control, true);
      const up = (ev: PointerEvent): void => {
        if (ev.pointerId === e.pointerId) stop();
      };
      window.addEventListener('pointerup', up, true);
      window.addEventListener('pointercancel', up, true);
      // What the press opens (the market, say) must not get the click of the same tap.
      swallowGhostClick(e.pointerId);
      release.current = () => {
        window.removeEventListener('pointerup', up, true);
        window.removeEventListener('pointercancel', up, true);
        commands.holdInteract(control, false);
      };
      commands.interact(e.timeStamp);
    },
    // Keyboard activation (Enter or Space on the focused control) is a plain press.
    onClick: (e: { detail: number }) => {
      if (e.detail === 0) commands.interact();
    },
    onContextMenu: (e: { preventDefault(): void }) => e.preventDefault(),
  };
}

function ActionControl(): ReactElement | null {
  const { store } = useGame();
  const prompt = useUi(store, (s) => s.prompt);
  const device = useUi(store, (s) => s.inputDevice);
  const walking = useUi(store, (s) => s.autoWalking);
  const t = useT();
  const hold = prompt?.enabled ? prompt.hold : undefined;
  // v1.11: reeling a fish in is held too, without a progress ring.
  const holdable = hold !== undefined || (prompt?.enabled === true && prompt.holdable === true);
  const buttonHold = useHoldControl('action-button', holdable);

  // v1.12: the phone's round button everywhere; with a keyboard it carries its key.
  return (
    <div className="action-touch">
      {prompt?.reason && !prompt.enabled && <p className="action-touch__reason">{prompt.reason}</p>}
      <span className="action-ring-wrap" data-tour="action">
        <button className={`action-button${prompt?.enabled ? ' is-ready' : ''}${holdable ? ' is-hold' : ''}${prompt?.urgent ? ' is-urgent' : ''}`} disabled={!prompt?.enabled} aria-label={prompt ? prompt.label : t('Nothing to do here')} {...buttonHold}>
          <ToolIcon tool={prompt?.tool ?? null} size={34} />
        </button>
        {device === 'desktop' && prompt?.enabled && <kbd className="action-touch__key">{holdable ? t('Hold E') : 'E'}</kbd>}
        {hold && <ChopProgress store={store} done={hold.done} total={hold.total} variant="ring" />}
      </span>
      <span className="action-touch__label">{walking ? t('Walking…') : (prompt?.label ?? t('Find a plot'))}</span>
    </div>
  );
}

/**
 * Fishing (v1.10): what to wait for and the bite. The tug (v1.11): how far out the fish is and
 * how tight the line is, drawn every frame from the game; the words change the moment the fish
 * starts to thrash.
 */
/**
 * Sowing (v1.12): the seed swings along the row; the action button (or a tap here) drops it.
 * Each seed has its hole; the one to aim for glows.
 */
function SowingBar(): ReactElement | null {
  const { store, commands } = useGame();
  const sow = useUi(store, (s) => s.sowing);
  const device = useUi(store, (s) => s.inputDevice);
  const t = useT();
  const marker = useRef<HTMLSpanElement>(null);
  const startedAt = sow?.startedAt ?? null;
  useEffect(() => {
    if (startedAt === null) return;
    let raf = 0;
    const step = (): void => {
      if (marker.current) marker.current.style.left = `${(sowMarker(performance.now() - startedAt) * 100).toFixed(1)}%`;
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [startedAt]);
  if (!sow) return null;
  return (
    <div className="sow" role="status" aria-label={t('Sowing')}>
      <p className="sow__say">{device === 'touch' ? t('Tap when the seed is over the glowing hole.') : t('Press E when the seed is over the glowing hole.')}</p>
      <button className="sow__row" onPointerDown={(e) => {
        e.preventDefault();
        commands.interact(e.timeStamp);
      }} aria-label={t('Drop the seed')}>
        {Array.from({ length: sow.seeds }, (_, i) => {
          const done = sow.results[i];
          const state = done === true ? 'hit' : done === false ? 'miss' : i === sow.seed ? 'next' : 'wait';
          return <span key={i} className={`sow__hole sow__hole--${state}`} style={{ left: `${sowHole(i) * 100}%` }} />;
        })}
        <span ref={marker} className="sow__seed" />
      </button>
      <span className="sow__count">{t('Seed {n} of {total}', { n: Math.min(sow.seed + 1, sow.seeds), total: sow.seeds })}</span>
    </div>
  );
}

function FishingBar(): ReactElement | null {
  const { store, commands } = useGame();
  const f = useUi(store, (s) => s.fishing);
  const t = useT();
  const bar = useRef<HTMLDivElement>(null);
  const fish = useRef<HTMLSpanElement>(null);
  const line = useRef<HTMLSpanElement>(null);
  const fighting = f?.phase === 'fight';
  useEffect(() => {
    if (!fighting) return;
    let raf = 0;
    const step = (): void => {
      const live = commands.fishingLive();
      if (live && bar.current && fish.current && line.current) {
        fish.current.style.left = `${(live.distance * 100).toFixed(1)}%`;
        line.current.style.width = `${(live.tension * 100).toFixed(1)}%`;
        const state = live.warning || live.thrash > 0 ? 'thrash' : 'calm';
        if (bar.current.dataset.state !== state) bar.current.dataset.state = state;
        const level = live.tension > 0.75 ? 'high' : live.tension > 0.5 ? 'mid' : 'low';
        if (bar.current.dataset.line !== level) bar.current.dataset.line = level;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [fighting, commands]);
  if (!f || f.phase === 'landed') return null;
  if (f.phase !== 'fight') {
    return (
      <div className={`fishing-cue${f.phase === 'bite' ? ' is-bite' : ''}`} role="status">
        {f.phase === 'bite' ? t('A bite! Strike now!') : t('Wait for the float to bob…')}
      </div>
    );
  }
  return (
    <div ref={bar} className="fishing-bar fishing-tug" data-state={f.thrashing ? 'thrash' : 'calm'} data-line="low" role="status" aria-label={t('Reel it in')}>
      <p className="fishing-tug__say">
        <span className="fishing-tug__calm">{t('Hold to reel in')}</span>
        <span className="fishing-tug__thrash">{t('It’s thrashing: let go!')}</span>
      </p>
      <div className="fishing-tug__row">
        <span className="fishing-tug__label">{t('Fish')}</span>
        <span className="fishing-tug__track fishing-tug__water">
          <span className="fishing-tug__home" aria-hidden="true" />
          <span ref={fish} className="fishing-tug__fish" aria-hidden="true" />
        </span>
      </div>
      <div className="fishing-tug__row">
        <span className="fishing-tug__label">{t('Line')}</span>
        <span className="fishing-tug__track fishing-tug__strain">
          <span ref={line} className="fishing-tug__fill" />
        </span>
      </div>
    </div>
  );
}

const RARITY_LABEL = { common: mark('Common'), uncommon: mark('Uncommon'), rare: mark('Rare') } as const;

/**
 * The catch (v1.11): the fish held up and shown, to keep in the backpack or let go. The buttons
 * wait a moment, so a tap meant for the reel doesn't choose for the player.
 */
function CatchCard(): ReactElement | null {
  const { store, commands } = useGame();
  const c = useUi(store, (s) => s.fishing?.catch ?? null);
  const device = useUi(store, (s) => s.inputDevice);
  const t = useT();
  // Ready once this catch has been up a moment.
  const [readyFor, setReadyFor] = useState<typeof c>(null);
  const ready = c !== null && readyFor === c;
  const keep = useRef<HTMLButtonElement>(null);
  const release = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!c) return;
    const id = window.setTimeout(() => setReadyFor(c), 450);
    return () => window.clearTimeout(id);
  }, [c]);
  useEffect(() => {
    if (ready) (c?.canKeep ? keep : release).current?.focus();
  }, [ready, c]);
  // On a keyboard, E (which reeled the fish in) keeps it; a key still held from reeling doesn't.
  useEffect(() => {
    if (!ready || !c?.canKeep) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.code === 'KeyE' && !e.repeat) commands.keepCatch();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ready, c, commands]);
  if (!c) return null;
  return (
    <div className="catch-scrim">
      <section className={`catch-card catch-card--${c.rarity}`} role="dialog" aria-modal="true" aria-labelledby="catch-card-name">
        <p className="catch-card__kicker">{c.first ? t('A new fish!') : t('Caught!')}</p>
        <div className="catch-card__pic">
          <ItemIcon itemId={c.fishId} size={96} />
        </div>
        <h2 id="catch-card-name">{c.name}</h2>
        <p className="catch-card__meta">
          <span className={`catch-card__rarity is-${c.rarity}`}>{t(RARITY_LABEL[c.rarity])}</span>
          <span className="catch-card__price">{t('{price} coins at the market', { price: c.price })}</span>
        </p>
        {c.first && <p className="catch-card__new">{t('Added to your Journal.')}</p>}
        <div className="catch-card__actions">
          <button ref={keep} className="btn btn--primary" disabled={!ready || !c.canKeep} onClick={() => commands.keepCatch()}>
            {device === 'desktop' && c.canKeep && <kbd>E</kbd>}
            {t('Keep in backpack')}
          </button>
          <button ref={release} className="btn btn--secondary" disabled={!ready} onClick={() => commands.releaseCatch()}>
            {t('Let it go')}
          </button>
        </div>
        <p className="catch-card__note">
          {!c.canKeep ? t('Your backpack is full, so this one can only go back in the water.') : c.left > 0 ? t('{n} more fish bite here today.', { n: c.left }) : t('That was the last fish here today.')}
        </p>
      </section>
    </div>
  );
}

function BackpackPanel(): ReactElement | null {
  const { store, commands } = useGame();
  const open = useUi(store, (s) => s.backpackOpen);
  const items = useUi(store, (s) => s.backpack);
  const used = useUi(store, (s) => s.backpackUsed);
  const capacity = useUi(store, (s) => s.backpackCapacity);
  const t = useT();
  if (!open) return null;
  const groups: Array<{ kind: 'produce' | 'product' | 'fish' | 'seed' | 'supply' | 'material'; title: string }> = [
    { kind: 'produce', title: mark('Harvest') },
    { kind: 'product', title: mark('Products') },
    // v1.11: fish were missing here (in the bag, counted, but not listed).
    { kind: 'fish', title: mark('Fish') },
    { kind: 'material', title: mark('Materials') },
    { kind: 'seed', title: mark('Seeds') },
    { kind: 'supply', title: mark('Supplies') },
  ];
  return (
    <aside className="panel backpack" aria-label={t('Backpack')}>
      <div className="backpack__head">
        <h2>{t('Backpack')}</h2>
        <button className="icon-button" onClick={() => commands.toggleBackpack(false)} aria-label={t('Close backpack')}>
          <CloseIcon size={20} />
        </button>
      </div>
      <p className="backpack__capacity">
        {t('{used} of {capacity} slots used', { used, capacity })}
      </p>
      <div className="backpack__body scroll-area">
      {items.length === 0 && <p className="hint">{t('Empty. Harvest something!')}</p>}
      {groups.map((g) => {
        const list = items.filter((i) => i.kind === g.kind);
        if (list.length === 0) return null;
        return (
          <section key={g.kind} className="backpack__group">
            <h3>{t(g.title)}</h3>
            <ul>
              {list.map((i) => (
                <li key={i.itemId} className="item">
                  <ItemIcon itemId={i.itemId} color={i.color} size={30} className="item__icon" />
                  <span className="item__name">{i.name}</span>
                  <span className="item__qty">{i.quantity}</span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <p className="hint">{t('Store harvest in the barn and sell it at the market stall, both just west of the field.')}</p>
      </div>
    </aside>
  );
}

function Toasts(): ReactElement {
  const { store, commands } = useGame();
  const t = useT();
  const toasts = useUi(store, (s) => s.toasts);
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((toast) => (
        <button key={toast.id} className={`toast toast--${toast.tone}`} onClick={() => commands.dismissToast(toast.id)}>
          {toast.text}
          {(toast.more ?? 0) > 0 && (
            <span className="toast__more" aria-label={t('{n} more', { n: toast.more ?? 0 })}>
              +{toast.more}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

/** Anything else holding the player's attention keeps tips out of the way. */
const tipHidden = (s: UiSnapshot): boolean => s.panel !== null || s.backpackOpen || s.placing !== null || s.sleeping !== 'none' || s.tutorial !== null || s.sowing !== null;

/**
 * A tip (v1.8): what something is the first time the farmer meets it, or what to do next, with
 * a button that shows where. Under the quest card on a computer, in its place on a touch screen,
 * clear of the middle of the view where the farmer is. Hidden while anything else holds the
 * player's attention.
 */
function HintChip(): ReactElement | null {
  const { store, commands } = useGame();
  const hint = useUi(store, (s) => s.hint);
  const busy = useUi(store, tipHidden);
  const t = useT();
  // v1.10: suggestions are the quest card's next step; only first meetings pop up here.
  if (!hint || busy || hint.kind === 'suggest') return null;
  return (
    <aside key={hint.id} className={`hint-chip hint-chip--${hint.kind}`} aria-label={t('Tip')} aria-live="polite">
      <span className="hint-chip__icon" aria-hidden="true">
        <TipIcon size={20} />
      </span>
      <p className="hint-chip__text">{hint.text}</p>
      <span className="hint-chip__actions">
        {hint.placeId && (
          <button className="btn btn--primary btn--small" onClick={(e) => { e.currentTarget.blur(); commands.showPlace(hint.placeId!); }}>
            {t('Show it')}
          </button>
        )}
        <button className="btn btn--secondary btn--small" onClick={(e) => { e.currentTarget.blur(); commands.dismissHint(); }}>
          {t('Got it')}
        </button>
      </span>
    </aside>
  );
}

export function Hud(): ReactElement {
  const { store } = useGame();
  const device = useUi(store, (s) => s.inputDevice);
  const placing = useUi(store, (s) => s.placing);
  const sleeping = useUi(store, (s) => s.sleeping);
  // On a touch screen a tip sits where the quest card is; the card steps aside meanwhile.
  // v1.10: suggestions live in the quest card, so only a first-meeting tip takes its place.
  const tip = useUi(store, (s) => s.hint !== null && s.hint.kind === 'first' && !tipHidden(s));
  // v1.10: while fishing, the cards step aside for the float and the reel.
  const fishing = useUi(store, (s) => s.fishing !== null);
  const landed = useUi(store, (s) => s.fishing?.phase === 'landed');
  return (
    // v1.12: one layout, the phone's, played sideways; `hud--keys` adds the keyboard's keys to
    // the buttons (and leaves the joystick out: W A S D walk).
    <div className={`hud hud--touch${device === 'desktop' ? ' hud--keys' : ''}${sleeping !== 'none' ? ' hud--asleep' : ''}${tip ? ' hud--tip' : ''}${fishing ? ' hud--fishing' : ''}${landed ? ' hud--catch' : ''}`}>
      {/* Also while placing: the joystick walks the farmer, a finger elsewhere moves the building. */}
      <Joystick />
      <TopBar />
      {/* v1.12: under the top bar, one column: the tutorial's words, or fishing's, or the quest
          card and a tip; and the plot's card on the right below them. */}
      <div className="hud__top">
        <TutorialCard />
        <FishingBar />
        <SowingBar />
        <div className="hud__left">
          <QuestTracker />
          <HintChip />
        </div>
        <div className="hud__right">
          <PlotCard />
        </div>
      </div>
      <Toasts />
      <CatchCard />
      {!placing && (
        <div className="hud__bottom">
          <Toolbar />
        </div>
      )}
      {!placing && <ActionControl />}
      <PlacementBar />
      <TutorialCoach />
      <StatsOverlay />
      <BackpackPanel />
      <FacilityPanel />
    </div>
  );
}
