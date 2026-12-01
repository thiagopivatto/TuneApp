import type { TranslationKey } from '../i18n/translations';
import type { GameSummary } from './summary';

type Translate = (key: TranslationKey, params?: Record<string, string | number>) => string;

export type ShareMark = 'hit' | 'miss' | 'timeout';

/** Tudo o que o cartão de estatísticas mostra, já em texto. A tela só desenha. */
export interface ShareCardData {
  brand: string;
  headline: string;
  subtitle: string;
  scoreLabel: string;
  score: string;
  stats: { label: string; value: string }[];
  /** Placar de quem jogou junto (online ou no mesmo aparelho). Vazio na partida solo. */
  players: { rank: number; name: string; score: string; you: boolean }[];
  songs: { title: string; artist: string; mark: ShareMark }[];
  /** Quantas músicas não couberam no cartão. */
  hiddenSongs: number;
  footer: string;
}

export const SHARE_WIDTH = 1080;
export const SHARE_HEIGHT = 1350;
const MAX_SONGS = 12;
const MAX_PLAYERS = 6;

interface BuildInput {
  summary: GameSummary;
  headline: string;
  t: Translate;
  footer: string;
}

/** Monta os textos do cartão a partir do resumo da partida. */
export function buildShareCard({ summary, headline, t, footer }: BuildInput): ShareCardData {
  const { settings } = summary.session;
  const me = summary.players[0];
  const online = summary.online;
  const accuracy = me.answered > 0 ? Math.round((me.correct / me.answered) * 100) : 0;

  const timed = summary.history
    .flatMap((round) => round.answers)
    .filter((answer) => answer.playerId === me.id && !answer.timedOut);
  const avg =
    timed.length > 0
      ? `${(timed.reduce((sum, answer) => sum + answer.elapsedMs, 0) / timed.length / 1000).toFixed(1)}s`
      : '-';

  let players: ShareCardData['players'] = [];
  if (online) {
    players = [...online.players]
      .sort((a, b) => (a.placement ?? 99) - (b.placement ?? 99))
      .slice(0, MAX_PLAYERS)
      .map((player, index) => ({
        rank: player.placement ?? index + 1,
        name: player.displayName,
        score: String(player.score),
        you: player.actorKey === online.selfActorKey,
      }));
  } else if (settings.multiplayer !== 'solo') {
    players = [...summary.players]
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_PLAYERS)
      .map((player, index) => ({ rank: index + 1, name: player.name, score: String(player.score), you: false }));
  }

  const songs = summary.history.map((round) => {
    const answer = round.answers.find((item) => item.playerId === me.id);
    const mark: ShareMark = answer?.correct ? 'hit' : answer?.timedOut ? 'timeout' : 'miss';
    return { title: round.question.track.title, artist: round.question.track.artist.name, mark };
  });

  return {
    brand: t('title'),
    headline,
    subtitle: `${summary.session.label} · ${t(`mode_${settings.mode}` as TranslationKey)} · ${t(`diff_${settings.difficulty}` as TranslationKey)}`,
    scoreLabel: t('finalScore'),
    score: String(me.score),
    stats: [
      { label: t('correct'), value: `${me.correct}/${summary.totalQuestions}` },
      { label: t('accuracy'), value: `${accuracy}%` },
      { label: t('bestCombo'), value: String(me.bestCombo) },
      { label: t('overAvgTime'), value: avg },
    ],
    players,
    songs: songs.slice(0, MAX_SONGS),
    hiddenSongs: Math.max(0, songs.length - MAX_SONGS),
    footer,
  };
}

const MARK_STYLE: Record<ShareMark, { glyph: string; color: string }> = {
  hit: { glyph: '✓', color: '#16a34a' },
  miss: { glyph: '✗', color: '#dc2626' },
  timeout: { glyph: '⏰', color: '#ea580c' },
};

const FONT = '"Fredoka", "Baloo 2", "Nunito", system-ui, sans-serif';

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Corta o texto com reticências para caber em `maxWidth`. */
function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

