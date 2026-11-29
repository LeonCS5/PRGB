// Tab catalog client & parser.
// The parser lives in supabase/functions/_shared so the ranking Edge Function counts notes like the game.

import {
  TabsFormatError,
  isSafeImageSegment,
  normalizeSongMeta,
  normalizeTab as normalizeRawTab,
  type NormalizedSongTab,
  type SongMeta
} from '../../supabase/functions/_shared/tabNormalizer.ts';

export {
  TabsFormatError,
  midiToFrequency,
  midiToNoteName,
  soundingMidi,
  type BeatMark,
  type ChordTarget,
  type NormalizedSongTab,
  type NoteEvent,
  type SongMeta
} from '../../supabase/functions/_shared/tabNormalizer.ts';

// Called with every raw tab downloaded. Null in production; only the DEV tab inspector (round 21) sets it.
let rawTabObserver: ((raw: unknown) => void) | null = null;
export const setRawTabObserver = (observer: ((raw: unknown) => void) | null): void => {
  rawTabObserver = observer;
};

export interface TabTrack {
  instrumentId: number;
  instrument: string;
  name: string;
  tuning: number[]; // MIDI notes, e.g. [64, 59, 55, 50, 45, 40]
  difficulty?: number;
  hash: string;
  partId?: number;
}

export interface TabSearchResult {
  songId: number;
  artistId: number;
  artist: string;
  title: string;
  hasPlayer: boolean;
  tracks: TabTrack[];
  defaultTrack: number;
  popularTrack?: number;
}

// Songs taken out after a rights holder's request (Termos de Uso, Direitos autorais e pedidos de remoção)
const REMOVED_SONG_IDS: ReadonlySet<number> = new Set<number>([]);

export const isSongRemoved = (songId: number, removed: ReadonlySet<number> = REMOVED_SONG_IDS): boolean => removed.has(songId);

/** The provider refused the access (HTTP 403 or 429). Persistent, so it is not retried and calls pause for a while. */
export class TabsBlockedError extends Error {
  readonly status: number;
  constructor(status: number) {
    super(`Catalog access refused: ${status}`);
    this.status = status;
    this.name = 'TabsBlockedError';
  }
}

interface CacheEntry {
  expiresAt: number;
  value: unknown;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

const parseSearchItem = (item: unknown): TabSearchResult | null => {
  if (!isRecord(item)) return null;
  if (!isFiniteNumber(item.songId) || typeof item.title !== 'string' || typeof item.artist !== 'string') return null;
  if (!Array.isArray(item.tracks)) return null;
  return item as unknown as TabSearchResult;
};

const assertSongMeta = (data: unknown): void => {
  if (!isRecord(data)) throw new TabsFormatError('meta is not an object');
  if (!isFiniteNumber(data.songId)) throw new TabsFormatError('meta without songId');
  if (!isFiniteNumber(data.revisionId) && !isFiniteNumber(data.latestRevisionId)) {
    throw new TabsFormatError('meta without revision');
  }
  if (typeof data.image !== 'string') throw new TabsFormatError('meta without image');
  if (!isSafeImageSegment(data.image)) throw new TabsFormatError('meta with unsafe image');
  if (!Array.isArray(data.tracks)) throw new TabsFormatError('meta without tracks');
  if (data.tracks.some((track) => !isRecord(track))) throw new TabsFormatError('meta with invalid track');
};

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

export class TabsApi {
  // Same-origin proxies only (Vite dev server, Vercel rewrites): calling the source from the browser
  // would hand visitors' IPs straight to third parties, which the privacy policy says doesn't happen
  private static readonly API_BASE = '/api/tabs';
  private static readonly CDN_BASES = ['/cdn/tabs', '/cdn2/tabs'];

  // Mutable only so tests can shrink them
  static searchTimeoutMs = 12_000;
  static metaTimeoutMs = 12_000;
  static tabTimeoutMs = 20_000;
  static retryDelayMs = 400;
  static cacheTtlMs = 5 * 60_000;
  static cacheMaxEntries = 50;
  static blockCooldownMs = 60_000;
  // Injectable so tests move time without timers
  static now: () => number = () => Date.now();

  private static readonly cache = new Map<string, CacheEntry>();
  private static blockedUntil = 0;
  private static blockedStatus = 403;

  /** Forget cached answers and the cooldown (tests). */
  static reset(): void {
    this.cache.clear();
    this.blockedUntil = 0;
  }

  private static cacheGet<T>(key: string): T | undefined {
    const entry = this.cache.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= this.now()) {
      this.cache.delete(key);
      return undefined;
    }
    return entry.value as T;
  }

  private static cacheSet(key: string, value: unknown): void {
    this.cache.delete(key);
    this.cache.set(key, { expiresAt: this.now() + this.cacheTtlMs, value });
    while (this.cache.size > this.cacheMaxEntries) {
      const oldest = this.cache.keys().next().value;
      if (oldest === undefined) break;
      this.cache.delete(oldest);
    }
  }

  private static assertNotBlocked(): void {
    if (this.now() < this.blockedUntil) throw new TabsBlockedError(this.blockedStatus);
  }

