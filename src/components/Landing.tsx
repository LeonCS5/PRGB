import React, { useRef, useState } from 'react';
import {
  ArrowRight, Check, Grid3x3, Guitar, Heart, History, Infinity as InfinityIcon, Library, ListChecks, ListMusic,
  Loader2, Play, Route, Trophy, Users, Wifi, type LucideIcon
} from 'lucide-react';
import { SONG_CATALOG } from '../content/songs';
import type { GamePart } from '../context/gameSession';
import { EXERCISE_CATEGORIES, LEVEL_NAMES, type Exercise, type ExerciseCategoryId, type ExercisePattern } from '../services/exercises';
import { getHistory, getPersonalBest, type RunResult } from '../services/records';
import { loadProgress } from '../services/progress';
import { findSongPart } from '../services/songs';
import { songSongId } from '../services/songIds';
import { loadLocalPart } from '../services/localParts';
import { studySongId } from '../services/studyIds';
import { formatStudyLength, STUDY_SHOWCASE } from '../content/studies/showcase';
import { summarizeTrail, TRAIL, TRAIL_STEP_COUNT } from '../services/trail';
import { CategoryIcon } from './ExerciseLibrary';
import { categoryInk } from './categoryInk';
import { LanePreview } from './landing/LanePreview';
import { SiteFooter } from './landing/SiteFooter';
import type { NavActionId, NavState } from './navModel';
import { HeroArt, PickBadge, SectionTitle, StringWaves } from './poster';

// The home page, as a wall of posters: one way to start (and the duo) on top, the player's own records, the trail,
// the house setlist, the ways to practise, how to get the guitar ready and how it all works. The menu above it
// already lists every place, so nothing here is a copy of it (docs/design/inventario-ux.md).

export interface LandingProps extends NavState {
  challenge: React.ReactNode;
  isRestoring: boolean;
  latencyAdjustMs: number;
  heard: React.ReactNode; // the last note heard, once the input is open
  onNavigate: (id: NavActionId, category?: ExerciseCategoryId) => void;
  onPlaySong: (part: GamePart) => void;
  onPlayExercise: (exercise: Exercise, key: number, pattern?: ExercisePattern) => void;
  onAudioPanel: () => void; // the preparation step only opens the panel: connecting is the step before it
}

const WRAP = 'mx-auto max-w-7xl px-5 sm:px-8 lg:px-12';
const PATH_STAGES = 5;
const dateFormat = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' });
const points = (value: number) => value.toLocaleString('pt-BR');

const TicketContent: React.FC<{ icon: LucideIcon; title: string; detail: string; stubClass?: string }> = ({ icon: Icon, title, detail, stubClass = '' }) => (
  <>
    <span className={'ticket-stub max-sm:w-12 ' + stubClass} aria-hidden="true"><Icon size={22} /></span>
    <span className="ticket-body px-3! sm:pl-4!">
      <span className="title-poster block text-[1.4rem] sm:text-2xl">{title}</span>
      <span className="mt-0.5 line-clamp-2 text-xs leading-4 font-semibold opacity-90">{detail}</span>
    </span>
  </>
);

