import { useMemo, useState } from 'react';
import { useLanguage, type TranslationKey } from '../../context/LanguageContext';
import HistoryScreen from '../history/HistoryScreen';
import { useGameHistory } from '../../hooks/useGameHistory';
import { computeStats } from '../../game/stats';
import type { ArtistStat, GroupStat } from '../../types/history';
import { formatNumber, formatSeconds } from '../history/format';
import LoadingSpinner from '../LoadingSpinner';
import { EmptyState, ScreenHeader, StatTile } from '../ui';
import { formatDuration } from './chartMath';
import DayBarsChart from './DayBarsChart';
import FriendsRankSection from './FriendsRankSection';
import PercentBars, { type PercentBarItem } from './PercentBars';
import RankList, { type RankListItem } from './RankList';
import ScoreTrendChart from './ScoreTrendChart';
import StatsSection from './StatsSection';

const DASH = '-';

interface Props {
  onBack: () => void;
  /** Abre direto o histórico, com esta partida em destaque. */
  initialEntryId?: string | null;
  /** No fim de partida, voltar do detalhe retorna ao placar. */
  closeDetailToParent?: boolean;
}

/** Estatisticas do jogador calculadas a partir de todo o historico de partidas. */
export default function StatsScreen({ onBack, initialEntryId = null, closeDetailToParent = false }: Props) {
  const { t, language } = useLanguage();
  const [showingHistory, setShowingHistory] = useState(initialEntryId !== null);
  const [detailOpen, setDetailOpen] = useState(initialEntryId !== null);
  const { entries, loading } = useGameHistory();
  const stats = useMemo(() => (entries.length > 0 ? computeStats(entries) : null), [entries]);

  const leave = () => {
    if (showingHistory && !closeDetailToParent) {
      setShowingHistory(false);
      return;
    }
    onBack();
  };

  const header = (
    <div className="shrink-0 w-full max-w-[64rem] mx-auto">
      <ScreenHeader
        title={showingHistory ? t('histTitle') : t('statTitle')}
        onBack={leave}
        backLabel={t('back')}
        right={
          showingHistory ? undefined : (
            <button
              type="button"
              onClick={() => setShowingHistory(true)}
              className="h-11 rounded-2xl border-[3px] border-ink bg-white px-3 font-display text-sm font-bold text-ink shadow-pop-sm"
            >
              {t('homeHistory')}
            </button>
          )
        }
      />
    </div>
  );

  const num = (n: number) => formatNumber(n, language);
  const seconds = (ms: number | null) => (ms === null ? DASH : formatSeconds(ms));
  const groupItems = (groups: GroupStat[], labelKey: (key: string) => string): PercentBarItem[] =>
    groups.map((group) => ({
      key: group.key,
      label: labelKey(group.key),
      percent: group.accuracy,
      detail: t('statGamesCount', { n: group.games }),
    }));
  const artistItems = (artists: ArtistStat[], value: (artist: ArtistStat) => string): RankListItem[] =>
    artists.map((artist) => ({
      key: artist.name,
      title: artist.name,
      subtitle: t('statPlaysCount', { n: artist.plays }),
      value: value(artist),
    }));

  let body;
  if (!stats) {
    body = loading ? (
      <div role="status" className="flex flex-col items-center justify-center gap-2 py-16 text-white">
        <LoadingSpinner size="large" />
        <p className="font-display text-lg font-bold text-outline">{t('statLoading')}</p>
      </div>
    ) : (
      <div className="rounded-3xl border-[3px] border-ink bg-paper shadow-pop">
        <EmptyState icon="📊" title={t('statEmptyTitle')} hint={t('statEmptyHint')} />
      </div>
    );
  } else {
    body = (
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          <StatTile tone="yellow" icon="🎮" label={t('statGames')} value={num(stats.games)} />
          <StatTile tone="green" icon="🏆" label={t('statWins')} value={num(stats.wins)} />
          <StatTile tone="blue" icon="🎯" label={t('accuracy')} value={`${Math.round(stats.accuracy)}%`} />
          <StatTile tone="pink" icon="⭐" label={t('statBestScore')} value={num(stats.bestScore)} />
          <StatTile icon="📈" label={t('statAvgScore')} value={num(Math.round(stats.avgScore))} />
          <StatTile icon="⏱️" label={t('statAvgTime')} value={seconds(stats.avgMs)} />
          <StatTile icon="⚡" label={t('statFastest')} value={seconds(stats.fastestMs)} />
          <StatTile icon="🔥" label={t('bestCombo')} value={num(stats.bestCombo)} />
          <StatTile icon="📅" label={t('statStreak')} value={num(stats.streakDays)} />
          <StatTile icon="⌛" label={t('statTimePlayed')} value={formatDuration(stats.timePlayedMs)} />
          <StatTile icon="💯" label={t('statPerfect')} value={num(stats.perfectGames)} />
          <StatTile icon="💔" label={t('statLosses')} value={num(stats.losses)} />
          <StatTile icon="🤝" label={t('statDraws')} value={num(stats.draws)} />
          <StatTile icon="🎵" label={t('statRounds')} value={num(stats.roundsPlayed)} />
          <StatTile icon="✅" label={t('statRoundsCorrect')} value={num(stats.roundsCorrect)} />
          <StatTile
            icon="🏅"
            label={t('statWinRate')}
            value={stats.games > 0 ? `${Math.round((stats.wins / stats.games) * 100)}%` : '0%'}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
          <StatsSection id="stat-last7" title={t('statLast7')}>
            <DayBarsChart days={stats.last7Days} />
          </StatsSection>

          {stats.scoreTrend.length > 0 && (
            <StatsSection id="stat-trend" title={t('statTrend')}>
              <ScoreTrendChart trend={stats.scoreTrend} />
            </StatsSection>
          )}

          {stats.byKind.length > 0 && (
            <StatsSection id="stat-kind" title={t('statByKind')}>
              <PercentBars
                items={groupItems(stats.byKind, (key) =>
                  key === 'local_versus' ? t('histFilterVersus') : key === 'online' ? t('histFilterOnline') : t('histFilterSolo')
                )}
              />
            </StatsSection>
          )}

          {stats.byMode.length > 0 && (
            <StatsSection id="stat-mode" title={t('statByMode')}>
              <PercentBars items={groupItems(stats.byMode, (key) => t(`mode_${key}` as TranslationKey))} />
            </StatsSection>
          )}

          {stats.byDifficulty.length > 0 && (
            <StatsSection id="stat-diff" title={t('statByDifficulty')}>
              <PercentBars items={groupItems(stats.byDifficulty, (key) => t(`diff_${key}` as TranslationKey))} />
            </StatsSection>
          )}

          {stats.topArtists.length > 0 && (
            <StatsSection id="stat-top-artists" title={t('statTopArtists')}>
              <RankList items={artistItems(stats.topArtists, (artist) => `${Math.round(artist.accuracy)}%`)} />
            </StatsSection>
          )}

          {stats.bestArtists.length > 0 && (
            <StatsSection id="stat-best-artists" title={t('statBestArtists')}>
              <RankList items={artistItems(stats.bestArtists, (artist) => `${Math.round(artist.accuracy)}%`)} />
            </StatsSection>
          )}

          {stats.hardestTracks.length > 0 && (
            <StatsSection id="stat-hardest" title={t('statHardest')}>
              <RankList
                items={stats.hardestTracks.map((track) => ({
                  key: track.trackId,
                  title: track.title,
                  subtitle: track.artist,
                  value: t('statMissesCount', { n: track.misses }),
                  image: track.cover,
                }))}
              />
            </StatsSection>
          )}

          {stats.topSources.length > 0 && (
            <StatsSection id="stat-sources" title={t('statTopSources')}>
              <RankList
                items={stats.topSources.map((source) => ({
                  key: source.name,
                  title: source.name,
                  value: t('statGamesCount', { n: source.games }),
                }))}
              />
            </StatsSection>
          )}

          {stats.byDecade.length > 0 && (
            <StatsSection id="stat-decades" title={t('statDecades')}>
              <PercentBars
                items={stats.byDecade.map((decade) => ({
                  key: decade.decade,
                  label: decade.decade,
                  percent: decade.accuracy,
                  detail: t('statPlaysCount', { n: decade.plays }),
                }))}
              />
            </StatsSection>
          )}

          {stats.online.games > 0 && (
            <StatsSection id="stat-online" title={t('statOnline')}>
              <div className="grid grid-cols-3 gap-3">
                <StatTile tone="blue" label={t('statOnlineGames')} value={num(stats.online.games)} />
                <StatTile tone="green" label={t('statWins')} value={num(stats.online.wins)} />
                <StatTile
                  tone="yellow"
                  label={t('statBestPlace')}
                  value={stats.online.bestPlacement === null ? DASH : `#${stats.online.bestPlacement}`}
                />
              </div>
            </StatsSection>
          )}
        </div>
      </div>
    );
  }

  if (showingHistory) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        {!detailOpen && header}
        <div className="min-h-0 flex-1">
          <HistoryScreen
            embedded
            onBack={leave}
            initialEntryId={initialEntryId}
            closeDetailToParent={closeDetailToParent}
            onDetailChange={setDetailOpen}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="bento-screen h-full flex flex-col">
      {header}
      <div className="scroll-y flex-1 min-h-0 px-3 sm:px-5 pb-4">
        <div className="mx-auto flex w-full max-w-[64rem] flex-col gap-4">
          {body}
          <FriendsRankSection />
        </div>
      </div>
    </div>
  );
}
