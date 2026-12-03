import React, { useEffect, useEffectEvent, useRef } from 'react';
import { openModalLayer } from '../context/historyLayers';
import { useRestoreFocus } from './focusRestore';

export interface ModalFrameProps {
  titleId: string;
  onClose: () => void;
  className?: string;
  selfOpened?: boolean; // opens with no click behind it, so it can't own a history entry (see historyLayers.ts)
  children: React.ReactNode;
}

export const ModalFrame: React.FC<ModalFrameProps> = ({ titleId, onClose, className = '', selfOpened = false, children }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const requestClose = useEffectEvent(onClose);
  useRestoreFocus(); // the dialog is removed with the focus on it: give it back to what opened it
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    dialog?.focus();
    if (selfOpened && dialog) dialog.scrollTop = 0;
    const dropLayer = selfOpened ? null : openModalLayer(() => requestClose());
    return () => {
      dropLayer?.();
      dialog?.close();
    };
  }, [selfOpened]);

  return (
    <dialog ref={dialogRef} aria-labelledby={titleId} tabIndex={-1}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      className={`modal-paper paper fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] rounded-2xl border border-ink-700 bg-ink-900 p-5 text-ink-100 shadow-panel focus:outline-none! backdrop:bg-ink-950/85 backdrop:backdrop-blur-md sm:p-6 ${className}`}>
      {children}
    </dialog>
  );
};
