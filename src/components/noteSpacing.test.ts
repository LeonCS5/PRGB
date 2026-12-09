import { beforeAll, describe, expect, it, vi } from 'vitest';
import { ZOOM_AUTO, ZOOM_OPTIONS } from '../context/sessionSettings';
import { SONG_CATALOG } from '../content/songs';
import { EXERCISE_CATEGORIES, buildExerciseTab } from '../services/exercises';
import { loadSong } from '../services/songs';
import { getDemoSong } from '../services/demoSong';
import type { NoteEvent } from '../services/tabsApi';
import {
  AUTO_MIN_ZOOM,
  AUTO_ZOOM,
  HOLD_MS,
  autoScaleOf,
  SPEED_UP_MS,
  numberItems,
  scaleCurve,
  LOOKAHEAD_MS,
  PHONE_LAND_MIN_PIXELS_PER_MS,
  MIN_GAP_FRACTION,
  MIN_NOTE_SHRINK,
  basePixelsPerMs,
  buildScaleMap,
  formatZoomLabel,
  minClearance,
  worstOverlap,
  type ScaleMetrics
} from './noteSpacing';
import { SHRINK_TOP, buildNoteGraphics, fitOfLevel, hitLineX, layoutLanes, lowestShrink, noteHeightFor } from './practiceLanes';
import { createBlockDraw, layoutBlockPx } from './noteStyles';
import { boxesTouch, numberBox, type NumberBox } from './numberLayout';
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

// A laptop (1366 px canvas, line at 360 px, notes of 60 px)
const LAPTOP: ScaleMetrics = { noteWidthPx: 60, pixelsPerMs: basePixelsPerMs(1366, 360) };

// What the game draws on a screen: the canvas is `width` x `height` (a share of the window), six strings, a note of
// the normal size or the size choice `size`; the metrics are what PracticeGame hands to buildScaleMap
const MIN_HEIGHT_PX = 1.9 * 16; // NOTE_READABLE_REM at the default root
const FONT_FLOOR_PX = 14; // FRET_FONT_FLOOR_REM at the default root
const screenMetrics = (width: number, height: number, size = 1): ScaleMetrics => {
  const [layout] = layoutLanes(height, [6]);
  return { noteWidthPx: noteHeightFor(layout, size), pixelsPerMs: basePixelsPerMs(width, hitLineX(width)), minHeightPx: MIN_HEIGHT_PX, fontFloorPx: FONT_FLOOR_PX, stringSpacingPx: layout.stringSpacing };
};

// The screens (canvas width x height, as the game lays them out) and the note sizes of the property tests
const WIDTHS: Array<[number, number]> = [[360, 290], [390, 330], [768, 480], [1366, 430], [1920, 700], [2560, 900], [3840, 1300]];
const SIZES = [0.8, 1, 1.25, 1.5];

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

/** How many pairs of fret numbers cover each other, from the same boxes the drawing uses (grace ornaments aside). */
const coveredNumbers = (notes: NoteEvent[], map: ReturnType<typeof buildScaleMap>): number => {
  const style = map.numberStyle!;
  const sorted = numberItems(notes);
  const boxes: NumberBox[] = [];
  sorted.notes.forEach((each, index) => {
    if (!sorted.items[index].optional) boxes.push(numberBox(sorted.items[index], map.numberOf(each)!, map.xOf(each.timeMs), style));
  });
  boxes.sort((a, b) => a.left - b.left);
  let covered = 0;
  for (let index = 0; index < boxes.length; index++) {
    for (let other = index + 1; other < boxes.length && boxes[other].left <= boxes[index].right + 1; other++) {
      if (boxesTouch(boxes[index], boxes[other])) covered++;
    }
  }
  return covered;
};

// A fast part followed by a long slow one: sixteenths at 100 ms, then quarters
const fastThenSlow = (): NoteEvent[] => [...run(500, 16, 2, 0), ...run(100, 60, 3, 8000), ...run(500, 60, 2, 14_000)];

