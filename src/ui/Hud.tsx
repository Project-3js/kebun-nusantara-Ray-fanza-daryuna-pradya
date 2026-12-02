import { useState, type ReactElement } from 'react';
import { useGame } from '../app/GameContext';
import { useUi } from '../app/uiStore';
import { TOOLS, type ToolId } from '../farming/farming';
import { BackpackIcon, CloseIcon, CloudIcon, DropIcon, HammerIcon, JournalIcon, MoonIcon, PauseIcon, RainIcon, RotateArrowIcon, SunIcon, ToolIcon, AutoIcon } from './icons';
import { Coins, FacilityPanel } from './FacilityPanel';
import { Joystick } from './Joystick';

const TOOL_LABEL: Record<ToolId, string> = { auto: 'Auto', hoe: 'Hoe', seeds: 'Seeds', can: 'Water', fertilizer: 'Compost', axe: 'Axe', sickle: 'Sickle' };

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
  return (
    <div className="topbar">
      <div className="topbar__left">
        <div className="level-pill" aria-label={`Level ${level}, ${xpInto} of ${xpNeeded} XP to the next level`} title={`${xpInto} / ${xpNeeded} XP`}>
          <span className="level-pill__num">{level}</span>
          <span className="level-pill__bar">
            <span style={{ width: `${Math.round(xpRatio * 100)}%` }} />
          </span>
        </div>
        <div className="region-pill">
          <span className="region-pill__name">{regionName}</span>
          <span className={`save-dot save-dot--${saving}`} title={saving === 'error' ? 'Last save failed' : 'Progress saves automatically'} />
        </div>
        <div className="coin-pill">
          <Coins amount={coins} />
        </div>
        <EnvChip />
      </div>
      <div className="topbar__actions">
        <button className="hud-button" onClick={() => commands.openBuildMenu()} aria-label="Build">
          <HammerIcon size={22} />
        </button>
        <button className="hud-button" onClick={() => commands.toggleJournal(true)} aria-label={badge ? `Journal, ${badge} rewards ready` : 'Journal'}>
          <JournalIcon size={22} />
          {badge > 0 && <span className="badge">{badge}</span>}
        </button>
        <button className="hud-button" onClick={() => commands.toggleBackpack()} aria-label={`Backpack, ${used} of ${capacity} slots used`}>
          <BackpackIcon size={22} />
          <span className="hud-button__count">
            {used}/{capacity}
          </span>
        </button>
        <button className="hud-button" onClick={() => commands.pause()} aria-label="Pause">
          <PauseIcon size={22} />
        </button>
      </div>
    </div>
  );
}

function TutorialCard(): ReactElement | null {
  const { store, commands } = useGame();
  const tutorial = useUi(store, (s) => s.tutorial);
  if (!tutorial) return null;
  return (
    <section className="panel tutorial" aria-live="polite" aria-label="Tutorial">
      <p className="tutorial__step">
        Step {tutorial.step} of {tutorial.total}
      </p>
      <h2 className="tutorial__title">{tutorial.title}</h2>
      <p className="tutorial__body">{tutorial.body}</p>
      <button className="link-button" onClick={() => commands.skipTutorial()}>
        Skip tutorial
      </button>
    </section>
  );
}

function EnvChip(): ReactElement {
  const { store } = useGame();
  const env = useUi(store, (s) => s.env);
  const icon = env.weather === 'rain' ? <RainIcon size={18} /> : env.weather === 'cloudy' ? <CloudIcon size={18} /> : env.period === 'night' ? <MoonIcon size={18} /> : <SunIcon size={18} />;
  const label = `${env.period[0]!.toUpperCase()}${env.period.slice(1)}, ${env.weather === 'rain' ? 'raining' : env.weather === 'cloudy' ? 'cloudy' : env.period === 'night' ? 'clear' : 'sunny'}`;
  return (
    <div className="env-pill" aria-label={`${env.time}, ${label}`} title={env.next ?? undefined}>
      {icon}
      <span className="env-pill__time">{env.time}</span>
      <span className="env-pill__label">{label}</span>
    </div>
  );
}

