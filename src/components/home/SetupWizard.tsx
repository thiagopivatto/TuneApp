import { useEffect, useState } from 'react';
import { GameMode, Source } from '../../types/game';
import type { MusicTaste } from '../../types/online';
import { useLanguage } from '../../context/LanguageContext';
import type { TranslationKey } from '../../i18n/translations';
import ModePicker from './ModePicker';
import MusicPicker from './MusicPicker';
import PlayButton from './PlayButton';
import SettingsCard from './SettingsCard';
import SourceDetails from './SourceDetails';
import WideLayout from './WideLayout';
import type { StoredPrefs } from './prefs';

type Step = 'mode' | 'music' | 'setup';

interface Props {
  prefs: StoredPrefs;
  onChange: (patch: Partial<StoredPrefs>) => void;
  taste: MusicTaste;
  isLoading: boolean;
  /** Criar sala: o último passo inclui o teto de jogadores. */
  room?: boolean;
  /** Sala já aberta: o anfitrião muda a partida sem perder o código nem os jogadores. */
  lobbyEdit?: boolean;
  /** Tipo de música já escolhido (ex.: o da sala aberta). */
  initialSource?: Source | null;
  /** Modos oferecidos (padrão: todos). */
  modes?: GameMode[];
  onStart: (source: Source) => void;
  onOpenProfile: () => void;
}

function useWideScreen(): boolean {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(min-width: 1024px)');
    const apply = () => setWide(query.matches);
    apply();
    query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, []);
  return wide;
}

const STEPS: Step[] = ['mode', 'music', 'setup'];

const STEP_LABEL: Record<Step, TranslationKey> = {
  mode: 'stepMode',
  music: 'musicType',
  setup: 'stepSettings',
};

/** Computador: bento com modo, tipo e ajustes à vista; celular: 1 modo, 2 tipo e 3 ajustes. */
export default function SetupWizard({
  prefs,
  onChange,
  taste,
  isLoading,
  room = false,
  lobbyEdit = false,
  initialSource = null,
  modes,
  onStart,
  onOpenProfile,
}: Props) {
  const { t } = useLanguage();
  const wide = useWideScreen();
  const [step, setStep] = useState<Step>('mode');
  const [source, setSource] = useState<Source | null>(initialSource);
  const [detailsOpen, setDetailsOpen] = useState(false);

  const marathon = prefs.mode === 'marathon';
  const summary = [
    t(`mode_${prefs.mode}` as TranslationKey),
    source?.name ?? t('stepSource'),
    marathon ? t('marathonClock', { n: prefs.marathonSeconds }) : t(`diff_${prefs.difficulty}` as TranslationKey),
  ].join(' · ');
  const playLabel = isLoading ? '🎵' : lobbyEdit ? t('lobbyEditDone') : room ? t('homeCreateRoom') : t('pickPlay');

  const playButton = (
    <PlayButton
      variant={wide ? 'hero' : 'bar'}
      disabled={!source || isLoading}
      title={source ? undefined : t('playLabelNeedSource')}
      onClick={() => source && onStart(source)}
    >
      {playLabel}
    </PlayButton>
  );

  const musicPicker = (
    <MusicPicker
      embedded
      deferConfirm
      searchLarge={wide}
      prefs={prefs}
      onPrefsChange={onChange}
      taste={taste}
      isLoading={isLoading}
      initialSource={source}
      onBack={() => setStep('mode')}
      onConfirm={() => {
        if (!wide) setStep('setup');
      }}
      onSourceChange={setSource}
      onOpenProfile={onOpenProfile}
    />
  );

  const detailsModal = detailsOpen && source && (
    <SourceDetails source={source} mode={prefs.mode} onClose={() => setDetailsOpen(false)} />
  );

  if (wide) {
    return (
      <div className="relative flex min-h-0 flex-1 flex-col gap-2">
        {detailsModal}
        <WideLayout
          modeTitle={t('stepMode')}
          musicTitle={t('musicType')}
          settingsTitle={t('stepSettings')}
          modes={
            <ModePicker
              list
              value={prefs.mode}
              multiplayer="solo"
              modes={modes}
              onChange={(mode) => onChange({ mode })}
            />
          }
          music={musicPicker}
          settings={
            <SettingsCard
              wide
              stacked
              bare
              prefs={prefs}
              onChange={onChange}
              room={room}
              lobbyEdit={lobbyEdit}
            />
          }
          match={
            <>
              <p className="min-w-0 flex-1 truncate font-display text-sm font-bold" data-testid="match-summary">
                {summary}
              </p>
              {source && (
                <button
                  type="button"
                  aria-label={t('sourceDetails')}
                  onClick={() => setDetailsOpen(true)}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-white text-[10px] font-bold text-ink"
                >
                  i
                </button>
              )}
            </>
          }
          play={playButton}
        />
      </div>
    );
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col gap-2">
      <ol data-testid="wizard-steps" className="flex shrink-0 items-center justify-center gap-3">
        {STEPS.map((id, index) => (
          <li key={id}>
            <button
              type="button"
              aria-label={`${index + 1}. ${t(STEP_LABEL[id])}`}
              aria-current={step === id ? 'step' : undefined}
              onClick={() => setStep(id)}
              className={`flex h-10 w-10 items-center justify-center rounded-full border-[3px] border-ink font-display text-base font-bold text-ink shadow-pop-sm ${
                step === id ? 'bg-candy-yellow' : 'bg-white/10 text-white'
              }`}
            >
              {index + 1}
            </button>
          </li>
        ))}
      </ol>

      {detailsModal}

      <h2 className="shrink-0 font-display text-xl font-bold leading-tight text-white text-outline">{t(STEP_LABEL[step])}</h2>

      <div className="flex min-h-0 flex-1 flex-col gap-3">
        {step === 'mode' && (
          <div className="flex shrink-0 flex-col gap-2">
            <ModePicker
              value={prefs.mode}
              multiplayer="solo"
              columns={2}
              modes={modes}
              onChange={(mode) => {
                onChange({ mode });
                setStep('music');
              }}
            />
          </div>
        )}

        {step === 'music' && <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">{musicPicker}</div>}

        {step === 'setup' && (
          <div className="bento-panel flex min-h-0 flex-1 flex-col !p-3">
            <SettingsCard
              wide={false}
              bare
              stacked
              prefs={prefs}
              onChange={onChange}
              room={room}
              lobbyEdit={lobbyEdit}
              summary={summary}
              hasSource={Boolean(source)}
              onDetails={() => setDetailsOpen(true)}
            />
          </div>
        )}
      </div>

      {step === 'setup' && <div className="shrink-0">{playButton}</div>}
    </div>
  );
}
