/** Medidas do grafico de linha (viewBox do SVG). */
export const TREND_W = 300;
export const TREND_H = 120;
export const TREND_PAD = 14;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Altura (0..100) de uma barra: zero fica em 0 e qualquer valor positivo tem pelo menos 8%. */
export function barHeightPercent(value: number, max: number): number {
  if (value <= 0 || max <= 0) return 0;
  return Math.min(100, Math.max(8, Math.round((value / max) * 100)));
}

/** Limita um percentual ao intervalo 0..100 (arredondado). */
export function clampPercent(n: number): number {
  return Math.min(100, Math.max(0, Math.round(n)));
}

/**
 * Posicao (x, y) de cada pontuacao no SVG. O eixo vai de 0 ate a maior pontuacao;
 * com 1 ponto so ele fica centralizado.
 */
export function buildTrendPoints(scores: number[]): { x: number; y: number }[] {
  const max = Math.max(0, ...scores);
  const innerW = TREND_W - TREND_PAD * 2;
  const innerH = TREND_H - TREND_PAD * 2;
  return scores.map((score, i) => {
    const x = scores.length === 1 ? TREND_W / 2 : TREND_PAD + (i * innerW) / (scores.length - 1);
    const ratio = max > 0 ? Math.max(0, score) / max : 0;
    return { x: round2(x), y: round2(TREND_H - TREND_PAD - ratio * innerH) };
  });
}

/** Texto do atributo `points` de um polyline. */
export function toPolylinePoints(points: { x: number; y: number }[]): string {
  return points.map((p) => `${p.x},${p.y}`).join(' ');
}

/** Duracao curta: "45s", "12m 05s" ou "2h 03m". */
export function formatDuration(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) return `${hours}h ${pad(minutes)}m`;
  if (minutes > 0) return `${minutes}m ${pad(seconds)}s`;
  return `${seconds}s`;
}

/** Dia da semana curto ("seg.", "Mon") de uma data AAAA-MM-DD em horario local. */
export function weekdayLabel(date: string, language: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Intl.DateTimeFormat(language, { weekday: 'short' }).format(new Date(year, month - 1, day));
}
