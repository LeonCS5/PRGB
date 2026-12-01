import { describe, expect, it } from 'vitest';
import { claimFirstVisitTour, clampStep, clearTourSeen, hasSeenTour, markTourSeen, TOUR_STORAGE_KEY, tourSteps, type AutoOpenFacts } from './tourSteps';

const memory = (initial: Record<string, string> = {}) => {
  const store = new Map(Object.entries(initial));
  return {
    store,
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => { store.set(key, value); },
    removeItem: (key: string) => { store.delete(key); }
  };
};

const broken = (what: 'read' | 'write' | 'both') => ({
  getItem: (): string | null => { if (what !== 'write') throw new Error('blocked'); return null; },
  setItem: (): void => { if (what !== 'read') throw new Error('blocked'); },
  removeItem: (): void => { throw new Error('blocked'); }
});

const landing: AutoOpenFacts = { isLanding: true, hasOtherModal: false, hasChallengeInUrl: false };
const ids = (options: { rankingOn: boolean; acervoOn: boolean }) => tourSteps(options).map((step) => step.id);

describe('tour steps', () => {
  it('covers every action of the landing and the game, in a stable order with unique ids', () => {
    const all = tourSteps({ rankingOn: true, acervoOn: true });
    expect(new Set(all.map((step) => step.id)).size).toBe(all.length);
    expect(all[0].id).toBe('welcome');
    expect(all.at(-1)?.id).toBe('ingame-wait');
    for (const id of ['audio', 'trail', 'exercises', 'session', 'repertoire', 'freeplay', 'duo', 'online', 'amp', 'latency', 'appearance', 'progress', 'ranking', 'ingame-controls']) {
      expect(all.map((step) => step.id)).toContain(id);
    }
    expect(all.find((step) => step.id === 'ingame-wait')?.text).toContain('Esperar a nota');
    for (const step of all) {
      expect(step.title.length).toBeGreaterThan(0);
      expect(step.text.length).toBeGreaterThan(20);
    }
  });

  it('hides the online duo and the ranking when the ranking is not configured', () => {
    expect(ids({ rankingOn: false, acervoOn: true })).not.toContain('online');
    expect(ids({ rankingOn: false, acervoOn: true })).not.toContain('ranking');
    expect(ids({ rankingOn: true, acervoOn: true })).toContain('ranking');
  });

  it('shows the catalog search only while the catalog is on', () => {
    expect(ids({ rankingOn: true, acervoOn: true })).toContain('search');
    expect(ids({ rankingOn: true, acervoOn: false })).not.toContain('search');
    expect(tourSteps({ rankingOn: true, acervoOn: true }).find((step) => step.id === 'search')?.action?.id).toBe('search');
  });

  it('does not leak internal fields', () => {
    for (const step of tourSteps({ rankingOn: true, acervoOn: true })) {
      expect(Object.keys(step)).not.toContain('needs');
    }
  });

  it('keeps the step index inside the list', () => {
    expect(clampStep(-3, 5)).toBe(0);
    expect(clampStep(9, 5)).toBe(4);
    expect(clampStep(2, 5)).toBe(2);
    expect(clampStep(0, 0)).toBe(0);
  });
});

describe('first-visit flag', () => {
  it('opens on the first visit to the landing and writes the flag at once', () => {
    const storage = memory();
    expect(claimFirstVisitTour(landing, storage)).toBe(true);
    expect(storage.store.get(TOUR_STORAGE_KEY)).toBe('seen');
  });

  it('does not open again after a visit that completed, skipped or closed the tab', () => {
    const storage = memory();
    expect(claimFirstVisitTour(landing, storage)).toBe(true);
    expect(claimFirstVisitTour(landing, storage)).toBe(false);
    expect(hasSeenTour(storage)).toBe(true);
  });

  it('comes back after the local data is erased', () => {
    const storage = memory({ [TOUR_STORAGE_KEY]: 'seen' });
    expect(hasSeenTour(storage)).toBe(true);
    clearTourSeen(storage);
    expect(hasSeenTour(storage)).toBe(false);
    expect(claimFirstVisitTour(landing, storage)).toBe(true);
  });

  it.each<[string, Partial<AutoOpenFacts>]>([
    ['during a game or on another screen', { isLanding: false }],
    ['over another modal', { hasOtherModal: true }],
    ['with a challenge in the address', { hasChallengeInUrl: true }]
  ])('does not open %s and keeps the flag for a better moment', (_name, facts) => {
    const storage = memory();
    expect(claimFirstVisitTour({ ...landing, ...facts }, storage)).toBe(false);
    expect(storage.store.has(TOUR_STORAGE_KEY)).toBe(false);
  });

  it.each(['read', 'write', 'both'] as const)('does not open when storage fails to %s', (what) => {
    expect(claimFirstVisitTour(landing, broken(what))).toBe(false);
  });

  it('does not open without any storage', () => {
    expect(claimFirstVisitTour(landing, null)).toBe(false);
    expect(markTourSeen(null)).toBe(false);
    expect(() => clearTourSeen(null)).not.toThrow();
  });
});
