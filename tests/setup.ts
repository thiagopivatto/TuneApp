// Setup global dos testes (jsdom). Mantem os testes hermeticos e deterministicos.
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { afterEach, beforeEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import { setReducedMotion } from './mocks/motionState';

// framer-motion sem animacoes reais.
vi.mock('framer-motion', async () => await import('./mocks/framer-motion'));

// Garante que React esteja disponivel globalmente para eventuais JSX classicos.
(globalThis as unknown as { React: typeof React }).React = React;

// ---------------------------------------------------------------------------
// APIs de navegador ausentes no jsdom
// ---------------------------------------------------------------------------

function defineWindowProp(name: string, value: unknown): void {
  Object.defineProperty(window, name, { configurable: true, writable: true, value });
  Object.defineProperty(globalThis, name, { configurable: true, writable: true, value });
}

defineWindowProp('matchMedia', (query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addListener: () => undefined,
  removeListener: () => undefined,
  addEventListener: () => undefined,
  removeEventListener: () => undefined,
  dispatchEvent: () => false,
}));

class ResizeObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
defineWindowProp('ResizeObserver', ResizeObserverStub);

class IntersectionObserverStub {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
  takeRecords(): unknown[] {
    return [];
  }
}
defineWindowProp('IntersectionObserver', IntersectionObserverStub);

window.scrollTo = (() => undefined) as typeof window.scrollTo;
Object.defineProperty(navigator, 'hardwareConcurrency', { configurable: true, get: () => 8 });
Element.prototype.scrollIntoView = () => undefined;

// <audio>/<video>: jsdom nao implementa reproducao.
HTMLMediaElement.prototype.play = function play() {
  return Promise.resolve();
};
HTMLMediaElement.prototype.pause = function pause() {};
HTMLMediaElement.prototype.load = function load() {};

// <canvas>: contexto 2D falso (qualquer metodo e no-op, propriedades livres).
function createFake2dContext(): CanvasRenderingContext2D {
  const store: Record<string, unknown> = {};
  return new Proxy(store, {
    get(target, prop: string) {
      if (prop in target) return target[prop];
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') {
        return () => ({ addColorStop: () => undefined });
      }
      if (prop === 'measureText') return () => ({ width: 0 });
      if (prop === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
      return () => undefined;
    },
    set(target, prop: string, value) {
      target[prop] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}
HTMLCanvasElement.prototype.getContext = function getContext() {
  return createFake2dContext();
} as unknown as HTMLCanvasElement['getContext'];

// ---------------------------------------------------------------------------
// Rede bloqueada por padrao: testes devem mockar fetch explicitamente.
// ---------------------------------------------------------------------------
const blockedFetch = (input: RequestInfo | URL): Promise<Response> => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  return Promise.reject(new Error(`Chamada de rede inesperada em teste: ${url}`));
};
defineWindowProp('fetch', blockedFetch);

// ---------------------------------------------------------------------------
// Isolamento entre testes
// ---------------------------------------------------------------------------
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  setReducedMotion(false);
  window.history.replaceState({}, '', '/');
  document.documentElement.lang = 'pt';
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
