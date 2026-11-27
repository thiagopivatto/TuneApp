/** Formata milissegundos como `SS.mmm` (ex.: 3482 -> "03.482"). */
export function formatMs(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const seconds = Math.floor(safe / 1000);
  const millis = safe % 1000;
  return `${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

/** Versao curta sem zero a esquerda (ex.: 3482 -> "3.482"). */
export function formatMsShort(ms: number): string {
  return (Math.max(0, ms) / 1000).toFixed(3);
}