const Hero: React.FC<LandingProps> = (props) => {
  const { continueTitle, rankingOn, onNavigate } = props;
  const hasContinue = continueTitle !== null;
  const half = hasContinue ? '' : 'col-span-2 phone-land:col-span-1';
  const stub = (hasContinue ? 'max-sm:hidden ' : '') + 'phone-land:hidden';
  return (
    <section aria-labelledby="hero-title" className="wall paper relative isolate overflow-hidden border-b-2 border-ink-800">
      <div className={WRAP + ' pb-12 pt-5 sm:pt-6 phone-land:pt-2'}>
        {props.challenge}
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-[1.08fr_1fr] lg:gap-12">
          <div className="flex min-w-0 flex-col">
            <p className="phone-land:order-last phone-land:mt-4"><span className="stamp text-amp-300">Grátis · sem instalar · só tocar</span></p>
            <h1 id="hero-title" className="hero-title title-poster mt-4 text-[2.7rem] min-[26rem]:text-[3rem] sm:text-[4.25rem] lg:text-[3.2rem] xl:text-[3.9rem] short:lg:text-[2.7rem] phone-land:mt-0 phone-land:text-[1.75rem]!">
              Guitarra de verdade. <span className="misprint block text-amp-400 phone-land:inline">Direto no navegador.</span>
            </h1>
            <p className="mt-3 max-w-lg text-base leading-7 text-ink-200 max-sm:order-last max-sm:mt-6 phone-land:order-last short:lg:order-last short:lg:mt-4">Conecte sua guitarra, encontre seu timbre e toque músicas e exercícios. Cada nota é um passo no seu próximo riff.</p>
            <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-3.5 phone-land:mt-2 phone-land:grid-cols-3">
              {hasContinue && (
                <button type="button" onClick={() => onNavigate('continue')} disabled={props.isRestoring} className="ticket ticket-primary col-span-2 phone-land:col-span-1">
                  <TicketContent icon={History} title={props.isRestoring ? 'Abrindo…' : 'Continuar'} detail={continueTitle} />
                </button>
              )}
              <button type="button" onClick={() => onNavigate('demo')} className={'ticket ' + (hasContinue ? 'ticket-ghost' : 'ticket-primary col-span-2')}>
                <TicketContent icon={Play} title="Tocar agora" detail={'Pentatônica em Lá menor · ~20\u00a0s'} stubClass={stub} />
              </button>
              <button type="button" onClick={() => onNavigate('repertoire')} className={'ticket ticket-signal ' + half}>
                <TicketContent icon={ListMusic} title="Repertório" detail="Peças prontas para tocar" stubClass={stub} />
              </button>
            </div>

            <section aria-labelledby="duo-title" className="poster poster-signal mt-5 p-3 sm:px-4 phone-land:mt-3 phone-land:flex phone-land:items-center phone-land:gap-4 phone-land:py-2">
              <span aria-hidden="true" className="tape tape-right" />
              <div className="flex flex-wrap items-baseline gap-x-3">
                <h2 id="duo-title" className="title-poster text-2xl text-signal-300">Toque em dupla</h2>
                <p className="text-xs text-ink-300 max-sm:sr-only phone-land:sr-only">Duas guitarras, um placar de equipe.</p>
              </div>
              <div className={'mt-2 grid gap-2 phone-land:mt-0 phone-land:flex-1 ' + (rankingOn ? 'grid-cols-2' : 'grid-cols-1')}>
                <button type="button" onClick={() => onNavigate('duo')} className="btn-line justify-start! text-left leading-tight">
                  <Users size={18} aria-hidden="true" className="shrink-0 text-amp-300" />
                  <span>No mesmo computador<span className="block text-xs font-normal text-ink-300">Com 2 entradas</span></span>
                </button>
                {rankingOn && (
                  <button type="button" onClick={() => onNavigate('online')} className="btn-line justify-start! text-left leading-tight">
                    <Wifi size={18} aria-hidden="true" className="shrink-0 text-signal-300" />
                    <span>Online, com código<span className="block text-xs font-normal text-ink-300">Conta 18+</span></span>
                  </button>
                )}
              </div>
            </section>
            <p className="mt-3.5 flex items-center gap-2 text-xs text-ink-300 max-sm:order-last"><Check size={14} className="shrink-0 text-hit" aria-hidden="true" /> Sem cadastro para tocar. O ranking é opcional.</p>
          </div>

          <div className="relative min-w-0 lg:pt-6">
            <HeroArt className="pointer-events-none absolute -left-10 -top-16 -z-10 h-[calc(100%+4rem)] w-[calc(100%+6rem)] opacity-75" />
            <LanePreview />
            <aside aria-label="O que você precisa" className="poster mt-5 p-4 text-xs leading-5 text-ink-200">
              <strong className="eyebrow mb-1 block text-amp-300">O que você precisa</strong>
              Uma guitarra ligada a uma interface de áudio USB e fones de ouvido, no Chrome, Edge ou Firefox. O navegador pede o microfone porque é por essa entrada que o PRGB escuta a guitarra: o áudio fica no seu computador e não é enviado.
            </aside>
          </div>
        </div>
      </div>
    </section>
  );
};

