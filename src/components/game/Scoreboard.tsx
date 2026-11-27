import { PlayerState, RoundAnswer } from '../../game/gameReducer';
import { Multiplayer } from '../../types/game';
import { useLanguage } from '../../context/LanguageContext';

interface Props {
  players: PlayerState[];
  activePlayer: number;
  multiplayer: Multiplayer;
  answers: RoundAnswer[];
  /** Mostra a fase de resposta (para indicar quem ja respondeu no duelo). */
  answering: boolean;
}

const COLORS = [
  { border: 'border-[#4ff4f9]', text: 'text-[#4ff4f9]', bg: 'bg-[#4ff4f912]' },
  { border: 'border-[#ff6fb5]', text: 'text-[#ff6fb5]', bg: 'bg-[#ff6fb512]' },
];

export default function Scoreboard({ players, activePlayer, multiplayer, answers, answering }: Props) {
  const { t } = useLanguage();

  return (
    <div className="grid grid-cols-2 gap-2">
      {players.map((player) => {
        const color = COLORS[player.id % 2];
        const isActive = multiplayer === 'turns' && player.id === activePlayer && answering;
        const answered = answers.find((a) => a.playerId === player.id);

        return (
          <div
            key={player.id}
            className={`rounded-xl border-2 px-3 py-1 transition-all ${color.bg} ${
              isActive ? `${color.border} shadow-[0_0_16px_rgba(79,244,249,0.25)]` : 'border-[#ffffff12]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className={`font-bold truncate ${color.text}`}>{player.name}</span>
              {multiplayer === 'turns' && isActive && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-[#ffffff18] text-white">{t('yourTurn')}</span>
              )}
              {multiplayer === 'duel' && answering && answered && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-[#ffffff18] text-white">
                  {answered.correct ? '✓' : '✗'}
                </span>
              )}
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-xl font-extrabold text-white tabular-nums">{player.score}</span>
              {player.combo >= 2 && (
                <span className="text-xs text-[#ffb27a]">
                  🔥 {player.combo}
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