describe('the Auto scale along a song', () => {
  const curve = scaleCurve([fastThenSlow()]);
  const at = (time: number) => curve.factors[Math.round(time / 100)];

  it('is never above 0,5x and never under its floor', () => {
    expect(AUTO_ZOOM).toBe(0.5);
    expect(AUTO_MIN_ZOOM).toBe(0.35);
    for (const factor of curve.factors) {
      expect(factor).toBeLessThanOrEqual(AUTO_ZOOM + 1e-9);
      expect(factor).toBeGreaterThanOrEqual(AUTO_MIN_ZOOM - 1e-9);
    }
  });

  it('slows down before the fast part reaches the line, and comes back up very slowly', () => {
    expect(at(3000)).toBe(AUTO_ZOOM);
    expect(at(7500)).toBeLessThan(AUTO_ZOOM);
    expect(at(11_000)).toBeLessThan(0.4);
    // After the fast part (ends at 14 s) the way back takes at least SPEED_UP_MS for the whole range
    const slope = (AUTO_ZOOM - AUTO_MIN_ZOOM) / SPEED_UP_MS;
    for (let index = 1; index < curve.factors.length; index++) expect(curve.factors[index] - curve.factors[index - 1]).toBeLessThanOrEqual(slope * 100 + 1e-9);
    expect(at(18_000)).toBeLessThan(AUTO_ZOOM - 0.03);
    expect(at(40_000)).toBeCloseTo(AUTO_ZOOM, 9);
  });

  it('does not speed up between two fast parts that are close', () => {
    const twice = [...run(100, 40, 3, 4000), ...run(500, 8, 2, 8400), ...run(100, 40, 3, 4000 + HOLD_MS), ...run(500, 20, 2, 20_000)];
    const held = scaleCurve([twice]);
    const during = held.factors.slice(Math.round(6000 / 100), Math.round(15_000 / 100));
    const lowest = Math.min(...during);
    expect(Math.max(...during) - lowest).toBeLessThan(0.02);
    expect(lowest).toBeLessThan(0.4);
  });

  it('is one scale for the whole song in the game: the lowest point of the curve, from the first note', () => {
    const map = buildScaleMap([fastThenSlow()], ZOOM_AUTO, { ...screenMetrics(1366, 430), stringSpacingPx: undefined });
    const lowest = Math.min(...curve.factors);
    expect(lowest).toBeLessThan(AUTO_ZOOM);
    expect(autoScaleOf([fastThenSlow()])).toBeCloseTo(lowest, 9);
    for (const time of [0, 3000, 9000, 14_000, 30_000, 60_000]) expect(map.factorAt(time)).toBeCloseTo(lowest, 9);
    // So a beat is as wide at the start as after the fast part
    expect(map.xOf(1000) - map.xOf(0)).toBeCloseTo(map.xOf(41_000) - map.xOf(40_000), 6);
  });

  it('stays at 0,5x for a song with no busy stretch', () => {
    expect(autoScaleOf([run(500, 40)])).toBe(AUTO_ZOOM);
  });

  it('is the manual zoom, exactly, when the player chooses one', () => {
    for (const zoom of ZOOM_OPTIONS.filter((value) => value !== ZOOM_AUTO)) {
      const map = buildScaleMap([run(41, 60)], zoom, screenMetrics(1366, 430));
      expect(map.factorAt(1234)).toBe(zoom);
      expect(map.floorFactor).toBe(0);
      expect(map.xOf(1000) - map.xOf(0)).toBeCloseTo(zoom * screenMetrics(1366, 430).pixelsPerMs * 1000, 6);
    }
  });

  it('keeps a floor only where the numbers would not fit, constant along the song', () => {
    const wide = buildScaleMap([fastThenSlow()], ZOOM_AUTO, screenMetrics(1366, 430));
    expect(wide.floorFactor).toBeLessThanOrEqual(AUTO_ZOOM); // nothing over the ceiling on a laptop
    const trill = run(60, 80);
    const phone = buildScaleMap([trill], ZOOM_AUTO, screenMetrics(360, 290));
    expect(phone.floorFactor).toBeGreaterThan(AUTO_ZOOM);
    for (const time of [0, 1000, 3000, 4500]) expect(phone.factorAt(time)).toBeCloseTo(phone.floorFactor, 9);
    expect(coveredNumbers(trill, phone)).toBe(0);
  });

  it('says the real value on the label', () => {
    expect(formatZoomLabel(ZOOM_AUTO)).toBe('Auto ×0,5');
    expect(formatZoomLabel(ZOOM_AUTO, 0.37)).toBe('Auto ×0,35');
    expect(formatZoomLabel(0.25)).toBe('0,25×');
  });

  it('never touches the notes or their times: the clock, the judging and the ranking run in real time', () => {
    const notes = fastThenSlow();
    const before = JSON.stringify(notes);
    buildScaleMap([notes], ZOOM_AUTO, screenMetrics(360, 290));
    expect(JSON.stringify(notes)).toBe(before);
  });
});

