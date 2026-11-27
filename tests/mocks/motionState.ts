// Estado compartilhado do mock do framer-motion (permite alternar "reduced motion" nos testes).
export const motionState = { reducedMotion: false };

export function setReducedMotion(value: boolean): void {
  motionState.reducedMotion = value;
}