// The studies are the shop window: exercises turned into tracks of a few minutes, ready to pick and play
const Studies: React.FC<Pick<LandingProps, 'onNavigate' | 'onPlaySong'>> = ({ onNavigate, onPlaySong }) => {
  const [loadingCode, setLoadingCode] = useState<number | null>(null);
  const [error, setError] = useState('');
  const request = useRef(0);
  const play = async (code: number) => {
    const token = ++request.current;
    setLoadingCode(code);
    setError('');
    try {
      const part = await loadLocalPart(studySongId(code), 0);
      if (token !== request.current) return;
      if (!part) throw new Error('unavailable');
      onPlaySong(part);
    } catch {
      if (token === request.current) setError('Não foi possível carregar o estudo. Tente tocar novamente.');
    } finally {
      if (token === request.current) setLoadingCode(null);
    }
  };
  return (
    <section aria-labelledby="studies-title" className={WRAP + ' pt-14'}>
      <SectionTitle id="studies-title" track="Novo" title="Estudos: exercícios que viram música">
        {STUDY_SHOWCASE.count} faixas prontas, de 1 a 5 minutos, que emendam escalas, técnicas, acordes e frases sem parar. Escolha uma e toque.
      </SectionTitle>
      <div className="poster poster-signal mt-6 p-5 sm:p-7">
        <span aria-hidden="true" className="tape tape-top" />
        <ul className="grid gap-4 sm:grid-cols-2">
          {STUDY_SHOWCASE.featured.map((study) => (
            <li key={study.code}>
              <button type="button" onClick={() => void play(study.code)} disabled={loadingCode !== null} aria-label={`Tocar o estudo ${study.title}`}
                className="group flex min-h-20 w-full cursor-pointer items-center gap-4 rounded-xl border-2 border-ink-700 bg-ink-900 px-4 py-3 text-left transition hover:border-signal-400 disabled:cursor-wait">
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-lg font-bold leading-snug text-ink-100">{study.title}</span>
                  <span className="mt-0.5 line-clamp-2 block text-xs leading-4 text-ink-300">{study.description}</span>
                  <span className="mt-1 block font-mono text-xs text-signal-300">{formatStudyLength(study.seconds)} · {LEVEL_NAMES[study.level]}</span>
                </span>
                <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full border-2 border-ink-600 text-signal-300 group-hover:border-signal-400 group-hover:bg-signal-400 group-hover:text-ink-950">
                  {loadingCode === study.code ? <Loader2 size={17} className="animate-spin" /> : <Play size={17} className="ml-0.5 fill-current" />}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {error && <p role="alert" className="mt-3 text-sm text-miss">{error}</p>}
        <p role="status" className="sr-only">{loadingCode !== null ? 'Carregando estudo…' : ''}</p>
        <button type="button" onClick={() => onNavigate('studies')} className="btn-ink mt-5 w-full sm:w-auto">
          <Library size={18} aria-hidden="true" /> Ver os {STUDY_SHOWCASE.count} estudos <ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>
    </section>
  );
};

const Records: React.FC<Pick<LandingProps, 'onNavigate'>> = ({ onNavigate }) => {
  const [runs] = useState<RunResult[]>(() => getHistory(3));
  if (runs.length === 0) return null;
  return (
    <section aria-labelledby="records-title" className={WRAP + ' pt-14'}>
      <SectionTitle id="records-title" track="Seu som" title="Seus recordes">Suas últimas jogadas neste navegador.</SectionTitle>
      <ol className="mt-6 grid gap-5 md:grid-cols-3">
        {runs.map((run, index) => {
          const best = getPersonalBest(run.songId, run.partId, run.speed);
          const isBest = best?.playedAt === run.playedAt;
          return (
            <li key={run.playedAt + run.songId + run.partId} className={'poster flex flex-col p-4 ' + (isBest ? 'poster-amp' : '')}>
              <p className="flex items-center justify-between gap-2">
                <span className="eyebrow text-ink-300">{index === 0 ? 'Última' : dateFormat.format(new Date(run.playedAt))}</span>
                {isBest && <span className="stamp text-amp-300"><Trophy size={12} aria-hidden="true" /> Recorde</span>}
              </p>
              <p className="title-poster mt-2 text-5xl text-amp-300">{points(run.score)} <span className="font-mono text-xs font-normal normal-case text-ink-300">pts</span></p>
              <p className="mt-2 truncate font-display text-base font-bold text-ink-100">{run.title}</p>
              <p className="text-xs text-ink-300">
                <span className="font-mono text-hit">{run.accuracy}%</span> de precisão
                {run.speed !== 1 ? ` · ${run.speed.toLocaleString('pt-BR')}×` : ''}
                {!isBest && best ? <> · recorde <span className="font-mono text-ink-100">{points(best.score)}</span></> : null}
              </p>
            </li>
          );
        })}
      </ol>
      <button type="button" onClick={() => onNavigate('records')} className="btn-line mt-6">
        <Trophy size={16} aria-hidden="true" className="text-amp-300" /> Ver recordes, progresso e seus dados <ArrowRight size={16} aria-hidden="true" />
      </button>
    </section>
  );
};

const TrailBlock: React.FC<Pick<LandingProps, 'onNavigate' | 'onPlayExercise'>> = ({ onNavigate, onPlayExercise }) => {
  const [summary] = useState(() => summarizeTrail(loadProgress()));
  const current = Math.max(0, summary.stages.findIndex((item) => item.stage.stage.id === summary.nextStageId));
  const first = Math.min(Math.max(0, current - 1), TRAIL.length - PATH_STAGES);
  const shown = summary.stages.slice(first, first + PATH_STAGES);
  const rest = TRAIL.length - (first + PATH_STAGES);
  const { next } = summary;
  return (
    <section aria-labelledby="trail-title" className={WRAP + ' pt-14'}>
      <SectionTitle id="trail-title" track="Aprender" title="A Trilha">
        {TRAIL_STEP_COUNT} exercícios, um caminho: do primeiro som ao material mais difícil, em {TRAIL.length} etapas. Nada fica bloqueado.
      </SectionTitle>
      <div className="poster poster-amp mt-6 p-5 sm:p-7">
        <span aria-hidden="true" className="tape tape-top" />
        <ol aria-label={first === 0 ? 'Primeiras etapas da trilha' : 'Etapas da trilha em que você está'} className="path">
          {shown.map((item, offset) => {
            const index = first + offset;
            const here = index === current;
            return (
              <li key={item.stage.stage.id} className="path-step">
                <PickBadge filled={here || item.withStars === item.steps.length} className={'size-12 ' + (here ? 'text-amp-400' : 'text-amp-500')}>{index + 1}</PickBadge>
                <span className="min-w-0 text-sm font-bold leading-5 text-ink-100">
                  {item.stage.stage.title}
                  <span className="mt-0.5 block font-mono text-xs font-normal text-ink-300">{item.withStars}/{item.steps.length}</span>
                </span>
              </li>
            );
          })}
          <li className="path-step">
            <PickBadge className="size-12 text-ink-500">…</PickBadge>
            <span className="text-sm leading-5 text-ink-300">{rest > 0 ? `mais ${rest} etapas` : 'fim do caminho'}</span>
          </li>
        </ol>
        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-dashed border-ink-600 pt-5">
          {next && (
            <button type="button" onClick={() => onPlayExercise(next.exercise, next.key, next.pattern)} className="btn-ink max-w-full">
              <Play size={16} aria-hidden="true" className="shrink-0 fill-current" /> <span className="truncate">{summary.withStars > 0 ? 'Continue daqui' : 'Comece por aqui'}: {next.title}</span>
            </button>
          )}
          <button type="button" onClick={() => onNavigate('trail')} className="btn-line"><Route size={16} aria-hidden="true" className="text-amp-300" /> Abrir a Trilha</button>
        </div>
      </div>
    </section>
  );
};

// Grooves of a record, in the two inks
const Disc: React.FC = () => (
  <svg viewBox="0 0 200 200" fill="none" aria-hidden="true" className="absolute -right-14 -top-14 size-52 opacity-60">
    <circle cx="100" cy="100" r="96" className="fill-ink-950 stroke-ink-600" strokeWidth="2" />
    {[82, 70, 58, 48].map((r) => <circle key={r} cx="100" cy="100" r={r} className="stroke-ink-700" />)}
    <circle cx="100" cy="100" r="34" className="fill-amp-500" />
    <circle cx="100" cy="100" r="6" className="fill-ink-950" />
    <path d="M20 100a80 80 0 0 1 80-80" className="stroke-signal-400" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

const Setlist: React.FC<Pick<LandingProps, 'onNavigate' | 'onPlaySong'>> = ({ onNavigate, onPlaySong }) => {
  const [loadingId, setLoadingId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const request = useRef(0);
  const play = async (songId: number) => {
    const token = ++request.current;
    setLoadingId(songId);
    setError('');
    try {
      const part = await findSongPart(songId, 0);
      if (token !== request.current) return;
      if (!part) throw new Error('unavailable');
      onPlaySong(part);
    } catch {
      if (token === request.current) setError('Não foi possível carregar a peça. Tente tocar novamente.');
    } finally {
      if (token === request.current) setLoadingId(null);
    }
  };
  return (
    <section aria-labelledby="setlist-title" className={WRAP + ' pt-14'}>
      <SectionTitle id="setlist-title" track="Músicas" title="Setlist da casa">
        Peças de domínio público e originais do PRGB. Toque numa delas para começar.
      </SectionTitle>
      <div className="mt-7 grid grid-cols-1 items-start gap-7 lg:grid-cols-[1.35fr_1fr]">
        <div className="poster setlist px-4 pb-3 pt-4 sm:px-6">
          <span aria-hidden="true" className="tape tape-left" />
          <span aria-hidden="true" className="tape tape-right" />
          <p className="flex items-baseline justify-between gap-3 border-b-2 border-ink-600 pb-3">
            <span className="title-poster text-3xl text-ink-100">Set de hoje</span>
            <span className="font-mono text-xs text-ink-300">{SONG_CATALOG.length} peças</span>
          </p>
          <ol>
            {SONG_CATALOG.slice(0, 5).map(({ info }, index) => {
              const songId = songSongId(info.code, info.parts[0].code);
              return (
                <li key={info.code} className="border-b border-dashed border-ink-600 last:border-b-0">
                  <button type="button" onClick={() => void play(songId)} disabled={loadingId !== null} aria-label={`Tocar ${info.title}, ${info.composer}`}
                    className="setlist-row group flex min-h-16 w-full cursor-pointer items-center gap-4 rounded-lg px-1 py-2 text-left transition hover:bg-ink-800 disabled:cursor-wait">
                    <span aria-hidden="true" className="setlist-number w-9 shrink-0">{String(index + 1).padStart(2, '0')}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-display text-lg font-bold text-ink-100">{info.title}</span>
                      <span className="block truncate text-xs text-ink-300">{info.composer} · {LEVEL_NAMES[info.level]} · {info.bpm} bpm</span>
                    </span>
                    <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full border-2 border-ink-600 text-amp-300 group-hover:border-amp-400 group-hover:bg-amp-400 group-hover:text-ink-950">
                      {loadingId === songId ? <Loader2 size={17} className="animate-spin" /> : <Play size={17} className="ml-0.5 fill-current" />}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          {error && <p role="alert" className="mt-2 text-sm text-miss">{error}</p>}
          <p role="status" className="sr-only">{loadingId !== null ? 'Carregando peça…' : ''}</p>
        </div>

        <div className="poster poster-amp relative overflow-hidden p-5 sm:p-7">
          <Disc />
          <p className="eyebrow relative text-amp-300">Tem mais</p>
          <p className="title-poster relative mt-2 max-w-56 text-4xl text-ink-100">O resto do repertório</p>
          <p className="relative mt-3 max-w-xs text-sm leading-6 text-ink-300">As {SONG_CATALOG.length} peças, com autor, nível, se valem para o ranking e o seu recorde em cada uma.</p>
          <button type="button" onClick={() => onNavigate('repertoire')} className="btn-ink relative mt-5 w-full"><ListMusic size={18} aria-hidden="true" /> Repertório completo</button>
        </div>
      </div>
    </section>
  );
};

const WAYS = [
  { id: 'endless', icon: InfinityIcon, title: 'Frases infinitas', text: 'Frases de blues e rock que repetem sem parar, esperando você tocar cada nota.', ink: 'ink-2' },
  { id: 'session', icon: ListChecks, title: 'Sessão de prática', text: 'Vários exercícios em sequência, por etapa, por tempo ou montada por você.', ink: 'ink-4' },
  { id: 'chords', icon: Grid3x3, title: 'Treino de acordes', text: 'Toque o acorde pedido e troque para o próximo, com ou sem cronômetro. Experimental.', ink: 'ink-1' },
  { id: 'freeplay', icon: Guitar, title: 'Play Free', text: 'Sem música e sem pontos: só ouvir a guitarra e ver as notas.', ink: 'ink-6' }
] as const;

const Practice: React.FC<Pick<LandingProps, 'onNavigate'>> = ({ onNavigate }) => (
  <section aria-labelledby="practice-title" className={WRAP + ' pt-14'}>
    <SectionTitle id="practice-title" track="Praticar" title="Pratique do seu jeito">Quatro jeitos de treinar e uma biblioteca de exercícios que funciona sem internet.</SectionTitle>
    <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {WAYS.map(({ id, icon: Icon, title, text, ink }) => (
        <button key={id} type="button" onClick={() => onNavigate(id)} className={`card-print group flex cursor-pointer flex-col items-start p-5 pt-6 sm:min-h-48 text-left ${ink}`}>
          <PickBadge className="ink-text size-14"><Icon size={22} /></PickBadge>
          <span className="title-poster mt-4 block text-3xl text-ink-100">{title}</span>
          <span className="mt-2 block flex-1 text-sm leading-6 text-ink-300">{text}</span>
          <ArrowRight size={20} aria-hidden="true" className="ink-text mt-3 transition group-hover:translate-x-1" />
        </button>
      ))}
    </div>

    <div className="mt-10 flex flex-wrap items-baseline justify-between gap-3">
      <h3 className="title-poster text-3xl">Exercícios por categoria</h3>
      <button type="button" onClick={() => onNavigate('exercises')} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-bold text-amp-300 hover:text-amp-200">
        Ver todos os exercícios <ArrowRight size={16} aria-hidden="true" />
      </button>
    </div>
    <div role="group" aria-label="Exercícios por categoria" className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
      {EXERCISE_CATEGORIES.map((category, index) => (
        <button key={category.id} type="button" onClick={() => onNavigate('exercises', category.id)}
          className={`card-print flex min-h-24 cursor-pointer flex-col justify-between gap-3 p-3.5 pt-4 text-left ${categoryInk(index)}`}>
          <CategoryIcon id={category.id} size={24} className="ink-text" />
          <span className="font-display text-base font-bold leading-tight text-ink-100">{category.title}</span>
        </button>
      ))}
    </div>
  </section>
);

const SetupStep: React.FC<{ step: number; title: string; description: string; done?: boolean; disabled?: boolean; onClick: () => void }> = ({ step, title, description, done = false, disabled = false, onClick }) => (
  <li className="flex">
    <button type="button" onClick={onClick} disabled={disabled}
      className={'card-print group flex w-full cursor-pointer flex-col items-start gap-3 p-4 pt-5 text-left disabled:cursor-default ' + (done ? 'ink-4' : 'ink-amp')}>
      <PickBadge filled={done} className="ink-text size-12">{done ? <Check size={18} /> : step}</PickBadge>
      <span className="font-display text-lg font-bold leading-tight text-ink-100">{title}</span>
      <span className="block text-xs leading-5 text-ink-300">{description}</span>
    </button>
  </li>
);

const Setup: React.FC<LandingProps> = ({ isAudioRunning, latencyAdjustMs, heard, onNavigate, onAudioPanel }) => (
  <section aria-labelledby="setup-title" className={WRAP + ' pt-14'}>
    <SectionTitle id="setup-title" track="Antes de tocar" title="Prepare a guitarra">Quatro passos antes do primeiro acorde: conectar, afinar, escolher o timbre e ajustar o atraso.</SectionTitle>
    <ol className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
      <SetupStep step={1} title={isAudioRunning ? 'Áudio conectado' : 'Conectar áudio'} description={isAudioRunning ? 'Entrada de áudio ativa' : 'O navegador vai pedir o microfone: é a entrada da sua interface'}
        done={isAudioRunning} disabled={isAudioRunning} onClick={() => onNavigate('connect')} />
      <SetupStep step={2} title="Áudio e afinador" description="Entrada, saída, buffer e latência" onClick={onAudioPanel} />
      <SetupStep step={3} title="Timbre do amp" description="Simulador PRGB Amp: ganho, gabinete e reverb" onClick={() => onNavigate('amp')} />
      <SetupStep step={4} title="Teste de latência" description={latencyAdjustMs > 0 ? `Ajuste salvo: ${latencyAdjustMs} ms` : 'Ajusta a pontuação ao seu equipamento'} done={latencyAdjustMs > 0} onClick={() => onNavigate('latency')} />
    </ol>
    <div className="mt-3">{heard}</div>
  </section>
);

const HowItWorks: React.FC<Pick<LandingProps, 'supportHref' | 'supportLabel'>> = ({ supportHref, supportLabel }) => (
  <section aria-labelledby="steps-title" className="paper relative border-y-2 border-ink-700 bg-ink-900/60">
    <div className={WRAP + ' py-12'}>
      <SectionTitle id="steps-title" track="Como funciona" title="Do cabo ao primeiro riff." />
      <ol className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        {[
          { title: 'Plugue a interface', description: 'Conecte a guitarra à sua interface USB e permita o acesso ao áudio no navegador. Escolha a entrada, monte a rota e use o afinador integrado. A latência depende do seu navegador e do seu equipamento.' },
          { title: 'Ache o seu timbre', description: 'O PRGB Amp é um simulador de amplificador em tempo real: ajuste o ganho, o gabinete e o reverb. Use fones.' },
          { title: 'Escolha a música', description: 'Escolha uma peça do repertório do PRGB ou um exercício para praticar.' },
          { title: 'Dê o play. Toque.', description: 'Coloque os fones, ajuste seu timbre e siga as notas. Repita aquele trecho até sair. Acompanhe as tablaturas, acerte as notas e construa seu combo: Perfeito, Bom ou Errou, você vê seu progresso enquanto toca.' }
        ].map(({ title, description }, index) => (
          <li key={title} className="relative border-t-4 border-ink-600 pt-4">
            <span aria-hidden="true" className="title-poster misprint block text-6xl text-amp-400">0{index + 1}</span>
            <h3 className="mt-2 font-display text-xl font-bold">{title}</h3>
            <p className="mt-2 text-sm leading-6 text-ink-300">{description}</p>
          </li>
        ))}
      </ol>
      <div className="poster poster-amp mt-10 flex flex-col items-start justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="min-w-0">
          <p className="title-poster text-3xl text-ink-100">Feito para quem quer tocar.</p>
          <p className="mt-1 text-sm text-ink-300">PRGB é grátis. Seu apoio ajuda o projeto a seguir em frente.</p>
        </div>
        <a href={supportHref} target="_blank" rel="noopener noreferrer" className="btn-line max-w-full"><Heart size={17} className="shrink-0 text-amp-300" aria-hidden="true" /><span>{supportLabel}</span></a>
      </div>
      <div className="mt-6">
        <p className="title-poster text-2xl text-ink-100">Conheça mais projetos</p>
        <p className="mt-1 text-sm text-ink-300">Riffhero é um site separado, com a própria Privacidade e os próprios Termos: busque tablaturas e toque com a sua guitarra.</p>
        <a href="https://riffhero.vercel.app/" target="_blank" rel="noopener noreferrer" className="btn-line mt-3 max-w-full"><span>Conhecer o Riffhero</span><ArrowRight size={16} className="shrink-0" aria-hidden="true" /></a>
      </div>
    </div>
  </section>
);

export const Landing: React.FC<LandingProps> = (props) => (
  <>
    <main id="main-content" className="scroll-mt-4">
      <Hero {...props} />
      <Studies onNavigate={props.onNavigate} onPlaySong={props.onPlaySong} />
      <Records onNavigate={props.onNavigate} />
      <TrailBlock onNavigate={props.onNavigate} onPlayExercise={props.onPlayExercise} />
      <Setlist onNavigate={props.onNavigate} onPlaySong={props.onPlaySong} />
      <Practice onNavigate={props.onNavigate} />
      <Setup {...props} />
      <div aria-hidden="true" className="mt-10 h-20 overflow-hidden opacity-70"><StringWaves className="h-full w-full" /></div>
      <HowItWorks supportHref={props.supportHref} supportLabel={props.supportLabel} />
    </main>
    <SiteFooter onNavigate={props.onNavigate} supportHref={props.supportHref} supportLabel={props.supportLabel} />
  </>
);
