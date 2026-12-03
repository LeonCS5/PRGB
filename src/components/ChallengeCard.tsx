import React from 'react';
import { Loader2, Swords } from 'lucide-react';
import type { Challenge } from '../services/challenge';

export interface ChallengeCardProps {
  challenge: Challenge;
  isLoading: boolean;
  onAccept: () => void;
  onDismiss: () => void;
}

// Received through a ?desafio= link; the data is forgeable by design, so it's shown as the friend's claim
export const ChallengeCard: React.FC<ChallengeCardProps> = ({ challenge, isLoading, onAccept, onDismiss }) => {
  const who = challenge.nickname ?? 'Alguém';
  const song = challenge.trackName ? `${challenge.title} · ${challenge.trackName}` : challenge.title;
  return (
    <section aria-labelledby="challenge-title" className="poster poster-amp mb-7 flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center">
      <div className="min-w-0 flex-1">
        <p className="stamp text-amp-300"><Swords size={13} aria-hidden="true" /> Desafio recebido</p>
        <h2 id="challenge-title" className="mt-3 font-display text-lg font-bold leading-snug sm:text-xl">
          {who} fez {challenge.score.toLocaleString('pt-BR')} pontos ({challenge.accuracy}%) em {song}. Topa?
        </h2>
        {challenge.artist && <p className="mt-1 text-sm text-ink-300">{challenge.artist}</p>}
      </div>
      <div className="flex shrink-0 flex-wrap gap-3">
        <button type="button" onClick={onAccept} disabled={isLoading} aria-busy={isLoading} className="btn-ink">
          {isLoading && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}
          {isLoading ? 'Carregando música…' : 'Aceitar desafio'}
        </button>
        <button type="button" onClick={onDismiss} disabled={isLoading} className="btn-line">Agora não</button>
      </div>
    </section>
  );
};
