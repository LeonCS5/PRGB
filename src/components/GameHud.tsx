import React from 'react';
import { accuracyPercent, type ScoreState } from '../services/scoring';
import type { PlayerSlot } from '../services/audioEngine';
import { useLatestPitch } from '../context/AudioSessionContext';
import { useGameplayAppearance } from '../appearance/useAppearance';
import { comboGlowStyle } from './hudGlow';
import { comboText } from './hudText';

const formatPoints = (value: number) => value.toLocaleString('pt-BR');

export interface SoloHudProps {
  score: ScoreState;
  goal?: number | null; // score of the accepted challenge
}

export const SoloHud: React.FC<SoloHudProps> = ({ score, goal }) => {
  const { effects } = useGameplayAppearance();
  // "30 · ×4": the count stays big and the multiplier becomes a tag beside it
  const [combo, multiplier] = comboText(score.combo).split(' · ');
  const accuracy = accuracyPercent(score);
  const value = 'mt-0.5 font-bold whitespace-nowrap phone-land:text-base! phone-land:leading-5! ';
  const normal = 'font-poster font-normal tracking-wide text-xl sm:text-2xl [@media(max-height:45rem)]:sm:text-xl ';
  return (
    <div className="mt-3 grid grid-cols-4 gap-3 border-t border-ink-700 pt-3 font-mono sm:grid-cols-[1.6fr_1.1fr_1fr_0.8fr] [@media(max-height:45rem)]:mt-1.5 [@media(max-height:45rem)]:gap-2 [@media(max-height:45rem)]:pt-1.5 short:mt-0! short:flex short:shrink-0 short:gap-4 short:border-t-0 short:pt-0! phone-land:gap-2.5!">
      {[
        { label: 'PONTUAÇÃO', value: formatPoints(score.score), look: 'font-poster font-normal tracking-wide text-amp-300 text-2xl leading-7 sm:text-4xl sm:leading-8 [@media(max-height:45rem)]:sm:text-2xl [@media(max-height:45rem)]:sm:leading-7' },
        { label: 'COMBO', value: combo, look: normal + 'text-near' },
        { label: 'PRECISÃO', value: accuracy + '%', look: normal + 'text-hit' },
        { label: 'MAX COMBO', value: score.maxCombo, look: normal + 'text-signal-300' }
      ].map(item => <div key={item.label} className="hud-cell relative">
        <p className="text-[0.6875rem] tracking-wider text-ink-300 phone-land:text-[0.5625rem] phone-land:tracking-normal">{item.label}</p>
        <p className={value + item.look} style={item.label === 'COMBO' ? comboGlowStyle(score.combo, effects) : undefined}>
          {item.value}
          {item.label === 'COMBO' && multiplier && <span className="ml-1 rounded bg-near px-1 text-xs text-ink-950 max-sm:ml-0.5"><span className="sr-only">multiplicador </span>{multiplier}</span>}
        </p>
        {item.label === 'PRECISÃO' && <span aria-hidden="true" className="hud-meter"><span style={{ width: `${accuracy}%` }} /></span>}
        {item.label === 'PONTUAÇÃO' && goal != null && <p className="truncate text-xs text-amp-200">Meta: {formatPoints(goal)}</p>}
      </div>)}
    </div>
  );
};

const PLAYER_TEXT_COLORS: [string, string] = ['text-player-1', 'text-player-2'];

const PlayerScore: React.FC<{ name: string; score: ScoreState; player: PlayerSlot }> = ({ name, score, player }) => (
  <div className={'min-w-0 ' + (player === 1 ? 'text-right' : '')}>
    <p className={'truncate text-[0.6875rem] font-bold tracking-wider sm:text-xs ' + PLAYER_TEXT_COLORS[player]}>{name}</p>
    <p className="mt-0.5 font-poster text-lg text-ink-100 sm:text-2xl phone-land:mt-0 phone-land:text-base!">{formatPoints(score.score)}</p>
    <p className="truncate text-[0.6875rem] text-ink-300 sm:text-xs">
      <span className="text-near">{comboText(score.combo)}</span> · <span className="text-hit">{accuracyPercent(score)}%</span>
    </p>
  </div>
);

export interface DuoHudProps {
  scores: ScoreState[];
  names: [string, string];
}

export const DuoHud: React.FC<DuoHudProps> = ({ scores, names }) => (
  <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-3 border-t border-ink-700 pt-3 font-mono [@media(max-height:31.25rem)]:mt-1 [@media(max-height:31.25rem)]:pt-1 phone-land:mt-0! phone-land:border-t-0 phone-land:pt-0! phone-land:leading-tight">
    <PlayerScore name={names[0]} score={scores[0]} player={0} />
    <div className="rounded-xl border border-amp-500/50 bg-amp-500/10 px-3 py-1 text-center shadow-glow-amp sm:px-8">
      <p className="text-[0.6875rem] tracking-wider text-amp-300">PLACAR DA EQUIPE</p>
      <p className="font-poster text-2xl text-amp-300 sm:text-3xl phone-land:text-lg!">{formatPoints(scores[0].score + scores[1].score)}</p>
    </div>
    <PlayerScore name={names[1]} score={scores[1]} player={1} />
  </div>
);

export interface LiveTunerProps {
  player?: PlayerSlot;
  label?: string;
}

export const LiveTuner: React.FC<LiveTunerProps> = ({ player = 0, label }) => {
  const latestPitch = useLatestPitch(player);
  return <div role="group" aria-label={label ? `Afinador de ${label}` : 'Afinador'} className="flex shrink-0 items-center gap-2 rounded-xl border border-signal-500/20 bg-signal-500/5 px-2 py-2 font-mono sm:px-4 phone-land:px-2!">
    {label && <span className={'text-[0.6875rem] font-bold ' + PLAYER_TEXT_COLORS[player]}>{label}</span>}
    <span className="font-poster text-lg text-signal-300">{latestPitch ? latestPitch.noteName : '--'}</span>
    <span className="hidden text-xs text-ink-300 sm:inline phone-land:hidden!">{latestPitch ? latestPitch.frequency + ' Hz' : 'Toque uma corda'}</span>
    {latestPitch && <span className={'size-2 rounded-full ' + (Math.abs(latestPitch.cents) <= 6 ? 'bg-hit' : 'bg-signal-400')} />}
  </div>;
};
