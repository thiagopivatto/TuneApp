import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { canOpenAdmin } from '../../services/admin';
import { useVolume } from '../../context/VolumeContext';
import { readReduceMotion, readTextSize, setReduceMotion, setTextSize, type TextSize } from '../../ui/comfort';
import { playUiClick, uiSoundsEnabled } from '../../utils/uiSound';
import LanguageSelector from '../LanguageSelector';
import { Button, Modal } from '../ui';

const NOTIFY_KEY = 'tuneapp.notifyInvites';

export function invitesEnabled(): boolean {
  return localStorage.getItem(NOTIFY_KEY) !== '0';
}

interface Props {
  open: boolean;
  onClose: () => void;
  onOpenProfile: () => void;
  /** Abre as regras do jogo. */
  onRules?: () => void;
}

type LegalPage = 'terms' | 'privacy' | 'license' | 'creator';

const TEXT_SIZES: TextSize[] = ['sm', 'md', 'lg'];

const TEXT_LABEL: Record<TextSize, 'settingsTextSmall' | 'settingsTextNormal' | 'settingsTextLarge'> = {
  sm: 'settingsTextSmall',
  md: 'settingsTextNormal',
  lg: 'settingsTextLarge',
};

function SettingSwitch({
  label,
  off,
  on,
  checked,
  onChange,
}: {
  label: string;
  off: string;
  on: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm font-bold">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className="flex overflow-hidden rounded-full border-[3px] border-ink"
      >
        <span className={`px-2.5 py-1 text-xs font-bold ${checked ? 'bg-white text-ink' : 'bg-candy-yellow text-ink'}`}>{off}</span>
        <span className={`px-2.5 py-1 text-xs font-bold ${checked ? 'bg-candy-yellow text-ink' : 'bg-white text-ink'}`}>{on}</span>
      </button>
    </div>
  );
}

/** Idioma, volume, mudo, movimento, texto, avisos e o atalho do perfil. Separado da partida. */
function storedVolume(fallback: number): number {
  const raw = localStorage.getItem('volume');
  const parsed = raw === null ? Number.NaN : Number(raw);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(100, Math.max(0, Math.round(parsed)));
}

