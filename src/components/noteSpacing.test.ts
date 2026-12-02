import { beforeAll, describe, expect, it, vi } from 'vitest';
import { AUTO_MODES, ZOOM_AUTO, type AutoMode } from '../context/sessionSettings';
import { SONG_CATALOG } from '../content/songs';
import { EXERCISE_CATEGORIES, buildExerciseTab } from '../services/exercises';
import { loadSong } from '../services/songs';
import { getDemoSong } from '../services/demoSong';
import type { NoteEvent } from '../services/tabsApi';
import {
  LOOKAHEAD_MS,
  READABLE_GAP_MS,
  SHORT_NOTE_WIDTH_RATIO,
  AUTO_LIFT_CAP,
  MIN_AUTO_ZOOM,
  MIN_GAP_FRACTION,
  MIN_NOTE_SHRINK,
  MANUAL_SAFE_ZOOM,
  AUTO_MODE_PARAMS,
  DENSE_GAP_MS,
  RAMP_MS,
  SPARSE_GAP_MS,
  basePixelsPerMs,
  buildScaleMap,
  formatZoomLabel,
  minClearance,
  onsetGaps,
  readablePixelsPerMs,
  scaleForGap,
  trackPixelsPerMs,
  worstOverlap,
  type ScaleMetrics
} from './noteSpacing';
import { SHRINK_TOP, buildNoteGraphics, fitOfLevel, hitLineX, layoutLanes, lowestShrink, noteHeightFor } from './practiceLanes';
import { createBlockDraw, layoutBlockPx } from './noteStyles';
import { analyzeTechniques } from './techniques';
import { installPath2D } from './testCanvas';

beforeAll(installPath2D);
vi.setConfig({ testTimeout: 120000 });

const note = (timeMs: number, string: number, extra: Partial<NoteEvent> = {}): NoteEvent => ({
  id: `n-${timeMs}-${string}`,
  timeMs,
  durationMs: 100,
  string,
  fret: 3,
  midiNote: 60,
  freqHz: 261.6,
  noteName: 'C4',
  ...extra
});

// One note every `gapMs` on one string
const run = (gapMs: number, count = 32, string = 2, from = 0): NoteEvent[] => Array.from({ length: count }, (_, index) => note(from + index * gapMs, string));

// A laptop (1366 px canvas, line at 360 px, notes of 60 px), a QHD screen and a phone
const LAPTOP: ScaleMetrics = { noteWidthPx: 60, pixelsPerMs: basePixelsPerMs(1366, 360) };
const QHD: ScaleMetrics = { noteWidthPx: 72, pixelsPerMs: basePixelsPerMs(2560, 560) };

// What the game draws on a screen: the canvas is `width` x `height` (a share of the window), six strings, a note of
// the normal size or the size choice `size`; the metrics are what PracticeGame hands to buildScaleMap
const MIN_HEIGHT_PX = 1.9 * 16; // NOTE_READABLE_REM at the default root
const FONT_FLOOR_PX = 14; // FRET_FONT_FLOOR_REM at the default root
const screenMetrics = (width: number, height: number, size = 1): ScaleMetrics => {
  const [layout] = layoutLanes(height, [6]);
  const noteWidthPx = noteHeightFor(layout, size);
  return { noteWidthPx, pixelsPerMs: trackPixelsPerMs(width, hitLineX(width), noteWidthPx), minHeightPx: MIN_HEIGHT_PX, fontFloorPx: FONT_FLOOR_PX };
};
const windowMs = (width: number, metrics: ScaleMetrics): number => (width - hitLineX(width)) / metrics.pixelsPerMs;
// Phones (360 and 390 px wide, a canvas of about half the screen) and the screens the floor must leave alone
const PHONES: Array<[string, number, number]> = [['360x290', 360, 290], ['390x330', 390, 330]];
const BIG_SCREENS: Array<[string, number, number]> = [['1366x430', 1366, 430], ['1920x700', 1920, 700], ['2560x900', 2560, 900]];

// A slow ballad on one string with a fast solo on another from 12 s: 24 sixteenths 110 ms apart
const SOLO_FROM = 12_000;
const SOLO_GAP = 110;
const SOLO_END = SOLO_FROM + 24 * SOLO_GAP;
const ballad = (): NoteEvent[] => [...run(500, 60, 2), ...run(SOLO_GAP, 24, 3, SOLO_FROM)];

const samples = (from: number, to: number, step: number): number[] => {
  const times: number[] = [];
  for (let time = from; time <= to; time += step) times.push(time);
  return times;
};

// The steepest the scale may change: from one end of its range to the other in RAMP_MS

// The screens (canvas width x height, as the game lays them out) and the note sizes of the property test
const WIDTHS: Array<[number, number]> = [[360, 290], [390, 330], [768, 480], [1366, 430], [1920, 700], [2560, 900], [3840, 1300]];

// The tolerance of a sum of floats, in diameters
const CLEAR_EPSILON = 1e-6;

/**
 * The tightest gap between two neighbours of a string, in diameters, measured AS THE GAME DRAWS IT and not by the
 * spacing's own bookkeeping: the shapes come from buildNoteGraphics and the blocks from layoutBlockPx, the very
 * functions the canvas calls. Negative is overlap.
 */
