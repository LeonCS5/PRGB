// The two screens of a phone the game treats apart: held upright it asks to be turned, on its side it folds its bars and
// spaces the notes a little wider. Pure logic, plus the one hook that reads the screen.

import { useSyncExternalStore } from 'react';

/**
 * A phone held upright: taller than wide, narrower than 600 px and pointed at with a finger. A tablet in portrait is
 * 600 px or more, and a narrow desktop window has a mouse (a fine pointer), so neither ever matches.
 */
export const PORTRAIT_PHONE_QUERY = '(orientation: portrait) and (max-width: 599.98px) and (pointer: coarse)';

/** A phone on its side: the same query as the `phone-land` variant of index.css. */
export const PHONE_LAND_QUERY = '(orientation: landscape) and (max-height: 31.25rem) and (pointer: coarse)';

/**
 * - 'block': the notice covers the lane and the song waits;
 * - 'hint': an online duo shares one clock, so the song goes on and only a small notice shows;
 * - 'none': not a phone held upright, the player chose to play anyway, or the run is over.
 */
export type RotateNoticeKind = 'block' | 'hint' | 'none';

export interface RotateNoticeFacts {
  portraitPhone: boolean;
  dismissed: boolean; // "Tocar assim mesmo": for a phone with the rotation locked
  online: boolean;
  finished: boolean; // the result is on screen: there is nothing to play
}

export const rotateNoticeKind = ({ portraitPhone, dismissed, online, finished }: RotateNoticeFacts): RotateNoticeKind => {
  if (!portraitPhone || dismissed || finished) return 'none';
  return online ? 'hint' : 'block';
};

const queryOf = (query: string): MediaQueryList | null =>
  (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(query) : null);

const screenStore = (query: string) => ({
  subscribe: (onChange: () => void): (() => void) => {
    const media = queryOf(query);
    media?.addEventListener('change', onChange);
    return () => media?.removeEventListener('change', onChange);
  },
  matches: (): boolean => queryOf(query)?.matches ?? false
});

const portrait = screenStore(PORTRAIT_PHONE_QUERY);
const landscape = screenStore(PHONE_LAND_QUERY);

/** Follows the screen: turning the phone updates it at once. */
export const usePortraitPhone = (): boolean => useSyncExternalStore(portrait.subscribe, portrait.matches, () => false);
export const usePhoneLandscape = (): boolean => useSyncExternalStore(landscape.subscribe, landscape.matches, () => false);
