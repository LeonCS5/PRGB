import { describe, expect, it } from 'vitest';
import { exerciseSongId, isExerciseSongId } from './exerciseIds';
import { buildExerciseTab, exerciseByCode, findExercisePart } from './exercises';
import { KEYS, lastFretFor, pitchClass } from './musicTheory';
import { LICKS, LICK_GROUPS, fretDelta, lickRootFret, lickScale, parseLick, type LickDuration } from './phraseLicks';

const TICKS_PER_BAR = 48;
const ticksOf = ([num, den]: LickDuration): number => (TICKS_PER_BAR * num) / den;

describe('parseLick', () => {
  it('reads a note, its flags and a rest', () => {
    const [note, rest] = parseLick('6:3e^ rq');
    expect(note).toEqual({ duration: [1, 8], string: 6, offset: 3, legato: true });
    expect(rest).toEqual({ duration: [1, 4], rest: true });
  });

  it('reads slide, bends, vibrato and palm mute', () => {
    const events = parseLick('4:10q/ 2:22hb 1:27hc 1:24hv 6:0em');
    expect(events.map((event) => [event.slide, event.bend, event.vibrato, event.mute])).toEqual([
      [true, undefined, undefined, undefined],
      [undefined, 100, undefined, undefined],
      [undefined, 50, undefined, undefined],
      [undefined, undefined, true, undefined],
      [undefined, undefined, undefined, true]
    ]);
  });

  it('refuses what it does not know instead of dropping a note', () => {
    expect(() => parseLick('7:0e')).toThrow();
    expect(() => parseLick('6:0z')).toThrow();
    expect(() => parseLick('6:0e?')).toThrow();
  });
});

describe('the phrases of "Frases infinitas"', () => {
  it('are at least a dozen, with unique codes in their own range, never reusing an exercise code', () => {
    expect(LICKS.length).toBeGreaterThanOrEqual(12);
    const codes = LICKS.map((lick) => lick.code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const code of codes) {
      expect(code).toBeGreaterThanOrEqual(300);
      expect(isExerciseSongId(exerciseSongId(code, 0))).toBe(true);
    }
    expect(Object.keys(LICK_GROUPS).sort()).toEqual([...new Set(LICKS.map((lick) => lick.group))].sort());
  });

  it('keep the ids they were given: records and challenge links will point at them', () => {
    expect(buildExerciseTab(exerciseByCode(301)!, 0).songId).toBe(-4010);
    expect(buildExerciseTab(exerciseByCode(317)!, 0).songId).toBe(-4170);
  });

  it('fill whole bars, and no phrase starts or ends in a way that would hide a loop', () => {
    for (const lick of LICKS) {
      const events = parseLick(lick.spec);
      const ticks = events.reduce((total, event) => total + ticksOf(event.duration), 0);
      expect(ticks % TICKS_PER_BAR, lick.title).toBe(0);
      expect(ticks / TICKS_PER_BAR, lick.title).toBeGreaterThanOrEqual(2);
      expect(events[0].rest, lick.title).not.toBe(true);
    }
  });

  it('use only notes of the blues scale of their mode, in every key, and stay on the neck', () => {
    for (const lick of LICKS) {
      const events = parseLick(lick.spec);
      const allowed = lickScale(lick.minor);
      for (let key = 0; key < 12; key += 1) {
        const root = lickRootFret(events, key, lastFretFor(lick.level));
        // The fret the tab gets is the one the lick was placed on
        const name = `${lick.title} [${KEYS[key]}]`;
        for (const event of events) {
          if (event.string === undefined || event.offset === undefined) continue;
          const fret = root + fretDelta(event.string, event.offset);
          expect(fret, name).toBeGreaterThanOrEqual(0);
          expect(fret, name).toBeLessThanOrEqual(lastFretFor(lick.level));
        }
        const tab = buildExerciseTab(exerciseByCode(lick.code)!, key);
        const events2 = events.filter((event) => !event.rest);
        expect(tab.notes.length, name).toBe(events2.length);
        tab.notes.forEach((note, index) => {
          expect(allowed, name).toContain(pitchClass(note.midiNote - key));
          expect(note.fret, name).toBe(root + fretDelta(events2[index].string!, events2[index].offset!));
        });
      }
    }
  });

  it('write each technique where the game can judge it', () => {
    for (const lick of LICKS) {
      const events = parseLick(lick.spec);
      events.forEach((event, index) => {
        const next = events[index + 1];
        if (event.legato) {
          // A hammer-on or a pull-off needs the note before it, on the same string and at another fret, with no rest
          const before = events[index - 1];
          expect(before?.string, `${lick.title} #${index}`).toBe(event.string);
          expect(before?.offset, `${lick.title} #${index}`).not.toBe(event.offset);
        }
        if (event.slide) {
          expect(next?.string, `${lick.title} #${index}`).toBe(event.string);
          expect(next?.offset, `${lick.title} #${index}`).not.toBe(event.offset);
        }
        if (event.bend) expect(event.duration[1], `${lick.title} #${index}`).toBeLessThanOrEqual(4); // time to push the string
      });
    }
  });

  it('come out of the parser with their techniques', () => {
    const slides = buildExerciseTab(exerciseByCode(303)!, 9).notes.filter((note) => note.slide);
    expect(slides.length).toBeGreaterThan(0);
    const bends = buildExerciseTab(exerciseByCode(304)!, 9).notes.filter((note) => note.bendSemitones);
    expect(bends.length).toBe(1);
    expect(bends[0].bendSemitones).toBe(2);
    const legato = buildExerciseTab(exerciseByCode(309)!, 9).notes.filter((note) => note.hammerOnOrPullOff);
    expect(legato.length).toBe(5);
  });

  it('are found again from an id, in a record or a challenge link', () => {
    const tab = buildExerciseTab(exerciseByCode(305)!, 4);
    const part = findExercisePart(tab.songId, 4);
    expect(part?.tab.title).toBe(tab.title);
    expect(findExercisePart(tab.songId, 12)).toBeNull();
  });

  it('name the key in the title, in minor or major', () => {
    expect(buildExerciseTab(exerciseByCode(301)!, 9).title).toBe('Blues: pergunta e resposta em Am');
    expect(buildExerciseTab(exerciseByCode(314)!, 0).title).toBe('Frase doce em maior em C');
  });
});
