// Play Free: no song and no score. The app only listens to the guitar and shows what it hears, which also
// makes this the quickest way to check an audio setup.

import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, MessageSquareWarning, Mic, Sliders, Trash2, Zap } from 'lucide-react';
import { AudioRouteNotice, InputLevelMeter } from './AudioRouting';
import { BrandMark } from './BrandMark';
import { ErrorNotice } from './ErrorNotice';
import {
  createLayer,
  drawLaneBackground,
  layoutLanes,
  noteHeightFor,
  readRootFontPx,
  stringY,
  type LaneLayout,
} from './practiceLanes';
import { basePixelsPerMs } from './noteSpacing';
import { useGameplayLook } from './useGameplayLook';
import { paintNoteRect } from './noteStyles';
import { useAudioSession, useLatestPitch } from '../context/AudioSessionContext';
import { useModals } from '../context/ModalsContext';
import { audioDeviceName } from '../services/audioDevices';
import { STANDARD_TUNING } from '../services/audioEngine';
import { updateTrail, type PlayedNote } from '../services/noteTrail';

export interface FreePlayProps {
  onExit: () => void;
  onOpenAudioSettings: () => void;
  onOpenAmpRack?: () => void;
}

// Room right of the line, so a note still ringing stays in view: a share of the width, never under 7.5 rem
const NOW_LINE_MARGIN_SHARE = 0.09;
const NOW_LINE_MARGIN_REM = 7.5;
const NOTE_NAME_FLOOR_REM = 0.625;
const RECENT_NOTES = 12;
const TOOL_CLASS = 'flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl border border-ink-700 bg-ink-800 px-3 text-xs font-semibold text-ink-200 transition hover:border-ink-500';

interface Scene {
  width: number;
  height: number;
  dpr: number;
  background: OffscreenCanvas | HTMLCanvasElement;
  layout: LaneLayout;
  noteHeight: number;
  lineX: number; // where a note is born, and the line the player plays against
  pixelsPerMs: number; // the history scrolls across the track as the game's window of music does
  rootPx: number;
}

// Keep more room for the lane on narrow or short screens.
const SPARE_READING = 'hidden sm:block [@media(max-height:31.25rem)]:hidden';

const Reading: React.FC<{ label: string; className?: string; children: React.ReactNode }> = ({ label, className = '', children }) => (
  <div className={`col-span-2 min-w-0 rounded-xl border border-ink-700 border-t-4 border-t-amp-600 bg-ink-900 px-2 py-1 sm:col-span-1 sm:px-3 sm:py-2 ${className}`}>
    <p className="text-[0.625rem] tracking-wider text-ink-300">{label}</p>
    {/* Reserve the meter's height so changing readings do not resize the canvas. */}
    <div className="mt-0.5 min-h-7 break-words font-mono text-sm font-bold text-ink-100 sm:min-h-0">{children}</div>
  </div>
);

// The only part that follows the pitch frame by frame: the rest of the screen does not render with it
const PitchReadings: React.FC<{ total: number }> = ({ total }) => {
  const pitch = useLatestPitch();
  const position = pitch?.stringEstimate != null && pitch.fretEstimate != null
    ? `Corda ${pitch.stringEstimate} · casa ${pitch.fretEstimate}`
    : 'Fora do braço';
  return (
    <div className="mt-2 grid grid-cols-6 gap-2 sm:mt-3 sm:flex [@media(max-height:31.25rem)]:mt-1">
      <div className="col-span-2 flex shrink-0 flex-col items-center justify-center rounded-xl border-2 border-signal-600 bg-signal-500/5 py-1 shadow-[0.25rem_0.25rem_0_var(--color-signal-600)] sm:w-32 sm:py-0">
        <p className="text-[0.625rem] tracking-wider text-ink-300">NOTA</p>
        <p className="font-poster text-3xl text-signal-300 sm:text-6xl [@media(max-height:31.25rem)]:text-2xl">{pitch ? pitch.noteName : '--'}</p>
      </div>
      <div className="contents min-w-0 flex-1 gap-2 sm:grid sm:grid-cols-3 lg:grid-cols-6 [@media(max-height:31.25rem)]:grid-cols-4">
        <Reading label="FREQUÊNCIA">{pitch ? `${pitch.frequency.toFixed(1)} Hz` : '--'}</Reading>
        <Reading label="AFINAÇÃO">
          {pitch
            ? <span className={Math.abs(pitch.cents) <= 6 ? 'text-hit' : 'text-near'}>{pitch.cents > 0 ? '+' : ''}{pitch.cents} cents</span>
            : '--'}
        </Reading>
        <Reading label="POSIÇÃO" className="max-sm:col-span-3"><span className="text-xs sm:whitespace-nowrap sm:text-[0.6875rem]">{pitch ? position : '--'}</span></Reading>
        <Reading label="ENTRADA" className="max-sm:col-span-3"><InputLevelMeter /></Reading>
        <Reading label="CLAREZA" className={SPARE_READING}>{pitch ? `${Math.round(pitch.clarity * 100)}%` : '--'}</Reading>
        <Reading label="NOTAS" className={SPARE_READING}><span className="text-amp-300">{total}</span></Reading>
      </div>
    </div>
  );
};

