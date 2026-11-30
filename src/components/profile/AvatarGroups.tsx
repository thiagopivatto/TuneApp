import { AVATAR_GROUPS } from '../../services/profile';
import { useLanguage } from '../../context/LanguageContext';
import type { TranslationKey } from '../../i18n/translations';

const LABELS: Record<keyof typeof AVATAR_GROUPS, TranslationKey> = {
  music: 'avatarMusic',
  animals: 'avatarAnimals',
  faces: 'avatarFaces',
};

interface Props {
  value: string;
  onChange: (icon: string) => void;
}

/** Cem emojis em três grupos, sem busca. */
export default function AvatarGroups({ value, onChange }: Props) {
  const { t } = useLanguage();

  return (
    <div className="flex max-h-64 flex-col gap-2 overflow-y-auto">
      {(Object.keys(AVATAR_GROUPS) as Array<keyof typeof AVATAR_GROUPS>).map((group) => (
        <section key={group}>
          <p className="mb-1 text-xs font-bold">{t(LABELS[group])}</p>
          <div className="grid gap-1" style={{ gridTemplateColumns: 'repeat(auto-fill, 2.5rem)' }}>
            {AVATAR_GROUPS[group].map((icon) => (
              <button
                key={icon}
                type="button"
                aria-pressed={value === icon}
                onClick={() => onChange(icon)}
                className={`flex h-10 w-10 items-center justify-center rounded-xl border-[3px] border-ink text-lg ${
                  value === icon ? 'bg-candy-yellow shadow-pop-sm' : 'bg-white'
                }`}
              >
                {icon}
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
