// The ground bass of Pachelbel's Canon, in D major, played four times in the low register (string 6 = low E:
// 2 F#, 3 G; string 5 = A: 0 A, 2 B; string 4 = D: 0 D). Eight half notes per round: D A B F# G D G A.

import type { SongScore } from '../../services/songs';

const ROUND = ['4:0h 5:0h', '5:2h 6:2h', '6:3h 4:0h', '6:3h 5:0h'];

export const score: SongScore = {
  parts: [{ code: 0, bars: [...ROUND, ...ROUND, ...ROUND, ...ROUND] }]
};
