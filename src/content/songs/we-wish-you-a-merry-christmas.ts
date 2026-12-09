// We Wish You a Merry Christmas: traditional carol in G major, 3/4 with a one-beat pickup. Written from memory by the agent (no checked score): "em revisão" until someone plays it.

import type { SongScore } from '../../services/songs';

export const score: SongScore = {
  pickup: [4, 16],
  parts: [{
    code: 0,
    bars: [
      '2:3q',
      '1:3q 1:3e 1:5e 1:3e 1:2e',
      '2:5q 2:5q 2:5q',
      '1:5q 1:5e 1:7e 1:5e 1:3e',
      '1:2q 2:3q 2:3q',
      '1:7q 1:7e 1:8e 1:7e 1:5e',
      '1:3q 2:5q 2:3e 2:3e',
      '2:5q 1:5q 1:2q',
      '1:3h.'
    ]
  }]
};