describe('the fret numbers', () => {
  it('stay full size on the string where there is room', () => {
    const even = run(900, 12);
    const map = buildScaleMap([even], ZOOM_AUTO, screenMetrics(1366, 430));
    expect(even.every((each) => map.numberOf(each)!.level === 0 && !map.numberOf(each)!.chip)).toBe(true);
  });

  it('become chips above and below the string where the notes are tight, and never cover each other', () => {
    const fast = run(100, 40, 3);
    const map = buildScaleMap([fast], ZOOM_AUTO, screenMetrics(1366, 430));
    const levels = new Set(fast.map((each) => map.numberOf(each)!.level));
    expect(levels.size).toBeGreaterThan(1);
    expect(coveredNumbers(fast, map)).toBe(0);
    expect(map.numberConflicts).toBe(0);
  });

  it('keep clear of the numbers of the neighbouring strings too', () => {
    const chords = Array.from({ length: 40 }, (_, index) => [1, 2, 3, 4].map((string) => note(index * 90, string, { fret: 12 }))).flat();
    for (const [width, height] of [WIDTHS[0], WIDTHS[3]]) {
      const map = buildScaleMap([chords], ZOOM_AUTO, screenMetrics(width, height, 1.5));
      expect(coveredNumbers(chords, map)).toBe(0);
    }
  });

  it('may cover each other under a manual zoom too small for them, which is the player\'s choice', () => {
    const map = buildScaleMap([run(100, 40)], 0.1, screenMetrics(1366, 430));
    expect(map.numberConflicts).toBeGreaterThan(0);
  });
});

