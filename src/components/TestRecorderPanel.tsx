import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Circle, Download, Square, Trash2, X } from 'lucide-react';
import { ModalFrame } from './ModalFrame';
import { useAudioSession, useLatestPitch } from '../context/AudioSessionContext';
import type { ActiveAudioInput, AudioEngine, InputChannelMode } from '../services/audioEngine';
import type { AudioOptions } from '../services/audioDevices';
import { ANALYSIS_HZ } from '../services/fixedCadence';
import { startCapture } from '../services/testRecording/capture';
import { classifyInput, measureDisplayHz } from '../services/testRecording/device';
import { MAX_ANSWER_LENGTH, MAX_RECORDING_SECONDS, summarizeUserAgent } from '../services/testRecording/format';
import { TestRecorder, type RecorderSnapshot } from '../services/testRecording/recorder';
import { eraseLastRecording, loadLastRecording, saveLastRecording } from '../services/testRecording/storage';
import { version as APP_VERSION } from '../../package.json';

export interface TestRecorderPanelProps {
  isOpen: boolean;
  onClose: () => void;
}

const fieldClass = 'w-full rounded-xl border border-ink-700 bg-ink-850 px-3 py-2 text-sm text-ink-100 placeholder:text-ink-400 focus:border-amp-400 focus:outline-none';
const primaryClass = 'min-h-11 cursor-pointer rounded-xl bg-amp-500 px-4 text-sm font-bold text-ink-950 hover:bg-amp-400 disabled:cursor-not-allowed disabled:opacity-50';
const secondaryClass = 'min-h-11 cursor-pointer rounded-xl border border-ink-700 px-4 text-sm font-semibold text-ink-200 hover:border-ink-500 disabled:cursor-not-allowed disabled:opacity-50';

const GUITARS = ['Guitarra', 'Violão com captador', 'Baixo', 'Outro'];
const PICKUPS = ['Captador simples (single coil)', 'Humbucker', 'Piezo (violão)', 'Não sei'];
const INPUTS = ['Interface de áudio USB', 'Cabo direto no computador', 'Microfone na frente do amplificador', 'Outro'];

