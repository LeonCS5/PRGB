// First-visit guide: the steps and the "seen" flag, as plain data and functions (the dialog is WelcomeTour.tsx).
// Texts only promise what the app does today; nothing here is sent anywhere.

export const TOUR_STORAGE_KEY = 'prgb:tour:v1';

// Which landing action a step's "Abrir isto agora" button runs. App.tsx maps each one to the handler the landing already uses.
export type TourActionId =
  | 'audio' | 'trail' | 'exercises' | 'session' | 'chords' | 'repertoire' | 'search' | 'freePlay' | 'duo' | 'online'
  | 'endless' | 'amp' | 'latency' | 'appearance' | 'progress' | 'ranking' | 'demo';

export interface TourStep {
  id: string;
  title: string;
  text: string;
  action?: { id: TourActionId; label: string };
}

export interface TourOptions {
  rankingOn: boolean; // the ranking and the online duo exist only when the ranking is configured
  acervoOn: boolean; // the external catalog search follows the catalog flag
}

type StepDef = TourStep & { needs?: keyof TourOptions };

const STEPS: readonly StepDef[] = [
  {
    id: 'welcome',
    title: 'Bem-vindo ao PRGB',
    text: 'Você toca a sua guitarra de verdade e o jogo confere as notas. Para isso, precisa de uma guitarra ligada a uma interface de áudio USB e de fones de ouvido. O áudio é analisado no seu computador e não é enviado a ninguém. Tudo fica no menu do topo (no celular, na barra de baixo). Este guia mostra o que dá para fazer; leva uns dois minutos e você pode pular.'
  },
  {
    id: 'audio',
    title: 'Conectar o áudio',
    text: 'O navegador vai pedir acesso ao microfone: é por essa entrada que o PRGB escuta a guitarra. Escolha a sua interface USB (e não o microfone do computador) no painel Áudio, onde também ficam o afinador e a saída de som.',
    action: { id: 'audio', label: 'Conectar áudio' }
  },
  {
    id: 'trail',
    title: 'Trilha',
    text: 'Exercícios em ordem, do primeiro som ao material mais difícil. Nada fica bloqueado: você ganha estrelas e a trilha mostra por onde continuar.',
    action: { id: 'trail', label: 'Abrir a Trilha' }
  },
  {
    id: 'exercises',
    title: 'Exercícios',
    text: 'Escalas, acordes e técnicas em qualquer tom, por categoria. Funcionam sem internet e podem ser tocados em vários jeitos de tocar.',
    action: { id: 'exercises', label: 'Abrir os Exercícios' }
  },
  {
    id: 'session',
    title: 'Sessão de prática',
    text: 'Uma fila de exercícios tocados em sequência, sem voltar ao menu. Monte por etapa da trilha, por tempo (10, 15 ou 20 minutos) ou escolhendo você mesmo. No fim aparece um resumo.',
    action: { id: 'session', label: 'Montar uma sessão' }
  },
  {
    id: 'chords',
    title: 'Treino de acordes (experimental)',
    text: 'Um acorde aparece na tela com o desenho no braço; você toca e, quando o PRGB o reconhece, vem o próximo. O Treino não tem cronômetro; o Desafio tem (30, 60 ou 90 segundos) e guarda a sua melhor marca só neste navegador. O reconhecimento de acordes foi medido só com cordas sintetizadas, não com guitarra de verdade, e pode aceitar um acorde que tenha as notas pedidas mais uma nota grave: se errar, use "Pular" e conte em "Reportar problema", no rodapé.',
    action: { id: 'chords', label: 'Abrir o Treino de acordes' }
  },
  {
    id: 'endless',
    title: 'Frases infinitas',
    text: 'Frases curtas de blues e rock que aparecem inteiras na pista e repetem sem parar, com a música esperando você tocar cada nota. Dá para trocar o tom ou a frase a cada algumas voltas. É só treino: não vale recorde, estrelas nem ranking, e você sai quando quiser em Encerrar.',
    action: { id: 'endless', label: 'Abrir as Frases infinitas' }
  },
  {
    id: 'repertoire',
    title: 'Repertório',
    text: 'Peças de domínio público e originais do PRGB, com tablatura para seguir. Cada peça diz se vale para o ranking, e algumas ainda estão marcadas como em revisão.',
    action: { id: 'repertoire', label: 'Abrir o Repertório' }
  },
  {
    id: 'search',
    title: 'Buscar músicas (experimental)',
    text: 'Tablaturas de outros artistas, vindas de um banco externo. É experimental, pode falhar e não vale para o ranking.',
    action: { id: 'search', label: 'Buscar músicas' },
    needs: 'acervoOn'
  },
  {
    id: 'freeplay',
    title: 'Play Free',
    text: 'Sem música e sem pontos: só escuta a guitarra e mostra a nota, a afinação, a corda e a casa estimadas. Serve também para conferir se a entrada de áudio está funcionando.',
    action: { id: 'freePlay', label: 'Abrir o Play Free' }
  },
  {
    id: 'duo',
    title: 'Jogar em dupla',
    text: 'Duas guitarras no mesmo computador, cada uma num canal da interface. Exige uma interface de áudio com 2 entradas.',
    action: { id: 'duo', label: 'Configurar a dupla' }
  },
  {
    id: 'online',
    title: 'Dupla online',
    text: 'Toque junto a distância: cada um no seu computador, sem se ouvir, vendo só o progresso e o placar da equipe. Exige conta no ranking (18+). Partida online não vale para o ranking.',
    action: { id: 'online', label: 'Abrir a dupla online' },
    needs: 'rankingOn'
  },
  {
    id: 'amp',
    title: 'Timbre do amp',
    text: 'O PRGB Amp é um simulador de amplificador: ganho, equalização, gabinete e reverb. Ele muda o som que você ouve; o navegador sempre o entrega com algum atraso, então muita gente prefere ouvir pelo monitor direto da própria interface.',
    action: { id: 'amp', label: 'Abrir o timbre' }
  },
  {
    id: 'latency',
    title: 'Teste de latência',
    text: 'Mede o atraso entre a sua palhetada e a leitura da nota e ajusta a pontuação ao seu equipamento. Vale a pena fazer uma vez, e de novo se trocar de interface ou de fones.',
    action: { id: 'latency', label: 'Fazer o teste' }
  },
  {
    id: 'appearance',
    title: 'Aparência',
    text: 'Temas, estilos de nota, cores das cordas, efeitos opcionais e a sombra-guia, que mostra qual nota tocar agora. Tudo fica salvo só neste navegador.',
    action: { id: 'appearance', label: 'Abrir a Aparência' }
  },
  {
    id: 'progress',
    title: 'Meu progresso',
    text: 'Seu nível, os dias de ensaio da semana, as palhetas (conquistas) e o que você já tocou. Fica só neste navegador: limpar os dados do site apaga tudo.',
    action: { id: 'progress', label: 'Ver meu progresso' }
  },
  {
    id: 'ranking',
    title: 'Ranking',
    text: 'Opcional e só para quem quer: o placar do exercício original é aberto a todos, mas para pontuar nele você cria uma conta com apelido (18+, com consentimento). O jogo funciona sem conta.',
    action: { id: 'ranking', label: 'Abrir o ranking' },
    needs: 'rankingOn'
  },
  {
    id: 'ingame-controls',
    title: 'Dentro de uma partida',
    text: 'A barra do jogo tem velocidade (de 0,25× a 2×), zoom da pista, metrônomo, som das notas (ouvir a música de guia), modo treino (a música recomeça sozinha, volta após volta, em qualquer conteúdo) e a Aparência rápida, que pausa a música para você ajustar o visual. No celular, parte dos botões fica em "Mais". O ranking só vale em velocidade 1×.',
    action: { id: 'demo', label: 'Tocar o exercício de boas-vindas' }
  },
  {
    id: 'ingame-wait',
    title: 'Esperar a nota',
    text: 'Na barra, o botão "Esperar a nota" faz a música parar em cada nota até você tocar a certa: bom para aprender um trecho difícil sem pressa. Essa jogada não conta como recorde. Atalhos durante a partida: Espaço pausa, M liga o metrônomo, N o som das notas, A abre a Aparência rápida e as setas para cima e para baixo mudam a velocidade.'
  }
];

