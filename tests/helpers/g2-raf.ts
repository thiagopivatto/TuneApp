// requestAnimationFrame / performance.now manuais para os testes de hooks do grupo g2.
import { act } from '@testing-library/react';
import { vi } from 'vitest';

export interface FakeRaf {
  /** Avanca o relogio em `ms` e executa os callbacks de frame pendentes (dentro de act). */
  advance(ms: number): void;
  /** Quantidade de frames agendados e ainda nao executados. */
  pending(): number;
  cancelSpy: ReturnType<typeof vi.fn>;
  requestSpy: ReturnType<typeof vi.fn>;
}

/** Instala rAF/cAF e `performance.now` controlados (restaurados por unstubAllGlobals/restoreAllMocks). */
export function installFakeRaf(): FakeRaf {
  let now = 1000;
  let nextId = 1;
  const callbacks = new Map<number, FrameRequestCallback>();

  const requestSpy = vi.fn((cb: FrameRequestCallback) => {
    const id = nextId++;
    callbacks.set(id, cb);
    return id;
  });
  const cancelSpy = vi.fn((id: number) => {
    callbacks.delete(id);
  });

  vi.stubGlobal('requestAnimationFrame', requestSpy);
  vi.stubGlobal('cancelAnimationFrame', cancelSpy);
  vi.spyOn(performance, 'now').mockImplementation(() => now);

  return {
    requestSpy,
    cancelSpy,
    pending: () => callbacks.size,
    advance(ms: number) {
      now += ms;
      const due = [...callbacks.entries()];
      callbacks.clear();
      act(() => {
        due.forEach(([, cb]) => cb(now));
      });
    },
  };
}
