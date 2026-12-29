import { useLanguage } from '../../context/LanguageContext';
import type { NetworkStatus } from '../../online/networkStatus';

export default function NetworkPill({ status }: { status: NetworkStatus }) {
  const { t } = useLanguage();
  const offline = status === 'offline';
  const connected = status === 'online';
  const label = connected ? t('networkOnline') : offline ? t('networkOffline') : t('networkReconnecting');
  return (
    <span
      role="status"
      aria-label={label}
      className={`inline-flex min-h-8 items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 text-[11px] font-bold text-white ${offline ? 'text-candy-red' : ''}`}
    >
      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${connected ? 'bg-candy-green' : offline ? 'bg-candy-red' : 'bg-candy-yellow'}`} />
      <span className="max-sm:hidden">{label}</span>
    </span>
  );
}
