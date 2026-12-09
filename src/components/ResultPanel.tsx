import React, { useState } from 'react';
import { ListOrdered, Loader2, Star, Swords, Trophy } from 'lucide-react';
import { accuracyPercent, type ScoreState } from '../services/scoring';
import { MAX_STARS } from '../services/progress';
import type { Challenge } from '../services/challenge';
import type { GamePart, RankedSubmission, RunSummary } from '../context/gameSession';
import { useAudioSession } from '../context/AudioSessionContext';
import { useModals } from '../context/ModalsContext';
import { useRanking } from '../context/ranking';
import { isExerciseSongId } from '../services/exerciseIds';
import { isStudySongId } from '../services/studyIds';
import { sectionPercent, weakestSection, type SectionResult } from './studySections';
import { isRankableSongId } from '../services/rankable';
import { ChallengeSharePanel } from './ChallengeSharePanel';
import { ProgressSummary } from './ProgressSummary';

const formatPoints = (value: number) => value.toLocaleString('pt-BR');
const formatSpeed = (speed: number) => speed.toLocaleString('pt-BR') + '×';

const primaryButton = 'min-h-11 w-full cursor-pointer rounded-xl bg-amp-400 px-4 font-bold text-ink-950 transition hover:bg-amp-300';
const secondaryButton = 'flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-ink-600 px-4 text-sm font-semibold text-ink-100 transition hover:border-ink-400 hover:bg-ink-800';

// The three counts and, under them, how the run splits between them (the bar repeats the numbers: hidden from readers)
const JudgementCounts: React.FC<{ score: ScoreState }> = ({ score }) => {
  const items = [
    { label: 'Perfeito', value: score.perfect, color: 'text-hit', fill: 'bg-hit' },
    { label: 'Bom', value: score.good, color: 'text-near', fill: 'bg-near' },
    { label: 'Errou', value: score.miss, color: 'text-miss', fill: 'bg-miss' }
  ];
  return (
    <>
      <dl className="grid grid-cols-3 gap-2 font-mono text-center">
        {items.map((item) => (
          <div key={item.label}>
            <dt className="text-[0.6875rem] text-ink-300">{item.label}</dt>
            <dd className={'text-lg font-bold ' + item.color}>{item.value}</dd>
          </div>
        ))}
      </dl>
      <div aria-hidden="true" className="mt-2 flex h-1.5 gap-0.5 overflow-hidden rounded-full bg-ink-700">
        {items.map((item) => <div key={item.label} className={item.fill} style={{ flexGrow: item.value }} />)}
      </div>
    </>
  );
};

// One line on what to work on next, from the counts of this run only
const nextStep = ({ miss, good, perfect }: ScoreState): string => {
  if (miss > perfect + good) return 'Muitas notas passaram: toque a 0,75× ou repita só um trecho no modo treino.';
  if (miss > 0) return `${miss === 1 ? 'Ficou 1 nota' : `Ficaram ${miss} notas`} para acertar: o modo treino repete só o trecho difícil.`;
  if (good > perfect) return 'Nenhuma nota errada. Agora toque mais em cima da linha para virar Perfeito.';
  return 'Nenhuma nota errada. Experimente um pouco mais de velocidade ou o próximo passo da Trilha.';
};

