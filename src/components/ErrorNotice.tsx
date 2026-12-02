import React from 'react';
import { AlertCircle, X } from 'lucide-react';

export interface ErrorNoticeProps {
  message: string;
  onDismiss: () => void;
  actionLabel?: string;
  onAction?: () => void;
  actionDisabled?: boolean;
}

export const ErrorNotice: React.FC<ErrorNoticeProps> = ({
  message, onDismiss, actionLabel, onAction, actionDisabled
}) => (
  <div className="flex gap-3 rounded-2xl border border-miss/40 bg-ink-900 p-4 text-left text-sm text-ink-100 shadow-panel">
    <AlertCircle size={20} aria-hidden="true" className="shrink-0 text-miss" />
    <div className="min-w-0 flex-1">
      <p role="alert" aria-atomic="true">{message}</p>
      {onAction && actionLabel && (
        <button type="button" onClick={onAction} disabled={actionDisabled}
          className="mt-3 min-h-11 rounded-xl border border-ink-600 px-4 text-sm font-bold text-ink-100 transition hover:border-ink-400 hover:bg-ink-800 focus-visible:outline-2 focus-visible:outline-signal-400 disabled:opacity-50 cursor-pointer">
          {actionLabel}
        </button>
      )}
    </div>
    <button type="button" onClick={onDismiss} aria-label="Dispensar aviso"
      className="flex size-11 shrink-0 items-center justify-center self-start text-ink-300 rounded-xl hover:bg-ink-800 focus-visible:outline-2 focus-visible:outline-signal-400 cursor-pointer">
      <X size={18} aria-hidden="true" />
    </button>
  </div>
);
