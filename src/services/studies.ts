// Studies: fixed tracks made of the exercises, played one after the other with a bar of rest between them, so a
// player picks one and plays a few minutes of music instead of a 15-second exercise. Every study is the same for
// everyone (same blocks, keys and order), which is what lets it keep a record, stars and a challenge link.
//
// A study is built like an exercise: the bars of each block go into one raw tab, with the block's own tempo, and
// through the same shared parser. Nothing about judging or scoring is new.

import type { GamePart } from '../context/gameSession';
import { STUDY_CATALOG, type StudyEntry } from '../content/studies/catalog';
import {
  applyWritten, exerciseBlock, exerciseBlockLabel, exerciseByCode, restMeasure,
  type ExerciseLevel, type ExercisePattern, type RawNote
} from './exercises';
import { TUNING } from './musicTheory';
import { isStudySongId, parseStudySongId, studySongId } from './studyIds';
import { TabsApi, type NormalizedSongTab, type SongMeta, type TabSection } from './tabsApi';

export type { StudyEntry, StudyFamily } from '../content/studies/catalog';

/** Where each block of a study starts on the song clock (its first bar), and how it is shown. */
export interface StudyTab extends NormalizedSongTab {
  sections: TabSection[];
}

export const STUDY_ARTIST = 'Estudo original'; // not the brand name: it is a reserved word for challenge links

const BY_CODE = new Map(STUDY_CATALOG.map((entry) => [entry.code, entry] as const));

export const studyByCode = (code: number): StudyEntry | null => BY_CODE.get(code) ?? null;

export const studyBySongId = (songId: number): StudyEntry | null =>
  isStudySongId(songId) ? studyByCode(parseStudySongId(songId)) : null;

/** What a block is called on the lane: only what changes between the blocks (the exercise, the key, the way). */
function blockLabels(entry: StudyEntry): string[] {
  const same = (pick: (block: StudyEntry['blocks'][number]) => unknown) => entry.blocks.every((block) => pick(block) === pick(entry.blocks[0]));
  const sameExercise = same(([code]) => code);
  const sameKey = same(([, key]) => key);
  const samePattern = same(([, , pattern]) => pattern);
  return entry.blocks.map(([code, key, pattern]) => {
    const exercise = exerciseByCode(code);
    if (!exercise) throw new Error(`Estudo ${entry.code}: exercício ${code} não existe`);
    const parts: string[] = [];
    if (!sameExercise) parts.push(exercise.title);
    if (!sameKey || !samePattern) {
      const [keyPart, patternPart] = exerciseBlockLabel(exercise, key, pattern);
      if (!sameKey && keyPart) parts.push(keyPart);
      if (!samePattern && patternPart) parts.push(patternPart);
    }
    return parts.length > 0 ? parts.join(' · ') : exercise.title;
  });
}

const cache = new Map<number, StudyTab>();

export function buildStudyTab(entry: StudyEntry): StudyTab {
  // Only the catalog's own entries are cached: a test or a tool may build an entry that is not in it
  const cacheable = BY_CODE.get(entry.code) === entry;
  const known = cacheable ? cache.get(entry.code) : undefined;
  if (known) return known;
  const measures: { voices: { beats: unknown[] }[]; signature?: [number, number] }[] = [];
  const tempo: { measure: number; position: number; bpm: number; type: number }[] = [];
  const written: RawNote[] = [];
  const firstMeasureOfBlock: number[] = [];
  entry.blocks.forEach(([code, key, pattern], index) => {
    const exercise = exerciseByCode(code);
    if (!exercise) throw new Error(`Estudo ${entry.code}: exercício ${code} não existe`);
    const block = exerciseBlock(exercise, key, pattern as ExercisePattern | undefined);
    // The bar of rest before a block already runs at its tempo, so the count into it is right
    if (index > 0) measures.push(restMeasure());
    const tempoAt = index > 0 ? measures.length - 1 : 0;
    if (tempo.length === 0 || tempo[tempo.length - 1].bpm !== exercise.bpm) tempo.push({ measure: tempoAt, position: 0, bpm: exercise.bpm, type: 4 });
    firstMeasureOfBlock.push(measures.length);
    measures.push(...block.measures);
    written.push(...block.written);
  });
  measures[0] = { ...measures[0], signature: [4, 4] };
  const meta: SongMeta = {
    songId: studySongId(entry.code),
    revisionId: 0,
    title: entry.title,
    artist: STUDY_ARTIST,
    image: '',
    tracks: [{ instrumentId: 30, instrument: 'Guitarra', name: 'Estudo', tuning: TUNING, partId: 0 }]
  };
  const raw = { tuning: TUNING, automations: { tempo }, measures };
  const tab = TabsApi.normalizeTab(raw, meta, 0);
  if (tab.notes.length !== written.length) throw new Error(`Estudo ${entry.code}: ${tab.notes.length} notas lidas, ${written.length} escritas`);
  applyWritten(tab.notes, written);
  // A block starts on the first beat of its first bar: the beat grid has the time of every bar's downbeat
  const downbeats = tab.beatGrid.filter((beat) => beat.accent).map((beat) => beat.timeMs);
  const labels = blockLabels(entry);
  const sections = firstMeasureOfBlock.map((measure, index) => ({ timeMs: downbeats[measure] ?? 0, label: labels[index] }));
  const study: StudyTab = { ...tab, sections };
  if (cacheable) cache.set(entry.code, study);
  return study;
}

export const studyPart = (entry: StudyEntry): GamePart => ({ tab: buildStudyTab(entry), partId: 0, revisionId: null });

/** The part behind a study id, as found in a record or a challenge link; null if it doesn't exist. */
export function findStudyPart(songId: number, partId: number): GamePart | null {
  const entry = studyBySongId(songId);
  return entry && partId === 0 ? studyPart(entry) : null;
}

export const studyLevel = (entry: StudyEntry): ExerciseLevel => entry.level;

export const STUDY_COUNT = STUDY_CATALOG.length;
export { STUDY_CATALOG };
