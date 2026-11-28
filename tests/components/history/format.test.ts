import {
  KIND_LABEL_KEY,
  SOURCE_EMOJI,
  formatNumber,
  formatPlayedAt,
  formatSeconds,
  mmrDelta,
  resultInfo,
  signed,
  startOfDay,
} from '../../../src/components/history/format';
import { translations } from '../../../src/i18n/translations';
import { makeEntry } from '../../helpers/s2-fixtures';

const tEn = (key: keyof typeof translations.en, params?: Record<string, string | number>) =>
  translations.en[key].replace(/\{(\w+)\}/g, (_m, name: string) => String(params?.[name]));
const tPt = (key: keyof typeof translations.pt, params?: Record<string, string | number>) =>
  translations.pt[key].replace(/\{(\w+)\}/g, (_m, name: string) => String(params?.[name]));

describe('history/format', () => {
  const now = new Date(2026, 10, 27, 18, 0).getTime();

  describe('formatPlayedAt', () => {
    it('hoje: "Today, <hora>"', () => {
      const text = formatPlayedAt(new Date(2026, 10, 27, 15, 30).getTime(), 'en', tEn, now);
      expect(text).toMatch(/^Today, 0?3:30.PM$/);
    });

    it('ontem (mesmo que tenha sido a poucas horas, por virada de dia)', () => {
      const late = new Date(2026, 10, 26, 23, 59).getTime();
      const justAfterMidnight = new Date(2026, 10, 27, 0, 5).getTime();
      expect(formatPlayedAt(late, 'en', tEn, justAfterMidnight)).toMatch(/^Yesterday, 11:59.PM$/);
    });

    it('em portugues usa Hoje/Ontem e hora 24h', () => {
      expect(formatPlayedAt(new Date(2026, 10, 27, 15, 30).getTime(), 'pt', tPt, now)).toBe('Hoje, 15:30');
      expect(formatPlayedAt(new Date(2026, 10, 26, 9, 10).getTime(), 'pt', tPt, now)).toBe('Ontem, 09:10');
    });

    it('mais antigo: data curta com ano', () => {
      const text = formatPlayedAt(new Date(2026, 10, 20, 10, 0).getTime(), 'en', tEn, now);
      expect(text).toBe('Nov 20, 2026');
      expect(formatPlayedAt(new Date(2026, 10, 20, 10, 0).getTime(), 'pt', tPt, now)).toMatch(/^20 de nov\.? de 2026$/);
    });

    it('data no futuro tambem cai na data curta', () => {
      const text = formatPlayedAt(new Date(2026, 10, 29, 10, 0).getTime(), 'en', tEn, now);
      expect(text).toBe('Nov 29, 2026');
    });

    it('usa Date.now() quando `now` nao e informado', () => {
      expect(formatPlayedAt(Date.now(), 'en', tEn)).toMatch(/^Today, /);
    });
  });

  it('startOfDay zera a hora local', () => {
    const d = new Date(startOfDay(new Date(2026, 10, 27, 18, 45).getTime()));
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 10, 27, 0, 0]);
  });

  describe('mmrDelta', () => {
    const online = { matchId: 'm', playlist: 'p', isRanked: true, placement: 1, mmrBefore: 1000, mmrAfter: 1025, tierAfter: 3 };

    it('retorna a variacao (positiva e negativa)', () => {
      expect(mmrDelta(makeEntry({ kind: 'online', online }))).toBe(25);
      expect(mmrDelta(makeEntry({ kind: 'online', online: { ...online, mmrAfter: 982 } }))).toBe(-18);
    });

    it('retorna null sem dados online, sem ranked ou com MMR desconhecido', () => {
      expect(mmrDelta(makeEntry())).toBeNull();
      expect(mmrDelta(makeEntry({ online: { ...online, isRanked: false } }))).toBeNull();
      expect(mmrDelta(makeEntry({ online: { ...online, mmrBefore: null } }))).toBeNull();
      expect(mmrDelta(makeEntry({ online: { ...online, mmrAfter: null } }))).toBeNull();
    });
  });

  it('signed coloca sinal so em positivos', () => {
    expect([signed(12), signed(0), signed(-8)]).toEqual(['+12', '0', '-8']);
  });

  it('formatSeconds usa formatMsShort com sufixo s', () => {
    expect(formatSeconds(3482)).toBe('3.482s');
    expect(formatSeconds(-5)).toBe('0.000s');
  });

  it('formatNumber respeita o idioma', () => {
    expect(formatNumber(1250, 'en')).toBe('1,250');
    expect(formatNumber(1250, 'pt')).toBe('1.250');
    expect(formatNumber(1.5, 'pt')).toBe('1,5');
  });

  it('resultInfo cobre vitoria, derrota e empate', () => {
    expect(resultInfo('win')).toMatchObject({ tone: 'green', labelKey: 'histWin' });
    expect(resultInfo('loss')).toMatchObject({ tone: 'pink', labelKey: 'histLoss' });
    expect(resultInfo('draw')).toMatchObject({ tone: 'yellow', labelKey: 'histDraw' });
  });

  it('todos os tipos de fonte e de partida tem emoji/rotulo traduzivel', () => {
    for (const emoji of Object.values(SOURCE_EMOJI)) expect(emoji).not.toBe('');
    expect(Object.keys(SOURCE_EMOJI).sort()).toEqual(['artist', 'chart', 'decade', 'dna', 'genre', 'playlist', 'random']);
    for (const key of Object.values(KIND_LABEL_KEY)) expect(translations.en[key]).toBeTruthy();
  });
});
