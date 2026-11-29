import { useEffect, useState } from 'react';

// Closing a modal or a full screen puts the focus back on the button that opened it. Without this the dialog is
// removed by React with the focus on it and the keyboard user starts again at the top of the page.
// A full screen replaces the landing, so the button that opened it is a new element when the screen closes: it is
// found again by its kind and its name.

export type FocusRestoreAction = 'origin' | 'replacement' | 'fallback' | 'leave';

export interface FocusRestoreFacts {
  hadOrigin: boolean; // something had the focus when the layer opened
  originConnected: boolean;
  originVisible: boolean;
  hasReplacement: boolean; // an element of the same kind and name is on the page now
  focusIsFree: boolean; // nothing real has the focus now (the page body, or what had it is gone)
}

/**
 * - 'leave': nothing to restore, or the player already moved the focus somewhere real (another modal opening
 *   from this one, a field they clicked): do not take it back
 * - 'origin': the opener is still there and can take the focus
 * - 'replacement': the opener was rebuilt (the landing under a full screen): its twin takes the focus
 * - 'fallback': the opener is gone and has no twin: the main area gets the focus
 */
export const decideFocusRestore = ({ hadOrigin, originConnected, originVisible, hasReplacement, focusIsFree }: FocusRestoreFacts): FocusRestoreAction => {
  if (!hadOrigin || !focusIsFree) return 'leave';
  if (originConnected && originVisible) return 'origin';
  return hasReplacement ? 'replacement' : 'fallback';
};

// Just what the functions below read of the page, so a test can hand in plain objects (methods, not properties, so a
// real Element fits: its parameters are narrower)
export interface ElementLike {
  isConnected: boolean;
  tagName?: string;
  textContent?: string | null;
  focus?(options?: FocusOptions): void;
  getClientRects?(): ArrayLike<unknown>;
  getAttribute?(name: string): string | null;
  contains?(other: unknown): boolean;
}
export type FocusableLike = ElementLike & { focus(options?: FocusOptions): void };
export interface MainLike extends FocusableLike {
  hasAttribute(name: string): boolean;
  tabIndex: number;
}
export interface FocusDocumentLike {
  readonly activeElement: ElementLike | null;
  body: unknown;
  documentElement: unknown;
  querySelector(selector: string): MainLike | null;
  querySelectorAll(selector: string): ArrayLike<ElementLike>;
}

/** What had the focus when a layer opened: the element and how to recognize its twin later. */
export interface FocusOrigin {
  element: FocusableLike;
  tag: string | null;
  name: string | null; // aria-label, or the text of the element
}

const canFocus = (element: ElementLike | null): element is FocusableLike => element !== null && typeof element.focus === 'function';

const nameOf = (element: ElementLike): string | null => {
  const label = element.getAttribute?.('aria-label')?.trim();
  if (label) return label;
  const text = element.textContent?.replace(/\s+/g, ' ').trim();
  return text ? text.slice(0, 80) : null;
};

const isVisible = (element: ElementLike): boolean => (element.getClientRects ? element.getClientRects().length > 0 : true);

/** What has the focus now, to give it back later. Nothing when it is on the page itself or inside `inside`. */
export const captureFocusOrigin = (doc: FocusDocumentLike, inside?: ElementLike | null): FocusOrigin | null => {
  const active = doc.activeElement;
  if (!active || active === doc.body || active === doc.documentElement || !canFocus(active)) return null;
  if (inside?.contains?.(active)) return null;
  return { element: active, tag: active.tagName ?? null, name: nameOf(active) };
};

const findReplacement = (origin: FocusOrigin, doc: FocusDocumentLike): FocusableLike | null => {
  if (!origin.tag || !origin.name) return null;
  const candidates = doc.querySelectorAll(origin.tag);
  for (let index = 0; index < candidates.length; index += 1) {
    const candidate = candidates[index];
    if (canFocus(candidate) && candidate.isConnected && candidate.tagName === origin.tag && isVisible(candidate) && nameOf(candidate) === origin.name) return candidate;
  }
  return null;
};

export const restoreFocus = (origin: FocusOrigin | null, doc: FocusDocumentLike): FocusRestoreAction => {
  const active = doc.activeElement;
  const originConnected = origin?.element.isConnected === true;
  const originVisible = origin !== null && isVisible(origin.element);
  const replacement = origin !== null && !(originConnected && originVisible) ? findReplacement(origin, doc) : null;
  const action = decideFocusRestore({
    hadOrigin: origin !== null,
    originConnected,
    originVisible,
    hasReplacement: replacement !== null,
    focusIsFree: !active || active === doc.body || active === doc.documentElement || !active.isConnected
  });
  if (action === 'origin') {
    origin?.element.focus();
  } else if (action === 'replacement') {
    replacement?.focus();
  } else if (action === 'fallback') {
    const main = doc.querySelector('main');
    if (main) {
      if (!main.hasAttribute('tabindex')) main.tabIndex = -1;
      main.focus({ preventScroll: true });
    }
  }
  return action;
};

// The page as the functions above read it, looked up each time they ask (the focus moves)
const liveDocument = (): FocusDocumentLike => ({
  get activeElement() { return document.activeElement; },
  body: document.body,
  documentElement: document.documentElement,
  querySelector: (selector) => document.querySelector<HTMLElement>(selector),
  querySelectorAll: (selector) => document.querySelectorAll<HTMLElement>(selector)
});

/**
 * Takes note of the element that has the focus when `active` turns on and gives it back when it turns off or the
 * component unmounts. The note is taken while rendering, before React touches the page: committing a full screen
 * removes the landing, and the button that has the focus goes with it, so an effect would find the focus already on
 * the page. (The layer being opened does not exist yet at that point, so nothing in it can be taken for the opener.)
 */
export const useRestoreFocus = (active = true): void => {
  const [noted, setNoted] = useState<{ active: boolean; origin: FocusOrigin | null }>({ active: false, origin: null });
  // No page to look at when rendering on a server or in a test without one
  if (noted.active !== active) setNoted({ active, origin: active && typeof document !== 'undefined' ? captureFocusOrigin(liveDocument()) : null });
  const { origin } = noted;
  useEffect(() => {
    if (!active) return;
    return () => { restoreFocus(origin, liveDocument()); };
  }, [active, origin]);
};