export const tourSteps = (options: TourOptions): TourStep[] =>
  STEPS.filter((step) => !step.needs || options[step.needs]).map(({ needs: _needs, ...step }) => step);

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const defaultStorage = (): StorageLike | null => {
  try {
    return localStorage;
  } catch {
    return null;
  }
};

export const hasSeenTour = (storage: StorageLike | null = defaultStorage()): boolean => {
  try {
    return storage?.getItem(TOUR_STORAGE_KEY) === 'seen';
  } catch {
    return true; // unreadable storage: never open on its own
  }
};

export const markTourSeen = (storage: StorageLike | null = defaultStorage()): boolean => {
  try {
    if (storage === null) return false;
    storage.setItem(TOUR_STORAGE_KEY, 'seen');
    return true;
  } catch {
    return false;
  }
};

// Part of the local data: erasing it brings the first-visit guide back
export const clearTourSeen = (storage: StorageLike | null = defaultStorage()): void => {
  try {
    storage?.removeItem(TOUR_STORAGE_KEY);
  } catch {
    // Without storage there is nothing to erase.
  }
};

export interface AutoOpenFacts {
  isLanding: boolean; // the landing is what is on screen: no game, no full screen, no legal page
  hasOtherModal: boolean;
  hasChallengeInUrl: boolean;
}

// Opens by itself at most once: the flag is written at the moment it opens, so a visit that closes the tab
// mid-guide does not get it again, and storage that cannot be written (it would repeat forever) never opens it.
export const claimFirstVisitTour = (facts: AutoOpenFacts, storage: StorageLike | null = defaultStorage()): boolean => {
  if (!facts.isLanding || facts.hasOtherModal || facts.hasChallengeInUrl) return false;
  if (storage === null || hasSeenTour(storage)) return false;
  return markTourSeen(storage);
};

export const clampStep = (index: number, count: number): number => Math.min(Math.max(0, index), Math.max(0, count - 1));
