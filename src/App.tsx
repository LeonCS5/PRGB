import { isAcervoEnabled } from './services/acervoFlag';
import {
  advance, FIRST_LEAD_IN_MS, isLastItem, itemPart, NEXT_LEAD_IN_MS, startQueue, withResult,
  type PracticeQueue, type SessionItem, type SessionResult
} from './services/practiceSession';
import { lapsPerItem, endlessItems, type EndlessOptions } from './services/endlessPhrases';
import { DEFAULT_SESSION_SETTINGS, saveSessionSettings } from './context/sessionSettings';
import type { SessionMode } from './components/SessionScreen';
import React, { useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  Check,
  Heart,
  UserRound,
  Volume2,
  X,
  MessageSquareWarning,
  CircleHelp
} from 'lucide-react';
import { getDemoSong, DEMO_SONG_ID } from './services/demoSong';
import { isRepertoireSongId } from './services/songIds';
import { findSongInfo, findSongPart } from './services/songs';
import { ErrorNotice } from './components/ErrorNotice';
import { ChallengeCard } from './components/ChallengeCard';
import { LocalRecords } from './components/LocalRecords';
import { Landing } from './components/Landing';
import { LegalPage } from './components/LegalPage';
import { NotFound } from './components/NotFound';
import { readHash, resolveLegalRoute, subscribeToHash } from './context/legalRoute';
import { consumeLocalDataCleared } from './context/localData';
import { gameDevPreset, readDevScene } from './components/devScenes';
import { rankingDevSetup } from './components/devRanking';
import { CHALLENGE_PARAM, readChallengeFromSearch, type Challenge } from './services/challenge';
import { BrandMark } from './components/BrandMark';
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
import { AppearanceButton, AudioChip, GuideButton, HeaderNav, ProgressButton, TabBar } from './components/SiteNav';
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
const currentYear = new Date().getFullYear();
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
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);
  const [isRepertoireOpen, setIsRepertoireOpen] = useState(false);
  const [isAppearanceOpen, setIsAppearanceOpen] = useState(false);
  const [isProgressOpen, setIsProgressOpen] = useState(false);
  const [isTrailOpen, setIsTrailOpen] = useState(false);
  const [isSessionOpen, setIsSessionOpen] = useState(false);
  const [isChordsOpen, setIsChordsOpen] = useState(false);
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
  const isOnScreen = isPlayScreen || isLibraryOpen || isRepertoireOpen || isAppearanceOpen || isProgressOpen || isTrailOpen || isSessionOpen || isChordsOpen;
  const hasOtherModal = isSettingsOpen || isAmpRackOpen || isFeedbackOpen || isLatencyTestOpen || isTestRecorderOpen || isSearchOpen || isRoomModalOpen || isDuoSetupOpen
    || entryMode !== null || isAccountOpen || leaderboardTarget !== null;
  // Only the first render counts: the guide is for someone who just arrived, not for whoever leaves a game later
  const tryOpenFirstVisitTour = useEffectEvent(() => {
    const hasChallengeInUrl = new URLSearchParams(window.location.search).has(CHALLENGE_PARAM);
    if (claimFirstVisitTour({ isLanding: !isOnScreen && !legalRoute, hasOtherModal, hasChallengeInUrl })) setTour({ selfOpened: true });
  });
  useEffect(() => { tryOpenFirstVisitTour(); }, []);
  const isOverLibrary = isPlayScreen && (isLibraryOpen || isRepertoireOpen || isTrailOpen || isSessionOpen);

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

  // Each layer closes only its own screen: a jump back in the browser's list can close both in one go
  const closeBottomScreen = useEffectEvent(() => {
    if (isChordsOpen) setIsChordsOpen(false);
    else if (isProgressOpen) setIsProgressOpen(false);
    else if (isSessionOpen) setIsSessionOpen(false);
    else if (isTrailOpen) setIsTrailOpen(false);
    else if (isAppearanceOpen) setIsAppearanceOpen(false);
    else if (isRepertoireOpen) setIsRepertoireOpen(false);
    else if (isLibraryOpen) setIsLibraryOpen(false);
    else closePlayScreen();
  });

  // The bottom screen is the game only when no other screen is open under it: then a run in progress may refuse
  const bottomScreenKeepsRun = useEffectEvent(() =>
    !(isChordsOpen || isProgressOpen || isSessionOpen || isTrailOpen || isAppearanceOpen || isRepertoireOpen || isLibraryOpen) && backGuardBlocks());

  useEffect(() => {
    if (!isOnScreen) return;
    return openScreenLayer(() => closeBottomScreen(), () => bottomScreenKeepsRun());
  }, [isOnScreen]);
  // Closing the last screen (Esc, Back or its own button) puts the focus back on the button that opened it
  useRestoreFocus(isOnScreen);

  // A game started from the library goes back to it, so it needs an entry of its own over the library's
  useEffect(() => {
    if (!isOverLibrary) return;
    return openModalLayer(() => closePlayScreen(), () => backGuardBlocks());
  }, [isOverLibrary]);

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
    songSelectionVersion.current += 1;
    setRestoreError(null);
    if (categoryId) setLibraryView((view) => ({ ...view, categoryId }));
    setIsLibraryOpen(true);
  };

  const handleOpenAppearance = () => setIsAppearanceOpen(true);

  const handleOpenProgress = () => setIsProgressOpen(true);

  const handleOpenSession = (preset: { mode?: SessionMode; stageId?: string } = {}) => {
    songSelectionVersion.current += 1;
    setRestoreError(null);
    setSessionPreset(preset);
    setIsSessionOpen(true);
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

  const handleOpenTrail = () => {
    songSelectionVersion.current += 1;
    setRestoreError(null);
    setIsTrailOpen(true);
  };

  const handleOpenChords = () => {
    songSelectionVersion.current += 1;
    setRestoreError(null);
    setIsChordsOpen(true);
  };

  const handleOpenRepertoire = () => {
    songSelectionVersion.current += 1;
    setRestoreError(null);
    setIsRepertoireOpen(true);
  };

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

  const handleTourAction = (id: TourActionId) => {
    setTour(null);
    switch (id) {
      case 'audio': void handleStartAudio(); break;
      case 'trail': handleOpenTrail(); break;
      case 'exercises': handleOpenLibrary(); break;
      case 'session': handleOpenSession(); break;
      case 'chords': handleOpenChords(); break;
      case 'endless': handleOpenLibrary('frases'); break;
      case 'repertoire': handleOpenRepertoire(); break;
      case 'search': handleOpenSearch(); break;
      case 'freePlay': handleOpenFreePlay(); break;
      case 'duo': setIsDuoSetupOpen(true); break;
      case 'online': setIsRoomModalOpen(true); break;
      case 'amp':
        if (!isAudioRunning) void handleStartAudio();
        setIsAmpRackOpen(true);
        break;
      case 'latency': setIsLatencyTestOpen(true); break;
      case 'appearance': handleOpenAppearance(); break;
      case 'progress': handleOpenProgress(); break;
      case 'ranking': handleOpenRanking(); break;
      case 'demo': handleLoadDemo(); break;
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

  const navProps = {
    isAudioRunning,
    onExercises: () => handleOpenLibrary(),
    onTrail: handleOpenTrail,
    onRepertoire: handleOpenRepertoire,
    onSearch: isAcervoEnabled() ? handleOpenSearch : null,
    onAudio: handleOpenAudio,
    onRanking: isRankingOn ? handleOpenRanking : null,
    onGuide: () => setTour({ selfOpened: false })
  };

  const latencyAdjustMs = Math.round(((audioOptions.inputLatencySamples + audioOptions.outputLatencySamples) / (audioEngine.getEngineInfo()?.sampleRate ?? 48000)) * 1000);
  const pageName = onlineSession ? 'Dupla online' : isFreePlayOpen ? 'Play Free' : session ? sessionParts[0].tab.title : isProgressOpen ? 'Meu progresso' : isChordsOpen ? 'Treino de acordes' : isSessionOpen ? 'Sessão de prática' : isTrailOpen ? 'Trilha' : isAppearanceOpen ? 'Aparência' : isRepertoireOpen ? 'Repertório' : isLibraryOpen ? 'Exercícios' : legalRoute?.document.title;

  return (
    <div className="h-dvh w-full overflow-hidden bg-ink-950 font-sans text-ink-100">
      <title>{pageName ? `${pageName} · PRGB` : SITE_TITLE}</title>
      <div className="fixed inset-x-4 top-4 z-[100] mx-auto max-h-[50vh] max-w-xl space-y-3 overflow-y-auto">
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
                handleOpenRepertoire();
                leaveGame();
                return;
              }
              if (!isAcervoEnabled() || isExerciseSongId(sessionParts[0].tab.songId)) {
                setIsLibraryOpen(true);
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
      ) : isProgressOpen ? (
        <LazyScreen label="progresso" onClose={() => setIsProgressOpen(false)}>
          <ProgressScreen onExit={() => setIsProgressOpen(false)} onOpenExercises={() => { setIsProgressOpen(false); handleOpenLibrary(); }} />
        </LazyScreen>
      ) : isChordsOpen ? (
        <LazyScreen label="o treino de acordes" onClose={() => setIsChordsOpen(false)}>
          <ChordTrainer onExit={() => setIsChordsOpen(false)} onOpenAudioSettings={() => setIsSettingsOpen(true)} />
        </LazyScreen>
      ) : isSessionOpen ? (
        <LazyScreen label="as sessões" onClose={() => setIsSessionOpen(false)}>
          <SessionScreen onStart={handleStartSession} onExit={() => setIsSessionOpen(false)} initialMode={sessionPreset.mode} initialStageId={sessionPreset.stageId} />
        </LazyScreen>
      ) : isTrailOpen ? (
        <LazyScreen label="a trilha" onClose={() => setIsTrailOpen(false)}>
          <TrailScreen onPlay={handlePlayExercise} onExit={() => setIsTrailOpen(false)}
            onSession={(stageId) => handleOpenSession(stageId ? { mode: 'etapa', stageId } : { mode: 'tempo' })} />
        </LazyScreen>
      ) : isAppearanceOpen ? (
        <LazyScreen label="aparência" onClose={() => setIsAppearanceOpen(false)}>
          <AppearanceScreen onExit={() => setIsAppearanceOpen(false)} />
        </LazyScreen>
      ) : isRepertoireOpen ? (
        <LazyScreen label="repertório" onClose={() => setIsRepertoireOpen(false)}>
          <RepertoireLibrary onPlay={handlePlayRepertoire} onSearch={handleOpenSearch} onExit={() => setIsRepertoireOpen(false)} />
        </LazyScreen>
      ) : isLibraryOpen ? (
        <ExerciseLibrary view={libraryView} onViewChange={setLibraryView} onPlay={handlePlayExercise} onPlayAll={handleStartSession} onPlayEndless={handleStartEndless} onExit={() => setIsLibraryOpen(false)} onSession={() => handleOpenSession({ mode: 'minha' })} />
      ) : legalRoute ? (
        <LegalPage document={legalRoute.document} sectionId={legalRoute.sectionId} />
      ) : (
        <div className="h-full scroll-smooth overflow-y-auto overflow-x-hidden pb-[calc(3.5rem+env(safe-area-inset-bottom))] motion-reduce:scroll-auto lg:pb-0">
          <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-ink-800 focus:px-3 focus:py-2 focus:text-sm">Pular para o conteúdo</a>
          <header className="sticky top-0 z-40 border-b border-ink-700/70 bg-ink-950/95 backdrop-blur-xl">
            <div className="mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-3 px-5 sm:px-8 lg:px-12">
              <div className="flex items-center gap-4 lg:gap-8">
                <BrandMark size={32} />
                <HeaderNav {...navProps} />
              </div>
              <div className="flex items-center gap-1 lg:gap-2">
                <span role="status" className="sr-only">Áudio {isAudioRunning ? 'conectado' : 'desconectado'}</span>
                <AudioChip isAudioRunning={isAudioRunning} onAudio={handleOpenAudio} />
                <div className="flex items-center rounded-xl border border-ink-700 bg-ink-900">
                <span className="hidden lg:contents"><GuideButton onOpen={navProps.onGuide} /></span>
                <ProgressButton onOpen={handleOpenProgress} />
                <AppearanceButton onOpen={handleOpenAppearance} />
                {isRankingOn && (
                  <button type="button" onClick={openAccount} aria-label={hasAccount ? 'Minha conta do ranking' : 'Entrar no ranking'} title={hasAccount ? 'Minha conta do ranking' : 'Entrar no ranking'}
                    className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-2 text-sm font-semibold text-ink-200 transition hover:bg-ink-800 hover:text-amp-300">
                    <UserRound size={18} className="shrink-0" aria-hidden="true" /><span className="hidden 2xl:inline">{hasAccount ? 'Minha conta' : 'Entrar'}</span>
                  </button>
                )}
                <a href={supportHref} target="_blank" rel="noopener noreferrer" title={supportLabel} className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg px-2 text-sm font-semibold text-ink-200 transition hover:bg-ink-800 hover:text-amp-300">
                  <Heart size={18} className="shrink-0" aria-hidden="true" /><span className="sr-only 2xl:not-sr-only">Apoiar</span>
                </a>
                </div>
              </div>
            </div>
          </header>
          <TabBar {...navProps} />
          <StorageNotice />

          <Landing
            challenge={pendingChallenge && (isAcervoEnabled() || pendingChallenge.songId <= 0) && (
              <ChallengeCard challenge={pendingChallenge} isLoading={isLoadingChallenge}
                onAccept={() => void handleAcceptChallenge(pendingChallenge)} onDismiss={handleDismissChallenge} />
            )}
            continueTitle={savedSong && (isAcervoEnabled() || savedSong.songId <= 0) ? savedSong.title ?? 'Sua última música' : null}
            isRestoring={isRestoring} onContinue={() => void handleContinue()}
            onPlayDemo={handleLoadDemo} onSearch={isAcervoEnabled() ? handleOpenSearch : null} onRepertoire={handleOpenRepertoire}
            onTrail={handleOpenTrail} onLibrary={handleOpenLibrary} onSession={() => handleOpenSession()} onChords={handleOpenChords}
            onFreePlay={handleOpenFreePlay} onDuo={() => setIsDuoSetupOpen(true)} onOnline={isRankingOn ? () => setIsRoomModalOpen(true) : null}
            onRanking={isRankingOn ? handleOpenRanking : null} onAccount={isRankingOn ? openAccount : null} hasAccount={hasAccount}
            isAudioRunning={isAudioRunning} onConnect={() => void handleStartAudio()} onAudio={() => setIsSettingsOpen(true)}
            onAmp={() => {
              if (!isAudioRunning) void handleStartAudio();
              setIsAmpRackOpen(true);
            }}
            onLatency={() => setIsLatencyTestOpen(true)} latencyAdjustMs={latencyAdjustMs}
            heard={<LandingPitch />} records={<LocalRecords />}
            supportHref={supportHref} supportLabel={supportLabel} />

          <footer className="border-t border-ink-700 bg-ink-900">
            <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 py-9 sm:px-8 lg:px-12">
              <div className="flex flex-wrap items-center justify-between gap-4"><BrandMark size={28} /><span className="font-mono text-xs tracking-widest text-ink-300">PLAY REAL GUITAR IN BROWSER</span></div>
              <p className="max-w-3xl text-xs leading-6 text-ink-300">Tablaturas e metadados vêm de um provedor externo. O PRGB não é afiliado a esse provedor, a artistas ou a gravadoras; todas as marcas pertencem aos seus donos.</p>
              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-ink-700 pt-5 text-xs text-ink-300">
                <span>© {currentYear} PRGB</span>
                <nav aria-label="Documentos legais" className="flex flex-wrap gap-x-4">
                  <a href="#privacidade" className="flex min-h-11 items-center rounded px-1 hover:text-amp-300">Privacidade</a>
                  <a href="#termos" className="flex min-h-11 items-center rounded px-1 hover:text-amp-300">Termos</a>
                  <a href="/licencas-terceiros.md" target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center rounded px-1 hover:text-amp-300">Licenças</a>
                  <button type="button" onClick={() => openContactMail()} className="flex min-h-11 min-w-11 cursor-pointer items-center rounded px-1 hover:text-amp-300">Contato</button>
                </nav>
                <button type="button" onClick={navProps.onGuide} className="flex min-h-11 cursor-pointer items-center gap-2 rounded px-1 hover:text-amp-300"><CircleHelp size={15} aria-hidden="true" /> Guia</button>
                <button type="button" onClick={() => setIsFeedbackOpen(true)} className="flex min-h-11 cursor-pointer items-center gap-2 rounded px-1 hover:text-amp-300"><MessageSquareWarning size={15} aria-hidden="true" /> Reportar problema</button>
                <a href={supportHref} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center rounded px-1 hover:text-amp-300">{supportLabel} ↗</a>
              </div>
            </div>
          </footer>
        </div>
      )}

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
