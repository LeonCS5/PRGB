// What the browser's back button asks the game before it closes it. A run in progress is lost when its layer
// closes, so the game registers a guard here: when back is pressed it pauses, asks "leave the run?" and answers
// that the layer must stay (true). With no run to lose it answers false and the layer closes as usual.
// The guard is consulted from historyLayers.ts, and only the layers that show the game carry a call to it.

type Guard = () => boolean;

let guard: Guard | null = null;

/** Registers the game's guard. Returns what to call when the game goes away. */
export const setBackGuard = (next: Guard): (() => void) => {
  guard = next;
  return () => {
    if (guard === next) guard = null;
  };
};

/** True when the game keeps its layer open because of the back button just pressed. */
export const backGuardBlocks = (): boolean => guard?.() ?? false;
