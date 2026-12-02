// The phrases of "Frases infinitas": short blues and rock licks, written by hand for this app (nothing copied from a
// recording or a song). A lick is written in a compact notation that does not depend on the key: each note says its string
// and how many semitones it is above the key's note on the low E string, so the same text plays in all 12 keys.
//
//   "5:7e"  string 5 (A), 7 semitones above the root, an eighth note
//   "6:3e^" ... a "^" after it is a hammer-on or pull-off into the note (legato), "/" a slide into the next note,
//   "b" a bend of a whole tone, "c" of a half tone, "v" vibrato and "m" palm mute
//   "rq"    a quarter-note rest
//
// Durations: w whole, h half, d dotted quarter, q quarter, e eighth, x sixteenth, t triplet eighth, l the long note of a
// shuffle pair (two thirds of a beat; a "t" after it is the short note that fills the beat).
// Pure data and functions (no React): exercises.ts turns these into raw beats, and the tests check every variant.

import { TUNING, rootFret } from './musicTheory';

export type LickDuration = readonly [number, number];

export interface LickEvent {
  duration: LickDuration;
  string?: number; // 1 = high E, 6 = low E; absent for a rest
  offset?: number; // semitones above the key's note on the low E string
  rest?: boolean;
  legato?: boolean;
  slide?: boolean;
  bend?: 50 | 100;
  vibrato?: boolean;
  mute?: boolean;
}

const DURATIONS: Record<string, LickDuration> = {
  w: [1, 1], h: [1, 2], d: [3, 8], q: [1, 4], e: [1, 8], x: [1, 16], t: [1, 12], l: [1, 6]
};

const NOTE_TOKEN = /^([1-6]):(-?\d+)([whdqelxt])([\^/bcvm]*)$/;
const REST_TOKEN = /^r([whdqelxt])$/;

export function parseLick(spec: string): LickEvent[] {
  return spec.trim().split(/\s+/).map((token): LickEvent => {
    const rest = REST_TOKEN.exec(token);
    if (rest) return { duration: DURATIONS[rest[1]], rest: true };
    const note = NOTE_TOKEN.exec(token);
    if (!note) throw new Error(`Unknown lick token: ${token}`);
    const flags = note[4];
    return {
      duration: DURATIONS[note[3]],
      string: Number(note[1]),
      offset: Number(note[2]),
      ...(flags.includes('^') ? { legato: true } : {}),
      ...(flags.includes('/') ? { slide: true } : {}),
      ...(flags.includes('b') ? { bend: 100 as const } : {}),
      ...(flags.includes('c') ? { bend: 50 as const } : {}),
      ...(flags.includes('v') ? { vibrato: true } : {}),
      ...(flags.includes('m') ? { mute: true } : {})
    };
  });
}

const LOW_E_MIDI = TUNING[5];

/** Frets above (or under) the fret of the key's note on the low E string. */
export const fretDelta = (string: number, offset: number): number => LOW_E_MIDI + offset - TUNING[string - 1];

/**
 * The fret of the key's note on the low E string that keeps every note of the lick on the neck: from fret 3 up (as the
 * rest of the library does), one octave lower when the lick would pass the last fret.
 */
export function lickRootFret(events: readonly LickEvent[], key: number, lastFret: number): number {
  const deltas = events.flatMap((event) => (event.string === undefined || event.offset === undefined ? [] : [fretDelta(event.string, event.offset)]));
  const lowest = Math.min(...deltas);
  const highest = Math.max(...deltas);
  let root = rootFret(key, 5, Math.max(3, -lowest));
  if (root + highest > lastFret) root -= 12;
  if (root + lowest < 0) throw new Error('The lick does not fit on the neck in this key');
  return root;
}

export type LickGroupId = 'blues' | 'rock' | 'maior';

export interface LickDef {
  code: number; // part of the song id: never renumber
  group: LickGroupId;
  title: string;
  description: string;
  level: 1 | 2 | 3;
  bpm: number;
  minor: boolean; // in a minor key (minor pentatonic and blues scale); otherwise major pentatonic with the minor third
  spec: string;
}

export const LICK_GROUPS: Record<LickGroupId, string> = { blues: 'Blues', rock: 'Rock', maior: 'Maior e country' };

