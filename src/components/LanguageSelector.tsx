import { useEffect, useRef, useState } from 'react';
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
      <svg viewBox="4 0 16 16" preserveAspectRatio="xMidYMid slice" className="h-full w-full" aria-hidden="true">
        <rect width="24" height="16" fill="#009B3A" />
        <polygon points="12,1.6 22.2,8 12,14.4 1.8,8" fill="#FEDD00" />
        <circle cx="12" cy="8" r="3.1" fill="#002776" />
      </svg>
    );
  }
  if (code === 'es') {
    return (
      <svg viewBox="4 0 16 16" preserveAspectRatio="xMidYMid slice" className="h-full w-full" aria-hidden="true">
        <rect width="24" height="16" fill="#AA151B" />
        <rect y="4" width="24" height="8" fill="#F1BF00" />
      </svg>
    );
  }
  return (
    <svg viewBox="4 0 16 16" preserveAspectRatio="xMidYMid slice" className="h-full w-full" aria-hidden="true">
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

function flagButton(selected: boolean): string {
  return `inline-flex h-9 w-9 overflow-hidden rounded-full border-2 p-0 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70 ${
    selected ? 'border-candy-yellow' : 'border-white/40 hover:border-white'
  }`;
}

/** Uma bandeira. O clique abre as três e fecha ao escolher ou ao clicar fora. */
export default function LanguageSelector() {
  const { language, setLanguage, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const current = LANGUAGES.find((lang) => lang.code === language) ?? LANGUAGES[0];

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  const choose = (code: Language) => {
    setLanguage(code);
    setOpen(false);
  };

  return (
    <div ref={root} role="group" aria-label={t('commonLanguage')} className="inline-flex items-center gap-1.5">
      {open ? (
        LANGUAGES.map((lang) => (
          <button
            key={lang.code}
            type="button"
            aria-pressed={lang.code === language}
            aria-label={lang.name}
            onClick={() => choose(lang.code)}
            className={flagButton(lang.code === language)}
          >
            <Flag code={lang.code} />
          </button>
        ))
      ) : (
        <button
          type="button"
          aria-expanded={false}
          aria-pressed
          aria-label={current.name}
          onClick={() => setOpen(true)}
          className={flagButton(true)}
        >
          <Flag code={current.code} />
        </button>
      )}
    </div>
  );
}
