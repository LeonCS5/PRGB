// The few studies the home page shows, copied from catalog.ts so the first page does not load the whole catalog
// (studies.test.ts checks that they match). The rest load with the list.

import type { ExerciseLevel } from '../../services/exercises';
import type { StudyFamily } from './catalog';

export interface StudyCard {
  code: number;
  family: StudyFamily;
  level: ExerciseLevel;
  seconds: number;
  title: string;
  description: string;
}

export const STUDY_SHOWCASE: { count: number; featured: readonly StudyCard[] } = {
  count: 163,
  featured: [
    { code: 0, family: 'rotina', level: 1, seconds: 118, title: "Rotina do primeiro dia",
      description: "Cordas soltas, dois dedos, a primeira escala e os primeiros acordes." },
    { code: 4, family: 'rotina', level: 2, seconds: 88, title: "Rotina do blues",
      description: "Shuffle, pentatônica com blue note, frases e o blues de 12 compassos." },
    { code: 5, family: 'rotina', level: 2, seconds: 81, title: "Rotina do rock",
      description: "Palm mute, power chords, pentatônica e frases de rock." },
    { code: 131, family: 'caminho', level: 3, seconds: 99, title: "Pentatônica de Lá menor: as cinco posições",
      description: "Da posição 1 à 5, subindo o braço, e depois as cinco emendadas." }
  ]
};

/** A study's length as the lists show it: 1:58. */
export const formatStudyLength = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