export const LICKS: readonly LickDef[] = [
  { code: 301, group: 'blues', title: 'Blues: pergunta e resposta', description: 'Uma frase que pergunta e outra que responde, com uma pausa antes de recomeçar.', level: 1, bpm: 76, minor: true,
    spec: '5:5q 5:7e 5:5e 6:3q 6:0q 6:3q 6:0h rq' },
  { code: 302, group: 'blues', title: 'Blues com a blue note', description: 'A nota a mais do blues, a quinta bemol, passando entre a quarta e a quinta.', level: 2, bpm: 76, minor: true,
    spec: '5:5q 5:6e 5:7e 6:3q 6:0q 5:7q 5:6e 5:5e 6:3q 6:0q' },
  { code: 303, group: 'blues', title: 'Slides subindo', description: 'Deslize de uma casa a outra sem soltar a corda, subindo de corda em corda.', level: 2, bpm: 76, minor: true,
    spec: '4:10q/ 4:12q 3:15q/ 3:17q 2:19e 2:22e 1:24q/ 1:27h' },
  { code: 304, group: 'blues', title: 'Bend de um tom no blues', description: 'Empurre a corda si até soar a nota duas casas acima, e desça passo a passo.', level: 2, bpm: 70, minor: true,
    spec: '2:22hb 2:19q 3:17q 3:17e 3:15e 4:12q 4:10q 5:7q' },
  { code: 305, group: 'blues', title: 'Bend de meio tom no agudo', description: 'Um bend curto na corda mais fina, e a volta pela pentatônica.', level: 2, bpm: 70, minor: true,
    spec: '1:27hc 1:24q 2:22q 2:22e 2:19e 3:17q 3:15q 4:12q' },
  { code: 306, group: 'blues', title: 'Vibrato na tônica', description: 'Uma nota longa com a corda oscilando, e uma descida calma até a tônica grave.', level: 1, bpm: 70, minor: true,
    spec: '1:24hv 2:22q 2:19q 3:17q 3:15q 4:12h' },
  { code: 307, group: 'blues', title: 'Shuffle do blues', description: 'O balanço do blues: em cada tempo, uma nota longa e uma curta.', level: 2, bpm: 80, minor: true,
    spec: '6:0l 6:3t 5:5l 5:7t 4:10l 5:7t 5:5l 6:3t 5:7l 5:5t 6:3l 6:0t 6:0h' },
  { code: 308, group: 'rock', title: 'Escada da pentatônica', description: 'Sobe a pentatônica corda a corda e volta, caindo na tônica.', level: 1, bpm: 80, minor: true,
    spec: '6:0e 6:3e 5:5e 5:7e 4:10e 4:12e 3:15e 3:17e 3:17e 3:15e 4:12e 4:10e 5:7q 6:0q' },
  { code: 309, group: 'rock', title: 'Hammer-on e pull-off', description: 'Uma palhetada para cada grupo de notas ligadas.', level: 2, bpm: 80, minor: true,
    spec: '6:0e 6:3e^ 5:5e 5:7e^ 5:5e^ 6:3e 6:0q 4:10e 4:12e^ 4:10e^ 5:7e 5:5q 6:3q' },
  { code: 310, group: 'rock', title: 'Riff com pausas', description: 'Notas graves abafadas e uma resposta mais aberta, no tempo.', level: 1, bpm: 92, minor: true,
    spec: '6:0em 6:0em 6:3e 6:0em 6:5q 6:3e 6:0e 6:0em 6:0em 6:3e 6:0em 6:7q 6:5q' },
  { code: 311, group: 'rock', title: 'Descida em quatro cordas', description: 'Desce a pentatônica das cordas finas até a tônica grave.', level: 2, bpm: 90, minor: true,
    spec: '2:22e 2:19e 3:17e 3:15e 4:12e 4:10e 5:7e 5:5e 6:3q 6:0q 6:3e 6:0e 6:0q' },
  { code: 312, group: 'rock', title: 'Semicolcheias ligadas', description: 'Pull-offs rápidos, quatro notas por tempo, com poucas palhetadas.', level: 3, bpm: 80, minor: true,
    spec: '1:27x 1:24x^ 2:22x 2:19x^ 1:27x 1:24x^ 2:22x 2:19x^ 2:22x 2:19x^ 3:17x 3:15x^ 3:17x 3:15x^ 4:12x 4:10x^ 5:7e 6:3e 6:0h rq' },
  { code: 313, group: 'rock', title: 'Tercinas no agudo', description: 'Três notas por tempo, subindo e descendo pelas cordas finas.', level: 3, bpm: 70, minor: true,
    spec: '2:19t 2:22t 1:24t 1:27t 1:24t 2:22t 2:19t 3:17t 3:15t 4:12t 4:10t 5:7t 5:7q 6:3q 6:0h' },
  { code: 314, group: 'maior', title: 'Frase doce em maior', description: 'Uma frase que sobe pela pentatônica maior e volta para a tônica.', level: 1, bpm: 80, minor: false,
    spec: '5:4e 5:7e 5:9e 4:12q 4:9e 5:9e 5:7e 6:4e 6:2e 6:0h rq' },
  { code: 315, group: 'maior', title: 'Country: slide e ligados', description: 'Um slide, dois ligados e uma descida em notas longas.', level: 2, bpm: 85, minor: false,
    spec: '4:9e/ 4:12e 4:14e^ 4:12e^ 3:14q 3:16q 3:19e 3:16e 3:14e 4:14e 4:12q 4:9q' },
  { code: 316, group: 'maior', title: 'Blues maior com a terça menor', description: 'A pentatônica maior com uma nota de passagem, a terça menor.', level: 2, bpm: 80, minor: false,
    spec: '6:0e 6:2e 6:3e 6:4e 5:7q 5:9q 5:7e 5:4e 6:4e 6:3e 6:2e 6:0q re' },
  { code: 317, group: 'maior', title: 'Resposta aguda em maior', description: 'Começa no agudo e desce em notas curtas até a tônica.', level: 2, bpm: 80, minor: false,
    spec: '1:28e 1:26e 1:24q 2:21e 2:19e 3:19q 3:16e 3:14e 4:14e 4:12e 4:9q 4:12q' }
];

/** The notes a lick may use, as semitones above the key: the blues scale of its mode. */
export const lickScale = (minor: boolean): readonly number[] => (minor ? [0, 3, 5, 6, 7, 10] : [0, 2, 3, 4, 7, 9]);
