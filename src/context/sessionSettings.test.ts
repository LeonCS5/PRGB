import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AUTO_MODE_KEY, clampZoom, clearAutoMode, DEFAULT_AUTO_MODE, getAutoMode, setAutoMode,
  DEFAULT_SESSION_SETTINGS, getSessionSettings, isLegendSeen, LEGEND_KEY, markLegendSeen, saveSessionSettings, ZOOM_AUTO, ZOOM_OPTIONS
} from './sessionSettings';

describe('session settings', () => {
  it('starts every unknown session from the defaults, and never shares the object', () => {
    const first = getSessionSettings(9001);
    expect(first).toEqual(DEFAULT_SESSION_SETTINGS);
    first.speed = 0.5;
    expect(getSessionSettings(9001)).toEqual(DEFAULT_SESSION_SETTINGS);
    expect(getSessionSettings(null)).toEqual(DEFAULT_SESSION_SETTINGS);
  });

  it('gives the next exercise of a session what the player chose in the one before', () => {
    saveSessionSettings(9002, { speed: 0.75, metronome: true, synth: false, training: true, wait: true, zoom: 0.75 });
    expect(getSessionSettings(9002)).toEqual({ speed: 0.75, metronome: true, synth: false, training: true, wait: true, zoom: 0.75 });
    expect(getSessionSettings(9003)).toEqual(DEFAULT_SESSION_SETTINGS);
  });

  it('ignores a speed the game does not offer', () => {
    saveSessionSettings(9004, { speed: 3, metronome: true, synth: true, training: false, wait: false, zoom: 1 });
    expect(getSessionSettings(9004)).toEqual(DEFAULT_SESSION_SETTINGS);
  });

  it('starts on the automatic zoom, and remembers it like any other choice', () => {
    expect(DEFAULT_SESSION_SETTINGS.zoom).toBe(ZOOM_AUTO);
    expect(ZOOM_OPTIONS[0]).toBe(ZOOM_AUTO);
    saveSessionSettings(9006, { speed: 1, metronome: false, synth: true, training: false, wait: false, zoom: 0.5 });
    saveSessionSettings(9006, { speed: 1, metronome: false, synth: true, training: false, wait: false, zoom: ZOOM_AUTO });
    expect(getSessionSettings(9006).zoom).toBe(ZOOM_AUTO);
  });

  it('still accepts the fixed zooms the game offered before Auto', () => {
    for (const zoom of [0.1, 0.5, 0.75, 1]) {
      saveSessionSettings(9007, { speed: 1, metronome: false, synth: true, training: false, wait: false, zoom });
      expect(getSessionSettings(9007).zoom).toBe(zoom);
    }
  });

  it('ignores a zoom the game does not offer', () => {
    saveSessionSettings(9005, { speed: 1, metronome: true, synth: true, training: false, wait: false, zoom: 0.6 });
    expect(getSessionSettings(9005)).toEqual(DEFAULT_SESSION_SETTINGS);
  });

  it('forgets the oldest sessions', () => {
    saveSessionSettings(100, { speed: 0.5, metronome: false, synth: true, training: false, wait: false, zoom: 1 });
    for (let id = 101; id < 115; id++) saveSessionSettings(id, DEFAULT_SESSION_SETTINGS);
    expect(getSessionSettings(100).speed).toBe(1);
  });
});

describe('first-run legend flag', () => {
  afterEach(() => vi.unstubAllGlobals());

  const stubStorage = (store: Record<string, string>) => vi.stubGlobal('window', {
    localStorage: { getItem: (key: string) => store[key] ?? null, setItem: (key: string, value: string) => { store[key] = value; } }
  });

  it('is unseen until dismissed, then stays seen', () => {
    const store: Record<string, string> = {};
    stubStorage(store);
    expect(isLegendSeen()).toBe(false);
    markLegendSeen();
    expect(store[LEGEND_KEY]).toBe('1');
    expect(isLegendSeen()).toBe(true);
  });

  it('survives storage that throws', () => {
    vi.stubGlobal('window', { get localStorage(): never { throw new Error('blocked'); } });
    expect(isLegendSeen()).toBe(false);
    expect(() => markLegendSeen()).not.toThrow();
  });
});

describe('the Auto spacing mode', () => {
  afterEach(() => vi.unstubAllGlobals());
  const memory = () => {
    const data = new Map<string, string>();
    vi.stubGlobal('window', { localStorage: { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value), removeItem: (key: string) => void data.delete(key) } });
    return data;
  };

  it('is calm until the player chooses another, and remembers the choice', () => {
    memory();
    expect(DEFAULT_AUTO_MODE).toBe('calm');
    expect(getAutoMode()).toBe('calm');
    setAutoMode('larger');
    expect(getAutoMode()).toBe('larger');
    clearAutoMode();
    expect(getAutoMode()).toBe('calm');
  });

  it('ignores a saved value it does not know', () => {
    const data = memory();
    data.set(AUTO_MODE_KEY, 'turbo');
    expect(getAutoMode()).toBe('calm');
  });

  it('survives storage that throws', () => {
    vi.stubGlobal('window', { localStorage: { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => { throw new Error('blocked'); } } });
    expect(getAutoMode()).toBe('calm');
    expect(() => setAutoMode('balanced')).not.toThrow();
    expect(() => clearAutoMode()).not.toThrow();
  });

  it('offers 0,1x to 3x as manual options, in order, after Auto', () => {
    expect(ZOOM_OPTIONS).toEqual([ZOOM_AUTO, 0.1, 0.15, 0.25, 0.35, 0.5, 0.75, 1]);
    expect(Math.max(...ZOOM_OPTIONS)).toBe(1);
  });
});

describe('a zoom saved before 1,25x to 3x were removed', () => {
  it('comes back as 1x, without an error', () => {
    expect(clampZoom(3)).toBe(1);
    expect(clampZoom(1.25)).toBe(1);
    expect(clampZoom(0.1)).toBe(0.1);
    expect(clampZoom(ZOOM_AUTO)).toBe(ZOOM_AUTO);
    for (const zoom of [1.25, 1.5, 2, 2.5, 3]) {
      saveSessionSettings(9100, { ...DEFAULT_SESSION_SETTINGS, zoom });
      expect(getSessionSettings(9100).zoom).toBe(1);
    }
  });
});
