import { useState, type ReactElement, type ReactNode } from 'react';
import { useGame } from '../app/GameContext';
import { useUi, type ItemView, type PanelView } from '../app/uiStore';
import { formatDuration } from '../farming/growth';
import { Dialog } from './Dialog';
import { CoinIcon } from './icons';
import { ItemIcon } from './ItemIcon';
import { GatePanel, JournalPanel, NpcPanel, WorkersPanel } from './WorldPanels';
import { BuildPanel, StructurePanel } from './BuildPanels';
import { SleepPanel } from './SleepPanel';
import { GuidePanel } from './GuidePanel';
import { useLanguage, useT } from './useT';
import { mark } from '../i18n/i18n';

/** The item's picture (v1.4; before, a coloured dot). */
function Swatch({ item }: { item: ItemView }): ReactElement {
  return <ItemIcon itemId={item.itemId} color={item.color} size={30} className="row__icon" />;
}

function ItemName({ item }: { item: ItemView }): ReactElement {
  // The Indonesian name under the English one; in Bahasa Indonesia the name already is it.
  const english = useLanguage() === 'en';
  return (
    <span className="row__name">
      {item.name}
      {english && item.localName && <span className="row__local">{item.localName}</span>}
    </span>
  );
}

export function Coins({ amount }: { amount: number }): ReactElement {
  const t = useT();
  return (
    <span className="coins" aria-label={t('{n} coins', { n: amount })}>
      <CoinIcon size={18} />
      <span className="coins__amount">{amount.toLocaleString('en-US')}</span>
    </span>
  );
}

function Price({ amount }: { amount: number }): ReactElement {
  return (
    <span className="price">
      <CoinIcon size={14} />
      {amount.toLocaleString('en-US')}
    </span>
  );
}

/** Today's price, with an arrow and the usual price when it differs (v1.4). */
function TodayPrice({ price, usual }: { price: number; usual: number }): ReactElement {
  const t = useT();
  const trend = price > usual ? 'up' : price < usual ? 'down' : null;
  return (
    <span className="today-price" aria-label={trend ? t('{price} each today, usually {usual}', { price, usual }) : t('{price} each', { price })}>
      <Price amount={price} />
      {trend && (
        <svg className={`trend trend--${trend}`} width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
          <path d={trend === 'up' ? 'M5 1.5 9 7.5H1z' : 'M5 8.5 1 2.5h8z'} fill="currentColor" />
        </svg>
      )}{' '}
      {t('each')}
      {trend && <span className="today-price__usual">{t('usually {n}', { n: usual })}</span>}
    </span>
  );
}