const drawnClearance = (notes: NoteEvent[], map: ReturnType<typeof buildScaleMap>, metrics: ScaleMetrics): number => {
  const graphics = buildNoteGraphics(notes, metrics.noteWidthPx, 'classic', map.noteScale, 1, metrics.minHeightPx ?? 0, metrics.fontFloorPx ?? 14, true);
  const inBlock = new Set<number>();
  interface Rect { string: number; first: number; last: number; left: number; right: number }
  const rects: Rect[] = [];
  for (const block of analyzeTechniques(notes).blocks) {
    const members = block.indexes.map((index) => graphics[index]);
    const draw = createBlockDraw(members, block.links);
    const origin = map.xOf(members[0].note.timeMs);
    for (let index = 0; index < members.length; index++) draw.xs[index] = map.xOf(members[index].note.timeMs) - origin;
    const right = layoutBlockPx(draw.xs, members.length, draw.height, members[members.length - 1].tailPx, draw.px, draw.pitchPx);
    rects.push({ string: members[0].note.string, first: members[0].note.timeMs, last: members[members.length - 1].note.timeMs, left: origin + draw.px[0] - draw.height / 2, right: origin + right });
    for (const index of block.indexes) inBlock.add(index);
  }
  graphics.forEach((graphic, index) => {
    if (inBlock.has(index) || graphic.note.grace || graphic.note.tie) return;
    const x = map.xOf(graphic.note.timeMs);
    rects.push({ string: graphic.note.string, first: graphic.note.timeMs, last: graphic.note.timeMs, left: x + graphic.left, right: x + graphic.left + graphic.width });
  });
  const byString = new Map<number, Rect[]>();
  for (const rect of rects) (byString.get(rect.string) ?? byString.set(rect.string, []).get(rect.string)!).push(rect);
  let tightest = Infinity;
  for (const list of byString.values()) {
    list.sort((a, b) => a.first - b.first);
    for (let index = 1; index < list.length; index++) {
      if (list[index].first - list[index - 1].last < 25) continue; // closer than a flam: one attack, as the spacing counts it
      tightest = Math.min(tightest, (list[index].left - list[index - 1].right) / metrics.noteWidthPx);
    }
  }
  return tightest;
};

describe('basePixelsPerMs', () => {
  it('shows the same window of music on every screen', () => {
    for (const [width, lineX] of [[1366, 360], [2560, 360], [1280, 358], [390, 120]]) {
      expect((width - lineX) / basePixelsPerMs(width, lineX)).toBeCloseTo(LOOKAHEAD_MS, 5);
    }
  });

  it('survives a canvas that is not laid out yet', () => {
    expect(basePixelsPerMs(0, 0)).toBeGreaterThan(0);
    expect(basePixelsPerMs(100, 300)).toBeGreaterThan(0);
  });
});

describe('trackPixelsPerMs: a floor so that a note has its place on a narrow screen', () => {
  it('asks no more than the window of music where the screen is wide: a laptop, Full HD and QHD are drawn exactly as before', () => {
    for (const [label, width, height] of BIG_SCREENS) {
      for (const size of [0.8, 1]) {
        const metrics = screenMetrics(width, height, size);
        expect(metrics.pixelsPerMs, `${label} x${size}`).toBe(basePixelsPerMs(width, hitLineX(width)));
        expect(windowMs(width, metrics), `${label} x${size}`).toBeCloseTo(LOOKAHEAD_MS, 5);
      }
    }
    // Even the Large size (150%) leaves a laptop and a QHD screen alone
    for (const [, width, height] of [BIG_SCREENS[0], BIG_SCREENS[2]]) {
      expect(screenMetrics(width, height, 1.5).pixelsPerMs).toBe(basePixelsPerMs(width, hitLineX(width)));
    }
  });

  it('shows a shorter window of music on a phone, instead of notes on top of each other', () => {
    for (const [label, width, height] of PHONES) {
      const metrics = screenMetrics(width, height);
      const window = windowMs(width, metrics);
      expect(window, label).toBeLessThan(LOOKAHEAD_MS);
      expect(window, label).toBeGreaterThan(1000); // still a second or more ahead
      expect(metrics.pixelsPerMs, label).toBeGreaterThan(basePixelsPerMs(width, hitLineX(width)));
    }
  });

  it('gives a note of any size and screen the place of READABLE_GAP_MS of music', () => {
    for (const [label, width, height] of [...PHONES, ['768x480', 768, 480] as [string, number, number], ...BIG_SCREENS]) {
      for (const size of [0.8, 1, 1.25, 1.5]) {
        const metrics = screenMetrics(width, height, size);
        expect(READABLE_GAP_MS * metrics.pixelsPerMs, `${label} x${size}`).toBeGreaterThanOrEqual(SHORT_NOTE_WIDTH_RATIO * metrics.noteWidthPx - 1e-9);
      }
    }
  });

  it('asks for more as the note grows and never less than the window of music', () => {
    let last = 0;
    for (const width of [0.5, 20, 40, 60, 90]) {
      const value = trackPixelsPerMs(390, 110, width);
      expect(value).toBeGreaterThanOrEqual(last);
      expect(value).toBeGreaterThanOrEqual(basePixelsPerMs(390, 110));
      last = value;
    }
  });

  it('is the window of music when the note size is not known yet, and survives a canvas that is not laid out', () => {
    expect(readablePixelsPerMs(0)).toBe(0);
    expect(trackPixelsPerMs(1366, 360, 0)).toBe(basePixelsPerMs(1366, 360));
    expect(trackPixelsPerMs(0, 0, 0)).toBeGreaterThan(0);
  });

  it('is only a conversion to pixels: the slow part of a song has the same scale on a laptop and a QHD screen', () => {
    const notes = ballad();
    const laptop = buildScaleMap([notes], ZOOM_AUTO, screenMetrics(1366, 430));
    const qhd = buildScaleMap([notes], ZOOM_AUTO, screenMetrics(2560, 900));
    for (const time of samples(0, SOLO_FROM - 6000, 250)) expect(laptop.factorAt(time)).toBeCloseTo(qhd.factorAt(time), 9);
  });

  it('only ever raises the scale on a narrow screen, where the notes would otherwise touch', () => {
    const notes = ballad();
    const phone = buildScaleMap([notes], ZOOM_AUTO, screenMetrics(360, 290));
    const laptop = buildScaleMap([notes], ZOOM_AUTO, screenMetrics(1366, 430));
    for (const time of samples(0, SOLO_END + 2000, 250)) expect(phone.factorAt(time)).toBeGreaterThanOrEqual(laptop.factorAt(time) - 1e-9);
  });
});

