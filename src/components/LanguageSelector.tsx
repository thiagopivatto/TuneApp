import { useLanguage, Language } from '../context/LanguageContext';

const LANGUAGES: { code: Language; name: string }[] = [
  { code: 'pt', name: 'Português' },
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Español' },
];

/** Bandeiras em SVG: emoji regional nao desenha bandeira no Windows. */
function Flag({ code }: { code: Language }) {
  if (code === 'pt') {
    return (
      <svg viewBox="0 0 24 16" className="h-5 w-7" aria-hidden="true">
        <rect width="24" height="16" fill="#009B3A" />
        <polygon points="12,1.6 22.2,8 12,14.4 1.8,8" fill="#FEDD00" />
        <circle cx="12" cy="8" r="3.1" fill="#002776" />
      </svg>
    );
  }
  if (code === 'es') {
    return (
      <svg viewBox="0 0 24 16" className="h-5 w-7" aria-hidden="true">
        <rect width="24" height="16" fill="#AA151B" />
        <rect y="4" width="24" height="8" fill="#F1BF00" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 16" className="h-5 w-7" aria-hidden="true">
      <rect width="24" height="16" fill="#BF0A30" />
      <rect y="1.23" width="24" height="1.23" fill="#FFFFFF" />
      <rect y="3.69" width="24" height="1.23" fill="#FFFFFF" />
      <rect y="6.15" width="24" height="1.23" fill="#FFFFFF" />
      <rect y="8.62" width="24" height="1.23" fill="#FFFFFF" />
      <rect y="11.08" width="24" height="1.23" fill="#FFFFFF" />
      <rect y="13.54" width="24" height="1.23" fill="#FFFFFF" />
      <rect width="10" height="8.6" fill="#002868" />
    </svg>
  );
}

/** Tres bandeiras sempre visiveis: um clique troca o idioma. */
export default function LanguageSelector() {
  const { language, setLanguage, t } = useLanguage();

  return (
    <div role="group" aria-label={t('commonLanguage')} className="inline-flex items-center gap-1.5">
      {LANGUAGES.map((lang) => {
        const selected = lang.code === language;
        return (
          <button
            key={lang.code}
            type="button"
            aria-pressed={selected}
            aria-label={lang.name}
            onClick={() => setLanguage(lang.code)}
            className={`inline-flex h-9 w-9 items-center justify-center rounded-full border-2 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70 ${
              selected ? 'border-candy-yellow bg-white/20' : 'border-white/25 bg-white/10 hover:bg-white/20'
            }`}
          >
            <span className="overflow-hidden rounded-sm border border-ink/30 leading-none">
              <Flag code={lang.code} />
            </span>
          </button>
        );
      })}
    </div>
  );
}