describe('what a note gives up where there is no room', () => {
  it('keeps the notes of an even, medium piece as the tab asks', () => {
    const even = run(800, 24);
    const map = buildScaleMap([even], ZOOM_AUTO, LAPTOP);
    expect(even.every((each) => map.shrinkOf(each) === 1)).toBe(true);
    expect(map.stats.touching).toBe(0);
    expect(drawnClearance(even, map, LAPTOP)).toBeGreaterThanOrEqual(MIN_GAP_FRACTION - CLEAR_EPSILON);
  });

  it('keeps a pill and only shortens its tail while that is enough', () => {
    // Notes held for the whole beat: the tail would run into the next note
    const held = Array.from({ length: 16 }, (_, index) => note(index * 1000, 2, { durationMs: 1000, fret: 7 }));
    const metrics = screenMetrics(1366, 430);
    const map = buildScaleMap([held], ZOOM_AUTO, metrics);
    expect(map.stats.trimmed).toBeGreaterThan(0);
    const graphics = buildNoteGraphics(held, metrics.noteWidthPx, 'classic', map.noteScale, 1, metrics.minHeightPx, metrics.fontFloorPx, true);
    expect(graphics.every((graphic) => !graphic.reduced)).toBe(true); // still pills
    expect(drawnClearance(held, map, metrics)).toBeGreaterThanOrEqual(MIN_GAP_FRACTION - CLEAR_EPSILON);
  });

  it('shrinks to the floor and becomes a glyph, and then the bodies touch: the track does not speed up for them', () => {
    const fast = run(60, 60);
    const metrics: ScaleMetrics = { ...screenMetrics(1366, 430), stringSpacingPx: undefined };
    const map = buildScaleMap([fast], ZOOM_AUTO, metrics);
    expect(map.factorAt(0)).toBeLessThanOrEqual(AUTO_ZOOM);
    expect(map.stats.touching).toBeGreaterThan(0);
    const floor = lowestShrink(metrics.noteWidthPx, metrics.minHeightPx ?? 0);
    for (const each of fast) expect(map.shrinkOf(each)).toBeCloseTo(floor, 9);
    expect(worstOverlap(fast, map, metrics)).toBeGreaterThan(0);
    expect(minClearance(fast, map, metrics)).toBeLessThan(0);
  });

  it('lets the notes of a hammer-on touch: one piece, so it shrinks less and does not count as overlap', () => {
    const chain = [5, 7, 8, 7, 5, 7, 8].map((fret, index) => note(index * 200, 3, { fret, durationMs: 200, hammerOnOrPullOff: index > 0 }));
    const touching = buildScaleMap([chain], ZOOM_AUTO, LAPTOP, true);
    const apart = buildScaleMap([chain], ZOOM_AUTO, LAPTOP, false);
    expect(chain.every((each) => touching.shrinkOf(each) >= apart.shrinkOf(each))).toBe(true);
    expect(worstOverlap(chain, touching, LAPTOP, true)).toBe(0); // joined on purpose: nothing counts
  });

  it('leaves room for the wedge of a slide out beside its note', () => {
    const plain = [note(0, 2), note(800, 2)];
    const wedge = [note(0, 2, { slide: 'out' }), note(800, 2)];
    const withPlain = buildScaleMap([plain], 1, LAPTOP);
    const withWedge = buildScaleMap([wedge], 1, LAPTOP);
    expect(withWedge.levelOf(wedge[0])).toBeLessThanOrEqual(withPlain.levelOf(plain[0]));
  });

  it('takes the shrink of each note from the map, and draws a tail as long as the stretch of track the note covers', () => {
    const notes = [...run(110, 6), note(9000, 2)];
    const map = buildScaleMap([notes], 1, LAPTOP);
    const graphics = buildNoteGraphics(notes, 60, 'classic', map.noteScale);
    expect(graphics[2].height).toBeLessThan(60);
    expect(graphics[2].height).toBeCloseTo(60 * map.shrinkOf(notes[2]), 5);
    expect(graphics[6].height).toBe(60); // a note with room all around keeps its size
    expect(buildScaleMap([notes], 0.5, LAPTOP).noteScale.spanPx(0, 2000)).toBeCloseTo(0.5 * map.noteScale.spanPx(0, 2000), 6);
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

  it('property: no fret number covers another, on any screen or note size; Auto is never above 0,5x except for the numbers floor; nothing breaks', () => {
    const pieces = unique();
    expect(pieces.length).toBeGreaterThan(500);
    const offenders: string[] = [];
    const floored = new Map<string, number>(); // screen -> highest floor asked
    for (const [width, height] of WIDTHS) {
      for (const size of SIZES) {
        const metrics = screenMetrics(width, height, size);
        const floor = Math.max(MIN_NOTE_SHRINK, lowestShrink(metrics.noteWidthPx, metrics.minHeightPx ?? 0));
        for (const { name, notes, duration } of pieces) {
          const map = buildScaleMap([notes], ZOOM_AUTO, metrics);
          const label = `${width}px x${size} ${name}`;
          if (map.numberConflicts > 0 || coveredNumbers(notes, map) > 0) offenders.push(`${label}: numbers covered`);
          const ceiling = Math.max(AUTO_ZOOM, map.floorFactor);
          for (let time = 0; time <= duration; time += 1000) {
            const factor = map.factorAt(time);
            if (!(factor <= ceiling + 1e-9 && factor >= AUTO_MIN_ZOOM - 1e-9)) offenders.push(`${label}: factor ${factor}`);
          }
          if (map.floorFactor > AUTO_ZOOM) floored.set(`${width}`, Math.max(floored.get(`${width}`) ?? 0, map.floorFactor));
          if (notes.some((each) => map.shrinkOf(each) * metrics.noteWidthPx < metrics.noteWidthPx * floor - 1e-6 || !Number.isFinite(map.xOf(each.timeMs)))) offenders.push(`${label}: under the floor`);
        }
      }
    }
    expect(offenders.slice(0, 10)).toEqual([]);
    // The concession is for narrow screens only: from a laptop up, Auto never goes over its ceiling
    expect([...floored.keys()].filter((width) => Number(width) >= 1366)).toEqual([]);
    expect(Math.max(0, ...floored.values())).toBeLessThan(2);
  });

  it('agrees with its own bookkeeping: the pairs it counts as touching are the ones the drawing shows without their air', () => {
    const disagreements: string[] = [];
    for (const [width, height] of [WIDTHS[0], WIDTHS[3], WIDTHS[6]]) {
      const metrics: ScaleMetrics = { ...screenMetrics(width, height), stringSpacingPx: undefined };
      for (const { name, notes } of unique()) {
        const map = buildScaleMap([notes], ZOOM_AUTO, metrics);
        const clear = drawnClearance(notes, map, metrics) >= MIN_GAP_FRACTION - CLEAR_EPSILON;
        if (clear !== (map.stats.touching === 0)) disagreements.push(`${width}px ${name}: touching ${map.stats.touching}`);
      }
    }
    expect(disagreements.slice(0, 10)).toEqual([]);
  });

  it('keeps the welcome exercise and the slow pieces clear on a laptop, Full HD and QHD', () => {
    const names = ['demo', 'Ode à Alegria / Melodia', 'Greensleeves / Melodia', 'Minueto em Sol / Melodia'];
    for (const [width, height] of [WIDTHS[3], WIDTHS[4], WIDTHS[5]]) {
      const metrics = screenMetrics(width, height);
      for (const name of names) {
        const tab = tabs.find((entry) => entry.name === name);
        expect(tab, name).toBeDefined();
        const map = buildScaleMap([tab!.notes], ZOOM_AUTO, metrics);
        expect(map.stats.touching, `${width} ${name}`).toBe(0);
      }
    }
  });

  it('survives the extreme manual zooms (0,1x and 0,35x): finite positions and every note still drawn', () => {
    const pieces = unique().filter((_, index) => index % 7 === 0);
    for (const [width, height] of [WIDTHS[0], WIDTHS[3], WIDTHS[6]]) {
      const metrics = screenMetrics(width, height);
      for (const zoom of [0.1, 0.35]) {
        for (const { name, notes, duration } of pieces) {
          const map = buildScaleMap([notes], zoom, metrics);
          expect(Number.isFinite(map.xOf(duration)), name).toBe(true);
          const graphics = buildNoteGraphics(notes, metrics.noteWidthPx, 'classic', map.noteScale, 1, metrics.minHeightPx ?? 0, FONT_FLOOR_PX, true);
          expect(graphics.every((graphic) => graphic.height > 0 && Number.isFinite(graphic.width)), name).toBe(true);
        }
      }
    }
  });

  it('gives the last note of a lap and the first of the next the same treatment in training mode, with the lap length passed', () => {
    const metrics = screenMetrics(360, 290);
    const lap = [note(0, 2), note(2000, 2), note(4000, 2)];
    const looped = buildScaleMap([lap], ZOOM_AUTO, { ...metrics, loopMs: 4080 }); // the next lap's first note comes 80 ms later
    const plain = buildScaleMap([lap], ZOOM_AUTO, metrics);
    expect(plain.levelOf(lap[2])).toBe(1);
    expect(looped.levelOf(lap[2])).toBeLessThan(1);
    expect(looped.levelOf(lap[0])).toBeLessThan(1);
  });

  it('with a stretch, only the notes inside it meet across the lap turn', () => {
    const metrics = screenMetrics(360, 290);
    const outside = run(2000, 3, 2, 0);
    const stretch = [note(8000, 2), note(10_000, 2), note(12_000, 2)];
    const looped = buildScaleMap([[...outside, ...stretch]], ZOOM_AUTO, { ...metrics, loopMs: 4080, loopStartMs: 8000 });
    expect(looped.levelOf(stretch[2])).toBeLessThan(1);
    expect(looped.levelOf(outside[0])).toBe(1);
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
});

describe('a phone on its side', () => {
  // The canvases of 844x390, 740x360 and 667x375 windows with the one line header and footer
  const phones: Array<[number, number]> = [[844, 282], [740, 252], [667, 267]];
  const sixteenths = run(214, 64);
  const eighths = run(430, 64);
  const raisedOn = (metrics: ScaleMetrics): ScaleMetrics => ({ ...metrics, autoMinPixelsPerMs: PHONE_LAND_MIN_PIXELS_PER_MS });

  it('lets Auto go a little past 0,5x, still slower in px/s than a notebook', () => {
    for (const [width, height] of phones) {
      const metrics = screenMetrics(width, height);
      const map = buildScaleMap([eighths], ZOOM_AUTO, raisedOn(metrics));
      expect(map.factorAt(5000)).toBeGreaterThan(AUTO_ZOOM);
      expect(map.factorAt(5000)).toBeLessThanOrEqual(0.76);
      expect(map.factorAt(5000) * metrics.pixelsPerMs).toBeCloseTo(AUTO_ZOOM * PHONE_LAND_MIN_PIXELS_PER_MS);
      expect(map.factorAt(5000) * metrics.pixelsPerMs).toBeLessThan(AUTO_ZOOM * LAPTOP.pixelsPerMs);
    }
  });

  it('keeps eighth notes apart as whole notes, and the numbers of sixteenths at full size on the string', () => {
    for (const [width, height] of phones) {
      const metrics = screenMetrics(width, height);
      const apart = buildScaleMap([eighths], ZOOM_AUTO, raisedOn(metrics));
      expect(apart.stats.shrunk + apart.stats.compact + apart.stats.touching).toBe(0);
      const fast = buildScaleMap([sixteenths], ZOOM_AUTO, raisedOn(metrics));
      for (const each of sixteenths) expect(fast.numberOf(each)).toMatchObject({ chip: false, level: 0 });
    }
    // On the narrowest of them the plain 0,5x could do neither
    const narrow = screenMetrics(667, 267);
    const tight = buildScaleMap([eighths], ZOOM_AUTO, narrow);
    expect(tight.stats.shrunk + tight.stats.compact).toBeGreaterThan(0);
    expect(buildScaleMap([sixteenths], ZOOM_AUTO, narrow).numberOf(sixteenths[10])?.chip).toBe(true);
  });

  it('changes nothing in a manual zoom, nor on a screen already that wide', () => {
    const phone = { ...screenMetrics(667, 267), autoMinPixelsPerMs: PHONE_LAND_MIN_PIXELS_PER_MS };
    expect(buildScaleMap([sixteenths], 0.5, phone).factorAt(1000)).toBe(0.5);
    const wide = screenMetrics(1920, 700);
    expect(buildScaleMap([sixteenths], ZOOM_AUTO, { ...wide, autoMinPixelsPerMs: PHONE_LAND_MIN_PIXELS_PER_MS }).factorAt(5000))
      .toBe(buildScaleMap([sixteenths], ZOOM_AUTO, wide).factorAt(5000));
  });
});
