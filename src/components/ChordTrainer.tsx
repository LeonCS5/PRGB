import React, { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { Check, FlaskConical, Grid3x3, Pause, Play, SkipForward, Square, Timer, Trophy } from 'lucide-react';
import { ChordDiagram } from './ChordDiagram';
import { useAudioSession } from '../context/AudioSessionContext';
import { GUIDED_GATE_RMS } from '../services/detection/guidedDetector';
import { CHORD_WINDOW, ChordMatcher } from '../services/detection/chordMatch';
import { CHALLENGE_SECONDS, loadChordRecords, saveChordRun, type ChordRecords } from '../services/chordRecords';
import {
  ChordRecognizer, DEFAULT_CONFIG, DIFFICULTIES, GROUP_LABELS, TRAINER_CHORDS, chordHeard, countdownLeft, elapsedMs, finishRun, newRun,
  pauseRun, resumeRun, skipChord, summarize, tickRun, timeLeftMs,
  type ChordGroup, type TrainerConfig, type TrainerRun
} from '../services/chordTrainer';
import { ScreenHeader } from './ScreenHeader';

// "Treino de acordes": a chord appears with its diagram, the player plays it, and the next one comes. Two ways: training
// (no clock) and a timed challenge. What the sound can prove about a chord is said on the screen (CHORD_PROOF_TEXT).

export interface ChordTrainerProps {
  onExit: () => void;
  onOpenAudioSettings: () => void;
  onRunChange?: (running: boolean) => void; // a run takes the whole screen: the site menu steps aside
}

const card = 'poster';
const btn = 'flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition';
const btnPrimary = `${btn} bg-amp-400 text-ink-950 hover:bg-amp-300 disabled:cursor-not-allowed disabled:opacity-50`;
const btnGhost = `${btn} border border-ink-600 text-ink-100 hover:border-ink-400 hover:bg-ink-800`;

// Said on the setup screen and in the guide: only what the harness showed (AGENTS.md, Rodada 28)
export const CHORD_PROOF_TEXT = 'O PRGB escuta as notas do acorde pelo espectro do som: confere se cada nota dele está soando (a terça, que separa maior de menor, e a sétima também) e se não há nota de fora. Isso foi medido só com cordas sintetizadas, não com uma guitarra de verdade. Um acorde que contém todas as notas pedidas mais uma nota grave pode ser aceito (Am7 no lugar de C, G7M no lugar de G). Se um acorde não for reconhecido, ou for aceito errado, use "Pular" e conte em "Reportar problema" (rodapé da página inicial), dizendo o acorde pedido e o que você tocou.';

const formatClock = (ms: number): string => {
  const total = Math.ceil(ms / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};
const formatSeconds = (ms: number): string => `${(ms / 1000).toFixed(1).replace('.', ',')} s`;

const ToggleChip: React.FC<{ pressed: boolean; onClick: () => void; children: React.ReactNode; className?: string }> = ({ pressed, onClick, children, className = '' }) => (
  <button type="button" aria-pressed={pressed} onClick={onClick}
    className={`min-h-11 cursor-pointer rounded-xl border px-3 text-sm font-semibold transition ${pressed ? 'border-amp-400 bg-amp-500/15 text-amp-200' : 'border-ink-600 text-ink-200 hover:border-ink-400'} ${className}`}>
    {children}
  </button>
);

export const ChordTrainer: React.FC<ChordTrainerProps> = ({ onExit, onOpenAudioSettings, onRunChange }) => {
  const { audioEngine, isAudioRunning, startAudio, audioError, audioOptions, changeAudioOptions } = useAudioSession();
  const [config, setConfig] = useState<TrainerConfig>(DEFAULT_CONFIG);
  const [run, setRun] = useState<TrainerRun | null>(null);
  const [clock, setClock] = useState(() => performance.now());
  const [records, setRecords] = useState<ChordRecords>(() => loadChordRecords());
  const [newRecord, setNewRecord] = useState(false);
  const [listening, setListening] = useState<'ok' | 'no-detector'>('ok');
  const runRef = useRef<TrainerRun | null>(null);
  const matcherRef = useRef<ChordMatcher | null>(null);
  const recognizer = useRef(new ChordRecognizer());
  const lastShown = useRef(-1);
  const headingRef = useRef<HTMLHeadingElement>(null);

  const isSetup = run === null;
  useEffect(() => { headingRef.current?.focus(); }, [isSetup]);

  // The detector's second, wider analyser exists only while something asks for it (as the game does)
  useEffect(() => {
    audioEngine.setGuidedActive(true, CHORD_WINDOW);
    return () => audioEngine.setGuidedActive(false);
  }, [audioEngine]);

  // Every change of the run goes through here, so the best mark is saved once, the moment a challenge ends
  const commit = useCallback((next: TrainerRun | null) => {
    const previous = runRef.current;
    runRef.current = next;
    setRun(next);
    if (next && next.phase === 'result' && previous?.phase !== 'result' && next.config.mode === 'desafio') {
      // Only a challenge played to the end can be a best: leaving early is not a faster 30 seconds
      const finished = next.endedMs >= next.config.seconds * 1000;
      const summary = summarize(next);
      const isRecord = finished && summary.chords > 0 && saveChordRun(next.config.seconds, { chords: summary.chords, bestStreak: summary.bestStreak, avgChangeMs: summary.avgChangeMs }, Date.now());
      setNewRecord(isRecord);
      setRecords(loadChordRecords());
    }
  }, []);

  const begin = () => {
    setNewRecord(false);
    recognizer.current.show(0);
    commit(newRun(config, performance.now()));
  };

  const leaveRun = () => {
    const current = runRef.current;
    if (current && current.phase !== 'result') commit(finishRun(current, performance.now()));
  };

  // One loop for the clock, the countdown and the listening: the chord is judged once per analysis tick of the engine
  const active = run !== null && run.phase !== 'result';
  const reportRun = useEffectEvent((running: boolean) => onRunChange?.(running));
  useEffect(() => { reportRun(active); }, [active]);
  useEffect(() => {
    if (!active) return;
    let frame = 0;
    const loop = () => {
      const now = performance.now();
      let current = runRef.current;
      if (current) {
        const before = current;
        current = tickRun(current, now, Math.random);
        if (before.phase === 'ready' && current.phase === 'playing') {
          lastShown.current = current.current;
          recognizer.current.show(audioEngine.getGuidedDetector(0)?.attackId ?? 0);
        }
        const detector = current.phase === 'playing' && current.pausedAt === null ? audioEngine.getGuidedDetector(0) : null;
        if (current.phase === 'playing' && current.pausedAt === null) {
          setListening((state) => {
            const next = detector ? 'ok' : 'no-detector';
            return state === next ? state : next;
          });
        }
        if (detector && detector.tickId > 0 && detector.rms >= GUIDED_GATE_RMS) {
          const chord = current.chords[current.current];
          // Made when the first reading comes: the sample rate is the detector's, and it is not known before the audio runs
          matcherRef.current ??= new ChordMatcher(detector.sampleRate, detector.window.length);
          const verdict = matcherRef.current.read(detector.window, chord.voicing.notes.map((n) => n.midi)).verdict;
          if (recognizer.current.feed(detector.tickId, verdict, detector.attackId)) {
            current = chordHeard(current, now, Math.random);
            recognizer.current.show(detector.attackId);
          }
        } else if (detector) {
          recognizer.current.feed(detector.tickId, 'absent', detector.attackId);
        }
        if (current !== before) commit(current);
      }
      setClock((previous) => (now - previous >= 100 ? now : previous));
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [active, audioEngine, commit]);

  const toggleChord = (id: string) => setConfig((c) => {
    const has = c.chordIds.includes(id);
    return { ...c, chordIds: has ? c.chordIds.filter((other) => other !== id) : [...c.chordIds, id] };
  });
  const chosenCount = TRAINER_CHORDS.filter((chord) => config.chordIds.includes(chord.id)).length;
  const difficultyId = DIFFICULTIES.find((d) => d.chordIds.length === chosenCount && d.chordIds.every((id) => config.chordIds.includes(id)))?.id;
  const canStart = chosenCount >= 2 && isAudioRunning && audioOptions.guidedDetection;

  const header = (lead?: React.ReactNode) => (
    <ScreenHeader title="Treino de acordes" icon={Grid3x3} onExit={() => { leaveRun(); onExit(); }} width={lead ? 'max-w-4xl' : 'max-w-3xl'} titleRef={headingRef}
      badge={<span className="flex items-center gap-1 rounded-full bg-near/15 px-2.5 py-1 font-sans text-xs font-bold tracking-normal normal-case text-near [text-shadow:none]"><FlaskConical size={13} aria-hidden="true" /> Experimental</span>}>
      {lead}
    </ScreenHeader>
  );

  if (run === null) {
    return (
      <main className="h-full overflow-y-auto overflow-x-hidden" aria-label="Treino de acordes">
        {header(<>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-300">
            Um acorde aparece na tela, com o desenho no braço. Toque o acorde e, quando o PRGB o reconhecer, vem o próximo. No Treino você vai no seu ritmo; no Desafio há um cronômetro e o jogo conta quantos acordes você acerta.
          </p>
        </>)}
        <div className="mx-auto max-w-4xl px-5 pb-6 sm:px-8">

          {!isAudioRunning && (
            <div className={`${card} mt-5 flex flex-wrap items-center gap-3 p-4`} role="status">
              <p className="min-w-0 flex-1 text-sm text-ink-200 max-sm:basis-full">A guitarra ainda não está conectada. {audioError ?? 'Conecte para o PRGB poder ouvir os acordes.'}</p>
              <button type="button" className={btnPrimary} onClick={() => void startAudio()}>Conectar guitarra</button>
              <button type="button" className={btnGhost} onClick={onOpenAudioSettings}>Painel de áudio</button>
            </div>
          )}
          {isAudioRunning && !audioOptions.guidedDetection && (
            <div className={`${card} mt-5 flex flex-wrap items-center gap-3 p-4`} role="status">
              <p className="min-w-0 flex-1 text-sm text-ink-200 max-sm:basis-full">O Treino de acordes usa a "Detecção guiada", que está desligada em Áudio.</p>
              <button type="button" className={btnPrimary} onClick={() => void changeAudioOptions({ guidedDetection: true })}>Ligar a detecção guiada</button>
            </div>
          )}

          <section className={`${card} poster-amp mt-5 p-4 sm:p-6`} aria-labelledby="modo">
            <h2 id="modo" className="title-poster text-2xl text-ink-100">Como treinar</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <ToggleChip pressed={config.mode === 'treino'} onClick={() => setConfig({ ...config, mode: 'treino' })} className="text-left">
                <span className="block font-bold">Treino</span><span className="block text-xs font-normal text-ink-300">Sem cronômetro, no seu ritmo.</span>
              </ToggleChip>
              <ToggleChip pressed={config.mode === 'desafio'} onClick={() => setConfig({ ...config, mode: 'desafio' })} className="text-left">
                <span className="block font-bold">Desafio</span><span className="block text-xs font-normal text-ink-300">Cronômetro: quantos acordes você troca no tempo.</span>
              </ToggleChip>
            </div>
            {config.mode === 'desafio' && (
              <fieldset className="mt-4">
                <legend className="text-xs font-bold uppercase tracking-wider text-ink-300">Tempo</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {CHALLENGE_SECONDS.map((seconds) => (
                    <ToggleChip key={seconds} pressed={config.seconds === seconds} onClick={() => setConfig({ ...config, seconds })}>{seconds} s</ToggleChip>
                  ))}
                </div>
              </fieldset>
            )}
            <fieldset className="mt-4">
              <legend className="text-xs font-bold uppercase tracking-wider text-ink-300">Ordem</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                <ToggleChip pressed={config.order === 'random'} onClick={() => setConfig({ ...config, order: 'random' })}>Aleatória (sem repetir o mesmo)</ToggleChip>
                <ToggleChip pressed={config.order === 'sequence'} onClick={() => setConfig({ ...config, order: 'sequence' })}>Em sequência</ToggleChip>
              </div>
            </fieldset>
          </section>

          <section className={`${card} mt-7 p-4 sm:p-6`} aria-labelledby="acordes">
            <h2 id="acordes" className="title-poster text-2xl text-ink-100">Quais acordes</h2>
            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Dificuldade">
              {DIFFICULTIES.map((d) => (
                <ToggleChip key={d.id} pressed={difficultyId === d.id} onClick={() => setConfig({ ...config, chordIds: d.chordIds })}>
                  {d.label}<span className="ml-2 hidden text-xs font-normal text-ink-300 sm:inline">{d.description}</span>
                </ToggleChip>
              ))}
            </div>
            {(Object.keys(GROUP_LABELS) as ChordGroup[]).map((group) => (
              <fieldset key={group} className="mt-4">
                <legend className="text-xs font-bold uppercase tracking-wider text-ink-300">{GROUP_LABELS[group]}</legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {TRAINER_CHORDS.filter((chord) => chord.group === group).map((chord) => (
                    <ToggleChip key={chord.id} pressed={config.chordIds.includes(chord.id)} onClick={() => toggleChord(chord.id)} className="min-w-14 font-mono">{chord.label}</ToggleChip>
                  ))}
                </div>
              </fieldset>
            ))}
            <p className="mt-3 text-xs text-ink-300">{chosenCount} {chosenCount === 1 ? 'acorde escolhido' : 'acordes escolhidos'}{chosenCount < 2 ? ': escolha pelo menos 2.' : '.'}</p>
          </section>

          <p className="mt-4 rounded-lg border-l-4 border-near bg-near/5 px-4 py-3 text-xs leading-5 text-ink-300">{CHORD_PROOF_TEXT}</p>

          {/* Stays at hand while the player picks chords: the list is taller than the screen */}
          <div className="sticky bottom-0 z-10 -mx-2 mt-5 flex flex-wrap items-center gap-3 border-t border-ink-700 bg-ink-950/95 px-2 py-3 backdrop-blur">
            <button type="button" className={btnPrimary} disabled={!canStart} onClick={begin}>
              <Play size={16} className="fill-current" aria-hidden="true" /> {config.mode === 'desafio' ? `Começar o desafio de ${config.seconds} s` : 'Começar o treino'}
            </button>
            {!canStart && <span className="text-xs text-ink-300">{!isAudioRunning ? 'Conecte a guitarra para começar.' : !audioOptions.guidedDetection ? 'Ligue a detecção guiada.' : 'Escolha pelo menos 2 acordes.'}</span>}
          </div>

          <section className={`${card} mt-8 p-4`} aria-labelledby="marcas">
            <h2 id="marcas" className="title-poster flex items-center gap-2 text-2xl text-ink-100"><Trophy size={20} className="text-amp-300" aria-hidden="true" /> Suas melhores marcas do desafio</h2>
            <ul className="mt-3 grid gap-2 sm:grid-cols-3">
              {CHALLENGE_SECONDS.map((seconds) => {
                const best = records[seconds];
                return (
                  <li key={seconds} className="rounded-xl border border-ink-700 px-3 py-2 text-sm">
                    <span className="block font-bold text-ink-100">{seconds} s</span>
                    {best
                      ? <span className="block text-xs text-ink-300">{best.chords} acordes · sequência de {best.bestStreak} · troca média de {formatSeconds(best.avgChangeMs)}</span>
                      : <span className="block text-xs text-ink-300">Ainda sem marca.</span>}
                  </li>
                );
              })}
            </ul>
            <p className="mt-3 text-xs text-ink-300">As marcas ficam só neste navegador e não valem para o ranking.</p>
          </section>
        </div>
      </main>
    );
  }

  const now = clock;
  const currentChord = run.chords[run.current];
  const nextPreview = run.config.order === 'sequence' ? run.chords[(run.current + 1) % run.chords.length] : null;

  if (run.phase === 'result') {
    const summary = summarize(run);
    return (
      <main className="h-full overflow-y-auto overflow-x-hidden" aria-label="Resultado do treino de acordes">
        {header()}
        <div className="mx-auto max-w-3xl px-5 pb-10 sm:px-8">
          <section className={`${card} mt-6 p-5`} aria-labelledby="resultado">
            <h2 id="resultado" className="title-poster text-4xl text-ink-100">{run.config.mode === 'desafio' ? 'Tempo esgotado' : 'Treino encerrado'}</h2>
            {newRecord && <p className="mt-2 flex items-center gap-2 text-sm font-bold text-hit" role="status"><Trophy size={16} aria-hidden="true" /> Nova melhor marca para {run.config.seconds} s.</p>}
            <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Acordes" value={String(summary.chords)} />
              <Stat label="Maior sequência" value={String(summary.bestStreak)} />
              <Stat label="Troca média" value={summary.chords ? formatSeconds(summary.avgChangeMs) : '--'} />
              <Stat label="Troca mais rápida" value={summary.chords ? formatSeconds(summary.fastestChangeMs) : '--'} />
              <Stat label="Pulados" value={String(summary.skips)} />
              <Stat label="Trocas por minuto" value={summary.perMinute ? String(summary.perMinute).replace('.', ',') : '--'} />
              <Stat label="Tempo" value={formatClock(Math.max(1, run.endedMs))} />
            </dl>
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" className={btnPrimary} onClick={begin}><Play size={16} className="fill-current" aria-hidden="true" /> Jogar de novo</button>
              <button type="button" className={btnGhost} onClick={() => commit(null)}>Mudar a configuração</button>
              <button type="button" className={btnGhost} onClick={onExit}>Voltar ao início</button>
            </div>
          </section>
        </div>
      </main>
    );
  }

  if (run.phase === 'ready') {
    const left = Math.ceil(countdownLeft(run, now) / 1000);
    return (
      <main className="flex h-full flex-col items-center justify-center gap-4 px-4 text-center" aria-label="Treino de acordes">
        <p className="text-sm text-ink-300" role="status">Prepare a guitarra. O primeiro acorde aparece quando a contagem acabar.</p>
        <p className="title-poster misprint text-9xl text-amp-400" aria-hidden="true">{left}</p>
        <button type="button" className={btnGhost} onClick={() => commit(null)}>Cancelar</button>
      </main>
    );
  }

  const isChallenge = run.config.mode === 'desafio';
  const left = timeLeftMs(run, now);
  const paused = run.pausedAt !== null;
  const summary = summarize({ ...run, endedMs: elapsedMs(run, now) });
  const lowTime = left !== null && left <= 10_000;
  const milestone = left === null ? '' : left <= 10_000 ? 'Faltam 10 segundos.' : left <= 30_000 && run.config.seconds > 30 ? 'Faltam 30 segundos.' : '';

  return (
    <main className="flex h-full flex-col overflow-y-auto overflow-x-hidden px-4 pb-4 pt-3 sm:px-8" aria-label="Treino de acordes em andamento">
      {/* One short announcement per chord and at the milestones of a challenge: never one per second */}
      <p className="sr-only" role="status">{paused ? 'Pausado.' : `Toque ${currentChord.label}. ${milestone}`}</p>
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-wrap gap-2 text-sm">
          <span className="rounded-xl border border-ink-700 bg-ink-900 px-3 py-2"><span className="text-xs text-ink-300">Acordes </span><span className="font-mono font-bold text-ink-100">{summary.chords}</span></span>
          <span className="rounded-xl border border-ink-700 bg-ink-900 px-3 py-2"><span className="text-xs text-ink-300">Sequência </span><span className="font-mono font-bold text-ink-100">{run.streak}</span></span>
          {!isChallenge && summary.perMinute > 0 && (
            <span className="rounded-xl border border-ink-700 bg-ink-900 px-3 py-2"><span className="text-xs text-ink-300">Trocas/min </span><span className="font-mono font-bold text-ink-100">{String(summary.perMinute).replace('.', ',')}</span></span>
          )}
        </div>
        {isChallenge && left !== null && (
          <div role="timer" aria-label="Tempo restante" className={`flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2 font-mono text-xl font-bold ${lowTime ? 'border-miss text-miss' : 'border-ink-600 text-ink-100'}`}>
            <Timer size={18} aria-hidden="true" /> {formatClock(left)}
          </div>
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 text-center">
        <p className="text-xs font-bold uppercase tracking-wider text-ink-300">{paused ? 'Pausado' : 'Toque este acorde'}</p>
        <p className="title-poster misprint text-7xl text-amp-400 sm:text-9xl [@media(max-height:31.25rem)]:text-5xl" aria-hidden="true">{currentChord.label}</p>
        <ChordDiagram voicing={currentChord.voicing} barre={currentChord.group === 'pestana'} className="h-[28vh] max-h-56 min-h-24 w-auto" />
        {nextPreview && <p className="text-sm text-ink-300">Depois: <span className="font-mono font-bold text-ink-100">{nextPreview.label}</span></p>}
        {listening === 'no-detector' && <p className="text-sm text-near" role="alert">Sem leitura de áudio: confira se a guitarra está conectada e se a detecção guiada está ligada.</p>}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        {paused
          ? <button type="button" className={btnPrimary} onClick={() => { recognizer.current.show(audioEngine.getGuidedDetector(0)?.attackId ?? 0); commit(resumeRun(run, performance.now())); }}><Play size={16} className="fill-current" aria-hidden="true" /> Continuar</button>
          : <button type="button" className={btnGhost} onClick={() => commit(pauseRun(run, performance.now()))}><Pause size={16} aria-hidden="true" /> Pausar</button>}
        <button type="button" className={btnGhost} disabled={paused} onClick={() => commit(skipChord(run, performance.now(), Math.random))}><SkipForward size={16} aria-hidden="true" /> Pular</button>
        <button type="button" className={btnGhost} onClick={() => commit(finishRun(run, performance.now()))}>
          {isChallenge ? <><Square size={14} aria-hidden="true" /> Encerrar</> : <><Check size={16} aria-hidden="true" /> Terminar o treino</>}
        </button>
      </div>
    </main>
  );
};

const Stat: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="rounded-xl border border-ink-700 px-3 py-2">
    <dt className="text-xs text-ink-300">{label}</dt>
    <dd className="title-poster text-3xl text-amp-300">{value}</dd>
  </div>
);

export default ChordTrainer;
