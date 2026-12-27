import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { VolumeProvider, useVolume } from '../../src/context/VolumeContext';

const { setVolumeMock } = vi.hoisted(() => ({ setVolumeMock: vi.fn() }));
vi.mock('../../src/audio/audioEngine', () => ({ audioEngine: { setVolume: setVolumeMock } }));

function wrapper({ children }: { children: React.ReactNode }) {
  return <VolumeProvider>{children}</VolumeProvider>;
}

function setup() {
  return renderHook(() => useVolume(), { wrapper });
}

beforeEach(() => {
  setVolumeMock.mockClear();
});

describe('VolumeProvider - volume do sistema', () => {
  it('toca sempre no ganho cheio e sem mudo', () => {
    const { result } = setup();
    expect(result.current.volume).toBe(100);
    expect(result.current.isMuted).toBe(false);
    expect(setVolumeMock).toHaveBeenCalledWith(100, false);
  });

  it('nao le nem reescreve o volume e o mudo ja salvos', () => {
    localStorage.setItem('volume', '35');
    localStorage.setItem('isMuted', 'true');
    const { result } = setup();
    expect(result.current.volume).toBe(100);
    expect(result.current.isMuted).toBe(false);
    expect(localStorage.getItem('volume')).toBe('35');
    expect(localStorage.getItem('isMuted')).toBe('true');
    expect(setVolumeMock).toHaveBeenCalledWith(100, false);
  });

  it('setVolume e setIsMuted gravam e aplicam o ganho', () => {
    localStorage.setItem('volume', '70');
    const { result } = setup();
    expect(localStorage.getItem('volume')).toBe('70');
    act(() => {
      result.current.setVolume(25);
      result.current.setIsMuted(true);
    });
    expect(result.current.volume).toBe(25);
    expect(result.current.isMuted).toBe(true);
    expect(localStorage.getItem('volume')).toBe('25');
    expect(localStorage.getItem('isMuted')).toBe('true');
    expect(setVolumeMock).toHaveBeenLastCalledWith(25, true);
  });

  it('setVolume limita o ganho e trata valor invalido', () => {
    const { result } = setup();
    act(() => result.current.setVolume(Number.NaN));
    expect(result.current.volume).toBe(100);
    act(() => result.current.setVolume(140.4));
    expect(result.current.volume).toBe(100);
    act(() => result.current.setVolume(-8));
    expect(result.current.volume).toBe(0);
    act(() => result.current.setVolume(33.6));
    expect(result.current.volume).toBe(34);
  });
});

describe('useVolume fora do provider', () => {
  it('lanca erro explicativo', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderHook(() => useVolume())).toThrow('useVolume must be used within a VolumeProvider');
    spy.mockRestore();
  });
});
