import React, { useState } from 'react';
import { Trophy } from 'lucide-react';
import { getHistory, getPersonalBest, type RunResult } from '../services/records';

const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const SHOWN = 20;

interface RecentRun {
  run: RunResult;
  isBest: boolean;
}

const readRecentRuns = (): RecentRun[] => getHistory(SHOWN).map((run) => ({
  run,
  isBest: getPersonalBest(run.songId, run.partId, run.speed)?.playedAt === run.playedAt
}));

// "Seus recordes" of the progress screen: the latest runs saved in this browser, with the best ones marked
export const LocalRecords: React.FC<{ onOpenExercises: () => void }> = ({ onOpenExercises }) => {
  const [runs] = useState(readRecentRuns);
  if (runs.length === 0) {
    return (
      <div className="poster mt-6 p-8 text-center">
        <Trophy size={40} className="mx-auto text-amp-300" aria-hidden="true" />
        <h2 className="title-poster mt-3 text-3xl">Nenhum recorde ainda</h2>
        <p className="mt-2 text-sm text-ink-300">Toque uma música ou um exercício até o fim: a jogada aparece aqui, só neste navegador.</p>
        <button type="button" onClick={onOpenExercises} className="btn-ink mt-5">Abrir os exercícios</button>
      </div>
    );
  }
  return (
    <section aria-labelledby="records-list-title" className="poster setlist mt-6 px-4 py-4 sm:px-6">
      <h2 id="records-list-title" className="title-poster text-3xl">Seus recordes</h2>
      <p className="mt-1 text-xs text-ink-300">Suas últimas jogadas neste navegador. O troféu marca o recorde pessoal de cada música, faixa e velocidade.</p>
      <ol className="mt-3">
        {runs.map(({ run, isBest }, index) => (
          <li key={run.playedAt + run.songId + run.partId} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-dashed border-ink-600 py-3">
            <span aria-hidden="true" className="setlist-number w-9 shrink-0">{String(index + 1).padStart(2, '0')}</span>
            <div className="min-w-0 flex-1 basis-40">
              <p className="truncate font-display text-base font-bold text-ink-100">{run.title}</p>
              <p className="truncate text-xs text-ink-300">{run.trackName}{run.speed !== 1 ? ` · ${run.speed.toLocaleString('pt-BR')}×` : ''} · <time dateTime={run.playedAt}>{dateFormat.format(new Date(run.playedAt))}</time></p>
            </div>
            <p className="flex items-baseline gap-2 font-mono">
              {isBest && <Trophy size={16} className="self-center text-amp-300" aria-label="Recorde pessoal" />}
              <span className="title-poster text-2xl text-amp-300">{run.score.toLocaleString('pt-BR')}</span>
              <span className="text-xs text-ink-300">pts · {run.accuracy}%</span>
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
};
