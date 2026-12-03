import { isAcervoEnabled } from '../services/acervoFlag';
import { PickBadge, StringWaves } from './poster';
import { ModalFrame } from './ModalFrame';
import React, { useId, useMemo, useRef, useState } from 'react';
import { TriangleAlert, Search, Music, Disc, ListOrdered, Loader2, X, ChevronRight, User, Users } from 'lucide-react';
import { TrackSelector } from './TrackSelector';
import { TabsApi, type TabSearchResult, type SongMeta, type NormalizedSongTab } from '../services/tabsApi';
import type { SavedSong } from '../context/preferences';
import { ErrorNotice } from './ErrorNotice';
import { getSearchErrorMessage, getSongMetadata, loadSongTrack } from '../context/uiErrors';
import { getPersonalBest } from '../services/records';
import type { GamePart } from '../context/gameSession';
import { useRanking } from '../context/ranking';

interface SongSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectSong: (tab: NormalizedSongTab, song: SavedSong, revisionId: number) => void;
  // Duo: set when the players are ready (names); each picks a part of the chosen song.
  // onSelectDuo must close the modal: onClose means the duo was given up
  duoNames?: [string, string] | null;
  onChooseMode?: (mode: 'solo' | 'duo') => void;
  onSelectDuo?: (parts: [GamePart, GamePart]) => void;
}

const modeButton = 'flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-4 text-xs font-bold transition';

// Ref of the track step: bring the list (the two of them, for a pair) into view as it appears
const scrollToStart = (node: HTMLElement | null) => node?.scrollIntoView({ block: 'start' });
// Same for an error: in a short window it may appear above what is on screen
const scrollToView = (node: HTMLElement | null) => node?.scrollIntoView({ block: 'nearest' });

