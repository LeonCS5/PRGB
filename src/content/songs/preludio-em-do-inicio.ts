// Prelude in C major (Bach, BWV 846), bars 1 to 4 played twice. Each bar is one figure of eight sixteenths
// played two times; the guitar plays it as single notes: string 5 fret 3 = C3, 4:2 = E3, 3:0 = G3,
// 2:1 = C4, 1:0 = E4 (bar 1 and 4); 4:0 = D3, 3:2 = A3, 2:3 = D4, 1:1 = F4 (bar 2); 5:2 = B2 (bar 3).

import type { SongScore } from '../../services/songs';

const BAR_1 = '5:3s 4:2s 3:0s 2:1s 1:0s 3:0s 2:1s 1:0s 5:3s 4:2s 3:0s 2:1s 1:0s 3:0s 2:1s 1:0s';
const BAR_2 = '5:3s 4:0s 3:2s 2:3s 1:1s 3:2s 2:3s 1:1s 5:3s 4:0s 3:2s 2:3s 1:1s 3:2s 2:3s 1:1s';
const BAR_3 = '5:2s 4:0s 3:0s 2:3s 1:1s 3:0s 2:3s 1:1s 5:2s 4:0s 3:0s 2:3s 1:1s 3:0s 2:3s 1:1s';
const FOUR = [BAR_1, BAR_2, BAR_3, BAR_1];

export const score: SongScore = {
  parts: [{ code: 0, bars: [...FOUR, ...FOUR] }]
};
