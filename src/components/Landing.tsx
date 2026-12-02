import React from 'react';
import {
  ArrowRight, AudioLines, Check, Dumbbell, Grid3x3, Guitar, Heart, History, Infinity as InfinityIcon, ListChecks,
  Music, Play, Route, Search, Users, Wifi, type LucideIcon
} from 'lucide-react';
import { SONG_CATALOG } from '../content/songs';
import { EXERCISE_CATEGORIES, type ExerciseCategoryId } from '../services/exercises';
import { TRAIL, TRAIL_STEP_COUNT } from '../services/trail';
import { CategoryIcon } from './ExerciseLibrary';

// The landing page as a rehearsal room: an amp for the hero, a neck, the trail as a path, a setlist and a
// pedalboard. All of it is drawn here and in index.css ("rehearsal room"): no pictures to download.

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
const TITLE = 'font-display text-4xl font-bold leading-[1.02] tracking-[-0.03em] sm:text-5xl';
const STRING_FILLS = ['stroke-string-1', 'stroke-string-2', 'stroke-string-3', 'stroke-string-4', 'stroke-string-5', 'stroke-string-6'];
const PATH_STAGES = 5;

// A game lane inside an amp: head with knobs and pilot light, the lane where the grille cloth would be
const AmpHero: React.FC = () => (
  <figure className="relative min-w-0" aria-label="Ilustração do modo de prática: seis cordas, notas e pontuação em tempo real">
    <div className="cabinet lg:-mr-16 xl:-mr-24 lg:rotate-[-1.5deg]">
      <div aria-hidden="true" className="metal flex items-center gap-3 rounded-t-xl px-4 py-3 sm:gap-5">
        <span className="font-display text-xl font-bold tracking-tight text-ink-100">PRGB <span className="text-amp-300">Amp</span></span>
        <span className="ml-auto flex items-center gap-3 sm:gap-4">
          {['Ganho', 'Tom', 'Volume'].map((name) => (
            <span key={name} className="flex flex-col items-center gap-1"><span className="knob" /><span className="font-mono text-[0.625rem] uppercase tracking-wider text-ink-200">{name}</span></span>
          ))}
          <span className="jewel" />
        </span>
      </div>
      <div aria-hidden="true" className="relative overflow-hidden rounded-b-xl bg-ink-950">
        <div className="flex items-center justify-between px-4 pt-3 font-mono text-xs sm:px-5">
          <span className="text-ink-300">PONTUAÇÃO <span className="ml-1 text-lg font-bold text-amp-300">2.450</span></span>
          <span className="rounded-full border border-near/40 px-2 py-0.5 font-bold text-near">12 · ×2</span>
        </div>
        <svg viewBox="0 0 560 270" fill="none" className="block w-full">
          {[190, 300, 410, 520].map((x) => <path key={x} d={`M${x} 28V250`} className="stroke-ink-700" />)}
          {[44, 82, 120, 158, 196, 234].map((y, index) => (
            <g key={y} className="pluck">
              <text x="18" y={y + 5} className="fill-ink-300 font-mono text-[0.875rem]">{['e', 'B', 'G', 'D', 'A', 'E'][index]}</text>
              <path d={`M40 ${y}H560`} className={STRING_FILLS[index]} strokeWidth={1.5 + index * 0.45} opacity="0.75" />
            </g>
          ))}
          <path d="M112 18V256" className="stroke-signal-400" strokeWidth="14" opacity="0.18" />
          <path d="M112 18V256" className="stroke-signal-400" strokeWidth="3" />
          <g className="drift">
            {([[112, 196, '5', 'fill-string-5'], [112, 234, '0', 'fill-string-6'], [222, 234, '0', 'fill-string-6'], [296, 234, '0', 'fill-string-6'], [360, 196, '7', 'fill-string-5'], [360, 158, '9', 'fill-string-4'], [450, 120, '7', 'fill-string-3'], [522, 82, '5', 'fill-string-2']] as const).map(([x, y, fret, fill], index) => (
              <g key={index}>
                <circle cx={x} cy={y} r="17" className={fill} />
                <text x={x} y={y + 6} textAnchor="middle" className="fill-ink-950 font-mono text-[1.0625rem] font-bold">{fret}</text>
              </g>
            ))}
          </g>
          <text x="132" y="176" className="fill-hit font-display text-[1.375rem] font-bold">Perfeito!</text>
        </svg>
      </div>
    </div>
    <figcaption className="relative mx-auto mt-6 max-w-md text-center text-sm leading-6 text-ink-300">
      Cada linha é uma corda (a de baixo é a mais grossa). O número é a casa: 0 é a corda solta. Toque a nota quando ela cruzar a linha de acerto.
    </figcaption>
  </figure>
);

