import { useState, type ReactElement } from 'react';
import { useGame } from '../app/GameContext';
import { useUi, type BuyerView, type ItemView, type PanelView } from '../app/uiStore';
import { ItemIcon } from './ItemIcon';
import { ItemName, Price, Swatch, TodayPrice } from './rowBits';
import { useT } from './useT';

type MarketView = Extract<PanelView, { kind: 'market' }>;
type SeedShopView = Extract<PanelView, { kind: 'seed-shop' }>;
type Tab = 'serve' | 'middleman';

const SKIN = ['#e7b48a', '#c98c5e', '#a8714a', '#f0c49b', '#8d5b3a', '#d9a173'];
const CLOTH = ['#c0392b', '#2e86ab', '#7d5ba6', '#e1a522', '#3c8d5a', '#d35d8d'];

/** A buyer's face (v1.12): their look, and their mood in the eyebrows and mouth. */
function BuyerFace({ look, mood }: { look: number; mood: BuyerView['mood'] }): ReactElement {
  const skin = SKIN[look % SKIN.length];
  const cloth = CLOTH[(look * 5 + 1) % CLOTH.length];
  const scarf = look % 3 === 0;
  const cap = look % 3 === 1;
  const mouth = mood === 'happy' ? 'M21 37q5 5 10 0' : mood === 'unsure' ? 'M21 38h10' : 'M21 39q5-4 10 0';
  const brows = mood === 'cross' ? ['M17 24l6 2', 'M35 24l-6 2'] : mood === 'unsure' ? ['M17 25h6', 'M29 24l6 1'] : ['M17 24q3-2 6 0', 'M29 24q3-2 6 0'];
  return (
    <svg className={`buyer-face buyer-face--${mood}`} width="64" height="64" viewBox="0 0 52 52" aria-hidden="true">
      <circle cx="26" cy="26" r="25" fill="#fff3da" />
      <path d="M8 52q2-12 18-12t18 12z" fill={cloth} />
      {scarf && <path d="M10 30q0-22 16-22t16 22q-2 10-16 12-14-2-16-12z" fill={cloth} />}
      <ellipse cx="26" cy="29" rx="12" ry="13" fill={skin} />
      {!scarf && <path d={cap ? 'M13 23q2-11 13-11t13 11z' : 'M14 25q0-12 12-12t12 12q-4-6-12-6t-12 6z'} fill={cap ? cloth : '#2b2119'} />}
      {cap && <path d="M24 21h20q-2 3-6 3H24z" fill={cloth} />}
      <path d={brows[0]} stroke="#2b2119" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <path d={brows[1]} stroke="#2b2119" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      <circle cx="20.5" cy="29" r="1.6" fill="#2b2119" />
      <circle cx="31.5" cy="29" r="1.6" fill="#2b2119" />
      <path d={mouth} stroke="#7a2e22" strokeWidth="1.8" fill="none" strokeLinecap="round" />
    </svg>
  );
}

/** The buyer, their wish, the scale and the crates: the player serves them by hand. */
function Serve({ view }: { view: MarketView }): ReactElement {
  const { commands } = useGame();
  const t = useT();
  const b = view.buyer;
  if (view.crates.length === 0) {
    return <p className="hint stall__empty">{t('Nothing a buyer would want yet. Harvest crops, catch fish or make products, then come back.')}</p>;
  }
  return (
    <div className="stall">
      {b ? (
        <section className={`buyer buyer--${b.mood} buyer--${b.kind}`} aria-label={t('Buyer: {name}', { name: b.name })} data-kind={b.kind}>
          <div className="buyer__who">
            <BuyerFace look={b.look} mood={b.mood} />
            <span className="buyer__name">{b.name}</span>
            {b.kindLabel && <span className="buyer__kind">{b.kindLabel}</span>}
          </div>
          <div className="buyer__talk">
            <p className="buyer__line">{b.line}</p>
            <div className="buyer__wait" role="meter" aria-label={t('Patience')} aria-valuemin={0} aria-valuemax={b.patienceMs} aria-valuenow={b.leftMs}>
              <span className="buyer__wait-fill" style={{ width: `${Math.round((b.leftMs / b.patienceMs) * 100)}%` }} />
            </div>
            <p className="buyer__tip">
              {b.kind === 'bulk'
                ? t('Bonus for the whole lot: +{n} coins', { n: b.bonus })
                : b.kind === 'haggler'
                  ? b.kindNote
                  : b.tipLeftMs > 0
                    ? t('Serve quickly for a tip: {s} s', { s: Math.ceil(b.tipLeftMs / 1000) })
                    : t('Too slow for a tip now.')}
            </p>
          </div>
        </section>
      ) : (
        <p className="buyer buyer--away" aria-live="polite">
          {view.farewell ?? view.status ?? t('The next buyer is coming…')}
        </p>
      )}
      {b && (
        <section className="scale" aria-label={t('The scale')}>
          <div className="scale__pan">
            {Array.from({ length: b.quantity }, (_, i) => (
              <span key={i} className={`scale__slot${i < b.onScale ? ' is-full' : ''}`}>
                {i < b.onScale ? <ItemIcon itemId={b.item.itemId} color={b.item.color} size={26} /> : null}
              </span>
            ))}
          </div>
          <span className="scale__count">
            {t('{n} of {total} {item}', { n: b.onScale, total: b.quantity, item: b.item.name.toLowerCase() })}
          </span>
          <button className="chip-button" disabled={b.onScale === 0} onClick={() => commands.buyerUnpick()} aria-label={t('Take one off the scale')}>
            −1
          </button>
        </section>
      )}
      <ul className="crates" aria-label={t('Your crates')}>
        {view.crates.map((c) => (
          <li key={c.itemId} data-item={c.itemId}>
            <button className={`crate${b && c.itemId === b.item.itemId ? ' is-asked' : ''}`} disabled={!b} onClick={() => commands.buyerPick(c.itemId)} aria-label={t('Put {name} on the scale ({n} left)', { name: c.name, n: c.quantity - (b && c.itemId === b.item.itemId ? b.onScale : 0) })}>
              <ItemIcon itemId={c.itemId} color={c.color} size={30} />
              <span className="crate__name">{c.name}</span>
              <span className="crate__n">{c.quantity - (b && c.itemId === b.item.itemId ? b.onScale : 0)}</span>
            </button>
          </li>
        ))}
      </ul>
      {b && (
        <div className="stall__deal">
          <span className="stall__sum">
            {t('{n} × {price}', { n: b.quantity, price: b.offer })} = <Price amount={b.total} />
            <span className="stall__day">{t('(market: {price} each)', { price: b.price })}</span>
          </span>
          <div className="stall__buttons">
            <button className="btn btn--secondary btn--small" onClick={() => commands.buyerAskMore()}>
              {t('Ask for more')}
            </button>
            <button className="btn btn--primary btn--small" disabled={b.onScale !== b.quantity} onClick={() => commands.buyerHandOver()}>
              {t('Hand over')}
            </button>
          </div>
          <button className="link-button" onClick={() => commands.buyerSendAway()}>
            {t('Not today')}
          </button>
        </div>
      )}
    </div>
  );
}