describe('scaleForGap: the scale a typical gap asks for', () => {
  it('is 1 across the dead zone in every mode, so an even piece is the plain track', () => {
    for (const mode of AUTO_MODES) for (const gap of [DENSE_GAP_MS, 300, 500, 833, SPARSE_GAP_MS]) expect(scaleForGap(gap, mode)).toBe(1);
  });

  it('falls as the notes come faster in calm and balanced, down to the floor and no further', () => {
    for (const mode of ['calm', 'balanced'] as const) {
      const values = [230, 180, 130, 100, 60, 30].map((gap) => scaleForGap(gap, mode));
      for (let index = 1; index < values.length; index++) expect(values[index]).toBeLessThanOrEqual(values[index - 1]);
      expect(values[0]).toBeLessThan(1);
      expect(scaleForGap(10, mode)).toBe(MIN_AUTO_ZOOM);
    }
  });

  it('never rises above 1 in calm and balanced, however slow the notes are', () => {
    for (const mode of ['calm', 'balanced'] as const) for (const gap of [950, 1600, 5000, 60_000, 1e9]) expect(scaleForGap(gap, mode)).toBe(1);
  });

  it('keeps the old behavior in the larger mode: busy stretches are not squeezed, slow ones fall toward 0,5', () => {
    expect(scaleForGap(100, 'larger')).toBe(1);
    const values = [950, 1200, 1600, 2400, 5000, 60_000].map((gap) => scaleForGap(gap, 'larger'));
    for (let index = 1; index < values.length; index++) expect(values[index]).toBeLessThanOrEqual(values[index - 1]);
    expect(scaleForGap(1e9, 'larger')).toBe(0.5);
  });

  it('is calm by default, and its range sits at or under 1 with a low ceiling for what cannot be kept apart', () => {
    expect(scaleForGap(100)).toBe(scaleForGap(100, 'calm'));
    expect(MIN_AUTO_ZOOM).toBe(0.4);
    expect(AUTO_LIFT_CAP).toBeLessThanOrEqual(1.5);
    expect(AUTO_MODE_PARAMS.calm.hardCap).toBe(AUTO_LIFT_CAP);
    expect(AUTO_MODE_PARAMS.larger.comfortCap).toBe(AUTO_LIFT_CAP);
  });

  it('is continuous where the dead zone ends, so nothing jumps', () => {
    expect(Math.abs(scaleForGap(DENSE_GAP_MS - 0.001) - 1)).toBeLessThan(0.001);
    expect(Math.abs(scaleForGap(SPARSE_GAP_MS + 0.001, 'larger') - 1)).toBeLessThan(0.001);
  });

  it('is 1 for a gap that is not a number', () => {
    for (const gap of [0, -5, NaN]) expect(scaleForGap(gap)).toBe(1);
  });
});

describe('onsetGaps', () => {
  it('is empty with fewer than two attacks', () => {
    expect(onsetGaps([[]])).toEqual([]);
    expect(onsetGaps([[note(0, 1)]])).toEqual([]);
  });

  it('counts a chord as one attack', () => {
    expect(onsetGaps([[note(0, 1), note(0, 2), note(0, 3), note(400, 1), note(400, 2)]])).toEqual([{ startMs: 0, gapMs: 400 }]);
  });

  it('counts every string: the busyness of the song is how often a note comes, whichever string', () => {
    expect(onsetGaps([[note(0, 1), note(125, 2), note(250, 1)]]).map((gap) => gap.gapMs)).toEqual([125, 125]);
  });

  it('leaves out grace notes, tie continuations and flams, which are not a rhythm', () => {
    const gaps = onsetGaps([[note(0, 1), note(10, 1, { grace: true }), note(20, 1, { tie: true }), note(300, 1), note(310, 2)]]);
    expect(gaps.map((gap) => gap.gapMs)).toEqual([300]);
  });

  it('pools every lane', () => {
    expect(onsetGaps([run(400, 3), run(400, 3, 1, 200)]).map((gap) => gap.gapMs)).toEqual([200, 200, 200, 200, 200]);
  });
});

describe('a song with an even, medium pace', () => {
  const even = run(500, 40);

  it('has a constant scale: the track position is the base scale times the time', () => {
    const map = buildScaleMap([even], ZOOM_AUTO, LAPTOP);
    expect(map.regions).toEqual([]);
    for (const time of [-5000, -1, 0, 1, 777, 12_345, 99_999]) {
      expect(map.xOf(time)).toBeCloseTo(LAPTOP.pixelsPerMs * time, 6);
      expect(map.factorAt(time)).toBe(1);
    }
    expect(even.every((each) => map.shrinkOf(each) === 1)).toBe(true);
  });

  it('is exactly what a fixed zoom of 1 draws', () => {
    const auto = buildScaleMap([even], ZOOM_AUTO, LAPTOP);
    const fixed = buildScaleMap([even], 1, LAPTOP);
    for (const time of samples(-5000, 30_000, 250)) expect(auto.xOf(time)).toBeCloseTo(fixed.xOf(time), 6);
  });

  it('has nothing to fit with a handful of notes', () => {
    const map = buildScaleMap([[note(0, 1), note(100, 2), note(200, 3)]], ZOOM_AUTO, LAPTOP);
    expect(map.regions).toEqual([]);
    expect(map.xOf(1000)).toBeCloseTo(LAPTOP.pixelsPerMs * 1000, 6);
  });
});

const LARGER: ScaleMetrics = { ...LAPTOP, autoMode: 'larger' };
const BALANCED: ScaleMetrics = { ...LAPTOP, autoMode: 'balanced' };

describe('a slow song', () => {
  it('stays at 1 in calm and balanced: the scroll is never faster than the plain track', () => {
    for (const metrics of [LAPTOP, BALANCED]) {
      const map = buildScaleMap([run(4000, 24)], ZOOM_AUTO, metrics);
      for (const time of samples(0, 80_000, 250)) expect(map.factorAt(time)).toBe(1);
    }
  });

  it('packs the notes to the floor in the larger mode, so a long note does not run across the screen', () => {
    const map = buildScaleMap([run(4000, 24)], ZOOM_AUTO, LARGER);
    for (const time of samples(12_000, 80_000, 250)) expect(map.factorAt(time)).toBeCloseTo(0.5, 6);
    expect(map.regions.length).toBe(1);
  });

  it('draws a held note shorter than the plain track in the larger mode', () => {
    const held = [...run(2400, 12), note(30_000, 2, { durationMs: 4000 }), note(36_000, 2)];
    const map = buildScaleMap([held], ZOOM_AUTO, LARGER);
    const plain = buildScaleMap([held], 1, LAPTOP);
    expect(map.noteScale.spanPx(30_000, 4000)).toBeLessThan(plain.noteScale.spanPx(30_000, 4000));
  });
});