const PersonalBestBanner: React.FC<{ summary: RunSummary; score: number }> = ({ summary, score }) => {
  const outcome = summary.personalBest;
  const speedNote = summary.speed !== 1 ? ` em ${formatSpeed(summary.speed)}` : '';
  if (summary.laps > 1 || summary.jumped || summary.speedChanged) {
    return (
      <div className="mt-4 text-xs text-ink-300">
        <p>{summary.section ? 'Treino de um trecho: não conta como recorde.' : summary.laps > 1 ? `Modo treino, ${summary.laps} voltas: não conta como recorde.` : summary.jumped ? 'Jogada com saltos não conta como recorde.' : 'Trocar a velocidade no meio da música ou usar o modo esperar não conta como recorde.'}</p>
        {outcome?.previous && <p className="mt-1">Seu recorde{speedNote}: <span className="font-mono text-ink-100">{formatPoints(outcome.previous.score)}</span></p>}
      </div>
    );
  }
  if (outcome?.isNew) {
    return (
      <div className="mt-3 rounded-full border border-amp-400/60 bg-amp-500/15 px-4 py-1.5">
        <p className="flex items-center justify-center gap-2 font-display text-xl font-bold text-amp-300"><Trophy size={20} aria-hidden="true" /> Novo recorde!</p>
        {outcome.previous && <p className="mt-1 text-xs text-ink-200">{formatPoints(score - outcome.previous.score)} pontos acima do anterior ({formatPoints(outcome.previous.score)}){speedNote}</p>}
        {!outcome.previous && summary.speed !== 1 && <p className="mt-1 text-xs text-ink-200">Recorde separado para a velocidade {formatSpeed(summary.speed)}</p>}
      </div>
    );
  }
  if (outcome?.previous) {
    const gap = outcome.previous.score - score;
    return (
      <p className="mt-5 text-sm text-ink-200">
        Seu recorde{speedNote}: <span className="font-mono font-bold text-amp-300">{formatPoints(outcome.previous.score)}</span>
        <span className="block text-xs text-ink-300">{gap === 0 ? 'Você igualou seu recorde.' : `Faltam ${formatPoints(gap)} pontos para igualar o recorde.`}</span>
      </p>
    );
  }
  return null;
};

const ChallengeVerdict: React.FC<{ challenge: Challenge; score: number; counts: boolean }> = ({ challenge, score, counts }) => {
  const rival = challenge.nickname ?? 'Seu amigo';
  let text = 'Para valer no desafio, toque a música inteira em 1×, sem saltos.';
  let color = 'text-ink-300';
  if (counts && score > challenge.score) {
    text = 'Você venceu o desafio!';
    color = 'text-hit';
  } else if (counts && score === challenge.score) {
    text = 'Empate! Mesma pontuação do desafio.';
    color = 'text-near';
  } else if (counts) {
    text = `Faltam ${formatPoints(challenge.score - score)} pontos para igualar o desafio.`;
    color = 'text-miss';
  }
  return (
    <div className="mt-5 rounded-xl border border-ink-700 bg-ink-850 px-4 py-3">
      <p className="text-xs text-ink-300">Desafio de {rival}: <span className="font-mono text-ink-100">{formatPoints(challenge.score)}</span> pontos</p>
      <p className={'mt-1 font-display text-lg font-bold ' + color}>{text}</p>
    </div>
  );
};

const RankedResult: React.FC<{ submission: RankedSubmission; onRetry: () => void }> = ({ submission, onRetry }) => {
  if (submission.status === 'sending') {
    return <p className="flex items-center justify-center gap-2 text-sm text-ink-300"><Loader2 size={16} className="animate-spin" aria-hidden="true" /> Enviando ao ranking…</p>;
  }
  if (submission.status === 'skipped') {
    return <p className="text-sm text-ink-200">{submission.reason === 'jumped' ? 'Jogada com saltos não vale para o ranking, por isso não foi enviada.' : 'Jogada com troca de velocidade não vale para o ranking, por isso não foi enviada.'}</p>;
  }
  if (submission.status === 'failed') {
    return (
      <>
        <p className="text-sm text-ink-100">{submission.message}</p>
        <p className="mt-1 text-xs text-ink-300">Sua pontuação não foi perdida: o resultado acima continua valendo neste navegador.</p>
        {submission.canRetry && <button type="button" onClick={onRetry} className="mt-2 min-h-11 cursor-pointer rounded-lg px-3 text-sm font-bold text-signal-300 underline hover:text-signal-200">Tentar enviar de novo</button>}
      </>
    );
  }
  if (!submission.result) {
    return (
      <>
        <p className="flex items-center justify-center gap-2 font-display text-base font-bold text-hit"><Trophy size={16} aria-hidden="true" /> Enviado ao ranking</p>
        <p className="mt-1 text-sm text-ink-200">Sua pontuação já estava no ranking. Veja a sua posição no placar.</p>
      </>
    );
  }
  const { personalBest, rankAll, rankWeek } = submission.result;
  return (
    <>
      <p className="flex items-center justify-center gap-2 font-display text-base font-bold text-hit"><Trophy size={16} aria-hidden="true" /> Enviado ao ranking</p>
      {personalBest && <p className="mt-1 text-sm font-semibold text-amp-300">Novo recorde no ranking!</p>}
      <p className="mt-1 font-mono text-sm text-ink-100">{personalBest ? 'Sua posição' : 'Sua melhor posição'}: {rankAll}º no geral · {rankWeek}º na semana</p>
    </>
  );
};