// The neck that closes the hero: frets closing up as they go, position dots and six strings
const Neck: React.FC<{ slim?: boolean }> = ({ slim = false }) => (
  <svg viewBox="0 0 1440 96" preserveAspectRatio="none" fill="none" aria-hidden="true" className={'neck block w-full ' + (slim ? 'h-10' : 'h-16 sm:h-20')}>
    {[150, 290, 422, 547, 665, 776, 881, 980, 1074, 1162, 1246, 1325, 1399].map((x) => <path key={x} d={`M${x} 0V96`} className="stroke-ink-500" strokeWidth="3" />)}
    {[354, 606, 828, 1028].map((x) => <circle key={x} cx={x} cy="48" r="6" className="fill-ink-300" opacity="0.5" />)}
    {STRING_FILLS.map((stroke, index) => <path key={stroke} d={`M0 ${10 + index * 15.2}H1440`} className={`pluck ${stroke}`} strokeWidth={1 + index * 0.45} />)}
  </svg>
);

interface TileProps {
  icon: LucideIcon;
  title: string;
  description: string;
  onClick: () => void;
  className?: string;
  children?: React.ReactNode; // the tile's own drawing
}

const Tile: React.FC<TileProps> = ({ icon: Icon, title, description, onClick, className = '', children }) => (
  <button type="button" onClick={onClick} className={`lift group flex w-full cursor-pointer flex-col overflow-hidden rounded-3xl border p-5 text-left transition sm:p-6 ${className}`}>
    <span className="flex items-center gap-3">
      <Icon size={24} className="shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1 font-display text-xl font-bold tracking-tight text-ink-100 sm:text-2xl">{title}</span>
      <ArrowRight size={20} className="shrink-0 transition group-hover:translate-x-1" aria-hidden="true" />
    </span>
    <span className="mt-2 block text-sm leading-6 text-ink-200">{description}</span>
    {children}
  </button>
);

