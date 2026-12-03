import React, { useState } from 'react';
import {
  CircleUserRound, Disc3, Dumbbell, Ellipsis, Guitar, ListMusic, Palette, Trophy, Users, X, Award, type LucideIcon
} from 'lucide-react';
import { EXERCISE_CATEGORIES, type ExerciseCategoryId } from '../services/exercises';
import { BrandMark } from './BrandMark';
import { ModalFrame } from './ModalFrame';
import { EntryItem, MenuButton } from './navMenu';
import {
  audioEntries, duoEntries, helpEntries, musicEntries, practiceEntries, youEntries,
  type NavActionId, type NavEntry, type NavSection, type NavState
} from './navModel';

// The menu of the site: the top bar on wide screens and the tab bar with its sheets on phones. It is on every screen
// outside a game, so every place is at most two taps away from anywhere.

export interface SiteNavProps extends NavState {
  current: NavSection;
  onNavigate: (id: NavActionId, category?: ExerciseCategoryId) => void;
  onLegal?: (hash: string) => void; // opens a legal page from wherever the player is
}

const run = (props: SiteNavProps, close: () => void) => (id: NavActionId, event: React.MouseEvent) => {
  close();
  if (id === 'support' || id === 'licenses') return; // a plain link: the browser opens it
  if (id === 'privacy' || id === 'terms') {
    event.preventDefault();
    props.onLegal?.(id === 'privacy' ? '#privacidade' : '#termos');
    return;
  }
  props.onNavigate(id);
};

const MenuList: React.FC<{ props: SiteNavProps; close: () => void; entries: NavEntry[]; itemClass?: (entry: NavEntry) => string }> = ({ props, close, entries, itemClass }) => (
  <>
    {entries.map((entry) => <EntryItem key={entry.id} entry={entry} role="menuitem" onSelect={run(props, close)} className={itemClass?.(entry)} />)}
  </>
);

const CATEGORY_CHIP = 'flex min-h-11 cursor-pointer items-center rounded-lg border border-ink-700 px-2.5 text-xs font-semibold text-ink-200 transition hover:border-amp-400 hover:text-amp-300';

export const PracticeMenu: React.FC<{ props: SiteNavProps; close: () => void }> = ({ props, close }) => (
  <>
    {/* Play Free has its own item in the bar from 80rem up */}
    <MenuList props={props} close={close} entries={practiceEntries(props)} itemClass={(entry) => entry.id === 'freeplay' ? 'xl:hidden' : ''} />
    <p aria-hidden="true" className="eyebrow mt-2 border-t border-ink-700 px-2.5 pt-3 text-ink-300">Exercícios por categoria</p>
    <div role="group" aria-label="Exercícios por categoria" className="grid grid-cols-2 gap-1.5 p-2">
      {EXERCISE_CATEGORIES.map((category) => (
        <button key={category.id} type="button" role="menuitem" className={CATEGORY_CHIP}
          onClick={() => { close(); props.onNavigate('exercises', category.id); }}>{category.title}</button>
      ))}
    </div>
  </>
);

const DIRECT = 'menu-trigger flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-2.5 text-sm font-bold whitespace-nowrap text-ink-100 transition hover:bg-ink-800 hover:text-amp-300';

const Direct: React.FC<{ label: string; icon: LucideIcon; onClick: () => void; current?: boolean; className?: string; ariaLabel?: string }> = ({ label, icon: Icon, onClick, current, className = '', ariaLabel }) => (
  <button type="button" data-menu-trigger aria-current={current ? 'page' : undefined} aria-label={ariaLabel} onClick={onClick} className={DIRECT + ' ' + className}>
    <Icon size={16} aria-hidden="true" className="shrink-0 text-amp-300 max-2xl:hidden" />{label}
  </button>
);

const AudioDot: React.FC<{ on: boolean }> = ({ on }) => <span aria-hidden="true" className={'size-2.5 shrink-0 rounded-full ' + (on ? 'bg-hit' : 'bg-amp-400 ring-2 ring-amp-400/35')} />;

