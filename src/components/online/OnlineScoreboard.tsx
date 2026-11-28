import { OnlineMatchPlayer, OnlineQueueType } from '../../types/online';
import { useLanguage } from '../../context/LanguageContext';
import UserStanding from '../game/UserStanding';
import Avatar from '../ui/Avatar';

interface Props {
  playlist: OnlineQueueType;
  players: OnlineMatchPlayer[];
  selfActorKey: string;
  answeredActors: string[];
  answering: boolean;
  selfLevel?: number;
  selfTier?: number;
  selfXp?: number;
  selfDivision?: number;
}

/** Selo "ja respondeu". */
function AnsweredBadge() {
  return (
    <span
      data-testid="answered-badge"
      className="shrink-0 w-5 h-5 flex items-center justify-center rounded-full border-2 border-ink bg-candy-green text-ink text-xs font-bold leading-none"
    >
      ✓
    </span>
  );
}

/** Placar online: avatar, nível e rank ao lado do nome (1v1, 2v2 ou arena de 2 a 10). */
export default function OnlineScoreboard({
  playlist,
  players,
  selfActorKey,
  answeredActors,
  answering,
  selfLevel = 1,
  selfTier = 0,
  selfXp = 0,
  selfDivision = 0,
}: Props) {
  const { t } = useLanguage();

  if (playlist === 'doubles_2v2') {
    const teams = [
      { label: t('teamBlue'), color: 'bg-candy-blue text-ink', members: players.filter((p) => p.team === 0) },
      { label: t('teamOrange'), color: 'bg-candy-orange text-ink', members: players.filter((p) => p.team === 1) },
    ];

    return (
      <div className="grid grid-cols-2 gap-2">
        {teams.map((team) => (
          <div
            key={team.label}
            className={`min-w-0 flex items-center justify-between gap-2 px-3 py-1 rounded-2xl border-[3px] border-ink shadow-pop-sm ${team.color}`}
          >
            <div className="min-w-0">
              <div className="font-display text-xs font-bold uppercase">{team.label}</div>
              <div className="flex gap-2 text-xs font-semibold">
                {team.members.map((p) => {
                  const isMe = p.actorKey === selfActorKey;
                  return (
                  <span key={p.actorKey} className="inline-flex min-w-0 items-center gap-1">
                    <Avatar value={p.avatarUrl} size="sm" />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate">
                        {p.displayName}
                        {answering && answeredActors.includes(p.actorKey) ? ' ✓' : ''}
                      </span>
                      <UserStanding
                        compact
                        tier={isMe ? selfTier || p.tierBefore : p.tierBefore}
                        division={isMe ? selfDivision || p.divBefore : p.divBefore}
                        level={isMe ? selfLevel : p.level}
                        xp={isMe ? selfXp : p.xp}
                      />
                    </span>
                  </span>
                  );
                })}
              </div>
            </div>
            <span className="font-display text-2xl font-bold tabular-nums">
              {team.members.reduce((acc, p) => acc + p.score, 0)}
            </span>
          </div>
        ))}
      </div>
    );
  }

  const cols =
    players.length <= 2
      ? 'grid-cols-2'
      : players.length === 3
        ? 'grid-cols-3'
        : players.length === 4
          ? 'grid-cols-2 sm:grid-cols-4'
          : 'grid-cols-3 sm:grid-cols-6';

  return (
    <div className={`grid ${cols} gap-2`}>
      {players.map((p) => {
        const isMe = p.actorKey === selfActorKey;
        const hasAnswered = answering && answeredActors.includes(p.actorKey);
        return (
          <div
            key={p.actorKey}
            className={`min-w-0 flex items-center gap-2 px-2 py-1 rounded-2xl border-[3px] border-ink shadow-pop-sm ${
              isMe ? 'bg-candy-yellow text-ink' : 'bg-white text-ink'
            }`}
          >
            <Avatar value={p.avatarUrl} size="sm" />
            <div className="min-w-0 flex-1 leading-tight">
              <div className="text-xs font-bold truncate">{p.displayName}</div>
              <UserStanding
                compact
                tier={isMe ? selfTier || p.tierBefore : p.tierBefore}
                division={isMe ? selfDivision || p.divBefore : p.divBefore}
                level={isMe ? selfLevel : p.level}
                xp={isMe ? selfXp : p.xp}
              />
              <div className="font-display text-lg font-bold tabular-nums">{p.score}</div>
            </div>
            {hasAnswered && <AnsweredBadge />}
          </div>
        );
      })}
    </div>
  );
}