interface PedalProps {
  title: string;
  description: string;
  tone: string; // the pedal's paint
  lit?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

const Pedal: React.FC<PedalProps> = ({ title, description, tone, lit = false, disabled = false, onClick }) => (
  <button type="button" onClick={onClick} disabled={disabled} className={`pedal group flex cursor-pointer flex-col items-center gap-3 rounded-3xl p-4 text-center disabled:cursor-default ${tone}`}>
    <span aria-hidden="true" className="flex w-full items-center justify-between px-1"><span className="knob knob-low" /><span className={`led ${lit ? 'led-on' : ''}`} /><span className="knob knob-high" /></span>
    <span className="flex flex-1 flex-col gap-1">
      <span className="font-display text-lg font-bold leading-tight text-ink-100">{title}</span>
      <span className="text-xs leading-5 text-ink-200">{description}</span>
    </span>
    <span aria-hidden="true" className="footswitch" />
  </button>
);

export const Landing: React.FC<LandingProps> = (props) => {
  const { continueTitle, onSearch, onOnline, isAudioRunning } = props;
  // One filled button on the first screen: going back to the last song when there is one, the demo otherwise
  const primary = 'footplate group flex min-h-20 cursor-pointer items-center gap-4 rounded-2xl py-3 pl-3 pr-7 text-left transition';
  const filled = ' bg-amp-400 text-ink-950 shadow-glow-amp hover:bg-amp-300';
  const outlined = ' border border-ink-500 bg-ink-900 text-ink-100 hover:border-amp-400';
  const disc = 'flex size-14 shrink-0 items-center justify-center rounded-full ';
  return (
    <main id="main-content" className="scroll-mt-16">
      <section aria-labelledby="hero-title" className="stage relative isolate overflow-hidden">
        <div className={WRAP + ' pb-10 pt-8 sm:pt-12 lg:pb-12'}>
          {props.challenge}
          <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_1fr] lg:gap-10">
            <div className="min-w-0">
              <p className={EYEBROW + ' text-amp-300'}>Grátis. Sem instalar. Só tocar.</p>
              <h1 id="hero-title" className="mt-4 font-display text-[3rem] font-bold leading-[0.95] tracking-[-0.05em] sm:text-7xl lg:text-[3.75rem] xl:text-[4.5rem]">
                Guitarra de verdade.<br /><span className="text-amp-400">Direto no navegador.</span>
              </h1>
              <div className="-mx-5 mt-5 sm:-mx-8 lg:hidden"><Neck slim /></div>
              <p className="mt-5 max-w-md text-lg leading-7 text-ink-200">Plugue sua guitarra, escolha o timbre e toque. Cada nota é um passo no seu próximo riff.</p>
              <div className="mt-7 flex flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap">
                {continueTitle !== null && (
                  <button type="button" onClick={props.onContinue} disabled={props.isRestoring} className={primary + filled + ' disabled:cursor-wait disabled:opacity-70'}>
                    <span className={disc + 'bg-ink-950 text-amp-300'}><History size={26} aria-hidden="true" /></span>
                    <span className="min-w-0"><span className="block font-display text-2xl font-bold">{props.isRestoring ? 'Abrindo…' : 'Continuar'}</span><span className="block max-w-48 truncate text-xs font-semibold">{continueTitle}</span></span>
                  </button>
                )}
                <button type="button" onClick={props.onPlayDemo} className={primary + (continueTitle === null ? filled : outlined)}>
                  <span className={disc + (continueTitle === null ? 'bg-ink-950 text-amp-300' : 'bg-ink-800 text-amp-300')}><Play size={26} className="ml-1 fill-current" aria-hidden="true" /></span>
                  <span><span className="block font-display text-2xl font-bold">Tocar agora</span><span className="block text-xs font-semibold">Pentatônica em Lá menor · ~20 s</span></span>
                </button>
              </div>
              <div className="mt-2 flex flex-wrap gap-x-5">
                {onSearch ? (
                  <button type="button" onClick={onSearch} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg text-sm font-bold text-signal-300 underline-offset-4 hover:underline"><Search size={16} aria-hidden="true" /> Buscar músicas</button>
                ) : (
                  <button type="button" onClick={props.onRepertoire} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg text-sm font-bold text-signal-300 underline-offset-4 hover:underline"><Music size={16} aria-hidden="true" /> Repertório</button>
                )}
                <p className="flex min-h-11 items-center gap-2 text-xs text-ink-300"><Check size={14} className="text-hit" aria-hidden="true" /> Sem cadastro para tocar. O ranking é opcional.</p>
              </div>
              <aside aria-label="O que você precisa" className="mt-4 max-w-xl border-t border-ink-700 pt-4">
                <p className="text-xs leading-6 text-ink-200"><strong className="mr-2 uppercase tracking-wider text-ink-100">O que você precisa</strong>Guitarra · interface de áudio USB · fones de ouvido · Chrome, Edge ou Firefox.</p>
                <p className="mt-1 text-xs leading-5 text-ink-300">O navegador pede o microfone porque é por essa entrada que o PRGB escuta a guitarra: o áudio fica no seu computador e não é enviado.</p>
              </aside>
            </div>
            <AmpHero />
          </div>
        </div>
        <div className="hidden lg:block"><Neck /></div>
      </section>

      <section aria-labelledby="pick-title" className={WRAP + ' pt-12 lg:pt-16'}>
        <h2 id="pick-title" className={TITLE}>O que você quer tocar?</h2>
        <p className="mt-3 max-w-xl text-base text-ink-300">Nunca tocou? Comece pela Trilha. Já tem prática? Monte uma sessão ou escolha um exercício.</p>

        <h3 className={EYEBROW + ' mt-10 text-amp-300'}>Aprender</h3>
        <div className="mt-3 rounded-3xl border border-ink-700 bg-ink-900 p-5 sm:p-7">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="max-w-lg text-sm leading-6 text-ink-200"><strong className="font-display text-2xl text-ink-100">{TRAIL_STEP_COUNT} exercícios, um caminho.</strong><br />Do primeiro som ao material mais difícil, em {TRAIL.length} etapas. Nada fica bloqueado.</p>
            <button type="button" onClick={props.onTrail} className="flex min-h-12 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-amp-400 px-5 font-bold text-ink-950 transition hover:bg-amp-300">
              <Route size={18} aria-hidden="true" /> Trilha: começar aqui
            </button>
          </div>
          <ol aria-label="Primeiras etapas da trilha" className="path mt-7">
            {TRAIL.slice(0, PATH_STAGES).map((stage, index) => (
              <li key={stage.id} className="path-step">
                <span aria-hidden="true" className={'path-node ' + (index === 0 ? 'bg-amp-400 text-ink-950' : 'bg-ink-800 text-amp-300')}>{index + 1}</span>
                <span className="text-sm font-semibold leading-5 text-ink-100">{stage.title}</span>
              </li>
            ))}
            <li className="path-step">
              <span aria-hidden="true" className="path-node bg-ink-950 text-ink-300">…</span>
              <span className="text-sm leading-5 text-ink-300">mais {TRAIL.length - PATH_STAGES} etapas</span>
            </li>
          </ol>
          <div className="mt-7 border-t border-ink-700 pt-5">
            <button type="button" onClick={() => props.onLibrary()} className="group flex min-h-11 w-full cursor-pointer flex-wrap items-center gap-x-3 rounded-lg text-left">
              <Dumbbell size={20} className="shrink-0 text-amp-300" aria-hidden="true" />
              <span className="font-display text-xl font-bold text-ink-100">Exercícios</span>
              <span className="min-w-0 flex-1 basis-48 text-sm text-ink-300">Escalas, acordes e técnicas, em qualquer tom. Funciona sem internet.</span>
              <span className="flex items-center gap-2 text-sm font-bold text-amp-300">Ver todos <ArrowRight size={16} className="transition group-hover:translate-x-1" aria-hidden="true" /></span>
            </button>
            <div role="group" aria-label="Exercícios por categoria" className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              {EXERCISE_CATEGORIES.map((category) => (
                <button key={category.id} type="button" onClick={() => props.onLibrary(category.id)}
                  className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-ink-700 bg-ink-950 px-4 text-left text-sm font-semibold text-ink-100 transition hover:border-amp-400 hover:text-amp-300">
                  <CategoryIcon id={category.id} size={16} className="shrink-0 text-amp-300" /> {category.title}
                </button>
              ))}
            </div>
          </div>
        </div>

        <h3 className={EYEBROW + ' mt-12 text-signal-300'}>Praticar</h3>
        <div className="mt-3 grid gap-4 lg:grid-cols-[1.35fr_1fr]">
          <Tile icon={InfinityIcon} title="Frases infinitas" description="Frases de blues e rock que repetem sem parar, esperando você tocar cada nota." onClick={() => props.onLibrary('frases')}
            className="loop-art justify-between border-signal-500/40 bg-ink-900 text-signal-300 hover:border-signal-400">
            <svg viewBox="0 0 420 130" fill="none" aria-hidden="true" className="mt-4 w-full">
              <path d="M210 65C170 8 40 8 40 65s130 57 170 0 170-57 170 0-130 57-170 0Z" className="stroke-signal-400" strokeWidth="2" strokeDasharray="2 8" />
              {([[40, 65, '5', 'fill-string-5'], [105, 24, '7', 'fill-string-4'], [210, 65, '8', 'fill-string-6'], [315, 106, '7', 'fill-string-2'], [380, 65, '5', 'fill-string-1']] as const).map(([x, y, fret, fill]) => (
                <g key={x}><circle cx={x} cy={y} r="17" className={fill} /><text x={x} y={y + 6} textAnchor="middle" className="fill-ink-950 font-mono text-[1.0625rem] font-bold">{fret}</text></g>
              ))}
            </svg>
          </Tile>
          <div className="grid gap-4">
            <Tile icon={ListChecks} title="Sessão de prática" description="Vários exercícios em sequência, por etapa, por tempo ou montada por você." onClick={props.onSession}
              className="border-ink-700 bg-ink-900 text-signal-300 hover:border-signal-400">
              <span aria-hidden="true" className="mt-4 flex gap-1.5">{['flex-[2]', 'flex-[3]', 'flex-[2]', 'flex-[4]', 'flex-[2]'].map((size, index) => <span key={index} className={`h-2 rounded-full ${size} ${index === 0 ? 'bg-signal-400' : 'bg-ink-600'}`} />)}</span>
            </Tile>
            <Tile icon={Grid3x3} title="Treino de acordes" description="Toque o acorde pedido e troque para o próximo, com ou sem cronômetro. Experimental." onClick={props.onChords}
              className="border-ink-700 bg-ink-900 text-signal-300 hover:border-signal-400">
              <span aria-hidden="true" className="mt-4 flex gap-2 font-mono text-sm font-bold">{['Em', 'C', 'G', 'D'].map((chord, index) => <span key={chord} className={`flex size-10 items-center justify-center rounded-lg border ${index === 0 ? 'border-amp-400 bg-amp-500/10 text-amp-300' : 'border-ink-600 text-ink-200'}`}>{chord}</span>)}</span>
            </Tile>
          </div>
        </div>

        <h3 className={EYEBROW + ' mt-12 text-hit'}>Tocar músicas</h3>
        <div className="mt-3 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
          <div className="setlist rounded-3xl border border-ink-700 bg-ink-900 p-5 sm:p-7">
            <p className="flex items-baseline justify-between gap-3 border-b-2 border-ink-600 pb-3"><span className="font-display text-2xl font-bold text-ink-100">Setlist da casa</span><span className="font-mono text-xs text-ink-300">{SONG_CATALOG.length} peças</span></p>
            <ol>
              {SONG_CATALOG.slice(0, 5).map(({ info }, index) => (
                <li key={info.code} className="flex h-12 items-center gap-4 border-b border-ink-700">
                  <span aria-hidden="true" className="font-mono text-sm font-bold text-amp-300">{String(index + 1).padStart(2, '0')}</span>
                  <span className="min-w-0 flex-1 truncate font-display text-base font-bold text-ink-100">{info.title}</span>
                  <span className="hidden truncate text-xs text-ink-300 sm:block">{info.composer}</span>
                </li>
              ))}
            </ol>
            <p className="mt-4 text-sm text-ink-300">Peças de domínio público e originais. Cada peça diz se vale para o ranking.</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button type="button" onClick={props.onRepertoire} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl bg-amp-400 px-5 font-bold text-ink-950 transition hover:bg-amp-300"><Music size={18} aria-hidden="true" /> Repertório completo</button>
              {onSearch && (
                <button type="button" onClick={onSearch} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-xl border border-ink-500 px-4 text-left text-sm font-semibold text-ink-100 transition hover:border-signal-400"><Search size={18} className="shrink-0 text-signal-300" aria-hidden="true" /> Buscar músicas (experimental)</button>
              )}
            </div>
            {onSearch && <p className="mt-2 text-xs leading-5 text-ink-300">A busca traz tablaturas de outros artistas, de um banco externo. Sem ranking.</p>}
          </div>

          <section id="modos" aria-labelledby="modes-title" className="flex scroll-mt-20 flex-col gap-3">
            <h4 id="modes-title" className="sr-only">Modos de jogo</h4>
            <Tile icon={Guitar} title="Play Free" description="Só ouvir a guitarra e ver as notas" onClick={props.onFreePlay} className="flex-1 border-ink-700 bg-ink-900 text-amp-300 hover:border-amp-400" />
            <Tile icon={Users} title="Jogar em dupla" description="Duas guitarras no mesmo computador. Exige uma interface de áudio com 2 entradas." onClick={props.onDuo} className="flex-1 border-ink-700 bg-ink-900 text-amp-300 hover:border-amp-400" />
            {onOnline && <Tile icon={Wifi} title="Dupla online" description="Toque junto a distância. Exige conta no ranking (18+); vocês não se ouvem, só o placar é compartilhado." onClick={onOnline} className="flex-1 border-ink-700 bg-ink-900 text-signal-300 hover:border-signal-400" />}
          </section>
        </div>
      </section>

      <section aria-labelledby="setup-title" className={WRAP + ' pt-14 lg:pt-20'}>
        <h2 id="setup-title" className={TITLE}>Prepare a guitarra</h2>
        <p className="mt-3 max-w-xl text-base text-ink-300">Seu pedalboard antes do primeiro acorde: entrada, afinação, timbre e atraso.</p>
        <div className="board mt-6 grid grid-cols-2 gap-3 rounded-3xl p-3 sm:gap-5 sm:p-5 lg:grid-cols-4">
          <Pedal title={isAudioRunning ? 'Áudio conectado' : 'Conectar áudio'} description={isAudioRunning ? 'Entrada de áudio ativa' : 'O navegador vai pedir o microfone: é a entrada da sua interface'}
            tone="pedal-amp" lit={isAudioRunning} disabled={isAudioRunning} onClick={props.onConnect} />
          <Pedal title="Áudio e afinador" description="Entrada, saída, buffer e latência" tone="pedal-signal" lit onClick={props.onAudio} />
          <Pedal title="Timbre do amp" description="Simulador PRGB Amp: ganho, gabinete e reverb" tone="pedal-amp" onClick={props.onAmp} />
          <Pedal title="Teste de latência" description={props.latencyAdjustMs > 0 ? `Ajuste salvo: ${props.latencyAdjustMs} ms` : 'Ajusta a pontuação ao seu equipamento'} tone="pedal-signal" lit={props.latencyAdjustMs > 0} onClick={props.onLatency} />
        </div>
        <div className="mt-3">{props.heard}</div>
      </section>

      <div className="pt-14">{props.records}</div>

      <section aria-labelledby="steps-title" className="border-y border-ink-700/70 bg-ink-900/50">
        <div className={WRAP + ' py-12 lg:py-16'}>
          <p className={EYEBROW + ' text-amp-300'}>Como funciona</p>
          <h2 id="steps-title" className={TITLE + ' mt-3'}>Do cabo ao primeiro riff.</h2>
          <ol className="patch mt-8">
            {[
              { title: 'Plugue a interface', description: 'Conecte a guitarra à sua interface USB e permita o acesso ao áudio no navegador. Escolha a entrada, monte a rota e use o afinador integrado. A latência depende do seu navegador e do seu equipamento.' },
              { title: 'Ache o seu timbre', description: 'O PRGB Amp é um simulador de amplificador em tempo real: ajuste o ganho, o gabinete e o reverb. Use fones.' },
              { title: 'Dê o play. Toque.', description: `Siga as notas e veja Perfeito, Bom ou Errou enquanto monta o combo. Repita o trecho até sair. ${onSearch ? 'Exercícios próprios e busca em banco de tablaturas externo.' : 'Exercícios próprios do PRGB.'}` }
            ].map(({ title, description }, index) => (
              <li key={title} className="patch-step">
                <span aria-hidden="true" className="jack">{index + 1}</span>
                <div><h3 className="font-display text-xl font-bold">{title}</h3><p className="mt-2 max-w-sm text-sm leading-6 text-ink-300">{description}</p></div>
              </li>
            ))}
          </ol>
          <div className="mt-12 flex flex-col items-start justify-between gap-4 rounded-3xl border border-amp-500/30 bg-amp-500/5 p-5 sm:flex-row sm:items-center sm:p-7">
            <div className="flex items-center gap-4"><AudioLines size={32} className="shrink-0 text-amp-300" aria-hidden="true" /><div><p className="font-display text-xl font-bold">Feito para quem quer tocar.</p><p className="mt-1 text-sm text-ink-300">PRGB é grátis. Seu apoio ajuda o projeto a seguir em frente.</p></div></div>
            <a href={props.supportHref} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-2 rounded-lg py-2 text-sm font-semibold text-amp-300 hover:text-amp-200"><Heart size={17} className="shrink-0" aria-hidden="true" /><span>{props.supportLabel}</span><ArrowRight size={16} className="shrink-0" aria-hidden="true" /></a>
          </div>
        </div>
      </section>
    </main>
  );
};
