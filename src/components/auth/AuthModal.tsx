import { FormEvent, useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { Source } from '../../types/game';
import { Button, Modal } from '../ui';
import SignupTaste from './SignupTaste';

const INPUT =
  'h-10 w-full px-3 rounded-2xl border-[3px] border-ink bg-white text-ink text-sm font-semibold placeholder:text-ink/40 focus:outline-none focus:ring-4 focus:ring-candy-blue/60';

/** Modal curto: criar conta ou entrar com e-mail, e seguir como visitante. */
export default function AuthModal() {
  const {
    authModalOpen,
    authModalTab,
    authModalReason,
    closeAuthModal,
    isConfigured,
    guest,
    taste,
    signUpQuick,
    signInPassword,
    continueAsGuest,
    updateTaste,
  } = useAuth();
  const { t } = useLanguage();

  const [emailTab, setEmailTab] = useState<'signup' | 'signin'>(authModalTab);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [guestNick, setGuestNick] = useState(guest.displayName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tasteStep, setTasteStep] = useState<'account' | 'styles' | 'bands'>('account');
  const [pickedGenres, setPickedGenres] = useState<Source[]>([]);
  const [pickedArtists, setPickedArtists] = useState<Source[]>([]);
  const [savingTaste, setSavingTaste] = useState(false);

  useEffect(() => {
    if (!authModalOpen) return;
    setEmailTab(authModalTab);
    setGuestNick(guest.displayName);
    setError(null);
    setNotice(null);
    setTasteStep('account');
    setPickedGenres([]);
    setPickedArtists([]);
  }, [authModalOpen, authModalTab, guest.displayName]);

  const describeError = (err: unknown): string => {
    const code = err instanceof Error ? err.message : '';
    if (code === 'USERNAME_TAKEN') return t('authUsernameTaken');
    if (code === 'INVALID_USERNAME') return t('authInvalidUsername');
    if (code === 'SUPABASE_NOT_CONFIGURED') return t('supabaseMissingHint');
    return code || t('authGenericError');
  };

  const handleEmailSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      if (emailTab === 'signup') {
        const outcome = await signUpQuick({ username, email, password });
        setTasteStep('styles');
        if (outcome.needsConfirmation) setNotice(t('authConfirmEmailSent'));
      } else {
        await signInPassword({ email, password });
      }
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  const guestName = guestNick.trim().length >= 2 ? guestNick.trim() : guest.displayName;

  const saveTaste = async () => {
    setSavingTaste(true);
    setError(null);
    try {
      await updateTaste({
        ...taste,
        favoriteGenres: pickedGenres,
        favoriteArtists: pickedArtists.slice(0, 24),
      });
      closeAuthModal();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setSavingTaste(false);
    }
  };

  return (
    <Modal
      open={authModalOpen}
      onClose={closeAuthModal}
      title={t('authTitle')}
      closeLabel={t('cancel')}
      size={tasteStep === 'account' ? 'sm' : 'lg'}
    >
      <div className="flex flex-col gap-3">
        {authModalReason && (
          <div className="px-3 py-2 rounded-2xl border-[3px] border-ink bg-candy-yellow text-sm font-bold">
            🔒 {authModalReason}
          </div>
        )}

        {!isConfigured && (
          <div className="px-3 py-2 rounded-2xl border-[3px] border-ink bg-white text-sm font-semibold">
            {t('supabaseMissingHint')}
          </div>
        )}

        {tasteStep !== 'account' ? (
          <SignupTaste
            step={tasteStep}
            genres={pickedGenres}
            artists={pickedArtists}
            onGenres={setPickedGenres}
            onArtists={setPickedArtists}
            onNext={() => setTasteStep('bands')}
            onBack={() => setTasteStep('styles')}
            onDone={() => void saveTaste()}
            busy={savingTaste}
          />
        ) : (
        <form onSubmit={handleEmailSubmit} className="flex flex-col gap-2">
            <div className="grid grid-cols-2 gap-2" role="tablist">
              {(
                [
                  { id: 'signup', label: t('authSignUpTab') },
                  { id: 'signin', label: t('authSignInTab') },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={emailTab === item.id}
                  onClick={() => {
                    setEmailTab(item.id);
                    setError(null);
                    setNotice(null);
                  }}
                  className={`min-h-[2.75rem] rounded-2xl border-[3px] border-ink font-display font-semibold ${
                    emailTab === item.id ? 'bg-candy-blue shadow-pop-sm' : 'bg-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {emailTab === 'signup' && (
              <>
                <p className="text-xs font-semibold opacity-70">{t('authQuickSignUpHint')}</p>
                <input
                  required
                  minLength={3}
                  maxLength={18}
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  placeholder={t('authUsernamePlaceholder')}
                  aria-label={t('authUsernamePlaceholder')}
                  className={INPUT}
                />
              </>
            )}

            <input
              required
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder={t('authEmailPlaceholder')}
              aria-label={t('authEmailPlaceholder')}
              className={INPUT}
            />
            <input
              required
              type="password"
              minLength={6}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={t('authPasswordPlaceholder')}
              aria-label={t('authPasswordPlaceholder')}
              className={INPUT}
            />

            <Button type="submit" variant="pink" size="md" block disabled={busy || !isConfigured}>
              {busy ? '...' : emailTab === 'signup' ? t('authCreateAccountBtn') : t('authSignInBtn')}
            </Button>
          </form>
        )}

        {tasteStep === 'account' && (
          <>
            <label className="flex flex-col gap-1 text-xs font-bold uppercase tracking-wide">
              {t('authGuestNickLabel')}
              <input
                minLength={2}
                maxLength={20}
                value={guestNick}
                onChange={(event) => setGuestNick(event.target.value)}
                placeholder={t('authGuestNickPlaceholder')}
                className={`${INPUT} normal-case tracking-normal`}
              />
            </label>
            <Button variant="light" size="sm" block onClick={() => continueAsGuest(guestNick)}>
              {t('authPlayNowGuest', { name: guestName })}
            </Button>
          </>
        )}

        {notice && (
          <div role="status" className="px-3 py-2 rounded-2xl border-[3px] border-ink bg-candy-mint text-sm font-bold">
            {notice}
          </div>
        )}
        {error && (
          <div role="alert" className="px-3 py-2 rounded-2xl border-[3px] border-ink bg-candy-red text-white text-sm font-bold">
            {error}
          </div>
        )}
      </div>
    </Modal>
  );
}
