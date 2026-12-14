import { describe, expect, it } from 'vitest';
import { getNpc } from '../../src/config/npcs';
import { greetingLines, pickGreeting, type GreetingContext } from '../../src/npc/greetings';
import { ACTIVITY_LABELS, SCHEDULES, blockAt, isCovered, movesUnderCover, workerPhaseAt } from '../../src/npc/schedule';

describe('villagers’ schedules (v1.6)', () => {
  it('every lowland villager has something to do at every minute of the day, and goes home at night', () => {
    for (const [id, day] of Object.entries(SCHEDULES)) {
      expect(getNpc(id), id).toBeDefined();
      for (let m = 0; m < 24 * 60; m++) expect(blockAt(id, m / 60), `${id} at ${m} min`).not.toBeNull();
      expect(blockAt(id, 23)!.activity.kind, id).toBe('home');
      expect(blockAt(id, 3)!.activity.kind, id).toBe('home');
      expect(['west', 'east', 'north']).toContain(day.road);
    }
  });

  it('nobody else has one (the other regions’ villagers stay at their places)', () => {
    expect(blockAt('pak-made', 10)).toBeNull();
    expect(blockAt('ci-mei', 10)).toBeNull();
  });

  it('no two villagers are booked onto the same warung seat or market place at the same time', () => {
    for (let m = 0; m < 24 * 60; m++) {
      const seats = new Map<number, string>();
      const slots = new Map<number, string>();
      for (const id of Object.keys(SCHEDULES)) {
        const a = blockAt(id, m / 60)!.activity;
        if ((a.kind === 'lunch' || a.kind === 'bench') && a.seat !== undefined) {
          expect(seats.get(a.seat), `seat ${a.seat} at ${m} min`).toBeUndefined();
          seats.set(a.seat, id);
        }
        if (a.kind === 'shop' && a.slot !== undefined) {
          expect(slots.get(a.slot), `slot ${a.slot} at ${m} min`).toBeUndefined();
          slots.set(a.slot, id);
        }
      }
    }
  });

  it('everyone eats at the warung once a day, around midday, while Mbok Ijah cooks', () => {
    for (const id of Object.keys(SCHEDULES)) {
      if (id === 'mbok-ijah') continue;
      const lunch = SCHEDULES[id]!.blocks.filter((b) => b.activity.kind === 'lunch');
      expect(lunch, id).toHaveLength(1);
      expect(lunch[0]!.from).toBeGreaterThanOrEqual(11);
      expect(lunch[0]!.to).toBeLessThanOrEqual(13);
      expect(blockAt('mbok-ijah', lunch[0]!.from)!.activity.kind).toBe('cook');
    }
  });

  it('what a shower interrupts, and what carries on under a roof', () => {
    expect(isCovered('cook')).toBe(true);
    expect(isCovered('lunch')).toBe(true);
    expect(isCovered('herd')).toBe(false);
    expect(isCovered('stall')).toBe(false);
    expect(movesUnderCover('stall')).toBe(true);
    expect(movesUnderCover('sweep')).toBe(false);
  });

  it('every activity has a label for the villager panel', () => {
    for (const day of Object.values(SCHEDULES)) for (const b of day.blocks) expect(ACTIVITY_LABELS[b.activity.kind]).toBeTruthy();
    expect(ACTIVITY_LABELS.shelter).toBeTruthy();
    expect(ACTIVITY_LABELS.chat).toBeTruthy();
  });

  it('the workers’ day: rest at night, work, a lunch break, baskets to the barn for lowland field workers', () => {
    expect(workerPhaseAt(3, true)).toBe('rest');
    expect(workerPhaseAt(19, false)).toBe('rest');
    expect(workerPhaseAt(8, true)).toBe('work');
    expect(workerPhaseAt(12.3, true)).toBe('break');
    expect(workerPhaseAt(10.2, true)).toBe('deliver');
    expect(workerPhaseAt(10.2, false)).toBe('work');
    expect(workerPhaseAt(15.2, true)).toBe('deliver');
  });
});

describe('what villagers say', () => {
  const base: GreetingContext = { npcId: 'bu-ratna', activity: 'sweep', hour: 9, raining: false, season: 'rainy', readyCrops: 0, readyRice: 0, barnFill: 0.2, millWorking: false, kitchenBuilt: false, workers: 0, sayings: getNpc('bu-ratna')!.greetings, now: 0 };

  it('starts with what they are doing, ends with their old sayings', () => {
    const lines = greetingLines(base);
    expect(lines[0]).toBe('A clean yard brings good luck, they say.');
    expect(lines.slice(-2)).toEqual([...getNpc('bu-ratna')!.greetings]);
    expect(lines).toContain('Selamat pagi, Nak! Off to the fields already?');
    expect(lines).toContain('Rainy season: the paddies fill by themselves.');
  });

  it('notices the farm: ripe padi, crops ready, a full lumbung, the mill, the kitchen, the workers', () => {
    const farm = { ...base, readyCrops: 3, readyRice: 2, barnFill: 0.9 };
    expect(greetingLines(farm)).toEqual(expect.arrayContaining(['Your padi has turned golden, Nak. Harvest time!', 'Your crops are ready. Harvest them before the birds do!', 'Your lumbung is nearly full. Sell some at the market?']));
    expect(greetingLines({ ...base, npcId: 'pak-budi', activity: 'yard', millWorking: true, sayings: [] })).toContain('Hear that? Your mill is hard at work.');
    expect(greetingLines({ ...base, npcId: 'mbok-ijah', activity: 'cook', kitchenBuilt: true, sayings: [] })).toContain('Your sambal kitchen smells wonderful from here.');
    expect(greetingLines({ ...base, npcId: 'pak-darto', activity: 'post', workers: 2, sayings: [] })).toContain('Your workers are diligent. The village speaks well of your farm.');
    // Only the right person says it.
    expect(greetingLines({ ...base, millWorking: true })).not.toContain('Hear that? Your mill is hard at work.');
  });

  it('the weather, the season and the hour', () => {
    expect(greetingLines({ ...base, raining: true })).toContain('Rain like this is good for the padi.');
    expect(greetingLines({ ...base, activity: 'shelter', raining: true })[0]).toBe('What rain! Wait it out here with us.');
    expect(greetingLines({ ...base, season: 'dry' })).toContain('The kemarau is long this year. Keep your crops watered.');
    expect(greetingLines({ ...base, hour: 13 })).toContain('Hot today. Don’t forget to drink, Nak.');
    expect(greetingLines({ ...base, hour: 16 })).toContain('The sun is going down. Time to finish up.');
  });

  it('one line at a time, taking turns, the most fitting most often', () => {
    const lines = greetingLines(base);
    const picked = Array.from({ length: 40 }, (_, i) => pickGreeting({ ...base, now: i * 15_000 }));
    for (const p of picked) expect(lines).toContain(p);
    const top = picked.filter((p) => p === lines[0]).length;
    for (const l of lines.slice(2)) expect(picked.filter((p) => p === l).length).toBeLessThanOrEqual(top);
    expect(new Set(picked).size).toBeGreaterThan(2);
  });
});
