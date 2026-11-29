import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { Circle, Download } from 'lucide-react';
import { useModals } from '../context/ModalsContext';
import { getRecordingFlag, requestRecordingStop, subscribeRecordingFlag } from '../services/testRecording/runTap';

const formatClock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

// Small and always mounted: the heavy part of the recorder only loads when the panel is opened. This shows that a
// recording is going (so nobody records by accident) and reminds that a finished one is waiting to be exported.
export const TestRecorderBadge: React.FC = () => {
  const flag = useSyncExternalStore(subscribeRecordingFlag, getRecordingFlag, getRecordingFlag);
  const { setTestRecorderOpen } = useModals();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!flag.recording) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [flag.recording]);

  if (!flag.recording && !flag.ready) return null;
  const className = 'fixed bottom-20 left-3 z-40 flex items-center gap-2 rounded-full border border-ink-600 bg-ink-900/95 py-1 pl-3 pr-1 text-sm text-ink-100 shadow-panel lg:bottom-4';

  if (flag.recording) {
    const seconds = Math.max(0, (now - flag.startedAtMs) / 1000);
    return (
      <div role="status" aria-label="Gravando um teste" className={className}>
        <Circle size={12} className="shrink-0 fill-miss text-miss" aria-hidden="true" />
        <span className="font-mono">Gravando {formatClock(seconds)}</span>
        <button type="button" onClick={requestRecordingStop}
          className="min-h-11 cursor-pointer rounded-full px-3 font-semibold text-ink-100 hover:bg-ink-800">Parar</button>
      </div>
    );
  }
  return (
    <div role="status" className={className}>
      <Download size={14} className="shrink-0 text-signal-300" aria-hidden="true" />
      <span>Gravação pronta</span>
      <button type="button" onClick={() => setTestRecorderOpen(true)}
        className="min-h-11 cursor-pointer rounded-full px-3 font-semibold text-signal-300 hover:bg-ink-800">Exportar</button>
    </div>
  );
};
