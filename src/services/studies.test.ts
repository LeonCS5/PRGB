import { describe, expect, it } from 'vitest';
import { STUDY_CATALOG, STUDY_FAMILIES } from '../content/studies/catalog';
import { STUDY_SHOWCASE } from '../content/studies/showcase';
import { buildExerciseTab, exerciseByCode } from './exercises';
import { buildStudyTab, findStudyPart, studyBySongId } from './studies';
import { isStudySongId, parseStudySongId, studySongId } from './studyIds';
import { isExerciseSongId } from './exerciseIds';
import { isRepertoireSongId } from './songIds';

describe('estudos', () => {
  it('os códigos seguem a ordem do catálogo, sem buracos nem repetição', () => {
    STUDY_CATALOG.forEach((entry, index) => expect(entry.code).toBe(index));
    expect(new Set(STUDY_CATALOG.map((entry) => entry.title)).size).toBe(STUDY_CATALOG.length);
  });

  it('é um lote grande, de todas as famílias', () => {
    expect(STUDY_CATALOG.length).toBeGreaterThanOrEqual(150);
    for (const family of Object.keys(STUDY_FAMILIES)) expect(STUDY_CATALOG.some((entry) => entry.family === family)).toBe(true);
  });

  it('cada estudo monta a faixa com a duração, o nível e as notas que o catálogo diz', () => {
    for (const entry of STUDY_CATALOG) {
      const tab = buildStudyTab(entry);
      expect(Math.round(tab.totalDurationMs / 1000), entry.title).toBe(entry.seconds);
      expect(entry.seconds, entry.title).toBeGreaterThanOrEqual(45);
      expect(entry.seconds, entry.title).toBeLessThanOrEqual(400);
      const exercises = entry.blocks.map(([code]) => exerciseByCode(code)!);
      expect(entry.level, entry.title).toBe(Math.max(...exercises.map((exercise) => exercise.level)));
      const written = entry.blocks.reduce((total, [code, key, pattern]) => total + buildExerciseTab(exerciseByCode(code)!, key, pattern).notes.length, 0);
      expect(tab.notes.length, entry.title).toBe(written);
      expect(tab.songId).toBe(studySongId(entry.code));
    }
  });

  it('cada bloco tem uma plaquinha, em ordem, antes das suas notas', () => {
    for (const entry of STUDY_CATALOG) {
      const { sections, notes } = buildStudyTab(entry);
      expect(sections.length, entry.title).toBe(entry.blocks.length);
      sections.forEach((section, index) => {
        expect(section.label.length, entry.title).toBeGreaterThan(0);
        if (index > 0) expect(section.timeMs, entry.title).toBeGreaterThan(sections[index - 1].timeMs);
      });
      expect(sections[0].timeMs === 0).toBe(true); // the parser may write -0
      expect(notes[0].timeMs).toBeGreaterThanOrEqual(0);
    }
  });

  it('o id de um estudo não cai na faixa dos exercícios nem do repertório', () => {
    for (const entry of STUDY_CATALOG) {
      const id = studySongId(entry.code);
      expect(isStudySongId(id)).toBe(true);
      expect(isExerciseSongId(id)).toBe(false);
      expect(isRepertoireSongId(id)).toBe(false);
      expect(parseStudySongId(id)).toBe(entry.code);
      expect(studyBySongId(id)).toBe(entry);
    }
  });

  it('acha a parte de um estudo pelo id, como num recorde ou num desafio', () => {
    const part = findStudyPart(studySongId(0), 0);
    expect(part?.tab.title).toBe(STUDY_CATALOG[0].title);
    expect(findStudyPart(studySongId(0), 1)).toBe(null);
    expect(findStudyPart(studySongId(STUDY_CATALOG.length), 0)).toBe(null);
  });

  it('a vitrine da página inicial repete o que está no catálogo', () => {
    expect(STUDY_SHOWCASE.count).toBe(STUDY_CATALOG.length);
    for (const item of STUDY_SHOWCASE.featured) {
      const entry = STUDY_CATALOG[item.code];
      expect(item.title).toBe(entry.title);
      expect(item.level).toBe(entry.level);
      expect(item.seconds).toBe(entry.seconds);
      expect(item.description).toBe(entry.description);
    }
  });
});
