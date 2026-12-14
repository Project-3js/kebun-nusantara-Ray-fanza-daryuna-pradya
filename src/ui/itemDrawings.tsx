import type { ReactElement, ReactNode } from 'react';
import { CROPS } from '../config/crops';
import { FISH, type FishDefinition } from '../config/fishing';

/**
 * Pictures of the game's items (v1.4), drawn for this game as small flat SVG "stickers":
 * a dark outline so they read on light and dark panels, two or three tones and a highlight.
 * Harvests show the crop itself; seeds show a sack with the crop on its label; saplings a
 * seedling in a polybag with the fruit on its label; goods show what they are made into.
 * Every drawing uses a 32×32 box.
 */

const LINE = '#3b2a1a';
const SHINE = 'rgb(255 255 255 / 0.45)';

export type Draw = () => ReactNode;

/** The usual outline for a shape. */
const o = { stroke: LINE, strokeWidth: 1.1, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };

function shine(d: string, width = 1.3): ReactElement {
  return <path d={d} fill="none" stroke={SHINE} strokeWidth={width} strokeLinecap="round" />;
}

/** Points round a circle, for spikes and scales. */
function around(n: number, cx: number, cy: number, rx: number, ry: number, start = 0): Array<[number, number, number]> {
  return Array.from({ length: n }, (_, i) => {
    const a = start + (i / n) * Math.PI * 2;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, a] as [number, number, number];
  });
}

// ---------------------------------------------------------------- harvests

const corn: Draw = () => (
  <>
    <path d="M16 3.5c4.4 0 6 5.6 6 11.8 0 6.1-2.5 10.7-6 10.7s-6-4.6-6-10.7C10 9.1 11.6 3.5 16 3.5z" fill="#f2c230" {...o} />
    <path d="M11 9.3h10M10.4 12.4h11.2M10.2 15.5h11.6M10.5 18.6h11M11.3 21.6h9.4M13.4 5.2v19.6M16 3.8v21.8M18.6 5.2v19.6" stroke="#cf961c" strokeWidth={0.8} fill="none" />
    <path d="M16 29.2c-5.8-1.8-8.6-7.6-8.2-16.2 2 4.4 4.4 8.6 8.2 11.2z" fill="#6aa83e" {...o} />
    <path d="M16 29.2c5.8-1.8 8.6-7.6 8.2-16.2-2 4.4-4.4 8.6-8.2 11.2z" fill="#4f8f32" {...o} />
    {shine('M12.6 7.6c-.6 3-.6 6 0 8.6')}
  </>
);

const chili: Draw = () => (
  <>
    <path d="M10.6 8.6c-2.2 7 1 15.6 12.4 19.6 1.6.5 2.3-1 1.2-2-6.8-5.2-8.4-11.8-8.4-17.2z" fill="#d2361f" {...o} />
    <path d="M9.6 8.8c1.2-2.3 5.6-2.3 6.8-.1-1.6 1.6-5 1.6-6.8.1z" fill="#3f8a3a" {...o} />
    <path d="M13 7.4c-.1-2.2 1-3.8 3.2-4.4" fill="none" stroke="#3f8a3a" strokeWidth={1.8} strokeLinecap="round" />
    {shine('M12.8 12.4c.2 4.8 2.2 8.6 6.2 11.6')}
  </>
);

const tomato: Draw = () => (
  <>
    <ellipse cx={16} cy={18.4} rx={11.4} ry={9.6} fill="#e04a2c" {...o} />
    <path d="M9 23.5c3.8 3 10.2 3 14 0" fill="none" stroke="#b8341c" strokeWidth={1} strokeLinecap="round" />
    <path d="M16 8.6l2 2.6 3.6-.8-2 2.6 2.6 1.6-3.7.3-1 2.4-1-2.4-3.7-.3 2.6-1.6-2-2.6 3.6.8z" fill="#3f8a3a" {...o} />
    <path d="M16 9.2V5.4" stroke="#3f8a3a" strokeWidth={1.8} strokeLinecap="round" />
    <ellipse cx={11.4} cy={14.8} rx={2.6} ry={1.6} fill={SHINE} transform="rotate(-25 11.4 14.8)" />
  </>
);

/** A long, slightly kidney-shaped mango, green at the stalk and ripe yellow-orange below. */
const mango: Draw = () => (
  <>
    <path d="M13.4 6.4c5.6-1.6 11 3.4 11.6 10.4.6 6.8-3.4 11.6-8.6 11.8-5.6.2-9.4-4.2-9.6-9.8-.2-4.6 1.6-6.4 2.4-8.4.8-2 2-3.4 4.2-4z" fill="#f2a83a" {...o} />
    <path d="M13.4 6.4c5.6-1.6 11 3.4 11.6 10.4-3.6-3.6-8.6-4.8-13.6-3.8-1.6.4-2.6.8-3.4 1.6.4-1.2 1-2.2 1.4-3.2.8-2 2-3.4 4-5z" fill="#a4bd3e" />
    <path d="M13.4 6.4c5.6-1.6 11 3.4 11.6 10.4.6 6.8-3.4 11.6-8.6 11.8-5.6.2-9.4-4.2-9.6-9.8-.2-4.6 1.6-6.4 2.4-8.4.8-2 2-3.4 4.2-4z" fill="none" {...o} />
    <path d="M14.2 6.2c.4-3 4-4.8 8-4.2-1 2.8-4.4 4.6-8 4.2z" fill="#4f8f32" {...o} />
    <path d="M13.6 6.6l-.6-2.4" stroke={LINE} strokeWidth={1.2} strokeLinecap="round" />
    {shine('M10.6 16.4c.2 3.6 1.8 6.6 4.8 8.2')}
  </>
);

const durian: Draw = () => (
  <>
    {around(14, 16, 18.6, 10.4, 10.8, -Math.PI / 2).map(([x, y, a], i) => {
      const tip = { x: 16 + Math.cos(a) * 13.4, y: 18.6 + Math.sin(a) * 13.6 };
      const l = { x: x + Math.cos(a + Math.PI / 2) * 2, y: y + Math.sin(a + Math.PI / 2) * 2 };
      const r = { x: x - Math.cos(a + Math.PI / 2) * 2, y: y - Math.sin(a + Math.PI / 2) * 2 };
      return <path key={i} d={`M${l.x.toFixed(2)} ${l.y.toFixed(2)}L${tip.x.toFixed(2)} ${tip.y.toFixed(2)}L${r.x.toFixed(2)} ${r.y.toFixed(2)}z`} fill="#7f9a30" {...o} />;
    })}
    <ellipse cx={16} cy={18.6} rx={10.6} ry={11} fill="#97b03c" {...o} />
    {around(9, 16, 18.6, 6, 6.4, 0.3).map(([x, y], i) => (
      <path key={i} d={`M${(x - 1.4).toFixed(2)} ${(y + 1).toFixed(2)}l1.4-2.2 1.4 2.2`} fill="none" stroke="#5f7a22" strokeWidth={0.9} strokeLinejoin="round" />
    ))}
    <path d="M14.8 18.2l1.2-2 1.2 2" fill="none" stroke="#5f7a22" strokeWidth={0.9} />
    <path d="M16 8V3.6" stroke="#6b4a2a" strokeWidth={2.2} strokeLinecap="round" />
    {shine('M10.4 15c.6-2 1.8-3.4 3.4-4.4')}
  </>
);

const salak: Draw = () => (
  <>
    <path d="M16 3.6c5 5 8.2 10.2 8.2 15.4 0 5.6-3.6 9.2-8.2 9.2s-8.2-3.6-8.2-9.2c0-5.2 3.2-10.4 8.2-15.4z" fill="#7a3f22" {...o} />
    {[9, 12.6, 16.2, 19.8, 23.4].map((y, row) =>
      [-6, -3, 0, 3, 6]
        .map((dx) => dx + (row % 2 ? 1.5 : 0))
        .filter((dx) => Math.abs(dx) < (y < 11 ? 3 : y < 14 ? 5.5 : 7))
        .map((dx) => <path key={`${row}-${dx}`} d={`M${16 + dx - 1.3} ${y}q1.3 1.8 2.6 0`} fill="none" stroke="#4a2312" strokeWidth={0.9} strokeLinecap="round" />),
    )}
    {shine('M11.4 14.6c-.4 2.6-.2 5 .8 7')}
  </>
);

