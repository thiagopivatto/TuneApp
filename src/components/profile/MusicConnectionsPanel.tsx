import { useState } from 'react';
import { MusicPlatformId, MusicTaste } from '../../types/online';
import {
  startPlatformOAuth,
  syncPlatformByPublicLink,
  syncSpotifyWithToken,
  syncYouTubeWithToken,
} from '../../services/musicConnections';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { Button, Card, Chip } from '../ui';

interface Props {
  taste: MusicTaste;
  onChange: (next: MusicTaste) => Promise<void>;
}

const PLATFORM_META: {
  id: MusicPlatformId;
  label: string;
  badge: string;
  /** Cor do selo da plataforma (design system). */
  badgeTone: string;
  supportsOAuth: boolean;
  placeholderKey:
    | 'linkPlaceholderSpotify'
    | 'linkPlaceholderYoutube'
    | 'linkPlaceholderDeezer'
    | 'linkPlaceholderTidal';
}[] = [
  {
    id: 'spotify',
    label: 'Spotify',
    badge: '🟢',
    badgeTone: 'bg-candy-green',
    supportsOAuth: true,
    placeholderKey: 'linkPlaceholderSpotify',
  },
  {
    id: 'youtube',
    label: 'YouTube Music',
    badge: '🔴',
    badgeTone: 'bg-candy-red',
    supportsOAuth: true,
    placeholderKey: 'linkPlaceholderYoutube',
  },
  {
    id: 'deezer',
    label: 'Deezer',
    badge: '🟣',
    badgeTone: 'bg-candy-pink',
    supportsOAuth: false,
    placeholderKey: 'linkPlaceholderDeezer',
  },
  {
    id: 'tidal',
    label: 'Tidal',
    badge: '🔵',
    badgeTone: 'bg-candy-blue',
    supportsOAuth: false,
    placeholderKey: 'linkPlaceholderTidal',
  },
];

export default function MusicConnectionsPanel({ taste, onChange }: Props) {
  const { t } = useLanguage();
  const { isConfigured, session } = useAuth();
  const [activeLinkPlatform, setActiveLinkPlatform] = useState<MusicPlatformId | null>(null);
  const [linkInput, setLinkInput] = useState('');
  const [busyPlatform, setBusyPlatform] = useState<MusicPlatformId | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const handleOAuth = async (platform: 'spotify' | 'youtube') => {
    setFeedback(null);
    setBusyPlatform(platform);
    try {
      const providerToken = session?.provider_token;
      const currentProvider = session?.user?.app_metadata?.provider;
      if (providerToken && ((platform === 'spotify' && currentProvider === 'spotify') || (platform === 'youtube' && currentProvider === 'google'))) {
        const next =
          platform === 'spotify'
            ? await syncSpotifyWithToken(providerToken, taste)
            : await syncYouTubeWithToken(providerToken, taste);
        await onChange(next);
        setFeedback({ ok: true, text: t('platformSyncedSuccess') });
        setBusyPlatform(null);
        return;
      }
      await startPlatformOAuth(platform);
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : t('platformSyncError') });
      setBusyPlatform(null);
    }
  };

  const handleImportLink = async (platform: MusicPlatformId) => {
    // Defensivo: o botao Importar ja fica desabilitado quando o campo esta vazio, entao esta guarda e inalcancavel pela UI.
    /* v8 ignore next -- @preserve */
    if (!linkInput.trim()) return;
    setFeedback(null);
    setBusyPlatform(platform);
    try {
      const next = await syncPlatformByPublicLink(platform, linkInput, taste);
      await onChange(next);
      setActiveLinkPlatform(null);
      setLinkInput('');
      setFeedback({ ok: true, text: t('platformSyncedSuccess') });
    } catch {
      setFeedback({ ok: false, text: t('platformSyncError') });
    } finally {
      setBusyPlatform(null);
    }
  };

  const handleDisconnect = async (platform: MusicPlatformId) => {
    const nextPlatforms = { ...taste.connectedPlatforms };
    delete nextPlatforms[platform];
    await onChange({ ...taste, connectedPlatforms: nextPlatforms });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {PLATFORM_META.map((item) => {
          const connected = taste.connectedPlatforms[item.id];
          const busy = busyPlatform === item.id;
          const linkOpen = activeLinkPlatform === item.id;
          return (
            <Card
              key={item.id}
              tone="white"
              role="group"
              aria-label={item.label}
              className={`!p-3 flex flex-col gap-2 shadow-pop-sm ${busy ? 'motion-safe:animate-pulse' : ''}`}
            >
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className={`w-10 h-10 shrink-0 rounded-full border-[3px] border-ink flex items-center justify-center text-lg ${item.badgeTone}`}
                >
                  {item.badge}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-display text-lg font-bold leading-tight truncate">{item.label}</div>
                  {connected ? (
                    <Chip tone="green" className="max-w-full truncate">
                      ✓ {connected.externalName ?? item.label} ({connected.artistsImported})
                    </Chip>
                  ) : (
                    <div className="text-xs font-semibold opacity-70 truncate">{t('platformNotConnected')}</div>
                  )}
                </div>
                {connected && (
                  <Button
                    variant="light"
                    size="sm"
                    aria-label={t('profDisconnect')}
                    title={t('profDisconnect')}
                    onClick={() => void handleDisconnect(item.id)}
                    className="shrink-0 min-h-[44px] min-w-[44px] !px-2"
                  >
                    ✕
                  </Button>
                )}
              </div>

              <div className="flex gap-2">
                {item.supportsOAuth && (
                  <Button
                    variant="green"
                    size="sm"
                    disabled={busy || !isConfigured}
                    onClick={() => void handleOAuth(item.id as 'spotify' | 'youtube')}
                    className="flex-1 min-h-[44px]"
                  >
                    {busy ? t('profSyncing') : t('profConnect')}
                  </Button>
                )}
                <Button
                  variant="light"
                  size="sm"
                  disabled={busy}
                  aria-expanded={linkOpen}
                  onClick={() => {
                    setActiveLinkPlatform((cur) => (cur === item.id ? null : item.id));
                    setLinkInput('');
                    setFeedback(null);
                  }}
                  className="flex-1 min-h-[44px]"
                >
                  {t('importByLinkBtn')}
                </Button>
              </div>

              {linkOpen && (
                <div className="flex gap-2 items-center">
                  <input
                    value={linkInput}
                    onChange={(e) => setLinkInput(e.target.value)}
                    placeholder={t(item.placeholderKey)}
                    className="flex-1 min-w-0 min-h-[44px] px-3 rounded-2xl bg-white border-[3px] border-ink text-sm font-semibold text-ink placeholder:text-ink/50 focus:outline-none focus:ring-4 focus:ring-grape-300"
                  />
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={busyPlatform !== null || !linkInput.trim()}
                    onClick={() => void handleImportLink(item.id)}
                    className="shrink-0 min-h-[44px]"
                  >
                    {t('importConfirmBtn')}
                  </Button>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {feedback && (
        <div
          role={feedback.ok ? 'status' : 'alert'}
          className={`px-3 py-2 rounded-2xl border-[3px] border-ink text-sm font-bold ${
            feedback.ok ? 'bg-candy-green text-ink' : 'bg-candy-red text-white'
          }`}
        >
          {feedback.text}
        </div>
      )}
    </div>
  );
}
