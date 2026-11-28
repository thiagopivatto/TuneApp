import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useAnimationControls } from 'framer-motion';
import { maskTitle } from '../../game/text';
import { useLanguage } from '../../context/LanguageContext';
import Button from '../ui/Button';

interface Props {
  title: string;
  /** 0..1: quanto do tempo ja passou (revela letras gradualmente). */
  progress: number;
  seedKey: string;
  disabled: boolean;
  revealed: boolean;
  attemptsUsed: number;
  maxAttempts: number;
  /** Incrementa a cada tentativa errada para disparar a animacao de tremor. */
  wrongSignal: number;
  onSubmit: (text: string) => void;
}

/** Modo "complete": dica de letras, caixa grande para digitar e tentativas em coracoes. */
export default function TitleInput({
  title,
  progress,
  seedKey,
  disabled,
  revealed,
  attemptsUsed,
  maxAttempts,
  wrongSignal,
  onSubmit,
}: Props) {
  const { t } = useLanguage();
  const [value, setValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const controls = useAnimationControls();

  // Mascara estavel por rodada; so recalcula quando o progresso muda de verdade.
  const stepped = Math.round(progress * 40) / 40;
  const masked = useMemo(() => maskTitle(title, stepped, seedKey), [title, stepped, seedKey]);

  useEffect(() => {
    setValue('');
    inputRef.current?.focus();
  }, [seedKey]);

  useEffect(() => {
    if (wrongSignal > 0) {
      void controls.start({ x: [0, -10, 10, -8, 8, -4, 0], transition: { duration: 0.45 } });
      setValue('');
      inputRef.current?.focus();
    }
  }, [wrongSignal, controls]);

  useEffect(() => {
    if (!disabled && !revealed) inputRef.current?.focus();
  }, [disabled, revealed]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const text = value.trim();
    if (!text || disabled || revealed) return;
    onSubmit(text);
  };

  const words: { char: string; hidden: boolean }[][] = [[]];
  masked.forEach((item) => {
    if (item.char === ' ') words.push([]);
    else words[words.length - 1].push(item);
  });

  return (
    <motion.form animate={controls} onSubmit={handleSubmit} className="flex flex-col gap-2">
      <div className="flex flex-wrap justify-center gap-x-3 gap-y-1" role="group" aria-label={t('qComplete')}>
        {words.map((word, wi) => (
          <div key={wi} className="flex gap-1">
            {word.map((item, ci) => (
              <span
                key={ci}
                className={`inline-flex items-center justify-center w-[1.4rem] h-[1.8rem] rounded-md border-2 border-ink font-display text-base font-bold leading-none ${
                  revealed
                    ? 'bg-candy-green text-ink'
                    : item.hidden
                      ? 'bg-white/30 text-transparent'
                      : 'bg-white text-ink'
                }`}
              >
                {item.hidden && !revealed ? '_' : item.char}
              </span>
            ))}
          </div>
        ))}
      </div>

      <div className="flex gap-2">
        <input
          ref={inputRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          disabled={disabled || revealed}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder={t('typeTitle')}
          aria-label={t('typeTitle')}
          className="flex-1 min-w-0 h-[3.25rem] px-4 rounded-2xl border-[3px] border-ink bg-white text-ink font-display text-lg font-semibold
            placeholder:font-sans placeholder:font-normal placeholder:text-grape-300
            focus:outline-none focus:ring-4 focus:ring-candy-yellow disabled:opacity-60"
        />
        <Button type="submit" variant="green" size="lg" disabled={disabled || revealed || !value.trim()}>
          {t('submit')}
        </Button>
      </div>

      <div className="flex items-center justify-center gap-2 text-xs font-bold text-white" aria-live="polite">
        <span>{t('attempts')}</span>
        <span className="sr-only">
          {Math.max(0, maxAttempts - attemptsUsed)}/{maxAttempts}
        </span>
        {Array.from({ length: maxAttempts }, (_, i) => (
          <span
            key={i}
            data-testid="attempt-heart"
            aria-hidden="true"
            className={`text-base leading-none ${i < attemptsUsed ? 'opacity-30 grayscale' : ''}`}
          >
            ❤️
          </span>
        ))}
        {wrongSignal > 0 && !revealed && attemptsUsed < maxAttempts && (
          <span className="text-candy-yellow">· {t('tryAgain')}</span>
        )}
      </div>
    </motion.form>
  );
}
