// "Frases infinitas": a phrase of the library played again and again, with the song waiting for each note (wait mode) and
// the laps joined up (training mode). This is the pure part: how the queue of a run is built, and what the player is told
// about the laps and the time played. The game (PracticeGame) does the looping; the practice session queue chains
// what changes between laps (a new key, or another phrase of the same kind) so there is no second mechanism.

import { categoryOf, exerciseByCode, EXERCISE_CATEGORIES, type Exercise } from './exercises';
import { expandItem, type SessionItem } from './practiceSession';

export type EndlessVariation = 'none' | 'key' | 'phrase';

export const ENDLESS_LAP_OPTIONS = [1, 2, 4, 8] as const;
export type EndlessEvery = (typeof ENDLESS_LAP_OPTIONS)[number];

export interface EndlessOptions {
  variation: EndlessVariation;
  everyLaps: EndlessEvery; // how many laps before the key or the phrase changes; ignored with no variation
}

export const DEFAULT_ENDLESS: EndlessOptions = { variation: 'none', everyLaps: 2 };

// Each queue item is a few laps, so a long queue is hours of playing; the last item then keeps looping without a switch
export const ENDLESS_MAX_ITEMS = 96;

export const ENDLESS_CATEGORY_ID = 'frases';

/** Whether a code is one of the phrases (the only exercises that play endlessly). */
export const isPhraseCode = (code: number): boolean => {
  const exercise = exerciseByCode(code);
  return exercise !== null && categoryOf(exercise).id === ENDLESS_CATEGORY_ID;
};

/** The phrases of the same kind (blues, rock...) as this one, itself included; empty if it is not a phrase. */
export function phraseSiblings(code: number): Exercise[] {
  const category = EXERCISE_CATEGORIES.find((entry) => entry.id === ENDLESS_CATEGORY_ID);
  return category?.groups.find((group) => group.exercises.some((exercise) => exercise.code === code))?.exercises ?? [];
}

/** Laps before the queue moves to its next item; null means it never does. */
export const lapsPerItem = (options: EndlessOptions): number | null => (options.variation === 'none' ? null : options.everyLaps);

/**
 * The queue of an endless run, starting with `start`. No variation: only the start (it loops for as long as the player
 * stays). Key: the keys a fourth apart, around and around. Phrase: a random phrase of the same kind each time, never
 * the same one twice in a row (when the kind has more than one), in the same key.
 */
export function endlessItems(start: SessionItem, options: EndlessOptions, random: () => number = Math.random): SessionItem[] {
  if (!isPhraseCode(start.code) || options.variation === 'none') return [{ code: start.code, key: start.key }];
  if (options.variation === 'key') {
    const cycle = expandItem({ code: start.code, key: start.key }, { keys: 12, allPatterns: false });
    return Array.from({ length: ENDLESS_MAX_ITEMS }, (_, index) => cycle[index % cycle.length]);
  }
  const siblings = phraseSiblings(start.code);
  const items: SessionItem[] = [{ code: start.code, key: start.key }];
  while (items.length < ENDLESS_MAX_ITEMS) {
    const previous = items[items.length - 1].code;
    const choices = siblings.length > 1 ? siblings.filter((exercise) => exercise.code !== previous) : siblings;
    const pick = choices[Math.min(choices.length - 1, Math.floor(random() * choices.length))];
    items.push({ code: pick.code, key: start.key });
  }
  return items;
}

const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

/** What the player did, in words: "12 voltas em 6 min 20 s". Laps are whole laps plus the one in progress. */
export function describeEndlessRun(laps: number, playedMs: number): string {
  const seconds = Math.max(0, Math.round(playedMs / 1000));
  const minutes = Math.floor(seconds / 60);
  const time = minutes > 0 ? `${minutes} min ${seconds % 60} s` : `${seconds} s`;
  return `${plural(Math.max(0, laps), 'volta', 'voltas')} em ${time}`;
}

export const ENDLESS_VARIATION_LABELS: Record<EndlessVariation, string> = {
  none: 'Sem variar',
  key: 'Trocar de tom',
  phrase: 'Trocar de frase'
};
