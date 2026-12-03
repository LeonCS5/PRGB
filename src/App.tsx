import { isAcervoEnabled } from './services/acervoFlag';
import {
  advance, FIRST_LEAD_IN_MS, isLastItem, itemPart, NEXT_LEAD_IN_MS, startQueue, withResult,
  type PracticeQueue, type SessionItem, type SessionResult
} from './services/practiceSession';
import { lapsPerItem, endlessItems, type EndlessOptions } from './services/endlessPhrases';
import { DEFAULT_SESSION_SETTINGS, saveSessionSettings } from './context/sessionSettings';
import type { SessionMode } from './components/SessionScreen';
import React, { useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Check, Volume2, X } from 'lucide-react';
import { getDemoSong, DEMO_SONG_ID } from './services/demoSong';
import { isRepertoireSongId } from './services/songIds';
import { findSongInfo, findSongPart } from './services/songs';
import { ErrorNotice } from './components/ErrorNotice';
import { ChallengeCard } from './components/ChallengeCard';
import { Landing } from './components/Landing';
import { LegalPage } from './components/LegalPage';
import { NotFound } from './components/NotFound';
import { readHash, resolveLegalRoute, subscribeToHash } from './context/legalRoute';
import { consumeLocalDataCleared } from './context/localData';
import { gameDevPreset, readDevScene } from './components/devScenes';
import { rankingDevSetup } from './components/devRanking';
import { CHALLENGE_PARAM, readChallengeFromSearch, type Challenge } from './services/challenge';
import { backGuardBlocks } from './context/backGuard';
import { openModalLayer, openScreenLayer } from './context/historyLayers';
import { getSongMetadata, loadSongTrack } from './context/uiErrors';
import { AudioSessionProvider, useAudioSession, useLatestPitch } from './context/AudioSessionContext';
import { ModalsProvider, useModals } from './context/ModalsContext';
import { LazyScreen, OnDemand } from './components/OnDemand';
import { useRestoreFocus } from './components/focusRestore';
import { lazyWithRetry } from './components/lazyLoad';
import { StorageNotice } from './components/StorageNotice';
import { TestRecorderBadge } from './components/TestRecorderBadge';
import { openContactMail } from './content/contact';
import { SiteHeader, TabBar, type SiteNavProps } from './components/SiteNav';
import type { NavActionId, NavSection } from './components/navModel';
import type { ProgressTab } from './components/progress/tabs';
import { claimFirstVisitTour, type TourActionId } from './components/tourSteps';
import { ExerciseLibrary, type LibraryView } from './components/ExerciseLibrary';
import { EXERCISE_CATEGORIES, exercisePart, findExercisePart, type Exercise, type ExerciseCategoryId, type ExercisePattern } from './services/exercises';
import { isExerciseSongId } from './services/exerciseIds';
import { readPreferences, savePreferences, type SavedSong } from './context/preferences';
import { DEFAULT_PLAYER_NAMES, nextSessionKey, type GamePart, type GameSession, type RankedStart, type SoloSession } from './context/gameSession';
import { RankingProvider } from './context/RankingProvider';
import { RoomProvider } from './context/RoomProvider';
import { useRanking } from './context/ranking';
import { useRoom } from './context/useRoom';

const PracticeGame = lazyWithRetry(() => import('./components/PracticeGame'), (module) => module.PracticeGame);
const FreePlay = lazyWithRetry(() => import('./components/FreePlay'), (module) => module.FreePlay);
const OnlinePracticeGame = lazyWithRetry(() => import('./components/OnlinePracticeGame'), (module) => module.OnlinePracticeGame);
const RoomModal = lazyWithRetry(() => import('./components/RoomModal'), (module) => module.RoomModal);
const SongSearchModal = lazyWithRetry(() => import('./components/SongSearchModal'), (module) => module.SongSearchModal);
const AudioSettingsModal = lazyWithRetry(() => import('./components/AudioSettingsModal'), (module) => module.AudioSettingsModal);
const AmpRack = lazyWithRetry(() => import('./components/AmpRack'), (module) => module.AmpRack);
const LatencyTest = lazyWithRetry(() => import('./components/LatencyTest'), (module) => module.LatencyTest);
const TestRecorderPanel = lazyWithRetry(() => import('./components/TestRecorderPanel'), (module) => module.TestRecorderPanel);
const DuoSetupModal = lazyWithRetry(() => import('./components/DuoSetupModal'), (module) => module.DuoSetupModal);
const WelcomeTour = lazyWithRetry(() => import('./components/WelcomeTour'), (module) => module.WelcomeTour);
const FeedbackModal = lazyWithRetry(() => import('./components/FeedbackModal'), (module) => module.FeedbackModal);
const RankingModals = lazyWithRetry(() => import('./components/RankingModals'), (module) => module.RankingModals);
const AppearanceScreen = lazyWithRetry(() => import('./components/AppearanceScreen'), (module) => module.AppearanceScreen);
const ProgressScreen = lazyWithRetry(() => import('./components/ProgressScreen'), (module) => module.ProgressScreen);
const SessionScreen = lazyWithRetry(() => import('./components/SessionScreen'), (module) => module.SessionScreen);
const TrailScreen = lazyWithRetry(() => import('./components/TrailScreen'), (module) => module.TrailScreen);
const ChordTrainer = lazyWithRetry(() => import('./components/ChordTrainer'), (module) => module.ChordTrainer);
const RepertoireLibrary = lazyWithRetry(() => import('./components/RepertoireLibrary'), (module) => module.RepertoireLibrary);