/** The tengkulak: everything of a kind at once, for less. */
function Middleman({ view }: { view: MarketView }): ReactElement {
  const { commands } = useGame();
  const t = useT();
  return (
    <>
      <p className="market__today">
        <span className="market__tip">{t('The tengkulak buys everything at once, but pays less than buyers at the stall.')}</span>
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
              <span className="row__middleman">
                <Price amount={r.middleman} /> {t('each')}
              </span>
              <span className="row__market">
                {t('Market:')} <TodayPrice price={r.price} usual={r.usual} />
              </span>
            </span>
            <span className="row__actions">
              <button className="chip-button" onClick={() => commands.sellToMiddleman(r.item.itemId, 1)} aria-label={t('Sell 1 {name}', { name: r.item.name })}>
                {t('Sell 1')}
              </button>
              <button className="chip-button chip-button--strong" onClick={() => commands.sellToMiddleman(r.item.itemId, r.item.quantity)} aria-label={t('Sell all {name}', { name: r.item.name })}>
                {t('Sell all')} <Price amount={r.middleman * r.item.quantity} />
              </button>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

function Shop({ view }: { view: SeedShopView }): ReactElement {
  const { commands, store } = useGame();
  const coins = useUi(store, (s) => s.coins);
  const t = useT();
  return (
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
  );
}

function HotToday({ hot }: { hot: { item: ItemView; price: number } | null }): ReactElement | null {
  const t = useT();
  if (!hot) return null;
  return (
    <p className="market__today market__today--hot">
      <span className="market__hot">
        {t('In demand today:')} <ItemIcon itemId={hot.item.itemId} color={hot.item.color} size={18} className="market__hot-icon" /> <strong>{hot.item.name}</strong> <TodayPrice price={hot.price} usual={hot.price} />
      </span>
    </p>
  );
}

/**
 * The seed kiosk (v1.14): seeds and compost, across the road from the stall where the harvest
 * is sold (until v1.13 the stall's third tab).
 */
export function SeedShopPanel({ view }: { view: SeedShopView }): ReactElement {
  const t = useT();
  return (
    <div className="market">
      <p className="market__today">
        <span className="market__tip">{t('Seeds and compost. Sell your harvest at Bu Sari’s stall across the road.')}</span>
      </p>
      <Shop view={view} />
    </div>
  );
}

/**
 * The market stall (v1.12): serve the buyers yourself (pick what they ask for onto the scale,
 * agree a price, hand it over), or sell in bulk to the tengkulak for less. v1.14: buying is at
 * the seed kiosk.
 */
export function MarketPanel({ view }: { view: MarketView }): ReactElement {
  const [tab, setTab] = useState<Tab>('serve');
  const t = useT();
  const tabs: Array<[Tab, string]> = [
    ['serve', t('Serve buyers')],
    ['middleman', t('Tengkulak')],
  ];
  return (
    <div className="market">
      <div className="segmented" role="tablist" aria-label={t('Market')}>
        {tabs.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'is-on' : ''} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'serve' && <Serve view={view} />}
      {/* v1.14: the item of the day beside the tengkulak's prices (the serving side is a
          short panel now, beside the buyers walking up). */}
      {tab === 'middleman' && (
        <>
          <HotToday hot={view.hot} />
          <Middleman view={view} />
        </>
      )}
    </div>
  );
}
