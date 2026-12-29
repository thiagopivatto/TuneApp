import { useEffect, useState } from 'react';
import { Source } from '../../types/game';
import type { MusicTaste } from '../../types/online';
import { useLanguage } from '../../context/LanguageContext';
import type { TranslationKey } from '../../i18n/translations';
import ModePicker from './ModePicker';
import MusicPicker from './MusicPicker';
import PlayButton from './PlayButton';
import SettingsCard from './SettingsCard';
import WideLayout from './WideLayout';
import type { StoredPrefs } from './prefs';

interface Props {
  prefs: StoredPrefs;
  onChange: (patch: Partial<StoredPrefs>) => void;
  taste: MusicTaste;
  isLoading: boolean;
  initialSource: Source | null;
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

function StepBadge({ step }: { step: number }) {
  return (
    <span
      aria-hidden="true"
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-[3px] border-ink bg-candy-yellow font-display text-sm font-bold text-ink shadow-pop-sm"
    >
      {step}
    </span>
  );
}

/** Tela inicial do solo: modo, fonte, ajustes e JOGAR, com a escolha ao lado de cada título. */
export default function SoloHome({
  prefs,
  onChange,
  taste,
  isLoading,
  initialSource,
  onStart,
  onOpenProfile,
}: Props) {
  const { t } = useLanguage();
  const wide = useWideScreen();
  const [source, setSource] = useState<Source | null>(initialSource);
  const [selection, setSelection] = useState({
    mode: false,
    difficulty: false,
    questionsCount: false,
    marathonSeconds: false,
    choices: false,
  });

  useEffect(() => {
    if (prefs.mode === 'artist' && source?.type === 'artist') setSource(null);
  }, [prefs.mode, source]);

  const marathon = prefs.mode === 'marathon';
  const modeName = t(`mode_${prefs.mode}` as TranslationKey);
  const settingsName = marathon
    ? t('marathonClock', { n: prefs.marathonSeconds })
    : t(`diff_${prefs.difficulty}` as TranslationKey);
  const onSettingsChange = (patch: Partial<StoredPrefs>) => {
    onChange(patch);
    setSelection((current) => ({
      ...current,
      ...(patch.difficulty !== undefined ? { difficulty: true } : {}),
      ...(patch.questionsCount !== undefined ? { questionsCount: true } : {}),
      ...(patch.marathonSeconds !== undefined ? { marathonSeconds: true } : {}),
      ...(patch.choices !== undefined ? { choices: true } : {}),
    }));
  };
  const countReady =
    prefs.mode === 'survival'
      ? true
      : prefs.mode === 'marathon'
        ? selection.marathonSeconds
        : selection.questionsCount;
  const readyToPlay = selection.mode && Boolean(source) && selection.difficulty && countReady && selection.choices;
  const settingsChoice = marathon
    ? selection.marathonSeconds
      ? settingsName
      : undefined
    : selection.difficulty
      ? settingsName
      : undefined;

  const playButton = (
    <PlayButton
      variant={wide ? 'hero' : 'bar'}
      disabled={!readyToPlay || isLoading}
      title={readyToPlay ? undefined : t('playLabelNeedSource')}
      testId="solo-play"
      label={t('homeMatchPlay')}
      onClick={() => source && onStart(source)}
    >
      {isLoading ? '🎵' : t('pickPlay')}
    </PlayButton>
  );

  const pickMode = (mode: StoredPrefs['mode']) => {
    onChange({ mode });
    setSelection((current) => ({ ...current, mode: true }));
  };

  const musicPicker = (
    <MusicPicker
      embedded
      deferConfirm
      searchLarge={wide}
      prefs={prefs}
      onPrefsChange={onSettingsChange}
      taste={taste}
      isLoading={isLoading}
      initialSource={source}
      onConfirm={() => undefined}
      onSourceChange={setSource}
      onOpenProfile={onOpenProfile}
    />
  );

  const modePicker = (
    <ModePicker
      compact
      columns={3}
      value={selection.mode ? prefs.mode : null}
      multiplayer="solo"
      onChange={pickMode}
    />
  );

  if (wide) {
    return (
      <div className="relative flex min-h-0 flex-1 flex-col gap-2" data-testid="solo-home">
        <WideLayout
          modeTitle={t('stepMode')}
          musicTitle={t('musicType')}
          musicChoice={source?.name}
          settingsTitle={t('stepSettings')}
          modeChoice={selection.mode ? modeName : undefined}
          settingsChoice={settingsChoice}
          modes={modePicker}
          music={musicPicker}
          settings={<SettingsCard wide stacked bare tabular prefs={prefs} onChange={onSettingsChange} selection={selection} room={false} lobbyEdit={false} />}
          play={playButton}
        />
      </div>
    );
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-0" data-testid="solo-home">
      <section className="bento-panel flex shrink-0 flex-col gap-2 rounded-3xl border border-white/15 bg-white/10 p-2.5">
        <div className="flex min-h-[2.25rem] items-center gap-2">
          <StepBadge step={1} />
          <h2 className="min-w-0 flex-1 font-display text-base font-bold leading-tight text-white text-outline">
            {selection.mode ? `${t('stepMode')}: ${modeName}` : t('stepMode')}
          </h2>
        </div>
        {modePicker}
      </section>
      <section className="bento-panel flex min-h-[14rem] flex-1 flex-col gap-2 rounded-3xl border border-white/15 bg-white/10 p-2.5">
        <div className="flex min-h-[2.25rem] items-center gap-2">
          <StepBadge step={2} />
          <h2 className="min-w-0 flex-1 font-display text-base font-bold leading-tight text-white text-outline">
            {source ? `${t('musicType')}: ${source.name}` : t('musicType')}
          </h2>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{musicPicker}</div>
      </section>
      <section className="bento-panel flex shrink-0 flex-col gap-2 rounded-3xl border border-white/15 bg-white/10 p-2.5 text-white">
        <div className="flex min-h-[2.25rem] items-center gap-2">
          <StepBadge step={3} />
          <h2 className="min-w-0 flex-1 font-display text-base font-bold leading-tight text-white text-outline">
            {settingsChoice ? `${t('stepSettings')}: ${settingsChoice}` : t('stepSettings')}
          </h2>
        </div>
        <SettingsCard wide={false} bare tabular className="bento-mobile-settings" prefs={prefs} onChange={onSettingsChange} selection={selection} room={false} lobbyEdit={false} />
      </section>
      <div className="bento-action-deck fixed inset-x-0 bottom-0 z-40 px-3 pt-3 pb-[max(.5rem,env(safe-area-inset-bottom))] lg:static lg:w-56 lg:shrink-0 lg:bg-transparent lg:p-0 lg:shadow-none">{playButton}</div>
    </div>
  );
}
