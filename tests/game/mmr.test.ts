import {
  HYSTERESIS_MMR,
  PLACEMENT_MATCHES,
  RankFamily,
  SEASON_REWARD_FAMILIES,
  computeTierAndDivision,
  familyLabelKey,
  formatDivisionRoman,
  formatRankFullName,
  getTierInfo,
  getTierProgress,
} from '../../src/game/mmr';

const FAMILIES: RankFamily[] = [
  'bronze',
  'silver',
  'gold',
  'platinum',
  'diamond',
  'champion',
  'grand_champion',
];
const ROMANS = ['I', 'II', 'III'] as const;

/** Tabela completa dos 21 tiers regulares: [tier, familia, subTier, romano, minMmr]. */
const REGULAR_TIERS = Array.from({ length: 21 }, (_, i) => {
  const tier = i + 1;
  return [
    tier,
    FAMILIES[Math.floor(i / 3)],
    (i % 3) + 1,
    ROMANS[i % 3],
    100 + i * 60,
  ] as const;
});

describe('constantes de MMR', () => {
  it('define 10 partidas de placement e histerese de 12 MMR', () => {
    expect(PLACEMENT_MATCHES).toBe(10);
    expect(HYSTERESIS_MMR).toBe(12);
  });

  it('lista as familias de recompensa de temporada em ordem crescente', () => {
    expect(SEASON_REWARD_FAMILIES).toEqual([
      'unranked',
      'bronze',
      'silver',
      'gold',
      'platinum',
      'diamond',
      'champion',
      'grand_champion',
      'ssl',
    ]);
  });
});

