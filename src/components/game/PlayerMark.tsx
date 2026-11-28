import RankEmblem from '../rank/RankEmblem';
import Avatar from '../ui/Avatar';

interface Props {
  avatar: string;
  level: number;
  tier: number;
  levelLabel: string;
}

/** Avatar com nível e brasão, pequeno, ao lado do nome na partida. */
export default function PlayerMark({ avatar, level, tier, levelLabel }: Props) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1">
      <Avatar value={avatar} size="sm" />
      <span className="flex flex-col items-start leading-none">
        <span className="text-[10px] font-bold tabular-nums">{levelLabel.replace('{n}', String(level))}</span>
        <RankEmblem tier={tier} size="xs" />
      </span>
    </span>
  );
}
