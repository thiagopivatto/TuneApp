import { ReactNode, useCallback, useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import AvatarGroups from '../profile/AvatarGroups';
import LanguageSelector from '../LanguageSelector';
import Mark from '../brand/Mark';
import { Drawer } from '../ui';
import { playUiClick } from '../../utils/uiSound';
import QuickMuteButton from '../ui/QuickMuteButton';
export type HomeTab = 'solo' | 'online';

interface Props {
  level: number;
  tab: HomeTab;
  onSolo: () => void;
  onOnline: () => void;
  onStats: () => void;
  onSettings?: () => void;
  onProfile: () => void;
  /** Coluna da aba ativa: tipos ou sala. */
  children: ReactNode;
  /** Ajustes da partida, ao lado. Sem isso a coluna some. */
  settings?: ReactNode;
  /** EstatÃ­sticas ocupam o cartÃ£o sem as abas de jogar. */
  hideTabs?: boolean;
}

/** Nome, Ã­cone e nÃ­vel Ã  direita. O Ã­cone abre o perfil ou o login; o lÃ¡pis sÃ³ existe para o visitante. */
function PlayerStrip({ level, onProfile }: { level: number; onProfile: () => void }) {
  const { t } = useLanguage();
  const auth = useAuth();
  const [name, setName] = useState(auth.displayName);
  const [editing, setEditing] = useState(false);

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
    if (icon !== auth.avatarUrl) void auth.updateProfile({ avatarUrl: icon });
  };

  return (
    <div className="relative flex shrink-0 items-center gap-2">
      <button
        type="button"
        aria-label={t('profile')}
        onClick={() => (auth.isGuest ? auth.openAuthModal('signup') : onProfile())}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-white bg-grape-500 text-xl text-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70"
      >
        <span aria-hidden="true">{String.fromCodePoint(0x1f464)}</span>
      </button>
      <div className="flex min-w-0 flex-col justify-center leading-none">
        {auth.isGuest && editing ? (
          <input
            value={name}
            maxLength={20}
            aria-label={t('displayNamePlaceholder')}
            onChange={(event) => setName(event.target.value)}
            onBlur={commitName}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur();
            }}
            className="h-6 w-28 rounded-md border-0 bg-white/15 px-0.5 font-display text-sm font-bold text-white focus:outline-none focus:ring-2 focus:ring-white/60"
          />
        ) : (
          <span className="max-w-[9rem] max-sm:max-w-[4.25rem] truncate font-display text-sm max-sm:text-xs font-bold text-white">{auth.displayName}</span>
        )}
        <span className="text-[11px] max-sm:text-[10px] font-bold tracking-wide text-candy-yellow">{t('homeLevelShort', { n: level })}</span>
      </div>
      {auth.isGuest && (
        <button
          type="button"
          aria-label={t('homePencil')}
          aria-expanded={editing}
          onClick={() => setEditing((open) => !open)}
          className="flex h-8 w-8 items-center justify-center rounded-full text-base focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70 max-sm:hidden"
        >
          <span aria-hidden="true">{String.fromCodePoint(0x270f, 0xfe0f)}</span>
        </button>
      )}

      {auth.isGuest && editing && (
        <div className="absolute right-0 top-full z-30 mt-2 w-72 rounded-2xl border-[3px] border-ink bg-white p-2 text-ink shadow-pop">
          <AvatarGroups value={auth.avatarUrl} onChange={chooseAvatar} />
        </div>
      )}
    </div>
  );
}