const coffee: Draw = () => (
  <>
    <path d="M5.4 10.4c3.6-6 12.4-5.6 15-1.4-5 3.4-10.6 4.2-15 1.4z" fill="#3f8a3a" {...o} />
    <path d="M7.4 9.8c3.6-.6 7.8-1.2 11.4-.8" fill="none" stroke="#2c6a2a" strokeWidth={0.8} />
    <path d="M17 12.2c1-2.4 3-3.6 5.8-4" fill="none" stroke="#6b4a2a" strokeWidth={1.4} strokeLinecap="round" />
    <circle cx={18} cy={14.6} r={4} fill="#9d1e18" {...o} />
    <circle cx={11.8} cy={20} r={5.2} fill="#c22a20" {...o} />
    <circle cx={20.6} cy={22.4} r={5.2} fill="#d23a2c" {...o} />
    <circle cx={11.8} cy={23.4} r={0.8} fill={LINE} />
    <circle cx={20.6} cy={25.8} r={0.8} fill={LINE} />
    {shine('M9.6 18.2c.6-1.2 1.6-1.8 2.6-2')}
    {shine('M18.4 20.6c.6-1.2 1.6-1.8 2.6-2')}
  </>
);

/** Padi (gabah): a bundle of ripe stalks tied with straw. */
const rice: Draw = () => (
  <>
    {[
      'M15 29c-.4-7-1.2-13-4.6-19.4',
      'M16 29c0-7.6.4-14 2.6-20.6',
      'M17 29c.6-6.6 2.6-11.8 7.4-16.8',
      'M14 29c-1.4-5.6-3.6-10-8-13.6',
    ].map((d, i) => (
      <path key={i} d={d} fill="none" stroke="#b88a2a" strokeWidth={1.3} strokeLinecap="round" />
    ))}
    {[
      [10.4, 9.6, -60], [9.6, 12.2, -55], [11.4, 7.4, -70], [8.8, 14.8, -50],
      [18.6, 8.4, -100], [18.2, 11, -95], [19.2, 6, -105],
      [24.4, 12.2, -140], [22.6, 13.8, -135], [26, 10.4, -145],
      [6, 15.4, -35], [7.8, 17.2, -40], [4.6, 13.6, -30],
    ].map(([x, y, r], i) => (
      <ellipse key={i} cx={x} cy={y} rx={1.9} ry={1.1} transform={`rotate(${r} ${x} ${y})`} fill="#e9c24c" {...o} strokeWidth={0.8} />
    ))}
    <path d="M12.6 22.4c2.2.9 4.6.9 6.8 0l.3 2.2c-2.4 1-5 1-7.4 0z" fill="#8a5a2a" {...o} />
  </>
);

/** Beras: a woven bamboo bakul heaped with white rice. */
const riceGrain: Draw = () => (
  <>
    <path d="M6.6 16.4c1.4-6.2 5.4-8.6 9.4-8.6s8 2.4 9.4 8.6z" fill="#fbf8ef" {...o} />
    {[[12, 12], [15, 10.6], [18.6, 11.6], [21, 14], [10, 14.6], [14, 14], [17.6, 14.4]].map(([x, y], i) => (
      <ellipse key={i} cx={x} cy={y} rx={1} ry={0.55} fill="#e2d8bf" transform={`rotate(${i * 37} ${x} ${y})`} />
    ))}
    <path d="M5.4 16.4h21.2l-2.6 10.8c-.3 1.2-1.3 1.9-2.5 1.9h-11c-1.2 0-2.2-.7-2.5-1.9z" fill="#c99a55" {...o} />
    <path d="M6.6 20h18.8M7.4 23.4h17.2M10 16.6l1.4 12.4M14.6 16.6l.4 12.4M19 16.6l-.4 12.4M23.4 16.6l-1.6 12.4" stroke="#9c6f32" strokeWidth={0.8} fill="none" />
    <path d="M5 16.4h22" stroke={LINE} strokeWidth={1.6} strokeLinecap="round" />
  </>
);

// ---------------------------------------------------------------- goods

const egg: Draw = () => (
  <>
    <path d="M16 4c5.4 0 9 8.4 9 14.4 0 5.6-4 9.6-9 9.6s-9-4-9-9.6C7 12.4 10.6 4 16 4z" fill="#f3e3c3" {...o} />
    <ellipse cx={12.4} cy={12.6} rx={1.8} ry={3} fill={SHINE} transform="rotate(20 12.4 12.6)" />
  </>
);

/** Sambal in a stone cobek, with the ulekan resting in it. */
const sambal: Draw = () => (
  <>
    <path d="M3.8 17.4h24.4c-1 6.6-5.8 10.6-12.2 10.6S4.8 24 3.8 17.4z" fill="#7d7a72" {...o} />
    <ellipse cx={16} cy={17.4} rx={12.2} ry={3.6} fill="#97938a" {...o} />
    <ellipse cx={16} cy={17.6} rx={9.4} ry={2.4} fill="#d8482a" />
    {[[11, 17.4], [14, 18.4], [17.6, 17], [20.4, 18], [15.4, 16.6]].map(([x, y], i) => (
      <circle key={i} cx={x} cy={y} r={0.55} fill="#f2d07a" />
    ))}
    <path d="M18.4 16.4L26.2 5.6" stroke={LINE} strokeWidth={4.4} strokeLinecap="round" />
    <path d="M18.4 16.4L26.2 5.6" stroke="#6e6b63" strokeWidth={2.6} strokeLinecap="round" />
    {shine('M7.4 21.6c1.6 2.4 3.8 3.8 6.4 4.4', 1.1)}
  </>
);

// ---------------------------------------------------------------- seeds and saplings

/** A small round label with another drawing in it (the crop on a seed sack). */
function label(inner: Draw, cx: number, cy: number, r: number): ReactElement {
  const s = (r * 2) / 32 / 1.12;
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill="#fff7e3" {...o} />
      <g transform={`translate(${cx - 16 * s} ${cy - 16 * s}) scale(${s})`}>{inner()}</g>
    </g>
  );
}

function seedSack(crop: Draw): Draw {
  return () => (
    <>
      <path d="M10.6 9.2c-.6-2.4 1-4.6 5.4-4.6s6 2.2 5.4 4.6z" fill="#c9a466" {...o} />
      <path d="M9.4 10.4c-1.8 1.2-2.6 3-2.8 5.4l-.6 9c-.1 2.4 1.4 4.2 3.8 4.2h12.4c2.4 0 3.9-1.8 3.8-4.2l-.6-9c-.2-2.4-1-4.2-2.8-5.4z" fill="#dcbb7e" {...o} />
      <path d="M10 9.8h12" stroke="#8a5a2a" strokeWidth={1.8} strokeLinecap="round" />
      {label(crop, 16, 20.2, 6.8)}
    </>
  );
}

function sapling(fruit: Draw): Draw {
  return () => (
    <>
      <path d="M16 18.6V9.4" stroke="#4f8f32" strokeWidth={1.7} strokeLinecap="round" />
      <path d="M16 13c-3.8 0-6.8-2-7.4-5.6 3.6 0 6.6 1.6 7.4 5.6z" fill="#6aa83e" {...o} />
      <path d="M16 10.8c3-.4 5.8-2.4 6.6-5.6-3.4 0-5.8 2-6.6 5.6z" fill="#5a9a36" {...o} />
      <path d="M8.6 18.4h14.8l-1.6 10.4c-.1.6-.6 1-1.2 1H11.4c-.6 0-1.1-.4-1.2-1z" fill="#4a4e4b" {...o} />
      <path d="M10.4 21.4l.9 6.6" stroke="rgb(255 255 255 / 0.3)" strokeWidth={1.1} strokeLinecap="round" />
      <ellipse cx={16} cy={18.4} rx={7.4} ry={1.5} fill="#7a5532" {...o} />
      {label(fruit, 23.4, 23.8, 6.2)}
    </>
  );
}

// ---------------------------------------------------------------- more harvests

