import {
  SHARE_HEIGHT,
  SHARE_WIDTH,
  buildShareCard,
  drawShareCard,
  renderShareImage,
  shareOrSaveImage,
  type ShareCardData,
} from '../../src/game/shareImage';
import { translations, type TranslationKey } from '../../src/i18n/translations';
import {
  makeOnlineMeta,
  makeOnlinePlayer,
  makePlayerState,
  makeQuestion,
  makeRound,
  makeRoundAnswer,
  makeSession,
  makeSettings,
  makeSummary,
} from '../helpers/g7-fixtures';

function t(key: TranslationKey, params?: Record<string, string | number>): string {
  let text = translations.en[key] as string;
  for (const [name, value] of Object.entries(params ?? {})) text = text.replace(`{${name}}`, String(value));
  return text;
}

const input = (summary = makeSummary()) => ({ summary, headline: 'Game Over', t, footer: 'tune.test' });

describe('buildShareCard', () => {
  it('partida solo: pontuacao, quatro numeros e uma linha por musica com a marca certa', () => {
    const card = buildShareCard(input());
    expect(card.brand).toBe('Guess That Tune');
    expect(card.headline).toBe('Game Over');
    expect(card.subtitle).toBe('Minha Lista · Classic · Medium');
    expect(card.scoreLabel).toBe('Final score');
    expect(card.score).toBe('1234');
    expect(card.stats).toEqual([
      { label: 'Correct', value: '2/3' },
      { label: 'Accuracy', value: '67%' },
      { label: 'Best combo', value: '2' },
      { label: 'Avg. time', value: '3.6s' },
    ]);
    expect(card.players).toEqual([]);
    expect(card.songs.map((song) => song.mark)).toEqual(['hit', 'miss', 'timeout']);
    expect(card.songs[0]).toEqual({ title: 'Song 1', artist: 'Artist 1', mark: 'hit' });
    expect(card.hiddenSongs).toBe(0);
    expect(card.footer).toBe('tune.test');
  });

  it('sem respostas validas: tempo medio "-" e precisao 0%', () => {
    const session = makeSession();
    const summary = makeSummary({
      session,
      players: [makePlayerState(0, { score: 0, correct: 0, answered: 0 })],
      history: [makeRound(session.questions[0], [makeRoundAnswer({ correct: false, timedOut: true, answer: null })])],
    });
    const card = buildShareCard(input(summary));
    expect(card.stats[1].value).toBe('0%');
    expect(card.stats[3].value).toBe('-');
  });

  it('rodada sem resposta do jogador conta como erro', () => {
    const session = makeSession();
    const summary = makeSummary({
      session,
      history: [makeRound(session.questions[0], [makeRoundAnswer({ playerId: 7 })])],
    });
    expect(buildShareCard(input(summary)).songs[0].mark).toBe('miss');
  });

  it('limita a 12 musicas e informa quantas ficaram de fora', () => {
    const questions = Array.from({ length: 15 }, (_, i) => makeQuestion(i + 1));
    const session = makeSession({ questions });
    const history = questions.map((question) => makeRound(question, [makeRoundAnswer()]));
    const card = buildShareCard(input(makeSummary({ session, history })));
    expect(card.songs).toHaveLength(12);
    expect(card.hiddenSongs).toBe(3);
  });

  it('versus no mesmo aparelho: placar ordenado por pontos', () => {
    const settings = makeSettings({ multiplayer: 'duel', playerNames: ['Alice', 'Bob'] });
    const summary = makeSummary({
      session: makeSession({ settings }),
      players: [makePlayerState(0, { score: 100, answered: 1, correct: 1 }), makePlayerState(1, { score: 300 })],
    });
    expect(buildShareCard(input(summary)).players).toEqual([
      { rank: 1, name: 'Bob', score: '300', you: false },
      { rank: 2, name: 'Alice', score: '100', you: false },
    ]);
  });

  it('online: ordena pela colocacao, marca voce e corta em 6 jogadores', () => {
    const extra = Array.from({ length: 6 }, (_, i) =>
      makeOnlinePlayer({ actorKey: `x${i}`, displayName: `P${i}`, placement: i === 5 ? null : i + 3, score: i })
    );
    const online = makeOnlineMeta({
      players: [makeOnlinePlayer({ actorKey: 'u:me', displayName: 'Eu', placement: 2, score: 800 }), ...extra],
    });
    const card = buildShareCard(input(makeSummary({ session: makeSession(), online })));
    expect(card.players).toHaveLength(6);
    expect(card.players[0]).toEqual({ rank: 2, name: 'Eu', score: '800', you: true });
    expect(card.players.every((player, i) => i === 0 || !player.you)).toBe(true);
    expect(card.players.map((player) => player.rank)).toEqual([2, 3, 4, 5, 6, 7]);
  });

  it('online compara colocacoes ausentes entre si e com numeros', () => {
    const online = makeOnlineMeta({
      players: [
        makeOnlinePlayer({ actorKey: 'a', displayName: 'A', placement: null, score: 1 }),
        makeOnlinePlayer({ actorKey: 'b', displayName: 'B', placement: 1, score: 9 }),
        makeOnlinePlayer({ actorKey: 'c', displayName: 'C', placement: null, score: 2 }),
      ],
    });
    const card = buildShareCard(input(makeSummary({ session: makeSession(), online })));
    expect(card.players.map((player) => player.name)).toEqual(['B', 'A', 'C']);
  });

  it('online com colocacao ausente usa a posicao da lista', () => {
    const online = makeOnlineMeta({
      players: [makeOnlinePlayer({ actorKey: 'u:me', placement: null, score: 5 })],
    });
    const card = buildShareCard(input(makeSummary({ session: makeSession(), online })));
    expect(card.players[0].rank).toBe(1);
  });
});