export interface ResultPanelProps {
  titleId: string;
  summary: RunSummary;
  parts: GamePart[];
  names: [string, string] | null; // duo only
  challenge: Challenge | null;
  initialShareOpen?: boolean;
  ranked?: RankedSubmission | null;
  onRetryRanked?: () => void;
  onPlayAgain: () => void;
  onChooseSong: () => void;
}

// How each block of a study went, with the weakest one first in line: that is the stretch to loop next time
const StudyParts: React.FC<{ results: readonly SectionResult[] }> = ({ results }) => {
  const played = results.filter((result) => result.total > 0);
  if (played.length < 2) return null;
  const weakest = weakestSection(played);
  return (
    <section aria-labelledby="study-parts-title" className="mt-3 rounded-2xl border border-ink-700 bg-ink-850 p-3 text-left">
      <h3 id="study-parts-title" className="text-xs font-semibold uppercase tracking-wider text-ink-300">Parte por parte</h3>
      {weakest && <p className="mt-1 text-sm text-ink-100">Para treinar: <strong className="text-near">{weakest.label}</strong> ({sectionPercent(weakest)}% de acertos). Use "Só o trecho" para repetir essa parte.</p>}
      <ol className="mt-2 grid gap-1">
        {played.map((result, index) => (
          <li key={index} className="flex items-center gap-3 text-sm">
            <span className="min-w-0 flex-1 truncate text-ink-200">{result.label}</span>
            <span className={'font-mono font-semibold ' + (result === weakest ? 'text-near' : result.hit === result.total ? 'text-hit' : 'text-ink-100')}>{sectionPercent(result)}%</span>
          </li>
        ))}
      </ol>
    </section>
  );
};

export const ResultPanel: React.FC<ResultPanelProps> = (props) =>
  props.names && props.parts.length > 1
    ? <DuoResult {...props} names={props.names} />
    : <SoloResult {...props} />;

