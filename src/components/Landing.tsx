import React, { useState } from 'react';
import {
  ArrowRight, AudioLines, Check, Dumbbell, Grid3x3, Guitar, Heart, History, Infinity as InfinityIcon, ListChecks,
  Music, Play, Route, Search, Trophy, UserRound, Users, Wifi, type LucideIcon
} from 'lucide-react';
import { SONG_CATALOG } from '../content/songs';
import { EXERCISE_CATEGORIES, type ExerciseCategoryId } from '../services/exercises';
import { getHistory, getPersonalBest, type RunResult } from '../services/records';
import { TRAIL, TRAIL_STEP_COUNT } from '../services/trail';
import { CategoryIcon } from './ExerciseLibrary';

// The landing page: one way to start on top and every path within reach, then a compact block for learning,
// practising, playing songs and setting up. Drawn here and in index.css: no pictures to download.

export interface LandingProps {
  challenge: React.ReactNode;
  continueTitle: string | null; // the last song, when there is one to go back to
  isRestoring: boolean;
  onContinue: () => void;
  onPlayDemo: () => void;
  onSearch: (() => void) | null; // null when the external catalog is hidden
  onRepertoire: () => void;
  onTrail: () => void;
  onLibrary: (category?: ExerciseCategoryId) => void;
  onSession: () => void;
  onChords: () => void;
  onFreePlay: () => void;
  onDuo: () => void;
  onOnline: (() => void) | null; // null when the ranking (and so the online duo) is not configured
  onRanking: (() => void) | null; // null when the ranking is not configured
  onAccount: (() => void) | null; // null when the ranking is not configured
  hasAccount: boolean;
  isAudioRunning: boolean;
  onConnect: () => void;
  onAudio: () => void;
  onAmp: () => void;
  onLatency: () => void;
  latencyAdjustMs: number;
  heard: React.ReactNode; // the last note heard, once the input is open
  records: React.ReactNode;
  supportHref: string;
  supportLabel: string;
}

const WRAP = 'mx-auto max-w-7xl px-5 sm:px-8 lg:px-12';
const EYEBROW = 'font-mono text-xs font-bold uppercase tracking-[0.2em]';
const TITLE = 'font-display text-3xl font-bold leading-[1.05] tracking-[-0.03em] sm:text-4xl';
const STRING_FILLS = ['stroke-string-1', 'stroke-string-2', 'stroke-string-3', 'stroke-string-4', 'stroke-string-5', 'stroke-string-6'];
const PATH_STAGES = 5;
const CARD = 'rounded-2xl border border-ink-700 bg-ink-900';

// The game as it looks while playing: six strings, the notes and the hit line
const LanePreview: React.FC = () => (
  <figure className="relative min-w-0" aria-label="Ilustração do modo de prática: seis cordas, notas e pontuação em tempo real">
    <div aria-hidden="true" className={CARD + ' overflow-hidden shadow-panel'}>
      <div className="flex items-center justify-between gap-3 border-b border-ink-700 px-4 py-3">
        <p className="min-w-0 font-display text-sm font-bold leading-tight text-ink-100">Pentatônica em Lá menor</p>
        <p className="flex shrink-0 items-center gap-2 font-mono text-sm font-bold">
          <span className="text-base text-amp-300">2.450</span>
          <span className="rounded-full bg-near/15 px-2 py-0.5 text-near max-sm:hidden">12 · ×2</span>
        </p>
      </div>
      <svg viewBox="0 0 560 262" fill="none" className="block w-full bg-ink-950">
        {[190, 300, 410, 520].map((x) => <path key={x} d={`M${x} 28V240`} className="stroke-ink-800" />)}
        {[44, 80, 116, 152, 188, 224].map((y, index) => (
          <g key={y}>
            <text x="18" y={y + 5} className="fill-ink-300 font-mono text-[0.875rem]">{['e', 'B', 'G', 'D', 'A', 'E'][index]}</text>
            <path d={`M40 ${y}H560`} className={STRING_FILLS[index]} strokeWidth="1.5" opacity="0.55" />
          </g>
        ))}
        <path d="M112 16V246" className="stroke-signal-400" strokeWidth="14" opacity="0.18" />
        <path d="M112 16V246" className="stroke-signal-400" strokeWidth="3" />
        {([[112, 188, '5', 'fill-string-5'], [112, 224, '0', 'fill-string-6'], [222, 224, '0', 'fill-string-6'], [296, 224, '0', 'fill-string-6'], [360, 188, '7', 'fill-string-5'], [360, 152, '9', 'fill-string-4'], [450, 116, '7', 'fill-string-3'], [522, 80, '5', 'fill-string-2']] as const).map(([x, y, fret, fill], index) => (
          <g key={index}>
            <circle cx={x} cy={y} r="16" className={fill} />
            <text x={x} y={y + 6} textAnchor="middle" className="fill-ink-950 font-mono text-[1rem] font-bold">{fret}</text>
          </g>
        ))}
        <text x="132" y="168" className="fill-hit font-display text-[1.25rem] font-bold">Perfeito!</text>
      </svg>
    </div>
    <figcaption className="mt-2 text-xs leading-5 text-ink-300">
      Cada linha é uma corda (a de baixo é a mais grossa). O número é a casa: 0 é a corda solta. Toque a nota quando ela cruzar a linha de acerto.
    </figcaption>
  </figure>
);