/** Contexto 2D falso: guarda cada texto desenhado e permite escolher a largura medida. */
function fakeCtx(charWidth = 10) {
  const texts: { text: string; x: number; y: number }[] = [];
  const calls: string[] = [];
  const target: Record<string, unknown> = {
    fillText: (text: string, x: number, y: number) => texts.push({ text, x, y }),
    measureText: (text: string) => ({ width: text.length * charWidth }),
    createLinearGradient: () => ({ addColorStop: vi.fn() }),
  };
  const ctx = new Proxy(target, {
    get(obj, prop: string) {
      if (prop in obj) return obj[prop];
      return (...args: unknown[]) => {
        calls.push(`${prop}(${args.length})`);
      };
    },
    set(obj, prop: string, value) {
      obj[prop] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, texts, calls };
}

function baseCard(overrides: Partial<ShareCardData> = {}): ShareCardData {
  return {
    brand: 'Guess That Tune',
    headline: 'Victory!',
    subtitle: 'Minha Lista · Classic · Medium',
    scoreLabel: 'Final score',
    score: '1234',
    stats: [
      { label: 'Correct', value: '2/3' },
      { label: 'Accuracy', value: '67%' },
      { label: 'Best combo', value: '2' },
      { label: 'Avg. time', value: '3.6s' },
    ],
    players: [],
    songs: [
      { title: 'Song 1', artist: 'Artist 1', mark: 'hit' },
      { title: 'Song 2', artist: 'Artist 2', mark: 'miss' },
      { title: 'Song 3', artist: 'Artist 3', mark: 'timeout' },
    ],
    hiddenSongs: 0,
    footer: 'tune.test',
    ...overrides,
  };
}

describe('drawShareCard', () => {
  it('desenha marca, titulo, pontuacao, numeros, musicas com ✓ ✗ ⏰ e rodape', () => {
    const { ctx, texts } = fakeCtx();
    drawShareCard(ctx, baseCard());
    const drawn = texts.map((item) => item.text);
    expect(drawn).toEqual(
      expect.arrayContaining([
        'Guess That Tune',
        'Victory!',
        'Minha Lista · Classic · Medium',
        'FINAL SCORE',
        '1234',
        '2/3',
        '67%',
        'Avg. time',
        '✓',
        '✗',
        '⏰',
        'Song 1',
        'Artist 3',
        'tune.test',
      ])
    );
    expect(drawn.some((text) => text.startsWith('+'))).toBe(false);
    for (const item of texts) {
      expect(item.x).toBeGreaterThanOrEqual(0);
      expect(item.x).toBeLessThanOrEqual(SHARE_WIDTH);
      expect(item.y).toBeLessThanOrEqual(SHARE_HEIGHT);
    }
  });

  it('textos longos ganham reticencias para caber', () => {
    const { ctx, texts } = fakeCtx();
    drawShareCard(
      ctx,
      baseCard({
        headline: 'H'.repeat(120),
        songs: [{ title: 'T'.repeat(80), artist: 'A'.repeat(80), mark: 'hit' }],
      })
    );
    const drawn = texts.map((item) => item.text);
    expect(drawn.some((text) => text.startsWith('HHH') && text.endsWith('…'))).toBe(true);
    expect(drawn.some((text) => text.startsWith('TTT') && text.endsWith('…'))).toBe(true);
    expect(drawn.some((text) => text.startsWith('AAA') && text.endsWith('…'))).toBe(true);
  });

  it('com largura enorme ainda termina, deixando so uma letra e reticencias', () => {
    const { ctx, texts } = fakeCtx(100000);
    drawShareCard(ctx, baseCard());
    expect(texts.find((item) => item.text === 'V…')).toBeDefined();
  });

  it('placar de jogadores: destaca voce e mostra as colocacoes', () => {
    const { ctx, texts } = fakeCtx();
    drawShareCard(
      ctx,
      baseCard({
        players: [
          { rank: 1, name: 'Rival', score: '900', you: false },
          { rank: 2, name: 'Eu', score: '800', you: true },
        ],
      })
    );
    const drawn = texts.map((item) => item.text);
    expect(drawn).toEqual(expect.arrayContaining(['#1', 'Rival', '900', '#2', 'Eu', '800']));
  });

  it('musicas que nao cabem viram "+N" no rodape do cartao', () => {
    const { ctx, texts } = fakeCtx();
    drawShareCard(ctx, baseCard({ hiddenSongs: 3 }));
    expect(texts.map((item) => item.text)).toContain('+3');
  });

  it('com 6 jogadores sobra pouco espaco: so cabem algumas musicas e o resto vira "+N"', () => {
    const { ctx, texts } = fakeCtx();
    const players = Array.from({ length: 6 }, (_, i) => ({ rank: i + 1, name: `P${i}`, score: '1', you: i === 0 }));
    const songs = Array.from({ length: 12 }, (_, i) => ({ title: `S${i}`, artist: 'A', mark: 'hit' as const }));
    drawShareCard(ctx, baseCard({ players, songs }));
    const titles = texts.map((item) => item.text).filter((text) => /^S\d+$/.test(text));
    expect(titles.length).toBeGreaterThan(0);
    expect(titles.length).toBeLessThan(12);
    expect(texts.map((item) => item.text)).toContain(`+${12 - titles.length}`);
  });
});

describe('renderShareImage', () => {
  afterEach(() => vi.restoreAllMocks());

  it('sem canvas 2D devolve null', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    await expect(renderShareImage(baseCard())).resolves.toBeNull();
  });

  it('desenha em 1080x1350 e devolve o PNG', async () => {
    const { ctx } = fakeCtx();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never);
    const blob = new Blob(['png'], { type: 'image/png' });
    const toBlob = vi
      .spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementation(function (this: HTMLCanvasElement, callback: BlobCallback) {
        expect(this.width).toBe(SHARE_WIDTH);
        expect(this.height).toBe(SHARE_HEIGHT);
        callback(blob);
      });
    await expect(renderShareImage(baseCard())).resolves.toBe(blob);
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), 'image/png');
  });

  it('toBlob sem resultado devolve null', async () => {
    const { ctx } = fakeCtx();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as never);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback: BlobCallback) => callback(null));
    await expect(renderShareImage(baseCard())).resolves.toBeNull();
  });
});