const SoloResult: React.FC<ResultPanelProps> = ({ titleId, summary, parts, challenge, initialShareOpen = false, ranked = null, onRetryRanked, onPlayAgain, onChooseSong }) => {
  const { isConfigured, openLeaderboard } = useRanking();
  const [isSharing, setIsSharing] = useState(initialShareOpen);
  const { tab, partId } = parts[0];
  const score = summary.scores[0];
  const accuracy = accuracyPercent(score);
  // A challenge has no speed field, so only full 1× runs can be sent or answered
  const counts = summary.laps === 1 && !summary.jumped && !summary.speedChanged;
  const canChallenge = counts && summary.speed === 1;
  const isExercise = isExerciseSongId(tab.songId);
  const { audioEngine } = useAudioSession();
  const { setLatencyTestOpen } = useModals();
  // Mostly good and hardly any perfect, with nothing adjusted: the likely cause is the delay of the detection
  const suggestsLatencyTest = score.good >= 5 && score.perfect * 3 < score.good && audioEngine.getLatencyCompensationMs() === 0;

  if (isSharing && canChallenge) {
    return (
      <>
        <h2 id={titleId} className="sr-only">Resultado: {formatPoints(score.score)} pontos</h2>
        <ChallengeSharePanel isReply={challenge !== null} onBack={() => setIsSharing(false)}
          challenge={{ v: 1, songId: tab.songId, partId, title: tab.title, artist: tab.artist, trackName: tab.trackName, score: score.score, accuracy }} />
      </>
    );
  }

  return (
    <>
      <div className="result-stage">
        <p className="short:hidden"><span className="stamp stamp-in text-amp-300">MAIS UM RIFF NO CAMINHO</span></p>
        <h2 id={titleId} className="mt-2 short:mt-0">Prática concluída</h2>
        <p className="mt-1 text-sm text-ink-300">{tab.title} · {tab.trackName}{summary.speed !== 1 ? ` · ${formatSpeed(summary.speed)}` : ''}</p>
        {/* The same stars "Seu progresso" spells out below */}
        {summary.progress?.report.rated && summary.progress.report.ownContent && (
          <p aria-hidden="true" className="mt-2 flex items-end justify-center gap-2 short:mt-1">
            {Array.from({ length: MAX_STARS }, (_, index) => (
              <Star key={index} size={index === 1 ? 48 : 36} className={index < summary.progress!.report.stars ? 'star-won fill-amp-300 text-amp-300' : 'text-ink-500'} />
            ))}
          </p>
        )}
        <p className="result-score mt-2 short:mt-1">{formatPoints(score.score)}</p>
        <p className="mt-1 text-xs tracking-[0.3em] text-ink-300">PONTOS</p>
        <div aria-live="polite"><PersonalBestBanner summary={summary} score={score.score} /></div>
      </div>
      <div className="my-3 rounded-2xl border border-ink-700 bg-ink-850 p-3 short:p-3">
        <div className="flex items-center gap-4 border-b border-ink-700 pb-3 font-mono">
          <div className="meter" style={{ '--meter': accuracy } as React.CSSProperties}><div><p className="text-2xl font-bold text-hit">{accuracy}%</p><p className="text-[0.6875rem] text-ink-300">Precisão</p></div></div>
          <div className="flex-1"><p className="text-4xl font-bold text-signal-300">{score.maxCombo}</p><p className="text-xs text-ink-300">Max combo</p></div>
        </div>
        <div className="pt-3"><JudgementCounts score={score} /></div>
      </div>
      {!suggestsLatencyTest && <p className="rounded-xl border-l-4 border-signal-400 bg-signal-500/10 px-4 py-2 text-left text-sm leading-6 text-ink-100"><strong className="block text-xs uppercase tracking-wider text-signal-300">Para a próxima</strong>{nextStep(score)}</p>}
      {summary.sections && <StudyParts results={summary.sections} />}
      {summary.progress && <ProgressSummary progress={summary.progress} />}
      {challenge && <ChallengeVerdict challenge={challenge} score={score.score} counts={canChallenge} />}
      {suggestsLatencyTest && (
        <div className="mt-4 rounded-xl border border-signal-500/30 bg-signal-500/5 px-4 py-3 text-sm text-ink-200">
          <p>Muitos Bons e poucos Perfeitos? Pode ser o atraso do seu equipamento.</p>
          <button type="button" onClick={() => setLatencyTestOpen(true)} className="mt-1 min-h-11 cursor-pointer rounded-lg px-2 font-semibold text-signal-300 underline underline-offset-2 hover:text-signal-200">Fazer o teste de latência</button>
        </div>
      )}
      <div role="status" aria-live="polite" className={ranked ? 'mt-5 rounded-xl border border-ink-700 bg-ink-850 px-4 py-3' : ''}>
        {ranked && <RankedResult submission={ranked} onRetry={() => onRetryRanked?.()} />}
      </div>
      {/* The way to play again stays at hand while the player reads the result on a small screen */}
      <div className="sticky -bottom-5 z-10 mt-3 bg-ink-900 py-3 sm:-bottom-6">
        <button type="button" onClick={onPlayAgain} className={primaryButton}>Tocar de novo</button>
      </div>
      <div>
        <button type="button" onClick={onChooseSong} className={secondaryButton + ' mb-3'}>{isExercise ? 'Escolher outro exercício' : isStudySongId(tab.songId) ? 'Escolher outro estudo' : 'Escolher outra música'}</button>
        <div className="mb-3 flex flex-wrap gap-3">
        {isConfigured && isRankableSongId(tab.songId) && (
          <button type="button" onClick={() => openLeaderboard({ songId: tab.songId, partId, title: tab.title, trackName: tab.trackName })}
            className={secondaryButton + ' flex-1 basis-40'}>
            <ListOrdered size={16} aria-hidden="true" /> Ver ranking
          </button>
        )}
        {canChallenge ? (
          <button type="button" onClick={() => setIsSharing(true)} className={secondaryButton + ' flex-1 basis-40 border-amp-500/40! text-amp-300!'}>
            <Swords size={16} aria-hidden="true" /> {challenge ? 'Responder ao desafio' : 'Desafiar um amigo'}
          </button>
        ) : (
          <p className="basis-full text-xs text-ink-300">
            {counts ? `Desafios valem só na velocidade 1×. Toque em 1× para ${challenge ? 'responder' : 'desafiar um amigo'}.` : summary.section ? 'O treino de um trecho não vale para desafio.' : summary.laps > 1 ? 'O modo treino não vale para desafio.' : summary.jumped ? 'Jogada com saltos não vale para desafio.' : 'Jogada com troca de velocidade não vale para desafio.'}
          </p>
        )}
        </div>
      </div>
    </>
  );
};

