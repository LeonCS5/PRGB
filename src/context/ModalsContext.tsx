import { isAcervoEnabled } from '../services/acervoFlag';
import React, { useCallback, createContext, useContext, useMemo, useState } from 'react';

export interface ModalsValue {
  isSearchOpen: boolean;
  isSettingsOpen: boolean;
  isAmpRackOpen: boolean;
  isFeedbackOpen: boolean;
  isLatencyTestOpen: boolean;
  isTestRecorderOpen: boolean;
  setTestRecorderOpen: (open: boolean) => void;
  setSearchOpen: (open: boolean) => void;
  setSettingsOpen: (open: boolean) => void;
  setAmpRackOpen: (open: boolean) => void;
  setFeedbackOpen: (open: boolean) => void;
  setLatencyTestOpen: (open: boolean) => void;
}

const ModalsContext = createContext<ModalsValue | null>(null);

export const ModalsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isSearchOpen, setSearchState] = useState(false);
  const setSearchOpen = useCallback((open: boolean) => setSearchState(open && isAcervoEnabled()), []);
  const [isSettingsOpen, setSettingsOpen] = useState(false);
  const [isAmpRackOpen, setAmpRackOpen] = useState(false);
  const [isFeedbackOpen, setFeedbackOpen] = useState(false);
  const [isLatencyTestOpen, setLatencyTestOpen] = useState(false);
  const [isTestRecorderOpen, setTestRecorderOpen] = useState(false);

  const value = useMemo(
    () => ({ isSearchOpen, isSettingsOpen, isAmpRackOpen, isFeedbackOpen, isLatencyTestOpen, isTestRecorderOpen, setSearchOpen, setSettingsOpen, setAmpRackOpen, setFeedbackOpen, setLatencyTestOpen, setTestRecorderOpen }),
    [isSearchOpen, isSettingsOpen, isAmpRackOpen, isFeedbackOpen, isLatencyTestOpen, isTestRecorderOpen, setSearchOpen]
  );

  return <ModalsContext.Provider value={value}>{children}</ModalsContext.Provider>;
};

export const useModals = (): ModalsValue => {
  const ctx = useContext(ModalsContext);
  if (!ctx) throw new Error('useModals must be used within ModalsProvider');
  return ctx;
};
