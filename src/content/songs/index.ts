// Catalog of the bundled repertoire: metadata only. The notes of each piece are a separate chunk, loaded with
// import() when somebody opens it. A code is part of the song id (songIds.ts): never renumber or reuse one.

import type { SongEntry } from '../../services/songs';
import { CLASSIC_CATALOG } from './catalog-classic';
import { FOLK_CATALOG } from './catalog-folk';
import { LOTE_1_CATALOG } from './catalog-lote-1';
import { LOTE_2_CATALOG } from './catalog-lote-2';
import { ORIGINALS_CATALOG } from './catalog-originals';

export const SONG_CATALOG: readonly SongEntry[] = [
  {
    info: {
      code: 1,
      title: 'Ode à Alegria',
      composer: 'Beethoven',
      composerDeathYear: 1827,
      arranger: 'PRGB',
      level: 1,
      bpm: 72,
      key: { tonic: 'C', scale: 'major' },
      timeSignature: [4, 4],
      parts: [{ code: 0, name: 'Melodia' }],
      reviewed: true // played and approved by the owner, 2026-11-17
    },
    load: () => import('./ode-a-alegria').then((module) => module.score)
  },
  ...FOLK_CATALOG,
  ...CLASSIC_CATALOG,
  ...LOTE_1_CATALOG,
  ...LOTE_2_CATALOG,
  ...ORIGINALS_CATALOG
];
