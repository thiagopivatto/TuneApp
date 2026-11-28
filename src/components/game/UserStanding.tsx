import { familyLabelKey, formatRankFullName } from '../../game/mmr';
import { useLanguage } from '../../context/LanguageContext';
import RankEmblem from '../rank/RankEmblem';

interface Props {
  tier: number;
  division: number;
  level: number;
  xp: number;
  /** No placar apertado, o nome do rank fica só no brasão. */
  compact?: boolean;
}

/** Rank, nível e XP de uma pessoa. */
export default function UserStanding({ tier, division, level, xp, compact = false }: Props) {
  const { t } = useLanguage();
  const rank = formatRankFullName(tier, division, (family) => t(familyLabelKey(family)), t('divisionShort'));

  return (
    <span className="inline-flex min-w-0 items-center gap-1 text-[11px] font-bold leading-none">
      <RankEmblem tier={tier} size="xs" />
      {!compact && <span className="truncate">{rank}</span>}
      <span className="shrink-0 tabular-nums">{t('homeLevelShort', { n: level })}</span>
      <span className="shrink-0 tabular-nums opacity-70">{t('userXpShort', { n: xp })}</span>
    </span>
  );
}
