import React from 'react';
import { Award, CircleHelp, Dumbbell, LayoutGrid, Music, Palette, PlugZap, Route, Search, Sliders, Trophy, type LucideIcon } from 'lucide-react';

export interface SiteNavProps {
  isAudioRunning: boolean;
  onExercises: () => void;
  onTrail: () => void;
  onRepertoire: () => void;
  onSearch: (() => void) | null; // null when the external catalog is hidden
  onAudio: () => void;
  onRanking: (() => void) | null; // null when the ranking is not configured
  onGuide?: () => void; // opens the first-visit guide again; without it the tab bar has no Guia tab
}

interface NavItem {
  label: string;
  ariaLabel?: string;
  icon: LucideIcon;
  onSelect?: () => void; // without it, the item is a link to the game modes on the landing
}

const navItems = ({ onExercises, onTrail, onRepertoire, onSearch, onRanking }: SiteNavProps): NavItem[] => [
  { label: 'Exercícios', icon: Dumbbell, onSelect: onExercises },
  { label: 'Trilha', icon: Route, onSelect: onTrail },
  { label: 'Repertório', icon: Music, onSelect: onRepertoire },
  ...(onSearch ? [{ label: 'Buscar', ariaLabel: 'Buscar músicas', icon: Search, onSelect: onSearch }] : []),
  { label: 'Modos', icon: LayoutGrid },
  ...(onRanking ? [{ label: 'Ranking', icon: Trophy, onSelect: onRanking }] : [])
];

const NavEntry: React.FC<{ item: NavItem; iconSize: number; className: string; compact?: boolean }> = ({ item, iconSize, className, compact = false }) => {
  const { label, ariaLabel, icon: Icon, onSelect } = item;
  // Compact: below xl the header has no room for every word, so the icon stands in (the name stays for readers and tooltips)
  // On a wide header the words stand alone; the icons only replace them where the words do not fit
  const content = <><Icon size={iconSize} className={compact ? 'shrink-0 xl:hidden' : 'shrink-0'} aria-hidden="true" />{compact ? <span className="hidden xl:inline">{label}</span> : label}</>;
  const name = compact ? ariaLabel ?? label : ariaLabel;
  return onSelect
    ? <button type="button" aria-label={name} title={compact ? label : undefined} onClick={onSelect} className={className}>{content}</button>
    : <a href="#modos" aria-label={name} title={compact ? label : undefined} className={className}>{content}</a>;
};

export const HeaderNav: React.FC<SiteNavProps> = (props) => (
  <nav aria-label="Principal" className="hidden items-center gap-1 lg:flex">
    {navItems(props).map((item) => (
      <NavEntry key={item.label} item={item} iconSize={16} compact
        className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-2 text-sm font-semibold text-ink-200 transition hover:bg-ink-800 hover:text-amp-300 xl:px-2.5" />
    ))}
  </nav>
);

// Stands for the audio item on wide screens: it shows the state and opens the panel that fixes it
export const AudioChip: React.FC<Pick<SiteNavProps, 'isAudioRunning' | 'onAudio'>> = ({ isAudioRunning, onAudio }) => (
  <button type="button" onClick={onAudio}
    className={`hidden min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm font-semibold transition hover:bg-ink-800 lg:flex ${isAudioRunning ? 'border-ink-700 text-ink-200' : 'border-amp-500/50 text-amp-300'}`}>
    <span aria-hidden="true" className={`size-2 rounded-full ${isAudioRunning ? 'bg-hit' : 'bg-amp-400'}`} />
    {isAudioRunning ? 'Áudio conectado' : 'Conectar áudio'}
  </button>
);

// Opens the guide of everything the site does. Same size and breakpoint rule as the other header buttons
export const GuideButton: React.FC<{ onOpen: () => void }> = ({ onOpen }) => (
  <button type="button" onClick={onOpen} aria-label="Guia" title="Guia: o que dá para fazer aqui"
    className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-2 text-sm font-semibold text-ink-200 transition hover:bg-ink-800 hover:text-amp-300">
    <CircleHelp size={18} className="shrink-0" aria-hidden="true" /><span className="hidden whitespace-nowrap 2xl:inline">Guia</span>
  </button>
);

// Opens the progress screen. Same size and breakpoint rule as the appearance button
export const ProgressButton: React.FC<{ onOpen: () => void }> = ({ onOpen }) => (
  <button type="button" onClick={onOpen} aria-label="Meu progresso" title="Meu progresso"
    className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-2 text-sm font-semibold text-ink-200 transition hover:bg-ink-800 hover:text-amp-300">
    <Award size={18} className="shrink-0" aria-hidden="true" /><span className="hidden whitespace-nowrap 2xl:inline">Progresso</span>
  </button>
);

// Opens the appearance screen. Icon-only below xl (the tab bar of phones has no room for a sixth tab)
export const AppearanceButton: React.FC<{ onOpen: () => void }> = ({ onOpen }) => (
  <button type="button" onClick={onOpen} aria-label="Aparência" title="Aparência"
    className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-2 text-sm font-semibold text-ink-200 transition hover:bg-ink-800 hover:text-amp-300">
    <Palette size={18} className="shrink-0" aria-hidden="true" /><span className="hidden whitespace-nowrap 2xl:inline">Aparência</span>
  </button>
);

export const TabBar: React.FC<SiteNavProps> = (props) => {
  const items = navItems(props);
  const audio: NavItem = props.isAudioRunning
    ? { label: 'Áudio', ariaLabel: 'Áudio conectado', icon: Sliders, onSelect: props.onAudio }
    : { label: 'Conectar', ariaLabel: 'Conectar áudio', icon: PlugZap, onSelect: props.onAudio };
  const guide: NavItem[] = props.onGuide ? [{ label: 'Guia', ariaLabel: 'Guia do site', icon: CircleHelp, onSelect: props.onGuide }] : [];
  return (
    <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-40 flex border-t border-ink-700 bg-ink-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
      {[...items.filter((item) => item.label !== 'Ranking' && item.label !== 'Modos' && item.label !== 'Trilha'), audio, ...items.filter((item) => item.label === 'Ranking'), ...guide].map((item) => (
        <NavEntry key={item.label} item={item} iconSize={20}
          className="flex min-h-14 min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 text-[0.6875rem] font-semibold text-ink-200 transition hover:text-amp-300" />
      ))}
    </nav>
  );
};