  private static block(status: number): never {
    this.blockedStatus = status;
    this.blockedUntil = this.now() + this.blockCooldownMs;
    throw new TabsBlockedError(status);
  }

  /**
   * GET with a timeout and one retry for network failures and 5xx. Timeouts are not retried (they would
   * double an already long wait) and neither is a cancellation by the caller. A 429, or a 403 unless
   * `forbiddenIsMissing`, is a refusal: it starts the cooldown and is never retried.
   */
  private static async fetchGet(
    url: string, timeoutMs: number, signal?: AbortSignal, forbiddenIsMissing = false
  ): Promise<Response> {
    this.assertNotBlocked();
    for (let attempt = 0; ; attempt++) {
      const timeout = AbortSignal.timeout(timeoutMs);
      // AbortSignal.any is missing in older Safari: there only the timeout applies
      const combined = signal && typeof AbortSignal.any === 'function' ? AbortSignal.any([signal, timeout]) : timeout;
      try {
        const response = await fetch(url, { signal: combined });
        if (response.status === 429 || (response.status === 403 && !forbiddenIsMissing)) this.block(response.status);
        if (response.status < 500 || attempt > 0) return response;
      } catch (error) {
        if (error instanceof TabsBlockedError || signal?.aborted || timeout.aborted || attempt > 0) throw error;
      }
      await wait(this.retryDelayMs * (attempt + 1));
      if (signal?.aborted) throw signal.reason ?? new DOMException('Aborted', 'AbortError');
    }
  }

  // Only a body that is not JSON means a wrong format; a body cut off by a timeout or a dropped connection
  // keeps its own error, so the screen blames the connection and not the catalog
  private static async readJson(response: Response, reason: string): Promise<unknown> {
    try {
      return await response.json();
    } catch (error) {
      if (error instanceof SyntaxError) throw new TabsFormatError(reason);
      throw error;
    }
  }

  /**
   * Search the catalog of songs
   */
  static async searchSongs(query: string, signal?: AbortSignal): Promise<TabSearchResult[]> {
    const key = `search:${query.trim().toLowerCase()}`;
    const cached = this.cacheGet<TabSearchResult[]>(key);
    if (cached) return cached;
    const url = `${this.API_BASE}/songs?pattern=${encodeURIComponent(query)}`;
    const response = await this.fetchGet(url, this.searchTimeoutMs, signal);
    if (!response.ok) throw new Error(`Search failed: ${response.status}`);
    const data = await this.readJson(response, 'search is not JSON');
    if (!Array.isArray(data)) throw new TabsFormatError('search is not a list');
    const songs = data.map(parseSearchItem).filter((song): song is TabSearchResult => song !== null);
    if (data.length > 0 && songs.length === 0) throw new TabsFormatError('no valid search item');
    const result = songs.filter((song) => !isSongRemoved(song.songId));
    this.cacheSet(key, result);
    return result;
  }

  /**
   * Get metadata and track parts for a specific song
   */
  static async getSongMeta(songId: number, signal?: AbortSignal): Promise<SongMeta> {
    if (isSongRemoved(songId)) throw new Error('Song removed');
    const key = `meta:${songId}`;
    const cached = this.cacheGet<SongMeta>(key);
    if (cached) return cached;
    const url = `${this.API_BASE}/meta/${songId}`;
    const response = await this.fetchGet(url, this.metaTimeoutMs, signal);
    if (!response.ok) throw new Error(`Meta fetch failed: ${response.status}`);
    const data = await this.readJson(response, 'meta is not JSON');
    assertSongMeta(data);
    const meta = normalizeSongMeta(data);
    this.cacheSet(key, meta);
    return meta;
  }

  /**
   * Download and parse the raw tab JSON for a given track part
   */
  static async getTrackTabJson(
    songId: number,
    revisionId: number,
    image: string,
    partId: number,
    signal?: AbortSignal
  ): Promise<unknown> {
    if (!isSafeImageSegment(image)) throw new TabsFormatError('unsafe image segment');
    const cdnPath = `/${songId}/${revisionId}/${image}/${partId}.json`;
    let lastError: unknown = null;
    for (const [index, base] of this.CDN_BASES.entries()) {
      try {
        // The reserve CDN answers 403 for tabs it doesn't have: that is "missing", not a refusal
        const res = await this.fetchGet(`${base}${cdnPath}`, this.tabTimeoutMs, signal, index > 0);
        if (res.ok) {
          const json: unknown = await res.json();
          rawTabObserver?.(json);
          return json;
        }
      } catch (err) {
        if (err instanceof TabsBlockedError || signal?.aborted) throw err;
        lastError = err;
      }
    }
    throw new Error(`Failed to load track tab from CDN: ${lastError || 'All endpoints failed'}`);
  }

  /**
   * Convert the raw measure/beat hierarchy into a clean linear note timeline for the game
   */
  static normalizeTab(rawTab: unknown, songMeta: SongMeta, trackIndex: number): NormalizedSongTab {
    return normalizeRawTab(rawTab, songMeta, trackIndex);
  }
}
