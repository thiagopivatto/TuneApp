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
    <motion.div
      initial={reduceMotion ? false : { opacity: 0, scale: 0.94 }}
      animate={{ opacity: 1, scale: 1 }}
      className="p-2.5 rounded-2xl bg-[#0b1020]/90 border border-[#4ff4f940] flex items-center gap-3"
    >
      <motion.div
        initial={promotedTier || newlyPlaced ? { scale: 0.5, rotate: -15 } : false}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 14 }}
      >
        <RankEmblem tier={tierAfter} size="md" />
      </motion.div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="font-extrabold text-white text-sm truncate">{rankTitle}</span>
          <span
            className={`text-xs font-extrabold tabular-nums px-2 py-0.5 rounded-full ${
              delta >= 0 ? 'bg-[#6dff9c25] text-[#6dff9c]' : 'bg-[#ff6b6b25] text-[#ff8a8a]'
            }`}
          >
            {mmrAfter} MMR ({delta >= 0 ? '+' : '-'}
            {animatedDelta})
          </span>
        </div>

        {tierAfter === 0 ? (
          <div className="text-xs text-[#cbd5e1] mt-0.5">
            {t('placementProgress', { n: Math.min(PLACEMENT_MATCHES, matchesPlayedAfter), total: PLACEMENT_MATCHES })}
          </div>
        ) : (
          <div className="mt-1 h-1.5 rounded-full bg-[#ffffff15] overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#4ff4f9] to-[#9c6fff] transition-all duration-700"
              style={{ width: `${barPct}%` }}
            />
          </div>
        )}

        <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[0.7rem]">
          {(newlyPlaced || promotedTier) && (
            <span className="font-extrabold text-[#ffd166] uppercase tracking-wider">
              ★ {newlyPlaced ? t('rankPlaced') : t('rankPromoted')}
            </span>
          )}
          {promotedDiv && !promotedTier && (
            <span className="font-bold text-[#4ff4f9]">{t('divisionUp')}</span>
          )}
          {demotedTier && <span className="font-bold text-[#ff8a8a]">{t('rankDemoted')}</span>}

          <span className="text-[#ffffff90] ml-auto">
            {t('seasonRewardShort')}: {t(familyLabelKey(SEASON_REWARD_FAMILIES[rewardLvl] ?? 'unranked'))}
            {rewardLvl < 8 && ` (${rewardWins}/10 → ${t(familyLabelKey(nextRewardFamily))})`}
          </span>
        </div>
      </div>
    </motion.div>
  );
}