describe('a busy song', () => {
  const busy = run(110, 80);

  it('calm (the default): the scale stays under the low ceiling and the notes stay readable', () => {
    const map = buildScaleMap([busy], ZOOM_AUTO, LAPTOP);
    const floor = lowestShrink(LAPTOP.noteWidthPx, LAPTOP.minHeightPx ?? 0);
    for (const time of samples(2000, 7000, 100)) {
      expect(map.factorAt(time)).toBeGreaterThanOrEqual(MIN_AUTO_ZOOM - 1e-9);
      expect(map.factorAt(time)).toBeLessThanOrEqual(AUTO_LIFT_CAP + 1e-9);
    }
    for (const each of busy) expect(map.shrinkOf(each)).toBeGreaterThanOrEqual(Math.max(MIN_NOTE_SHRINK, floor) - 1e-9);
    expect(map.stats.maxFactor).toBeLessThanOrEqual(AUTO_LIFT_CAP + 1e-9);
  });

  it('calm scrolls no faster than balanced, and balanced no faster than larger', () => {
    const speed = (metrics: ScaleMetrics) => {
      const map = buildScaleMap([busy], ZOOM_AUTO, metrics);
      return map.xOf(6000) - map.xOf(5000);
    };
    expect(speed(LAPTOP)).toBeLessThanOrEqual(speed(BALANCED) + 1e-9);
    expect(speed(BALANCED)).toBeLessThan(speed(LARGER));
  });

  it('balanced keeps the notes at least as big as calm, and larger at least as big as balanced, never lifting past the cap', () => {
    const calm = buildScaleMap([busy], ZOOM_AUTO, LAPTOP);
    const balanced = buildScaleMap([busy], ZOOM_AUTO, BALANCED);
    const larger = buildScaleMap([busy], ZOOM_AUTO, LARGER);
    const smallest = (map: ReturnType<typeof buildScaleMap>) => Math.min(...busy.map((each) => map.shrinkOf(each)));
    expect(smallest(balanced)).toBeGreaterThanOrEqual(smallest(calm) - 1e-9);
    expect(smallest(larger)).toBeGreaterThanOrEqual(smallest(balanced) - 1e-9);
    const highest = Math.max(...samples(2000, 7000, 100).map((time) => larger.factorAt(time)));
    expect(highest).toBeGreaterThan(1);
    expect(highest).toBeLessThanOrEqual(AUTO_LIFT_CAP + 1e-9);
  });

  it('keeps the air between the notes whatever the pace when the lift is not capped (the cap is the only reason they touch at 1,25x)', () => {
    for (const base of [LAPTOP, QHD, screenMetrics(360, 290), screenMetrics(390, 330)]) {
      const metrics: ScaleMetrics = { ...base, liftCap: 8 };
      const map = buildScaleMap([busy], ZOOM_AUTO, metrics);
      expect(minClearance(busy, map, metrics)).toBeGreaterThanOrEqual(MIN_GAP_FRACTION - CLEAR_EPSILON);
      expect(drawnClearance(busy, map, metrics)).toBeGreaterThanOrEqual(MIN_GAP_FRACTION - CLEAR_EPSILON);
      expect(worstOverlap(busy, map, metrics)).toBe(0);
    }
  });

  it('gives up room in order: shrinks, then narrows, and lifts the scale only where that is not enough', () => {
    // A fast run on a phone: the circles shrink to the floor, narrow to glyphs, and the scale rises a little
    const metrics = screenMetrics(360, 290);
    const map = buildScaleMap([run(60, 60)], ZOOM_AUTO, metrics);
    expect(map.stats.compact).toBeGreaterThan(0);
    expect(map.stats.lifted).toBeGreaterThan(0);
    const lone = buildScaleMap([run(60, 60)], ZOOM_AUTO, screenMetrics(3840, 1300));
    expect(lone.stats.lifted).toBeLessThanOrEqual(map.stats.lifted); // a bigger screen never needs more
    expect(map.stats.maxFactor).toBeLessThanOrEqual(AUTO_LIFT_CAP);
  });

  it('keeps a pill and only shortens its tail while that is enough', () => {
    // Quarter notes held for the whole beat: the tail is the whole beat, which would run into the next note
    const held = Array.from({ length: 16 }, (_, index) => note(index * 500, 2, { durationMs: 500, fret: 7 }));
    const metrics = screenMetrics(1366, 430);
    const map = buildScaleMap([held], ZOOM_AUTO, metrics);
    expect(map.stats.trimmed).toBeGreaterThan(0);
    const graphics = buildNoteGraphics(held, metrics.noteWidthPx, 'classic', map.noteScale, 1, metrics.minHeightPx, metrics.fontFloorPx, true);
    expect(graphics.every((graphic) => !graphic.reduced)).toBe(true); // still pills
    const natural = buildNoteGraphics(held, metrics.noteWidthPx, 'classic', 1, 1, metrics.minHeightPx, metrics.fontFloorPx, true);
    expect(graphics[3].tailPx).toBeLessThan(natural[3].tailPx * 4);
    expect(drawnClearance(held, map, metrics)).toBeGreaterThanOrEqual(MIN_GAP_FRACTION - CLEAR_EPSILON);
  });
});