/** A small gold sparkle: the rare kinds (honey pineapple, Gayo coffee, red ginger). */
function sparkle(cx = 26, cy = 6): ReactElement {
  return <path d={`M${cx} ${cy - 4}l1.2 2.8 2.8 1.2-2.8 1.2-1.2 2.8-1.2-2.8-2.8-1.2 2.8-1.2z`} fill="#ffd84a" {...o} strokeWidth={0.9} />;
}

const sweetPotato: Draw = () => (
  <>
    <path d="M5 19.4c1-6 8.2-10.2 15.2-9.8 4.6.3 7.6 2.6 7.4 5.6-.2 3.4-4 6.6-10 7.6-6.4 1.2-11.8.4-12.6-3.4z" fill="#9a3f6e" {...o} />
    <path d="M5.2 19.8L2.4 21.6M27.6 14.8l2.4-1.8" stroke={LINE} strokeWidth={1.1} strokeLinecap="round" />
    <path d="M11.6 13.8c.7 1 .7 2.2 0 3.2M17 12.4c.7 1 .7 2.2 0 3.2M21.6 13.6c.6 1 .6 2 0 3" fill="none" stroke="#6e2a4e" strokeWidth={0.9} strokeLinecap="round" />
    {shine('M9.6 14.6c2.4-1.6 5-2.4 8-2.4')}
  </>
);

const cassava: Draw = () => (
  <>
    <path d="M9 28.6c1.4-5.6 7.4-14.6 15.8-20 2.4-1.6 4.4-1.4 5.2-.2.8 1.4-.2 3.2-2.4 4.6-7.4 5-12.8 11.6-15.6 16.4z" fill="#7a4c28" {...o} />
    <path d="M3.4 25.4c2-5 9-13 18-17.6 2.6-1.3 4.6-.8 5.4.6.8 1.6-.4 3.4-2.8 4.6-8 4.4-14.4 10.4-18 13.4z" fill="#8f5e34" {...o} />
    <ellipse cx={25} cy={9.6} rx={2.2} ry={2.6} transform="rotate(-30 25 9.6)" fill="#f4ecd8" {...o} />
    <path d="M9.2 19.6l1.4 1.2M13.2 15.8l1.4 1.2M17.6 12.4l1.2 1.4" stroke="#5e3a1c" strokeWidth={0.9} strokeLinecap="round" />
  </>
);

function pineappleBody(fill: string, ry: number, cy: number): ReactElement {
  const rows = [cy - ry * 0.55, cy - ry * 0.15, cy + ry * 0.25, cy + ry * 0.62];
  return (
    <g>
      <path d={`M16 ${cy - ry - 0.5}c-1.6-3-4.4-5-7.6-5.6 2.4 2 3.6 4 4.4 6.4z`} fill="#4f8f32" {...o} />
      <path d={`M16 ${cy - ry - 0.5}c1.6-3 4.4-5 7.6-5.6-2.4 2-3.6 4-4.4 6.4z`} fill="#4f8f32" {...o} />
      <path d={`M16 ${cy - ry - 0.5}c-1.4-3.4-1-7 0-10 1 3 1.4 6.6 0 10z`} fill="#6aa83e" {...o} />
      <ellipse cx={16} cy={cy} rx={7.6} ry={ry} fill={fill} {...o} />
      {rows.map((y, r) =>
        [-4.5, -1.5, 1.5, 4.5]
          .map((dx) => dx + (r % 2 ? 1.5 : 0))
          .filter((dx) => Math.abs(dx) < (r === 0 || r === 3 ? 4.4 : 6))
          .map((dx) => <path key={`${r}-${dx}`} d={`M${16 + dx - 1.3} ${y}l1.3-1.3 1.3 1.3-1.3 1.3z`} fill="none" stroke="#a8641a" strokeWidth={0.8} />),
      )}
    </g>
  );
}

const pineapple: Draw = () => (
  <>
    {pineappleBody('#f0a92e', 8.6, 20.6)}
    {shine('M10.6 17c-.4 2.4-.2 5 .8 7')}
  </>
);

const honeyPineapple: Draw = () => (
  <>
    {pineappleBody('#f6bf2a', 7.6, 21.4)}
    <path d="M21.6 24.6c0 1.6 1 2.6 2.2 2.6s2.2-1 2.2-2.6c0-1.4-1-2.6-2.2-4.2-1.2 1.6-2.2 2.8-2.2 4.2z" fill="#e89a1a" {...o} />
    {sparkle()}
  </>
);

const banana: Draw = () => (
  <>
    <path d="M6.6 9.6c4.2 5.6 11.2 7.4 20.2 4.8 1.3-.4 1-2-.3-1.8-8 .8-14.2-.4-18.4-4.2z" fill="#e6c03a" {...o} />
    <path d="M6.6 9.6c2.5 7.6 9.2 11.6 19.6 10.2 1.4-.2 1.4-1.8.1-2-8.6-.6-14.4-3.6-17.4-9.4z" fill="#efca44" {...o} />
    <path d="M6.6 9.6c.5 9 7 15.5 18.5 15.5 1.4 0 1.6-1.6.4-2-8.6-2-14-7.4-15.8-14.2z" fill="#f6d65a" {...o} />
    <path d="M3.8 6.8l2.8-1.6 1.8 4.2-2.2 1.4z" fill="#7a8f3a" {...o} />
    <circle cx={25.6} cy={24} r={1} fill="#4a3a1a" />
    {shine('M10 14.6c2 4 5.4 6.8 10 8.2')}
  </>
);

const coconut: Draw = () => (
  <>
    <circle cx={12.6} cy={15.6} r={9.2} fill="#8a5a32" {...o} />
    <path d="M6 12c2-3 5-4.6 8.6-4.6M5 17c3-3.4 7.4-5 12-4.4M6.6 21.6c3-2.4 6.6-3.4 10.4-3" fill="none" stroke="#6a4222" strokeWidth={0.9} strokeLinecap="round" />
    <circle cx={10.6} cy={9.6} r={1} fill="#3b2a1a" />
    <circle cx={13.6} cy={9.2} r={1} fill="#3b2a1a" />
    <circle cx={12.2} cy={11.8} r={1} fill="#3b2a1a" />
    <path d="M15.4 21.6h15.2c-.4 4.4-3.6 7.6-7.6 7.6s-7.2-3.2-7.6-7.6z" fill="#7a4c28" {...o} />
    <ellipse cx={23} cy={21.6} rx={7.6} ry={2.6} fill="#fbf6ea" {...o} />
    <ellipse cx={23} cy={21.6} rx={5} ry={1.4} fill="#e6dfca" />
  </>
);

const cacao: Draw = () => (
  <g transform="rotate(22 16 16)">
    <path d="M16 3.4c5 2.2 8 7.8 8 13.6 0 6.2-3.4 11-8 11.6-4.6-.6-8-5.4-8-11.6 0-5.8 3-11.4 8-13.6z" fill="#e39a2c" {...o} />
    <path d="M16 4v24.4M12.2 6.8c-1.8 6-1.8 13.4 0 19.2M19.8 6.8c1.8 6 1.8 13.4 0 19.2" fill="none" stroke="#b8721e" strokeWidth={0.9} />
    <path d="M16 3.6V1.4" stroke="#6b4a2a" strokeWidth={1.8} strokeLinecap="round" />
    {shine('M10.6 12c-.4 3-.2 6 .8 8.6')}
  </g>
);

const strawberry: Draw = () => (
  <>
    <path d="M16 9.2c5.6-1.4 10 1.4 9.4 6.4-.6 5.2-5 10.6-9.4 13-4.4-2.4-8.8-7.8-9.4-13-.6-5 3.8-7.8 9.4-6.4z" fill="#e0303a" {...o} />
    {[[12, 13.4], [16, 12.8], [20, 13.4], [10.6, 17.4], [14, 17], [18, 17], [21.4, 17.4], [12.4, 21], [16, 21], [19.6, 21], [14.2, 24.6], [17.8, 24.6]].map(([x, y], i) => (
      <ellipse key={i} cx={x} cy={y} rx={0.55} ry={0.85} fill="#f6d65a" />
    ))}
    <path d="M16 10.2l-5.4-1.4 2.6-1.2-1.8-2.8 3.4.9L16 2.8l1.2 2.9 3.4-.9-1.8 2.8 2.6 1.2z" fill="#4f8f32" {...o} />
  </>
);

