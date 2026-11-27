// Helpers do grupo g8: render com os providers reais de idioma e volume.
import type { ReactElement, ReactNode } from 'react';
import { render, type RenderResult } from '@testing-library/react';
import { LanguageProvider } from '../../src/context/LanguageContext';
import { VolumeProvider } from '../../src/context/VolumeContext';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <LanguageProvider>
      <VolumeProvider>{children}</VolumeProvider>
    </LanguageProvider>
  );
}

/** Renderiza com LanguageProvider + VolumeProvider reais (idioma inicial: o salvo em localStorage, padrao pt no jsdom). */
export function renderWithProviders(ui: ReactElement): RenderResult {
  // Idioma deterministico (ingles) quando o teste nao escolheu um.
  if (!localStorage.getItem('language')) localStorage.setItem('language', 'en');
  return render(ui, { wrapper: Providers });
}

/** Fila de callbacks de requestAnimationFrame controlavel manualmente. */
export function createRafQueue() {
  let nextId = 1;
  const callbacks = new Map<number, FrameRequestCallback>();
  const request = vi.fn((cb: FrameRequestCallback) => {
    const id = nextId++;
    callbacks.set(id, cb);
    return id;
  });
  const cancel = vi.fn((id: number) => {
    callbacks.delete(id);
  });
  return {
    request,
    cancel,
    /** Quantidade de frames pendentes. */
    get pending() {
      return callbacks.size;
    },
    /** Executa os frames pendentes (os agendados durante a execucao ficam para o proximo `step`). */
    step(now = 0) {
      const current = [...callbacks.entries()];
      callbacks.clear();
      current.forEach(([, cb]) => cb(now));
    },
    install() {
      vi.stubGlobal('requestAnimationFrame', request);
      vi.stubGlobal('cancelAnimationFrame', cancel);
    },
  };
}

/** Contexto 2D de gravacao: registra chamadas de metodos e propriedades atribuidas. */
export function createRecordingContext() {
  const calls: { name: string; args: unknown[] }[] = [];
  const props: Record<string, unknown> = {};
  const gradient = { addColorStop: vi.fn() };
  const ctx = new Proxy(props, {
    get(target, prop: string) {
      if (prop in target) return target[prop];
      if (prop === 'createLinearGradient') {
        return (...args: unknown[]) => {
          calls.push({ name: prop, args });
          return gradient;
        };
      }
      return (...args: unknown[]) => {
        calls.push({ name: prop, args });
      };
    },
    set(target, prop: string, value) {
      target[prop] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return {
    ctx,
    calls,
    gradient,
    count: (name: string) => calls.filter((c) => c.name === name).length,
  };
}