/** Desenha o cartão de estatísticas (vertical, 4:5) no canvas. */
export function drawShareCard(ctx: CanvasRenderingContext2D, data: ShareCardData): void {
  const W = SHARE_WIDTH;
  const H = SHARE_HEIGHT;

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#8b5cf6');
  bg.addColorStop(0.55, '#5b21b6');
  bg.addColorStop(1, '#1e1b4b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 54px ${FONT}`;
  ctx.fillText(fit(ctx, data.brand, W - 120), W / 2, 98);

  // Cartão branco com borda grossa, no estilo do app.
  const cardX = 48;
  const cardY = 136;
  const cardW = W - 96;
  const cardH = H - 136 - 96;
  ctx.fillStyle = '#1b1035';
  roundedRect(ctx, cardX + 8, cardY + 10, cardW, cardH, 44);
  ctx.fill();
  ctx.fillStyle = '#fffaf0';
  roundedRect(ctx, cardX, cardY, cardW, cardH, 44);
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#1b1035';
  ctx.stroke();

  const inner = cardW - 96;
  const left = cardX + 48;
  let y = cardY + 104;

  ctx.fillStyle = '#1b1035';
  ctx.font = `700 64px ${FONT}`;
  ctx.fillText(fit(ctx, data.headline, inner), W / 2, y);
  y += 48;
  ctx.font = `600 30px ${FONT}`;
  ctx.fillStyle = '#5b4a82';
  ctx.fillText(fit(ctx, data.subtitle, inner), W / 2, y);

  y += 40;
  ctx.font = `700 26px ${FONT}`;
  ctx.fillStyle = '#7c6aa6';
  ctx.fillText(data.scoreLabel.toUpperCase(), W / 2, y);
  y += 124;
  ctx.font = `700 132px ${FONT}`;
  ctx.fillStyle = '#1b1035';
  ctx.fillText(data.score, W / 2, y);

  // Quatro números principais.
  y += 40;
  const gap = 16;
  const boxW = (inner - gap * 3) / 4;
  const boxH = 132;
  const tones = ['#bbf7d0', '#bfdbfe', '#fde68a', '#fbcfe8'];
  data.stats.slice(0, 4).forEach((stat, index) => {
    const x = left + index * (boxW + gap);
    ctx.fillStyle = tones[index];
    roundedRect(ctx, x, y, boxW, boxH, 24);
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#1b1035';
    ctx.stroke();
    ctx.fillStyle = '#1b1035';
    ctx.font = `700 48px ${FONT}`;
    ctx.fillText(fit(ctx, stat.value, boxW - 16), x + boxW / 2, y + 62);
    ctx.font = `600 22px ${FONT}`;
    ctx.fillStyle = '#4c3d73';
    ctx.fillText(fit(ctx, stat.label, boxW - 16), x + boxW / 2, y + 100);
  });
  y += boxH + 40;

  ctx.textAlign = 'left';

  if (data.players.length > 0) {
    data.players.forEach((player) => {
      ctx.fillStyle = player.you ? '#fde68a' : '#ffffff';
      roundedRect(ctx, left, y, inner, 56, 18);
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#1b1035';
      ctx.stroke();
      ctx.fillStyle = '#1b1035';
      ctx.font = `700 30px ${FONT}`;
      ctx.fillText(`#${player.rank}`, left + 20, y + 38);
      ctx.fillText(fit(ctx, player.name, inner - 220), left + 96, y + 38);
      ctx.textAlign = 'right';
      ctx.fillText(player.score, left + inner - 20, y + 38);
      ctx.textAlign = 'left';
      y += 66;
    });
    y += 10;
  }

  // Músicas da partida em duas colunas, com ✓ / ✗ / ⏰.
  const colW = (inner - 24) / 2;
  const rowH = 70;
  const room = Math.max(0, Math.floor((cardY + cardH - 40 - y) / rowH));
  const visible = data.songs.slice(0, room * 2);
  const hidden = data.hiddenSongs + (data.songs.length - visible.length);
  visible.forEach((song, index) => {
    const col = index % 2;
    const row = Math.floor(index / 2);
    const x = left + col * (colW + 24);
    const top = y + row * rowH;
    const mark = MARK_STYLE[song.mark];
    ctx.fillStyle = mark.color;
    ctx.font = `700 34px ${FONT}`;
    ctx.fillText(mark.glyph, x, top + 30);
    ctx.fillStyle = '#1b1035';
    ctx.font = `700 26px ${FONT}`;
    ctx.fillText(fit(ctx, song.title, colW - 52), x + 48, top + 26);
    ctx.fillStyle = '#6b5b95';
    ctx.font = `600 21px ${FONT}`;
    ctx.fillText(fit(ctx, song.artist, colW - 52), x + 48, top + 54);
  });
  if (hidden > 0) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#6b5b95';
    ctx.font = `700 24px ${FONT}`;
    ctx.fillText(`+${hidden}`, W / 2, cardY + cardH - 24);
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = `700 30px ${FONT}`;
  ctx.fillText(fit(ctx, data.footer, W - 120), W / 2, H - 40);
}

/** Cria o canvas, desenha o cartão e devolve o PNG. `null` se o navegador não conseguir. */
export async function renderShareImage(data: ShareCardData): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  canvas.width = SHARE_WIDTH;
  canvas.height = SHARE_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  drawShareCard(ctx, data);
  return new Promise<Blob | null>((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
}

export type ShareOutcome = 'shared' | 'saved' | 'cancelled';

/** Abre a folha de compartilhar do aparelho (WhatsApp, salvar...) ou, sem ela, baixa o PNG. */
export async function shareOrSaveImage(blob: Blob, fileName: string, text: string): Promise<ShareOutcome> {
  const file = new File([blob], fileName, { type: 'image/png' });
  if (typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text, title: fileName });
      return 'shared';
    } catch (error) {
      if ((error as { name?: string }).name === 'AbortError') return 'cancelled';
      // Qualquer outra falha cai no download abaixo.
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'saved';
}
