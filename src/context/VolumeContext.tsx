import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { audioEngine } from '../audio/audioEngine';

interface VolumeContextType {
  volume: number;
  isMuted: boolean;
  setVolume: (volume: number) => void;
  setIsMuted: (isMuted: boolean) => void;
}

const VolumeContext = createContext<VolumeContextType | undefined>(undefined);

export function VolumeProvider({ children }: { children: ReactNode }) {
  const [volume, setVolume] = useState(() => {
    const saved = localStorage.getItem('volume');
    const parsed = saved ? parseInt(saved, 10) : 100;
    return Number.isFinite(parsed) && parsed >= 0 && parsed <= 100 ? parsed : 100;
  });

  const [isMuted, setIsMuted] = useState(() => {
    return localStorage.getItem('isMuted') === 'true';
  });

  useEffect(() => {
    localStorage.setItem('volume', volume.toString());
    localStorage.setItem('isMuted', isMuted.toString());
    audioEngine.setVolume(volume, isMuted);
  }, [volume, isMuted]);

  return (
    <VolumeContext.Provider value={{ volume, isMuted, setVolume, setIsMuted }}>
      {children}
    </VolumeContext.Provider>
  );
}

export function useVolume() {
  const context = useContext(VolumeContext);
  if (context === undefined) {
    throw new Error('useVolume must be used within a VolumeProvider');
  }
  return context;
}