export default function SettingsSheet({ open, onClose, onOpenProfile, onRules }: Props) {
  const { t } = useLanguage();
  const [legal, setLegal] = useState<LegalPage | null>(null);
  const [copied, setCopied] = useState(false);

  const shareLink = async (referral: boolean) => {
    const url = window.location.origin;
    const text = t(referral ? 'legalReferralText' : 'legalShareText');
    try {
      if (navigator.share) {
        await navigator.share({ title: t('title'), text, url });
        return;
      }
    } catch {
      return;
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`);
    } catch {
      // Sem área de transferência: o aviso abaixo ainda confirma a tentativa.
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const legalCopy: Record<LegalPage, string> = {
    terms: t('legalTermsBody'),
    privacy: t('legalPrivacyBody'),
    license: t('legalLicenseBody'),
    creator: t('legalCreatorBody'),
  };
  const legalTitle: Record<LegalPage, string> = {
    terms: t('legalTerms'),
    privacy: t('legalPrivacy'),
    license: t('legalLicense'),
    creator: t('legalCreator'),
  };
  const links: [string, () => void][] = [
    ...(onRules
      ? ([
          [
            t('rules'),
            () => {
              onClose();
              onRules();
            },
          ],
        ] as [string, () => void][])
      : []),
    [t('legalTerms'), () => setLegal('terms')],
    [t('legalPrivacy'), () => setLegal('privacy')],
    [t('legalLicense'), () => setLegal('license')],
    [t('legalCreator'), () => setLegal('creator')],
    [t('legalShare'), () => void shareLink(false)],
    [t('legalReferral'), () => void shareLink(true)],
  ];
  const auth = useAuth();
  const { volume, setVolume, setIsMuted } = useVolume();
  const [shown, setShown] = useState(() => storedVolume(volume));
  const [muted, setMuted] = useState(() => localStorage.getItem('isMuted') === 'true');
  const [motionOff, setMotionOff] = useState(readReduceMotion);
  const [textSize, setTextSizeShown] = useState(readTextSize);
  const [notify, setNotify] = useState(invitesEnabled);
  const [uiSound, setUiSound] = useState(uiSoundsEnabled);

  return (
    <>
    <Modal open={open} onClose={onClose} title={t('settingsTitle')}>
      <div className="flex flex-col gap-4">
        <LanguageSelector />
        <label className="flex flex-col gap-1 text-sm font-bold">
          {t('settingsVolume')}
          <input
            type="range"
            min={0}
            max={100}
            aria-label={t('settingsVolume')}
            value={shown}
            onChange={(event) => {
              const next = Number(event.target.value);
              setShown(next);
              setVolume(next);
            }}
          />
        </label>
        <SettingSwitch
          label={t('settingsMute')}
          off={t('settingsOff')}
          on={t('settingsOn')}
          checked={muted}
          onChange={(next) => {
            setMuted(next);
            setIsMuted(next);
          }}
        />
        <SettingSwitch
          label={t('settingsMotion')}
          off={t('settingsOff')}
          on={t('settingsOn')}
          checked={motionOff}
          onChange={(next) => {
            setMotionOff(next);
            setReduceMotion(next);
          }}
        />
        <div className="flex flex-col gap-1">
          <span className="text-sm font-bold">{t('settingsText')}</span>
          <div className="flex overflow-hidden rounded-full border-[3px] border-ink" role="radiogroup" aria-label={t('settingsText')}>
            {TEXT_SIZES.map((size) => (
              <button
                key={size}
                type="button"
                role="radio"
                aria-checked={textSize === size}
                onClick={() => {
                  setTextSizeShown(size);
                  setTextSize(size);
                  playUiClick();
                }}
                className={`flex-1 px-3 py-2 text-sm font-bold ${
                  textSize === size ? 'bg-candy-yellow text-ink' : 'bg-white text-ink'
                }`}
              >
                {t(TEXT_LABEL[size])}
              </button>
            ))}
          </div>
        </div>
        <SettingSwitch
          label={t('settingsUiSounds')}
          off={t('settingsOff')}
          on={t('settingsOn')}
          checked={uiSound}
          onChange={(next) => {
            localStorage.setItem('tuneapp.uiSounds', next ? '1' : '0');
            setUiSound(next);
          }}
        />
        <SettingSwitch
          label={t('settingsNotify')}
          off={t('settingsOff')}
          on={t('settingsOn')}
          checked={notify}
          onChange={(next) => {
            localStorage.setItem(NOTIFY_KEY, next ? '1' : '0');
            setNotify(next);
          }}
        />
        <Button
          variant="blue"
          onClick={() => {
            onClose();
            onOpenProfile();
          }}
        >
          {t('settingsProfile')}
        </Button>
        {canOpenAdmin(auth.profile) && (
          <Button variant="light" onClick={() => window.location.assign('/admin')}>
            {t('adminTitle')}
          </Button>
        )}
        <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 border-t-2 border-ink/15 pt-3 text-xs font-bold">
          {links.map(([label, action], index) => (
            <span key={label} className="inline-flex items-center">
              {index > 0 && <span className="px-1 opacity-40">·</span>}
              <button type="button" className="rounded-full px-1.5 py-1 underline-offset-2 hover:underline" onClick={action}>
                {label}
              </button>
            </span>
          ))}
          {copied && (
            <span role="status" className="ml-1 text-grape-700">
              {t('legalCopied')}
            </span>
          )}
        </div>
      </div>
    </Modal>
    <Modal open={legal !== null} onClose={() => setLegal(null)} title={legal ? legalTitle[legal] : ''} closeLabel={t('homeClose')} size="sm">
      <p className="text-base font-semibold leading-relaxed text-ink">{legal ? legalCopy[legal] : ''}</p>
    </Modal>
    </>
  );
}
