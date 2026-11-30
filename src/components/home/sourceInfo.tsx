import { createContext, useContext, type ReactNode } from 'react';
import type { GameMode, Source } from '../../types/game';
import SourceDetails from './SourceDetails';

const SourceInfoContext = createContext<(source: Source) => void>(() => undefined);

export function useSourceInfo(): (source: Source) => void {
  return useContext(SourceInfoContext);
}

/** Abre o popup de faixas a partir de qualquer resultado dentro da escolha. */
export function SourceInfoProvider({
  mode,
  source,
  onOpen,
  onClose,
  children,
}: {
  mode: GameMode;
  source: Source | null;
  onOpen: (source: Source) => void;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <SourceInfoContext.Provider value={onOpen}>
      {children}
      {source && <SourceDetails source={source} mode={mode} onClose={onClose} />}
    </SourceInfoContext.Provider>
  );
}
