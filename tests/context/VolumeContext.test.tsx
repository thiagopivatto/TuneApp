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

describe('VolumeProvider - valores iniciais', () => {
  it('usa volume 100 e sem mudo quando nada foi salvo', () => {
    const { result } = setup();
    expect(result.current.volume).toBe(100);
    expect(result.current.isMuted).toBe(false);
  });

  it('le volume e mudo do localStorage', () => {
    localStorage.setItem('volume', '35');
    localStorage.setItem('isMuted', 'true');
    const { result } = setup();
    expect(result.current.volume).toBe(35);
    expect(result.current.isMuted).toBe(true);
  });

  it.each([
    ['0', 0],
    ['100', 100],
  ])('aceita os limites do intervalo (%s)', (saved, expected) => {
    localStorage.setItem('volume', saved);
    expect(setup().result.current.volume).toBe(expected);
  });

  it.each(['-1', '101', 'abc', '', 'NaN'])('valor salvo invalido "%s" volta ao padrao 100', (saved) => {
    localStorage.setItem('volume', saved);
    expect(setup().result.current.volume).toBe(100);
  });

  it('interpreta apenas a parte inteira do valor salvo', () => {
    localStorage.setItem('volume', '42.9');
    expect(setup().result.current.volume).toBe(42);
  });

  it('isMuted so e verdadeiro para a string "true"', () => {
    localStorage.setItem('isMuted', 'false');
    expect(setup().result.current.isMuted).toBe(false);
    localStorage.setItem('isMuted', '1');
    expect(setup().result.current.isMuted).toBe(false);
  });
});

describe('VolumeProvider - persistencia e motor de audio', () => {
  it('persiste os valores iniciais e sincroniza o audioEngine na montagem', () => {
    setup();
    expect(localStorage.getItem('volume')).toBe('100');
    expect(localStorage.getItem('isMuted')).toBe('false');
    expect(setVolumeMock).toHaveBeenCalledWith(100, false);
  });

  it('setVolume atualiza estado, localStorage e audioEngine', () => {
    const { result } = setup();
    act(() => result.current.setVolume(25));
    expect(result.current.volume).toBe(25);
    expect(localStorage.getItem('volume')).toBe('25');
    expect(setVolumeMock).toHaveBeenLastCalledWith(25, false);
  });

  it('setIsMuted alterna o mudo e informa o audioEngine', () => {
    const { result } = setup();
    act(() => result.current.setIsMuted(true));
    expect(result.current.isMuted).toBe(true);
    expect(localStorage.getItem('isMuted')).toBe('true');
    expect(setVolumeMock).toHaveBeenLastCalledWith(100, true);

    act(() => result.current.setIsMuted(false));
    expect(result.current.isMuted).toBe(false);
    expect(localStorage.getItem('isMuted')).toBe('false');
    expect(setVolumeMock).toHaveBeenLastCalledWith(100, false);
  });

  it('mudar o volume mantem o estado de mudo', () => {
    const { result } = setup();
    act(() => result.current.setIsMuted(true));
    act(() => result.current.setVolume(10));
    expect(setVolumeMock).toHaveBeenLastCalledWith(10, true);
    expect(result.current.isMuted).toBe(true);
  });

  it('um novo provider recupera os valores persistidos', () => {
    const first = setup();
    act(() => {
      first.result.current.setVolume(15);
      first.result.current.setIsMuted(true);
    });
    first.unmount();

    const second = setup();
    expect(second.result.current.volume).toBe(15);
    expect(second.result.current.isMuted).toBe(true);
  });
});

describe('useVolume fora do provider', () => {
  it('lanca erro explicativo', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderHook(() => useVolume())).toThrow('useVolume must be used within a VolumeProvider');
    spy.mockRestore();
  });
});
