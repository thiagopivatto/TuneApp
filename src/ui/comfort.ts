/** Preferências de conforto da folha. Não lê nem grava o volume. */

export const MOTION_KEY = 'tuneapp.reduceMotion';
export const TEXT_KEY = 'tuneapp.textSize';

export type TextSize = 'sm' | 'md' | 'lg';

const TEXT_PX: Record<Exclude<TextSize, 'md'>, string> = {
  sm: '14px',
  lg: '22px',
};

const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((listener) => listener());
}

export function subscribeComfort(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function readReduceMotion(): boolean {
  try {
    return localStorage.getItem(MOTION_KEY) === '1';
  } catch {
    return false;
  }
}

export function readTextSize(): TextSize {
  try {
    const raw = localStorage.getItem(TEXT_KEY);
    return raw === 'sm' || raw === 'lg' ? raw : 'md';
  } catch {
    return 'md';
  }
}

/** Aplica a classe de movimento e o tamanho. Normal devolve o clamp do CSS. */
export function applyComfort(): void {
  const root = document.documentElement;
  root.classList.toggle('reduce-motion', readReduceMotion());
  const size = readTextSize();
  root.style.fontSize = size === 'md' ? '' : TEXT_PX[size];
}

export function setReduceMotion(enabled: boolean): void {
  localStorage.setItem(MOTION_KEY, enabled ? '1' : '0');
  applyComfort();
  emit();
}

export function setTextSize(size: TextSize): void {
  localStorage.setItem(TEXT_KEY, size);
  applyComfort();
  emit();
}
