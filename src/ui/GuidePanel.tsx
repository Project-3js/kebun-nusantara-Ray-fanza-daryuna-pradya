import { useState, type ReactElement } from 'react';
import { useGame } from '../app/GameContext';
import type { PanelView } from '../app/uiStore';
import { useT } from './useT';

/**
 * The Guide (v1.8), from the ? at the top: every place on the farm with what it is for and a
 * button that turns the camera to it, and everything there is to do, ticked once done. For
 * players who skipped the tutorial, or forgot it.
 */
export function GuidePanel({ view }: { view: Extract<PanelView, { kind: 'guide' }> }): ReactElement {
  const { commands } = useGame();
  const t = useT();
  const [tab, setTab] = useState<'places' | 'todo'>('places');
  const done = view.activities.filter((a) => a.done).length;
  const counted = view.activities.filter((a) => a.done !== null).length;
  return (
    <div className="guide">
      <div className="segmented segmented--two guide__tabs" role="tablist" aria-label={t('Guide')}>
        <button role="tab" aria-selected={tab === 'places'} className={tab === 'places' ? 'is-on' : ''} onClick={() => setTab('places')}>
          {t('Places')}
        </button>
        <button role="tab" aria-selected={tab === 'todo'} className={tab === 'todo' ? 'is-on' : ''} onClick={() => setTab('todo')}>
          {t('What to do')}
        </button>
      </div>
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
      <p className="hint">{t('Place names and tips can be turned off in Settings.')}</p>
    </div>
  );
}
