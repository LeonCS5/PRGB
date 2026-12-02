import { describe, expect, it } from 'vitest';
import { EXERCISE_CATEGORIES } from './exercises';
import { LICKS } from './phraseLicks';
import {
  DEFAULT_ENDLESS, ENDLESS_MAX_ITEMS, describeEndlessRun, endlessItems, isPhraseCode, lapsPerItem, phraseSiblings
} from './endlessPhrases';
import { advance, endlessTotals, isLastItem, isValidItem, startQueue, withResult } from './practiceSession';

// A fixed "random": walks 0, 0.37, 0.74, 0.11... so the tests do not depend on luck
const sequence = () => {
  let value = 0;
  return () => {
    const current = value;
    value = (value + 0.37) % 1;
    return current;
  };
};

describe('which exercises are phrases', () => {
  it('knows the phrases and nothing else', () => {
    for (const lick of LICKS) expect(isPhraseCode(lick.code)).toBe(true);
    expect(isPhraseCode(60)).toBe(false);
    expect(isPhraseCode(150)).toBe(false);
    expect(isPhraseCode(99999)).toBe(false);
  });

  it('keeps the library category and the phrase list in step', () => {
    const category = EXERCISE_CATEGORIES.find((entry) => entry.id === 'frases')!;
    const codes = category.groups.flatMap((group) => group.exercises.map((exercise) => exercise.code));
    expect(codes.sort()).toEqual(LICKS.map((lick) => lick.code).sort());
  });

  it('groups a phrase with the others of its kind', () => {
    const blues = phraseSiblings(301).map((exercise) => exercise.code);
    expect(blues).toEqual(LICKS.filter((lick) => lick.group === 'blues').map((lick) => lick.code));
    expect(blues.length).toBeGreaterThan(1);
    expect(phraseSiblings(60)).toEqual([]);
  });
});

describe('endlessItems', () => {
  it('without a variation is just the phrase: it loops until the player leaves', () => {
    expect(endlessItems({ code: 301, key: 9 }, DEFAULT_ENDLESS)).toEqual([{ code: 301, key: 9 }]);
    expect(lapsPerItem(DEFAULT_ENDLESS)).toBeNull();
  });

  it('never loops anything that is not a phrase', () => {
    expect(endlessItems({ code: 60, key: 0 }, { variation: 'key', everyLaps: 2 })).toEqual([{ code: 60, key: 0 }]);
  });

  it('moves up a fourth at a time through the 12 keys, around and around', () => {
    const items = endlessItems({ code: 301, key: 9 }, { variation: 'key', everyLaps: 2 });
    expect(items).toHaveLength(ENDLESS_MAX_ITEMS);
    expect(items.slice(0, 4).map((item) => item.key)).toEqual([9, 2, 7, 0]);
    expect(new Set(items.slice(0, 12).map((item) => item.key)).size).toBe(12);
    expect(items[12].key).toBe(9);
    expect(new Set(items.map((item) => item.code))).toEqual(new Set([301]));
    expect(lapsPerItem({ variation: 'key', everyLaps: 4 })).toBe(4);
  });

  it('draws another phrase of the same kind each time, in the same key, never the same twice in a row', () => {
    const items = endlessItems({ code: 308, key: 4 }, { variation: 'phrase', everyLaps: 1 }, sequence());
    const rock = new Set(phraseSiblings(308).map((exercise) => exercise.code));
    expect(items).toHaveLength(ENDLESS_MAX_ITEMS);
    expect(items[0]).toEqual({ code: 308, key: 4 });
    items.forEach((item, index) => {
      expect(rock.has(item.code)).toBe(true);
      expect(item.key).toBe(4);
      if (index > 0) expect(item.code).not.toBe(items[index - 1].code);
    });
    expect(new Set(items.map((item) => item.code)).size).toBeGreaterThan(2);
  });

  it('only produces items the session can build', () => {
    for (const variation of ['key', 'phrase'] as const) {
      for (const item of endlessItems({ code: 314, key: 0 }, { variation, everyLaps: 2 })) expect(isValidItem(item)).toBe(true);
    }
  });
});

describe('an endless queue', () => {
  it('remembers it is endless through the whole run and adds up laps and time of the finished items', () => {
    let queue = startQueue([{ code: 301, key: 9 }, { code: 301, key: 2 }, { code: 301, key: 7 }], 1000, { lapsPerItem: 2 });
    expect(queue.endless).toEqual({ lapsPerItem: 2 });
    queue = withResult(queue, { title: 'a', stars: 0, accuracy: 90, score: 10, laps: 2, playedMs: 30_000 });
    queue = advance(queue);
    queue = withResult(queue, { title: 'b', stars: 0, accuracy: 80, score: 10, laps: 2, playedMs: 28_000 });
    queue = advance(queue);
    expect(queue.endless).toEqual({ lapsPerItem: 2 });
    expect(endlessTotals(queue)).toEqual({ laps: 4, playedMs: 58_000 });
    expect(isLastItem(queue)).toBe(true);
  });

  it('is an ordinary queue when it is not endless', () => {
    const queue = startQueue([{ code: 60, key: 0 }], 0);
    expect(queue.endless).toBeUndefined();
    expect(endlessTotals(queue)).toEqual({ laps: 0, playedMs: 0 });
  });
});

describe('describeEndlessRun', () => {
  it('says laps and time in plain words', () => {
    expect(describeEndlessRun(12, 380_000)).toBe('12 voltas em 6 min 20 s');
    expect(describeEndlessRun(1, 45_000)).toBe('1 volta em 45 s');
    expect(describeEndlessRun(0, 8_400)).toBe('0 voltas em 8 s');
    expect(describeEndlessRun(-3, -5)).toBe('0 voltas em 0 s');
  });
});
