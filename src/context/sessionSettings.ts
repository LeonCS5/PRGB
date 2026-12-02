// What the player chose in the game that must outlive it: the game remounts for each exercise of a practice
// session, so speed, metronome, synth and training are kept per session (by queue id) and read back as the
// initial state. Memory only: nothing is written to the browser for this.
//
// Also the "seen" flag of the first-run legend (how to read the lanes), the one thing here that is stored.

export interface SessionSettings {
  speed: number;
  metronome: boolean;
  synth: boolean;
  training: boolean;
  wait: boolean; // "Esperar a nota": the song holds on each note until it is played
  zoom: number; // visual only: how far apart the notes are drawn, never the scoring. ZOOM_AUTO lets the game pick per song
}

// The zoom that is not a number of times: the game measures the song and spaces the notes so they do not overlap
export const ZOOM_AUTO = 0;

export const DEFAULT_SESSION_SETTINGS: SessionSettings = { speed: 1, metronome: false, synth: true, training: false, wait: false, zoom: ZOOM_AUTO };

export const SPEED_OPTIONS: readonly number[] = [0.25, 0.5, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 2];
// 0,1× shows ten times the music on screen (notes may touch under 0,5×: noteSpacing.ts MANUAL_SAFE_ZOOM). Nothing above 1×:
// a track faster than the plain one is hard to follow
export const MAX_ZOOM = 1;
export const ZOOM_OPTIONS: readonly number[] = [ZOOM_AUTO, 0.1, 0.15, 0.25, 0.35, 0.5, 0.75, 1];

// A choice saved when 1,25× to 3× were offered comes back as 1×, without an error
export const clampZoom = (zoom: number): number => (zoom > MAX_ZOOM ? MAX_ZOOM : zoom);

// Old sessions are of no use: only the last few are kept
const MAX_SESSIONS = 10;
const settingsBySession = new Map<number, SessionSettings>();

export const getSessionSettings = (queueId: number | null | undefined): SessionSettings => {
  const saved = queueId == null ? undefined : settingsBySession.get(queueId);
  return saved ? { ...saved, zoom: clampZoom(saved.zoom) } : { ...DEFAULT_SESSION_SETTINGS };
};

export const saveSessionSettings = (queueId: number, settings: SessionSettings): void => {
  if (!SPEED_OPTIONS.includes(settings.speed)) return;
  const zoom = clampZoom(settings.zoom);
  if (!ZOOM_OPTIONS.includes(zoom)) return;
  settingsBySession.delete(queueId);
  settingsBySession.set(queueId, { ...settings, zoom });
  while (settingsBySession.size > MAX_SESSIONS) {
    const oldest = settingsBySession.keys().next();
    if (oldest.done) break;
    settingsBySession.delete(oldest.value);
  }
};

export const LEGEND_KEY = 'prgb:legend:v1';

// Part of the local data: erasing it brings the first-game legend back
export const clearLegendSeen = (): void => {
  try {
    window.localStorage.removeItem(LEGEND_KEY);
  } catch {
    // Without storage there is nothing to erase.
  }
};

export const isLegendSeen = (): boolean => {
  try {
    return window.localStorage.getItem(LEGEND_KEY) === '1';
  } catch {
    return false;
  }
};

export const markLegendSeen = (): void => {
  try {
    window.localStorage.setItem(LEGEND_KEY, '1');
  } catch {
    // Storage blocked or full: the legend shows again next time, which is harmless
  }
};

// How Auto trades a calm scroll against big notes (noteSpacing.ts, AUTO_MODE_PARAMS). A taste of the player, kept in this
// browser like the legend flag (part of the local data: exported and erased with it).
export type AutoMode = 'calm' | 'balanced' | 'larger';
export const AUTO_MODES: readonly AutoMode[] = ['calm', 'balanced', 'larger'];
export const DEFAULT_AUTO_MODE: AutoMode = 'calm';
export const AUTO_MODE_LABELS: Readonly<Record<AutoMode, string>> = {
  calm: 'Rolagem calma',
  balanced: 'Equilibrado',
  larger: 'Notas maiores'
};
export const AUTO_MODE_KEY = 'prgb:spacing-mode:v1';

export const getAutoMode = (): AutoMode => {
  try {
    const value = window.localStorage.getItem(AUTO_MODE_KEY);
    return AUTO_MODES.find((mode) => mode === value) ?? DEFAULT_AUTO_MODE;
  } catch {
    return DEFAULT_AUTO_MODE;
  }
};

export const setAutoMode = (mode: AutoMode): void => {
  try {
    window.localStorage.setItem(AUTO_MODE_KEY, mode);
  } catch {
    // Storage blocked or full: the choice lasts until the game closes, which is harmless
  }
};

export const clearAutoMode = (): void => {
  try {
    window.localStorage.removeItem(AUTO_MODE_KEY);
  } catch {
    // Nothing to erase without storage.
  }
};
