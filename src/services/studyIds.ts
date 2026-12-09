// Ids of the studies: fixed tracks made of exercises played one after the other. Records and challenge links keep
// them, so a code must never be renumbered or reused (see src/content/studies/catalog.ts).
//
// The ranges of songIds.ts stay disjoint: exercises go down to -100000 and the repertoire starts at -200000, so
// the studies take -110000 .. -199999 (code 0 .. 89999). A study has one part, so partId is always 0.

import { STUDY_SHOWCASE } from '../content/studies/showcase';

const FIRST_ID = -110000;
const LAST_ID = -199999;
export const MAX_STUDY_CODE = FIRST_ID - LAST_ID;

export const isStudySongId = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value <= FIRST_ID && value >= LAST_ID;

export const studySongId = (code: number): number => {
  if (!Number.isInteger(code) || code < 0 || code > MAX_STUDY_CODE) throw new Error(`Invalid study code: ${code}`);
  return FIRST_ID - code;
};

export const parseStudySongId = (songId: number): number => {
  if (!isStudySongId(songId)) throw new Error(`Not a study id: ${songId}`);
  return FIRST_ID - songId;
};

/** A study the catalog has (the range alone also holds codes no study uses yet): what saved data may keep. */
export const isKnownStudySongId = (value: unknown): value is number =>
  isStudySongId(value) && parseStudySongId(value) < STUDY_SHOWCASE.count;