const DRAWER_ITEM =
  'bento-interactive flex min-h-[3.25rem] items-center gap-2.5 rounded-2xl border border-white/15 bg-white/10 px-3 text-left font-display text-base font-bold text-white shadow-pop-sm hover:bg-white/15';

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
  onStats,
  onSettings,
  onProfile,
  children,
  settings,
  hideTabs = false,
}: Props) {
  const { t } = useLanguage();
  const reduceMotion = useReducedMotion();
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = useCallback(() => setMenuOpen(false), []);

  const openTab = (next: HomeTab) => {
    if (next === 'solo') onSolo();
    if (next === 'online') onOnline();
  };

  const tabClass = (active: boolean) =>
    `min-h-[2.5rem] flex-1 rounded-2xl border-[3px] border-ink px-2 font-display text-[clamp(0.8rem,1.8vh,1rem)] font-bold leading-tight ${
      active ? 'bg-candy-yellow text-ink shadow-pop-sm' : 'bg-white/90 text-ink'
    }`;

  return (
    <div className="bento-home h-full min-h-0 overflow-hidden">
      <div className="mx-auto flex h-full min-h-0 w-full max-w-[90rem] flex-col gap-2 px-2 py-2 sm:px-3">
        <motion.header
          initial={reduceMotion ? false : { opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          className="bento-topbar flex shrink-0 items-center justify-between gap-2 rounded-3xl border-[3px] border-ink bg-grape-900/40 px-2.5 py-1 sm:flex-wrap sm:gap-x-3 sm:py-1.5"
        >
          <div className="flex min-w-0 items-center gap-2">
            {/* No celular o topo vira uma barra fina e o resto mora no menu lateral. */}
            <button
              type="button"
              aria-label={t('menuOpen')}
              aria-haspopup="dialog"
              aria-expanded={menuOpen}
              onClick={() => {
                playUiClick();
                setMenuOpen(true);
              }}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-white/40 bg-white/15 text-xl leading-none text-white hover:bg-white/25 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70 sm:hidden"
            >
              <span aria-hidden="true">{String.fromCodePoint(0x2630)}</span>
            </button>
            <Mark size="sm" light />
            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-[clamp(1rem,2.2vh,1.35rem)] max-sm:whitespace-nowrap font-bold leading-none text-white text-outline">
                {t('title')}
              </h1>
              <p className="mt-0.5 text-balance text-[clamp(0.65rem,1.3vh,0.75rem)] font-semibold leading-snug text-white/80 max-sm:hidden">
                {t('tagline')}
              </p>
            </div>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
            <div className="flex items-center gap-1.5 max-sm:hidden">
              <span className="bento-coin-pill" aria-label="Coins: 0"><span aria-hidden="true">&#x1F7E1;</span><span>0</span></span>
              <LanguageSelector />
              {onSettings && <IconButton label={t('settingsTitle')} icon={String.fromCodePoint(0x2699, 0xfe0f)} onClick={onSettings} />}
              <IconButton label={t('homeStats')} icon={String.fromCodePoint(0x1f4ca)} onClick={onStats} />
            </div>
            <QuickMuteButton />
            <PlayerStrip level={level} onProfile={onProfile} />
          </div>
        </motion.header>

        <Drawer open={menuOpen} onClose={closeMenu} title={t('menuTitle')} closeLabel={t('menuClose')}>
          <div className="rounded-2xl border-[3px] border-ink bg-grape-700 p-2">
            <PlayerStrip level={level} onProfile={() => { closeMenu(); onProfile(); }} />
          </div>
          <div className="mt-1 flex flex-col gap-2">
            <button type="button" className={DRAWER_ITEM} onClick={() => { closeMenu(); onStats(); }}>
              <span aria-hidden="true">📊</span> {t('homeStats')}
            </button>
            {onSettings && (
              <button type="button" className={DRAWER_ITEM} onClick={() => { closeMenu(); onSettings(); }}>
                <span aria-hidden="true">{String.fromCodePoint(0x2699, 0xfe0f)}</span> {t('settingsTitle')}
              </button>
            )}
            <div className="flex min-h-[3.25rem] items-center justify-between gap-2 rounded-2xl border border-white/15 bg-white/10 px-3 py-2 text-white">
              <span className="flex items-center gap-2.5 font-display text-base font-bold"><span aria-hidden="true">🌐</span>{t('menuLanguage')}</span>
              <div className="rounded-full bg-grape-900/60 p-1">
                <LanguageSelector />
              </div>
            </div>
          </div>
        </Drawer>

        <div className={`grid min-h-0 flex-1 grid-cols-1 items-start gap-2 overflow-y-auto ${settings ? 'xl:grid-cols-2 xl:items-stretch xl:[@media(min-height:640px)]:overflow-hidden' : ''}`}>
          <section className="bento-panel flex min-w-0 flex-col gap-2 rounded-3xl border-[3px] border-ink bg-white/10 p-2 xl:min-h-0 xl:[@media(min-height:640px)]:h-full">
            {!hideTabs && (
            <div className="grid shrink-0 grid-cols-2 gap-2">
              {TABS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={tab === item.id}
                  className={tabClass(tab === item.id)}
                  onClick={() => {
                    playUiClick();
                    openTab(item.id);
                  }}
                >
                  {t(item.label)}
                </button>
              ))}
            </div>
            )}
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>
          </section>

          {settings && (
            <aside className="bento-card flex min-w-0 flex-col rounded-3xl border-[3px] border-ink bg-white p-3 text-ink shadow-pop-sm xl:min-h-0 xl:overflow-y-auto xl:[@media(min-height:640px)]:h-full">
              <h2 className="mb-2 shrink-0 font-display text-[clamp(0.95rem,2vh,1.125rem)] font-bold">{t('stepSettings')}</h2>
              <div className="flex min-h-0 flex-1 flex-col">{settings}</div>
            </aside>
          )}
        </div>


      </div>


    </div>
  );
}

