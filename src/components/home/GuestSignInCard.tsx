import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';

/** Link discreto: abre o modal de e-mail, sem provedor social. */
export default function GuestSignInCard() {
  const { t } = useLanguage();
  const auth = useAuth();

  return (
    <button
      type="button"
      onClick={() => auth.openAuthModal('signin')}
      className="shrink-0 rounded-full px-2 py-1 text-sm font-bold text-white underline decoration-white/40 underline-offset-2 hover:bg-white/10"
    >
      {t('authSignInTab')}
    </button>
  );
}
