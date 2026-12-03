import React from 'react';
import { PickBadge } from './poster';
import { CheckCircle2, ChevronRight, Circle, Loader2, Trophy } from 'lucide-react';
import { trackDetails } from './trackLabels';

export interface TrackOption {
  name: string;
  instrument: string;
  tuning: readonly number[];
  difficulty?: number;
  note?: string; // an extra line inside the card
}

export type TrackAccent = 'amp' | 'player-1' | 'player-2';

export interface TrackSelectorProps {
  tracks: readonly TrackOption[];
  labelledBy: string; // id of the heading that names the list
  onSelect: (index: number) => void;
  // Given (even as null): the cards are a choice that stays marked. Left out: each card is an action ("Carregar")
  selectedIndex?: number | null;
  actionLabel?: string;
  accent?: TrackAccent;
  disabled?: boolean;
  busyIndex?: number | null;
  bestScores?: readonly (number | undefined)[]; // personal best of each track
  renderAside?: (index: number) => React.ReactNode;
  className?: string;
}

const SELECTED: Record<TrackAccent, string> = {
  amp: 'border-amp-400 bg-amp-500/10',
  'player-1': 'border-player-1 bg-player-1/10',
  'player-2': 'border-player-2 bg-player-2/10'
};

const MARK: Record<TrackAccent, string> = { amp: 'text-amp-300', 'player-1': 'text-player-1', 'player-2': 'text-player-2' };

// The track cards of a song: the same list for the solo search, the local pair and the guest of an online room
const TRACK_INKS = ['text-string-6', 'text-string-4', 'text-string-2', 'text-string-1', 'text-string-5', 'text-string-3'];

export const TrackSelector: React.FC<TrackSelectorProps> = ({
  tracks, labelledBy, onSelect, selectedIndex, actionLabel = 'Carregar', accent = 'amp', disabled = false,
  busyIndex = null, bestScores, renderAside, className = ''
}) => {
  const isChoice = selectedIndex !== undefined;
  return (
    <div role="group" aria-labelledby={labelledBy} className={'space-y-2 ' + className}>
      {tracks.map((track, index) => {
        const isSelected = isChoice && selectedIndex === index;
        const isBusy = busyIndex === index;
        const best = bestScores?.[index];
        const spinner = <Loader2 size={18} className="animate-spin" aria-hidden="true" />;
        return (
          <div key={index} className="flex items-stretch gap-2">
            <button type="button" onClick={() => onSelect(index)} disabled={disabled}
              aria-pressed={isChoice ? isSelected : undefined} aria-busy={isBusy || undefined}
              className={'group flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl border p-3 max-sm:gap-2 max-sm:p-2.5 text-left transition disabled:cursor-wait '
                + (isSelected ? SELECTED[accent] : 'border-ink-800 bg-ink-900/80 hover:border-amp-500/60 hover:bg-ink-800')}>
              <PickBadge className={'size-9 max-sm:size-7 text-[0.75rem] ' + TRACK_INKS[index % TRACK_INKS.length]}>{index + 1}</PickBadge>
              <span className="min-w-0 flex-1">
                <span className="block break-words text-sm font-semibold text-ink-100 transition group-hover:text-amp-300">
                  {track.name || track.instrument}
                </span>
                <span className="block text-xs text-ink-400">{trackDetails(track)}</span>
                {track.note && <span className="mt-1 block text-xs font-semibold text-ink-200">{track.note}</span>}
                {best !== undefined && (
                  <span className="mt-1 flex items-center gap-1 font-mono text-xs text-amp-300">
                    <Trophy size={12} aria-hidden="true" /> Seu recorde: {best.toLocaleString('pt-BR')}
                  </span>
                )}
                <span className="sr-only">Faixa {index + 1}</span>
              </span>
              {isChoice ? (
                <span className={'shrink-0 ' + (isSelected ? MARK[accent] : 'text-ink-600')}>
                  {isBusy ? spinner : isSelected ? <CheckCircle2 size={20} aria-hidden="true" /> : <Circle size={20} aria-hidden="true" />}
                </span>
              ) : (
                <span className="flex shrink-0 items-center gap-2 text-xs font-semibold text-amp-400">
                  {isBusy ? spinner : <><span className="max-sm:sr-only">{actionLabel}</span> <ChevronRight size={16} aria-hidden="true" /></>}
                </span>
              )}
            </button>
            {renderAside?.(index)}
          </div>
        );
      })}
    </div>
  );
};

export const TrackSelectorSkeleton: React.FC = () => (
  <div role="status" className="space-y-2">
    <p className="flex items-center gap-2 text-xs text-ink-300">
      <Loader2 size={13} className="animate-spin" aria-hidden="true" /> Carregando faixas…
    </p>
    {[0, 1, 2].map((index) => <div key={index} aria-hidden="true" className="h-16 animate-pulse rounded-xl border border-ink-800 bg-ink-900/80" />)}
  </div>
);