describe('a slow ballad with one fast solo', () => {
  const notes = ballad();
  // Small notes (the solo's gaps are wider than their glyphs), so calm can fall under 1 instead of lifting for them
  const SMALL: ScaleMetrics = { noteWidthPx: 24, pixelsPerMs: basePixelsPerMs(1366, 360), minHeightPx: 0, fontFloorPx: 14 };
  const map = buildScaleMap([notes], ZOOM_AUTO, SMALL);
  const larger = buildScaleMap([notes], ZOOM_AUTO, LARGER);

  it('calm: is 1 well before and well after the solo, and under 1 inside it', () => {
    expect(map.factorAt(2000)).toBe(1);
    expect(map.factorAt(SOLO_FROM - RAMP_MS - 2500)).toBe(1);
    expect(map.factorAt(SOLO_FROM + 1500)).toBeLessThan(1);
    expect(map.factorAt(SOLO_FROM + 1500)).toBeGreaterThanOrEqual(MIN_AUTO_ZOOM);
    expect(map.factorAt(SOLO_END + RAMP_MS * 2 + 2500)).toBe(1);
  });

  it('calm: starts to fall before the solo reaches the line and never changes faster than the ramp allows', () => {
    const slope = (1.5 - MIN_AUTO_ZOOM) / RAMP_MS;
    const before = samples(SOLO_FROM - 4000, SOLO_FROM + 1500, 50).map((time) => map.factorAt(time));
    expect(map.factorAt(SOLO_FROM - 600)).toBeLessThan(1);
    for (let index = 1; index < before.length; index++) expect(Math.abs(before[index] - before[index - 1])).toBeLessThanOrEqual(slope * 50 + 1e-9);
    const after = samples(SOLO_END - 500, SOLO_END + 9000, 50).map((time) => map.factorAt(time));
    for (let index = 1; index < after.length; index++) expect(Math.abs(after[index] - after[index - 1])).toBeLessThanOrEqual(slope * 50 + 1e-9);
    expect(after[after.length - 1]).toBe(1);
  });

  it('calm: has a section for the solo and none for the ballad, and the ballad notes are untouched', () => {
    expect(map.regions.length).toBe(1);
    expect(map.regions[0].factor).toBeLessThan(1);
    expect(notes.slice(0, 60).every((each) => map.shrinkOf(each) === 1)).toBe(true);
  });

  it('larger: the solo rises above 1 and its notes stay readable', () => {
    expect(larger.factorAt(SOLO_FROM + 1500)).toBeGreaterThan(1);
    expect(larger.factorAt(SOLO_FROM + 1500)).toBeLessThanOrEqual(AUTO_LIFT_CAP + 1e-9);
    expect(notes.slice(60).every((each) => larger.shrinkOf(each) >= MIN_NOTE_SHRINK - 1e-9)).toBe(true);
  });
});

describe('the scale is a clean curve', () => {
  const notes = [...run(1600, 8), ...ballad().map((each) => note(each.timeMs + 14_000, each.string)), ...run(2400, 10, 4, 40_000)];

  it('has a track position that always moves forward and whose speed stays inside the range of the scale', () => {
    const map = buildScaleMap([notes], ZOOM_AUTO, LAPTOP);
    let last = map.xOf(-3000);
    for (const time of samples(-2950, 60_000, 50)) {
      const x = map.xOf(time);
      const speed = (x - last) / 50 / LAPTOP.pixelsPerMs; // the scale, as the track moves
      expect(speed).toBeGreaterThan(MIN_AUTO_ZOOM - 1e-6);
      expect(speed).toBeLessThan(AUTO_LIFT_CAP + 1e-6);
      last = x;
    }
  });

  it('starts from the song alone: a screen only ever adds a lift, never takes from the scale of the song', () => {
    const song = buildScaleMap([notes], ZOOM_AUTO, { noteWidthPx: 1, pixelsPerMs: 0.25 }); // notes too small to touch: the song's own curve
    for (const metrics of [LAPTOP, QHD, screenMetrics(360, 290), screenMetrics(1920, 700)]) {
      const map = buildScaleMap([notes], ZOOM_AUTO, metrics);
      for (const time of samples(0, 60_000, 250)) {
        expect(map.factorAt(time)).toBeGreaterThanOrEqual(song.factorAt(time) - 1e-9);
        if (map.stats.lifted === 0) expect(map.factorAt(time)).toBeCloseTo(song.factorAt(time), 9);
      }
    }
  });

  it('never touches the notes or their times: the clock, the judging and the ranking run in real time', () => {
    const before = JSON.stringify(notes);
    buildScaleMap([notes], ZOOM_AUTO, LAPTOP);
    buildScaleMap([notes], 1.25, LAPTOP);
    expect(JSON.stringify(notes)).toBe(before);
  });

  it('keeps the lead-in linear: before the first knot the scale is the one at the start', () => {
    const map = buildScaleMap([busyThenSlow()], ZOOM_AUTO, LAPTOP);
    expect(map.xOf(-4000)).toBeCloseTo(map.xOf(0) - 4000 * map.factorAt(0) * LAPTOP.pixelsPerMs, 6);
  });
});

function busyThenSlow(): NoteEvent[] {
  return [...run(110, 40), ...run(2400, 8, 2, 8000)];
}

describe('a fixed zoom', () => {
  it('is that scale all through, and only the notes that still do not fit shrink', () => {
    const notes = run(110, 40);
    const map = buildScaleMap([notes], 1.25, LAPTOP);
    expect(map.auto).toBe(false);
    expect(map.regions).toEqual([]);
    for (const time of [0, 777, 5000]) {
      expect(map.factorAt(time)).toBe(1.25);
      expect(map.xOf(time)).toBeCloseTo(1.25 * LAPTOP.pixelsPerMs * time, 6);
    }
    expect(notes.some((each) => map.shrinkOf(each) < 1)).toBe(true);
  });
});

describe('notes joined by a technique', () => {
  // Eighths a little faster than the dead zone: they shrink, and a link needs no air between its notes
  const chain = [5, 7, 8, 7, 5, 7, 8].map((fret, index) => note(index * 200, 3, { fret, durationMs: 200, hammerOnOrPullOff: index > 0 }));

  it('may touch: a hammer-on is one piece, so it shrinks less and does not count as overlap', () => {
    const touching = buildScaleMap([chain], ZOOM_AUTO, LAPTOP, true);
    const apart = buildScaleMap([chain], ZOOM_AUTO, LAPTOP, false);
    expect(chain.some((each) => touching.shrinkOf(each) > apart.shrinkOf(each))).toBe(true);
    expect(chain.every((each) => touching.shrinkOf(each) >= apart.shrinkOf(each))).toBe(true);
    expect(worstOverlap(chain, touching, LAPTOP, true)).toBe(0); // joined on purpose: nothing counts
  });

  it('leaves room for the wedge of a slide out beside its note', () => {
    const plain = [note(0, 2), note(400, 2)];
    const wedge = [note(0, 2, { slide: 'out' }), note(400, 2)];
    const withPlain = buildScaleMap([plain], 1, LAPTOP);
    const withWedge = buildScaleMap([wedge], 1, LAPTOP);
    expect(withWedge.shrinkOf(wedge[0])).toBeLessThan(withPlain.shrinkOf(plain[0]) + 1e-9);
  });
});

