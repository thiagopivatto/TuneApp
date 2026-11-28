import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import Chip from '../ui/Chip';

export interface OptionPick {
  playerId: number;
  answer: string | null;
}

interface Props {
  options: string[];
  eliminated: string[];
  disabled: boolean;
  revealed: boolean;
  correctAnswer: string;
  picks: OptionPick[];
  /** Rotulos de tecla por opcao (ex.: ["1"] ou ["A", "J"]). */
  keyLabels: string[][];
  /** Nomes curtos dos jogadores, usados quando ha mais de um. */
  playerTags: string[];
  onSelect: (option: string) => void;
}

/** Cor e forma por posicao (estilo Kahoot): vermelho, azul, amarelo e verde. */
const SLOTS = [
  { color: 'bg-candy-red text-white', shape: '▲' },
  { color: 'bg-candy-blue text-ink', shape: '◆' },
  { color: 'bg-candy-yellow text-ink', shape: '●' },
  { color: 'bg-candy-green text-ink', shape: '■' },
];

/** Grade 2x2 de respostas: botoes grandes e coloridos, com feedback claro ao revelar. */
export default function AnswerOptions({
  options,
  eliminated,
  disabled,
  revealed,
  correctAnswer,
  picks,
  keyLabels,
  playerTags,
  onSelect,
}: Props) {
  const reduceMotion = useReducedMotion();
  const fromPointer = useRef(false);
  const [hot, setHot] = useState<string | null>(null);

  useEffect(() => {
    fromPointer.current = false;
    setHot(null);
  }, [options, revealed]);

  const choose = (option: string, source: 'pointer' | 'click') => {
    if (disabled || revealed || eliminated.includes(option)) return;
    if (source === 'click' && fromPointer.current) {
      fromPointer.current = false;
      return;
    }
    if (source === 'pointer') fromPointer.current = true;
    setHot(option);
    onSelect(option);
  };

  return (
    <div
      className="grid grid-cols-2 auto-rows-fr gap-2 h-[clamp(7.5rem,23vh,13rem)] max-[320px]:grid-cols-1 max-[320px]:h-auto"
      role="group"
    >
      {options.map((option, index) => {
        const slot = SLOTS[index % SLOTS.length];
        const isEliminated = eliminated.includes(option);
        const isCorrect = revealed && option === correctAnswer;
        const optionPicks = picks.filter((p) => p.answer === option);
        const wrongPick = revealed && !isCorrect && optionPicks.length > 0;
        const isDisabled = disabled || revealed || isEliminated;
        const keys = keyLabels[index] ?? [];

        let style = slot.color;
        if (isCorrect) style = 'bg-candy-green text-ink ring-4 ring-white';
        else if (wrongPick) style = 'bg-candy-red text-white';
        else if (revealed) style = `${slot.color} opacity-40`;
        else if (isEliminated) style = `${slot.color} opacity-30 line-through`;
        else if (optionPicks.length > 0 || hot === option) style = `${slot.color} ring-4 ring-white`;

        return (
          <motion.button
            key={`${option}-${index}`}
            type="button"
            disabled={isDisabled}
            aria-pressed={optionPicks.length > 0 || hot === option}
            onPointerDown={(event) => {
              if (typeof event.button === 'number' && event.button !== 0) return;
              choose(option, 'pointer');
            }}
            onClick={() => choose(option, 'click')}
            initial={reduceMotion ? false : { opacity: 0, y: 14 }}
            animate={{
              opacity: 1,
              y: 0,
              x: wrongPick && !reduceMotion ? [0, -8, 8, -6, 6, -3, 0] : 0,
              scale: isCorrect && !reduceMotion ? [1, 1.05, 1] : 1,
            }}
            transition={{ delay: reduceMotion || revealed ? 0 : index * 0.05, duration: revealed ? 0.5 : 0.25 }}
            className={`relative min-h-[44px] min-w-0 flex items-center gap-2 px-3 text-left rounded-2xl border-[3px] border-ink shadow-pop-sm
              font-display font-semibold leading-tight select-none
              focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/80
              enabled:hover:brightness-105
              disabled:cursor-not-allowed ${style}`}
          >
            <span aria-hidden="true" className="shrink-0 text-lg leading-none">
              {isCorrect ? '✓' : wrongPick ? '✗' : slot.shape}
            </span>
            <span className="flex-1 min-w-0 text-[clamp(0.8rem,2vh,1.05rem)] line-clamp-2 break-words">{option}</span>
            {optionPicks.length > 0 && playerTags.length > 1 && (
              <span className="flex shrink-0 gap-1">
                {optionPicks.map((pick) => (
                  <Chip key={pick.playerId} tone={pick.playerId % 2 === 0 ? 'pink' : 'blue'}>
                    {playerTags[pick.playerId]}
                  </Chip>
                ))}
              </span>
            )}
            {keys.length > 0 && (
              <span className={`flex shrink-0 gap-1 ${keys.length > 1 ? '' : 'max-sm:hidden'}`}>
                {keys.map((label) => (
                  <kbd
                    key={label}
                    className="min-w-[1.5rem] h-6 px-1 flex items-center justify-center rounded-md border-2 border-ink bg-white/80 text-ink text-xs font-bold"
                  >
                    {label}
                  </kbd>
                ))}
              </span>
            )}
          </motion.button>
        );
      })}
    </div>
  );
}
