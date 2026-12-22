import type { ReactElement, ReactNode } from 'react';
import type { ItemView } from '../app/uiStore';
import { CoinIcon } from './icons';
import { ItemIcon } from './ItemIcon';
import { useLanguage, useT } from './useT';

/** Small pieces shared by the facility panels: an item's picture and name, coins and prices. */

/** The item's picture (v1.4; before, a coloured dot). */
export function Swatch({ item }: { item: ItemView }): ReactElement {
  return <ItemIcon itemId={item.itemId} color={item.color} size={30} className="row__icon" />;
}

export function ItemName({ item }: { item: ItemView }): ReactElement {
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

export function Price({ amount }: { amount: number }): ReactElement {
  return (
    <span className="price">
      <CoinIcon size={14} />
      {amount.toLocaleString('en-US')}
    </span>
  );
}

/** Today's price, with an arrow and the usual price when it differs (v1.4). */
export function TodayPrice({ price, usual }: { price: number; usual: number }): ReactElement {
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

export function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }): ReactElement {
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
