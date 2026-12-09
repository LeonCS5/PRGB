// Catalog entries (metadata only; the notes are lazy chunks). A code is part of the song id (songIds.ts): never renumber
// or reuse one. Codes of this file: 16 to 19.

import type { SongEntry } from '../../services/songs';

export const LOTE_1_CATALOG: readonly SongEntry[] = [
  {
    info: {
      code: 16,
      title: 'Frère Jacques',
      composer: 'Tradicional',
      composerDeathYear: null,
      arranger: 'PRGB',
      level: 1,
      bpm: 100,
      key: { tonic: 'C', scale: 'major' },
      timeSignature: [4, 4],
      parts: [{ code: 0, name: 'Melodia' }]
    },
    load: () => import('./frere-jacques').then((module) => module.score)
  },
  {
    info: {
      code: 17,
      title: 'Mary Had a Little Lamb',
      composer: 'Tradicional',
      composerDeathYear: null,
      arranger: 'PRGB',
      level: 1,
      bpm: 100,
      key: { tonic: 'C', scale: 'major' },
      timeSignature: [4, 4],
      parts: [{ code: 0, name: 'Melodia' }]
    },
    load: () => import('./mary-had-a-little-lamb').then((module) => module.score)
  },
  {
    info: {
      code: 18,
      title: 'Baixo do Cânone em Ré',
      composer: 'Johann Pachelbel',
      composerDeathYear: 1706,
      arranger: 'PRGB',
      level: 1,
      bpm: 60,
      key: { tonic: 'D', scale: 'major' },
      timeSignature: [4, 4],
      parts: [{ code: 0, name: 'Baixo' }]
    },
    load: () => import('./baixo-do-canone').then((module) => module.score)
  },
  {
    info: {
      code: 19,
      title: 'Prelúdio em Dó (início)',
      composer: 'J. S. Bach',
      composerDeathYear: 1750,
      arranger: 'PRGB',
      level: 3,
      bpm: 56,
      key: { tonic: 'C', scale: 'major' },
      timeSignature: [4, 4],
      parts: [{ code: 0, name: 'Melodia' }]
    },
    load: () => import('./preludio-em-do-inicio').then((module) => module.score)
  }
];
