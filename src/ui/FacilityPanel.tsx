import { useState, type ReactElement, type ReactNode } from 'react';
import { useGame } from '../app/GameContext';
import { useUi, type ItemView, type PanelView } from '../app/uiStore';
import { formatDuration } from '../farming/growth';
import { Dialog } from './Dialog';
import { CoinIcon } from './icons';
import { GatePanel, JournalPanel, NpcPanel, WorkersPanel } from './WorldPanels';
import { BuildPanel, StructurePanel } from './BuildPanels';
import { SleepPanel } from './SleepPanel';

function Swatch({ item }: { item: ItemView }): ReactElement {
  return <span className={`item__swatch item__swatch--${item.kind}`} style={{ background: item.color }} aria-hidden="true" />;
}

function ItemName({ item }: { item: ItemView }): ReactElement {
  return (
    <span className="row__name">
      {item.name}
      {item.localName && <span className="row__local">{item.localName}</span>}
    </span>
  );
}

export function Coins({ amount }: { amount: number }): ReactElement {
  return (
    <span className="coins" aria-label={`${amount} coins`}>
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
  const harvest = view.backpack.filter((i) => i.kind === 'produce' || i.kind === 'product');
  return (
    <div className="barn">
      <div className="barn__cols">
        <Section title="Backpack" aside={`${view.backpackUsed} of ${view.backpackCapacity} slots`}>
          <button className="btn btn--primary btn--small" disabled={harvest.length === 0} onClick={() => commands.storeHarvest()}>
            Store all harvest
          </button>
          <ul className="rows">
            {view.backpack.length === 0 && <li className="hint">Your backpack is empty.</li>}
            {view.backpack.map((i) => (
              <li key={i.itemId} className="row">
                <Swatch item={i} />
                <ItemName item={i} />
                <span className="row__qty">{i.quantity}</span>
                <span className="row__actions">
                  <button className="chip-button" onClick={() => commands.moveItem(i.itemId, 1, 'backpack', 'warehouse')} aria-label={`Store 1 ${i.name}`}>
                    Store 1
                  </button>
                  <button className="chip-button" onClick={() => commands.moveItem(i.itemId, i.quantity, 'backpack', 'warehouse')} aria-label={`Store all ${i.name}`}>
                    All
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </Section>
        <Section title="Barn" aside={`${view.warehouseUsed} of ${view.warehouseCapacity} slots`}>
          <ul className="rows">
            {view.warehouse.length === 0 && <li className="hint">Nothing stored yet.</li>}
            {view.warehouse.map((i) => (
              <li key={i.itemId} className="row">
                <Swatch item={i} />
                <ItemName item={i} />
                <span className="row__qty">{i.quantity}</span>
                <span className="row__actions">
                  <button className="chip-button" onClick={() => commands.moveItem(i.itemId, 1, 'warehouse', 'backpack')} aria-label={`Take 1 ${i.name}`}>
                    Take 1
                  </button>
                  <button className="chip-button" onClick={() => commands.moveItem(i.itemId, i.quantity, 'warehouse', 'backpack')} aria-label={`Take all ${i.name}`}>
                    All
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </Section>
      </div>
      <div className="upgrade">
        <span>Backpack: {view.backpackCapacity} slots</span>
        {view.backpackUpgradeCost !== null ? (
          <button className="btn btn--secondary btn--small" disabled={coins < view.backpackUpgradeCost} onClick={() => commands.upgradeBackpack()}>
            Bigger backpack for <Price amount={view.backpackUpgradeCost} />
          </button>
        ) : (
          <span className="hint">Biggest backpack</span>
        )}
      </div>
      <div className="upgrade">
        <span>
          Barn level {view.level} of {view.maxLevel}
        </span>
        {view.upgradeCost !== null ? (
          <button className="btn btn--secondary btn--small" disabled={coins < view.upgradeCost} onClick={() => commands.upgradeBarn()}>
            Upgrade for <Price amount={view.upgradeCost} />
          </button>
        ) : (
          <span className="hint">Fully upgraded</span>
        )}
      </div>
    </div>
  );
}

function MarketPanel({ view }: { view: Extract<PanelView, { kind: 'market' }> }): ReactElement {
  const { commands, store } = useGame();
  const coins = useUi(store, (s) => s.coins);
  const [tab, setTab] = useState<'sell' | 'buy'>('sell');
  return (
    <div className="market">
      <div className="segmented segmented--two" role="tablist" aria-label="Market">
        <button role="tab" aria-selected={tab === 'sell'} className={tab === 'sell' ? 'is-on' : ''} onClick={() => setTab('sell')}>
          Sell
        </button>
        <button role="tab" aria-selected={tab === 'buy'} className={tab === 'buy' ? 'is-on' : ''} onClick={() => setTab('buy')}>
          Buy
        </button>
      </div>
      {tab === 'sell' ? (
        <ul className="rows" aria-label="Things you can sell">
          {view.sell.length === 0 && <li className="hint">Nothing to sell yet. Harvest crops or make products, then come back.</li>}
          {view.sell.map((r) => (
            <li key={r.item.itemId} className="row">
              <Swatch item={r.item} />
              <ItemName item={r.item} />
              <span className="row__meta">
                <span>{r.item.quantity} owned</span>
                <span>
                  <Price amount={r.price} /> each
                </span>
              </span>
              <span className="row__actions">
                <button className="chip-button" onClick={() => commands.sell(r.item.itemId, 1)} aria-label={`Sell 1 ${r.item.name}`}>
                  Sell 1
                </button>
                <button className="chip-button chip-button--strong" onClick={() => commands.sell(r.item.itemId, r.item.quantity)} aria-label={`Sell all ${r.item.name}`}>
                  Sell all <Price amount={r.price * r.item.quantity} />
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="rows" aria-label="Shop">
          {view.shop.map((r) => (
            <li key={r.item.itemId} className="row">
              <Swatch item={r.item} />
              <ItemName item={r.item} />
              <span className="row__meta">
                <span>{r.owned} owned</span>
                <span>
                  <Price amount={r.price} /> each
                </span>
              </span>
              <span className="row__actions">
                <button className="chip-button" disabled={coins < r.price} onClick={() => commands.buy(r.item.itemId, 1)} aria-label={`Buy 1 ${r.item.name}`}>
                  Buy 1
                </button>
                <button className="chip-button" disabled={coins < r.price * 5} onClick={() => commands.buy(r.item.itemId, 5)} aria-label={`Buy 5 ${r.item.name}`}>
                  Buy 5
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
  return (
    <div className="orders">
      <div className="orders__grid">
        {view.orders.map((o) => (
          <article key={o.id} className={`order${o.ready ? ' is-ready' : ''}`} aria-label={`Order from ${o.requester}`}>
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
              Reward <Price amount={o.reward} />
            </p>
            <div className="order__actions">
              <button className="btn btn--primary btn--small" disabled={!o.ready} onClick={() => commands.deliverOrder(o.id)}>
                Deliver
              </button>
              <button className="link-button" onClick={() => commands.discardOrder(o.id)}>
                Set aside
              </button>
            </div>
          </article>
        ))}
        {view.orders.length === 0 && <p className="hint">No orders right now.</p>}
      </div>
      {view.nextOrderInMs !== null && <p className="hint">Next order arrives in {formatDuration(view.nextOrderInMs)}.</p>}
      <p className="hint">Orders are filled from your backpack first, then the barn. Setting one aside has no penalty.</p>
    </div>
  );
}

function BuildingPanel({ view }: { view: Extract<PanelView, { kind: 'building' }> }): ReactElement {
  const { commands, store } = useGame();
  const coins = useUi(store, (s) => s.coins);
  if (!view.owned) {
    return (
      <div className="building">
        <p>{view.description}</p>
        <p>Recipes here: {view.recipes.map((r) => r.output.name.toLowerCase()).join(', ')}.</p>
        <button className="btn btn--primary" disabled={coins < view.buildCost} onClick={() => commands.buildFacility(view.id)}>
          Build for <Price amount={view.buildCost} />
        </button>
        {coins < view.buildCost && <p className="hint">You need {view.buildCost - coins} more coins. Sell harvest at the market or fill orders.</p>}
      </div>
    );
  }
  const used = view.queue.length;
  return (
    <div className="building">
      <Section title="Make" aside={`Queue ${used} of ${view.queueSlots}`}>
        <ul className="rows">
          {view.recipes.map((r) => (
            <li key={r.id} className="row row--recipe">
              <Swatch item={r.output} />
              <ItemName item={r.output} />
              <span className="row__meta">
                {r.inputs.map((i) => (
                  <span key={i.item.itemId} className={`need${i.have >= i.need ? ' is-met' : ''}`}>
                    {i.need} {i.item.name.toLowerCase()}, have {i.have}
                  </span>
                ))}
                <span className="need need--time">{formatDuration(r.durationSec * 1000)}</span>
              </span>
              <span className="row__actions">
                <button className="chip-button chip-button--strong" disabled={!r.canMake} onClick={() => commands.queueRecipe(view.id, r.id)} aria-label={`Make ${r.output.name}`} title={r.reason}>
                  Make
                </button>
              </span>
            </li>
          ))}
        </ul>
      </Section>
      {view.queue.length > 0 && (
        <Section title="In progress">
          <ul className="queue">
            {view.queue.map((q) => (
              <li key={q.jobId} className={`queue__item queue__item--${q.state}`}>
                <Swatch item={q.output} />
                <span className="row__name">{q.output.name}</span>
                <span className="queue__status">{q.state === 'working' ? `${formatDuration(q.remainingMs)} left` : q.state === 'paused' ? 'Waiting for space' : 'Next up'}</span>
                <div className="progress">
                  <div className="progress__fill" style={{ width: `${Math.round(q.progress * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section title="Ready to collect" aside={`${view.storageUsed} of ${view.storageItems}`}>
        {view.paused && <p className="warning">Storage is full, so production is paused. Collect to continue; nothing is lost.</p>}
        {view.storage.length === 0 ? (
          <p className="hint">Finished goods wait here.</p>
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
                Collect to backpack
              </button>
              <button className="btn btn--secondary btn--small" onClick={() => commands.collect(view.id, 'warehouse')}>
                Send to barn
              </button>
            </div>
          </>
        )}
      </Section>
      <div className="upgrade">
        <span>
          Level {view.level} of {view.maxLevel}
        </span>
        {view.upgradeCost !== null ? (
          <button className="btn btn--secondary btn--small" disabled={coins < view.upgradeCost} onClick={() => commands.upgradeFacility(view.id)}>
            Upgrade for <Price amount={view.upgradeCost} />
          </button>
        ) : (
          <span className="hint">Fully upgraded</span>
        )}
      </div>
    </div>
  );
}

const TITLES: Record<PanelView['kind'], string> = { barn: 'Barn', market: 'Market stall', orders: 'Order board', building: '', journal: 'Journal', gate: '', npc: '', workers: 'Worker hut', build: 'Build', structure: '', sleep: 'Sleep until morning?' };

export function FacilityPanel(): ReactElement | null {
  const { store, commands } = useGame();
  const view = useUi(store, (s) => s.panel);
  const coins = useUi(store, (s) => s.coins);
  if (!view) return null;
  const title = view.kind === 'building' || view.kind === 'gate' || view.kind === 'npc' || view.kind === 'structure' ? view.name : TITLES[view.kind];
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
    </Dialog>
  );
}
