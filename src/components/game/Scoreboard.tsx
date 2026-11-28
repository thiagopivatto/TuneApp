import { PlayerState, RoundAnswer } from '../../game/gameReducer';
import { Multiplayer } from '../../types/game';
import { useLanguage } from '../../context/LanguageContext';
import PlayerMark from './PlayerMark';

interface Props {
  players: PlayerState[];
  activePlayer: number;
  multiplayer: Multiplayer;
  answers: RoundAnswer[];
  /** Mostra a fase de resposta (para indicar quem esta respondendo / ja respondeu). */
  answering: boolean;
  /** Nível e rank da conta, ao lado do primeiro jogador. */
  mark?: { avatar: string; level: number; tier: number } | null;
}

// Jogador 1 rosa (teclas 1-4), jogador 2 azul (teclas 6-9).
const COLORS = ['bg-candy-pink text-white', 'bg-candy-blue text-ink'];
const DUEL_KEY_LABELS = ['1 2 3 4', '6 7 8 9'];

/** Dois cartoes de jogador (rosa e azul) com nome, pontos e estado da rodada. */
export default function Scoreboard({ players, activePlayer, multiplayer, answers, answering, mark = null }: Props) {
  const { t } = useLanguage();

  return (
    <div className="grid grid-cols-2 gap-2">
      {players.map((player) => {
        const answered = answers.find((a) => a.playerId === player.id);
        const isTurn = multiplayer === 'turns' && player.id === activePlayer && answering;
        // No duelo todos respondem ao mesmo tempo: quem ainda nao respondeu esta "em jogo".
        const isDueling = multiplayer === 'duel' && answering && !answered;
        const highlighted = isTurn || isDueling;
        const dimmed = multiplayer === 'turns' && answering && !isTurn;

        return (
          <div
            key={player.id}
            className={`min-w-0 rounded-2xl border-[3px] border-ink px-3 py-1 shadow-pop-sm transition-all ${
              COLORS[player.id % 2]
            } ${highlighted ? 'ring-4 ring-white' : ''} ${dimmed ? 'opacity-70' : ''}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex min-w-0 items-center gap-1.5">
                {mark && player.id === 0 && (
                  <PlayerMark avatar={mark.avatar} level={mark.level} tier={mark.tier} levelLabel={t('homeLevelShort')} />
                )}
                <span className="font-display font-semibold truncate">{player.name}</span>
              </span>
              {isTurn && (
                <span className="shrink-0 px-2 rounded-full border-2 border-ink bg-white text-ink text-xs font-bold">
                  {t('yourTurn')}
                </span>
              )}
              {multiplayer === 'duel' && answering && answered && (
                <span className="shrink-0 px-2 rounded-full border-2 border-ink bg-white text-ink text-xs font-bold">
                  {answered.correct ? '✓' : '✗'}
                </span>
              )}
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-display text-2xl font-bold leading-tight tabular-nums">{player.score}</span>
              {multiplayer === 'duel' && (
                <span className="text-xs font-bold tracking-widest">{DUEL_KEY_LABELS[player.id] ?? ''}</span>
              )}
              {player.combo >= 2 && <span className="text-xs font-bold">🔥 {player.combo}</span>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