/** Pucuk teh: two young leaves and a bud, as the pickers take them. */
const tea: Draw = () => (
  <>
    <path d="M16 29.6V11.6" stroke="#5a7a2a" strokeWidth={1.8} strokeLinecap="round" />
    <path d="M16 23.4c-7.2.8-12-2.8-12.8-9.2 6.4-.2 11.4 2.8 12.8 9.2z" fill="#4f8f32" {...o} />
    <path d="M5.6 15.6c3.6 1.6 7 4 10 7.2" fill="none" stroke="#2f6a26" strokeWidth={0.9} />
    <path d="M16 18c6.6-1 10.8-5.8 11-12-6 .8-10.4 5-11 12z" fill="#6aa83e" {...o} />
    <path d="M25.6 7.6c-3.4 2.8-6.6 6.2-9.2 10" fill="none" stroke="#3f7a2e" strokeWidth={0.9} />
    <path d="M16 13c-1.9-3.8-1.5-8 0-11.2 1.7 3.4 1.9 7.6 0 11.2z" fill="#a8d256" {...o} />
    {shine('M8.6 17.2c1.6.8 3 1.8 4.4 3', 1.1)}
  </>
);

function coffeeCherries(a: string, b: string, c: string): ReactElement {
  return (
    <g>
      <path d="M5.4 10.4c3.6-6 12.4-5.6 15-1.4-5 3.4-10.6 4.2-15 1.4z" fill="#3f8a3a" {...o} />
      <path d="M7.4 9.8c3.6-.6 7.8-1.2 11.4-.8" fill="none" stroke="#2c6a2a" strokeWidth={0.8} />
      <path d="M17 12.2c1-2.4 3-3.6 5.8-4" fill="none" stroke="#6b4a2a" strokeWidth={1.4} strokeLinecap="round" />
      <circle cx={18} cy={14.6} r={4} fill={a} {...o} />
      <circle cx={11.8} cy={20} r={5.2} fill={b} {...o} />
      <circle cx={20.6} cy={22.4} r={5.2} fill={c} {...o} />
      <circle cx={11.8} cy={23.4} r={0.8} fill={LINE} />
      <circle cx={20.6} cy={25.8} r={0.8} fill={LINE} />
      {shine('M9.6 18.2c.6-1.2 1.6-1.8 2.6-2')}
      {shine('M18.4 20.6c.6-1.2 1.6-1.8 2.6-2')}
    </g>
  );
}

const gayoCoffee: Draw = () => (
  <>
    {coffeeCherries('#5e1424', '#7e1a30', '#96223a')}
    {sparkle(26, 7)}
  </>
);

/** Serai: three stalks tied with a red raffia band, as sold at the market. */
const lemongrass: Draw = () => (
  <>
    {['M12.4 18C11 12 8 7 4.6 3.6', 'M16 17.6c0-5 .6-10 2.4-15', 'M19.4 18c2-4.6 4.8-8.6 8.4-11.6', 'M14 18c-.6-4.4-.4-8.6.8-12.4'].map((d, i) => (
      <path key={i} d={d} fill="none" stroke={i % 2 ? '#6aa83e' : '#5a9a36'} strokeWidth={2.4} strokeLinecap="round" />
    ))}
    {[11.2, 14.6, 18].map((x, i) => (
      <path key={i} d={`M${x} 17.6h3.2v10.4c0 .9-.7 1.6-1.6 1.6s-1.6-.7-1.6-1.6z`} fill={i === 1 ? '#efe9bc' : '#e3dca8'} {...o} />
    ))}
    <path d="M10.6 21.4h11.2v2.2H10.6z" fill="#c8402e" {...o} />
  </>
);

function rhizome(body: string, ring: string): ReactElement {
  return (
    <g>
      <ellipse cx={8.4} cy={12.6} rx={3.4} ry={4.4} transform="rotate(-30 8.4 12.6)" fill={body} {...o} />
      <ellipse cx={21.4} cy={11.6} rx={3} ry={4.2} transform="rotate(25 21.4 11.6)" fill={body} {...o} />
      <ellipse cx={25.4} cy={19.6} rx={3.6} ry={3} fill={body} {...o} />
      <ellipse cx={15} cy={19.4} rx={9.4} ry={5.6} transform="rotate(-8 15 19.4)" fill={body} {...o} />
      <path d="M9.4 16.6c.8 1.6.8 3.8 0 5.6M14.4 14.4c.9 2 .9 4.6 0 6.8M19.4 14.6c.8 1.8.8 4.2 0 6.2" fill="none" stroke={ring} strokeWidth={0.9} strokeLinecap="round" />
      <path d="M7 10.2c.6.6 1.4 1 2.2 1M21 8.6c.6.2 1.2.6 1.6 1.2" fill="none" stroke={ring} strokeWidth={0.8} strokeLinecap="round" />
    </g>
  );
}

const ginger: Draw = () => <>{rhizome('#d8b07a', '#a87a44')}</>;

const redGinger: Draw = () => (
  <>
    {rhizome('#c8505a', '#8e2e38')}
    {sparkle(26, 6)}
  </>
);

const turmeric: Draw = () => (
  <>
    <ellipse cx={9.6} cy={14} rx={3} ry={5.6} transform="rotate(-35 9.6 14)" fill="#b8823e" {...o} />
    <ellipse cx={15.6} cy={12.4} rx={3} ry={6} transform="rotate(10 15.6 12.4)" fill="#c08a42" {...o} />
    <ellipse cx={12.6} cy={19.6} rx={7.4} ry={4.4} transform="rotate(-10 12.6 19.6)" fill="#b8823e" {...o} />
    <path d="M8.4 18c.6 1.2.6 2.6 0 4M13 16.6c.6 1.4.6 3 0 4.6" fill="none" stroke="#8a5a26" strokeWidth={0.9} strokeLinecap="round" />
    <circle cx={22.6} cy={22.4} r={5.4} fill="#f39a1c" {...o} />
    <circle cx={22.6} cy={22.4} r={3.2} fill="none" stroke="#e07a10" strokeWidth={1} />
  </>
);

/** Lada: a spike of berries ripening from green to red, with a leaf. */
const pepper: Draw = () => (
  <>
    <path d="M18 9.2c3.6-4.4 9.2-4.6 11.2-1.8-3.8 3.2-8 3.8-11.2 1.8z" fill="#4f8f32" {...o} />
    <path d="M14.6 4.4c1.4 7 2 15.6.6 24" fill="none" stroke="#5a7a2a" strokeWidth={1.3} strokeLinecap="round" />
    {[[13.4, 8, '#7aa83a'], [16.6, 9.4, '#8db83e'], [13.2, 11.6, '#a8b03a'], [16.8, 13, '#c8641e'], [13.4, 15.2, '#d2401e'], [17, 16.8, '#c8301e'], [13.6, 18.8, '#d23a22'], [16.8, 20.4, '#c22a1c'], [14, 22.4, '#b8261a'], [16.4, 24, '#c8301e'], [14.4, 25.8, '#b02418']].map(([x, y, c], i) => (
      <circle key={i} cx={x as number} cy={y as number} r={1.9} fill={c as string} {...o} strokeWidth={0.8} />
    ))}
  </>
);

const vanilla: Draw = () => (
  <>
    {['M6.4 28.4c4-6 7.6-13.6 9.8-23.4', 'M11 29.4c4-6 8.2-13.4 11-22.4'].map((d, i) => (
      <g key={i}>
        <path d={d} fill="none" stroke={LINE} strokeWidth={4.2} strokeLinecap="round" />
        <path d={d} fill="none" stroke={i ? '#5a3418' : '#4a2a14'} strokeWidth={2.4} strokeLinecap="round" />
      </g>
    ))}
    {around(5, 24.4, 7.4, 2.6, 2.6, -Math.PI / 2).map(([x, y], i) => (
      <ellipse key={i} cx={x} cy={y} rx={2} ry={1.4} transform={`rotate(${(i * 72) - 90} ${x} ${y})`} fill="#f1ecc0" {...o} strokeWidth={0.8} />
    ))}
    <circle cx={24.4} cy={7.4} r={1.3} fill="#e8c43a" {...o} strokeWidth={0.8} />
  </>
);

