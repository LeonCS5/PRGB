import React, { useState } from 'react';
import { History, Trophy } from 'lucide-react';
import { getHistory, getPersonalBest, type RunResult } from '../services/records';
import { LocalDataControls } from './LocalDataControls';

const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

interface RecentRun {
  run: RunResult;
  isBest: boolean;
}

const readRecentRuns = (): RecentRun[] => getHistory(5).map((run) => ({
  run,
  isBest: getPersonalBest(run.songId, run.partId, run.speed)?.playedAt === run.playedAt
}));

// Landing section, shown only once there is a history in this browser
export const LocalRecords: React.FC = () => {
  const [runs] = useState(readRecentRuns);
  if (runs.length === 0) return null;

  return (
    <section id="recordes" aria-labelledby="records-title" className="mx-auto max-w-7xl scroll-mt-20 px-5 sm:px-8 lg:px-12">
      <div className="rounded-2xl border border-ink-700 bg-ink-900 p-4 shadow-panel sm:p-5">
        <div className="flex items-center gap-3">
          <History size={20} className="text-amp-400" aria-hidden="true" />
          <h2 id="records-title" className="font-display text-xl font-bold tracking-tight">Seus recordes</h2>
        </div>
        <p className="mt-1 text-sm text-ink-300">Suas últimas jogadas neste navegador.</p>
        <ol className="mt-3 grid gap-x-8 border-y border-ink-700 lg:grid-cols-2 [&>li]:border-b [&>li]:border-ink-700 lg:[&>li:nth-last-child(-n+2)]:border-b-0 [&>li:last-child]:border-b-0">
          {runs.map(({ run, isBest }) => (
            <li key={run.playedAt + run.songId + run.partId} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink-100">{run.title}</p>
                <p className="truncate text-xs text-ink-300">{run.trackName}{run.speed !== 1 ? ` · ${run.speed.toLocaleString('pt-BR')}×` : ''}</p>
              </div>
              <p className="flex items-center gap-1.5 font-mono text-sm font-bold text-amp-300">
                {isBest && <Trophy size={14} aria-label="Recorde pessoal" />}
                {run.score.toLocaleString('pt-BR')} <span className="text-xs font-normal text-ink-300">pts · {run.accuracy}%</span>
              </p>
              <time dateTime={run.playedAt} className="w-full font-mono text-xs text-ink-300 sm:w-auto">{dateFormat.format(new Date(run.playedAt))}</time>
            </li>
          ))}
        </ol>
        <div className="mt-3">
          <LocalDataControls />
        </div>
      </div>
    </section>
  );
};
