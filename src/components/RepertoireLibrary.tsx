import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Library, Music, Play } from 'lucide-react';
import { STUDY_SHOWCASE } from '../content/studies/showcase';
import { SONG_CATALOG } from '../content/songs';
import type { GamePart } from '../context/gameSession';
import { getPersonalBest } from '../services/records';
import { SPEED_OPTIONS } from '../context/sessionSettings';
import { LEVEL_NAMES } from '../services/exercises';
import { isRankableSongId } from '../services/rankable';
import { songSongId } from '../services/songIds';
import { findSongPart, ORIGINAL_COMPOSER } from '../services/songs';
import { ScreenHeader } from './ScreenHeader';
import { CoverArt } from './poster';

export interface RepertoireLibraryProps {
  onPlay: (part: GamePart) => void;
  onExit: () => void;
  onOpenStudies?: () => void;
}

const SLEEVES = ['sleeve-6', 'sleeve-4', 'sleeve-2', 'sleeve-1', 'sleeve-5', 'sleeve-3'];

export const RepertoireLibrary: React.FC<RepertoireLibraryProps> = ({ onPlay, onExit, onOpenStudies }) => {
  const [loadingId, setLoadingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
    return () => { request.current += 1; };
  }, []);

  const play = async (songId: number) => {
    const token = ++request.current;
    setLoadingId(songId);
    setError(null);
    try {
      const part = await findSongPart(songId, 0);
      if (token !== request.current) return;
      if (!part) throw new Error('unavailable');
      onPlay(part);
    } catch {
      if (token === request.current) setError('Não foi possível carregar a peça. Tente tocar novamente.');
    } finally {
      if (token === request.current) setLoadingId(null);
    }
  };

  return (
    <main className="h-full overflow-y-auto overflow-x-hidden">
      <ScreenHeader title="Repertório" icon={Music} onExit={onExit} width="max-w-7xl" titleRef={heading}>
        <p className="mt-2 text-sm leading-6 text-ink-300">Domínio público e originais — arranjo PRGB</p>
        {SONG_CATALOG.some(({ info }) => info.reviewed !== true) && (
          <p className="mt-1 max-w-2xl text-xs leading-5 text-ink-300">Peças marcadas como em revisão podem ter notas erradas. Se achar uma, use Reportar problema.</p>
        )}
      </ScreenHeader>
      <div className="mx-auto max-w-7xl px-5 pb-10 sm:px-8">
        {onOpenStudies && (
          <button type="button" onClick={onOpenStudies} className="poster poster-signal mt-2 flex w-full cursor-pointer items-center gap-4 p-4 text-left">
            <Library size={28} aria-hidden="true" className="shrink-0 text-signal-300" />
            <span className="min-w-0 flex-1">
              <span className="block font-display text-xl font-bold text-ink-100">Estudos: {STUDY_SHOWCASE.count} faixas feitas de exercícios</span>
              <span className="block text-sm leading-5 text-ink-300">Escalas, técnicas, acordes e frases emendados em faixas de 1 a 5 minutos, com recorde e estrelas.</span>
            </span>
            <ArrowRight size={20} aria-hidden="true" className="shrink-0 text-signal-300" />
          </button>
        )}
        {error && <p role="alert" className="mt-4 rounded-xl border border-miss/40 bg-miss/10 px-4 py-3 text-sm text-ink-100">{error}</p>}
        <p role="status" className="mt-3 min-h-5 text-sm text-ink-300">{loadingId !== null ? 'Carregando peça…' : ''}</p>
        <div className="mt-2 grid gap-7 sm:grid-cols-2 xl:grid-cols-3">
          {SONG_CATALOG.map(({ info }, index) => (
            <article key={info.code} className="poster flex min-w-0 flex-col p-5">
              <p aria-hidden="true" className={`sleeve ${SLEEVES[index % SLEEVES.length]} -mx-5 -mt-5 mb-4 rounded-t-[inherit]`}>
                <CoverArt variant={index} />
                <span>{String(index + 1).padStart(2, '0')}</span>
              </p>
              <h2 className="title-poster text-3xl">{info.title}</h2>
              <p className="mt-1 text-sm text-ink-200">{info.composer}</p>
              <p className="mt-1 text-xs text-ink-300">{info.composerDeathYear === null ? (info.composer === ORIGINAL_COMPOSER ? 'Obra original do PRGB' : 'Melodia tradicional, domínio público') : `Domínio público (autor faleceu em ${info.composerDeathYear})`}</p>
              <p className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                <span className="rounded-full border border-ink-700 bg-ink-850 px-2.5 py-1 text-ink-200">{`${LEVEL_NAMES[info.level]} · ${info.bpm} bpm`}</span>
                {info.reviewed !== true && <span className="rounded-full border border-near/40 bg-near/10 px-2.5 py-1 font-semibold text-near">Em revisão</span>}
              </p>
              {info.parts.map((part, partIndex) => {
                const songId = songSongId(info.code, part.code);
                const bests = [...SPEED_OPTIONS].reverse().flatMap((speed) => {
                  const best = getPersonalBest(songId, 0, speed);
                  return best ? [best] : [];
                });
                return (
                  <div key={part.code} className={partIndex === 0 ? 'mt-auto pt-4' : 'mt-4'}>
                    <p className={`mb-2 text-xs font-semibold ${isRankableSongId(songId) ? 'text-hit' : 'text-ink-300'}`}>{isRankableSongId(songId) ? 'Vale para o ranking' : 'Só recorde pessoal'}</p>
                    {bests.map((best) => <p key={best.speed} className="mb-2 font-mono text-sm text-amp-300">Recorde a {best.speed.toLocaleString('pt-BR')}×: {best.score.toLocaleString('pt-BR')} pontos</p>)}
                    <button type="button" disabled={loadingId !== null} onClick={() => void play(songId)}
                      aria-label={`Tocar ${info.title} — ${part.name}`}
                      className="btn-ink w-full">
                      <Play size={16} className="fill-current" aria-hidden="true" /> {loadingId === songId ? 'Carregando…' : `Tocar ${part.name}`}
                    </button>
                  </div>
                );
              })}
            </article>
          ))}
        </div>
      </div>
    </main>
  );
};
