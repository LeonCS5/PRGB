import {
  AudioLines, Award, Bug, CircleHelp, CircleUserRound, Contact, Dumbbell, FileText, Gauge, Guitar, Heart,
  History, Infinity as InfinityIcon, Library, ListChecks, ListMusic, Palette, PlugZap, Route, Scale, ShieldCheck,
  SlidersHorizontal, Trophy, Grid3x3, Mic, Users, Wifi, type LucideIcon
} from 'lucide-react';

// The one list of places the site has, read by the top menu (wide screens) and by the tab bar and its sheets (phones).
// docs/design/inventario-ux.md says where each feature lives; App.tsx runs each action.

export type NavActionId =
  | 'home' | 'continue' | 'trail' | 'exercises' | 'endless' | 'session' | 'chords' | 'freeplay'
  | 'repertoire' | 'studies' | 'duo' | 'online' | 'ranking' | 'progress' | 'records' | 'appearance' | 'account'
  | 'demo' | 'connect' | 'audio' | 'amp' | 'latency' | 'recorder'
  | 'guide' | 'feedback' | 'support' | 'privacy' | 'terms' | 'licenses' | 'contact';

/** The part of the site on screen, so the menu can show where the player is. */
export type NavSection = 'praticar' | 'musicas' | 'progresso' | 'aparencia' | null;

export interface NavState {
  rankingOn: boolean; // without it there is no ranking, account or online pair
  isAudioRunning: boolean;
  hasAccount: boolean;
  continueTitle: string | null; // the last song, when there is one to go back to
  supportHref: string;
  supportLabel: string;
}

export interface NavEntry {
  id: NavActionId;
  label: string;
  hint?: string;
  icon: LucideIcon;
  href?: string; // a real link (document, external page); the others are buttons
  external?: boolean;
}

export const practiceEntries = ({ continueTitle }: NavState, withFreePlay = true): NavEntry[] => [
  ...(continueTitle !== null ? [{ id: 'continue' as const, label: 'Continuar', hint: continueTitle, icon: History }] : []),
  { id: 'trail', label: 'Trilha', hint: 'Exercícios em ordem, com estrelas.', icon: Route },
  { id: 'exercises', label: 'Exercícios', hint: 'Escalas, acordes e técnicas em qualquer tom.', icon: Dumbbell },
  { id: 'studies', label: 'Estudos', hint: 'Exercícios que viram música: escolha e toque de 1 a 5 minutos.', icon: Library },
  { id: 'endless', label: 'Frases infinitas', hint: 'Blues e rock repetindo sem parar.', icon: InfinityIcon },
  { id: 'session', label: 'Sessão de prática', hint: 'Vários exercícios em sequência.', icon: ListChecks },
  { id: 'chords', label: 'Treino de acordes', hint: 'Troque de acorde, com ou sem relógio.', icon: Grid3x3 },
  ...(withFreePlay ? [{ id: 'freeplay' as const, label: 'Play Free', hint: 'Só ouvir a guitarra e ver as notas.', icon: Guitar }] : [])
];

export const musicEntries = (): NavEntry[] => [
  { id: 'studies', label: 'Estudos', hint: 'Exercícios que viram música: escolha e toque de 1 a 5 minutos.', icon: Library },
  { id: 'repertoire', label: 'Repertório', hint: 'A setlist da casa: peças prontas para tocar.', icon: ListMusic }
];

export const duoEntries = ({ rankingOn }: NavState): NavEntry[] => [
  { id: 'duo', label: 'No mesmo computador', hint: 'Duas guitarras numa interface com 2 entradas.', icon: Users },
  ...(rankingOn ? [{ id: 'online' as const, label: 'Dupla online', hint: 'Cada um em casa, com um código de sala.', icon: Wifi }] : [])
];

export const audioEntries = ({ isAudioRunning }: NavState): NavEntry[] => [
  ...(isAudioRunning ? [] : [{ id: 'connect' as const, label: 'Conectar áudio', hint: 'O navegador pede o microfone: é a sua interface.', icon: PlugZap }]),
  { id: 'audio', label: 'Áudio e afinador', hint: 'Entrada, saída, afinação e atraso.', icon: SlidersHorizontal },
  { id: 'amp', label: 'Timbre do amp', hint: 'PRGB Amp: ganho, gabinete e reverb.', icon: AudioLines },
  { id: 'latency', label: 'Teste de latência', hint: 'Ajusta a pontuação ao seu equipamento.', icon: Gauge },
  { id: 'recorder', label: 'Gravar um teste', hint: 'Grava só neste aparelho, para relatar um problema.', icon: Mic }
];

export const youEntries = ({ rankingOn, hasAccount }: NavState): NavEntry[] => [
  { id: 'progress', label: 'Meu progresso', hint: 'Nível, ensaio da semana e palhetas.', icon: Award },
  { id: 'records', label: 'Seus recordes', hint: 'Suas últimas jogadas e os melhores pontos.', icon: Trophy },
  { id: 'appearance', label: 'Aparência', hint: 'Temas, notas, cordas e sombra-guia.', icon: Palette },
  ...(rankingOn ? [{ id: 'account' as const, label: hasAccount ? 'Minha conta' : 'Entrar no ranking', hint: hasAccount ? 'Apelido, dados e exclusão.' : 'Conta opcional, 18+.', icon: CircleUserRound }] : [])
];

export const helpEntries = ({ supportHref, supportLabel }: NavState): NavEntry[] => [
  { id: 'guide', label: 'Guia', hint: 'Tudo o que dá para fazer aqui.', icon: CircleHelp },
  { id: 'feedback', label: 'Reportar problema', icon: Bug },
  { id: 'support', label: 'Apoiar', hint: supportLabel, icon: Heart, href: supportHref, external: true },
  { id: 'privacy', label: 'Privacidade', icon: ShieldCheck, href: '#privacidade' },
  { id: 'terms', label: 'Termos', icon: Scale, href: '#termos' },
  { id: 'licenses', label: 'Licenças', icon: FileText, href: '/licencas-terceiros.md', external: true },
  { id: 'contact', label: 'Contato', icon: Contact }
];

