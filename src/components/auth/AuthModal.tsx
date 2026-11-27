import { FormEvent, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { SocialProvider, useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';

export default function AuthModal() {
  const {
    authModalOpen,
    authModalTab,
    authModalReason,
    closeAuthModal,
    isConfigured,
    guest,
    signUpQuick,
    signInPassword,
    signInSocial,
    continueAsGuest,
  } = useAuth();
  const { t } = useLanguage();

  const [tab, setTab] = useState<'signup' | 'signin' | 'guest'>(authModalTab);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [guestNick, setGuestNick] = useState(guest.displayName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authModalOpen) {
      setTab(authModalTab);
      setGuestNick(guest.displayName);
      setError(null);
    }
  }, [authModalOpen, authModalTab, guest.displayName]);

  useEffect(() => {
    if (!authModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAuthModal();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [authModalOpen, closeAuthModal]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (tab === 'guest') {
      continueAsGuest(guestNick);
      return;
    }

    setBusy(true);
    try {
      if (tab === 'signup') {
        await signUpQuick({ username, email, password });
      } else {
        await signInPassword({ email, password });
      }
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'USERNAME_TAKEN') setError(t('authUsernameTaken'));
      else if (code === 'INVALID_USERNAME') setError(t('authInvalidUsername'));
      else if (code === 'SUPABASE_NOT_CONFIGURED') setError(t('supabaseMissingHint'));
      else setError(code || t('authGenericError'));
    } finally {
      setBusy(false);
    }
  };

  const handleSocial = async (provider: SocialProvider) => {
    setError(null);
    setBusy(true);
    try {
      await signInSocial(provider);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('authGenericError'));
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {authModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 font-['Outfit']"
          onClick={closeAuthModal}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={t('authTitle')}
            initial={{ scale: 0.92, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.92, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[27rem] max-h-[92dvh] flex flex-col gap-2.5 p-[clamp(0.85rem,2.2vh,1.4rem)] rounded-2xl bg-[#0f1729]/95 border border-[#ffffff1a] shadow-2xl overflow-hidden"
          >
            <div className="shrink-0 flex items-center justify-between gap-2">
              <h2 className="text-xl font-extrabold text-white">{t('authTitle')}</h2>
              <button
                type="button"
                onClick={closeAuthModal}
                aria-label={t('cancel')}
                className="text-[#4ff4f980] hover:text-[#4ff4f9] text-lg leading-none"
              >
                ✕
              </button>
            </div>

            {authModalReason && (
              <div className="shrink-0 px-3 py-1.5 rounded-xl bg-[#ffd16618] border border-[#ffd16660] text-xs text-[#ffd166]">
                🔒 {authModalReason}
              </div>
            )}

            {!isConfigured && (
              <div className="shrink-0 px-3 py-2 rounded-xl bg-[#4ff4f912] border border-[#4ff4f940] text-xs text-[#cbd5e1] leading-snug">
                {t('supabaseMissingHint')}
              </div>
            )}

            <div className="shrink-0 grid grid-cols-3 gap-1.5" role="tablist">
              {(
                [
                  { id: 'signup', label: t('authSignUpTab') },
                  { id: 'signin', label: t('authSignInTab') },
                  { id: 'guest', label: t('authGuestTab') },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  onClick={() => {
                    setTab(item.id);
                    setError(null);
                  }}
                  className={`h-[2.2rem] rounded-xl text-xs font-bold border transition-all ${
                    tab === item.id
                      ? 'bg-[#4ff4f9] text-[#0f1729] border-[#4ff4f9]'
                      : 'bg-[#ffffff08] text-[#ffffffb0] border-[#ffffff15] hover:bg-[#ffffff14]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-2">
              {tab === 'signup' && (
                <>
                  <p className="text-xs text-[#ffffff90] leading-snug">{t('authQuickSignUpHint')}</p>
                  <input
                    required
                    minLength={3}
                    maxLength={18}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={t('authUsernamePlaceholder')}
                    aria-label={t('authUsernamePlaceholder')}
                    className="h-[2.5rem] px-3 rounded-xl bg-[#ffffff08] border border-[#ffffff20] text-white text-sm placeholder-[#ffffff45] focus:outline-none focus:border-[#4ff4f9]"
                  />
                </>
              )}

              {tab !== 'guest' ? (
                <>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t('authEmailPlaceholder')}
                    aria-label={t('authEmailPlaceholder')}
                    className="h-[2.5rem] px-3 rounded-xl bg-[#ffffff08] border border-[#ffffff20] text-white text-sm placeholder-[#ffffff45] focus:outline-none focus:border-[#4ff4f9]"
                  />
                  <input
                    required
                    type="password"
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t('authPasswordPlaceholder')}
                    aria-label={t('authPasswordPlaceholder')}
                    className="h-[2.5rem] px-3 rounded-xl bg-[#ffffff08] border border-[#ffffff20] text-white text-sm placeholder-[#ffffff45] focus:outline-none focus:border-[#4ff4f9]"
                  />
                </>
              ) : (
                <>
                  <p className="text-xs text-[#ffffffa0] leading-snug">{t('authGuestExplain')}</p>
                  <input
                    required
                    minLength={2}
                    maxLength={20}
                    value={guestNick}
                    onChange={(e) => setGuestNick(e.target.value)}
                    placeholder={t('authGuestNickPlaceholder')}
                    aria-label={t('authGuestNickPlaceholder')}
                    className="h-[2.5rem] px-3 rounded-xl bg-[#ffffff08] border border-[#ffffff20] text-white text-sm placeholder-[#ffffff45] focus:outline-none focus:border-[#4ff4f9]"
                  />
                </>
              )}

              {error && <div className="text-xs text-[#ff8a8a] font-medium">{error}</div>}

              <button
                type="submit"
                disabled={busy || (tab !== 'guest' && !isConfigured)}
                className="h-[2.7rem] rounded-xl font-bold text-sm bg-gradient-to-r from-[#4ff4f9] to-[#9c6fff] text-[#0f1729] hover:scale-[1.01] active:scale-95 transition-transform disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {busy
                  ? '...'
                  : tab === 'signup'
                    ? t('authCreateAccountBtn')
                    : tab === 'signin'
                      ? t('authSignInBtn')
                      : t('authContinueGuestBtn')}
              </button>
            </form>

            {tab !== 'guest' && (
              <div className="shrink-0 flex flex-col gap-1.5 pt-1 border-t border-[#ffffff12]">
                <span className="text-[0.7rem] text-center uppercase tracking-wider text-[#ffffff60]">
                  {t('authOrSocial')}
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    disabled={busy || !isConfigured}
                    onClick={() => void handleSocial('google')}
                    className="h-[2.3rem] rounded-xl bg-[#ffffff0a] border border-[#ffffff20] text-xs font-semibold text-white hover:bg-[#ffffff16] disabled:opacity-40"
                  >
                    Google
                  </button>
                  <button
                    type="button"
                    disabled={busy || !isConfigured}
                    onClick={() => void handleSocial('spotify')}
                    className="h-[2.3rem] rounded-xl bg-[#1db95422] border border-[#1db95470] text-xs font-semibold text-[#5eff9a] hover:bg-[#1db95435] disabled:opacity-40"
                  >
                    Spotify
                  </button>
                  <button
                    type="button"
                    disabled={busy || !isConfigured}
                    onClick={() => void handleSocial('discord')}
                    className="h-[2.3rem] rounded-xl bg-[#5865f225] border border-[#5865f280] text-xs font-semibold text-[#a5b4fc] hover:bg-[#5865f240] disabled:opacity-40"
                  >
                    Discord
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => continueAsGuest()}
                  className="text-xs text-[#ffffff80] hover:text-[#4ff4f9] py-0.5 text-center"
                >
                  {t('authPlayAnonymousLink')}
                </button>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
