// DEV only (round 21, F0): remembers the key report of the last raw tab the app downloaded, for the tab inspector
// (components/DevTabInspector.tsx). Only key names, counts and value types are kept, never the tab itself, so nothing
// like a title or a note can be copied out of it. Only the DEV inspector imports this file (main.tsx loads that one
// behind `import.meta.env.DEV`), so it is not part of the production bundle; it plugs into tabsApi.setRawTabObserver.

import { inspectRawTabKeys, type KeyReport } from '../../supabase/functions/_shared/score/readKeys';
import { setRawTabObserver } from './tabsApi';

let latest: readonly KeyReport[] | null = null;
const listeners = new Set<() => void>();

export function rememberRawTab(raw: unknown): void {
  latest = inspectRawTabKeys(raw);
  listeners.forEach((listener) => listener());
}

setRawTabObserver(rememberRawTab);

export const subscribeRawTab = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const latestRawTabReport = (): readonly KeyReport[] | null => latest;
