export type RankFamily =
  | 'unranked'
  | 'bronze'
  | 'silver'
  | 'gold'
  | 'platinum'
  | 'diamond'
  | 'champion'
  | 'grand_champion'
  | 'ssl';

export interface RankTierInfo {
  tier: number;
  family: RankFamily;
  /** 0 para Unranked/SSL, 1..3 para I..III */
  subTier: 0 | 1 | 2 | 3;
  roman: '' | 'I' | 'II' | 'III';
  minMmr: number;
  maxMmr: number;
  primaryColor: string;
  secondaryColor: string;
  glowColor: string;
}

export const PLACEMENT_MATCHES = 10;
export const HYSTERESIS_MMR = 12;

const FAMILY_STYLES: Record<
  RankFamily,
  { primary: string; secondary: string; glow: string }
> = {
  unranked: { primary: '#64748b', secondary: '#94a3b8', glow: 'rgba(148,163,184,0.3)' },
  bronze: { primary: '#cd7f32', secondary: '#f59e0b', glow: 'rgba(205,127,50,0.4)' },
  silver: { primary: '#cbd5e1', secondary: '#94a3b8', glow: 'rgba(203,213,225,0.4)' },
  gold: { primary: '#fbbf24', secondary: '#f59e0b', glow: 'rgba(251,191,36,0.45)' },
  platinum: { primary: '#38bdf8', secondary: '#2dd4bf', glow: 'rgba(56,189,248,0.5)' },
  diamond: { primary: '#3b82f6', secondary: '#60a5fa', glow: 'rgba(59,130,246,0.55)' },
  champion: { primary: '#a855f7', secondary: '#d946ef', glow: 'rgba(168,85,247,0.6)' },
  grand_champion: { primary: '#ef4444', secondary: '#fb7185', glow: 'rgba(239,68,68,0.65)' },
  ssl: { primary: '#f8fafc', secondary: '#f472b6', glow: 'rgba(244,114,182,0.75)' },
};

const FAMILIES_ORDERED: RankFamily[] = [
  'bronze',
  'silver',
  'gold',
  'platinum',
  'diamond',
  'champion',
  'grand_champion',
];

const ROMANS: ('' | 'I' | 'II' | 'III')[] = ['', 'I', 'II', 'III'];
const DIV_ROMANS: Record<number, string> = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV' };

export const SEASON_REWARD_FAMILIES: RankFamily[] = [
  'unranked',
  'bronze',
  'silver',
  'gold',
  'platinum',
  'diamond',
  'champion',
  'grand_champion',
  'ssl',
];

export function getTierInfo(tier: number): RankTierInfo {
  if (tier <= 0) {
    const s = FAMILY_STYLES.unranked;
    return {
      tier: 0,
      family: 'unranked',
      subTier: 0,
      roman: '',
      minMmr: 0,
      maxMmr: 1360,
      primaryColor: s.primary,
      secondaryColor: s.secondary,
      glowColor: s.glow,
    };
  }

  if (tier >= 22) {
    const s = FAMILY_STYLES.ssl;
    return {
      tier: 22,
      family: 'ssl',
      subTier: 0,
      roman: '',
      minMmr: 1360,
      maxMmr: 2000,
      primaryColor: s.primary,
      secondaryColor: s.secondary,
      glowColor: s.glow,
    };
  }

  const clamped = Math.max(1, Math.min(21, tier));
  const famIndex = Math.floor((clamped - 1) / 3);
  const subTier = (((clamped - 1) % 3) + 1) as 1 | 2 | 3;
  const family = FAMILIES_ORDERED[famIndex] ?? 'bronze';
  const s = FAMILY_STYLES[family];
  const minMmr = 100 + (clamped - 1) * 60;

  return {
    tier: clamped,
    family,
    subTier,
    roman: ROMANS[subTier],
    minMmr,
    maxMmr: minMmr + 59,
    primaryColor: s.primary,
    secondaryColor: s.secondary,
    glowColor: s.glow,
  };
}

export function computeTierAndDivision(
  mmr: number,
  matchesPlayed: number,
  prevTier = 0
): { tier: number; division: number } {
  if (matchesPlayed < PLACEMENT_MATCHES) {
    return { tier: 0, division: 0 };
  }

  let rawTier: number;
  if (mmr >= 1360) rawTier = 22;
  else if (mmr < 100) rawTier = 1;
  else rawTier = Math.min(21, Math.max(1, Math.floor((mmr - 100) / 60) + 1));

  let finalTier = rawTier;
  if (prevTier > 0 && rawTier !== prevTier) {
    if (rawTier === prevTier - 1) {
      const floor = 100 + (prevTier - 1) * 60;
      if (mmr >= floor - HYSTERESIS_MMR) finalTier = prevTier;
    } else if (rawTier === prevTier + 1) {
      const floor = 100 + (rawTier - 1) * 60;
      if (mmr < floor + HYSTERESIS_MMR) finalTier = prevTier;
    }
  }

  if (finalTier >= 22) return { tier: 22, division: 0 };
  const floor = 100 + (finalTier - 1) * 60;
  const offset = Math.max(0, Math.min(59, mmr - floor));
  const division = Math.min(4, Math.floor(offset / 15) + 1);
  return { tier: finalTier, division };
}

export function formatDivisionRoman(division: number): string {
  return DIV_ROMANS[division] ?? '';
}

export function getTierProgress(mmr: number, tier: number): number {
  if (tier <= 0) return 0;
  if (tier >= 22) return 1;
  const floor = 100 + (tier - 1) * 60;
  return Math.max(0, Math.min(1, (mmr - floor) / 60));
}

export function familyLabelKey(family: RankFamily):
  | 'rank_unranked'
  | 'rank_bronze'
  | 'rank_silver'
  | 'rank_gold'
  | 'rank_platinum'
  | 'rank_diamond'
  | 'rank_champion'
  | 'rank_grand_champion'
  | 'rank_ssl' {
  return `rank_${family}`;
}

export function formatRankFullName(
  tier: number,
  division: number,
  translateFamily: (family: RankFamily) => string,
  divPrefix = 'Div'
): string {
  const info = getTierInfo(tier);
  const base = translateFamily(info.family);
  if (tier === 0 || tier >= 22) return base;
  const divStr = division >= 1 && division <= 4 ? ` · ${divPrefix} ${formatDivisionRoman(division)}` : '';
  return `${base} ${info.roman}${divStr}`;
}
