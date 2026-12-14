import { useState, type ReactElement } from 'react';
import { useGame } from '../app/GameContext';
import { useUi, type PanelView } from '../app/uiStore';
import { formatDuration } from '../farming/growth';
import { CoinIcon } from './icons';
import { useLanguage, useT } from './useT';
import { mark } from '../i18n/i18n';

const CATEGORY: Array<['animal' | 'decoration' | 'path', string]> = [
  ['animal', mark('Animals')],
  ['decoration', mark('Decor')],
  ['path', mark('Paths & fences')],
];

export function BuildPanel({ view }: { view: Extract<PanelView, { kind: 'build' }> }): ReactElement {
  const { commands, store } = useGame();
  const t = useT();
  const touch = useUi(store, (s) => s.inputDevice === 'touch');
  const english = useLanguage() === 'en';
  const [tab, setTab] = useState<'animal' | 'decoration' | 'path'>('animal');
  return (
    <div className="build">
      <div className="segmented segmented--three" role="tablist" aria-label={t('Build categories')}>
        {CATEGORY.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'is-on' : ''} onClick={() => setTab(id)}>
            {t(label)}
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
                {english && o.localName && <span className="row__local">{o.localName}</span>}
              </span>
              <span className="build__meta">
                {o.size}
                {o.materials ? `, ${t('needs {materials}', { materials: o.materials })}` : ''}
                {o.stored > 0 ? `, ${t('{n} stored', { n: o.stored })}` : ''}
              </span>
              {o.locked ? (
                <span className="hint">{t('Level {level}', { level: o.unlockLevel })}</span>
              ) : (
                <button className="chip-button chip-button--strong" disabled={!o.affordable} onClick={() => commands.startPlacement(o.kind)} aria-label={t('Place {name}', { name: o.name })}>
                  {o.stored > 0 ? (
                    t('Place (free)')
                  ) : (
                    <>
                      {t('Place')} <CoinIcon size={14} /> {o.cost}
                    </>
                  )}
                </button>
              )}
            </li>
          ))}
      </ul>
      <p className="hint">
        {touch
          ? t('Drag on the screen to move the outline, Turn to rotate, and Place to build. Green means it fits.')
          : t('Walk or click the ground to move the outline, drag it to slide it, R or Turn to rotate, and E or Place to build. Green means it fits.')}
      </p>
    </div>
  );
}

export function StructurePanel({ view }: { view: Extract<PanelView, { kind: 'structure' }> }): ReactElement {
  const { commands, store } = useGame();
  const t = useT();
  const english = useLanguage() === 'en';
  const coins = useUi(store, (s) => s.coins);
  const hungry = view.animals.filter((a) => a.status === 'hungry').length;
  return (
    <div className="structure">
      {english && view.localName && <p className="npc__role">{view.localName}</p>}
      {view.isHouse && (
        <>
          <section className="fsection">
            <div className="fsection__head">
              <h3>{t('{name}s', { name: view.animalName ?? '' })}</h3>
              <span className="fsection__aside">{t('{current} of {target}', { current: view.animals.length, target: view.capacity })}</span>
            </div>
            <ul className="animals">
              {view.animals.map((a, i) => (
                <li key={i} className={`animal animal--${a.status}`}>
                  <span className="animal__status">{a.status === 'hungry' ? t('Hungry') : a.status === 'waiting' ? t('Done, waiting for room') : t('{time} left', { time: formatDuration(a.remainingMs) })}</span>
                  <div className="progress">
                    <div className="progress__fill" style={{ width: `${Math.round(a.progress * 100)}%` }} />
                  </div>
                </li>
              ))}
              {view.animals.length === 0 && <li className="hint">{t('No animals yet.')}</li>}
            </ul>
            <div className="button-row">
              <button className="btn btn--primary btn--small" disabled={hungry === 0 || (view.feedHave ?? 0) === 0} onClick={() => commands.feedAnimals(view.id)}>
                {hungry > 0 ? t('Feed {n} ({feed}: {have})', { n: hungry, feed: view.feedName ?? '', have: view.feedHave ?? 0 }) : t('Feed ({feed}: {have})', { feed: view.feedName ?? '', have: view.feedHave ?? 0 })}
              </button>
              <button className="btn btn--secondary btn--small" disabled={view.animals.length >= view.capacity || coins < (view.animalPrice ?? 0)} onClick={() => commands.buyAnimal(view.id)}>
                {t('Buy a {animal} for {price}', { animal: view.animalName?.toLowerCase() ?? '', price: view.animalPrice ?? 0 })}
              </button>
            </div>
          </section>
          <section className="fsection">
            <div className="fsection__head">
              <h3>{t('Ready to collect')}</h3>
              <span className="fsection__aside">{t('{current} of {target}', { current: view.storageUsed, target: view.storageItems })}</span>
            </div>
            {view.storage.length === 0 ? (
              <p className="hint">{t('Eggs and milk wait here.')}</p>
            ) : (
              <div className="button-row">
                {view.storage.map((i) => (
                  <span key={i.itemId} className="chip is-on">
                    {i.quantity} {i.name.toLowerCase()}
                  </span>
                ))}
                <button className="btn btn--primary btn--small" onClick={() => commands.collectAnimals(view.id, 'backpack')}>
                  {t('Collect to backpack')}
                </button>
                <button className="btn btn--secondary btn--small" onClick={() => commands.collectAnimals(view.id, 'warehouse')}>
                  {t('Send to barn')}
                </button>
              </div>
            )}
          </section>
          <div className="upgrade">
            <span>{t('Level {level} of {max}', { level: view.level, max: view.maxLevel })}</span>
            {view.upgradeCost !== null ? (
              <button className="btn btn--secondary btn--small" disabled={coins < view.upgradeCost} onClick={() => commands.upgradeHouse(view.id)}>
                {t('More room for {cost}', { cost: view.upgradeCost })}
              </button>
            ) : (
              <span className="hint">{t('Fully upgraded')}</span>
            )}
          </div>
        </>
      )}
      <div className="button-row">
        <button className="btn btn--secondary btn--small" onClick={() => commands.startMove(view.id)}>
          {t('Move')}
        </button>
        <button className="btn btn--quiet btn--small" disabled={!view.canStore} onClick={() => commands.storeStructure(view.id)} title={view.canStore ? undefined : t('Empty it first')}>
          {t('Put away')}
        </button>
      </div>
    </div>
  );
}
