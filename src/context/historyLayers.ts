// The browser's back button closes what the player sees, one layer at a time, instead of leaving the site.
// Each open layer (the screen above the landing, then each modal over it) owns one history entry, created
// when it opens. An entry needs a user gesture: when a page adds one without it, Chromium's back button skips
// every entry of that page, and gestures from before a back press stop counting. So nothing here adds an
// entry in reaction to going back, and modals that open by themselves stay out (selfOpened in ModalFrame).
// A layer that shows a run in progress can refuse to close (see backGuard.ts): going back then returns to the
// entry it left, which still exists, and the game asks before the run is lost.

type Close = () => void;
// A layer may refuse to close (a run in progress asks first): it answers true and the layer stays open
type Blocks = () => boolean;

let screen: Close | null = null;
let modals: Close[] = [];
const guards = new Map<Close, Blocks>();
let isListening = false;
let isSyncQueued = false;
let isTraversing = false;

const openLayers = (): Close[] => (screen ? [screen, ...modals] : modals);

const entryDepth = (): number => (window.history.state as { prgbLayers?: number } | null)?.prgbLayers ?? 0;

const sync = () => {
  if (isTraversing) return; // it ends in onPopState, which syncs again
  const wanted = openLayers().length;
  const depth = entryDepth();
  if (wanted < depth) {
    isTraversing = true;
    window.history.go(wanted - depth);
    return;
  }
  for (let next = depth + 1; next <= wanted; next += 1) {
    const address = window.location.href;
    if (next === 1 && screen) {
      // ?demo opens the game, so it belongs to the screen: left on the landing, a reload would jump back in
      const landing = new URL(address);
      landing.searchParams.delete('demo');
      window.history.replaceState(window.history.state, '', landing.pathname + landing.search + landing.hash);
    }
    window.history.pushState({ prgbLayers: next }, '', address);
  }
};

// In a microtask: a commit that closes one layer and opens another nets out and keeps the entry
const queueSync = () => {
  if (isSyncQueued) return;
  isSyncQueued = true;
  queueMicrotask(() => {
    isSyncQueued = false;
    sync();
  });
};

// Going back consumed the entry of a layer that has to stay: go forward onto that same entry. This is a
// traversal to an entry that already exists, never a new entry (see the note at the top).
const restoreEntries = () => {
  const missing = openLayers().length - entryDepth();
  if (missing <= 0) return;
  isTraversing = true;
  window.history.go(missing);
};

const onPopState = () => {
  if (isTraversing) {
    isTraversing = false;
    sync();
    return;
  }
  const closing = openLayers().slice(entryDepth()).reverse();
  // The first layer that refuses keeps all of them: it already told the player why
  if (closing.some((close) => guards.get(close)?.())) {
    restoreEntries();
    return;
  }
  closing.forEach((close) => close());
};

const listen = () => {
  if (isListening) return;
  isListening = true;
  window.addEventListener('popstate', onPopState);
};

/** Registers the screen above the landing. Returns what to call when it closes by any other way. */
export const openScreenLayer = (close: Close, blocks?: Blocks): Close => {
  listen();
  screen = close;
  if (blocks) guards.set(close, blocks);
  queueSync();
  return () => {
    screen = null;
    guards.delete(close);
    queueSync();
  };
};

/** Registers a modal over whatever is open. Returns what to call when it closes by any other way. */
export const openModalLayer = (close: Close, blocks?: Blocks): Close => {
  listen();
  modals = [...modals, close];
  if (blocks) guards.set(close, blocks);
  queueSync();
  return () => {
    modals = modals.filter((item) => item !== close);
    guards.delete(close);
    queueSync();
  };
};