describe('formatZoomLabel', () => {
  it('says Auto in the dead zone and the scale where the song asks for another', () => {
    expect(formatZoomLabel(ZOOM_AUTO, 1)).toBe('Auto');
    expect(formatZoomLabel(ZOOM_AUTO, 1.02)).toBe('Auto');
    expect(formatZoomLabel(ZOOM_AUTO, 0.8)).toBe('Auto ×0,8');
    expect(formatZoomLabel(ZOOM_AUTO, 1.3)).toBe('Auto ×1,3');
    expect(formatZoomLabel(ZOOM_AUTO, 1.5)).toBe('Auto ×1,5');
  });

  it('shows a fixed zoom as it is', () => {
    expect(formatZoomLabel(1.25, 1)).toBe('1,25×');
  });
});

describe('with the notes drawn', () => {
  it('takes the shrink of each note from the map', () => {
    const notes = [...run(110, 6), note(9000, 2)];
    const map = buildScaleMap([notes], 1, LAPTOP);
    const graphics = buildNoteGraphics(notes, 60, 'classic', map.noteScale);
    expect(graphics[2].height).toBeLessThan(60);
    expect(graphics[2].height).toBeCloseTo(60 * map.shrinkOf(notes[2]), 5);
    expect(graphics[6].height).toBe(60); // a note with room all around keeps its size
  });

  it('draws a tail as long as the stretch of the track the note covers', () => {
    const long = [note(0, 2, { durationMs: 2000 })];
    const wide = buildScaleMap([long], 1.5, LAPTOP);
    const narrow = buildScaleMap([long], 1, LAPTOP);
    const [wideGraphic] = buildNoteGraphics(long, 46, 'classic', wide.noteScale);
    const [narrowGraphic] = buildNoteGraphics(long, 46, 'classic', narrow.noteScale);
    expect(wideGraphic.note).toBe(long[0]);
    expect(wide.noteScale.spanPx(0, 2000)).toBeCloseTo(1.5 * narrow.noteScale.spanPx(0, 2000), 6);
    expect(narrowGraphic.height).toBe(46);
  });
});

