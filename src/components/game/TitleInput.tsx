import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useAnimationControls } from 'framer-motion';
import { maskTitle } from '../../game/text';
import { useLanguage } from '../../context/LanguageContext';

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
    <motion.form animate={controls} onSubmit={handleSubmit} className="space-y-[clamp(0.4rem,1.2vh,0.9rem)]">
      <div className="flex flex-wrap justify-center gap-x-4 gap-y-1.5" aria-label={t('qComplete')}>
        {words.map((word, wi) => (
          <div key={wi} className="flex gap-1">
            {word.map((item, ci) => (
              <span
                key={ci}
                className={`inline-flex items-center justify-center min-w-[1.1rem] h-[clamp(1.6rem,4.2vh,2.3rem)] px-0.5 rounded-md text-[clamp(0.9rem,2.4vh,1.25rem)] font-bold border-b-2 ${
                  revealed
                    ? 'border-[#6dff9c] text-[#6dff9c]'
                    : item.hidden
                      ? 'border-[#ffffff40] text-transparent'
                      : 'border-[#4ff4f9] text-[#4ff4f9]'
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
          className="flex-1 min-w-0 py-[clamp(0.45rem,1.4vh,0.8rem)] px-3 rounded-xl bg-[#ffffff08] border border-[#ffffff20] text-white placeholder-[#ffffff40]
            focus:outline-none focus:border-[#4ff4f9] focus:ring-2 focus:ring-[#4ff4f940] disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={disabled || revealed || !value.trim()}
          className="px-4 rounded-xl font-bold bg-gradient-to-r from-[#4ff4f9] to-[#4facff] text-[#0f1729]
            disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {t('submit')}
        </button>
      </div>

      <div className="flex items-center justify-center gap-2 text-xs text-[#ffffff80]" aria-live="polite">
        <span>{t('attempts')}</span>
        {Array.from({ length: maxAttempts }, (_, i) => (
          <span
            key={i}
            className={`w-2.5 h-2.5 rounded-full ${i < attemptsUsed ? 'bg-[#ff6b6b]' : 'bg-[#4ff4f9]'}`}
          />
        ))}
        {wrongSignal > 0 && !revealed && attemptsUsed < maxAttempts && (
          <span className="text-[#ffb27a]">· {t('tryAgain')}</span>
        )}
      </div>
    </motion.form>
  );
}