interface ChipProps {
  icon: LucideIcon;
  label: string;
  onClick?: () => void;
  href?: string;
}

const CHIP = 'flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-ink-600 bg-ink-900 px-3.5 text-sm font-semibold text-ink-100 transition hover:border-amp-400 hover:text-amp-300';

const Chip: React.FC<ChipProps> = ({ icon: Icon, label, onClick, href }) => (
  <li>
    {href
      ? <a href={href} className={CHIP}><Icon size={16} className="shrink-0 text-amp-300" aria-hidden="true" />{label}</a>
      : <button type="button" onClick={onClick} className={CHIP}><Icon size={16} className="shrink-0 text-amp-300" aria-hidden="true" />{label}</button>}
  </li>
);

interface TileProps {
  icon: LucideIcon;
  title: string;
  description: string;
  onClick: () => void;
  className?: string;
}

const Tile: React.FC<TileProps> = ({ icon: Icon, title, description, onClick, className = '' }) => (
  <button type="button" onClick={onClick} className={`lift group flex w-full cursor-pointer flex-col rounded-2xl border bg-ink-900 p-4 text-left transition ${className}`}>
    <span className="flex items-center gap-3">
      <Icon size={22} className="shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1 font-display text-lg font-bold tracking-tight text-ink-100">{title}</span>
      <ArrowRight size={18} className="shrink-0 transition group-hover:translate-x-1" aria-hidden="true" />
    </span>
    <span className="mt-1 block text-sm leading-5 text-ink-200">{description}</span>
  </button>
);

