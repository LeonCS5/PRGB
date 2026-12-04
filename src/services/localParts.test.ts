import { describe, expect, it } from 'vitest';
import { SONG_CATALOG } from '../content/songs';
import { DEMO_SONG_ID } from './demoSong';
import { exercisePart, EXERCISE_CATEGORIES } from './exercises';
import { loadLocalPart } from './localParts';
import { songSongId } from './songIds';

describe('loadLocalPart', () => {
  it('rebuilds the demo, a repertoire piece and an exercise from the ids a room carries', async () => {
    const { info } = SONG_CATALOG[0];
    const exercise = exercisePart(EXERCISE_CATEGORIES[0].groups[0].exercises[0], 9);
    for (const [songId, partId] of [[DEMO_SONG_ID, 0], [songSongId(info.code, info.parts[0].code), 0], [exercise.tab.songId, exercise.partId]]) {
      const part = await loadLocalPart(songId, partId);
      expect(part?.tab.songId).toBe(songId);
      expect(part?.partId).toBe(partId);
      expect(part?.tab.notes.length).toBeGreaterThan(0);
    }
  });

  it('knows nothing about an id that is not part of the PRGB', async () => {
    expect(await loadLocalPart(2, 0)).toBeNull();
    expect(await loadLocalPart(DEMO_SONG_ID, 1)).toBeNull();
  });
});
