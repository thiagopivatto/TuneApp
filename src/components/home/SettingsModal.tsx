import { DIFFICULTIES, Difficulty, GameMode } from '../../types/game';
import { getBaseTimeLimit } from '../../game/rules';
import { useLanguage } from '../../context/LanguageContext';
import type { TranslationKey } from '../../i18n/translations';
import { Button, Modal } from '../ui';
import ModePicker from './ModePicker';
import Segment from './Segment';
import { INPUT_CLASS } from './styles';
import { MARATHON_SECOND_OPTIONS, QUESTION_OPTIONS, StoredPrefs } from './prefs';

const DIFFICULTY_LABELS: Record<Difficulty, TranslationKey> = {
  easy: 'diff_easy',
  medium: 'diff_medium',
  hard: 'diff_hard',
};

const DIFFICULTY_DESCS: Record<Difficulty, TranslationKey> = {
  easy: 'diff_easy_desc',
  medium: 'diff_medium_desc',
  hard: 'diff_hard_desc',
};

const ROOM_MODES: GameMode[] = ['classic', 'artist'];

interface FieldsProps {
  prefs: StoredPrefs;
  onChange: (patch: Partial<StoredPrefs>) => void;
  /** Sala privada online: so classico/artista, sem nomes locais. */
  room?: boolean;
  /** Nomes ficam na aba local, para nao duplicar os campos. */
  hideNames?: boolean;
  /** Na home, o seletor de modo cresce ate a coluna ao lado. */
  fill?: boolean;
  /** O passo a passo já escolheu o modo. */
  hideMode?: boolean;
}

/** Modo, dificuldade, rodadas e, no duelo local, os nomes. Usado no modal e na sala. */
export function MatchSettingsFields({ prefs, onChange, room = false, hideNames = false, fill = false, hideMode = false }: FieldsProps) {
  const { t } = useLanguage();

  const mode: GameMode = room ? (prefs.mode === 'artist' ? 'artist' : 'classic') : prefs.mode;
  const versus = !room && prefs.multiplayer !== 'solo';
  const baseSeconds = Math.round(getBaseTimeLimit(mode, prefs.difficulty) / 1000);

  const setName = (index: 0 | 1, value: string) => {
    const names: [string, string] = [prefs.names[0], prefs.names[1]];
    names[index] = value;
    onChange({ names });
  };

  return (
    <div className={fill ? 'flex flex-col gap-2 xl:[@media(min-height:640px)]:h-full xl:[@media(min-height:640px)]:min-h-0' : 'flex flex-col gap-3'}>
        {!hideMode && (
        <section className={fill ? 'flex flex-col xl:[@media(min-height:640px)]:min-h-0 xl:[@media(min-height:640px)]:flex-1' : undefined}>
          <h3 className="mb-1 shrink-0 font-display text-[clamp(0.95rem,2vh,1.125rem)] font-bold">{t('stepMode')}</h3>
          <ModePicker
            value={mode}
            multiplayer={room ? 'solo' : prefs.multiplayer}
            modes={room ? ROOM_MODES : undefined}
            fill={fill}
            onChange={(next) => onChange({ mode: next })}
          />
        </section>
        )}

        <section>
          <h3 className="font-display text-lg font-bold mb-2">{t('difficulty')}</h3>
          <Segment<Difficulty>
            label={t('difficulty')}
            value={prefs.difficulty}
            onChange={(difficulty) => onChange({ difficulty })}
            options={DIFFICULTIES.map((value) => ({
              value,
              label: t(DIFFICULTY_LABELS[value]),
              hint: t(DIFFICULTY_DESCS[value]),
            }))}
          />
          <p className="mt-2 text-sm font-semibold text-ink/80 leading-snug">
            {t(DIFFICULTY_DESCS[prefs.difficulty])} ·{' '}
            {mode === 'marathon'
              ? t('marathonClock', { n: prefs.marathonSeconds })
              : t('timePerRound', { n: baseSeconds })}
          </p>
        </section>

        {mode === 'marathon' ? (
          <section>
            <h3 className="font-display text-lg font-bold mb-2">{t('marathonTime')}</h3>
            <Segment<number>
              label={t('marathonTime')}
              value={prefs.marathonSeconds}
              onChange={(marathonSeconds) =>
                onChange({ marathonSeconds: marathonSeconds as StoredPrefs['marathonSeconds'] })
              }
              options={MARATHON_SECOND_OPTIONS.map((value) => ({ value, label: `${value}s` }))}
            />
          </section>
        ) : mode !== 'survival' ? (
          <section>
            <h3 className="font-display text-lg font-bold mb-2">{t('questionsCount')}</h3>
            <Segment<number>
              label={t('questionsCount')}
              value={prefs.questionsCount}
              onChange={(questionsCount) => onChange({ questionsCount })}
              options={QUESTION_OPTIONS.map((value) => ({ value, label: `${value}` }))}
            />
          </section>
        ) : null}

        {versus && !hideNames && (
          <section>
            <h3 className="font-display text-lg font-bold mb-2">{t('pickPlayersLabel')}</h3>
            <div className="grid grid-cols-2 gap-2">
              {([0, 1] as const).map((index) => (
                <input
                  key={index}
                  value={prefs.names[index]}
                  maxLength={14}
                  placeholder={t(index === 0 ? 'player1' : 'player2')}
                  aria-label={t(index === 0 ? 'player1' : 'player2')}
                  onChange={(event) => setName(index, event.target.value)}
                  className={INPUT_CLASS}
                />
              ))}
            </div>
          </section>
        )}
    </div>
  );
}

interface Props extends FieldsProps {
  open: boolean;
  onClose: () => void;
}

/** Ajustes da partida local: os mesmos campos, dentro de um modal. */
export default function SettingsModal({ open, onClose, prefs, onChange, room = false }: Props) {
  const { t } = useLanguage();

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('stepSettings')}
      closeLabel={t('homeClose')}
      footer={
        <Button variant="green" size="lg" block onClick={onClose}>
          {t('saveSettings')}
        </Button>
      }
    >
      <MatchSettingsFields prefs={prefs} onChange={onChange} room={room} />
    </Modal>
  );
}
