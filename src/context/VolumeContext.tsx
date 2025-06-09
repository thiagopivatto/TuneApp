import { createContext, useContext, useState, useEffect, ReactNode } from 'react';

interface VolumeContextType {
  volume: number;
  isMuted: boolean;
  setVolume: (volume: number) => void;
  setIsMuted: (isMuted: boolean) => void;
}

const VolumeContext = createContext<VolumeContextType | undefined>(undefined);

export function VolumeProvider({ children }: { children: ReactNode }) {
  const [volume, setVolume] = useState(() => {
    const savedVolume = localStorage.getItem('volume');
    return savedVolume ? parseInt(savedVolume) : 50;
  });
  
  const [isMuted, setIsMuted] = useState(() => {
    const savedMuted = localStorage.getItem('isMuted');
    return savedMuted ? savedMuted === 'true' : false;
  });

  useEffect(() => {
    localStorage.setItem('volume', volume.toString());
    localStorage.setItem('isMuted', isMuted.toString());

    // Update all audio elements' volume
    const audioElements = document.getElementsByTagName('audio');
    for (let i = 0; i < audioElements.length; i++) {
      audioElements[i].volume = isMuted ? 0 : volume / 100;
    }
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