import { createContext, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
import { audioEngine } from '../audio/audioEngine';
import { setUiSoundGain } from '../utils/uiSound';

interface VolumeContextType {
  volume: number;
  isMuted: boolean;
  setVolume: (volume: number) => void;
  setIsMuted: (isMuted: boolean) => void;
}

const VolumeContext = createContext<VolumeContextType | undefined>(undefined);

function clamp(volume: number): number {
  if (!Number.isFinite(volume)) return 100;
  return Math.min(100, Math.max(0, Math.round(volume)));
}

/**
 * A partida começa no ganho cheio e não reescreve o volume já salvo.
 * O controle das configurações grava e aplica só quando a pessoa move.
 */
export function VolumeProvider({ children }: { children: ReactNode }) {
  const [volume, setVolumeState] = useState(100);
  const [isMuted, setMutedState] = useState(false);

  useEffect(() => {
    audioEngine.setVolume(volume, isMuted);
    setUiSoundGain(volume, isMuted);
  }, [volume, isMuted]);

  const setVolume = (next: number) => {
    const value = clamp(next);
    localStorage.setItem('volume', String(value));
    setVolumeState(value);
  };

  const setIsMuted = (muted: boolean) => {
    localStorage.setItem('isMuted', String(muted));
    setMutedState(muted);
  };

  const value = useMemo<VolumeContextType>(
    () => ({ volume, isMuted, setVolume, setIsMuted }),
    [volume, isMuted]
  );

  return <VolumeContext.Provider value={value}>{children}</VolumeContext.Provider>;
}

export function useVolume() {
  const context = useContext(VolumeContext);
  if (context === undefined) {
    throw new Error('useVolume must be used within a VolumeProvider');
  }
  return context;
}
