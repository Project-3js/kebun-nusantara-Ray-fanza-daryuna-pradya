import { useState, type ReactElement } from 'react';
import { useGame } from '../app/GameContext';
import { useUi, type PanelView } from '../app/uiStore';
import { formatDuration } from '../farming/growth';
import { CoinIcon } from './icons';

const CATEGORY: Array<['animal' | 'decoration' | 'path', string]> = [
  ['animal', 'Animals'],
  ['decoration', 'Decor'],
  ['path', 'Paths & fences'],
];

export function BuildPanel({ view }: { view: Extract<PanelView, { kind: 'build' }> }): ReactElement {
  const { commands } = useGame();
  const [tab, setTab] = useState<'animal' | 'decoration' | 'path'>('animal');
  return (
    <div className="build">
      <div className="segmented segmented--three" role="tablist" aria-label="Build categories">
        {CATEGORY.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'is-on' : ''} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      <ul className="build__grid">
        {view.options
          .filter((o) => o.category === tab)
          .map((o) => (
            <li key={o.kind} className={`build__card${o.locked ? ' is-locked' : ''}`}>
              <span className="row__name">
                {o.name}
                {o.localName && <span className="row__local">{o.localName}</span>}
              </span>
              <span className="build__meta">
                {o.size}
                {o.materials ? `, needs ${o.materials}` : ''}
                {o.stored > 0 ? `, ${o.stored} stored` : ''}
              </span>
              {o.locked ? (
                <span className="hint">Level {o.unlockLevel}</span>
              ) : (
                <button className="chip-button chip-button--strong" disabled={!o.affordable} onClick={() => commands.startPlacement(o.kind)} aria-label={`Place ${o.name}`}>
                  {o.stored > 0 ? (
                    'Place (free)'
                  ) : (
                    <>
                      Place <CoinIcon size={14} /> {o.cost}
                    </>
                  )}
                </button>
              )}
            </li>
          ))}
      </ul>
      <p className="hint">Walk to move the outline, press R or the turn button to rotate, and E or Place to build. Green means it fits.</p>
    </div>
  );
}

export function StructurePanel({ view }: { view: Extract<PanelView, { kind: 'structure' }> }): ReactElement {
  const { commands, store } = useGame();
  const coins = useUi(store, (s) => s.coins);
  const hungry = view.animals.filter((a) => a.status === 'hungry').length;
  return (
    <div className="structure">
      {view.localName && <p className="npc__role">{view.localName}</p>}
      {view.isHouse && (
        <>
          <section className="fsection">
            <div className="fsection__head">
              <h3>
                {view.animalName}s
              </h3>
              <span className="fsection__aside">
                {view.animals.length} of {view.capacity}
              </span>
            </div>
            <ul className="animals">
              {view.animals.map((a, i) => (
                <li key={i} className={`animal animal--${a.status}`}>
                  <span className="animal__status">{a.status === 'hungry' ? 'Hungry' : a.status === 'waiting' ? 'Done, waiting for room' : `${formatDuration(a.remainingMs)} left`}</span>
                  <div className="progress">
                    <div className="progress__fill" style={{ width: `${Math.round(a.progress * 100)}%` }} />
                  </div>
                </li>
              ))}
              {view.animals.length === 0 && <li className="hint">No animals yet.</li>}
            </ul>
            <div className="button-row">
              <button className="btn btn--primary btn--small" disabled={hungry === 0 || (view.feedHave ?? 0) === 0} onClick={() => commands.feedAnimals(view.id)}>
                Feed {hungry > 0 ? hungry : ''} ({view.feedName}: {view.feedHave})
              </button>
              <button className="btn btn--secondary btn--small" disabled={view.animals.length >= view.capacity || coins < (view.animalPrice ?? 0)} onClick={() => commands.buyAnimal(view.id)}>
                Buy a {view.animalName?.toLowerCase()} for {view.animalPrice}
              </button>
            </div>
          </section>
          <section className="fsection">
            <div className="fsection__head">
              <h3>Ready to collect</h3>
              <span className="fsection__aside">
                {view.storageUsed} of {view.storageItems}
              </span>
            </div>
            {view.storage.length === 0 ? (
              <p className="hint">Eggs and milk wait here.</p>
            ) : (
              <div className="button-row">
                {view.storage.map((i) => (
                  <span key={i.itemId} className="chip is-on">
                    {i.quantity} {i.name.toLowerCase()}
                  </span>
                ))}
                <button className="btn btn--primary btn--small" onClick={() => commands.collectAnimals(view.id, 'backpack')}>
                  Collect to backpack
                </button>
                <button className="btn btn--secondary btn--small" onClick={() => commands.collectAnimals(view.id, 'warehouse')}>
                  Send to barn
                </button>
              </div>
            )}
          </section>
          <div className="upgrade">
            <span>
              Level {view.level} of {view.maxLevel}
            </span>
            {view.upgradeCost !== null ? (
              <button className="btn btn--secondary btn--small" disabled={coins < view.upgradeCost} onClick={() => commands.upgradeHouse(view.id)}>
                More room for {view.upgradeCost}
              </button>
            ) : (
              <span className="hint">Fully upgraded</span>
            )}
          </div>
        </>
      )}
      <div className="button-row">
        <button className="btn btn--secondary btn--small" onClick={() => commands.startMove(view.id)}>
          Move
        </button>
        <button className="btn btn--quiet btn--small" disabled={!view.canStore} onClick={() => commands.storeStructure(view.id)} title={view.canStore ? undefined : 'Empty it first'}>
          Put away
        </button>
      </div>
    </div>
  );
}