const supportUrl = import.meta.env.VITE_SUPPORT_URL?.trim();
const supportHref = supportUrl || 'https://github.com/LeonCS5/PRGB';
const supportLabel = supportUrl ? 'Apoie o projeto' : 'Apoie com uma estrela no GitHub';
const SITE_TITLE = 'PRGB · Toque guitarra de verdade no navegador'; // same as index.html
// Read once per page load (erasing local data reloads the page to confirm it here)
const localDataWasCleared = consumeLocalDataCleared();

const demoPart = (): GamePart => ({ tab: getDemoSong(), partId: 0, revisionId: null });

// The demo has a single part (0): a demo challenge for any other part can't be played, so it's
// ignored like any other invalid link
const readValidChallenge = (): Challenge | null => {
  const challenge = readChallengeFromSearch(window.location.search);
  if (challenge && isExerciseSongId(challenge.songId)) return findExercisePart(challenge.songId, challenge.partId) ? challenge : null;
  if (challenge && isRepertoireSongId(challenge.songId)) return challenge.partId === 0 && findSongInfo(challenge.songId) ? challenge : null;
  return challenge && challenge.songId === DEMO_SONG_ID && challenge.partId !== 0 ? null : challenge;
};

const soloSession = (part: GamePart, challenge: Challenge | null = null, rankedStart: RankedStart | null = null): GameSession =>
  ({ mode: 'solo', key: nextSessionKey(), part, challenge, rankedStart });

const duoSession = (parts: [GamePart, GamePart], names: [string, string]): GameSession =>
  ({ mode: 'duo', key: nextSessionKey(), parts, names });

// The scenes exist only in development: the guard keeps their names out of the production bundle
const devSceneSession = (devScene: ReturnType<typeof readDevScene>): GameSession | null => {
  if (!import.meta.env.DEV) return null;
  if (devScene === 'dupla' || devScene === 'dupla-resultado') {
    const demo = demoPart();
    return duoSession([demo, demo], ['Ana', 'Beto']);
  }
  if (devScene === 'ranking-partida') return soloSession(demoPart(), null, 'on');
  if (devScene === 'resultado' || devScene === 'desafio' || devScene === 'ranking-resultado' || devScene === 'ranking-automatico' || devScene === 'ranking-sem-conta') {
    return soloSession(demoPart());
  }
  return null;
};

const initialSession = (devScene: ReturnType<typeof readDevScene>): GameSession | null =>
  devSceneSession(devScene) ?? (new URLSearchParams(window.location.search).has('demo') ? soloSession(demoPart()) : null);

// Drops ?desafio= from the address bar without reloading, keeping any other parameter
const clearChallengeParam = () => {
  const url = new URL(window.location.href);
  url.searchParams.delete(CHALLENGE_PARAM);
  window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
};

// The screens outside a game. The menu swaps them; a screen opened from inside another (the session built from the
// trail) is stacked over it, so going back returns there.
type Page = 'trail' | 'library' | 'repertoire' | 'progress' | 'session' | 'appearance' | 'chords';

const PAGE_TITLES: Record<Page, string> = {
  trail: 'Trilha', library: 'Exercícios', repertoire: 'Repertório', progress: 'Meu progresso',
  session: 'Sessão de prática', appearance: 'Aparência', chords: 'Treino de acordes'
};

const PAGE_SECTIONS: Record<Page, NavSection> = {
  trail: 'praticar', library: 'praticar', session: 'praticar', chords: 'praticar',
  repertoire: 'musicas', progress: 'progresso', appearance: 'aparencia'
};

// Takes the legal page off the address, so what the menu opens is not behind it
const leaveLegalPage = () => {
  if (!resolveLegalRoute(readHash())) return;
  window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
};

const LandingPitch: React.FC = () => {
  const latestPitch = useLatestPitch();
  if (!latestPitch) return null;
  return (
    <div className="text-xs font-mono text-signal-300 flex items-center justify-center gap-1.5">
      <Volume2 size={13} />
      Última nota ouvida: <strong>{latestPitch.noteName}</strong> ({latestPitch.frequency} Hz)
    </div>
  );
};