export const SongSearchModal: React.FC<SongSearchModalProps> = ({
  isOpen,
  onClose,
  onSelectSong,
  duoNames = null,
  onChooseMode,
  onSelectDuo
}) => {
  const { isConfigured: isRankingOn, openLeaderboard } = useRanking();
  const searchId = useId();
  const tracksId = useId();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<TabSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedSongMeta, setSelectedSongMeta] = useState<SongMeta | null>(null);
  const [isLoadingTab, setIsLoadingTab] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState<(() => void) | null>(null);
  const [duoTracks, setDuoTracks] = useState<[number, number]>([0, 0]);
  const [loadingTrack, setLoadingTrack] = useState<number | null>(null);
  // Bumped on close and on each tab load: a load that finishes after it was superseded or the modal
  // was closed (Esc while loading) is dropped instead of starting a game nobody is waiting for
  const loadTokenRef = useRef(0);
  // Personal best at 1× of each part; re-read whenever the modal opens, a run may have just ended
  const trackBests = useMemo(
    () => isOpen && selectedSongMeta ? selectedSongMeta.tracks.map((track) => getPersonalBest(selectedSongMeta.songId, track.partId, 1)) : [],
    [isOpen, selectedSongMeta]
  );

  if (!isOpen || !isAcervoEnabled()) return null;

  const close = () => {
    loadTokenRef.current += 1;
    onClose();
  };

  const handleSearch = async (e?: React.FormEvent, searchQuery = query) => {
    if (e) e.preventDefault();
    if (!searchQuery.trim()) return;

    setIsSearching(true);
    setError(null);
    setRetry(null);
    setSelectedSongMeta(null);

    try {
      const data = await TabsApi.searchSongs(searchQuery);
      setResults(data);
      if (data.length === 0) {
        setError('Nenhuma música encontrada com esse nome no acervo.');
      }
    } catch (err) {
      setResults([]);
      setError(getSearchErrorMessage(err));
      setRetry(() => () => void handleSearch(undefined, searchQuery));
    } finally {
      setIsSearching(false);
    }
  };

  const handleSelectSong = async (songId: number) => {
    setIsLoadingTab(true);
    setError(null);
    setRetry(null);
    try {
      const meta = await getSongMetadata(songId);
      setSelectedSongMeta(meta);
      setDuoTracks([0, 0]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível obter os dados da música.');
      setRetry(() => () => void handleSelectSong(songId));
    } finally {
      setIsLoadingTab(false);
    }
  };

  const handleSelectTrack = async (trackIndex: number) => {
    if (!selectedSongMeta) return;
    const token = ++loadTokenRef.current;

    setIsLoadingTab(true);
    setLoadingTrack(trackIndex);
    setError(null);
    setRetry(null);

    try {
      const track = selectedSongMeta.tracks[trackIndex];
      const normalized = await loadSongTrack(selectedSongMeta, trackIndex);
      if (token !== loadTokenRef.current) return;
      onSelectSong(normalized, { songId: selectedSongMeta.songId, partId: track.partId }, selectedSongMeta.revisionId);
      onClose();
    } catch (err) {
      if (token !== loadTokenRef.current) return;
      setError(err instanceof Error ? err.message : 'Não foi possível carregar a tablatura. Escolha outra faixa.');
      setRetry(() => () => void handleSelectTrack(trackIndex));
    } finally {
      setIsLoadingTab(false);
      setLoadingTrack(null);
    }
  };

  const handleStartDuo = async () => {
    if (!selectedSongMeta || !onSelectDuo) return;
    const [first, second] = duoTracks;
    const token = ++loadTokenRef.current;
    setIsLoadingTab(true);
    setError(null);
    setRetry(null);
    try {
      const firstTab = await loadSongTrack(selectedSongMeta, first);
      // Same part for both (competition): one download, one tab
      const secondTab = second === first ? firstTab : await loadSongTrack(selectedSongMeta, second);
      if (token !== loadTokenRef.current) return;
      // No onClose here: closing the search while picking a duo song means giving up the duo, so the
      // caller closes the modal itself when the duo starts
      const { revisionId } = selectedSongMeta;
      onSelectDuo([
        { tab: firstTab, partId: selectedSongMeta.tracks[first].partId, revisionId },
        { tab: secondTab, partId: selectedSongMeta.tracks[second].partId, revisionId }
      ]);
    } catch (err) {
      if (token !== loadTokenRef.current) return;
      setError(err instanceof Error ? err.message : 'Não foi possível carregar as tablaturas. Escolha outras faixas.');
      setRetry(() => () => void handleStartDuo());
    } finally {
      setIsLoadingTab(false);
    }
  };

  // Two lists of tracks don't fit in the inner scroll area: while the pair picks, the whole dialog scrolls and
  // the start button (with any error next to it) stays at the bottom. A short window (a phone on its side) has no
  // room for an inner scroll area either: there the whole dialog always scrolls and the header takes less height
  const isDuoPicking = duoNames !== null && selectedSongMeta !== null;
  const errorNotice = error && (
    <div ref={scrollToView}>
      <ErrorNotice message={error} onDismiss={() => { setError(null); setRetry(null); }}
        actionLabel="Tentar novamente" onAction={retry ?? undefined} actionDisabled={isSearching || isLoadingTab} />
    </div>
  );

  return (
    <ModalFrame titleId="SongSearchModal-title" onClose={close} className={'max-w-2xl flex flex-col short:overflow-y-auto' + (isDuoPicking ? ' overflow-y-auto' : '')}>
        <button
          onClick={close}
          aria-label="Fechar modal"
          className="absolute right-3 top-3 flex size-11 items-center justify-center rounded-xl text-ink-300 transition hover:bg-ink-800 hover:text-ink-100 cursor-pointer"
        >
          <X size={20} />
        </button>

        <div className="flex items-center gap-3 pr-10 mb-5 short:mb-2">
          <PickBadge className="size-12 text-amp-400 short:hidden">
            <Music size={22} aria-hidden="true" />
          </PickBadge>
          <div>
            <h2 id="SongSearchModal-title" className="font-display text-xl font-bold short:text-base">Acervo externo (experimental)</h2>
            <p className="text-xs text-ink-300 short:hidden">
              Busque uma música e escolha a faixa para tocar
            </p>
          </div>
        </div>

        {onChooseMode && (
          <div className="mb-4 short:mb-2">
            <div role="group" aria-label="Modo de jogo" className="inline-flex rounded-xl border border-ink-700 bg-ink-850 p-1">
              <button type="button" aria-pressed={!duoNames} onClick={() => onChooseMode('solo')}
                className={modeButton + (duoNames ? ' text-ink-300 hover:text-ink-100' : ' bg-amp-400 text-ink-950')}>
                <User size={14} aria-hidden="true" /> Solo
              </button>
              <button type="button" aria-pressed={Boolean(duoNames)} onClick={() => onChooseMode('duo')}
                className={modeButton + (duoNames ? ' bg-amp-400 text-ink-950' : ' text-ink-300 hover:text-ink-100')}>
                <Users size={14} aria-hidden="true" /> Dupla
              </button>
            </div>
            {duoNames && (
              <p className="mt-2 text-xs text-ink-300">
                <span className="text-player-1">{duoNames[0]}</span> (canal 1) e <span className="text-player-2">{duoNames[1]}</span> (canal 2): escolham a música e a parte de cada um.
              </p>
            )}
          </div>
        )}

        {/* Search Bar */}
        <form onSubmit={handleSearch} className="mb-4 shrink-0 short:mb-2">
          <label htmlFor={searchId} className="mb-2 block text-xs font-semibold text-ink-200 short:mb-1">Nome da música ou banda</label>
          <div className="relative">
            <input
              id={searchId}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Digite o nome de uma música ou banda"
              className="w-full rounded-xl border border-ink-700 bg-ink-800/90 pl-11 pr-24 py-3 text-sm text-ink-100 placeholder-ink-400 focus:border-amp-500 focus:outline-none focus:ring-1 focus:ring-amp-500"
            />
            <Search className="absolute left-3.5 top-3.5 text-ink-300" size={18} />
            <button
              type="submit"
              disabled={isSearching || isLoadingTab}
              className="min-h-11 absolute right-2 top-px rounded-lg bg-amp-400 px-4 py-1.5 text-xs font-bold text-ink-950 hover:bg-amp-300 transition flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              {isSearching ? <><Loader2 size={14} className="animate-spin" aria-hidden="true" /><span className="sr-only">Buscando</span></> : 'Buscar'}
            </button>
          </div>
        </form>

        <div className="mb-4 flex shrink-0 gap-2 rounded-xl border border-near/40 bg-ink-950 p-3 text-sm leading-5 text-ink-100 short:mb-2 short:p-2 short:text-xs short:leading-4">
          <TriangleAlert size={18} className="mt-0.5 shrink-0 text-near" aria-hidden="true" />
          <p><strong className="text-near">Acervo experimental:</strong> tablaturas de terceiros, sem licença do PRGB. Podem ficar indisponíveis a qualquer momento. O ranking vale só para os exercícios e músicas do PRGB.</p>
        </div>

        {!isDuoPicking && errorNotice && <div className="mb-4 shrink-0">{errorNotice}</div>}

        {/* Scrollable Content Area. relative: keeps the absolute sr-only texts inside it, or they give the dialog itself
            room to scroll and the track step would push the header out */}
        <div className={isDuoPicking ? 'relative shrink-0' : 'relative min-h-0 flex-1 overflow-y-auto space-y-4 pr-1 short:flex-none short:overflow-visible'}>
          {/* Track Selection Step */}
          {selectedSongMeta ? (
            <div ref={scrollToStart} className="rounded-xl border border-ink-700 bg-ink-950 p-4 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-ink-800">
                <div>
                  <h3 className="font-bold text-ink-100 text-base">{selectedSongMeta.title}</h3>
                  <p className="text-xs text-ink-300">{selectedSongMeta.artist}</p>
                </div>
                <button
                  onClick={() => { setSelectedSongMeta(null); setError(null); setRetry(null); }}
                  disabled={isLoadingTab}
                  className="min-h-11 shrink-0 rounded-lg px-2 text-xs font-semibold text-amp-300 hover:bg-ink-800 cursor-pointer"
                >
                  Voltar à lista
                </button>
              </div>

              {duoNames ? (
                <div className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    {([0, 1] as const).map((player) => (
                      <div key={player} className="min-w-0">
                        <p id={tracksId + player} className={'mb-2 text-xs font-semibold ' + (player === 0 ? 'text-player-1' : 'text-player-2')}>
                          Parte de {duoNames[player]} (canal {player + 1})
                        </p>
                        <TrackSelector tracks={selectedSongMeta.tracks} labelledBy={tracksId + player} disabled={isLoadingTab}
                          accent={player === 0 ? 'player-1' : 'player-2'} selectedIndex={duoTracks[player]}
                          onSelect={(index) => setDuoTracks(player === 0 ? [index, duoTracks[1]] : [duoTracks[0], index])} />
                      </div>
                    ))}
                  </div>
                  <div className="sticky -bottom-5 z-10 -mx-4 -mb-4 space-y-2 rounded-b-xl border-t border-ink-800 bg-ink-950 p-4 sm:-bottom-6">
                    {errorNotice}
                    <p role="status" className="text-xs text-ink-300">
                      {duoTracks[0] === duoTracks[1]
                        ? 'Mesma parte: vocês competem nas mesmas notas.'
                        : 'Partes diferentes: cada um toca a sua, e o placar da equipe soma as duas.'}
                    </p>
                    <button type="button" onClick={() => void handleStartDuo()} disabled={isLoadingTab}
                      className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-amp-400 px-4 font-bold text-ink-950 transition hover:bg-amp-300 disabled:cursor-wait disabled:opacity-70">
                      {isLoadingTab ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Users size={16} aria-hidden="true" />}
                      Começar dupla
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <p id={tracksId} className="text-xs font-semibold uppercase tracking-wider text-ink-300">
                    Escolha a faixa para tocar
                  </p>
                  <TrackSelector tracks={selectedSongMeta.tracks} labelledBy={tracksId} disabled={isLoadingTab}
                    busyIndex={loadingTrack} onSelect={(index) => void handleSelectTrack(index)}
                    bestScores={trackBests.map((best) => best?.score)}
                    renderAside={isRankingOn ? (index) => {
                      const track = selectedSongMeta.tracks[index];
                      return (
                        <button
                          type="button"
                          onClick={() => openLeaderboard({ songId: selectedSongMeta.songId, partId: track.partId, title: selectedSongMeta.title, trackName: track.name || track.instrument })}
                          aria-label={`Ver ranking de ${track.name || track.instrument}`}
                          className="flex min-w-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-ink-800 bg-ink-900/80 px-3 text-xs font-semibold text-ink-200 transition hover:border-ink-500"
                        >
                          <ListOrdered size={16} aria-hidden="true" /><span className="hidden sm:inline">Ver ranking</span>
                        </button>
                      );
                    } : undefined} />
                </>
              )}
            </div>
          ) : results.length > 0 ? (
            /* Search Results */
            <div className="space-y-2">
              <div className="eyebrow text-ink-300 mb-2">
                Resultados ({results.length}):
              </div>
              {results.map((song) => (
                <button
                  key={song.songId}
                  onClick={() => handleSelectSong(song.songId)}
                  disabled={isLoadingTab || isSearching}
                  className="group w-full flex items-center justify-between gap-3 p-3 rounded-xl border-2 border-ink-700 border-l-4 border-l-amp-500 bg-ink-850 hover:border-amp-400 hover:bg-ink-800 transition text-left cursor-pointer disabled:cursor-wait"
                >
                  <div className="flex items-center gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-ink-600 bg-ink-950"><Disc className="text-amp-300 group-hover:rotate-45 motion-safe:transition-transform" size={20} aria-hidden="true" /></span>
                    <div>
                      <div className="font-display text-base font-bold text-ink-100">{song.title}</div>
                      <div className="text-xs text-ink-300">{song.artist}</div>
                    </div>
                  </div>
                  <span className="shrink-0 text-xs text-ink-300 flex items-center gap-1">
                    {song.tracks.length} {song.tracks.length === 1 ? 'faixa' : 'faixas'} <ChevronRight size={14} aria-hidden="true" />
                  </span>
                </button>
              ))}
            </div>
          ) : (
            !error && (
              <div className="rounded-xl border-2 border-dashed border-ink-700 px-4 py-5 text-center">
                <StringWaves className={'mx-auto mb-2 h-12 w-48 short:hidden' + (isSearching ? ' wave-loading' : '')} />
                <p className="text-sm leading-6 text-ink-300">{isSearching ? 'Buscando…' : 'Digite o nome de uma música ou banda para começar.'}</p>
              </div>
            )
          )}
        </div>
    </ModalFrame>
  );
};
