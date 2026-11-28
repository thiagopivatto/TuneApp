import { motion, useReducedMotion } from 'framer-motion';
import {
  PLACEMENT_MATCHES,
  SEASON_REWARD_FAMILIES,
  familyLabelKey,
  formatRankFullName,
  getTierProgress,
} from '../../game/mmr';
import { useCountUp } from '../../game/useCountUp';
import { OnlineMatchPlayer } from '../../types/online';
import { useLanguage } from '../../context/LanguageContext';
import { Card, Chip } from '../ui';
import RankEmblem from './RankEmblem';

interface Props {
  player: OnlineMatchPlayer;
  matchesPlayedAfter: number;
}

export default function RankProgressBanner({ player, matchesPlayedAfter }: Props) {
  const { t } = useLanguage();
  const reduceMotion = useReducedMotion();

  const mmrBefore = player.mmrBefore;
  const mmrAfter = player.mmrAfter ?? mmrBefore;
  const delta = mmrAfter - mmrBefore;
  const tierBefore = player.tierBefore;
  const tierAfter = player.tierAfter ?? tierBefore;
  const divBefore = player.divBefore;
  const divAfter = player.divAfter ?? divBefore;

  const animatedDelta = useCountUp(Math.abs(delta), 900, !reduceMotion);
  const promotedTier = tierBefore > 0 && tierAfter > tierBefore;
  const demotedTier = tierBefore > 0 && tierAfter > 0 && tierAfter < tierBefore;
  const promotedDiv = tierAfter === tierBefore && tierAfter > 0 && divAfter > divBefore;
  const newlyPlaced = tierBefore === 0 && tierAfter > 0;

  const rewardLvl = player.rewardLevelAfter ?? 0;
  const rewardWins = player.rewardWinsAfter ?? 0;
  const nextRewardFamily = SEASON_REWARD_FAMILIES[Math.min(8, rewardLvl + 1)] ?? 'ssl';

  const rankTitle = formatRankFullName(
    tierAfter,
    divAfter,
    (fam) => t(familyLabelKey(fam)),
    t('divisionShort')
  );

  const barPct = Math.round(getTierProgress(mmrAfter, tierAfter) * 100);

  return (
    <motion.div initial={reduceMotion ? false : { opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }}>
      <Card tone="white" className="flex items-center gap-3 !p-3">
        <motion.div
          initial={promotedTier || newlyPlaced ? { scale: 0.5, rotate: -15 } : false}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 14 }}
        >
          <RankEmblem tier={tierAfter} size="md" />
        </motion.div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-base font-bold truncate">{rankTitle}</span>
            <Chip tone={delta >= 0 ? 'green' : 'pink'} className="shrink-0 tabular-nums">
              {mmrAfter} MMR ({delta >= 0 ? '+' : '-'}
              {animatedDelta})
            </Chip>
          </div>

          {tierAfter === 0 ? (
            <div className="text-xs font-semibold opacity-70 mt-1">
              {t('placementProgress', { n: Math.min(PLACEMENT_MATCHES, matchesPlayedAfter), total: PLACEMENT_MATCHES })}
            </div>
          ) : (
            <div
              role="progressbar"
              aria-label={rankTitle}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={barPct}
              className="mt-1.5 h-3 rounded-full border-2 border-ink bg-grape-100 overflow-hidden"
            >
              <div className="h-full bg-candy-green transition-all duration-700" style={{ width: `${barPct}%` }} />
            </div>
          )}

          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
            {(newlyPlaced || promotedTier) && (
              <Chip tone="yellow" className="uppercase tracking-wide">
                ★ {newlyPlaced ? t('rankPlaced') : t('rankPromoted')}
              </Chip>
            )}
            {promotedDiv && !promotedTier && <Chip tone="blue">{t('divisionUp')}</Chip>}
            {demotedTier && <Chip tone="pink">{t('rankDemoted')}</Chip>}

            <span className="font-semibold opacity-70 ml-auto">
              {t('seasonRewardShort')}: {t(familyLabelKey(SEASON_REWARD_FAMILIES[rewardLvl] ?? 'unranked'))}
              {rewardLvl < 8 && ` (${rewardWins}/10 → ${t(familyLabelKey(nextRewardFamily))})`}
            </span>
          </div>
        </div>
      </Card>
    </motion.div>
  );
}
