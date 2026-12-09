import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Library, Play, Trophy } from 'lucide-react';
import { STUDY_CATALOG, STUDY_FAMILIES, type StudyFamily } from '../content/studies/catalog';
import { formatStudyLength } from '../content/studies/showcase';
import type { GamePart } from '../context/gameSession';
import { LEVEL_NAMES, type ExerciseLevel } from '../services/exercises';
import { getPersonalBest } from '../services/records';
import { studyPart } from '../services/studies';
import { studySongId } from '../services/studyIds';
import { ScreenHeader } from './ScreenHeader';

// The studies: exercises played one after the other as a track of a few minutes. Same list for everyone, so each
// keeps a record and stars like a piece of the repertoire. They never count for the ranking.

export interface StudyLibraryProps {
  onPlay: (part: GamePart) => void;
  onExit: () => void;
}

type FamilyFilter = StudyFamily | 'todos';
type LevelFilter = ExerciseLevel | 0;

const FAMILY_ORDER: StudyFamily[] = ['rotina', 'caminho', 'completo', 'braco', 'suite'];
const LEVELS: ExerciseLevel[] = [1, 2, 3];

const Chips = <T extends string | number>({ legend, name, value, options, onChange }: {
  legend: string; name: string; value: T; options: { value: T; label: string }[]; onChange: (value: T) => void;
}) => (
  <fieldset className="min-w-0">
    <legend className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-300">{legend}</legend>
    <div className="flex flex-wrap gap-1.5">
      {options.map((option) => (
        <label key={String(option.value)} className="relative cursor-pointer">
          <input type="radio" name={name} checked={option.value === value} onChange={() => onChange(option.value)} className="peer sr-only" />
          <span className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-ink-700 bg-ink-900 px-3 text-sm font-semibold text-ink-200 transition hover:border-ink-500 peer-checked:border-signal-400 peer-checked:bg-signal-400 peer-checked:text-ink-950 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-signal-400">{option.label}</span>
        </label>
      ))}
    </div>
  </fieldset>
);

export const StudyLibrary: React.FC<StudyLibraryProps> = ({ onPlay, onExit }) => {
  const [family, setFamily] = useState<FamilyFilter>('todos');
  const [level, setLevel] = useState<LevelFilter>(0);
  const [error, setError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);

  const shown = useMemo(() => STUDY_CATALOG.filter((entry) =>
    (family === 'todos' || entry.family === family) && (level === 0 || entry.level === level)), [family, level]);

  const play = (code: number) => {
    setError(null);
    const entry = STUDY_CATALOG[code];
    try {
      onPlay(studyPart(entry));
    } catch {
      setError('Não foi possível montar o estudo. Tente outro ou use Reportar problema.');
    }
  };

  return (
    <main className="h-full overflow-y-auto overflow-x-hidden">
      <ScreenHeader title="Estudos" icon={Library} onExit={onExit} width="max-w-7xl" titleRef={heading}>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-300">
          {STUDY_CATALOG.length} faixas de 1 a 5 minutos feitas com os exercícios do PRGB, emendados sem parar. Cada uma tem recorde e estrelas, e uma plaquinha na pista avisa quando muda a parte.
        </p>
        <p className="mt-1 max-w-2xl text-xs leading-5 text-ink-300">Dá para tocar mais devagar ou mais rápido; o recorde de cada velocidade fica separado. Estudos não valem para o ranking.</p>
      </ScreenHeader>
      <div className="mx-auto max-w-7xl px-5 pb-10 sm:px-8">
        <div className="grid gap-5 rounded-2xl border border-ink-700 bg-ink-900/60 p-4">
          <Chips legend="Tipo" name="study-family" value={family} onChange={setFamily}
            options={[{ value: 'todos' as FamilyFilter, label: 'Todos' }, ...FAMILY_ORDER.map((id) => ({ value: id as FamilyFilter, label: STUDY_FAMILIES[id].name }))]} />
          {family !== 'todos' && <p className="-mt-3 text-xs leading-5 text-ink-300">{STUDY_FAMILIES[family].hint}</p>}
          <Chips legend="Nível" name="study-level" value={level} onChange={setLevel}
            options={[{ value: 0 as LevelFilter, label: 'Todos' }, ...LEVELS.map((value) => ({ value: value as LevelFilter, label: LEVEL_NAMES[value] }))]} />
        </div>
        {error && <p role="alert" className="mt-4 rounded-xl border border-miss/40 bg-miss/10 px-4 py-3 text-sm text-ink-100">{error}</p>}
        <p role="status" className="mt-4 text-sm text-ink-300">{shown.length === 1 ? '1 estudo' : `${shown.length} estudos`}</p>
        <ul className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {shown.map((entry) => {
            const best = getPersonalBest(studySongId(entry.code), 0, 1);
            return (
              <li key={entry.code}>
                <button type="button" onClick={() => play(entry.code)} aria-label={`Tocar o estudo ${entry.title}`}
                  className="card-print group flex min-h-40 w-full cursor-pointer flex-col p-4 pt-5 text-left ink-signal!">
                  <span className="eyebrow text-signal-300">{STUDY_FAMILIES[entry.family].name}</span>
                  <span className="mt-1 flex items-start justify-between gap-3">
                    <span className="font-display text-xl font-bold leading-snug text-ink-100">{entry.title}</span>
                    <span aria-hidden="true" className="relative z-10 flex size-10 shrink-0 items-center justify-center rounded-full border-2 border-signal-600 bg-ink-900 text-signal-300 transition group-hover:bg-signal-400 group-hover:text-ink-950">
                      <Play size={15} className="fill-current" />
                    </span>
                  </span>
                  <span className="mt-1.5 flex-1 text-sm leading-5 text-ink-300">{entry.description}</span>
                  <span className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-ink-300">
                    <span className="text-signal-300">{formatStudyLength(entry.seconds)}</span>
                    <span>{LEVEL_NAMES[entry.level]}</span>
                    <span>{entry.blocks.length} partes</span>
                    {best && <span className="flex items-center gap-1 text-amp-300"><Trophy size={12} aria-hidden="true" /> {best.score.toLocaleString('pt-BR')}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </main>
  );
};
