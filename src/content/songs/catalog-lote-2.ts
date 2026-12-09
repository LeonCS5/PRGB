// Catalog entries (metadata only; the notes are lazy chunks). A code is part of the song id (songIds.ts): never renumber
// or reuse one. Codes of this file: 20 to 29.

import type { SongEntry } from '../../services/songs';

export const LOTE_2_CATALOG: readonly SongEntry[] = [
  {
    info: {
      code: 20,
      title: "Jingle Bells (refrão)",
      composer: "James Lord Pierpont",
      composerDeathYear: 1893,
      arranger: 'PRGB',
      level: 1,
      bpm: 120,
      key: { tonic: 'G', scale: 'major' },
      timeSignature: [4, 4],
      parts: [{ code: 0, name: 'Melodia' }]
    },
    load: () => import('./jingle-bells').then((module) => module.score)
  },
  {
    info: {
      code: 21,
      title: "We Wish You a Merry Christmas",
      composer: "Tradicional",
      composerDeathYear: null,
      arranger: 'PRGB',
      level: 1,
      bpm: 120,
      key: { tonic: 'G', scale: 'major' },
      timeSignature: [3, 4],
      parts: [{ code: 0, name: 'Melodia' }]
    },
    load: () => import('./we-wish-you-a-merry-christmas').then((module) => module.score)
  },
  {
    info: {
      code: 22,
      title: "Hot Cross Buns",
      composer: "Tradicional",
      composerDeathYear: null,
      arranger: 'PRGB',
      level: 1,
      bpm: 100,
      key: { tonic: 'C', scale: 'major' },
      timeSignature: [4, 4],
      parts: [{ code: 0, name: 'Melodia' }]
    },
    load: () => import('./hot-cross-buns').then((module) => module.score)
  },
  {
    info: {
      code: 23,
      title: "London Bridge",
      composer: "Tradicional",
      composerDeathYear: null,
      arranger: 'PRGB',
      level: 1,
      bpm: 100,
      key: { tonic: 'C', scale: 'major' },
      timeSignature: [4, 4],
      parts: [{ code: 0, name: 'Melodia' }]
    },
    load: () => import('./london-bridge').then((module) => module.score)
  },
  {
    info: {
      code: 24,
      title: "Row, Row, Row Your Boat",
      composer: "Tradicional",
      composerDeathYear: null,
      arranger: 'PRGB',
      level: 1,
      bpm: 100,
      key: { tonic: 'C', scale: 'major' },
      timeSignature: [6, 8],
      parts: [{ code: 0, name: 'Melodia' }]
    },
    load: () => import('./row-row-row-your-boat').then((module) => module.score)
  },
  {
    info: {
      code: 25,
      title: "Old MacDonald Had a Farm",
      composer: "Tradicional",
      composerDeathYear: null,
      arranger: 'PRGB',
      level: 1,
      bpm: 100,
      key: { tonic: 'C', scale: 'major' },
      timeSignature: [4, 4],
      parts: [{ code: 0, name: 'Melodia' }]
    },
    load: () => import('./old-macdonald').then((module) => module.score)
  },
  {
    info: {
      code: 26,
      title: "Noite Feliz (início)",
      composer: "Franz Xaver Gruber",
      composerDeathYear: 1863,
      arranger: 'PRGB',
      level: 2,
      bpm: 72,
      key: { tonic: 'C', scale: 'major' },
      timeSignature: [6, 8],
      parts: [{ code: 0, name: 'Melodia' }]
    },
    load: () => import('./noite-feliz-inicio').then((module) => module.score)
  },
  {
    info: {
      code: 27,
      title: "Für Elise (tema)",
      composer: "Ludwig van Beethoven",
      composerDeathYear: 1827,
      arranger: 'PRGB',
      level: 3,
      bpm: 66,
      key: { tonic: 'A', scale: 'harmonicMinor', accidentals: ['D#'] },
      timeSignature: [3, 8],
      parts: [{ code: 0, name: 'Melodia' }]
    },
    load: () => import('./fur-elise-tema').then((module) => module.score)
  },
  {
    info: {
      code: 28,
      title: "Au clair de la lune",
      composer: "Tradicional",
      composerDeathYear: null,
      arranger: 'PRGB',
      level: 1,
      bpm: 84,
      key: { tonic: 'C', scale: 'major' },
      timeSignature: [4, 4],
      parts: [{ code: 0, name: 'Melodia' }]
    },
    load: () => import('./au-clair-de-la-lune').then((module) => module.score)
  },
  {
    info: {
      code: 29,
      title: "Alle meine Entchen",
      composer: "Tradicional",
      composerDeathYear: null,
      arranger: 'PRGB',
      level: 1,
      bpm: 100,
      key: { tonic: 'C', scale: 'major' },
      timeSignature: [4, 4],
      parts: [{ code: 0, name: 'Melodia' }]
    },
    load: () => import('./alle-meine-entchen').then((module) => module.score)
  }
];
