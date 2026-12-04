import { describe, expect, it } from 'vitest';
import { runRules, type RunFacts } from './runRules';

const clean: RunFacts = { jumped: false, speedChanged: false, section: false, endless: false, laps: 1, speed: 1 };

describe('runRules', () => {
  it('lets a clean run count for records and the ranking', () => {
    expect(runRules(clean)).toEqual({
      speedChanged: false, jumped: false, countsForRecord: true, ranked: { jumped: false, speedChanged: false }
    });
  });

  it.each<Partial<RunFacts>>([{ jumped: true }, { speedChanged: true }, { section: true }, { endless: true }, { laps: 2 }])(
    'keeps %o out of the records and the ranking', (facts) => {
      const rules = runRules({ ...clean, ...facts });
      expect(rules.countsForRecord).toBe(false);
      expect(rules.ranked.jumped || rules.ranked.speedChanged).toBe(true);
    });

  it('counts a run at another speed for the record of that speed, never for the ranking', () => {
    const rules = runRules({ ...clean, speed: 0.5 });
    expect(rules.countsForRecord).toBe(true);
    expect(rules.ranked.speedChanged).toBe(true);
  });

  it('leaves the laps to be reported apart', () => {
    expect(runRules({ ...clean, laps: 3 }).jumped).toBe(false);
  });
});
