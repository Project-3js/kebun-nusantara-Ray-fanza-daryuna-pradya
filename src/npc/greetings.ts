import { mark } from '../i18n/i18n';

/**
 * What villagers say when the farmer talks to them (v1.6): about what they are doing, the
 * weather, the season and the farmer's own farm, with their old sayings mixed in.
 */

export interface GreetingContext {
  npcId: string;
  /** What they are doing (schedule activity kind, 'shelter' or 'chat'), if known. */
  activity: string | null;
  hour: number;
  raining: boolean;
  season: 'rainy' | 'dry';
  /** Field plots and orchard trees ready to pick, and ripe paddies. */
  readyCrops: number;
  readyRice: number;
  /** How full the barn is, 0–1. */
  barnFill: number;
  millWorking: boolean;
  kitchenBuilt: boolean;
  /** A region villager's workshop (v1.9): built or not; null for everyone else. */
  workshopBuilt?: boolean | null;
  workers: number;
  /** Their own old sayings. */
  sayings: readonly string[];
  /** The farm clock: lines take turns every 15 seconds. */
  now: number;
}

const BY_ACTIVITY: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  'bu-sari': {
    stall: [mark('Fresh seeds today, Nak! And the chillies came in this morning.')],
    pack: [mark('I’m packing up for today. Come back in the morning!')],
    lunch: [mark('Even a trader has to eat. Mbok Ijah’s rice is the best.')],
  },
  'mbok-ijah': {
    cook: [mark('Have you eaten yet? Sit down, sit down!'), mark('Sayur lodeh and tempe goreng today.')],
  },
  'pak-darto': {
    rounds: [mark('I like to walk round and see how the farms are doing.'), mark('Your field is shaping up nicely, Nak.')],
    post: [mark('Come to me when you’ve done what I asked.')],
    shop: [mark('Bu Sari keeps the whole village fed.')],
  },
  'kang-asep': {
    herd: [mark('The goats like the grass by the embung best.'), mark('Don’t mind them, they only nibble the weeds.')],
  },
  'bu-ratna': {
    sweep: [mark('A clean yard brings good luck, they say.')],
    stroll: [mark('What a lovely day for a walk.')],
    shop: [mark('Bu Sari’s tomatoes are good today.')],
    visit: [mark('We were just talking about your harvest!')],
    bench: [mark('Mbok Ijah’s tea is the sweetest in the village.')],
  },
  'pak-budi': {
    carry: [mark('This sack of flour is for Bu Sari. It sells well.')],
    yard: [mark('The stone grinds slow but true.')],
  },
  // v1.9: the villagers of the outer regions, at their fields and workshops.
  'pak-made': {
    tend: [mark('Two leaves and a bud: that’s how you pick good tea.')],
    craft: [mark('The leaves wither in the shade first, then they dry. Patience makes the taste.')],
    rest: [mark('Even up here the evenings are cool. Come and sit a while.')],
  },
  'pak-wayan': {
    tend: [mark('Ginger and turmeric like the shade under the big trees.')],
    craft: [mark('Turmeric, a little ginger and tamarind: that’s jamu kunyit asam.')],
    rest: [mark('The spices dry, and so do I. Rest is part of the work.')],
  },
  'ci-mei': {
    tend: [mark('Mind the salak thorns, they bite!')],
    craft: [mark('Dodol needs hours of stirring. My arms are strong from it!')],
    rest: [mark('Sit, sit. Have some rambutan, they’re sweet today.')],
  },
};

/** What a region villager says of their workshop (v1.9), before and after it is built. */
const WORKSHOP_LINES: Readonly<Record<string, readonly [string, string]>> = {
  'pak-made': [mark('The empty plot by my house is waiting for a tea house. Build it, and I’ll show you how to dry tea.'), mark('The tea house works well. Bring me tea and coffee, and I’ll keep it busy.')],
  'pak-wayan': [mark('Build the drying shed by my house, and your spices will fetch twice the price.'), mark('Your drying shed smells like a spice market. Good work!')],
  'ci-mei': [mark('A fruit kitchen by the orchard: then we can make dodol and es buah. Build it!'), mark('Your fruit kitchen makes the best manisan in the valley.')],
};

const ANYONE: Readonly<Record<string, readonly string[]>> = {
  lunch: [mark('Mbok Ijah’s cooking is the best in the village.')],
  shelter: [mark('What rain! Wait it out here with us.')],
  chat: [mark('Ah, we were just catching up on the village news.')],
};

/** The lines a villager might say now, most fitting first. */
export function greetingLines(c: GreetingContext): string[] {
  const lines: string[] = [];
  const act = c.activity ?? '';
  lines.push(...(BY_ACTIVITY[c.npcId]?.[act] ?? ANYONE[act] ?? []));
  const workshop = WORKSHOP_LINES[c.npcId];
  if (workshop && c.workshopBuilt !== null && c.workshopBuilt !== undefined) lines.push(workshop[c.workshopBuilt ? 1 : 0]);
  if (c.raining && act !== 'shelter') lines.push(mark('Rain like this is good for the padi.'));
  if (c.readyRice > 0) lines.push(mark('Your padi has turned golden, Nak. Harvest time!'));
  if (c.readyCrops > 0) lines.push(mark('Your crops are ready. Harvest them before the birds do!'));
  if (c.barnFill > 0.85) lines.push(mark('Your lumbung is nearly full. Sell some at the market?'));
  if (c.npcId === 'pak-budi' && c.millWorking) lines.push(mark('Hear that? Your mill is hard at work.'));
  if (c.npcId === 'mbok-ijah' && c.kitchenBuilt) lines.push(mark('Your sambal kitchen smells wonderful from here.'));
  if (c.npcId === 'pak-darto' && c.workers > 0) lines.push(mark('Your workers are diligent. The village speaks well of your farm.'));
  lines.push(c.season === 'dry' ? mark('The kemarau is long this year. Keep your crops watered.') : mark('Rainy season: the paddies fill by themselves.'));
  if (c.hour >= 4 && c.hour < 11) lines.push(mark('Selamat pagi, Nak! Off to the fields already?'));
  else if (c.hour >= 11 && c.hour < 15) lines.push(mark('Hot today. Don’t forget to drink, Nak.'));
  else if (c.hour >= 15 && c.hour < 19) lines.push(mark('The sun is going down. Time to finish up.'));
  lines.push(...c.sayings);
  return [...new Set(lines)];
}

/** One line, taking turns: the most fitting lines come up most often. */
export function pickGreeting(c: GreetingContext): string {
  const lines = greetingLines(c);
  const slot = Math.floor(c.now / 15_000);
  // Every other turn, one of the first (most fitting) lines; otherwise any of them.
  const top = Math.min(lines.length, 2);
  return slot % 2 === 0 ? lines[(slot / 2) % top]! : lines[Math.floor(slot / 2) % lines.length]!;
}