interface SetupStepProps {
  step: number;
  title: string;
  description: string;
  done?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

const SetupStep: React.FC<SetupStepProps> = ({ step, title, description, done = false, disabled = false, onClick }) => (
  <li className="flex">
    <button type="button" onClick={onClick} disabled={disabled}
      className={'group flex w-full cursor-pointer flex-col gap-1 rounded-2xl border bg-ink-900 p-4 text-left transition enabled:hover:border-amp-400 disabled:cursor-default ' + (done ? 'border-hit/50' : 'lift border-ink-700')}>
      <span className="flex items-center gap-3">
        <span aria-hidden="true" className={'flex size-8 shrink-0 items-center justify-center rounded-full font-mono text-sm font-bold ' + (done ? 'bg-hit text-ink-950' : 'bg-ink-800 text-amp-300')}>{done ? <Check size={16} /> : step}</span>
        <span className="min-w-0 flex-1 font-display text-base font-bold leading-tight text-ink-100">{title}</span>
        {!disabled && <ArrowRight size={16} aria-hidden="true" className="shrink-0 text-amp-300 transition group-hover:translate-x-1" />}
      </span>
      <span className="block text-xs leading-5 text-ink-300">{description}</span>
    </button>
  </li>
);

// The last run and the best score, in one line right under the hero; the whole list is further down
const RecordsLine: React.FC<{ last: RunResult }> = ({ last }) => {
  const best = getPersonalBest(last.songId, last.partId, last.speed);
  return (
    <a href="#recordes" className={CARD + ' flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2 text-sm transition hover:border-amp-400'}>
      <span className="flex items-center gap-2 font-display text-base font-bold text-ink-100"><Trophy size={18} className="text-amp-300" aria-hidden="true" /> Seus recordes</span>
      <span className="min-w-0 flex-1 truncate text-ink-300">Última: <span className="text-ink-100">{last.title}</span> · <span className="font-mono text-amp-300">{last.score.toLocaleString('pt-BR')} pts</span> · <span className="font-mono">{last.accuracy}%</span>{best ? <> · recorde <span className="font-mono text-amp-300">{best.score.toLocaleString('pt-BR')}</span></> : null}</span>
      <span className="font-semibold text-amp-300">Ver todos ↓</span>
    </a>
  );
};

export const Landing: React.FC<LandingProps> = (props) => {
  const { continueTitle, onSearch, onOnline, onRanking, onAccount, isAudioRunning } = props;
  const [lastRun] = useState(() => getHistory(1)[0] ?? null);
  const hasHistory = lastRun !== null;
  // One filled button on the first screen: going back to the last song when there is one, the demo otherwise
  const primary = 'group flex min-h-16 cursor-pointer items-center gap-3 rounded-2xl py-2 pl-2.5 pr-6 text-left transition';
  const filled = ' bg-amp-400 text-ink-950 shadow-glow-amp hover:bg-amp-300';
  const outlined = ' border border-ink-500 bg-ink-900 text-ink-100 hover:border-amp-400';
  const disc = 'flex size-12 shrink-0 items-center justify-center rounded-full ';
  return (
    <main id="main-content" className="scroll-mt-16">
      <section aria-labelledby="hero-title" className="stage relative isolate overflow-hidden border-b border-ink-800">
        <div className={WRAP + ' pb-6 pt-6 sm:pt-8'}>
          {props.challenge}
          <div className="grid items-start gap-6 lg:grid-cols-[1.15fr_1fr] lg:gap-10">
            <div className="min-w-0">
              <p className={EYEBROW + ' text-amp-300'}>Grátis. Sem instalar. Só tocar.</p>
              <h1 id="hero-title" className="mt-2 font-display text-[2.5rem] font-bold leading-[0.98] tracking-[-0.045em] sm:text-6xl lg:text-[3.25rem] xl:text-[3.75rem]">
                Guitarra de verdade.<br /><span className="text-amp-400">Direto no navegador.</span>
              </h1>
              <p className="mt-3 max-w-md text-base leading-6 text-ink-200">Conecte sua guitarra, encontre seu timbre e toque suas músicas favoritas. Cada nota é um passo no seu próximo riff.</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {continueTitle !== null && (
                  <button type="button" onClick={props.onContinue} disabled={props.isRestoring} className={primary + filled + ' disabled:cursor-wait disabled:opacity-70'}>
                    <span className={disc + 'bg-ink-950 text-amp-300'}><History size={24} aria-hidden="true" /></span>
                    <span className="min-w-0"><span className="block font-display text-xl font-bold">{props.isRestoring ? 'Abrindo…' : 'Continuar'}</span><span className="block truncate text-xs font-semibold">{continueTitle}</span></span>
                  </button>
                )}
                <button type="button" onClick={props.onPlayDemo} className={primary + (continueTitle === null ? filled : outlined)}>
                  <span className={disc + (continueTitle === null ? 'bg-ink-950 text-amp-300' : 'bg-ink-800 text-amp-300')}><Play size={24} className="ml-0.5 fill-current" aria-hidden="true" /></span>
                  <span><span className="block font-display text-xl font-bold">Tocar agora</span><span className="block text-xs font-semibold">Pentatônica em Lá menor · ~20 s</span></span>
                </button>
                {onSearch ? (
                  <button type="button" onClick={onSearch} className={primary + ' border border-signal-500/60 bg-signal-500/10 text-ink-100 hover:border-signal-400'}>
                    <span className={disc + 'bg-ink-950 text-signal-300'}><Search size={22} aria-hidden="true" /></span>
                    <span><span className="block font-display text-xl font-bold">Buscar músicas</span><span className="block text-xs font-semibold text-ink-200">Pelo nome ou pelo artista</span></span>
                  </button>
                ) : (
                  <button type="button" onClick={props.onRepertoire} className={primary + ' border border-signal-500/60 bg-signal-500/10 text-ink-100 hover:border-signal-400'}>
                    <span className={disc + 'bg-ink-950 text-signal-300'}><Music size={22} aria-hidden="true" /></span>
                    <span><span className="block font-display text-xl font-bold">Repertório</span><span className="block text-xs font-semibold text-ink-200">Peças prontas para tocar</span></span>
                  </button>
                )}
              </div>
              <nav aria-label="Acesso rápido" className="mt-4">
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-ink-300">Acesso rápido</p>
                <ul className="flex flex-wrap gap-2">
                  <Chip icon={Route} label="Trilha" onClick={props.onTrail} />
                  <Chip icon={Dumbbell} label="Exercícios" onClick={() => props.onLibrary()} />
                  <Chip icon={Music} label="Repertório" onClick={props.onRepertoire} />
                  <Chip icon={Guitar} label="Play Free" onClick={props.onFreePlay} />
                  <Chip icon={Users} label="Dupla no computador" onClick={props.onDuo} />
                  {onOnline && <Chip icon={Wifi} label="Dupla online" onClick={onOnline} />}
                  {onRanking && <Chip icon={Trophy} label="Ranking" onClick={onRanking} />}
                  {onAccount && <Chip icon={UserRound} label={props.hasAccount ? 'Minha conta' : 'Entrar no ranking'} onClick={onAccount} />}
                  {hasHistory && <Chip icon={History} label="Seus recordes" href="#recordes" />}
                </ul>
              </nav>
              <p className="mt-3 flex items-center gap-2 text-xs text-ink-300"><Check size={14} className="shrink-0 text-hit" aria-hidden="true" /> Sem cadastro para tocar. O ranking é opcional.</p>
            </div>
            <div>
              <LanePreview />
              <aside aria-label="O que você precisa" className="mt-3 text-xs leading-5 text-ink-300">
                <strong className="mr-1.5 uppercase tracking-wider text-ink-100">O que você precisa</strong>Uma guitarra ligada a uma interface de áudio USB e fones de ouvido, no Chrome, Edge ou Firefox. O navegador pede o microfone porque é por essa entrada que o PRGB escuta a guitarra: o áudio fica no seu computador e não é enviado.
              </aside>
            </div>
          </div>
        </div>
      </section>

      {lastRun && <div className={WRAP + ' pt-4'}><RecordsLine last={lastRun} /></div>}

      <section aria-labelledby="pick-title" className={WRAP + ' pt-8'}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 id="pick-title" className={TITLE}>O que você quer tocar?</h2>
          <p className="text-sm text-ink-300">Nunca tocou? Comece pela Trilha. Já tem prática? Monte uma sessão ou escolha um exercício.</p>
        </div>

        <h3 className={EYEBROW + ' mt-5 text-amp-300'}>Aprender</h3>
        <div className={CARD + ' mt-2 p-4'}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm leading-5 text-ink-200"><strong className="font-display text-lg text-ink-100">{TRAIL_STEP_COUNT} exercícios, um caminho.</strong> Do primeiro som ao material mais difícil, em {TRAIL.length} etapas. Nada fica bloqueado.</p>
            <button type="button" onClick={props.onTrail} className="flex min-h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-amp-400 px-4 font-bold text-ink-950 transition hover:bg-amp-300">
              <Route size={18} aria-hidden="true" /> Trilha: começar aqui
            </button>
          </div>
          <ol aria-label="Primeiras etapas da trilha" className="path mt-4">
            {TRAIL.slice(0, PATH_STAGES).map((stage, index) => (
              <li key={stage.id} className="path-step">
                <span aria-hidden="true" className={'path-node ' + (index === 0 ? 'bg-amp-400 text-ink-950' : 'bg-ink-800 text-amp-300')}>{index + 1}</span>
                <span className="text-xs font-semibold leading-4 text-ink-100">{stage.title}</span>
              </li>
            ))}
            <li className="path-step">
              <span aria-hidden="true" className="path-node bg-ink-950 text-ink-300">…</span>
              <span className="text-xs leading-4 text-ink-300">mais {TRAIL.length - PATH_STAGES} etapas</span>
            </li>
          </ol>
          <div className="mt-4 border-t border-ink-700 pt-3">
            <button type="button" onClick={() => props.onLibrary()} className="group flex min-h-11 w-full cursor-pointer flex-wrap items-center gap-x-3 rounded-lg text-left">
              <Dumbbell size={18} className="shrink-0 text-amp-300" aria-hidden="true" />
              <span className="font-display text-lg font-bold text-ink-100">Exercícios</span>
              <span className="min-w-0 flex-1 basis-48 text-sm text-ink-300">Escalas, acordes e técnicas, em qualquer tom. Funciona sem internet.</span>
              <span className="flex items-center gap-2 text-sm font-bold text-amp-300">Ver todos <ArrowRight size={16} className="transition group-hover:translate-x-1" aria-hidden="true" /></span>
            </button>
            <div role="group" aria-label="Exercícios por categoria" className="mt-2 flex flex-wrap gap-2">
              {EXERCISE_CATEGORIES.map((category) => (
                <button key={category.id} type="button" onClick={() => props.onLibrary(category.id)}
                  className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-ink-700 bg-ink-950 px-3 text-left text-sm font-semibold text-ink-100 transition hover:border-amp-400 hover:text-amp-300">
                  <CategoryIcon id={category.id} size={16} className="shrink-0 text-amp-300" /> {category.title}
                </button>
              ))}
            </div>
          </div>
        </div>

        <h3 className={EYEBROW + ' mt-6 text-signal-300'}>Praticar</h3>
        <div className="mt-2 grid gap-3 lg:grid-cols-3">
          <Tile icon={InfinityIcon} title="Frases infinitas" description="Frases de blues e rock que repetem sem parar, esperando você tocar cada nota." onClick={() => props.onLibrary('frases')}
            className="border-signal-500/40 text-signal-300 hover:border-signal-400" />
          <Tile icon={ListChecks} title="Sessão de prática" description="Vários exercícios em sequência, por etapa, por tempo ou montada por você." onClick={props.onSession}
            className="border-ink-700 text-signal-300 hover:border-signal-400" />
          <Tile icon={Grid3x3} title="Treino de acordes" description="Toque o acorde pedido e troque para o próximo, com ou sem cronômetro. Experimental." onClick={props.onChords}
            className="border-ink-700 text-signal-300 hover:border-signal-400" />
        </div>

        <h3 className={EYEBROW + ' mt-6 text-hit'}>Tocar músicas</h3>
        <div className="mt-2 grid gap-3 lg:grid-cols-[1.1fr_1fr]">
          <div className={CARD + ' setlist p-4'}>
            <p className="flex items-baseline justify-between gap-3 border-b-2 border-ink-600 pb-2"><span className="font-display text-xl font-bold text-ink-100">Setlist da casa</span><span className="font-mono text-xs text-ink-300">{SONG_CATALOG.length} peças</span></p>
            <ol>
              {SONG_CATALOG.slice(0, 5).map(({ info }, index) => (
                <li key={info.code} className="flex h-9 items-center gap-4 border-b border-ink-700">
                  <span aria-hidden="true" className="font-mono text-sm font-bold text-amp-300">{String(index + 1).padStart(2, '0')}</span>
                  <span className="min-w-0 flex-1 truncate font-display text-base font-bold text-ink-100">{info.title}</span>
                  <span className="hidden truncate text-xs text-ink-300 sm:block">{info.composer}</span>
                </li>
              ))}
            </ol>
            <p className="mt-3 text-sm text-ink-300">Peças de domínio público e originais. Cada peça diz se vale para o ranking.</p>
            <div className="mt-3 flex flex-wrap gap-3">
              <button type="button" onClick={props.onRepertoire} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-amp-400 px-4 font-bold text-ink-950 transition hover:bg-amp-300"><Music size={18} aria-hidden="true" /> Repertório completo</button>
              {onSearch && (
                <button type="button" onClick={onSearch} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-ink-500 px-4 text-left text-sm font-semibold text-ink-100 transition hover:border-signal-400"><Search size={18} className="shrink-0 text-signal-300" aria-hidden="true" /> Buscar músicas (experimental)</button>
              )}
            </div>
            {onSearch && <p className="mt-2 text-xs leading-5 text-ink-300">A busca traz tablaturas de outros artistas, de um banco externo. Sem ranking.</p>}
          </div>

          <section id="modos" aria-labelledby="modes-title" className="scroll-mt-20">
            <h4 id="modes-title" className="sr-only">Modos de jogo</h4>
            <div className={CARD + ' flex h-full flex-col divide-y divide-ink-700'}>
              {([
                [Guitar, 'Play Free', 'Só ouvir a guitarra e ver as notas', props.onFreePlay, 'text-amp-300'],
                [Users, 'Jogar em dupla', 'Duas guitarras no mesmo computador. Exige uma interface de áudio com 2 entradas.', props.onDuo, 'text-amp-300'],
                ...(onOnline ? [[Wifi, 'Dupla online', 'Toque junto a distância. Exige conta no ranking (18+); vocês não se ouvem, só o placar é compartilhado.', onOnline, 'text-signal-300'] as const] : [])
              ] as const).map(([Icon, title, description, onClick, tone]) => (
                <button key={title} type="button" onClick={onClick} className="group flex min-h-[4.5rem] flex-1 cursor-pointer items-center gap-3 px-4 py-2 text-left transition first:rounded-t-2xl last:rounded-b-2xl hover:bg-ink-800">
                  <Icon size={22} className={'shrink-0 ' + tone} aria-hidden="true" />
                  <span className="min-w-0 flex-1"><span className="block font-display text-lg font-bold leading-tight text-ink-100">{title}</span><span className="block text-sm leading-5 text-ink-300">{description}</span></span>
                  <ArrowRight size={18} className="shrink-0 text-amp-300 transition group-hover:translate-x-1" aria-hidden="true" />
                </button>
              ))}
            </div>
          </section>
        </div>
      </section>

      <section aria-labelledby="setup-title" className={WRAP + ' pt-8'}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 id="setup-title" className={TITLE}>Prepare a guitarra</h2>
          <p className="text-sm text-ink-300">Quatro passos antes do primeiro acorde: conectar, afinar, escolher o timbre e ajustar o atraso.</p>
        </div>
        <ol className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <SetupStep step={1} title={isAudioRunning ? 'Áudio conectado' : 'Conectar áudio'} description={isAudioRunning ? 'Entrada de áudio ativa' : 'O navegador vai pedir o microfone: é a entrada da sua interface'}
            done={isAudioRunning} disabled={isAudioRunning} onClick={props.onConnect} />
          <SetupStep step={2} title="Áudio e afinador" description="Entrada, saída, buffer e latência" onClick={props.onAudio} />
          <SetupStep step={3} title="Timbre do amp" description="Simulador PRGB Amp: ganho, gabinete e reverb" onClick={props.onAmp} />
          <SetupStep step={4} title="Teste de latência" description={props.latencyAdjustMs > 0 ? `Ajuste salvo: ${props.latencyAdjustMs} ms` : 'Ajusta a pontuação ao seu equipamento'} done={props.latencyAdjustMs > 0} onClick={props.onLatency} />
        </ol>
        <div className="mt-2">{props.heard}</div>
      </section>

      <div className="pt-8">{props.records}</div>

      <section aria-labelledby="steps-title" className="mt-8 border-y border-ink-700/70 bg-ink-900/50">
        <div className={WRAP + ' py-8'}>
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <p className={EYEBROW + ' text-amp-300'}>Como funciona</p>
            <h2 id="steps-title" className={TITLE}>Do cabo ao primeiro riff.</h2>
          </div>
          <ol className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-4 lg:gap-6">
            {[
              { title: 'Plugue a interface', description: 'Conecte a guitarra à sua interface USB e permita o acesso ao áudio no navegador. Escolha a entrada, monte a rota e use o afinador integrado. A latência depende do seu navegador e do seu equipamento.' },
              { title: 'Ache o seu timbre', description: 'O PRGB Amp é um simulador de amplificador em tempo real: ajuste o ganho, o gabinete e o reverb. Use fones.' },
              { title: 'Escolha a música', description: `Escolha uma peça do repertório do PRGB ou um exercício para praticar. ${onSearch ? 'Exercícios próprios e busca em banco de tablaturas externo.' : 'Exercícios próprios do PRGB.'}` },
              { title: 'Dê o play. Toque.', description: 'Coloque os fones, ajuste seu timbre e siga as notas. Repita aquele trecho até sair. Acompanhe as tablaturas, acerte as notas e construa seu combo: Perfeito, Bom ou Errou, você vê seu progresso enquanto toca.' }
            ].map(({ title, description }, index) => (
              <li key={title} className="flex gap-3 border-t border-ink-600 pt-3">
                <span aria-hidden="true" className="font-display text-2xl font-bold leading-none text-amp-300">0{index + 1}</span>
                <div><h3 className="font-display text-lg font-bold">{title}</h3><p className="mt-1 text-sm leading-6 text-ink-300">{description}</p></div>
              </li>
            ))}
          </ol>
          <div className="mt-6 flex flex-col items-start justify-between gap-3 rounded-2xl border border-amp-500/30 bg-amp-500/5 p-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3"><AudioLines size={28} className="shrink-0 text-amp-300" aria-hidden="true" /><div><p className="font-display text-lg font-bold">Feito para quem quer tocar.</p><p className="text-sm text-ink-300">PRGB é grátis. Seu apoio ajuda o projeto a seguir em frente.</p></div></div>
            <a href={props.supportHref} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-2 rounded-lg py-2 text-sm font-semibold text-amp-300 hover:text-amp-200"><Heart size={17} className="shrink-0" aria-hidden="true" /><span>{props.supportLabel}</span><ArrowRight size={16} className="shrink-0" aria-hidden="true" /></a>
          </div>
        </div>
      </section>
    </main>
  );
};