describe('the bundled catalog', () => {
  const tabs: Array<{ name: string; notes: NoteEvent[]; duration: number }> = [];

  beforeAll(async () => {
    const demo = getDemoSong();
    tabs.push({ name: 'demo', notes: demo.notes, duration: demo.totalDurationMs });
    for (const entry of SONG_CATALOG) {
      const song = (await loadSong(entry.info.code))!;
      for (const part of entry.info.parts) {
        const tab = song.buildTab(part.code);
        tabs.push({ name: `${entry.info.title} / ${part.name}`, notes: tab.notes, duration: tab.totalDurationMs });
      }
    }
    for (const category of EXERCISE_CATEGORIES) {
      for (const group of category.groups) {
        for (const item of group.exercises) {
          const patterns = category.patterns.length > 0 ? category.patterns : [undefined];
          const keys = item.keyed ? Array.from({ length: 12 }, (_, key) => key) : [0];
          for (const pattern of patterns) {
            for (const key of keys) {
              const tab = buildExerciseTab(item, key, pattern);
              tabs.push({ name: `${item.title} [${key}, ${pattern ?? '-'}]`, notes: tab.notes, duration: tab.totalDurationMs });
            }
          }
        }
      }
    }
  });

  // The same rhythm, techniques and fret widths draw the same: one of each is enough for the whole catalog
  const unique = (): Array<{ name: string; notes: NoteEvent[]; duration: number }> => {
    const seen = new Set<string>();
    return tabs.filter(({ notes }) => {
      const key = notes.map((each) => `${each.string}:${each.timeMs}:${each.durationMs}:${String(each.fret).length}:${each.slide ?? ''}:${each.hammerOnOrPullOff ? 1 : 0}:${each.bendSemitones ?? ''}:${each.harmonic ?? ''}:${each.tapping ? 1 : 0}:${each.palmMute ? 1 : 0}:${each.dead ? 1 : 0}`).join('|');
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  };

  // One pass over the catalog for every property below: the maps are the expensive part, so they are built once per
  // (screen, note size, zoom or Auto mode, piece) and every test reads what it needs from the record. All the narrow
  // screens (where the notes are tightest) take every piece and size; the wide ones take every 4th piece and two sizes,
  // since the spacing never acts there beyond what the narrow ones already show.
  interface Cell {
    label: string;
    width: number;
    size: number;
    zoom: number;
    autoMode?: AutoMode;
    name: string;
    maxFactor: number;
    aboveOneSamples: number;
    samples: number;
    belowFloor: number; // notes shrunk under the readable floor
    smallestKeeps: number; // the smallest share of its size any note keeps
    clearance: number; // the drawing's tightest gap, in diameters
    bookkeeping: number; // the spacing's own count of the same gap
    fitsWithMoreLift: boolean; // when it touches: it would not with the cap lifted (the exception is only about the cap)
  }
  const NARROW = 768;
  let cells: Cell[] | null = null;
  const matrix = (): Cell[] => {
    if (cells) return cells;
    const out: Cell[] = [];
    const pieces = unique();
    expect(pieces.length).toBeGreaterThan(500);
    const configs: Array<{ zoom: number; autoMode?: AutoMode }> = [...AUTO_MODES.map((autoMode) => ({ zoom: ZOOM_AUTO, autoMode })), { zoom: 0.5 }, { zoom: 1 }];
    for (const [width, height] of WIDTHS) {
      const narrow = width <= NARROW;
      for (const size of narrow ? [0.8, 1, 1.25, 1.5] : [1, 1.5]) {
        const base = screenMetrics(width, height, size);
        const floor = lowestShrink(base.noteWidthPx, base.minHeightPx ?? 0);
        for (const { zoom, autoMode } of configs) {
          const metrics: ScaleMetrics = { ...base, autoMode };
          pieces.forEach(({ name, notes, duration }, index) => {
            if (!narrow && index % 4 !== 0) return;
            const map = buildScaleMap([notes], zoom, metrics);
            const clearance = drawnClearance(notes, map, metrics);
            let belowFloor = 0;
            let smallestKeeps = Infinity;
            for (const each of notes) {
              if (map.shrinkOf(each) < floor - 1e-9) belowFloor++;
              smallestKeeps = Math.min(smallestKeeps, Math.max(map.shrinkOf(each), Math.min(base.noteWidthPx, base.minHeightPx ?? 0) / base.noteWidthPx));
            }
            let aboveOneSamples = 0;
            let count = 0;
            for (const time of samples(0, duration, 500)) {
              count++;
              if (map.factorAt(time) > 1 + 1e-9) aboveOneSamples++;
            }
            let fitsWithMoreLift = true;
            if (clearance < MIN_GAP_FRACTION - CLEAR_EPSILON) {
              const lifted = buildScaleMap([notes], zoom, { ...metrics, liftCap: 8 });
              fitsWithMoreLift = drawnClearance(notes, lifted, { ...metrics, liftCap: 8 }) >= MIN_GAP_FRACTION - CLEAR_EPSILON;
            }
            out.push({
              label: `${width}px x${size} zoom ${zoom} ${autoMode ?? ''} ${name}`, width, size, zoom, autoMode, name, maxFactor: map.stats.maxFactor, aboveOneSamples, samples: count,
              belowFloor, smallestKeeps, clearance, bookkeeping: minClearance(notes, map, metrics), fitsWithMoreLift
            });
          });
        }
      }
    }
    cells = out;
    return out;
  };

  /**
   * The only things the catalog cannot keep apart under AUTO_LIFT_CAP (1,25x; above it the track is hard to follow):
   * the technique blocks of "Semicolcheias ligadas" (hammer-ons and pull-offs, sixteenths) and the trills of "Trinado"
   * on a phone-sized screen (up to 768 px). They need up to ~1,95x and ~1,45x there; with the cap lifted they do not
   * touch (`fitsWithMoreLift`), so the cap is the only reason. Everything else stays clear in every Auto mode.
   */
  const EXCEPTION_NAME = /^(Semicolcheias ligadas|Trinado) \[/;
  const isException = (cell: Cell): boolean => EXCEPTION_NAME.test(cell.name) && cell.width <= NARROW && cell.fitsWithMoreLift;
  const TOUCH_DEPTH_LIMIT = -0.3; // the exceptions touch by less than a third of a diameter

  it('never lets two notes of a string overlap in any Auto mode, on any screen and any size of note, except the documented ones (property test)', () => {
    const offenders = matrix().filter((cell) => cell.autoMode && cell.clearance < MIN_GAP_FRACTION - CLEAR_EPSILON);
    expect(offenders.filter((cell) => !isException(cell)).map((cell) => cell.label).slice(0, 10)).toEqual([]);
    // The exceptions are rare and shallow, and none is on a wide screen
    expect(offenders.every((cell) => cell.clearance > TOUCH_DEPTH_LIMIT)).toBe(true);
    expect(offenders.length / matrix().filter((cell) => cell.autoMode).length).toBeLessThan(0.02);
  });

  it('never lets two notes overlap with a manual zoom from MANUAL_SAFE_ZOOM up (property test), except the documented ones', () => {
    expect(MANUAL_SAFE_ZOOM).toBe(0.5);
    const offenders = matrix().filter((cell) => !cell.autoMode && cell.clearance < MIN_GAP_FRACTION - CLEAR_EPSILON);
    expect(offenders.filter((cell) => !isException(cell)).map((cell) => cell.label).slice(0, 10)).toEqual([]);
  });

  it('survives the extreme manual zooms (0,1x and 0,25x): finite positions, every note still drawn, nothing lifted', () => {
    const pieces = unique().filter((_, index) => index % 7 === 0);
    for (const [width, height] of [WIDTHS[0], WIDTHS[3], WIDTHS[6]]) {
      const metrics = screenMetrics(width, height, 1);
      for (const zoom of [0.1, 0.15, 0.25, 0.35]) {
        for (const { name, notes, duration } of pieces) {
          const map = buildScaleMap([notes], zoom, metrics);
          expect(map.stats.lifted, `${name} ${zoom}`).toBe(0);
          expect(map.factorAt(duration / 2)).toBe(zoom);
          for (const time of samples(0, duration, 700)) expect(Number.isFinite(map.xOf(time)), name).toBe(true);
          const graphics = buildNoteGraphics(notes, metrics.noteWidthPx, 'classic', map.noteScale, 1, metrics.minHeightPx ?? 0, metrics.fontFloorPx ?? 14, true);
          for (const graphic of graphics) {
            expect(graphic.height, name).toBeGreaterThan(0);
            expect(Number.isFinite(graphic.width), name).toBe(true);
            // Never under the readable floor, even where the notes touch
            expect(graphic.height, name).toBeGreaterThanOrEqual(metrics.noteWidthPx * Math.max(MIN_NOTE_SHRINK, lowestShrink(metrics.noteWidthPx, metrics.minHeightPx ?? 0)) - 1e-6);
          }
        }
      }
    }
  });

  it('keeps every note of the catalog readable: never under the floor, whatever the mode or the zoom', () => {
    const cellsNow = matrix();
    expect(cellsNow.filter((cell) => cell.belowFloor > 0).map((cell) => cell.label).slice(0, 5)).toEqual([]);
    expect(Math.min(...cellsNow.map((cell) => cell.smallestKeeps))).toBeGreaterThanOrEqual(MIN_NOTE_SHRINK - 1e-9);
  });

  it('agrees with its own bookkeeping, so a test of the map is a test of the drawing', () => {
    const checked = matrix().filter((cell) => !isException(cell));
    expect(checked.length).toBeGreaterThan(1000);
    expect(checked.filter((cell) => cell.bookkeeping < MIN_GAP_FRACTION - CLEAR_EPSILON).map((cell) => cell.label).slice(0, 5)).toEqual([]);
  });

  it('keeps the scroll calm on the whole catalog: no mode or zoom lifts the scale above AUTO_LIFT_CAP, and calm spends no time above 1x on a laptop or a wider screen', () => {
    const cellsNow = matrix();
    expect(cellsNow.filter((cell) => cell.maxFactor > Math.max(AUTO_LIFT_CAP, cell.zoom) + 1e-9).map((cell) => cell.label).slice(0, 5)).toEqual([]);
    const calm = cellsNow.filter((cell) => cell.autoMode === 'calm' && cell.width >= 1366 && cell.size <= 1);
    const above = calm.reduce((sum, cell) => sum + cell.aboveOneSamples, 0);
    const total = calm.reduce((sum, cell) => sum + cell.samples, 0);
    expect(above / total).toBeLessThan(0.001);
  });

  it('keeps the even, slow pieces at scale 1 all through, with every note as the tab asks, on a laptop, Full HD or QHD', () => {
    const slow = ['Ode à Alegria / Melodia', 'Greensleeves / Melodia', 'Minueto em Sol / Melodia', 'demo'];
    for (const [, width, height] of BIG_SCREENS) {
      const metrics = screenMetrics(width, height);
      for (const name of slow) {
        const tab = tabs.find((entry) => entry.name === name);
        expect(tab, name).toBeDefined();
        const map = buildScaleMap([tab!.notes], ZOOM_AUTO, metrics);
        expect(map.regions, name).toEqual([]);
        expect(map.xOf(5000), name).toBeCloseTo(metrics.pixelsPerMs * 5000, 6);
        expect(drawnClearance(tab!.notes, map, metrics), name).toBeGreaterThanOrEqual(MIN_GAP_FRACTION - CLEAR_EPSILON);
      }
    }
  });

  it('keeps the welcome exercise and the slow pieces clear on a phone, also with the zoom fixed at 0.75', () => {
    const names = ['demo', 'Ode à Alegria / Melodia', 'Greensleeves / Melodia', 'Minueto em Sol / Melodia'];
    for (const [label, width, height] of PHONES) {
      const metrics = screenMetrics(width, height);
      for (const name of names) {
        const tab = tabs.find((entry) => entry.name === name);
        expect(tab, name).toBeDefined();
        for (const zoom of [ZOOM_AUTO, 1, 0.75]) {
          const map = buildScaleMap([tab!.notes], zoom, metrics);
          expect(drawnClearance(tab!.notes, map, metrics), `${label} ${name} zoom ${zoom}`).toBeGreaterThanOrEqual(MIN_GAP_FRACTION - CLEAR_EPSILON);
        }
      }
    }
  });

  it('keeps the last note of a lap clear of the first of the next in training mode, with the lap length passed', () => {
    const metrics = screenMetrics(360, 290);
    const lap = [note(0, 2), note(120, 2), note(240, 2), note(360, 2), note(480, 2)];
    const duration = 560; // the next lap's first note comes 80 ms after the last one
    const looped = buildScaleMap([lap], ZOOM_AUTO, { ...metrics, loopMs: duration });
    const plain = buildScaleMap([lap], ZOOM_AUTO, metrics);
    // The pair across the lap gives up room (or lifts the scale) that the song alone would not ask for
    const room = (map: ReturnType<typeof buildScaleMap>) => map.levelOf(lap[0]) + map.levelOf(lap[4]) - map.factorAt(500) * 0.001;
    expect(room(looped)).toBeLessThanOrEqual(room(plain));
    expect(looped.levelOf(lap[4]) < 1 || looped.stats.lifted > plain.stats.lifted).toBe(true);
  });

  it('with a stretch, only the notes inside it meet across the lap turn, and the notes outside do not matter', () => {
    const metrics = screenMetrics(360, 290);
    // Wide spacing on the whole song (500 ms), but the stretch 4000 to 5000 ms is packed: its ends meet across the turn
    const outside = run(500, 8, 2, 0);
    const stretch = [note(4000, 2), note(4120, 2), note(4240, 2), note(4360, 2), note(4480, 2)];
    const lanes = [[...outside, ...stretch]];
    const whole = buildScaleMap(lanes, ZOOM_AUTO, { ...metrics, loopMs: 5000 });
    const looped = buildScaleMap(lanes, ZOOM_AUTO, { ...metrics, loopMs: 560, loopStartMs: 4000 });
    // The stretch's last note gives up room for the first of the next lap (80 ms away), the whole-song lap does not ask that
    expect(looped.levelOf(stretch[4]) < 1 || looped.stats.lifted > 0).toBe(true);
    expect(whole.levelOf(stretch[4]) >= looped.levelOf(stretch[4])).toBe(true);
    // Without the start, the pieces of the whole song are paired as before (the pair of the first and last notes of the song)
    const unchanged = buildScaleMap(lanes, ZOOM_AUTO, { ...metrics, loopMs: 5000 });
    expect(unchanged.stats).toEqual(whole.stats);
  });

  it('is a ladder where every rung takes no more room than the one above it, so a pair can be solved by bisection', () => {
    for (const lowest of [0.4, 0.55, 0.8]) {
      let last = Infinity;
      for (let step = 1000; step >= 0; step--) {
        const fit = fitOfLevel(step / 1000, lowest);
        // tail, then height, then width: each of them only ever falls, and the tail of a pill is gone before the circle shrinks
        const room = (fit.reduced ? 0 : 1) * 1000 + fit.shrink * 100 * (1 - fit.compact * 0.5) + fit.tail * 10;
        expect(room).toBeLessThanOrEqual(last + 1e-9);
        last = room;
      }
    }
    expect(fitOfLevel(SHRINK_TOP, 0.4).reduced).toBe(false);
    expect(fitOfLevel(SHRINK_TOP - 1e-6, 0.4).reduced).toBe(true);
  });

  it('has a section in very few pieces', () => {
    const withSections = tabs.filter(({ notes }) => buildScaleMap([notes], ZOOM_AUTO, LAPTOP).regions.length > 0);
    expect(withSections.length / tabs.length).toBeLessThan(0.15);
  });
});