const formatClock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const formatSize = (bytes: number): string => `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;

const AUTO_STOP_COPY: Record<string, string> = {
  run: 'A gravação parou sozinha no fim do exercício.',
  manual: 'Você parou a gravação antes do fim: ela tem só o som, sem a lista de notas.',
  limit: 'A gravação chegou ao limite de 5 minutos e parou.'
};

// Feeds the recorder with what the detector reads. It only exists while recording, so the panel does not re-render at
// every analysis the rest of the time.
const PitchFeeder: React.FC<{ recorder: TestRecorder; duo: boolean }> = ({ recorder, duo }) => {
  const first = useLatestPitch(0);
  const second = useLatestPitch(1);
  useEffect(() => {
    if (first) recorder.addPitch(0, { midi: first.midiNote, hz: first.frequency, clarity: first.clarity, volume: first.volume, attack: first.attackId, change: first.changeId, held: first.heldFrames });
  }, [first, recorder]);
  useEffect(() => {
    if (duo && second) recorder.addPitch(1, { midi: second.midiNote, hz: second.frequency, clarity: second.clarity, volume: second.volume, attack: second.attackId, change: second.changeId, held: second.heldFrames });
  }, [second, duo, recorder]);
  return null;
};

const Select: React.FC<{ label: string; value: string; options: string[]; onChange: (value: string) => void }> = ({ label, value, options, onChange }) => (
  <label className="flex flex-col gap-1 text-sm font-semibold">
    {label}
    <select value={value} onChange={(event) => onChange(event.target.value)} className={fieldClass}>
      {options.map((option) => <option key={option} value={option}>{option}</option>)}
    </select>
  </label>
);

// What the recorder reads when it starts, kept outside React so its callbacks never see a stale render
const live: { session: { audioEngine: AudioEngine; channelMode: InputChannelMode; audioOptions: AudioOptions; activeInput: ActiveAudioInput | null } | null; displayHz: number | null } = { session: null, displayHz: null };

export const TestRecorderPanel: React.FC<TestRecorderPanelProps> = ({ isOpen, onClose }) => {
  const { audioEngine, isAudioRunning, startAudio, channelMode, audioOptions, activeInput } = useAudioSession();
  useEffect(() => { live.session = { audioEngine, channelMode, audioOptions, activeInput }; }, [audioEngine, channelMode, audioOptions, activeInput]);

  const [recorder] = useState(() => new TestRecorder({
    appVersion: APP_VERSION,
    audioTime: () => {
      const context = live.session!.audioEngine.getAmp()?.inputNode.context;
      return context ? context.currentTime : 0;
    },
    startCapture: async () => {
      const { audioEngine: engine, channelMode: mode, audioOptions: options } = live.session!;
      const context = engine.getAmp()?.inputNode.context;
      if (!(context instanceof AudioContext) || !engine.getIsRunning()) throw new Error('Conecte a guitarra antes de gravar.');
      return startCapture({ context, deviceId: engine.getSelectedDeviceId(), channelMode: mode, inputGainDb: options.inputGainDb });
    },
    environment: () => {
      const info = live.session!.audioEngine.getEngineInfo();
      return {
        userAgent: navigator.userAgent,
        displayHz: live.displayHz,
        baseLatencyMs: info ? Math.round(info.engineLatencyMs * 10) / 10 : null,
        outputLatencyMs: info ? Math.round(info.outputLatencyMs * 10) / 10 : null,
        cadenceHz: ANALYSIS_HZ
      };
    },
    save: saveLastRecording,
    erase: eraseLastRecording
  }));
  const snapshot: RecorderSnapshot = useSyncExternalStore(recorder.subscribe, recorder.getSnapshot, recorder.getSnapshot);

  const [guitar, setGuitar] = useState(GUITARS[0]);
  const [pickup, setPickup] = useState(PICKUPS[3]);
  const [input, setInput] = useState(INPUTS[0]);
  const [browser, setBrowser] = useState(() => {
    const { browser: name, platform } = summarizeUserAgent(navigator.userAgent);
    return `${name} em ${platform}`;
  });
  const [notes, setNotes] = useState('');
  const [exportError, setExportError] = useState<string | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const downloadRef = useRef<HTMLAnchorElement>(null);
  const urlRef = useRef<string | null>(null);

  // A recording kept from an earlier visit comes back, to be exported or discarded
  useEffect(() => {
    let cancelled = false;
    void loadLastRecording().then((stored) => {
      if (!cancelled && stored && recorder.getSnapshot().status === 'idle') recorder.restore(stored);
    }).catch(() => undefined);
    void measureDisplayHz().then((hz) => { live.displayHz = hz; });
    return () => { cancelled = true; };
  }, [recorder]);

  // The seconds on screen come from the samples that arrived; this only asks for a new reading once a second
  useEffect(() => {
    if (snapshot.status !== 'recording') return;
    const timer = setInterval(() => recorder.tick(), 500);
    return () => clearInterval(timer);
  }, [snapshot.status, recorder]);

  useEffect(() => () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
  }, []);

  const isRecording = snapshot.status === 'recording' || snapshot.status === 'starting';

  const handleStart = () => {
    const input_ = live.session?.activeInput ?? null;
    void recorder.start({
      answers: { guitar, pickup, input, browser, notes },
      device: {
        kind: classifyInput(input_?.label),
        channelCount: input_?.channelCount ?? null,
        reportedSampleRate: input_?.sampleRate ?? null,
        reportedLatencyMs: input_?.latencyMs != null ? Math.round(input_.latencyMs * 10) / 10 : null
      },
      options: Object.fromEntries(Object.entries(live.session?.audioOptions ?? {}).filter((entry): entry is [string, string | number | boolean] => ['string', 'number', 'boolean'].includes(typeof entry[1])))
    }).then(() => {
      if (recorder.getSnapshot().status === 'recording') onClose();
    });
  };

  const handleExport = () => {
    const link = downloadRef.current;
    const built = recorder.buildExport();
    if (!link || !built) { setExportError('Não há gravação para exportar.'); return; }
    setExportError(null);
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = URL.createObjectURL(new Blob([built.bytes as BlobPart], { type: 'application/zip' }));
    link.href = urlRef.current;
    link.download = built.fileName;
    link.click();
    recorder.markExported();
  };

  const handleDiscard = () => {
    recorder.discard();
    setConfirmDiscard(false);
  };

  return (
    <>
      {snapshot.status === 'recording' && <PitchFeeder recorder={recorder} duo={channelMode === 'duo'} />}
      <a ref={downloadRef} className="hidden" aria-hidden="true" tabIndex={-1} />
      {isOpen && (
        <ModalFrame titleId="TestRecorderPanel-title" onClose={onClose} className="max-w-xl overflow-y-auto">
          <div className="flex items-start justify-between gap-3">
            <h2 id="TestRecorderPanel-title" className="font-display text-xl font-bold">Gravar um teste</h2>
            <button type="button" onClick={onClose} aria-label="Fechar" className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg text-ink-300 hover:text-ink-100"><X size={20} /></button>
          </div>

          <p className="mt-3 rounded-xl border border-signal-400/40 bg-signal-400/10 p-3 text-sm font-semibold leading-6 text-ink-100">
            A gravação fica só neste aparelho. Nada é enviado. Você escolhe exportar e enviar o arquivo.
          </p>
          <p className="mt-3 text-sm leading-6 text-ink-300">
            Grava o som da guitarra (antes do amplificador) e o que o jogo entendeu de cada nota, para a detecção ser melhorada com dados de verdade. Dura até {MAX_RECORDING_SECONDS / 60} minutos. O arquivo não leva seu nome nem o nome do seu aparelho de áudio. Tudo o que você tocar, e qualquer som de fundo, vai junto: confira o WAV antes de enviar.
          </p>

          {snapshot.status === 'recording' || snapshot.status === 'starting' ? (
            <div role="status" className="mt-4 rounded-2xl border border-ink-700 bg-ink-950 p-4">
              <p className="flex items-center gap-2 font-display text-lg font-bold"><Circle size={14} className="fill-miss text-miss" aria-hidden="true" />
                {snapshot.status === 'starting' ? 'Preparando…' : `Gravando ${formatClock(snapshot.seconds)} de ${formatClock(MAX_RECORDING_SECONDS)}`}
              </p>
              <p className="mt-2 text-sm leading-6 text-ink-300">Feche esta janela, escolha um exercício e toque até o fim. A gravação para sozinha quando o exercício acaba.</p>
              <div className="mt-4 flex flex-wrap justify-end gap-2">
                <button type="button" onClick={() => recorder.discard()} className={secondaryClass}>Descartar</button>
                <button type="button" onClick={() => recorder.stop()} className={primaryClass}><Square size={14} className="mr-1 inline" aria-hidden="true" />Parar agora</button>
              </div>
            </div>
          ) : snapshot.status === 'finished' && snapshot.summary ? (
            <div className="mt-4 rounded-2xl border border-ink-700 bg-ink-950 p-4">
              <h3 className="font-display text-lg font-bold">Gravação pronta</h3>
              {snapshot.finishedBy && <p className="mt-1 text-sm text-ink-300">{AUTO_STOP_COPY[snapshot.finishedBy]}</p>}
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                <dt className="text-ink-300">Duração</dt><dd className="font-mono">{formatClock(snapshot.summary.durationSec)}</dd>
                <dt className="text-ink-300">Notas da música</dt><dd className="font-mono">{snapshot.summary.notes}</dd>
                <dt className="text-ink-300">Perfeito / Bom / Errou</dt><dd className="font-mono">{snapshot.summary.perfect} / {snapshot.summary.good} / {snapshot.summary.miss}</dd>
                <dt className="text-ink-300">Tamanho</dt><dd className="font-mono">{formatSize(snapshot.summary.sizeBytes)}</dd>
              </dl>
              {!snapshot.summary.complete && <p className="mt-2 text-xs text-near">O navegador perdeu um pedaço do som; o arquivo avisa isso.</p>}
              {snapshot.summary.notes === 0 && <p className="mt-2 text-xs text-near">Sem lista de notas: só vale para estudar o som. Para um teste completo, toque um exercício até o fim.</p>}
              {exportError && <p role="alert" className="mt-2 text-sm text-miss">{exportError}</p>}
              <p className="mt-3 text-xs leading-5 text-ink-300">O .zip tem o som (gravacao.wav), os dados do teste (teste.json) e um LEIAME.txt. Abra o WAV para conferir. Depois de exportar, você escolhe como enviar.</p>
              {confirmDiscard ? (
                <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                  <p className="mr-auto text-sm font-semibold">Apagar esta gravação do aparelho?</p>
                  <button type="button" onClick={() => setConfirmDiscard(false)} className={secondaryClass}>Manter</button>
                  <button type="button" onClick={handleDiscard} className={primaryClass}>Apagar</button>
                </div>
              ) : (
                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  <button type="button" onClick={() => setConfirmDiscard(true)} className={secondaryClass}><Trash2 size={14} className="mr-1 inline" aria-hidden="true" />Descartar</button>
                  <button type="button" onClick={handleExport} className={primaryClass}><Download size={14} className="mr-1 inline" aria-hidden="true" />Exportar .zip</button>
                </div>
              )}
            </div>
          ) : (
            <form className="mt-4 flex flex-col gap-3" onSubmit={(event) => { event.preventDefault(); handleStart(); }}>
              <Select label="O que você toca?" value={guitar} options={GUITARS} onChange={setGuitar} />
              <Select label="Captador" value={pickup} options={PICKUPS} onChange={setPickup} />
              <Select label="Como a guitarra chega no computador?" value={input} options={INPUTS} onChange={setInput} />
              <label className="flex flex-col gap-1 text-sm font-semibold">
                Navegador e sistema
                <input type="text" value={browser} maxLength={MAX_ANSWER_LENGTH} onChange={(event) => setBrowser(event.target.value)} className={fieldClass} />
              </label>
              <label className="flex flex-col gap-1 text-sm font-semibold">
                Observações (o que você vai tocar, o que reparou)
                <textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={3} maxLength={MAX_ANSWER_LENGTH}
                  placeholder="Ex.: toquei a escada de Lá menor; as notas graves falharam."
                  className={`${fieldClass} resize-y font-normal`} />
                <span className="self-end font-mono text-xs font-normal text-ink-300">{notes.length}/{MAX_ANSWER_LENGTH}</span>
              </label>
              <p className="text-xs leading-5 text-ink-300">Não escreva nome, e-mail ou outros dados pessoais.</p>

              {snapshot.status === 'error' && snapshot.message && <p role="alert" className="text-sm text-miss">{snapshot.message}</p>}
              {!isAudioRunning && (
                <p className="text-sm text-near">
                  A guitarra não está conectada.{' '}
                  <button type="button" onClick={() => void startAudio()} className="min-h-11 cursor-pointer font-semibold text-signal-300 underline underline-offset-2">Conectar guitarra</button>
                </p>
              )}

              <div className="flex justify-end gap-2">
                <button type="button" onClick={onClose} className={secondaryClass}>Cancelar</button>
                <button type="submit" disabled={!isAudioRunning || isRecording} className={primaryClass}>
                  <Circle size={14} className="mr-1 inline fill-current" aria-hidden="true" />Começar a gravar
                </button>
              </div>
            </form>
          )}
        </ModalFrame>
      )}
    </>
  );
};
