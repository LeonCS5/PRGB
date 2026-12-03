import React, { useMemo, useState } from 'react';
import { PickBadge, StringWaves } from './poster';
import { ArrowRight, X } from 'lucide-react';
import { ModalFrame } from './ModalFrame';
import { clampStep, tourSteps, type TourActionId, type TourOptions } from './tourSteps';

export interface WelcomeTourProps extends TourOptions {
  isOpen: boolean;
  selfOpened: boolean; // opened with no click behind it (the first visit): it cannot own a history entry
  onClose: () => void;
  onAction: (id: TourActionId) => void; // runs a landing action; the caller closes the guide
}

const secondary = 'min-h-11 min-w-11 cursor-pointer rounded-xl border border-ink-700 px-4 text-sm font-semibold text-ink-200 hover:border-ink-500 disabled:cursor-not-allowed disabled:opacity-50';
const primary = 'min-h-11 cursor-pointer rounded-xl bg-amp-400 px-4 text-sm font-bold text-ink-950 transition hover:bg-amp-300';

const Tour: React.FC<Omit<WelcomeTourProps, 'isOpen'>> = ({ rankingOn, acervoOn, selfOpened, onClose, onAction }) => {
  const steps = useMemo(() => tourSteps({ rankingOn, acervoOn }), [rankingOn, acervoOn]);
  const [index, setIndex] = useState(0);
  const current = clampStep(index, steps.length);
  const step = steps[current];
  const action = step.action;
  const isLast = current === steps.length - 1;

  return (
    <ModalFrame titleId="WelcomeTour-title" onClose={onClose} selfOpened={selfOpened} className="max-w-lg overflow-y-auto">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="WelcomeTour-title" className="eyebrow text-amp-300">GUIA DO PRGB</h2>
          <p className="mt-1 text-xs text-ink-300">Passo {current + 1} de {steps.length}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Fechar o guia" className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg text-ink-300 hover:text-ink-100"><X size={20} aria-hidden="true" /></button>
      </div>
      <div role="progressbar" aria-label="Progresso do guia" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={current + 1} className="mt-2 h-1 overflow-hidden rounded-full bg-ink-700">
        <div className="h-full bg-amp-400 transition-[width] motion-reduce:transition-none" style={{ width: `${((current + 1) / steps.length) * 100}%` }} />
      </div>

      <div aria-hidden="true" className="relative mt-4 flex h-24 items-center overflow-hidden rounded-lg border border-ink-700 bg-ink-950 short:hidden">
        <StringWaves className="absolute inset-0 h-full w-full" />
        <PickBadge filled className="relative ml-4 size-16 text-amp-400">{current + 1}</PickBadge>
      </div>

      <div aria-live="polite" className="mt-4">
        <h3 className="title-poster text-3xl">{step.title}</h3>
        <p className="mt-2 text-sm leading-6 text-ink-200">{step.text}</p>
      </div>

      {action && (
        <button type="button" onClick={() => onAction(action.id)}
          className="mt-4 flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-amp-500/40 px-4 text-sm font-semibold text-amp-300 hover:bg-amp-500/10">
          {action.label} <ArrowRight size={16} aria-hidden="true" />
        </button>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        {isLast ? <span /> : <button type="button" onClick={onClose} className={`${secondary} border-transparent text-ink-300`}>Pular</button>}
        <div className="flex gap-2">
          <button type="button" onClick={() => setIndex(current - 1)} disabled={current === 0} className={secondary}>Anterior</button>
          {isLast
            ? <button type="button" onClick={onClose} className={primary}>Concluir</button>
            : <button type="button" onClick={() => setIndex(current + 1)} className={primary}>Próximo</button>}
        </div>
      </div>
    </ModalFrame>
  );
};

// The guide only exists while open, so every opening starts at the first step
export const WelcomeTour: React.FC<WelcomeTourProps> = ({ isOpen, ...tour }) =>
  isOpen ? <Tour {...tour} /> : null;