function PlacementBar(): ReactElement | null {
  const { store, commands } = useGame();
  const placing = useUi(store, (s) => s.placing);
  if (!placing) return null;
  return (
    <div className={`panel placement${placing.valid ? ' is-valid' : ' is-invalid'}`} role="region" aria-label="Placement">
      <p className="placement__title">
        {placing.moving ? 'Moving' : 'Placing'}: {placing.name}
      </p>
      <p className="placement__status">{placing.reason}</p>
      <div className="button-row">
        <button className="btn btn--secondary btn--small" onClick={() => commands.rotatePlacement()} aria-label="Rotate">
          <RotateArrowIcon size={18} /> Turn
        </button>
        <button className="btn btn--primary btn--small" disabled={!placing.valid} onClick={() => commands.confirmPlacement()}>
          Place
        </button>
        <button className="btn btn--quiet btn--small" onClick={() => commands.cancelPlacement()}>
          Cancel
        </button>
      </div>
    </div>
  );
}

function StatsOverlay(): ReactElement | null {
  const { store } = useGame();
  const stats = useUi(store, (s) => s.stats);
  if (!stats) return null;
  return (
    <div className="stats" aria-label="Performance">
      {stats.fps} fps, {stats.calls} draws, {Math.round(stats.triangles / 1000)}k tris, {stats.scale}× res
    </div>
  );
}

function QuestTracker(): ReactElement | null {
  const { store, commands } = useGame();
  const q = useUi(store, (s) => s.tracker);
  const tutorial = useUi(store, (s) => s.tutorial);
  if (!q || tutorial) return null;
  return (
    <section className={`panel tracker${q.done ? ' is-ready' : ''}`} aria-label="Current quest">
      <p className="tutorial__step">Main quest</p>
      <h2 className="tracker__title">{q.title}</h2>
      <p className="tracker__obj">
        {q.objective} <strong>{q.current}/{q.target}</strong>
      </p>
      {q.done && (
        <button className="btn btn--primary btn--small" onClick={() => commands.claimMainQuest(q.id)}>
          Claim reward
        </button>
      )}
    </section>
  );
}

