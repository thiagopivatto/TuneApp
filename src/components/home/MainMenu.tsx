import { ReactNode, useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { AVATAR_PRESETS } from '../../services/profile';
import LanguageSelector from '../LanguageSelector';
import VolumeControl from '../VolumeControl';
import { Avatar, Modal } from '../ui';
import GuestSignInCard from './GuestSignInCard';
export type HomeTab = 'solo' | 'online';

interface Props {
  level: number;
  tab: HomeTab;
  onSolo: () => void;
  onOnline: () => void;
  onHistory: () => void;
  onStats: () => void;
  onProfile: () => void;
  onRules: () => void;
  /** Coluna da aba ativa: tipos ou sala. */
  children: ReactNode;
  /** Ajustes da partida, ao lado. Sem isso a coluna some. */
  settings?: ReactNode;
}

/** Avatar, nome e nivel editaveis no topo, sem abrir o perfil. */
function PlayerStrip({ level }: { level: number }) {
  const { t } = useLanguage();
  const auth = useAuth();
  const [name, setName] = useState(auth.displayName);
  const [avatarsOpen, setAvatarsOpen] = useState(false);

  useEffect(() => {
    setName(auth.displayName);
  }, [auth.displayName]);

  const commitName = () => {
    const next = name.trim().slice(0, 20);
    if (next.length < 2 || next === auth.displayName) {
      setName(auth.displayName);
      return;
    }
    void auth.updateProfile({ displayName: next });
  };

  const chooseAvatar = (icon: string) => {
    setAvatarsOpen(false);
    if (icon !== auth.avatarUrl) void auth.updateProfile({ avatarUrl: icon });
  };

  const nameWidth = `${Math.min(16, Math.max(5, name.trim().length + 1))}ch`;

  return (
    <div className="relative flex shrink-0 items-center gap-2">
      <button
        type="button"
        aria-label={t('profAvatar')}
        aria-expanded={avatarsOpen}
        onClick={() => setAvatarsOpen((open) => !open)}
        className="shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70"
      >
        <Avatar value={auth.avatarUrl} size="md" className="!h-10 !w-10 !border-2 !text-xl" />
      </button>
      <div className="flex min-w-0 flex-col justify-center leading-none">
        <input
          value={name}
          maxLength={20}
          aria-label={t('displayNamePlaceholder')}
          onChange={(event) => setName(event.target.value)}
          onBlur={commitName}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
          }}
          style={{ width: nameWidth }}
          className="h-6 max-w-[12rem] rounded-md border-0 bg-transparent px-0.5 font-display text-sm font-bold text-white [field-sizing:content] placeholder:text-white/50 focus:bg-white/15 focus:outline-none focus:ring-2 focus:ring-white/60"
        />
        <span className="flex items-center gap-1.5 px-0.5">
          <span className="text-[11px] font-bold tracking-wide text-candy-yellow">{t('homeLevelShort', { n: level })}</span>
          {auth.isGuest && <GuestSignInCard />}
        </span>
      </div>

      {avatarsOpen && (
        <div className="absolute left-0 top-full z-30 mt-2 grid w-64 grid-cols-6 gap-1 rounded-2xl border-[3px] border-ink bg-white p-2 text-ink shadow-pop">
          {AVATAR_PRESETS.slice(0, 12).map((icon) => (
            <button
              key={icon}
              type="button"
              aria-label={icon}
              aria-pressed={auth.avatarUrl === icon}
              onClick={() => chooseAvatar(icon)}
              className={`flex aspect-square min-h-[2.25rem] items-center justify-center rounded-xl border-[3px] border-ink text-xl ${
                auth.avatarUrl === icon ? 'bg-candy-yellow shadow-pop-sm' : 'bg-white hover:bg-grape-50'
              }`}
            >
              {icon}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const TABS: { id: HomeTab; label: 'homePlaySolo' | 'homePlayOnline' }[] = [
  { id: 'solo', label: 'homePlaySolo' },
  { id: 'online', label: 'homePlayOnline' },
];

function IconButton({ label, icon, onClick }: { label: string; icon: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-white/40 bg-white/15 text-base leading-none text-white hover:bg-white/25"
    >
      <span aria-hidden="true">{icon}</span>
    </button>
  );
}

/** Tela inicial: topo com perfil, abas de jogo, ajustes ao lado e rodape. */
export default function MainMenu({
  level,
  tab,
  onSolo,
  onOnline,
  onHistory,
  onStats,
  onProfile,
  onRules,
  children,
  settings,
}: Props) {
  const { t } = useLanguage();
  const reduceMotion = useReducedMotion();
  const [legal, setLegal] = useState<'terms' | 'privacy' | 'license' | 'creator' | null>(null);
  const [copied, setCopied] = useState(false);

  const openTab = (next: HomeTab) => {
    if (next === 'solo') onSolo();
    if (next === 'online') onOnline();
  };

  const shareLink = async (referral: boolean) => {
    const url = window.location.origin;
    const text = t(referral ? 'legalReferralText' : 'legalShareText');
    const payload = `${text} ${url}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: t('title'), text, url });
        return;
      }
    } catch {
      return;
    }
    try {
      await navigator.clipboard.writeText(payload);
    } catch {
      // Sem área de transferência: o aviso abaixo ainda confirma a tentativa.
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const legalCopy = {
    terms: t('legalTermsBody'),
    privacy: t('legalPrivacyBody'),
    license: t('legalLicenseBody'),
    creator: t('legalCreatorBody'),
  };

  const tabClass = (active: boolean) =>
    `min-h-[2.5rem] flex-1 rounded-2xl border-[3px] border-ink px-2 font-display text-[clamp(0.8rem,1.8vh,1rem)] font-bold leading-tight ${
      active ? 'bg-candy-yellow text-ink shadow-pop-sm' : 'bg-white/90 text-ink'
    }`;

  return (
    <div className="h-full min-h-0 overflow-hidden">
      <div className="mx-auto flex h-full min-h-0 w-full max-w-[90rem] flex-col gap-2 px-2 py-2 sm:px-3">
        <motion.header
          initial={reduceMotion ? false : { opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex shrink-0 flex-col gap-1.5 rounded-3xl border-[3px] border-ink bg-grape-900/40 px-2.5 py-1.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-3"
        >
          <div className="flex min-w-0 items-center gap-3">
            <PlayerStrip level={level} />
            <div className="min-w-0">
              <h1 className="font-display text-[clamp(1rem,2.2vh,1.35rem)] font-bold leading-none text-white text-outline">
                {t('title')}
              </h1>
              <p className="mt-0.5 text-balance text-[clamp(0.65rem,1.3vh,0.75rem)] font-semibold leading-snug text-white/80">
                {t('tagline')}
              </p>
            </div>
          </div>
          <div className="flex w-full flex-wrap items-center justify-between gap-1.5 sm:w-auto sm:justify-end">
            <LanguageSelector />
            <VolumeControl />
            <IconButton label={t('homeHistory')} icon="📜" onClick={onHistory} />
            <IconButton label={t('homeStats')} icon="📊" onClick={onStats} />
            <IconButton label={t('profile')} icon="👤" onClick={onProfile} />
          </div>
        </motion.header>

        <div className={`grid min-h-0 flex-1 grid-cols-1 items-start gap-2 overflow-y-auto ${settings ? 'xl:grid-cols-2 xl:items-stretch xl:[@media(min-height:640px)]:overflow-hidden' : ''}`}>
          <section className="flex min-w-0 flex-col gap-2 rounded-3xl border-[3px] border-ink bg-white/10 p-2 xl:min-h-0 xl:[@media(min-height:640px)]:h-full">
            <div className="grid shrink-0 grid-cols-2 gap-2">
              {TABS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={tab === item.id}
                  className={tabClass(tab === item.id)}
                  onClick={() => openTab(item.id)}
                >
                  {t(item.label)}
                </button>
              ))}
            </div>
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
          </section>

          {settings && (
            <aside className="flex min-w-0 flex-col rounded-3xl border-[3px] border-ink bg-white p-3 text-ink shadow-pop-sm xl:min-h-0 xl:overflow-y-auto xl:[@media(min-height:640px)]:h-full">
              <h2 className="mb-2 shrink-0 font-display text-[clamp(0.95rem,2vh,1.125rem)] font-bold">{t('stepSettings')}</h2>
              <div className="flex min-h-0 flex-1 flex-col">{settings}</div>
            </aside>
          )}
        </div>

        <footer className="shrink-0 rounded-3xl border-[3px] border-ink bg-gradient-to-b from-grape-800 to-grape-900 px-3 py-1.5 text-white shadow-pop-sm">
          <div className="flex flex-wrap items-center justify-center gap-x-1 gap-y-1 text-[clamp(0.65rem,1.4vh,0.8rem)] font-bold">
            {(
              [
                [t('rules'), () => onRules()],
                [t('legalTerms'), () => setLegal('terms')],
                [t('legalPrivacy'), () => setLegal('privacy')],
                [t('legalLicense'), () => setLegal('license')],
                [t('legalCreator'), () => setLegal('creator')],
                [t('legalShare'), () => void shareLink(false)],
                [t('legalReferral'), () => void shareLink(true)],
              ] as const
            ).map(([label, action], index) => (
              <span key={label} className="inline-flex items-center">
                {index > 0 && <span className="px-1.5 text-white/35">·</span>}
                <button type="button" className="rounded-full px-1.5 py-1 underline-offset-2 hover:bg-white/10 hover:underline" onClick={action}>
                  {label}
                </button>
              </span>
            ))}
            {copied && (
              <span role="status" className="ml-2 text-candy-yellow">
                {t('legalCopied')}
              </span>
            )}
          </div>
        </footer>
      </div>

      <Modal
        open={legal !== null}
        onClose={() => setLegal(null)}
        title={legal === 'terms' ? t('legalTerms') : legal === 'privacy' ? t('legalPrivacy') : legal === 'license' ? t('legalLicense') : t('legalCreator')}
        closeLabel={t('homeClose')}
        size="sm"
      >
        <p className="text-base font-semibold leading-relaxed text-ink">{legal ? legalCopy[legal] : ''}</p>
      </Modal>
    </div>
  );
}

