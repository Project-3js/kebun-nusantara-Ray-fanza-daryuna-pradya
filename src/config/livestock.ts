/** Animals and their houses. All balancing is data. */

export type AnimalKind = 'chicken' | 'duck' | 'goat';

export interface AnimalDefinition {
  kind: AnimalKind;
  name: string;
  localName: string;
  /** Item produced once per feeding. */
  product: string;
  feed: { itemId: string; quantity: number };
  durationSec: number;
  price: number;
}

export const ANIMALS: readonly AnimalDefinition[] = [
  { kind: 'chicken', name: 'Chicken', localName: 'Ayam kampung', product: 'egg', feed: { itemId: 'corn', quantity: 1 }, durationSec: 3 * 60, price: 60 },
  { kind: 'duck', name: 'Duck', localName: 'Bebek', product: 'duck-egg', feed: { itemId: 'sweet-potato', quantity: 1 }, durationSec: 5 * 60, price: 90 },
  { kind: 'goat', name: 'Goat', localName: 'Kambing', product: 'goat-milk', feed: { itemId: 'cassava', quantity: 1 }, durationSec: 8 * 60, price: 150 },
];

export function getAnimal(kind: string): AnimalDefinition | undefined {
  return ANIMALS.find((a) => a.kind === kind);
}

export interface AnimalHouseLevel {
  capacity: number;
  storageItems: number;
  upgradeCost: number | null;
}
