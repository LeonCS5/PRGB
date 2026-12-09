// The songs that come with the PRGB (demo, repertoire, exercises and studies), found by id. Rooms and challenges only
// carry the id, so each player builds the same part on their own computer.
import type { GamePart } from '../context/gameSession';
import { DEMO_SONG_ID, getDemoSong } from './demoSong';
import { findExercisePart } from './exercises';
import { isRepertoireSongId } from './songIds';
import { findSongPart } from './songs';
import { isStudySongId } from './studyIds';

export const demoPart = (): GamePart => ({ tab: getDemoSong(), partId: 0, revisionId: null });

export async function loadLocalPart(songId: number, partId: number): Promise<GamePart | null> {
  if (songId === DEMO_SONG_ID) return partId === 0 ? demoPart() : null;
  if (isRepertoireSongId(songId)) return findSongPart(songId, partId);
  // The studies' catalog loads with them, not with the first page
  if (isStudySongId(songId)) return (await import('./studies')).findStudyPart(songId, partId);
  return findExercisePart(songId, partId);
}
