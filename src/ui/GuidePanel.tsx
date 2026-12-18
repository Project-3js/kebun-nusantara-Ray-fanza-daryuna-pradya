import { useState, type ReactElement } from 'react';
import { useGame } from '../app/GameContext';
import type { GuideTab, PanelView } from '../app/uiStore';
import { mark } from '../i18n/i18n';
import { useT } from './useT';
import { TOOLS } from '../farming/farming';
import { AutoIcon, ToolIcon } from './icons';
import { TOOL_HELP, TOOL_LABEL } from './toolHelp';

/** What each numbered part of the touch screen does (v1.9), matching the little map. */
const TOUCH_CONTROLS = [
  { n: 1, title: mark('Joystick'), how: mark('Slide your thumb to walk.') },
  { n: 2, title: mark('The view'), how: mark('Drag one finger to turn the camera. Pinch with two fingers to zoom in or out.') },
  { n: 3, title: mark('Tap things'), how: mark('Tap a field, a tree, a villager or a building: the farmer walks there. Tap it again to use it.') },
  { n: 4, title: mark('Big button'), how: mark('Does what is written under it. Hold it to chop a tree.') },
  { n: 5, title: mark('Tools'), how: mark('Auto picks the right step for you, or choose a tool yourself (each one is explained below). Hold a tool to see what it is for.') },
  { n: 6, title: mark('Backpack and Menu'), how: mark('Top right: your backpack, and the Menu (☰) with the Guide, the Journal, Build and Settings.') },
] as const;

const KEY_CONTROLS = [
  { keys: mark('W A S D or arrows'), how: mark('Walk.') },
  { keys: mark('Mouse drag, wheel'), how: mark('Turn the camera, zoom.') },
  { keys: mark('Click'), how: mark('Walk to what you clicked.') },
  { keys: 'E', how: mark('Use what is in front of you. Hold it to chop a tree.') },
  { keys: '1–7', how: mark('Choose a tool.') },
  { keys: mark('B, J, Esc'), how: mark('Backpack, Journal, Menu.') },
] as const;

/** A phone screen on its side, with its controls numbered, as they sit in the game. */
function TouchMap(): ReactElement {
  return (
    <div className="ctl-map" aria-hidden="true">
      <span className="ctl-map__top">
        <b>6</b>
        <i />
        <i />
      </span>
      <span className="ctl-map__view">
        <b>2</b>
      </span>
      <span className="ctl-map__thing">
        <b>3</b>
      </span>
      <span className="ctl-map__stick">
        <b>1</b>
      </span>
      <span className="ctl-map__tools">
        <b>5</b>
      </span>
      <span className="ctl-map__action">
        <b>4</b>
      </span>
    </div>
  );
}