const PLAYER_COLORS: [string, string] = ['text-player-1', 'text-player-2'];

const DuoResult: React.FC<ResultPanelProps & { names: [string, string] }> = ({ titleId, summary, parts, names, onPlayAgain, onChooseSong }) => {
  const [first, second] = summary.scores;
  const team = first.score + second.score;
  const leader = first.score === second.score ? null : first.score > second.score ? names[0] : names[1];
  return (
    <>
      <p className="font-mono text-xs tracking-widest text-amp-300">DUPLA NO MESMO COMPUTADOR</p>
      <h2 id={titleId} className="mt-3 font-display text-3xl font-bold">{isExerciseSongId(parts[0].tab.songId) ? 'Fim do exercício' : isStudySongId(parts[0].tab.songId) ? 'Fim do estudo' : 'Fim da música'}</h2>
      <p className="mt-2 text-sm text-ink-300">{parts[0].tab.title}</p>
      <p className="mt-6 font-mono text-5xl font-bold text-amp-300">{formatPoints(team)}</p><p className="mt-2 text-xs text-ink-300">PLACAR DA EQUIPE</p>
      <p className="mt-4 flex items-center justify-center gap-2 font-display text-lg font-bold text-ink-100">
        <Trophy size={18} className="text-amp-300" aria-hidden="true" /> {leader ? `${leader} fez mais pontos!` : 'Empate!'}
      </p>
      <div className="mt-5 grid gap-3 text-left sm:grid-cols-2">
        {[first, second].map((score, index) => (
          <section key={index} aria-label={names[index]} className="rounded-xl border border-ink-700 bg-ink-850 p-3">
            <p className={'truncate text-sm font-bold ' + PLAYER_COLORS[index]}>{names[index]}</p>
            <p className="truncate text-xs text-ink-300">{parts[index].tab.trackName}</p>
            <p className="mt-2 font-mono text-2xl font-bold text-ink-100">{formatPoints(score.score)}</p>
            <p className="mb-3 font-mono text-xs text-ink-300"><span className="text-hit">{accuracyPercent(score)}%</span> · max combo <span className="text-signal-300">{score.maxCombo}</span></p>
            <JudgementCounts score={score} />
          </section>
        ))}
      </div>
      <p className="mt-4 text-xs text-ink-300">Resultados em dupla não entram nos recordes pessoais deste navegador.</p>
      <div className="mt-5">
        <button type="button" onClick={onPlayAgain} className={primaryButton}>Tocar de novo</button>
        <button type="button" onClick={onChooseSong} className={secondaryButton + ' mt-3'}>Escolher outra música</button>
      </div>
    </>
  );
};