/** Cengkeh: dried clove buds, like little nails. */
const cloves: Draw = () => (
  <>
    {(
      [
        [9, 27, 12, 10],
        [15, 28.4, 16, 9],
        [21.6, 27.4, 20.4, 11.4],
        [26.4, 24.6, 24.6, 14.6],
      ] as const
    ).map(([x1, y1, x2, y2], i) => (
      <g key={i}>
        <path d={`M${x1} ${y1}L${x2} ${y2}`} stroke={LINE} strokeWidth={3.4} strokeLinecap="round" />
        <path d={`M${x1} ${y1}L${x2} ${y2}`} stroke="#8a3a22" strokeWidth={1.8} strokeLinecap="round" />
        <circle cx={x2} cy={y2 - 1.6} r={2.6} fill="#a8482a" {...o} />
        <path d={`M${x2 - 1.6} ${y2 - 1.6}h3.2M${x2} ${y2 - 3.2}v3.2`} stroke="#6e2a16" strokeWidth={0.7} />
      </g>
    ))}
  </>
);

/** Pala: the fruit split open, showing the brown seed in its red mace (fuli). */
const nutmeg: Draw = () => (
  <>
    <circle cx={16} cy={17.6} r={11} fill="#f2d27a" {...o} />
    <path d="M16 7.4c6 4 6 16.4 0 20.4-6-4-6-16.4 0-20.4z" fill="#7a3f1e" {...o} />
    <path d="M16 9.4c-3 4-3 12.4 0 16.4M13.6 12.4c2 3 2 7.4 0 10.4M18.4 12.4c-2 3-2 7.4 0 10.4M16 9.4c3 4 3 12.4 0 16.4" fill="none" stroke="#d82a2a" strokeWidth={1.4} strokeLinecap="round" />
    <path d="M16 6.8V3.6" stroke="#6b4a2a" strokeWidth={1.8} strokeLinecap="round" />
    {shine('M8.4 14c.2-2 1-3.6 2.2-5')}
  </>
);

const rambutan: Draw = () => (
  <>
    {around(22, 16, 17.4, 9.4, 9.4).map(([x, y, a], i) => {
      const ex = 16 + Math.cos(a + 0.25) * 13.2;
      const ey = 17.4 + Math.sin(a + 0.25) * 13.2;
      return <path key={i} d={`M${x.toFixed(2)} ${y.toFixed(2)}Q${(16 + Math.cos(a) * 12.4).toFixed(2)} ${(17.4 + Math.sin(a) * 12.4).toFixed(2)} ${ex.toFixed(2)} ${ey.toFixed(2)}`} fill="none" stroke={i % 3 ? '#c8301e' : '#7aa83a'} strokeWidth={1.4} strokeLinecap="round" />;
    })}
    <circle cx={16} cy={17.4} r={9.6} fill="#d63a2c" {...o} />
    {around(10, 16, 17.4, 5.4, 5.4, 0.4).map(([x, y, a], i) => (
      <path key={i} d={`M${x.toFixed(2)} ${y.toFixed(2)}l${(Math.cos(a + 0.6) * 2).toFixed(2)} ${(Math.sin(a + 0.6) * 2).toFixed(2)}`} stroke="#9e2418" strokeWidth={1} strokeLinecap="round" />
    ))}
    {shine('M10.6 13.4c1-1.6 2.4-2.6 4-3')}
  </>
);

const mangosteen: Draw = () => (
  <>
    <circle cx={16} cy={18.6} r={10} fill="#5a1f3c" {...o} />
    <path d="M16 9.6c-2.6-.2-4.8.6-6.2 2.4 2.2.8 4.2.6 6.2-.6 2 1.2 4 1.4 6.2.6-1.4-1.8-3.6-2.6-6.2-2.4z" fill="#4f7a32" {...o} />
    <path d="M12.4 10.4c-.6-1.4-.2-2.6 1-3.4M19.6 10.4c.6-1.4.2-2.6-1-3.4" fill="#4f7a32" {...o} strokeWidth={0.9} />
    <path d="M16 9.8V4.8" stroke="#5a4a22" strokeWidth={2} strokeLinecap="round" />
    <ellipse cx={11.6} cy={15.6} rx={2.4} ry={1.6} fill="rgb(255 255 255 / 0.3)" transform="rotate(-30 11.6 15.6)" />
  </>
);

// ---------------------------------------------------------------- more goods

const duckEgg: Draw = () => (
  <>
    <path d="M16 4c5.4 0 9 8.4 9 14.4 0 5.6-4 9.6-9 9.6s-9-4-9-9.6C7 12.4 10.6 4 16 4z" fill="#cfe3dc" {...o} />
    <ellipse cx={12.4} cy={12.6} rx={1.8} ry={3} fill={SHINE} transform="rotate(20 12.4 12.6)" />
  </>
);

/** A wooden bowl with a heap of something, for flour and snacks. */
function bowl(heap: ReactNode): ReactElement {
  return (
    <g>
      {heap}
      <path d="M4.6 18.4h22.8c-.6 5.8-5.2 10-11.4 10S5.2 24.2 4.6 18.4z" fill="#a8743a" {...o} />
      <path d="M7.4 22.6c2.2 2.4 5.2 3.6 8.6 3.6" fill="none" stroke="#c99a5a" strokeWidth={1} strokeLinecap="round" />
      <path d="M4 18.4h24" stroke={LINE} strokeWidth={1.5} strokeLinecap="round" />
    </g>
  );
}

const cornFlour: Draw = () => bowl(
  <>
    <path d="M6.6 18.4c1.4-5.6 5-8.4 9.4-8.4s8 2.8 9.4 8.4z" fill="#f3df9a" {...o} />
    <path d="M10.4 14.6c1.6-1.6 3.4-2.4 5.6-2.4" fill="none" stroke="#fff6d6" strokeWidth={1.3} strokeLinecap="round" />
  </>,
);

const marning: Draw = () => bowl(
  <>
    {[[9, 16.6], [12.4, 15], [16, 14.2], [19.6, 15], [23, 16.6], [10.8, 13], [14.4, 11.8], [18, 12], [21.2, 13.2], [16.2, 9.8], [12.6, 17.4], [19.6, 17.6], [16, 17.4]].map(([x, y], i) => (
      <ellipse key={i} cx={x} cy={y} rx={2.1} ry={1.7} transform={`rotate(${i * 29} ${x} ${y})`} fill={i % 2 ? '#e3a63a' : '#d48a24'} {...o} strokeWidth={0.8} />
    ))}
  </>,
);

const chiliPowder: Draw = () => (
  <>
    <path d="M9 11h14v14.6c0 1.9-1.5 3.4-3.4 3.4h-7.2C10.5 29 9 27.5 9 25.6z" fill="#eef2f0" {...o} />
    <path d="M9.7 16.4h12.6v9.2c0 1.5-1.2 2.7-2.7 2.7h-7.2c-1.5 0-2.7-1.2-2.7-2.7z" fill="#b5361e" />
    <path d="M9.7 16.4c2 .8 4.2.8 6.3 0s4.3-.8 6.3 0" fill="none" stroke="#8e2614" strokeWidth={0.8} />
    <path d="M8.2 7.2h15.6v4H8.2z" fill="#8a5a2a" {...o} />
    <path d="M11.4 13.4v3" stroke={SHINE} strokeWidth={1.3} strokeLinecap="round" />
  </>
);

const tomatoSauce: Draw = () => (
  <>
    <path d="M13.4 5.4h5.2v3.2l2.6 4.2c.6 1 .9 2 .9 3.2v10.8c0 1.6-1.3 2.9-2.9 2.9h-6.4c-1.6 0-2.9-1.3-2.9-2.9V16c0-1.2.3-2.2.9-3.2l2.6-4.2z" fill="#bf2f1c" {...o} />
    <path d="M12.8 2.6h6.4v3.2h-6.4z" fill="#f3e9d2" {...o} />
    <path d="M10.4 17.2h11.2v6.4H10.4z" fill="#fff7e3" {...o} />
    <circle cx={16} cy={20.4} r={2} fill="#e04a2c" {...o} strokeWidth={0.8} />
    <path d="M12 12.8c-.6 1.2-.8 2.2-.8 3.2" fill="none" stroke={SHINE} strokeWidth={1.2} strokeLinecap="round" />
  </>
);