function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }): ReactElement {
  return (
    <section className="fsection">
      <div className="fsection__head">
        <h3>{title}</h3>
        {aside && <span className="fsection__aside">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

function BarnPanel({ view }: { view: Extract<PanelView, { kind: 'barn' }> }): ReactElement {
  const { commands, store } = useGame();
  const coins = useUi(store, (s) => s.coins);
  const t = useT();
  // What "Store all harvest" moves (the same kinds as storeHarvest; v1.11 adds fish and materials).
  const harvest = view.backpack.filter((i) => i.kind === 'produce' || i.kind === 'product' || i.kind === 'material' || i.kind === 'fish');
  return (
    <div className="barn">
      <div className="barn__cols">
        <Section title={t('Backpack')} aside={t('{used} of {capacity} slots', { used: view.backpackUsed, capacity: view.backpackCapacity })}>
          <button className="btn btn--primary btn--small" disabled={harvest.length === 0} onClick={() => commands.storeHarvest()}>
            {t('Store all harvest')}
          </button>
          <ul className="rows">
            {view.backpack.length === 0 && <li className="hint">{t('Your backpack is empty.')}</li>}
            {view.backpack.map((i) => (
              <li key={i.itemId} className="row">
                <Swatch item={i} />
                <ItemName item={i} />
                <span className="row__qty">{i.quantity}</span>
                <span className="row__actions">
                  <button className="chip-button" onClick={() => commands.moveItem(i.itemId, 1, 'backpack', 'warehouse')} aria-label={t('Store 1 {name}', { name: i.name })}>
                    {t('Store 1')}
                  </button>
                  <button className="chip-button" onClick={() => commands.moveItem(i.itemId, i.quantity, 'backpack', 'warehouse')} aria-label={t('Store all {name}', { name: i.name })}>
                    {t('All')}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </Section>
        <Section title={t('Barn')} aside={t('{used} of {capacity} slots', { used: view.warehouseUsed, capacity: view.warehouseCapacity })}>
          <ul className="rows">
            {view.warehouse.length === 0 && <li className="hint">{t('Nothing stored yet.')}</li>}
            {view.warehouse.map((i) => (
              <li key={i.itemId} className="row">
                <Swatch item={i} />
                <ItemName item={i} />
                <span className="row__qty">{i.quantity}</span>
                <span className="row__actions">
                  <button className="chip-button" onClick={() => commands.moveItem(i.itemId, 1, 'warehouse', 'backpack')} aria-label={t('Take 1 {name}', { name: i.name })}>
                    {t('Take 1')}
                  </button>
                  <button className="chip-button" onClick={() => commands.moveItem(i.itemId, i.quantity, 'warehouse', 'backpack')} aria-label={t('Take all {name}', { name: i.name })}>
                    {t('All')}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </Section>
      </div>
      <div className="upgrade">
        <span>{t('Backpack: {n} slots', { n: view.backpackCapacity })}</span>
        {view.backpackUpgradeCost !== null ? (
          <button className="btn btn--secondary btn--small" disabled={coins < view.backpackUpgradeCost} onClick={() => commands.upgradeBackpack()}>
            {t('Bigger backpack for')} <Price amount={view.backpackUpgradeCost} />
          </button>
        ) : (
          <span className="hint">{t('Biggest backpack')}</span>
        )}
      </div>
      <div className="upgrade">
        <span>{t('Barn level {level} of {max}', { level: view.level, max: view.maxLevel })}</span>
        {view.upgradeCost !== null ? (
          <button className="btn btn--secondary btn--small" disabled={coins < view.upgradeCost} onClick={() => commands.upgradeBarn()}>
            {t('Upgrade for')} <Price amount={view.upgradeCost} />
          </button>
        ) : (
          <span className="hint">{t('Fully upgraded')}</span>
        )}
      </div>
    </div>
  );
}

function MarketPanel({ view }: { view: Extract<PanelView, { kind: 'market' }> }): ReactElement {
  const { commands, store } = useGame();
  const coins = useUi(store, (s) => s.coins);
  const [tab, setTab] = useState<'sell' | 'buy'>('sell');
  const t = useT();
  return (
    <div className="market">
      <div className="segmented segmented--two" role="tablist" aria-label={t('Market')}>
        <button role="tab" aria-selected={tab === 'sell'} className={tab === 'sell' ? 'is-on' : ''} onClick={() => setTab('sell')}>
          {t('Sell')}
        </button>
        <button role="tab" aria-selected={tab === 'buy'} className={tab === 'buy' ? 'is-on' : ''} onClick={() => setTab('buy')}>
          {t('Buy')}
        </button>
      </div>
      {tab === 'sell' ? (
        <>
        <p className="market__today">
          {view.hot && (
            <span className="market__hot">
              {t('In demand today:')} <ItemIcon itemId={view.hot.item.itemId} color={view.hot.item.color} size={18} className="market__hot-icon" /> <strong>{view.hot.item.name}</strong> <Price amount={view.hot.price} />
            </span>
          )}
          <span className="market__tip">{t('Prices change every day. Keep your harvest in the barn and sell when it’s scarce.')}</span>
        </p>
        <ul className="rows" aria-label={t('Things you can sell')}>
          {view.sell.length === 0 && <li className="hint">{t('Nothing to sell yet. Harvest crops or make products, then come back.')}</li>}
          {view.sell.map((r) => (
            <li key={r.item.itemId} className="row">
              <Swatch item={r.item} />
              <ItemName item={r.item} />
              <span className="row__meta">
                {r.hot && <span className="price-tag price-tag--hot">{t('In demand today')}</span>}
                {r.supply === 'plentiful' && <span className="price-tag price-tag--low">{t('Peak harvest')}</span>}
                {r.supply === 'scarce' && <span className="price-tag price-tag--high">{t('Scarce')}</span>}
                <span>{t('{n} owned', { n: r.item.quantity })}</span>
                <TodayPrice price={r.price} usual={r.usual} />
              </span>
              <span className="row__actions">
                <button className="chip-button" onClick={() => commands.sell(r.item.itemId, 1)} aria-label={t('Sell 1 {name}', { name: r.item.name })}>
                  {t('Sell 1')}
                </button>
                <button className="chip-button chip-button--strong" onClick={() => commands.sell(r.item.itemId, r.item.quantity)} aria-label={t('Sell all {name}', { name: r.item.name })}>
                  {t('Sell all')} <Price amount={r.price * r.item.quantity} />
                </button>
              </span>
            </li>
          ))}
        </ul>
        </>
      ) : (
        <ul className="rows" aria-label={t('Shop')}>
          {view.shop.map((r) => (
            <li key={r.item.itemId} className="row">
              <Swatch item={r.item} />
              <ItemName item={r.item} />
              <span className="row__meta">
                {r.season?.inSeason && <span className="season-tag">{t('In season')}</span>}
                {r.season && !r.season.inSeason && r.season.best && <span className="season-tag season-tag--later">{r.season.best === 'rainy' ? t('Best in the rainy season') : t('Best in the dry season')}</span>}
                <span>{t('{n} owned', { n: r.owned })}</span>
                <span>
                  <Price amount={r.price} /> {t('each')}
                </span>
              </span>
              <span className="row__actions">
                <button className="chip-button" disabled={coins < r.price} onClick={() => commands.buy(r.item.itemId, 1)} aria-label={t('Buy 1 {name}', { name: r.item.name })}>
                  {t('Buy 1')}
                </button>
                <button className="chip-button" disabled={coins < r.price * 5} onClick={() => commands.buy(r.item.itemId, 5)} aria-label={t('Buy 5 {name}', { name: r.item.name })}>
                  {t('Buy 5')}
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function OrdersPanel({ view }: { view: Extract<PanelView, { kind: 'orders' }> }): ReactElement {
  const { commands } = useGame();
  const t = useT();
  return (
    <div className="orders">
      <div className="orders__grid">
        {view.orders.map((o) => (
          <article key={o.id} className={`order${o.ready ? ' is-ready' : ''}`} aria-label={t('Order from {name}', { name: o.requester })}>
            <h3 className="order__from">{o.requester}</h3>
            <ul className="order__lines">
              {o.lines.map((l) => (
                <li key={l.item.itemId} className={l.have >= l.need ? 'is-met' : ''}>
                  <Swatch item={l.item} />
                  <span className="row__name">{l.item.name}</span>
                  <span className="order__count">
                    {Math.min(l.have, l.need)}/{l.need}
                  </span>
                </li>
              ))}
            </ul>
            <p className="order__reward">
              {t('Reward')} <Price amount={o.reward} />
            </p>
            <div className="order__actions">
              <button className="btn btn--primary btn--small" disabled={!o.ready} onClick={() => commands.deliverOrder(o.id)}>
                {t('Deliver')}
              </button>
              <button className="link-button" onClick={() => commands.discardOrder(o.id)}>
                {t('Set aside')}
              </button>
            </div>
          </article>
        ))}
        {view.orders.length === 0 && <p className="hint">{t('No orders right now.')}</p>}
      </div>
      {view.nextOrderInMs !== null && <p className="hint">{t('Next order arrives in {time}.', { time: formatDuration(view.nextOrderInMs) })}</p>}
      <p className="hint">{t('Orders are filled from your backpack first, then the barn. Setting one aside has no penalty.')}</p>
    </div>
  );
}

function BuildingPanel({ view }: { view: Extract<PanelView, { kind: 'building' }> }): ReactElement {
  const { commands, store } = useGame();
  const coins = useUi(store, (s) => s.coins);
  const t = useT();
  if (!view.owned) {
    return (
      <div className="building">
        <p>{view.description}</p>
        <p>{t('Recipes here: {list}.', { list: view.recipes.map((r) => r.output.name.toLowerCase()).join(', ') })}</p>
        <button className="btn btn--primary" disabled={coins < view.buildCost} onClick={() => commands.buildFacility(view.id)}>
          {t('Build for')} <Price amount={view.buildCost} />
        </button>
        {coins < view.buildCost && <p className="hint">{t('You need {n} more coins. Sell harvest at the market or fill orders.', { n: view.buildCost - coins })}</p>}
      </div>
    );
  }
  const used = view.queue.length;
  return (
    <div className="building">
      <Section title={t('Make')} aside={t('Queue {used} of {slots}', { used, slots: view.queueSlots })}>
        <ul className="rows">
          {view.recipes.map((r) => (
            <li key={r.id} className="row row--recipe">
              <Swatch item={r.output} />
              <ItemName item={r.output} />
              <span className="row__meta">
                {r.inputs.map((i) => (
                  <span key={i.item.itemId} className={`need${i.have >= i.need ? ' is-met' : ''}`}>
                    <ItemIcon itemId={i.item.itemId} color={i.item.color} size={16} className="need__icon" />
                    {t('{need} {name}, have {have}', { need: i.need, name: i.item.name.toLowerCase(), have: i.have })}
                  </span>
                ))}
                <span className="need need--time">{formatDuration(r.durationSec * 1000)}</span>
              </span>
              <span className="row__actions">
                <button className="chip-button chip-button--strong" disabled={!r.canMake} onClick={() => commands.queueRecipe(view.id, r.id)} aria-label={t('Make {name}', { name: r.output.name })} title={r.reason}>
                  {t('Make')}
                </button>
              </span>
            </li>
          ))}
        </ul>
      </Section>
      {view.queue.length > 0 && (
        <Section title={t('In progress')}>
          <ul className="queue">
            {view.queue.map((q) => (
              <li key={q.jobId} className={`queue__item queue__item--${q.state}`}>
                <Swatch item={q.output} />
                <span className="row__name">{q.output.name}</span>
                <span className="queue__status">{q.state === 'working' ? t('{time} left', { time: formatDuration(q.remainingMs) }) : q.state === 'paused' ? t('Waiting for space') : t('Next up')}</span>
                <div className="progress">
                  <div className="progress__fill" style={{ width: `${Math.round(q.progress * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section title={t('Ready to collect')} aside={t('{current} of {target}', { current: view.storageUsed, target: view.storageItems })}>
        {view.paused && <p className="warning">{t('Storage is full, so production is paused. Collect to continue; nothing is lost.')}</p>}
        {view.storage.length === 0 ? (
          <p className="hint">{t('Finished goods wait here.')}</p>
        ) : (
          <>
            <ul className="rows">
              {view.storage.map((i) => (
                <li key={i.itemId} className="row">
                  <Swatch item={i} />
                  <ItemName item={i} />
                  <span className="row__qty">{i.quantity}</span>
                </li>
              ))}
            </ul>
            <div className="button-row">
              <button className="btn btn--primary btn--small" onClick={() => commands.collect(view.id, 'backpack')}>
                {t('Collect to backpack')}
              </button>
              <button className="btn btn--secondary btn--small" onClick={() => commands.collect(view.id, 'warehouse')}>
                {t('Send to barn')}
              </button>
            </div>
          </>
        )}
      </Section>
      <div className="upgrade">
        <span>{t('Level {level} of {max}', { level: view.level, max: view.maxLevel })}</span>
        {view.upgradeCost !== null ? (
          <button className="btn btn--secondary btn--small" disabled={coins < view.upgradeCost} onClick={() => commands.upgradeFacility(view.id)}>
            {t('Upgrade for')} <Price amount={view.upgradeCost} />
          </button>
        ) : (
          <span className="hint">{t('Fully upgraded')}</span>
        )}
      </div>
    </div>
  );
}

const TITLES: Record<PanelView['kind'], string> = { barn: mark('Barn'), market: mark('Market stall'), orders: mark('Order board'), building: '', journal: mark('Journal'), gate: '', npc: '', workers: mark('Worker hut'), build: mark('Build'), structure: '', sleep: mark('Sleep until morning?'), guide: mark('Guide') };

export function FacilityPanel(): ReactElement | null {
  const { store, commands } = useGame();
  const view = useUi(store, (s) => s.panel);
  const coins = useUi(store, (s) => s.coins);
  const t = useT();
  if (!view) return null;
  const title = view.kind === 'building' || view.kind === 'gate' || view.kind === 'npc' || view.kind === 'structure' ? view.name : t(TITLES[view.kind]);
  return (
    <Dialog title={title} onClose={() => commands.closePanel()} wide headerExtra={<Coins amount={coins} />}>
      {view.kind === 'barn' && <BarnPanel view={view} />}
      {view.kind === 'market' && <MarketPanel view={view} />}
      {view.kind === 'orders' && <OrdersPanel view={view} />}
      {view.kind === 'building' && <BuildingPanel view={view} />}
      {view.kind === 'journal' && <JournalPanel view={view} />}
      {view.kind === 'gate' && <GatePanel view={view} />}
      {view.kind === 'npc' && <NpcPanel view={view} />}
      {view.kind === 'workers' && <WorkersPanel view={view} />}
      {view.kind === 'build' && <BuildPanel view={view} />}
      {view.kind === 'structure' && <StructurePanel view={view} />}
      {view.kind === 'sleep' && <SleepPanel view={view} />}
      {view.kind === 'guide' && <GuidePanel view={view} />}
    </Dialog>
  );
}