/** The top bar. Below 64rem it keeps only the brand, the audio state and the account: the rest is in the tab bar. */
export const SiteHeader: React.FC<SiteNavProps> = (props) => {
  const { current, isAudioRunning, rankingOn, hasAccount, onNavigate } = props;
  const accountLabel = hasAccount ? 'Minha conta' : 'Entrar';
  return (
    <header className="relative z-40 shrink-0 border-b-2 border-ink-700 bg-ink-950">
      <div data-menubar className="mx-auto flex min-h-16 phone-land:min-h-12 max-w-[90rem] items-center gap-1 px-4 sm:px-6">
        <button type="button" onClick={() => onNavigate('home')} aria-label="PRGB: início" className="mr-1 flex min-h-11 cursor-pointer items-center rounded-lg xl:mr-3">
          <BrandMark size={32} />
        </button>
        <nav aria-label="Principal" className="hidden items-center lg:flex">
          <MenuButton label="Praticar" menuLabel="Praticar" current={current === 'praticar'}>{(close) => <PracticeMenu props={props} close={close} />}</MenuButton>
          <MenuButton label="Músicas" menuLabel="Músicas" current={current === 'musicas'}>{(close) => <MenuList props={props} close={close} entries={musicEntries(props)} />}</MenuButton>
          <MenuButton menuLabel="Dupla" label={<>Dupla{rankingOn && <span aria-hidden="true" className="rounded-sm bg-signal-400 px-1 font-mono text-[0.5625rem] leading-4 font-bold tracking-wider text-ink-950 uppercase">online</span>}</>}
            ariaLabel="Dupla">{(close) => <MenuList props={props} close={close} entries={duoEntries(props)} />}</MenuButton>
          <Direct label="Play Free" icon={Guitar} onClick={() => onNavigate('freeplay')} className="max-xl:hidden" />
          {rankingOn && <Direct label="Ranking" icon={Trophy} onClick={() => onNavigate('ranking')} />}
          <Direct label="Progresso" icon={Award} current={current === 'progresso'} onClick={() => onNavigate('progress')} />
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <span role="status" className="sr-only">Áudio {isAudioRunning ? 'conectado' : 'desconectado'}</span>
          <MenuButton className="max-lg:hidden" align="right" menuLabel="Áudio" ariaLabel={isAudioRunning ? 'Áudio conectado' : 'Áudio desconectado'}
            buttonClassName={'border ' + (isAudioRunning ? 'border-ink-600' : 'border-amp-500/60')}
            label={<><AudioDot on={isAudioRunning} />Áudio</>}>{(close) => <MenuList props={props} close={close} entries={audioEntries(props)} />}</MenuButton>
          <button type="button" onClick={() => onNavigate('audio')} aria-label={isAudioRunning ? 'Áudio conectado' : 'Áudio desconectado'}
            className={'flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm font-bold lg:hidden ' + (isAudioRunning ? 'border-ink-600' : 'border-amp-500/60 text-amp-300')}>
            <AudioDot on={isAudioRunning} />Áudio
          </button>
          <Direct label="Aparência" icon={Palette} current={current === 'aparencia'} onClick={() => onNavigate('appearance')} className="max-xl:hidden" />
          {rankingOn
            ? (
              <button type="button" onClick={() => onNavigate('account')} aria-label={hasAccount ? 'Minha conta' : 'Entrar no ranking'}
                className="flex min-h-11 min-w-11 cursor-pointer items-center gap-1.5 rounded-lg border border-ink-600 px-2.5 text-sm font-bold whitespace-nowrap text-ink-100 transition hover:border-amp-400 hover:text-amp-300">
                <CircleUserRound size={17} aria-hidden="true" className="shrink-0 text-amp-300" /><span className="max-[23rem]:sr-only">{accountLabel}</span>
              </button>
            )
            : <Direct label="Aparência" icon={Palette} onClick={() => onNavigate('appearance')} className="lg:hidden" />}
          <MenuButton className="max-lg:hidden" align="right" menuLabel="Mais opções" ariaLabel="Mais opções" chevron={false} label={<Ellipsis size={20} aria-hidden="true" />}>
            {(close) => (
              <>
                <MenuList props={props} close={close} entries={youEntries(props).filter((entry) => entry.id === 'appearance')} itemClass={() => 'xl:hidden'} />
                <MenuList props={props} close={close} entries={helpEntries(props)} />
              </>
            )}
          </MenuButton>
        </div>
      </div>
    </header>
  );
};

