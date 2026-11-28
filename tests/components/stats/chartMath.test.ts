import {
  TREND_H,
  TREND_PAD,
  TREND_W,
  barHeightPercent,
  buildTrendPoints,
  clampPercent,
  formatDuration,
  toPolylinePoints,
  weekdayLabel,
} from '../../../src/components/stats/chartMath';

describe('stats/chartMath', () => {
  describe('barHeightPercent', () => {
    it('proporcional ao maximo, com minimo de 8% para valores positivos', () => {
      expect(barHeightPercent(4, 4)).toBe(100);
      expect(barHeightPercent(2, 4)).toBe(50);
      expect(barHeightPercent(1, 4)).toBe(25);
      expect(barHeightPercent(1, 100)).toBe(8);
    });

    it('zero, negativo ou maximo invalido ficam em 0', () => {
      expect(barHeightPercent(0, 4)).toBe(0);
      expect(barHeightPercent(-3, 4)).toBe(0);
      expect(barHeightPercent(3, 0)).toBe(0);
    });

    it('nunca passa de 100', () => {
      expect(barHeightPercent(10, 4)).toBe(100);
    });
  });

  it('clampPercent arredonda e limita a 0..100', () => {
    expect([clampPercent(55.5), clampPercent(-4), clampPercent(180), clampPercent(0)]).toEqual([56, 0, 100, 0]);
  });

  describe('buildTrendPoints', () => {
    it('distribui os pontos de PAD ate W-PAD e escala o eixo y de 0 ate a maior pontuacao', () => {
      const points = buildTrendPoints([500, 1000, 750]);
      expect(points).toEqual([
        { x: TREND_PAD, y: 60 },
        { x: TREND_W / 2, y: TREND_PAD },
        { x: TREND_W - TREND_PAD, y: 37 },
      ]);
    });

    it('um ponto so fica centralizado no topo', () => {
      expect(buildTrendPoints([300])).toEqual([{ x: TREND_W / 2, y: TREND_PAD }]);
    });

    it('todas as pontuacoes zero ficam na base (sem dividir por zero)', () => {
      expect(buildTrendPoints([0, 0])).toEqual([
        { x: TREND_PAD, y: TREND_H - TREND_PAD },
        { x: TREND_W - TREND_PAD, y: TREND_H - TREND_PAD },
      ]);
    });

    it('pontuacao negativa e tratada como zero e lista vazia gera nada', () => {
      expect(buildTrendPoints([-50, 100])[0].y).toBe(TREND_H - TREND_PAD);
      expect(buildTrendPoints([])).toEqual([]);
    });
  });

  it('toPolylinePoints junta x,y separados por espaco', () => {
    expect(toPolylinePoints([{ x: 1, y: 2 }, { x: 3.5, y: 4 }])).toBe('1,2 3.5,4');
    expect(toPolylinePoints([])).toBe('');
  });

  describe('formatDuration', () => {
    it.each([
      [0, '0s'],
      [45_400, '45s'],
      [60_000, '1m 00s'],
      [725_000, '12m 05s'],
      [3_600_000, '1h 00m'],
      [3_725_000, '1h 02m'],
      [-5000, '0s'],
    ])('%d ms -> %s', (ms, expected) => {
      expect(formatDuration(ms)).toBe(expected);
    });
  });

  describe('weekdayLabel', () => {
    it('dia da semana curto no idioma pedido (horario local)', () => {
      expect(weekdayLabel('2026-11-27', 'en')).toBe('Fri');
      expect(weekdayLabel('2026-11-21', 'en')).toBe('Sat');
      expect(weekdayLabel('2026-11-27', 'pt')).toMatch(/^sex/i);
      expect(weekdayLabel('2026-11-23', 'es')).toMatch(/^lun/i);
    });
  });
});
