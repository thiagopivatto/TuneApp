/** Forca o modo leve nos testes. `null` volta a detectar o aparelho. */
let override: boolean | null = null;

export function setLiteOverride(value: boolean | null): void {
  override = value;
}

type NetworkInfo = { saveData?: boolean; effectiveType?: string };

/** Aparelho fraco, economia de dados ou pedido de menos movimento. */
export function isLiteDevice(): boolean {
  if (override !== null) return override;
  if (typeof navigator === 'undefined') return false;
  const motion =
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
  const connection = (navigator as Navigator & { connection?: NetworkInfo }).connection;
  const cores = navigator.hardwareConcurrency;
  const fewCores = typeof cores === 'number' && cores > 0 && cores <= 4;
  const slowNet = connection?.effectiveType === '2g' || connection?.effectiveType === 'slow-2g';
  return motion || Boolean(connection?.saveData) || fewCores || slowNet;
}

/** No aparelho leve só a próxima faixa. Nos demais, a lista inteira. */
export function tracksToWarm(urls: Array<string | undefined>): string[] {
  const list = urls.filter((url): url is string => Boolean(url));
  return isLiteDevice() ? list.slice(0, 1) : list;
}