export type SheetId = 'praticar' | 'musicas' | 'dupla' | 'mais';

const SHEET_TITLE: Record<SheetId, string> = { praticar: 'Praticar', musicas: 'Músicas', dupla: 'Jogar em dupla', mais: 'Mais' };

/** What a tab of the phone opens: the same places as the drop-downs, in a sheet that comes up from the bar. */
export const SheetContent: React.FC<{ sheet: SheetId; props: SiteNavProps; close: () => void }> = ({ sheet, props, close }) => {
  const list = (entries: NavEntry[], grid = '') => (
    <div className={'grid gap-1 ' + grid}>
      {entries.map((entry) => <EntryItem key={entry.id} entry={entry} onSelect={run(props, close)} />)}
    </div>
  );
  const groupTitle = (text: string) => <h3 className="eyebrow mt-4 mb-1 border-t border-ink-700 pt-3 text-ink-300">{text}</h3>;
  if (sheet === 'praticar') return list(practiceEntries(props));
  if (sheet === 'musicas') return list(musicEntries(props));
  if (sheet === 'dupla') return list(duoEntries(props));
  const compact = (entries: NavEntry[]) => entries.map(({ hint: _hint, ...entry }) => entry);
  return (
    <>
      {list(youEntries(props))}
      {groupTitle('Guitarra e áudio')}
      {list(audioEntries(props))}
      {groupTitle('Ajuda e projeto')}
      {list(compact(helpEntries(props)), 'grid-cols-2')}
    </>
  );
};

const TAB = 'tab-item flex min-h-16 min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-1 phone-land:min-h-12 phone-land:flex-row phone-land:gap-2 text-[0.6875rem] font-bold text-ink-200 transition hover:text-amp-300';

/** The bar at the bottom of the phone. It is part of the layout, not over it: it never covers the screen. */
export const TabBar: React.FC<SiteNavProps> = (props) => {
  const [sheet, setSheet] = useState<SheetId | null>(null);
  const { current, rankingOn } = props;
  const sheetTab = (id: SheetId, label: string, Icon: LucideIcon, active: boolean) => (
    <button type="button" aria-haspopup="dialog" aria-expanded={sheet === id} aria-current={active ? 'page' : undefined} onClick={() => setSheet(id)} className={TAB}>
      <Icon size={21} aria-hidden="true" />{label}
    </button>
  );
  return (
    <>
      <nav aria-label="Principal" className="flex shrink-0 border-t-2 border-ink-700 bg-ink-950 pb-[env(safe-area-inset-bottom)] lg:hidden">
        {sheetTab('praticar', 'Praticar', Dumbbell, current === 'praticar')}
        {sheetTab('musicas', 'Músicas', ListMusic, current === 'musicas')}
        {sheetTab('dupla', 'Dupla', Users, false)}
        <button type="button" onClick={() => props.onNavigate(rankingOn ? 'ranking' : 'progress')} aria-current={!rankingOn && current === 'progresso' ? 'page' : undefined} className={TAB}>
          {rankingOn ? <Trophy size={21} aria-hidden="true" /> : <Award size={21} aria-hidden="true" />}{rankingOn ? 'Ranking' : 'Progresso'}
        </button>
        {sheetTab('mais', 'Mais', Disc3, current === 'aparencia' || (rankingOn && current === 'progresso'))}
      </nav>
      {sheet !== null && (
        <ModalFrame titleId="site-sheet-title" onClose={() => setSheet(null)} className="sheet-bottom overflow-y-auto">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 id="site-sheet-title" className="text-2xl">{SHEET_TITLE[sheet]}</h2>
            <button type="button" onClick={() => setSheet(null)} aria-label="Fechar" className="flex size-11 cursor-pointer items-center justify-center rounded-lg text-ink-300 hover:bg-ink-800">
              <X size={20} aria-hidden="true" />
            </button>
          </div>
          <SheetContent sheet={sheet} props={props} close={() => setSheet(null)} />
        </ModalFrame>
      )}
    </>
  );
};