/** Every tool with what it is for (v1.10). */
function Tools(): ReactElement {
  const t = useT();
  return (
    <>
      <h3 className="guide__sub">{t('What each tool does')}</h3>
      <ul className="ctl-tools">
        {TOOLS.map((id) => (
          <li key={id}>
            {id === 'auto' ? <AutoIcon size={24} /> : <ToolIcon tool={id} size={24} />}
            <div>
              <h3>{t(TOOL_LABEL[id])}</h3>
              <p>{t(TOOL_HELP[id].text, { n: TOOL_HELP[id].n ?? 0 })}</p>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

function Controls({ touch }: { touch: boolean }): ReactElement {
  const t = useT();
  if (!touch) {
    return (
      <>
        <dl className="ctl-keys">
          {KEY_CONTROLS.map((k) => (
            <div key={k.keys}>
              <dt>{t(k.keys)}</dt>
              <dd>{t(k.how)}</dd>
            </div>
          ))}
        </dl>
        <Tools />
      </>
    );
  }
  return (
    <div className="ctl">
      <TouchMap />
      <ol className="ctl-list">
        {TOUCH_CONTROLS.map((c) => (
          <li key={c.n}>
            <b className="ctl-list__n" aria-hidden="true">
              {c.n}
            </b>
            <div>
              <h3>{t(c.title)}</h3>
              <p>{t(c.how)}</p>
            </div>
          </li>
        ))}
      </ol>
      <Tools />
    </div>
  );
}

/**
 * The Guide (v1.8), from the ? at the top: every place on the farm with what it is for and a
 * button that turns the camera to it, and everything there is to do, ticked once done. For
 * players who skipped the tutorial, or forgot it. v1.9: what the game is for, and the controls.
 */
export function GuidePanel({ view }: { view: Extract<PanelView, { kind: 'guide' }> }): ReactElement {
  const { commands } = useGame();
  const t = useT();
  const [tab, setTab] = useState<GuideTab>(view.tab);
  const done = view.activities.filter((a) => a.done).length;
  const counted = view.activities.filter((a) => a.done !== null).length;
  return (
    <div className="guide">
      {view.welcome ? (
        <div className="guide__goal guide__goal--welcome">
          <h3>{t('How to play on a touch screen')}</h3>
          <p>{t('You can open this again any time from the Guide in the Menu (☰).')}</p>
        </div>
      ) : (
        <div className="guide__goal">
          <h3>{t('How the game goes')}</h3>
          <ol className="guide__loop">
            <li>
              <b>{t('Grow')}</b>
              <span>{t('till, sow, water, harvest')}</span>
            </li>
            <li>
              <b>{t('Make')}</b>
              <span>{t('goods by hand in a workshop')}</span>
            </li>
            <li>
              <b>{t('Sell')}</b>
              <span>{t('serve buyers at the stall')}</span>
            </li>
            <li>
              <b>{t('Expand')}</b>
              <span>{t('level up, open new regions')}</span>
            </li>
          </ol>
          <p>{t('Coins buy seeds, workshops and new regions, and round it goes again, bigger. The main quest card at the top always shows the next step.')}</p>
          <p className="guide__goal-count">{t('Areas open: {n} of {total}', { n: view.regionsOpen, total: view.regionsTotal })}</p>
        </div>
      )}
      {/* The card after a skip shows the controls alone. */}
      <div className="segmented segmented--three guide__tabs" role="tablist" aria-label={t('Guide')} hidden={view.welcome}>
        <button role="tab" aria-selected={tab === 'places'} className={tab === 'places' ? 'is-on' : ''} onClick={() => setTab('places')}>
          {t('Places')}
        </button>
        <button role="tab" aria-selected={tab === 'todo'} className={tab === 'todo' ? 'is-on' : ''} onClick={() => setTab('todo')}>
          {t('What to do')}
        </button>
        <button role="tab" aria-selected={tab === 'controls'} className={tab === 'controls' ? 'is-on' : ''} onClick={() => setTab('controls')}>
          {t('Controls')}
        </button>
      </div>
      {tab === 'controls' && <Controls touch={view.touch} />}
      {tab === 'places' && (
        <ul className="guide__list" aria-label={t('Places')}>
          {view.places.map((p) => (
            <li key={p.id} className={`guide-place guide-place--${p.status}`}>
              <div className="guide-place__text">
                <h3>
                  {p.name}
                  {p.status === 'unbuilt' && <span className="guide-place__tag">{t('Not built yet')}</span>}
                  {p.status === 'locked' && <span className="guide-place__tag">{t('Locked')}</span>}
                </h3>
                <p>{p.what}</p>
              </div>
              <button className="btn btn--secondary btn--small guide-place__show" onClick={() => commands.showPlace(p.id)} aria-label={t('Show {place}', { place: p.name })}>
                {t('Show it')}
                <span className="guide-place__far">{t('{n} m', { n: p.distance })}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {tab === 'todo' && (
        <>
          <p className="guide__count">{t('Done {done} of {total}', { done, total: counted })}</p>
          <ul className="guide__list" aria-label={t('What to do')}>
            {view.activities.map((a) => (
              <li key={a.id} className={`guide-todo${a.done ? ' is-done' : ''}`} aria-label={a.done ? t('{title} (done)', { title: a.title }) : a.title}>
                <span className="guide-todo__check" aria-hidden="true">
                  {a.done ? '✓' : ''}
                </span>
                <div>
                  <h3>{a.title}</h3>
                  <p>{a.how}</p>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {view.welcome ? (
        <button className="btn btn--primary guide__go" onClick={() => commands.closePanel()}>
          {t('Got it, let’s play')}
        </button>
      ) : (
        <p className="hint">{t('Place names and tips can be turned off in Settings.')}</p>
      )}
    </div>
  );
}
