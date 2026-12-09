// Frère Jacques (traditional French round), melody only, in C major on the two high strings and the open G
// (string 1 = high E: 0 E, 1 F, 3 G, 5 A; string 2 = B: 1 C, 3 D; string 3 = G: 0 G). Each line is sung twice.

import type { SongScore } from '../../services/songs';

const A = '2:1q 2:3q 1:0q 2:1q';
const B = '1:0q 1:1q 1:3h';
const C = '1:3e 1:5e 1:3e 1:1e 1:0q 2:1q';
const D = '2:1q 3:0q 2:1h';
const ROUND = [A, A, B, B, C, C, D, D];

export const score: SongScore = {
  parts: [{ code: 0, bars: [...ROUND, ...ROUND] }]
};