export const FreePlay: React.FC<FreePlayProps> = ({ onExit, onOpenAudioSettings, onOpenAmpRack }) => {
  const { setFeedbackOpen } = useModals();
  const { audioEngine, isAudioRunning, startAudio, audioError, dismissAudioError, getLatestPitch, activeInput, outputName } = useAudioSession();
  const { look } = useGameplayLook();
  const { palette, kit, strings } = look;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLElement>(null);
  const sceneRef = useRef<Scene | null>(null);
  const trailRef = useRef<PlayedNote[]>([]);
  const totalRef = useRef(0);
  const [total, setTotal] = useState(0);
  const [recent, setRecent] = useState<string[]>([]);

  // The last game may have left another tuning, and the string and fret shown here depend on it
  useEffect(() => {
    audioEngine.setTuning(STANDARD_TUNING);
  }, [audioEngine]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const syncSize = () => {
      const width = container.clientWidth;
      const height = container.clientHeight;
      const dpr = window.devicePixelRatio || 1;
      const previous = sceneRef.current;
      if (previous?.width === width && previous.height === height && previous.dpr === dpr) return;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      if (!width || !height) {
        sceneRef.current = null;
        return;
      }
      // Browsers without OffscreenCanvas draw the static layer on a detached canvas element
      const { layer: background, ctx } = createLayer(canvas.width, canvas.height);
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = palette.background;
      ctx.fillRect(0, 0, width, height);
      const rootPx = readRootFontPx();
      const [layout] = layoutLanes(height, [6], rootPx);
      const lineX = width - Math.max(NOW_LINE_MARGIN_REM * rootPx, width * NOW_LINE_MARGIN_SHARE);
      drawLaneBackground(ctx, layout, width, palette, null, lineX, strings, rootPx);
      sceneRef.current = { width, height, dpr, background, layout, noteHeight: noteHeightFor(layout, 1, rootPx), lineX, pixelsPerMs: basePixelsPerMs(lineX, 0), rootPx };
      // A resize wipes the canvas after this frame's drawing, so without this it would paint blank once
      canvas.getContext('2d')?.drawImage(background, 0, 0);
    };
    syncSize();
    const observer = new ResizeObserver(syncSize);
    observer.observe(container);
    return () => {
      observer.disconnect();
      sceneRef.current = null;
    };
  }, [palette, strings]);

  useEffect(() => {
    const drawNote = (ctx: CanvasRenderingContext2D, scene: Scene, note: PlayedNote, nowMs: number) => {
      if (note.string === null) return;
      const { layout, noteHeight, lineX, pixelsPerMs, rootPx } = scene;
      const x = lineX - (nowMs - note.startMs) * pixelsPerMs;
      // Wide enough for the fret and the note name, even on a quick pluck
      const noteWidth = Math.max(noteHeight * 1.5, (note.endMs - note.startMs) * pixelsPerMs);
      if (x + noteWidth < 0) return;
      const y = stringY(layout, note.string);
      const scale = noteHeight / 46;
      const textX = x + noteHeight * 0.3;
      ctx.fillStyle = paintNoteRect(ctx, kit, note.string, x, y - noteHeight / 2, noteWidth, noteHeight);
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.font = `900 ${Math.round(18 * scale)}px Inter, sans-serif`;
      const fret = String(note.fret ?? '');
      ctx.fillText(fret, textX, y);
      const fretWidth = ctx.measureText(fret).width;
      ctx.font = `700 ${Math.max(NOTE_NAME_FLOOR_REM * rootPx, Math.round(11 * scale))}px Inter, sans-serif`;
      ctx.fillText(note.noteName, textX + fretWidth + 4 * scale, y);
    };

    let frame = 0;
    const render = () => {
      frame = requestAnimationFrame(render);
      const scene = sceneRef.current;
      const ctx = canvasRef.current?.getContext('2d');
      if (!scene || !ctx) return;
      const nowMs = performance.now();
      const previous = trailRef.current;
      const trail = updateTrail(previous, getLatestPitch(), nowMs);
      trailRef.current = trail;
      // The list changes every frame while a note rings: only a new note may cause a render
      const last = trail.at(-1);
      const before = previous.at(-1);
      const isNewNote = last !== undefined && last.attackId !== before?.attackId;
      if (isNewNote) {
        totalRef.current += 1;
        setTotal(totalRef.current);
      }
      if (isNewNote || (last && last.noteName !== before?.noteName)) {
        setRecent(trail.slice(-RECENT_NOTES).map((note) => note.noteName));
      }
      ctx.setTransform(scene.dpr, 0, 0, scene.dpr, 0, 0);
      ctx.drawImage(scene.background, 0, 0, scene.width, scene.height);
      for (const note of trail) drawNote(ctx, scene, note, nowMs);
    };
    frame = requestAnimationFrame(render);
    return () => cancelAnimationFrame(frame);
  }, [getLatestPitch, kit]);

  const clear = () => {
    trailRef.current = [];
    totalRef.current = 0;
    setTotal(0);
    setRecent([]);
  };

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-ink-950 text-ink-100">
      <header className="shrink-0 border-b border-ink-700 bg-ink-900 px-3 py-2 sm:px-6 sm:py-3 [@media(max-height:31.25rem)]:py-1">
        <div className="flex items-center gap-3">
          <button type="button" onClick={onExit} aria-label="PRGB: voltar ao início" className="flex min-h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg">
            <ArrowLeft size={18} aria-hidden="true" />
            <BrandMark size={26} className="[&>span]:hidden [&>span]:text-lg sm:[&>span]:inline" />
          </button>
          <div className="min-w-0 font-display">
            <h1 className="truncate font-poster text-base font-normal tracking-wide uppercase sm:text-xl">Play Free</h1>
            <p className="truncate text-xs text-ink-300">Toque à vontade: o PRGB só escuta e mostra as notas.</p>
          </div>
          {activeInput && (
            <button type="button" onClick={onOpenAudioSettings} title="Escolher entrada e saída de áudio"
              className="ml-auto hidden min-w-0 cursor-pointer rounded-lg border border-ink-700 bg-ink-850 px-3 py-1 text-left font-mono text-[0.6875rem] leading-4 text-ink-200 transition hover:border-ink-500 sm:block">
              <span className="block truncate">Entrada: {audioDeviceName(activeInput.label)}</span>
              <span className="block truncate">Saída: {outputName || 'padrão do sistema'}</span>
              <span className="sr-only">Escolher entrada e saída de áudio</span>
            </button>
          )}
        </div>
        <div className="mt-2 empty:hidden"><AudioRouteNotice /></div>

        <PitchReadings total={total} />
        {audioError && <div className="mt-2"><ErrorNotice message={audioError} onDismiss={dismissAudioError} /></div>}
      </header>

      <main ref={containerRef} className="relative min-h-0 flex-1 overflow-hidden">
        <canvas ref={canvasRef} role="img" aria-label="Notas tocadas nas seis cordas" className="absolute inset-0 h-full w-full" />
      </main>

      <footer className="shrink-0 border-t border-ink-700 bg-ink-900 px-3 py-2 sm:px-6">
        <div className="flex min-h-7 items-center gap-2">
          <span className="shrink-0 text-[0.625rem] tracking-widest text-ink-300">ÚLTIMAS</span>
          {recent.length === 0 && <span className="truncate text-xs text-ink-300">As notas que você tocar aparecem aqui.</span>}
          {/* Aligned right so that the newest note stays in view when they don't all fit */}
          <div className="flex min-w-0 flex-1 justify-end gap-1.5 overflow-hidden">
            {recent.map((name, index) => (
              <span key={index} className="shrink-0 rounded-md border border-signal-500/20 bg-signal-500/10 px-2 py-0.5 font-mono text-xs text-signal-300">{name}</span>
            ))}
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {isAudioRunning ? (
            <span className="flex shrink-0 items-center gap-1.5 px-1 font-mono text-xs text-hit"><Mic size={14} aria-hidden="true" /> Ao vivo</span>
          ) : (
            <button type="button" onClick={() => void startAudio()} className="flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-amp-400 px-4 text-xs font-bold text-ink-950 transition hover:bg-amp-300"><Mic size={16} aria-hidden="true" /> Conectar guitarra</button>
          )}
          <button type="button" onClick={clear} className={TOOL_CLASS}><Trash2 size={16} aria-hidden="true" /> Limpar</button>
          <button type="button" onClick={onOpenAudioSettings} className={TOOL_CLASS}><Sliders size={16} aria-hidden="true" /> Áudio</button>
          {onOpenAmpRack && (
            <button type="button" onClick={onOpenAmpRack} className={TOOL_CLASS + ' text-amp-300!'}><Zap size={16} aria-hidden="true" /> Amp</button>
          )}
          <button type="button" onClick={() => setFeedbackOpen(true)} aria-label="Reportar problema" title="Reportar problema" className={TOOL_CLASS}>
            <MessageSquareWarning size={16} aria-hidden="true" /> Reportar problema
          </button>
        </div>
      </footer>
    </div>
  );
};
