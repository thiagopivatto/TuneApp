import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { fetchFriendsList } from '../../services/profile';
import type { FriendEntry, PlayerRating } from '../../types/online';
import RankList, { type RankListItem } from './RankList';
import StatsSection from './StatsSection';

/** Melhor classificação entre as listas (maior tier, depois maior MMR) - a mesma regra usada para os amigos. */
function bestMmr(ratings: PlayerRating[]): number {
  let best: PlayerRating | null = null;
  for (const rating of ratings) {
    if (!best || rating.tier > best.tier || (rating.tier === best.tier && rating.mmr > best.mmr)) best = rating;
  }
  return best?.mmr ?? 0;
}

/** Ranking entre amigos (por MMR), incluindo você. Só aparece para quem tem conta. */
export default function FriendsRankSection() {
  const auth = useAuth();
  const { t } = useLanguage();
  const [friends, setFriends] = useState<FriendEntry[]>([]);
  const userId = auth.user?.id ?? null;

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void fetchFriendsList(userId)
      .catch(() => [] as FriendEntry[])
      .then((list) => {
        if (!cancelled) setFriends(list);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (auth.isGuest || !userId) return null;

  const rows: { key: string; title: string; mmr: number }[] = friends
    .filter((friend) => friend.status === 'accepted')
    .map((friend) => ({ key: friend.profile.id, title: friend.profile.displayName, mmr: friend.mmr ?? 0 }));
  rows.push({ key: userId, title: `${auth.displayName} (${t('you')})`, mmr: bestMmr(Object.values(auth.ratings)) });
  rows.sort((a, b) => b.mmr - a.mmr);

  const items: RankListItem[] = rows.map((row) => ({ key: row.key, title: row.title, value: `${row.mmr} MMR` }));

  return (
    <StatsSection id="stat-friends-rank" title={t('socialRank')}>
      {rows.length === 1 && <p className="text-sm font-semibold opacity-70">{t('friendsRankEmpty')}</p>}
      <RankList items={items} />
    </StatsSection>
  );
}
