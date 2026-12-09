// Für Elise (tema): first section of the theme in A minor, 3/8 with a two-sixteenth pickup. Written from memory by the agent (no checked score): "em revisão" until someone plays it.

import type { SongScore } from '../../services/songs';

export const score: SongScore = {
  pickup: [2, 16],
  parts: [{
    code: 0,
    bars: [
      '1:12s 1:11s',
      '1:12s 1:11s 1:12s 1:7s 1:10s 1:8s',
      '1:5e rs 3:5s 2:5s 1:5s',
      '1:7e rs 2:5s 1:4s 1:7s',
      '1:8e rs 2:5s 1:12s 1:11s',
      '1:12s 1:11s 1:12s 1:7s 1:10s 1:8s',
      '1:5e rs 3:5s 2:5s 1:5s',
      '1:7e rs 2:5s 1:8s 1:7s',
      '1:5e. re.'
    ]
  }]
};