/** Keripik pisang in a clear pack with a crimped top. */
const bananaChips: Draw = () => (
  <>
    <path d="M8 7.6h16l-1.2 20.6c0 .7-.6 1.2-1.3 1.2H10.5c-.7 0-1.3-.5-1.3-1.2z" fill="rgb(255 255 255 / 0.62)" {...o} />
    {[[12.4, 13.6], [17.6, 12.8], [20.4, 17.4], [14, 18.4], [11.4, 23], [16.6, 23.2], [20, 23.8]].map(([x, y], i) => (
      <ellipse key={i} cx={x} cy={y} rx={3} ry={2.4} transform={`rotate(${i * 23} ${x} ${y})`} fill={i % 2 ? '#f0cf6a' : '#e8bd48'} {...o} strokeWidth={0.8} />
    ))}
    <path d="M7.4 4.4l1.4 2.2 1.6-2.2 1.6 2.2 1.6-2.2 1.6 2.2 1.6-2.2 1.6 2.2 1.6-2.2 1.6 2.2 1.6-2.2 1.4 2.2v2H7.4z" fill="#d2361f" {...o} />
  </>
);

/** Wedang jahe: a steaming glass with a slice of ginger. */
const gingerDrink: Draw = () => (
  <>
    <path d="M11.6 8.6c-1.6-1.8 1.6-2.8 0-4.8M16 8.6c-1.6-1.8 1.6-2.8 0-4.8M20.4 8.6c-1.6-1.8 1.6-2.8 0-4.8" fill="none" stroke="#b8a890" strokeWidth={1.2} strokeLinecap="round" />
    <path d="M22.2 14.6c3.6 0 4.6 1.6 4.6 3.6s-1.2 3.8-4.6 3.8" fill="none" stroke={LINE} strokeWidth={3} strokeLinecap="round" />
    <path d="M22.2 14.6c3.6 0 4.6 1.6 4.6 3.6s-1.2 3.8-4.6 3.8" fill="none" stroke="#eef2f0" strokeWidth={1.4} strokeLinecap="round" />
    <path d="M7.8 10.4h14.4v14c0 2.6-2.1 4.6-4.6 4.6h-5.2c-2.5 0-4.6-2-4.6-4.6z" fill="#eef2f0" {...o} />
    <path d="M8.5 13.6h13v10.6c0 2.2-1.8 3.9-3.9 3.9h-5.2c-2.1 0-3.9-1.7-3.9-3.9z" fill="#c9923a" />
    <ellipse cx={13.6} cy={14.4} rx={2.6} ry={1} fill="#efd9a0" {...o} strokeWidth={0.7} />
    <path d="M10 16.4v6" stroke={SHINE} strokeWidth={1.2} strokeLinecap="round" />
  </>
);

const goatMilk: Draw = () => (
  <>
    <path d="M12.6 5.6h6.8v2.6c0 .9.4 1.6 1 2.4l1.4 1.8c.8 1 1.2 2.2 1.2 3.6v11.2c0 1.6-1.3 2.8-2.8 2.8h-8.4c-1.5 0-2.8-1.2-2.8-2.8V16c0-1.4.4-2.6 1.2-3.6l1.4-1.8c.6-.8 1-1.5 1-2.4z" fill="#fbfaf4" {...o} />
    <path d="M12.2 2.8h7.6v3.2h-7.6z" fill="#4a7ac8" {...o} />
    <path d="M9.2 18.6h13.6v5.6H9.2z" fill="#6aa83e" {...o} />
    <path d="M11.4 13.4c-.6 1-.8 2-.8 3" fill="none" stroke="rgb(0 0 0 / 0.12)" strokeWidth={1.2} strokeLinecap="round" />
  </>
);

/** Kompos: a heap of dark compost with a sprout and bits of leaf. */
const compost: Draw = () => (
  <>
    <path d="M3.4 26.6c2-8.6 7-12.8 12.6-12.8s10.6 4.2 12.6 12.8z" fill="#6e4a2c" {...o} />
    {[[9, 22], [13, 19.4], [18.4, 20.4], [22.6, 23], [15.4, 24], [11, 25.4], [20.6, 25.6]].map(([x, y], i) => (
      <circle key={i} cx={x} cy={y} r={0.9} fill={i % 3 === 0 ? '#e0a03a' : i % 3 === 1 ? '#8fb23a' : '#4a2e18'} />
    ))}
    <path d="M16 14.4V9.6" stroke="#4f8f32" strokeWidth={1.5} strokeLinecap="round" />
    <path d="M16 11.6c-2.8 0-4.8-1.4-5.2-4 2.6 0 4.6 1.2 5.2 4z" fill="#6aa83e" {...o} />
    <path d="M16 10.4c2.2-.2 4-1.6 4.6-3.8-2.4.2-4.2 1.4-4.6 3.8z" fill="#5a9a36" {...o} />
    <path d="M2.6 26.6h26.8" stroke={LINE} strokeWidth={1.4} strokeLinecap="round" />
  </>
);

/** Kayu: three logs, cut ends towards you. */
const wood: Draw = () => (
  <>
    {[[10.8, 22.4], [21.4, 22.4], [16.1, 13]].map(([x, y], i) => (
      <g key={i}>
        <circle cx={x} cy={y} r={5.6} fill="#7a4c28" {...o} />
        <circle cx={x} cy={y} r={4.3} fill="#d4a668" />
        <circle cx={x} cy={y} r={2.7} fill="none" stroke="#a8763e" strokeWidth={0.8} />
        <circle cx={x} cy={y} r={1.1} fill="#a8763e" />
      </g>
    ))}
  </>
);

/** Serat: a coil of fibre rope. */
const fiber: Draw = () => (
  <>
    <ellipse cx={15} cy={18} rx={11.4} ry={8} fill="#d6c07a" {...o} />
    <ellipse cx={15} cy={18} rx={8.2} ry={5.6} fill="#cdb46a" {...o} />
    <ellipse cx={15} cy={18} rx={5} ry={3.2} fill="#d6c07a" {...o} />
    <ellipse cx={15} cy={18} rx={2} ry={1.2} fill="#a8904a" />
    <path d="M25.6 21c1.6 2.6 1.4 5.2-.8 7.4" fill="none" stroke={LINE} strokeWidth={2.8} strokeLinecap="round" />
    <path d="M25.6 21c1.6 2.6 1.4 5.2-.8 7.4" fill="none" stroke="#d6c07a" strokeWidth={1.4} strokeLinecap="round" />
    <path d="M6 14.6l1.4 1M9.4 11.4l1 1.4M14 10.2l.4 1.6M19 10.6l-.2 1.6M23.4 12.6l-.8 1.4" stroke="#a8904a" strokeWidth={0.8} strokeLinecap="round" />
  </>
);

// ---------------------------------------------------------------- the region workshops' goods (v1.9)

/** A kraft-paper pouch with a folded top and a round label, for tea and Gayo coffee. */
function pouch(body: string, label: ReactNode): ReactElement {
  return (
    <g>
      <path d="M8.4 9.4h15.2l1.4 17.4c.1 1.3-.9 2.4-2.2 2.4H9.2c-1.3 0-2.3-1.1-2.2-2.4z" fill={body} {...o} />
      <path d="M8.4 9.4l1-4.6h13.2l1 4.6z" fill="#c9a36a" {...o} />
      <path d="M9.6 6.8h12.8" stroke="#a8763e" strokeWidth={0.8} />
      <circle cx={16} cy={19} r={5.2} fill="#fff7e3" {...o} strokeWidth={0.9} />
      {label}
      {shine('M10.4 12.4v11', 1.1)}
    </g>
  );
}

/** Teh kering: a pouch with a tea leaf on its label, dried leaves spilling in front. */
const driedTea: Draw = () => (
  <>
    {pouch(
      '#b08a5a',
      <path d="M13 21.6c0-3.6 2.4-6 6-6.4-.2 3.8-2.6 6.2-6 6.4zM13 21.6l3.4-3.4" fill="#4f7a32" {...o} strokeWidth={0.8} />,
    )}
    {[[6.4, 27.4], [9.6, 28.6], [24.4, 28], [27, 26.6]].map(([x, y], i) => (
      <ellipse key={i} cx={x} cy={y} rx={2} ry={0.9} transform={`rotate(${i * 40 - 20} ${x} ${y})`} fill="#5d6b2e" {...o} strokeWidth={0.7} />
    ))}
  </>
);

