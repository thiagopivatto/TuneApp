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

interface Props {
  taste: MusicTaste;
  onChange: (next: MusicTaste) => Promise<void>;
}

const PLATFORM_META: {
  id: MusicPlatformId;
  label: string;
  badge: string;
  accent: string;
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
    accent: 'border-[#1db95460] bg-[#1db95414]',
    supportsOAuth: true,
    placeholderKey: 'linkPlaceholderSpotify',
  },
  {
    id: 'youtube',
    label: 'YouTube Music',
    badge: '🔴',
    accent: 'border-[#ef444460] bg-[#ef444414]',
    supportsOAuth: true,
    placeholderKey: 'linkPlaceholderYoutube',
  },
  {
    id: 'deezer',
    label: 'Deezer',
    badge: '🟣',
    accent: 'border-[#a855f760] bg-[#a855f714]',
    supportsOAuth: false,
    placeholderKey: 'linkPlaceholderDeezer',
  },
  {
    id: 'tidal',
    label: 'Tidal',
    badge: '⚪',
    accent: 'border-[#94a3b860] bg-[#94a3b814]',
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
    <div className="flex flex-col gap-1.5">
      <div className="grid grid-cols-2 gap-1.5">
        {PLATFORM_META.map((item) => {
          const connected = taste.connectedPlatforms[item.id];
          const busy = busyPlatform === item.id;
          return (
            <div
              key={item.id}
              className={`p-2 rounded-xl border flex flex-col gap-1 ${item.accent}`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-bold text-white flex items-center gap-1 truncate">
                  <span aria-hidden="true">{item.badge}</span>
                  {item.label}
                </span>
                {connected && (
                  <button
                    type="button"
                    onClick={() => void handleDisconnect(item.id)}
                    className="text-[0.65rem] text-[#ffffff80] hover:text-[#ff8a8a]"
                  >
                    ✕
                  </button>
                )}
              </div>

              {connected ? (
                <div className="text-[0.68rem] text-[#6dff9c] truncate">
                  ✓ {connected.externalName ?? item.label} ({connected.artistsImported})
                </div>
              ) : (
                <div className="text-[0.68rem] text-[#ffffff80] truncate">{t('platformNotConnected')}</div>
              )}

              <div className="flex gap-1 mt-0.5">
                {item.supportsOAuth && (
                  <button
                    type="button"
                    disabled={busy || !isConfigured}
                    onClick={() => void handleOAuth(item.id as 'spotify' | 'youtube')}
                    className="flex-1 h-[1.75rem] px-1.5 rounded-lg bg-[#ffffff18] hover:bg-[#ffffff28] text-[0.68rem] font-bold text-white disabled:opacity-40 truncate"
                  >
                    {busy ? '...' : 'OAuth'}
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setActiveLinkPlatform((cur) => (cur === item.id ? null : item.id));
                    setLinkInput('');
                    setFeedback(null);
                  }}
                  className="flex-1 h-[1.75rem] px-1.5 rounded-lg bg-[#ffffff10] hover:bg-[#ffffff20] border border-[#ffffff20] text-[0.68rem] font-semibold text-[#cbd5e1] truncate"
                >
                  {t('importByLinkBtn')}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {activeLinkPlatform && (
        <div className="flex gap-1.5 items-center pt-0.5">
          <input
            value={linkInput}
            onChange={(e) => setLinkInput(e.target.value)}
            placeholder={
              // Defensivo: activeLinkPlatform sempre vem de PLATFORM_META, entao o fallback e inalcancavel.
              /* v8 ignore next -- @preserve */
              t(PLATFORM_META.find((p) => p.id === activeLinkPlatform)?.placeholderKey ?? 'linkPlaceholderDeezer')
            }
            className="flex-1 min-w-0 h-[2.1rem] px-2.5 rounded-xl bg-[#ffffff0a] border border-[#4ff4f960] text-xs text-white placeholder-[#ffffff45] focus:outline-none"
          />
          <button
            type="button"
            disabled={busyPlatform !== null || !linkInput.trim()}
            onClick={() => void handleImportLink(activeLinkPlatform)}
            className="h-[2.1rem] px-3 rounded-xl bg-[#4ff4f9] text-[#0f1729] text-xs font-bold disabled:opacity-40"
          >
            {t('importConfirmBtn')}
          </button>
        </div>
      )}

      {feedback && (
        <div className={`text-[0.7rem] ${feedback.ok ? 'text-[#6dff9c]' : 'text-[#ff8a8a]'}`}>{feedback.text}</div>
      )}
    </div>
  );
}
