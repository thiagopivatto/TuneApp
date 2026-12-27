import { useEffect, useState } from 'react';
import { Source } from '../../types/game';
import type { MusicTaste } from '../../types/online';
import { useLanguage } from '../../context/LanguageContext';
import type { TranslationKey } from '../../i18n/translations';
import ModePicker from './ModePicker';
import MusicPicker from './MusicPicker';
import PlayButton from './PlayButton';
import SettingsCard from './SettingsCard';
import SourceDetails from './SourceDetails';
import { SourceThumb } from './SourceGrid';
import WideLayout from './WideLayout';
import type { StoredPrefs } from './prefs';

interface Props {
  prefs: StoredPrefs;
  onChange: (patch: Partial<StoredPrefs>) => void;
  taste: MusicTaste;
  isLoading: boolean;
  initialSource: Source;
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
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [modeOpen, setModeOpen] = useState(false);

  useEffect(() => {
    if (prefs.mode === 'artist' && source?.type === 'artist') setSource(null);
  }, [prefs.mode, source]);

  const marathon = prefs.mode === 'marathon';
  const modeName = t(`mode_${prefs.mode}` as TranslationKey);
  const musicName = source?.name ?? t('stepSource');
  const settingsName = marathon
    ? t('marathonClock', { n: prefs.marathonSeconds })
    : t(`diff_${prefs.difficulty}` as TranslationKey);
  const musicOpen = !source;

  const playButton = (
    <PlayButton
      variant={wide ? 'hero' : 'bar'}
      disabled={!source || isLoading}
      title={source ? undefined : t('playLabelNeedSource')}
      testId="solo-play"
      label={t('homeMatchPlay')}
      onClick={() => source && onStart(source)}
    >
      {isLoading ? '🎵' : t('pickPlay')}
    </PlayButton>
  );

  const pickMode = (mode: StoredPrefs['mode']) => {
    onChange({ mode });
    setModeOpen(false);
  };

  const musicPicker = (
    <MusicPicker
      embedded
      deferConfirm
      collapsed={!musicOpen}
      searchLarge={wide}
      prefs={prefs}
      onPrefsChange={onChange}
      taste={taste}
      isLoading={isLoading}
      initialSource={source}
      onConfirm={() => undefined}
      onSourceChange={setSource}
      onOpenProfile={onOpenProfile}
    />
  );

  const selectedSource = source && (
    <div className="flex items-center gap-2 rounded-2xl border-[3px] border-ink bg-white p-2 text-ink shadow-pop-sm" data-testid="selected-source">
      <SourceThumb source={source} />
      <p className="min-w-0 flex-1 truncate font-display text-base font-bold">{source.name}</p>
      <button
        type="button"
        aria-label={t('sourceDetails')}
        onClick={() => setDetailsOpen(true)}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-white text-xs font-bold text-ink"
      >
        i
      </button>
      <button
        type="button"
        onClick={() => setSource(null)}
        className="shrink-0 rounded-full border-2 border-ink bg-white px-3 py-1 font-display text-sm font-bold text-ink"
      >
        {t('homeClearSource')}
      </button>
    </div>
  );

  const detailsModal = detailsOpen && source && (
    <SourceDetails source={source} mode={prefs.mode} onClose={() => setDetailsOpen(false)} />
  );

  const modePicker = (
    <ModePicker
      compact={!wide}
      list={wide}
      columns={3}
      value={prefs.mode}
      multiplayer="solo"
      onChange={pickMode}
    />
  );

  if (wide) {
    return (
      <div className="relative flex min-h-0 flex-1 flex-col gap-2" data-testid="solo-home">
        {detailsModal}
        <WideLayout
          modeTitle={t('stepMode')}
          musicTitle={t('musicType')}
          settingsTitle={t('stepSettings')}
          modeChoice={modeName}
          musicChoice={musicName}
          settingsChoice={settingsName}
          modeOpen={modeOpen}
          onToggleMode={() => setModeOpen((open) => !open)}
          modeToggleLabel={`${t('stepMode')}: ${modeName}. ${modeOpen ? t('homeCollapseSection') : t('homeExpandSection')}`}
          modes={modePicker}
          music={musicOpen ? musicPicker : selectedSource}
          settings={<SettingsCard wide stacked bare prefs={prefs} onChange={onChange} room={false} lobbyEdit={false} />}
          play={playButton}
        />
      </div>
    );
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col gap-2 overflow-hidden" data-testid="solo-home">
      {detailsModal}
      <section className="flex shrink-0 flex-col gap-2 rounded-3xl border-[3px] border-ink bg-white/10 p-2.5">
        <button
          type="button"
          aria-expanded={modeOpen}
          aria-label={`${t('stepMode')}: ${modeName}`}
          title={modeOpen ? t('homeCollapseSection') : t('homeExpandSection')}
          onClick={() => setModeOpen((open) => !open)}
          className="flex min-h-[2.75rem] items-center gap-2 text-left"
        >
          <StepBadge step={1} />
          <h2 className="min-w-0 flex-1 font-display text-base font-bold leading-tight text-white text-outline">
            {`${t('stepMode')}: ${modeName}`}
          </h2>
          <span aria-hidden="true" className="text-sm font-bold text-white">
            {modeOpen ? '▾' : '▸'}
          </span>
        </button>
        {modeOpen && modePicker}
      </section>
      <section className={`flex min-h-0 flex-col gap-2 rounded-3xl border-[3px] border-ink bg-white/10 p-2.5 ${musicOpen ? 'flex-1' : 'shrink-0'}`}>
        <div className="flex min-h-[2.75rem] items-center gap-2">
          <StepBadge step={2} />
          <h2 className="min-w-0 flex-1 font-display text-base font-bold leading-tight text-white text-outline">
            {`${t('musicType')}: ${musicName}`}
          </h2>
        </div>
        <div className={musicOpen ? 'min-h-0 flex-1 overflow-y-auto' : undefined}>{musicOpen ? musicPicker : selectedSource}</div>
      </section>
      <section className="flex shrink-0 flex-col gap-2 rounded-3xl border-[3px] border-ink bg-white p-2.5 text-ink shadow-pop-sm">
        <div className="flex min-h-[2.75rem] items-center gap-2">
          <StepBadge step={3} />
          <h2 className="min-w-0 flex-1 font-display text-base font-bold leading-tight">
            {`${t('stepSettings')}: ${settingsName}`}
          </h2>
        </div>
        <SettingsCard wide={false} bare prefs={prefs} onChange={onChange} room={false} lobbyEdit={false} />
      </section>
      <div className="shrink-0 pb-1">{playButton}</div>
    </div>
  );
}