/** Selai stroberi: a jar of red jam under a checked cloth, a strawberry on the label. */
const strawberryJam: Draw = () => (
  <>
    <path d="M8.6 11.4h14.8v15c0 1.6-1.3 2.8-2.8 2.8h-9.2c-1.5 0-2.8-1.2-2.8-2.8z" fill="#c8243a" {...o} />
    <path d="M7 8.8c3-2.6 15-2.6 18 0l-1 3.2H8z" fill="#fff7e3" {...o} />
    <path d="M10 7.6l1.2 3.6M14 6.8l.6 4.6M18 6.8l-.6 4.6M22 7.6l-1.2 3.6" stroke="#d2361f" strokeWidth={1.1} />
    <path d="M11 16.6h10v7.4H11z" fill="#fff7e3" {...o} strokeWidth={0.8} />
    <path d="M16 18.2c2 0 3 1.2 2.6 2.6-.4 1.4-1.4 2.4-2.6 2.4s-2.2-1-2.6-2.4c-.4-1.4.6-2.6 2.6-2.6z" fill="#e04a2c" {...o} strokeWidth={0.7} />
    <path d="M14.8 18.2l1.2.8 1.2-.8" stroke="#3f8a3a" strokeWidth={0.9} fill="none" />
    {shine('M10.4 13.6v10', 1.1)}
  </>
);

/** Kopi bubuk: a bowl of dark ground coffee with roasted beans beside it. */
const groundCoffee: Draw = () => (
  <>
    {bowl(
      <>
        <path d="M6.6 18.4c1.4-5.2 5-7.8 9.4-7.8s8 2.6 9.4 7.8z" fill="#4a2e1c" {...o} />
        <path d="M10.6 14.6c1.6-1.4 3.4-2 5.4-2" fill="none" stroke="#6e4a2c" strokeWidth={1.2} strokeLinecap="round" />
      </>,
    )}
    {([[25.6, 9.4], [21.8, 6.6]] as const).map(([x, y], i) => (
      <g key={i}>
        <ellipse cx={x} cy={y} rx={2.6} ry={1.9} transform={`rotate(${30 + i * 50} ${x} ${y})`} fill="#5a3420" {...o} strokeWidth={0.9} />
        <path d={`M${x - 1.6} ${y - 0.6}c1 .2 2.2 1 3.2 1.2`} stroke="#2a1a10" strokeWidth={0.7} fill="none" />
      </g>
    ))}
  </>
);

/** Bubuk kopi Gayo: a dark pouch with a ripe red coffee cherry on its label. */
const gayoGround: Draw = () => (
  <>
    {pouch(
      '#5a3a26',
      <>
        <circle cx={14.6} cy={20.2} r={2} fill="#a3241c" {...o} strokeWidth={0.7} />
        <circle cx={17.8} cy={19.4} r={2} fill="#7a1a14" {...o} strokeWidth={0.7} />
        <path d="M13.4 16.4c1.6-1.4 3.6-1.6 5.6-.4" stroke="#3f8a3a" strokeWidth={1.1} fill="none" strokeLinecap="round" />
      </>,
    )}
    {sparkle(26.4, 5.6)}
  </>
);

/** Jamu kunyit asam: a bottle of golden jamu with a piece of turmeric beside it. */
const jamu: Draw = () => (
  <>
    <path d="M12.6 3.4h4.8v4.4l2.2 3.4c.6.9.9 1.9.9 3v11.6c0 1.5-1.2 2.7-2.7 2.7h-5.6c-1.5 0-2.7-1.2-2.7-2.7V14.2c0-1.1.3-2.1.9-3l2.2-3.4z" fill="#eef2f0" {...o} />
    <path d="M10.6 14.4h8.8v11.2c0 1-.8 1.8-1.8 1.8h-5.2c-1 0-1.8-.8-1.8-1.8z" fill="#e2a019" />
    <path d="M12.2 2.4h5.6v2.6h-5.6z" fill="#8a5a2a" {...o} />
    <path d="M12.4 16.4v7" stroke={SHINE} strokeWidth={1.2} strokeLinecap="round" />
    <path d="M20.6 26.4c1-2.8 4-3.8 6.4-2.4.8 1.8-.6 3.8-2.8 4.2-1.4.3-2.8-.4-3.6-1.8z" fill="#c98a12" {...o} />
    <path d="M23 24.8l.6 2.4M25.2 24.2l.2 2.6" stroke="#8a5a0e" strokeWidth={0.7} />
  </>
);

/** Bumbu rempah: a woven tray with heaps of pepper, cloves and lemongrass. */
const spiceMix: Draw = () => (
  <>
    <ellipse cx={16} cy={20.6} rx={13} ry={6.6} fill="#c9ad6a" {...o} />
    <ellipse cx={16} cy={20} rx={10.6} ry={4.8} fill="#d9c48d" />
    <path d="M6.4 20.4c3 2.4 16.2 2.4 19.2 0" fill="none" stroke="#a8864f" strokeWidth={0.8} />
    <path d="M7.8 20.6c.6-3.6 2.4-5.2 4.8-5.2s4 1.6 4.4 5.2z" fill="#2e2a22" {...o} strokeWidth={0.9} />
    <path d="M15.6 21.2c.6-3.8 2.6-5.6 5-5.6s4.2 1.8 4.6 5.6z" fill="#8a3a22" {...o} strokeWidth={0.9} />
    {[[10.4, 17.6], [12.6, 17], [11.6, 19], [19.2, 17.6], [21.6, 17.2], [20.4, 19.4], [22.6, 19.2]].map(([x, y], i) => (
      <circle key={i} cx={x} cy={y} r={0.6} fill={i < 3 ? '#4a4236' : '#b05a32'} />
    ))}
    <path d="M12.8 12.6l7.4-7.4M15 13.4l6.6-6.6" stroke="#86b54a" strokeWidth={1.6} strokeLinecap="round" />
  </>
);

/** Vanili kering: a bundle of dark cured pods tied with string. */
const driedVanilla: Draw = () => (
  <>
    {[-3.2, -1.1, 1.1, 3.2].map((dx, i) => (
      <path key={i} d={`M${16 + dx * 1.4} 4.4c${-dx * 0.6} 7 ${-dx * 0.6} 16 ${dx * 0.3} 23.4`} fill="none" stroke={LINE} strokeWidth={3.4} strokeLinecap="round" />
    ))}
    {[-3.2, -1.1, 1.1, 3.2].map((dx, i) => (
      <path key={i} d={`M${16 + dx * 1.4} 4.4c${-dx * 0.6} 7 ${-dx * 0.6} 16 ${dx * 0.3} 23.4`} fill="none" stroke={i % 2 ? '#4a2e1c' : '#3b2414'} strokeWidth={2} strokeLinecap="round" />
    ))}
    <path d="M10.4 16.2c3.6 1.4 7.6 1.4 11.2 0" fill="none" stroke="#e8d9a8" strokeWidth={1.6} strokeLinecap="round" />
    <path d="M21.6 16.2c1.6 1 2 2.8 1.2 4.4" fill="none" stroke="#e8d9a8" strokeWidth={1.2} strokeLinecap="round" />
  </>
);

/** Manisan salak: a jar of candied salak pieces in syrup. */
const candiedSalak: Draw = () => (
  <>
    <path d="M8.6 10.6h14.8v15.8c0 1.6-1.3 2.8-2.8 2.8h-9.2c-1.5 0-2.8-1.2-2.8-2.8z" fill="rgb(255 236 200 / 0.75)" {...o} />
    <path d="M9.3 15h13.4v11.2c0 1.2-1 2.2-2.2 2.2h-9c-1.2 0-2.2-1-2.2-2.2z" fill="#f0b45a" />
    {([[12.4, 18.6], [17, 17.6], [20.2, 20.8], [14, 22.8], [18.4, 24.6], [11.6, 25.8]] as const).map(([x, y], i) => (
      <path key={i} d={`M${x} ${y - 2}c1.8.4 2.6 1.8 2 3.2-.6 1-2.2 1.2-3.2.2-.8-1-.6-2.6 1.2-3.4z`} fill="#c97a3a" {...o} strokeWidth={0.7} />
    ))}
    <path d="M7.6 6.6h16.8v4H7.6z" fill="#7a3e22" {...o} />
    {shine('M10.6 13v10', 1.1)}
  </>
);