const AppContent: React.FC = () => {
  const {
    audioEngine,
    ampEngine,
    isAudioRunning,
    audioError,
    audioOptions,
    dismissAudioError,
    selectedDeviceId,
    channelMode,
    startAudio: handleStartAudio,
    changeDevice: handleDeviceChange,
    changeChannelMode: handleChannelModeChange
  } = useAudioSession();
  const {
    isSearchOpen,
    isSettingsOpen,
    isAmpRackOpen,
    isFeedbackOpen,
    isLatencyTestOpen,
    isTestRecorderOpen,
    setTestRecorderOpen,
    setSearchOpen: setIsSearchOpen,
    setSettingsOpen: setIsSettingsOpen,
    setAmpRackOpen: setIsAmpRackOpen,
    setFeedbackOpen: setIsFeedbackOpen,
    setLatencyTestOpen: setIsLatencyTestOpen
  } = useModals();
  const { isConfigured: isRankingOn, hasAccount, openAccount, openLeaderboard, entryMode, isAccountOpen, leaderboardTarget } = useRanking();
  const { leaveRoom } = useRoom();
  const [isRoomModalOpen, setIsRoomModalOpen] = useState(false);
  const [isFreePlayOpen, setIsFreePlayOpen] = useState(false);
  const [pages, setPages] = useState<Page[]>([]);
  const page = pages.at(-1) ?? null;
  // The visit number remounts the screen, so asking for the records again lands on them even from another of its tabs
  const [progressView, setProgressView] = useState<{ tab: ProgressTab; visit: number }>({ tab: 'resumo', visit: 0 });
  const [isChordRunning, setIsChordRunning] = useState(false);
  const [sessionPreset, setSessionPreset] = useState<{ mode?: SessionMode; stageId?: string }>({});
  const [queue, setQueue] = useState<PracticeQueue | null>(null);
  const [libraryView, setLibraryView] = useState<LibraryView>({ categoryId: EXERCISE_CATEGORIES[0].id, key: 9, patterns: {} });
  const [onlineSession, setOnlineSession] = useState<{ part: GamePart; partnerName: string; startAtMs: number; sessionKey: number } | null>(null);

  const [devScene] = useState(readDevScene);
  const [session, setSession] = useState<GameSession | null>(() => initialSession(devScene));
  const [devSessionKey] = useState(() => session?.key ?? null);
  const [isDuoSetupOpen, setIsDuoSetupOpen] = useState(() => import.meta.env.DEV && devScene === 'dupla-assistente');
  // Player names while the duo picks a song in the search modal (it's in duo mode while set)
  const [duoSearchNames, setDuoSearchNames] = useState<[string, string] | null>(null);
  const [savedSong, setSavedSong] = useState(() => readPreferences().lastSong);
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [pendingChallenge, setPendingChallenge] = useState<Challenge | null>(readValidChallenge);
  const [isLoadingChallenge, setIsLoadingChallenge] = useState(false);
  const [showClearedNotice, setShowClearedNotice] = useState(localDataWasCleared);
  const [challengeError, setChallengeError] = useState<string | null>(null);
  // null: closed. selfOpened: it opened on its own (first visit), with no click behind it
  const [tour, setTour] = useState<{ selfOpened: boolean } | null>(null);
  const songSelectionVersion = useRef(0);
  const hash = useSyncExternalStore(subscribeToHash, readHash);
  const legalRoute = useMemo(() => resolveLegalRoute(hash), [hash]);

  const sessionParts = useMemo<GamePart[]>(
    () => !session ? [] : session.mode === 'solo' ? [session.part] : session.parts,
    [session]
  );

  useEffect(() => {
    sessionParts.forEach((part, player) => audioEngine.setTuning(part.tab.tuning, player === 0 ? 0 : 1));
  }, [sessionParts, audioEngine]);

  const screen = onlineSession ? 'sala' : isFreePlayOpen ? 'play_free' : session ? 'jogo' : 'inicio';
  const isPlayScreen = screen !== 'inicio';
  const isOnScreen = isPlayScreen || page !== null;
  const hasOtherModal = isSettingsOpen || isAmpRackOpen || isFeedbackOpen || isLatencyTestOpen || isTestRecorderOpen || isSearchOpen || isRoomModalOpen || isDuoSetupOpen
    || entryMode !== null || isAccountOpen || leaderboardTarget !== null;
  // Only the first render counts: the guide is for someone who just arrived, not for whoever leaves a game later
  const tryOpenFirstVisitTour = useEffectEvent(() => {
    const hasChallengeInUrl = new URLSearchParams(window.location.search).has(CHALLENGE_PARAM);
    if (claimFirstVisitTour({ isLanding: !isOnScreen && !legalRoute, hasOtherModal, hasChallengeInUrl })) setTour({ selfOpened: true });
  });
  useEffect(() => { tryOpenFirstVisitTour(); }, []);
  const isOverPage = isPlayScreen && page !== null;
  const isDrilled = pages.length > 1;

  // Duo is a session mode: leaving it restores the input channel saved in the preferences
  const soloChannelMode = () => channelMode === 'duo' ? readPreferences().channelMode : channelMode;

  const exitDuoAudio = () => {
    if (channelMode === 'duo') void handleChannelModeChange(readPreferences().channelMode);
  };

  // Solo songs connect the audio if needed, in the solo channel mode
  const ensureSoloAudio = () => {
    if (!isAudioRunning || channelMode === 'duo') void handleStartAudio(undefined, soloChannelMode());
  };

  const startDuo = (parts: [GamePart, GamePart], names: [string, string]) => {
    songSelectionVersion.current += 1;
    setRestoreError(null);
    setDuoSearchNames(null);
    setSession(duoSession(parts, names));
  };

  const rememberSong = (song: SavedSong) => {
    savePreferences({ lastSong: song });
    setSavedSong(song);
  };

  const leaveGame = () => {
    songSelectionVersion.current += 1;
    if (session?.mode === 'duo') exitDuoAudio();
    setQueue(null);
    setSession(null);
  };

  const closePlayScreen = useEffectEvent(() => {
    if (onlineSession) {
      void leaveRoom();
      setOnlineSession(null);
    } else if (isFreePlayOpen) {
      setIsFreePlayOpen(false);
    } else {
      leaveGame();
    }
  });

  const popPage = () => {
    setIsChordRunning(false);
    setPages((stack) => stack.slice(0, -1));
  };

  // The bottom layer is every screen above the landing: with screens open it closes them, otherwise the game
  const closeBottomScreen = useEffectEvent(() => {
    if (pages.length > 0) {
      setIsChordRunning(false);
      setPages([]);
    } else closePlayScreen();
  });

  // The bottom screen is the game only when no other screen is open under it: then a run in progress may refuse
  const bottomScreenKeepsRun = useEffectEvent(() => pages.length === 0 && backGuardBlocks());

  useEffect(() => {
    if (!isOnScreen) return;
    return openScreenLayer(() => closeBottomScreen(), () => bottomScreenKeepsRun());
  }, [isOnScreen]);
  // Closing the last screen (Esc, Back or its own button) puts the focus back on the button that opened it
  useRestoreFocus(isOnScreen);

  // A screen opened from inside another has an entry of its own over it
  useEffect(() => {
    if (!isDrilled) return;
    return openModalLayer(() => popPage());
  }, [isDrilled]);

  // A game started from a screen goes back to it, so it needs an entry of its own over the screen's
  useEffect(() => {
    if (!isOverPage) return;
    return openModalLayer(() => closePlayScreen(), () => backGuardBlocks());
  }, [isOverPage]);

  // The menu swaps screens (one entry of history); from inside a screen another one is stacked over it
  const openPage = (next: Page, stacked = false) => {
    songSelectionVersion.current += 1;
    setRestoreError(null);
    setIsChordRunning(false);
    leaveLegalPage();
    setPages((stack) => (stacked && stack.length > 0 && stack.at(-1) !== next ? [...stack, next] : [next]));
  };

  const goHome = () => {
    songSelectionVersion.current += 1;
    setRestoreError(null);
    setIsChordRunning(false);
    leaveLegalPage();
    setPages([]);
  };

  // A legal page is an address: leave the screens first, and only then change it (their entry is being removed)
  const openLegal = (address: string) => {
    const depth = (window.history.state as { prgbLayers?: number } | null)?.prgbLayers ?? 0;
    if (depth > 0) window.addEventListener('popstate', () => { window.location.hash = address; }, { once: true });
    else window.location.hash = address;
    setIsChordRunning(false);
    setPages([]);
  };

  const handleOpenFreePlay = () => {
    songSelectionVersion.current += 1;
    setRestoreError(null);
    ensureSoloAudio();
    setIsFreePlayOpen(true);
  };

  const handleOpenSearch = () => {
    if (!isAcervoEnabled()) return;
    ensureSoloAudio();
    setIsSearchOpen(true);
  };

  const handleOpenLibrary = (categoryId?: ExerciseCategoryId) => {
    if (categoryId) setLibraryView((view) => ({ ...view, categoryId }));
    openPage('library');
  };

  const handleOpenProgress = (tab: ProgressTab = 'resumo') => {
    setProgressView(({ visit }) => ({ tab, visit: visit + 1 }));
    openPage('progress');
  };

  const handleOpenSession = (preset: { mode?: SessionMode; stageId?: string } = {}, stacked = false) => {
    setSessionPreset(preset);
    openPage('session', stacked);
  };

  // A practice session plays its exercises one after the other: the queue says which, and each one is a solo game
  const handleStartSession = (items: SessionItem[]) => {
    const first = items.length > 0 ? itemPart(items[0]) : null;
    if (!first) return;
    songSelectionVersion.current += 1;
    setRestoreError(null);
    ensureSoloAudio();
    setQueue(startQueue(items, Date.now()));
    setSession(soloSession(first));
  };

  // "Frases infinitas": one phrase looping in training and wait mode; with a variation the queue chains the next key or phrase
  const handleStartEndless = (start: SessionItem, options: EndlessOptions) => {
    const items = endlessItems(start, options);
    const first = itemPart(items[0]);
    if (!first) return;
    songSelectionVersion.current += 1;
    setRestoreError(null);
    ensureSoloAudio();
    const endlessQueue = startQueue(items, Date.now(), { lapsPerItem: lapsPerItem(options) });
    saveSessionSettings(endlessQueue.id, { ...DEFAULT_SESSION_SETTINGS, training: true, wait: true });
    setQueue(endlessQueue);
    setSession(soloSession(first));
  };

  const handleSessionNext = () => {
    if (!queue || isLastItem(queue)) return;
    const advanced = advance(queue);
    const part = itemPart(advanced.items[advanced.index]);
    if (!part) return;
    songSelectionVersion.current += 1;
    setQueue(advanced);
    setSession(soloSession(part));
  };

  // A finished exercise goes straight to the next one: the results wait for the end of the session
  const handleSessionResult = (result: SessionResult) => {
    if (!queue) return;
    const recorded = withResult(queue, result);
    const part = isLastItem(recorded) ? null : itemPart(recorded.items[recorded.index + 1]);
    if (!part) {
      setQueue(recorded);
      return;
    }
    songSelectionVersion.current += 1;
    setQueue(advance(recorded));
    setSession(soloSession(part));
  };

  const handleEndSession = () => leaveGame();

  const handlePlayRepertoire = (part: GamePart) => {
    songSelectionVersion.current += 1;
    setRestoreError(null);
    ensureSoloAudio();
    rememberSong({ songId: part.tab.songId, partId: part.partId, title: part.tab.title });
    setSession(soloSession(part));
  };

  const handlePlayExercise = (exercise: Exercise, key: number, pattern?: ExercisePattern) => {
    songSelectionVersion.current += 1;
    setRestoreError(null);
    ensureSoloAudio();
    setSession(soloSession(exercisePart(exercise, key, pattern)));
  };

  const handleOpenAudio = () => {
    if (!isAudioRunning) void handleStartAudio();
    setIsSettingsOpen(true);
  };

  // Every player can reach the exercise, so its board is the one all of them share
  const handleOpenRanking = () => {
    const { title, trackName } = getDemoSong();
    openLeaderboard({ songId: DEMO_SONG_ID, partId: 0, title, trackName });
  };

  const handleContinue = async () => {
    if (!savedSong || (!isAcervoEnabled() && savedSong.songId > 0)) return;
    songSelectionVersion.current += 1;
    const version = songSelectionVersion.current;
    setRestoreError(null);
    setIsRestoring(true);
    ensureSoloAudio();
    try {
      const local = savedSong.songId === DEMO_SONG_ID ? demoPart() : findExercisePart(savedSong.songId, savedSong.partId);
      if (local) {
        if (version === songSelectionVersion.current) setSession(soloSession(local));
        return;
      }
      if (isRepertoireSongId(savedSong.songId)) {
        const part = await findSongPart(savedSong.songId, savedSong.partId);
        if (!part) throw new Error('A peça não está disponível. Tente novamente pelo repertório.');
        if (version === songSelectionVersion.current) setSession(soloSession(part));
        return;
      }
      const meta = await getSongMetadata(savedSong.songId);
      const trackIndex = meta.tracks.findIndex((track) => track.partId === savedSong.partId);
      if (trackIndex < 0) throw new Error('A faixa salva não está mais disponível.');
      const normalized = await loadSongTrack(meta, trackIndex);
      if (version === songSelectionVersion.current) setSession(soloSession({ tab: normalized, partId: savedSong.partId, revisionId: meta.revisionId }));
    } catch (err) {
      if (version === songSelectionVersion.current) {
        setRestoreError(`Não foi possível abrir a última música. ${err instanceof Error ? err.message : 'Escolha um exercício para continuar.'}`);
      }
    } finally {
      setIsRestoring(false);
    }
  };

  const handleOpenAmp = () => {
    if (!isAudioRunning) void handleStartAudio();
    setIsAmpRackOpen(true);
  };

  // Every entry of the menu, the tab bar, the landing and the guide comes through here
  const handleNavigate = (id: NavActionId, category?: ExerciseCategoryId) => {
    switch (id) {
      case 'home': goHome(); break;
      case 'continue': void handleContinue(); break;
      case 'demo': handleLoadDemo(); break;
      case 'trail': openPage('trail'); break;
      case 'exercises': handleOpenLibrary(category); break;
      case 'endless': handleOpenLibrary('frases'); break;
      case 'session': handleOpenSession(); break;
      case 'chords': openPage('chords'); break;
      case 'freeplay': handleOpenFreePlay(); break;
      case 'repertoire': openPage('repertoire'); break;
      case 'search': handleOpenSearch(); break;
      case 'duo': setIsDuoSetupOpen(true); break;
      case 'online': setIsRoomModalOpen(true); break;
      case 'ranking': handleOpenRanking(); break;
      case 'progress': handleOpenProgress(); break;
      case 'records': handleOpenProgress('recordes'); break;
      case 'appearance': openPage('appearance'); break;
      case 'account': openAccount(); break;
      case 'connect': void handleStartAudio(); break;
      case 'audio': handleOpenAudio(); break;
      case 'amp': handleOpenAmp(); break;
      case 'latency': setIsLatencyTestOpen(true); break;
      case 'recorder': setTestRecorderOpen(true); break;
      case 'guide': setTour({ selfOpened: false }); break;
      case 'feedback': setIsFeedbackOpen(true); break;
      case 'contact': openContactMail(); break;
      case 'support': case 'licenses': case 'privacy': case 'terms': break; // plain links
    }
  };

  const handleTourAction = (id: TourActionId) => {
    setTour(null);
    switch (id) {
      case 'audio': void handleStartAudio(); break;
      case 'trail': case 'exercises': case 'session': case 'chords': case 'endless': case 'repertoire': case 'search':
      case 'duo': case 'online': case 'amp': case 'latency': case 'appearance': case 'progress': case 'ranking': case 'demo':
        handleNavigate(id); break;
      case 'freePlay': handleNavigate('freeplay'); break;
    }
  };

  const handleLoadDemo = () => {
    songSelectionVersion.current += 1;
    setRestoreError(null);
    ensureSoloAudio(); // the demo is judged by the guitar too: without the input every note would be a Miss
    setSession(soloSession(demoPart()));
  };

  const handleAcceptChallenge = async (challenge: Challenge) => {
    if (!isAcervoEnabled() && challenge.songId > 0) return;
    clearChallengeParam();
    songSelectionVersion.current += 1;
    const version = songSelectionVersion.current;
    setRestoreError(null);
    setChallengeError(null);
    setIsLoadingChallenge(true);
    ensureSoloAudio();
    try {
      let part: GamePart;
      const exercise = findExercisePart(challenge.songId, challenge.partId);
      if (challenge.songId === DEMO_SONG_ID) {
        part = demoPart();
      } else if (exercise) {
        part = exercise;
      } else if (isRepertoireSongId(challenge.songId)) {
        const song = await findSongPart(challenge.songId, challenge.partId);
        if (!song) throw new Error('Esta peça não está mais disponível. Escolha outra.');
        part = song;
      } else {
        const meta = await getSongMetadata(challenge.songId);
        const trackIndex = meta.tracks.findIndex((track) => track.partId === challenge.partId);
        if (trackIndex < 0) throw new Error('A faixa deste desafio não está mais disponível. Escolha outra música.');
        part = { tab: await loadSongTrack(meta, trackIndex), partId: challenge.partId, revisionId: meta.revisionId };
      }
      if (version !== songSelectionVersion.current) return;
      setPendingChallenge(null);
      setSession(soloSession(part, challenge));
      if (part.tab.songId > 0) rememberSong({ songId: part.tab.songId, partId: part.partId, title: part.tab.title });
    } catch (err) {
      if (version === songSelectionVersion.current) {
        setChallengeError(err instanceof Error ? err.message : 'Não foi possível carregar a música do desafio.');
      }
    } finally {
      setIsLoadingChallenge(false);
    }
  };

  const handleDismissChallenge = () => {
    clearChallengeParam();
    setPendingChallenge(null);
    setChallengeError(null);
  };

  // The server counted a newer revision of this tab: a ranked run needs that one, so the game remounts with it
  const reloadOutdatedPart = async ({ part, challenge }: SoloSession): Promise<string | null> => {
    songSelectionVersion.current += 1;
    const version = songSelectionVersion.current;
    const { tab, partId } = part;
    try {
      const meta = await getSongMetadata(tab.songId);
      const trackIndex = meta.tracks.findIndex((track) => track.partId === partId);
      if (trackIndex < 0) return 'Esta faixa não está mais disponível. Escolha outra música.';
      const reloaded = await loadSongTrack(meta, trackIndex);
      if (version === songSelectionVersion.current) {
        setSession(soloSession({ tab: reloaded, partId, revisionId: meta.revisionId }, challenge, 'reloaded'));
      }
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : 'Não foi possível recarregar a tablatura. Tente novamente.';
    }
  };

  const continueTitle = savedSong && (isAcervoEnabled() || savedSong.songId <= 0) ? savedSong.title ?? 'Sua última música' : null;
  const navProps: SiteNavProps = {
    isAudioRunning,
    rankingOn: isRankingOn,
    acervoOn: isAcervoEnabled(),
    hasAccount,
    continueTitle,
    supportHref,
    supportLabel,
    current: page ? PAGE_SECTIONS[page] : null,
    onNavigate: handleNavigate,
    onLegal: openLegal
  };
  const showShell = !isPlayScreen && !(page === 'chords' && isChordRunning);

  const latencyAdjustMs = Math.round(((audioOptions.inputLatencySamples + audioOptions.outputLatencySamples) / (audioEngine.getEngineInfo()?.sampleRate ?? 48000)) * 1000);
  const pageName = onlineSession ? 'Dupla online' : isFreePlayOpen ? 'Play Free' : session ? sessionParts[0].tab.title : page ? PAGE_TITLES[page] : legalRoute?.document.title;

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-ink-950 font-sans text-ink-100">
      <title>{pageName ? `${pageName} · PRGB` : SITE_TITLE}</title>
      {showShell && !legalRoute && !page && (
        <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[110] focus:rounded-lg focus:bg-ink-800 focus:px-3 focus:py-2 focus:text-sm">Pular para o conteúdo</a>
      )}
      {showShell && <SiteHeader {...navProps} />}
      <div className={'fixed inset-x-4 z-[100] mx-auto max-h-[50vh] max-w-xl space-y-3 overflow-y-auto ' + (showShell ? 'top-20' : 'top-4')}>
        {audioError && (
          <ErrorNotice message={audioError} onDismiss={dismissAudioError}
            actionLabel="Abrir configurações de áudio" onAction={() => {
              setIsSearchOpen(false);
              setIsAmpRackOpen(false);
              setIsSettingsOpen(true);
              dismissAudioError();
            }} />
        )}
        {restoreError && (
          <ErrorNotice message={restoreError} onDismiss={() => setRestoreError(null)}
            actionLabel="Tentar novamente" actionDisabled={isRestoring} onAction={() => void handleContinue()} />
        )}
        {showClearedNotice && (
          <div role="status" className="flex items-center gap-3 rounded-2xl border border-hit/40 bg-ink-900 p-4 text-sm text-ink-100 shadow-panel">
            <Check size={20} className="shrink-0 text-hit" aria-hidden="true" />
            <p className="flex-1">Seus dados locais foram apagados.</p>
            <button type="button" onClick={() => setShowClearedNotice(false)} aria-label="Dispensar aviso"
              className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl hover:bg-ink-800">
              <X size={18} aria-hidden="true" />
            </button>
          </div>
        )}
        {challengeError && pendingChallenge && (
          <ErrorNotice message={challengeError} onDismiss={() => setChallengeError(null)}
            actionLabel="Tentar novamente" onAction={() => void handleAcceptChallenge(pendingChallenge)} actionDisabled={isLoadingChallenge} />
        )}
      </div>
      <div className="min-h-0 flex-1">
      {onlineSession ? (
        <LazyScreen label="o jogo" inGame onClose={() => setOnlineSession(null)}>
        <OnlinePracticeGame
          key={onlineSession.sessionKey}
          myPart={onlineSession.part}
          partnerName={onlineSession.partnerName}
          startAtMs={onlineSession.startAtMs}
          onExit={() => setOnlineSession(null)}
          onBackToRoom={() => {
            setOnlineSession(null);
            setIsRoomModalOpen(true);
          }}
          onOpenAudioSettings={() => setIsSettingsOpen(true)}
          ampEngine={ampEngine}
          onOpenAmpRack={() => setIsAmpRackOpen(true)}
        />
        </LazyScreen>
      ) : isFreePlayOpen ? (
        <LazyScreen label="o Play Free" inGame onClose={() => setIsFreePlayOpen(false)}>
        <FreePlay onExit={() => setIsFreePlayOpen(false)} onOpenAudioSettings={() => setIsSettingsOpen(true)}
          onOpenAmpRack={() => setIsAmpRackOpen(true)} />
        </LazyScreen>
      ) : session ? (
        /* Practice mode */
        <LazyScreen label="o jogo" inGame onClose={leaveGame}>
          <PracticeGame
            key={session.key}
            parts={sessionParts}
            playerNames={session.mode === 'duo' ? session.names : null}
            challenge={session.mode === 'solo' ? session.challenge : null}
            devPreset={import.meta.env.DEV && devScene && session.key === devSessionKey ? gameDevPreset(devScene, Math.max(...sessionParts.map((part) => part.tab.totalDurationMs))) : null}
            onExit={leaveGame}
            onOpenSearch={() => {
              if (isRepertoireSongId(sessionParts[0].tab.songId)) {
                openPage('repertoire');
                leaveGame();
                return;
              }
              if (!isAcervoEnabled() || isExerciseSongId(sessionParts[0].tab.songId)) {
                openPage('library');
                leaveGame();
                return;
              }
              setDuoSearchNames(session.mode === 'duo' ? session.names : null);
              setIsSearchOpen(true);
            }}
            onOpenAudioSettings={() => setIsSettingsOpen(true)}
            ampEngine={ampEngine}
            onOpenAmpRack={() => setIsAmpRackOpen(true)}
            rankedStart={session.mode === 'solo' ? session.rankedStart : null}
            onRankedTabOutdated={session.mode === 'solo' ? () => reloadOutdatedPart(session) : undefined}
            session={session.mode === 'solo' && queue ? {
              queue,
              autoStart: queue.index > 0,
              leadInMs: queue.index > 0 ? NEXT_LEAD_IN_MS : FIRST_LEAD_IN_MS,
              onRunFinished: handleSessionResult,
              onNext: handleSessionNext,
              onEnd: handleEndSession
            } : null}
          />
        </LazyScreen>
      ) : page === 'progress' ? (
        <LazyScreen label="progresso" onClose={popPage}>
          <ProgressScreen key={progressView.visit} initialTab={progressView.tab} onExit={popPage} onOpenExercises={() => openPage('library')} />
        </LazyScreen>
      ) : page === 'chords' ? (
        <LazyScreen label="o treino de acordes" onClose={popPage}>
          <ChordTrainer onExit={popPage} onOpenAudioSettings={() => setIsSettingsOpen(true)} onRunChange={setIsChordRunning} />
        </LazyScreen>
      ) : page === 'session' ? (
        <LazyScreen label="as sessões" onClose={popPage}>
          <SessionScreen onStart={handleStartSession} onExit={popPage} initialMode={sessionPreset.mode} initialStageId={sessionPreset.stageId} />
        </LazyScreen>
      ) : page === 'trail' ? (
        <LazyScreen label="a trilha" onClose={popPage}>
          <TrailScreen onPlay={handlePlayExercise} onExit={popPage}
            onSession={(stageId) => handleOpenSession(stageId ? { mode: 'etapa', stageId } : { mode: 'tempo' }, true)} />
        </LazyScreen>
      ) : page === 'appearance' ? (
        <LazyScreen label="aparência" onClose={popPage}>
          <AppearanceScreen onExit={popPage} />
        </LazyScreen>
      ) : page === 'repertoire' ? (
        <LazyScreen label="repertório" onClose={popPage}>
          <RepertoireLibrary onPlay={handlePlayRepertoire} onSearch={handleOpenSearch} onExit={popPage} />
        </LazyScreen>
      ) : page === 'library' ? (
        <ExerciseLibrary view={libraryView} onViewChange={setLibraryView} onPlay={handlePlayExercise} onPlayAll={handleStartSession} onPlayEndless={handleStartEndless} onExit={popPage} onSession={() => handleOpenSession({ mode: 'minha' }, true)} />
      ) : legalRoute ? (
        <LegalPage document={legalRoute.document} sectionId={legalRoute.sectionId} />
      ) : (
        <div className="h-full overflow-y-auto overflow-x-hidden scroll-smooth motion-reduce:scroll-auto">
          <StorageNotice />
          <Landing {...navProps}
            challenge={pendingChallenge && (isAcervoEnabled() || pendingChallenge.songId <= 0) && (
              <ChallengeCard challenge={pendingChallenge} isLoading={isLoadingChallenge}
                onAccept={() => void handleAcceptChallenge(pendingChallenge)} onDismiss={handleDismissChallenge} />
            )}
            isRestoring={isRestoring} latencyAdjustMs={latencyAdjustMs} heard={<LandingPitch />}
            onPlaySong={handlePlayRepertoire} onPlayExercise={handlePlayExercise} onAudioPanel={() => setIsSettingsOpen(true)} />
        </div>
      )}
      </div>
      {showShell && <TabBar {...navProps} />}

      <OnDemand open={tour !== null} label="o guia" onClose={() => setTour(null)}>
        <WelcomeTour isOpen={tour !== null} selfOpened={tour?.selfOpened ?? false} rankingOn={isRankingOn} acervoOn={isAcervoEnabled()}
          onClose={() => setTour(null)} onAction={handleTourAction} />
      </OnDemand>

      <OnDemand open={isFeedbackOpen} label="o formulário" onClose={() => setIsFeedbackOpen(false)}><FeedbackModal isOpen={isFeedbackOpen} onClose={() => setIsFeedbackOpen(false)} screen={screen} /></OnDemand>

      {/* Song Search Modal */}
      <OnDemand open={isAcervoEnabled() && isSearchOpen} label="a busca" onClose={() => setIsSearchOpen(false)}>
      <SongSearchModal
        isOpen={isAcervoEnabled() && isSearchOpen}
        onClose={() => {
          setIsSearchOpen(false);
          // Left the search without a duo playing (gave up, or switched to Solo): back to the solo input
          if (channelMode === 'duo' && session?.mode !== 'duo') exitDuoAudio();
          setDuoSearchNames(null);
        }}
        duoNames={duoSearchNames}
        onChooseMode={(mode) => {
          if (mode === 'solo') {
            setDuoSearchNames(null);
          } else if (!duoSearchNames) {
            // The duo needs its connection check and names first
            setIsSearchOpen(false);
            setIsDuoSetupOpen(true);
          }
        }}
        onSelectDuo={(parts) => {
          setIsSearchOpen(false);
          startDuo(parts, duoSearchNames ?? DEFAULT_PLAYER_NAMES);
        }}
        onSelectSong={(tab, song, revisionId) => {
          songSelectionVersion.current += 1;
          setRestoreError(null);
          ensureSoloAudio();
          setSession(soloSession({ tab, partId: song.partId, revisionId }));
          if (song.songId !== DEMO_SONG_ID) rememberSong({ ...song, title: tab.title });
        }}
      />
      </OnDemand>

      {isDuoSetupOpen && (
        <LazyScreen overlay label="a dupla" onClose={() => setIsDuoSetupOpen(false)}>
        <DuoSetupModal
          onCancel={() => {
            setIsDuoSetupOpen(false);
            if (session?.mode !== 'duo') exitDuoAudio();
          }}
          onPlayDemo={(names) => {
            setIsDuoSetupOpen(false);
            const demo = demoPart();
            startDuo([demo, demo], names);
          }}
          onSearchSong={(names) => {
            setIsDuoSetupOpen(false);
            setDuoSearchNames(names);
            setIsSearchOpen(true);
          }}
        />
        </LazyScreen>
      )}

      {/* Audio Interface Settings Modal */}
      <OnDemand open={isSettingsOpen} label="o painel de áudio" onClose={() => setIsSettingsOpen(false)}>
      <AudioSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        audioEngine={audioEngine}
        currentDeviceId={selectedDeviceId}
        currentChannelMode={channelMode}
        onDeviceChange={handleDeviceChange}
        onChannelModeChange={handleChannelModeChange}
        onOpenAmpRack={() => setIsAmpRackOpen(true)}
      />
      </OnDemand>

      {/* PRGB Amp & Monitoring Rack */}
      <OnDemand open={isAmpRackOpen} label="o rack do amp" onClose={() => setIsAmpRackOpen(false)}>
        <AmpRack isOpen={isAmpRackOpen} onClose={() => setIsAmpRackOpen(false)} ampEngine={ampEngine} />
      </OnDemand>

      <OnDemand open={isLatencyTestOpen} label="o teste de latência" onClose={() => setIsLatencyTestOpen(false)}><LatencyTest isOpen={isLatencyTestOpen} onClose={() => setIsLatencyTestOpen(false)} /></OnDemand>

      <OnDemand open={isTestRecorderOpen} label="o gravador de teste" onClose={() => setTestRecorderOpen(false)}><TestRecorderPanel isOpen={isTestRecorderOpen} onClose={() => setTestRecorderOpen(false)} /></OnDemand>
      <TestRecorderBadge />

      <OnDemand open={entryMode !== null || isAccountOpen || leaderboardTarget !== null} label="o ranking"><RankingModals /></OnDemand>

      <OnDemand open={isRoomModalOpen} label="a dupla online" onClose={() => setIsRoomModalOpen(false)}>
      <RoomModal
        isOpen={isRoomModalOpen}
        onClose={() => setIsRoomModalOpen(false)}
        onStartGame={(part, partnerName, startAtMs) => {
          songSelectionVersion.current += 1;
          setOnlineSession({ part, partnerName, startAtMs, sessionKey: nextSessionKey() });
          setIsRoomModalOpen(false);
        }}
      />
      </OnDemand>
    </div>
  );
};

export const App: React.FC = () => {
  const [rankingDev] = useState(() => import.meta.env.DEV ? rankingDevSetup(readDevScene()) : null);
  if (window.location.pathname !== '/' && window.location.pathname !== '/index.html') return <NotFound />;

  return (
    <AudioSessionProvider>
      <ModalsProvider>
        <RankingProvider dev={rankingDev}>
          <RoomProvider>
            <AppContent />
          </RoomProvider>
        </RankingProvider>
      </ModalsProvider>
    </AudioSessionProvider>
  );
};

export default App;
