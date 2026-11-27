import { OnlineMatchPlayer, OnlineQueueType } from '../../types/online';
import RankEmblem from '../rank/RankEmblem';
import { useLanguage } from '../../context/LanguageContext';

interface Props {
  playlist: OnlineQueueType;
  isRanked: boolean;
  players: OnlineMatchPlayer[];
  selfActorKey: string;
  answeredActors: string[];
  answering: boolean;
}

export default function OnlineScoreboard({
  playlist,
  isRanked,
  players,
  selfActorKey,
  answeredActors,
  answering,
}: Props) {
  const { t } = useLanguage();

  if (playlist === 'doubles_2v2') {
    const blue = players.filter((p) => p.team === 0);
    const orange = players.filter((p) => p.team === 1);
    const blueScore = blue.reduce((acc, p) => acc + p.score, 0);
    const orangeScore = orange.reduce((acc, p) => acc + p.score, 0);

    return (
      <div className="grid grid-cols-2 gap-2">
        <div className="px-3 py-1.5 rounded-xl bg-[#38bdf815] border border-[#38bdf870] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[0.65rem] font-extrabold uppercase text-[#38bdf8]">{t('teamBlue')}</div>
            <div className="flex gap-2 text-xs text-white truncate">
              {blue.map((p) => (
                <span key={p.actorKey} className="truncate">
                  {p.displayName}
                  {answering && answeredActors.includes(p.actorKey) ? ' ✓' : ''}
                </span>
              ))}
            </div>
          </div>
          <span className="text-xl font-extrabold text-white tabular-nums">{blueScore}</span>
        </div>

        <div className="px-3 py-1.5 rounded-xl bg-[#fb923c15] border border-[#fb923c70] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[0.65rem] font-extrabold uppercase text-[#fb923c]">{t('teamOrange')}</div>
            <div className="flex gap-2 text-xs text-white truncate">
              {orange.map((p) => (
                <span key={p.actorKey} className="truncate">
                  {p.displayName}
                  {answering && answeredActors.includes(p.actorKey) ? ' ✓' : ''}
                </span>
              ))}
            </div>
          </div>
          <span className="text-xl font-extrabold text-white tabular-nums">{orangeScore}</span>
        </div>
      </div>
    );
  }

  const cols = players.length <= 2 ? 'grid-cols-2' : players.length <= 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3 sm:grid-cols-6';

  return (
    <div className={`grid ${cols} gap-1.5`}>
      {players.map((p) => {
        const isMe = p.actorKey === selfActorKey;
        const hasAnswered = answering && answeredActors.includes(p.actorKey);
        return (
          <div
            key={p.actorKey}
            className={`px-2.5 py-1 rounded-xl border flex items-center justify-between gap-1.5 ${
              isMe ? 'bg-[#4ff4f915] border-[#4ff4f970]' : 'bg-[#ffffff08] border-[#ffffff15]'
            }`}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              {isRanked ? (
                <RankEmblem tier={p.tierBefore} size="xs" />
              ) : (
                <span className="text-xs">{p.avatarUrl.startsWith('http') ? '🎧' : p.avatarUrl}</span>
              )}
              <span className="text-xs font-bold text-white truncate">{p.displayName}</span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {hasAnswered && <span className="text-[0.65rem] px-1 rounded bg-[#4ff4f930] text-[#4ff4f9]">✓</span>}
              <span className="text-sm font-extrabold text-white tabular-nums">{p.score}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
