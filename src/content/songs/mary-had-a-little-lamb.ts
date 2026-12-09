// Mary Had a Little Lamb (traditional nursery tune), melody only, in C major on the two high strings
// (string 1 = high E: 0 E, 3 G; string 2 = B: 1 C, 3 D).

import type { SongScore } from '../../services/songs';

const A = '1:0q 2:3q 2:1q 2:3q | 1:0q 1:0q 1:0h';
const B = '2:3q 2:3q 2:3h | 1:0q 1:3q 1:3h';
const C = '1:0q 2:3q 2:1q 2:3q | 1:0q 1:0q 1:0q 1:0q';
const D = '2:3q 2:3q 1:0q 2:3q | 2:1w';

export const score: SongScore = {
  parts: [{ code: 0, bars: [A, B, C, D] }]
};