describe('shareOrSaveImage', () => {
  const blob = new Blob(['png'], { type: 'image/png' });
  const original = { share: Object.getOwnPropertyDescriptor(navigator, 'share'), canShare: Object.getOwnPropertyDescriptor(navigator, 'canShare') };

  function setNavigator(share: unknown, canShare: unknown) {
    Object.defineProperty(navigator, 'share', { value: share, configurable: true, writable: true });
    Object.defineProperty(navigator, 'canShare', { value: canShare, configurable: true, writable: true });
  }

  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:fake');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    for (const name of ['share', 'canShare'] as const) {
      const descriptor = original[name];
      if (descriptor) Object.defineProperty(navigator, name, descriptor);
      else delete (navigator as unknown as Record<string, unknown>)[name];
    }
  });

  it('com compartilhar de arquivos abre a folha do aparelho', async () => {
    const share = vi.fn(async () => undefined);
    setNavigator(share, vi.fn(() => true));
    await expect(shareOrSaveImage(blob, 'stats.png', 'Texto')).resolves.toBe('shared');
    const arg = (share.mock.calls[0] as unknown as [ShareData])[0];
    expect(arg.text).toBe('Texto');
    expect(arg.files?.[0]).toBeInstanceOf(File);
    expect(arg.files?.[0].name).toBe('stats.png');
    expect(arg.files?.[0].type).toBe('image/png');
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it('cancelar a folha (AbortError) nao baixa nada', async () => {
    const share = vi.fn(async () => {
      throw Object.assign(new Error('cancel'), { name: 'AbortError' });
    });
    setNavigator(share, () => true);
    await expect(shareOrSaveImage(blob, 'stats.png', 'x')).resolves.toBe('cancelled');
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it('outra falha ao compartilhar cai no download', async () => {
    const share = vi.fn(async () => {
      throw new Error('falhou');
    });
    setNavigator(share, () => true);
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    await expect(shareOrSaveImage(blob, 'stats.png', 'x')).resolves.toBe('saved');
    expect(click).toHaveBeenCalledTimes(1);
  });

  it('sem compartilhar de arquivos baixa o PNG e libera a URL depois', async () => {
    vi.useFakeTimers();
    setNavigator(undefined, undefined);
    let download = '';
    let href = '';
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      download = this.download;
      href = this.href;
    });
    await expect(shareOrSaveImage(blob, 'stats.png', 'x')).resolves.toBe('saved');
    expect(download).toBe('stats.png');
    expect(href).toBe('blob:fake');
    expect(document.querySelector('a[download]')).toBeNull();
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:fake');
  });

  it('share existe mas canShare nao aceita arquivos: baixa', async () => {
    const share = vi.fn();
    setNavigator(share, vi.fn(() => false));
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    await expect(shareOrSaveImage(blob, 'stats.png', 'x')).resolves.toBe('saved');
    expect(share).not.toHaveBeenCalled();
  });

  it('share sem canShare tambem baixa', async () => {
    setNavigator(vi.fn(), undefined);
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    await expect(shareOrSaveImage(blob, 'stats.png', 'x')).resolves.toBe('saved');
  });
});