describe('getTierInfo', () => {
  it.each(REGULAR_TIERS)('tier %i => %s subTier %i (%s) a partir de %i MMR', (tier, family, subTier, roman, minMmr) => {
    const info = getTierInfo(tier);
    expect(info).toMatchObject({ tier, family, subTier, roman, minMmr, maxMmr: minMmr + 59 });
    expect(info.primaryColor).toMatch(/^#[0-9a-f]{6}$/);
    expect(info.secondaryColor).toMatch(/^#[0-9a-f]{6}$/);
    expect(info.glowColor).toMatch(/^rgba\(/);
  });

  it('os tiers regulares cobrem MMR 100..1359 sem lacunas', () => {
    for (let t = 1; t < 21; t++) {
      expect(getTierInfo(t).maxMmr + 1).toBe(getTierInfo(t + 1).minMmr);
    }
    expect(getTierInfo(1).minMmr).toBe(100);
    expect(getTierInfo(21).maxMmr).toBe(1359);
  });

  it('tiers da mesma familia compartilham as cores', () => {
    expect(getTierInfo(1).primaryColor).toBe(getTierInfo(3).primaryColor);
    expect(getTierInfo(1).primaryColor).not.toBe(getTierInfo(4).primaryColor);
    expect(getTierInfo(1).primaryColor).toBe('#cd7f32');
  });

  it('tier 0 e Unranked', () => {
    expect(getTierInfo(0)).toEqual({
      tier: 0,
      family: 'unranked',
      subTier: 0,
      roman: '',
      minMmr: 0,
      maxMmr: 1360,
      primaryColor: '#64748b',
      secondaryColor: '#94a3b8',
      glowColor: 'rgba(148,163,184,0.3)',
    });
  });

  it('tier negativo tambem e Unranked', () => {
    expect(getTierInfo(-4).family).toBe('unranked');
    expect(getTierInfo(-4).tier).toBe(0);
  });

  it('tier 22 e Supersonic Legend', () => {
    expect(getTierInfo(22)).toEqual({
      tier: 22,
      family: 'ssl',
      subTier: 0,
      roman: '',
      minMmr: 1360,
      maxMmr: 2000,
      primaryColor: '#f8fafc',
      secondaryColor: '#f472b6',
      glowColor: 'rgba(244,114,182,0.75)',
    });
  });

  it('tiers acima de 22 sao limitados a SSL', () => {
    expect(getTierInfo(99).tier).toBe(22);
    expect(getTierInfo(99).family).toBe('ssl');
  });

  it('NaN cai no fallback de bronze (familia desconhecida)', () => {
    const info = getTierInfo(Number.NaN);
    expect(info.family).toBe('bronze');
    expect(info.roman).toBe(undefined);
  });
});

describe('computeTierAndDivision - placement', () => {
  it('retorna Unranked ate completar 10 partidas', () => {
    expect(computeTierAndDivision(900, 0)).toEqual({ tier: 0, division: 0 });
    expect(computeTierAndDivision(900, 9)).toEqual({ tier: 0, division: 0 });
    expect(computeTierAndDivision(2000, 9, 21)).toEqual({ tier: 0, division: 0 });
  });

  it('ranqueia a partir da 10a partida', () => {
    expect(computeTierAndDivision(100, 10)).toEqual({ tier: 1, division: 1 });
    expect(computeTierAndDivision(900, 25)).toEqual({ tier: 14, division: 2 });
  });
});

describe('computeTierAndDivision - limites de tier e divisao (sem histerese)', () => {
  describe.each(REGULAR_TIERS.map(([tier, , , , minMmr]) => [tier, minMmr] as const))('tier %i (a partir de %i MMR)', (tier, minMmr) => {
    it.each([
      [0, 1],
      [14, 1],
      [15, 2],
      [29, 2],
      [30, 3],
      [44, 3],
      [45, 4],
      [59, 4],
    ])('offset +%i => divisao %i', (offset, division) => {
      expect(computeTierAndDivision(minMmr + offset, 10)).toEqual({ tier, division });
    });
  });

  it('MMR abaixo de 100 permanece em Bronze I divisao 1', () => {
    expect(computeTierAndDivision(99, 10)).toEqual({ tier: 1, division: 1 });
    expect(computeTierAndDivision(0, 10)).toEqual({ tier: 1, division: 1 });
    expect(computeTierAndDivision(-250, 10)).toEqual({ tier: 1, division: 1 });
  });

  it('1359 e o ultimo MMR de Grand Champion III; 1360+ e Supersonic Legend', () => {
    expect(computeTierAndDivision(1359, 10)).toEqual({ tier: 21, division: 4 });
    expect(computeTierAndDivision(1360, 10)).toEqual({ tier: 22, division: 0 });
    expect(computeTierAndDivision(1361, 10)).toEqual({ tier: 22, division: 0 });
    expect(computeTierAndDivision(5000, 10)).toEqual({ tier: 22, division: 0 });
  });

  it('prevTier 0 (ou omitido) nunca aplica histerese', () => {
    expect(computeTierAndDivision(339, 10, 0)).toEqual({ tier: 4, division: 4 });
    expect(computeTierAndDivision(339, 10)).toEqual({ tier: 4, division: 4 });
  });
});

describe('computeTierAndDivision - histerese de 12 MMR', () => {
  // Tier 5 comeca em 340; tier 4 em 280.
  describe('rebaixamento (raw = prev - 1)', () => {
    it('mantem o tier ate 12 MMR abaixo do piso', () => {
      expect(computeTierAndDivision(339, 10, 5)).toEqual({ tier: 5, division: 1 });
      expect(computeTierAndDivision(335, 10, 5)).toEqual({ tier: 5, division: 1 });
      expect(computeTierAndDivision(328, 10, 5)).toEqual({ tier: 5, division: 1 });
    });

    it('rebaixa quando passa de 12 MMR abaixo do piso', () => {
      expect(computeTierAndDivision(327, 10, 5)).toEqual({ tier: 4, division: 4 });
    });
  });

  describe('promocao (raw = prev + 1)', () => {
    it('so promove com 12 MMR acima do piso do novo tier', () => {
      expect(computeTierAndDivision(340, 10, 4)).toEqual({ tier: 4, division: 4 });
      expect(computeTierAndDivision(351, 10, 4)).toEqual({ tier: 4, division: 4 });
    });

    it('promove ao atingir piso + 12', () => {
      expect(computeTierAndDivision(352, 10, 4)).toEqual({ tier: 5, division: 1 });
    });
  });

  it('nao aplica histerese quando o tier nao mudou', () => {
    expect(computeTierAndDivision(345, 10, 5)).toEqual({ tier: 5, division: 1 });
  });

  it('nao aplica histerese em saltos de 2 ou mais tiers', () => {
    expect(computeTierAndDivision(340, 10, 3)).toEqual({ tier: 5, division: 1 });
    expect(computeTierAndDivision(220, 10, 5)).toEqual({ tier: 3, division: 1 });
  });

  it('histerese no limite inferior (Bronze I / Bronze II)', () => {
    expect(computeTierAndDivision(155, 10, 2)).toEqual({ tier: 2, division: 1 });
    expect(computeTierAndDivision(148, 10, 2)).toEqual({ tier: 2, division: 1 });
    expect(computeTierAndDivision(147, 10, 2)).toEqual({ tier: 1, division: 4 });
  });

  it('promocao para Supersonic Legend exige 1360 + 12 vindo do Grand Champion III', () => {
    expect(computeTierAndDivision(1360, 10, 21)).toEqual({ tier: 21, division: 4 });
    expect(computeTierAndDivision(1371, 10, 21)).toEqual({ tier: 21, division: 4 });
    expect(computeTierAndDivision(1372, 10, 21)).toEqual({ tier: 22, division: 0 });
  });

  it('SSL so e perdido 12 MMR abaixo de 1360', () => {
    expect(computeTierAndDivision(1359, 10, 22)).toEqual({ tier: 22, division: 0 });
    expect(computeTierAndDivision(1348, 10, 22)).toEqual({ tier: 22, division: 0 });
    expect(computeTierAndDivision(1347, 10, 22)).toEqual({ tier: 21, division: 4 });
  });

  it('SSL permanece SSL com MMR alto', () => {
    expect(computeTierAndDivision(1800, 10, 22)).toEqual({ tier: 22, division: 0 });
  });

  it('placement ainda tem prioridade sobre a histerese', () => {
    expect(computeTierAndDivision(339, 3, 5)).toEqual({ tier: 0, division: 0 });
  });
});

describe('formatDivisionRoman', () => {
  it.each([
    [1, 'I'],
    [2, 'II'],
    [3, 'III'],
    [4, 'IV'],
  ])('divisao %i => %s', (division, roman) => {
    expect(formatDivisionRoman(division)).toBe(roman);
  });

  it('retorna vazio para divisoes fora de 1..4', () => {
    expect(formatDivisionRoman(0)).toBe('');
    expect(formatDivisionRoman(5)).toBe('');
    expect(formatDivisionRoman(-1)).toBe('');
  });
});

describe('getTierProgress', () => {
  it('retorna 0 para Unranked e 1 para SSL', () => {
    expect(getTierProgress(500, 0)).toBe(0);
    expect(getTierProgress(500, -2)).toBe(0);
    expect(getTierProgress(0, 22)).toBe(1);
    expect(getTierProgress(0, 30)).toBe(1);
  });

  it('calcula a fracao dentro do tier de 60 MMR', () => {
    expect(getTierProgress(100, 1)).toBe(0);
    expect(getTierProgress(130, 1)).toBe(0.5);
    expect(getTierProgress(160, 1)).toBe(1);
    expect(getTierProgress(355, 5)).toBe(0.25);
  });

  it('limita o resultado entre 0 e 1', () => {
    expect(getTierProgress(50, 1)).toBe(0);
    expect(getTierProgress(500, 1)).toBe(1);
  });
});

describe('familyLabelKey', () => {
  it.each<RankFamily>(['unranked', ...FAMILIES, 'ssl'])('familia %s => rank_%s', (family) => {
    expect(familyLabelKey(family)).toBe(`rank_${family}`);
  });
});

describe('formatRankFullName', () => {
  const translate = (family: RankFamily) => `<${family}>`;

  it('Unranked e SSL mostram apenas o nome da familia', () => {
    expect(formatRankFullName(0, 0, translate)).toBe('<unranked>');
    expect(formatRankFullName(0, 3, translate)).toBe('<unranked>');
    expect(formatRankFullName(22, 0, translate)).toBe('<ssl>');
    expect(formatRankFullName(25, 2, translate)).toBe('<ssl>');
  });

  it('inclui numeral do tier e divisao com o prefixo padrao "Div"', () => {
    expect(formatRankFullName(1, 1, translate)).toBe('<bronze> I · Div I');
    expect(formatRankFullName(5, 4, translate)).toBe('<silver> II · Div IV');
    expect(formatRankFullName(21, 3, translate)).toBe('<grand_champion> III · Div III');
  });

  it('omite a divisao quando fora de 1..4', () => {
    expect(formatRankFullName(7, 0, translate)).toBe('<gold> I');
    expect(formatRankFullName(7, 5, translate)).toBe('<gold> I');
  });

  it('aceita prefixo de divisao customizado', () => {
    expect(formatRankFullName(10, 2, translate, 'Divisão')).toBe('<platinum> I · Divisão II');
  });
});