function PlotCard(): ReactElement | null {
  const { store } = useGame();
  const card = useUi(store, (s) => s.plotCard);
  // The backpack opens over the same corner; showing both would overlap.
  const backpackOpen = useUi(store, (s) => s.backpackOpen);
  if (!card || backpackOpen) return null;
  return (
    <section className={`panel plot-card${card.ready ? ' is-ready' : ''}`} aria-label="Plot details">
      <h2 className="plot-card__title">{card.title}</h2>
      <p className="plot-card__detail">{card.detail}</p>
      {card.progress !== null && (
        <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(card.progress * 100)}>
          <div className="progress__fill" style={{ width: `${Math.round(card.progress * 100)}%` }} />
        </div>
      )}
      {card.watered !== null && (
        <div className="chips">
          <span className={`chip${card.watered ? ' is-on' : ''}`}>
            <DropIcon size={14} /> {card.rain ? 'Watered by rain' : card.watered ? 'Watered' : 'Not watered'}
          </span>
          <span className={`chip${card.fertilized ? ' is-on' : ''}`}>{card.fertilized ? 'Composted' : 'No compost'}</span>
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
  const device = useUi(store, (s) => s.inputDevice);
  const [pickerOpen, setPickerOpen] = useState(false);
  const seed = seeds.find((s) => s.cropId === selectedSeed) ?? seeds[0];

  return (
    <div className="toolbar-wrap">
      {pickerOpen && (
        <div className="panel seed-picker" role="menu" aria-label="Choose seeds">
          {seeds.length === 0 && <p className="hint">No seeds. Take free corn seeds from the crate by the gate.</p>}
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
              <span className="swatch" style={{ background: s.color }} />
              <span>{s.name}</span>
              <span className="seed-option__qty">{s.quantity}</span>
            </button>
          ))}
        </div>
      )}
      <div className="toolbar" role="toolbar" aria-label="Tools">
        {TOOLS.map((t, i) => {
          const active = tool === t;
          return (
            <button
              key={t}
              className={`tool${active ? ' is-on' : ''}`}
              aria-pressed={active}
              aria-label={t === 'seeds' && seed ? `Seeds: ${seed.name}` : TOOL_LABEL[t]}
              onClick={() => {
                if (t === 'seeds' && active) setPickerOpen((o) => !o);
                else {
                  commands.setTool(t);
                  setPickerOpen(t === 'seeds' && seeds.length > 1 && pickerOpen);
                }
              }}
            >
              {device === 'desktop' && <span className="tool__key">{i + 1}</span>}
              {t === 'auto' ? <AutoIcon size={22} /> : <ToolIcon tool={t} size={22} />}
              <span className="tool__label">{t === 'seeds' && seed ? seed.name : TOOL_LABEL[t]}</span>
              {t === 'seeds' && <span className="tool__badge" style={seed ? { background: seed.color } : undefined}>{seed?.quantity ?? 0}</span>}
              {t === 'fertilizer' && <span className="tool__badge tool__badge--soil">{fertilizer}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ActionControl(): ReactElement | null {
  const { store, commands } = useGame();
  const prompt = useUi(store, (s) => s.prompt);
  const device = useUi(store, (s) => s.inputDevice);
  const walking = useUi(store, (s) => s.autoWalking);

  if (device === 'touch') {
    return (
      <div className="action-touch">
        {prompt?.reason && !prompt.enabled && <p className="action-touch__reason">{prompt.reason}</p>}
        <button className={`action-button${prompt?.enabled ? ' is-ready' : ''}`} disabled={!prompt?.enabled} onClick={() => commands.interact()} aria-label={prompt ? prompt.label : 'Nothing to do here'}>
          <ToolIcon tool={prompt?.tool ?? null} size={34} />
        </button>
        <span className="action-touch__label">{walking ? 'Walking…' : (prompt?.label ?? 'Find a plot')}</span>
      </div>
    );
  }

  if (!prompt) return walking ? <div className="prompt prompt--quiet">Walking…</div> : null;
  return (
    <div className={`prompt${prompt.enabled ? '' : ' is-disabled'}`} role="status">
      {prompt.enabled && <kbd>E</kbd>}
      <ToolIcon tool={prompt.tool} size={18} />
      <span className="prompt__label">{prompt.label}</span>
      {!prompt.enabled && prompt.reason && <span className="prompt__reason">{prompt.reason}</span>}
    </div>
  );
}

function BackpackPanel(): ReactElement | null {
  const { store, commands } = useGame();
  const open = useUi(store, (s) => s.backpackOpen);
  const items = useUi(store, (s) => s.backpack);
  const used = useUi(store, (s) => s.backpackUsed);
  const capacity = useUi(store, (s) => s.backpackCapacity);
  if (!open) return null;
  const groups: Array<{ kind: 'produce' | 'product' | 'seed' | 'supply' | 'material'; title: string }> = [
    { kind: 'produce', title: 'Harvest' },
    { kind: 'product', title: 'Products' },
    { kind: 'material', title: 'Materials' },
    { kind: 'seed', title: 'Seeds' },
    { kind: 'supply', title: 'Supplies' },
  ];
  return (
    <aside className="panel backpack" aria-label="Backpack">
      <div className="backpack__head">
        <h2>Backpack</h2>
        <button className="icon-button" onClick={() => commands.toggleBackpack(false)} aria-label="Close backpack">
          <CloseIcon size={20} />
        </button>
      </div>
      <p className="backpack__capacity">
        {used} of {capacity} slots used
      </p>
      <div className="backpack__body scroll-area">
      {items.length === 0 && <p className="hint">Empty. Harvest something!</p>}
      {groups.map((g) => {
        const list = items.filter((i) => i.kind === g.kind);
        if (list.length === 0) return null;
        return (
          <section key={g.kind} className="backpack__group">
            <h3>{g.title}</h3>
            <ul>
              {list.map((i) => (
                <li key={i.itemId} className="item">
                  <span className={`item__swatch item__swatch--${i.kind}`} style={{ background: i.color }} />
                  <span className="item__name">{i.name}</span>
                  <span className="item__qty">{i.quantity}</span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <p className="hint">Store harvest in the barn and sell it at the market stall, both just west of the field.</p>
      </div>
    </aside>
  );
}

function Toasts(): ReactElement {
  const { store, commands } = useGame();
  const toasts = useUi(store, (s) => s.toasts);
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <button key={t.id} className={`toast toast--${t.tone}`} onClick={() => commands.dismissToast(t.id)}>
          {t.text}
        </button>
      ))}
    </div>
  );
}

export function Hud(): ReactElement {
  const { store } = useGame();
  const device = useUi(store, (s) => s.inputDevice);
  const placing = useUi(store, (s) => s.placing);
  return (
    <div className={`hud hud--${device}`}>
      {device === 'touch' && <Joystick />}
      <TopBar />
      <div className="hud__left">
        <TutorialCard />
        <QuestTracker />
      </div>
      <div className="hud__right">
        <PlotCard />
      </div>
      <Toasts />
      {!placing && (
        <div className="hud__bottom">
          <Toolbar />
        </div>
      )}
      {!placing && <ActionControl />}
      <PlacementBar />
      <StatsOverlay />
      <BackpackPanel />
      <FacilityPanel />
    </div>
  );
}
