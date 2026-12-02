import React, { useEffect, useId, useRef } from 'react';
import { RotateCw, Smartphone } from 'lucide-react';

export interface RotateNoticeProps {
  /** 'block' covers the lane while the song waits; 'hint' is the small notice of an online duo. */
  kind: 'block' | 'hint';
  onDismiss: () => void;
}

const PhoneTurn: React.FC<{ size: number }> = ({ size }) => (
  <span aria-hidden="true" className="relative inline-flex shrink-0 text-amp-300">
    <Smartphone size={size} className="-rotate-90" />
    <RotateCw size={size / 2} className="absolute -right-2 -top-2" />
  </span>
);

// Over the lane only: the header and the footer stay, so the player can still leave or open the audio settings
const BlockingNotice: React.FC<{ onDismiss: () => void }> = ({ onDismiss }) => {
  const titleId = useId();
  const textId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  // The focus goes to the notice itself, not to its button: a stray Enter must not wave it away
  useEffect(() => {
    dialogRef.current?.focus();
  }, []);
  return (
    <div ref={dialogRef} role="dialog" aria-labelledby={titleId} aria-describedby={textId} tabIndex={-1}
      className="absolute inset-0 z-20 flex flex-col items-center overflow-y-auto bg-ink-950 px-6 py-4 text-center focus:outline-none">
      <div className="my-auto flex max-w-xs flex-col items-center gap-3">
        <PhoneTurn size={56} />
        <h2 id={titleId} className="font-display text-2xl font-bold text-ink-100">Gire o celular para tocar</h2>
        <div id={textId} className="space-y-2">
          <p className="text-sm leading-6 text-ink-200">Na horizontal as notas ficam separadas e fáceis de ler.</p>
          <p className="text-xs leading-5 text-ink-300">A música fica parada enquanto este aviso está aberto. Se a rotação estiver travada, use o botão abaixo.</p>
        </div>
        <button type="button" onClick={onDismiss} className="mt-1 min-h-11 cursor-pointer rounded-xl border border-ink-600 bg-ink-800 px-5 text-sm font-semibold text-ink-100 transition hover:border-ink-500">Tocar assim mesmo</button>
      </div>
    </div>
  );
};

const HintNotice: React.FC<{ onDismiss: () => void }> = ({ onDismiss }) => (
  <div className="absolute inset-x-2 top-2 z-20 flex items-center gap-3 rounded-2xl border border-amp-500/40 bg-ink-900/95 py-2 pl-3 pr-2 shadow-panel">
    <PhoneTurn size={24} />
    <p role="status" className="min-w-0 flex-1 text-xs leading-5 text-ink-200"><strong className="text-ink-100">Gire o celular para tocar.</strong> Na dupla a música não para.</p>
    <button type="button" onClick={onDismiss} aria-label="Dispensar o aviso de girar o celular" className="min-h-11 shrink-0 cursor-pointer rounded-xl border border-ink-700 bg-ink-800 px-3 text-xs font-semibold text-ink-200 transition hover:border-ink-500">Dispensar</button>
  </div>
);

export const RotateNotice: React.FC<RotateNoticeProps> = ({ kind, onDismiss }) =>
  (kind === 'block' ? <BlockingNotice onDismiss={onDismiss} /> : <HintNotice onDismiss={onDismiss} />);