/** Es buah: a glass of pink syrup with ice, fruit and a spoon. */
const fruitIce: Draw = () => (
  <>
    <path d="M7.4 9.4h17.2l-2 17.2c-.2 1.5-1.4 2.6-2.9 2.6h-7.4c-1.5 0-2.7-1.1-2.9-2.6z" fill="rgb(255 255 255 / 0.7)" {...o} />
    <path d="M8.2 14.6h15.6l-1.4 11.8c-.2 1.1-1.1 1.9-2.2 1.9h-8.4c-1.1 0-2-.8-2.2-1.9z" fill="#e86a8a" />
    <path d="M10.6 12.4l3.4-1.2 1.2 3.4-3.4 1.2zM16.4 11.2h3.6v3.6h-3.6z" fill="#eaf6fb" {...o} strokeWidth={0.7} />
    <circle cx={13} cy={20.4} r={1.8} fill="#f2f0e0" {...o} strokeWidth={0.7} />
    <circle cx={18.6} cy={19.2} r={1.6} fill="#7a3e5a" {...o} strokeWidth={0.7} />
    <path d="M15.4 23.6l2.4-1.2 1 2.4-2.4 1.2z" fill="#f2c94c" {...o} strokeWidth={0.7} />
    <path d="M20.4 4l-3 13" stroke={LINE} strokeWidth={2.4} strokeLinecap="round" />
    <path d="M20.4 4l-3 13" stroke="#d8d8d0" strokeWidth={1.1} strokeLinecap="round" />
  </>
);

/** Dodol durian: two dark wrapped sweets, one open to show the dodol. */
const durianDodol: Draw = () => (
  <>
    <path d="M4.6 15.6l11-4.6 5.4 4.6-11 4.6z" fill="#e8d9a8" {...o} />
    <path d="M9.4 14.2l7-3 2.4 2-7 3z" fill="#6a4a1e" />
    <path d="M10 20.2l11-4.6.2 7.8-11 4.6z" fill="#d9c48d" {...o} />
    <path d="M4.6 15.6l5.4 4.6.2 7.8-5.4-4.6z" fill="#c9ad6a" {...o} />
    <path d="M15.6 11l-2.2-3.6M21 15.6l3.6-1.2M10.2 28l-1.4 2.6" stroke="#a8864f" strokeWidth={1.3} strokeLinecap="round" />
    <path d="M22.4 23.4c1.4-3.6 3.8-5 6.2-4.6.2 2.6-1.4 5-4 6z" fill="#9aa83a" {...o} strokeWidth={0.9} />
    <path d="M24.4 21.4l.8.6M26.4 20.6l.6.8M25 23.6l.8.4" stroke="#6a7a2a" strokeWidth={0.8} />
  </>
);

// ---------------------------------------------------------------- lookup

/** What each crop's harvest looks like. */
const HARVESTS: Readonly<Record<string, Draw>> = {
  corn,
  chili,
  tomato,
  'sweet-potato': sweetPotato,
  cassava,
  pineapple,
  banana,
  mango,
  coconut,
  cacao,
  strawberry,
  tea,
  coffee,
  lemongrass,
  ginger,
  turmeric,
  pepper,
  vanilla,
  cloves,
  nutmeg,
  salak,
  rambutan,
  mangosteen,
  durian,
  'honey-pineapple': honeyPineapple,
  'gayo-coffee': gayoCoffee,
  'red-ginger': redGinger,
  rice,
};

/** A fish (v1.10), drawn from its colours and shape. */
function fishPicture(f: FishDefinition): Draw {
  const { body, back, belly } = f.colors;
  if (f.shape === 'prawn') {
    return () => (
      <>
        <path d="M7 12 C 9 6, 20 5, 24 10 C 27 14, 25 20, 20 22 L 22 27 L 17 25 L 18 21 C 13 21, 9 18, 7 12 Z" fill={body} {...o} />
        <path d="M10 12 C 13 9, 19 9, 22 12" fill="none" stroke={back} strokeWidth={1.4} />
        <path d="M11 15 C 14 13, 19 13, 22 15" fill="none" stroke={back} strokeWidth={1.2} />
        <path d="M7 12 L 3 5 M 8 11 L 2 9" fill="none" stroke={LINE} strokeWidth={0.9} strokeLinecap="round" />
        <circle cx={9.5} cy={10.5} r={1.1} fill={LINE} />
        {shine('M14 8.4 C 17 7.6, 20 8, 22 9.4')}
      </>
    );
  }
  if (f.shape === 'eel') {
    return () => (
      <>
        <path d="M4 20 C 8 12, 12 12, 15 17 C 18 22, 22 22, 25 15 C 26 12, 28 11, 29 12 C 27 14, 27 18, 25 21 C 22 26, 16 25, 13 20 C 11 17, 9 18, 6 22 Z" fill={body} {...o} />
        <path d="M7 19 C 10 15, 12 15, 14 18" fill="none" stroke={belly} strokeWidth={1.2} />
        <circle cx={26.4} cy={13.4} r={0.9} fill={LINE} />
        {shine('M17 20.6 C 19 22, 21 21.6, 23 19')}
      </>
    );
  }
  const long = f.shape === 'long';
  const ry = long ? 5.2 : 7.2;
  return () => (
    <>
      <path d={`M24 16 L 30 ${16 - ry + 1} L 29 16 L 30 ${16 + ry - 1} Z`} fill={back} {...o} />
      <ellipse cx={14} cy={16} rx={long ? 11.5 : 10.5} ry={ry} fill={body} {...o} />
      <path d={`M${long ? 5 : 6} ${16 + ry * 0.35} C 11 ${16 + ry * 0.95}, 18 ${16 + ry * 0.95}, 23 ${16 + ry * 0.4}`} fill="none" stroke={belly} strokeWidth={2.2} strokeLinecap="round" />
      <path d={`M10 ${16 - ry + 0.4} C 13 ${16 - ry - 2.4}, 17 ${16 - ry - 2.2}, 20 ${16 - ry + 1}`} fill={back} {...o} />
      <circle cx={long ? 6.6 : 7.4} cy={14.4} r={1.2} fill={LINE} />
      {long && <path d="M4 17.5 L 1.5 20 M 4.4 18 L 3 22" fill="none" stroke={LINE} strokeWidth={0.8} strokeLinecap="round" />}
      {shine(`M11 ${16 - ry + 2.2} C 14 ${16 - ry + 1.4}, 18 ${16 - ry + 1.6}, 21 ${16 - ry + 3}`)}
    </>
  );
}

/** Drawings by item id: every harvest, its seeds (a sack) or sapling (a polybag), and the goods. */
export const ITEM_DRAWINGS: Readonly<Record<string, Draw>> = (() => {
  const out: Record<string, Draw> = { ...HARVESTS };
  for (const c of CROPS) {
    const harvest = HARVESTS[c.id];
    if (harvest) out[c.seed.itemId] = c.plotType === 'orchard' ? sapling(harvest) : seedSack(harvest);
  }
  return Object.assign(out, {
    'rice-grain': riceGrain,
    'corn-flour': cornFlour,
    'chili-powder': chiliPowder,
    sambal,
    'tomato-sauce': tomatoSauce,
    marning,
    'banana-chips': bananaChips,
    'ginger-drink': gingerDrink,
    egg,
    'duck-egg': duckEgg,
    'goat-milk': goatMilk,
    'dried-tea': driedTea,
    'strawberry-jam': strawberryJam,
    'ground-coffee': groundCoffee,
    'gayo-ground': gayoGround,
    jamu,
    'spice-mix': spiceMix,
    'dried-vanilla': driedVanilla,
    'candied-salak': candiedSalak,
    'fruit-ice': fruitIce,
    'durian-dodol': durianDodol,
    ...Object.fromEntries(FISH.map((f) => [f.id, fishPicture(f)])),
    fertilizer: compost,
    wood,
    fiber,
  });
})();

export function hasItemIcon(itemId: string): boolean {
  return itemId in ITEM_DRAWINGS;
}
