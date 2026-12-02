import { beforeAll, describe, expect, it } from 'vitest';
import { ZOOM_AUTO } from '../context/sessionSettings';
import type { NoteEvent } from '../services/tabsApi';
import { beginLane, beginLaneFrame, createLaneDrawEnv, drawNoteInLane, drawNumberInLane } from './laneDraw';
import { numberBoxHeight, numberBoxWidth } from './numberLayout';
import { basePixelsPerMs, buildScaleMap } from './noteSpacing';
import { buildNoteKit } from './noteStyles';
import { buildNoteGraphics } from './practiceLanes';
import { ORIGINAL_PALETTE, createRecorder, installPath2D } from './testCanvas';

beforeAll(installPath2D);


const notes: NoteEvent[] = Array.from({ length: 30 }, (_, index) => ({
  id: `n${index}`, timeMs: index * 100, durationMs: 90, string: 3, fret: 12, midiNote: 60, freqHz: 261.6, noteName: 'C4'
}));
const map = buildScaleMap([notes], ZOOM_AUTO, { noteWidthPx: 42, pixelsPerMs: basePixelsPerMs(1366, 360), minHeightPx: 30.4, fontFloorPx: 14, stringSpacingPx: 58 });

const drawAll = () => {
  const graphics = buildNoteGraphics(notes, 42, 'classic', map.noteScale, 1, 30.4, 14, true);
  const { ctx, log } = createRecorder();
  const env = createLaneDrawEnv();
  beginLaneFrame(env, { ctx, width: 4000, lineX: 360, u: 1, depthRange: 1e9, kit: buildNoteKit(ORIGINAL_PALETTE, 'classic', 0), trail: null, signal: '#fff' });
  beginLane(env, 42, '12px Inter', 10, 10);
  for (const graphic of graphics) drawNoteInLane(env, graphic, 360 + map.xOf(graphic.note.timeMs), 100, 'pending', map.numberOf(graphic.note));
  const bodies = log.length;
  for (const stem of [true, false]) {
    for (const graphic of graphics) drawNumberInLane(env, graphic, map.numberOf(graphic.note)!, map.numberStyle!, 360 + map.xOf(graphic.note.timeMs), 100, 'pending', stem);
  }
  return { bodies: log.slice(0, bodies), numbers: log.slice(bodies) };
};

describe('the number layer', () => {
  it('writes every fret once, after the bodies, which write none', () => {
    const { bodies, numbers } = drawAll();
    expect(bodies.filter((line) => line.startsWith('fillText(12'))).toEqual([]);
    expect(numbers.filter((line) => line.startsWith('fillText(12'))).toHaveLength(notes.length);
  });

  it('draws a chip exactly as big as the box the layout kept for it', () => {
    const chip = notes.find((each) => map.numberOf(each)!.chip)!;
    expect(chip).toBeDefined();
    const { font } = map.numberOf(chip)!;
    const width = numberBoxWidth(font, 2);
    const height = numberBoxHeight(font);
    const rect = `fillRect(${[-width / 2, -height / 2, width, height].map((value) => Math.round(value * 1e6) / 1e6).join(',')})`;
    expect(drawAll().numbers).toContain(rect);
  });
});
