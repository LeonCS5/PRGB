// An attack (or the start of a linked note) belongs to the expected note nearest to it in time, never to the neighbour:
// without this a pick for the next note could hit the one before it, and the repeated notes of a fast passage could
// swallow each other's attacks. How late the player's sound arrives (the interface, the detection) is learned from the
// hits themselves.
import type { NoteEvent } from '../tabsApi';

// Before there are enough hits to measure it, an attack is taken to arrive this late after its note
export const DEFAULT_ARRIVAL_MS = 40;
export const ARRIVAL_MIN_HITS = 3;
const ARRIVAL_MEMORY = 16;

export class AttackAttribution {
  private readonly heads: NoteEvent[];
  private readonly indexOf = new Map<string, number>();
  private readonly recent: number[] = [];
  private readonly sorted: number[] = [];

  /** `notes` in time order; the notes of a chord besides its head do not count as neighbours. */
  constructor(notes: readonly NoteEvent[]) {
    this.heads = notes.filter((note) => !note.chordMember);
    this.heads.forEach((note, index) => this.indexOf.set(note.id, index));
  }

  /** How long after its note the attack of a hit usually arrives, in song ms (the median of the last hits). */
  arrivalMs(): number {
    const n = this.recent.length;
    if (n < ARRIVAL_MIN_HITS) return DEFAULT_ARRIVAL_MS;
    this.sorted.length = n;
    for (let i = 0; i < n; i++) this.sorted[i] = this.recent[i];
    this.sorted.sort((a, b) => a - b);
    return this.sorted[n >> 1];
  }

  /** Remember that the attack of a hit on `note` arrived at `eventMs` (song time). */
  recordHit(note: NoteEvent, eventMs: number): void {
    this.recent.push(eventMs - note.timeMs);
    if (this.recent.length > ARRIVAL_MEMORY) this.recent.shift();
  }

  /** True when `eventMs` (song time) is nearer to `note` than to the note before or after it. */
  isNearest(note: NoteEvent, eventMs: number): boolean {
    const index = this.indexOf.get(note.id);
    if (index === undefined) return true;
    const arrival = this.arrivalMs();
    const distance = Math.abs(eventMs - (note.timeMs + arrival));
    const previous = this.heads[index - 1];
    const next = this.heads[index + 1];
    if (previous && Math.abs(eventMs - (previous.timeMs + arrival)) < distance) return false;
    if (next && Math.abs(eventMs - (next.timeMs + arrival)) < distance) return false;
    return true;
  }
}
