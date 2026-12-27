import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SettingsSheet from '../../../src/components/home/SettingsSheet';
import { LanguageProvider } from '../../../src/context/LanguageContext';
import { VolumeProvider } from '../../../src/context/VolumeContext';
import { translations } from '../../../src/i18n/translations';

vi.mock('../../../src/audio/audioEngine', () => ({ audioEngine: { setVolume: vi.fn() } }));
const authState = vi.hoisted(() => ({ profile: null as { isAdmin?: boolean } | null }));
vi.mock('../../../src/context/AuthContext', () => ({
  useAuth: () => ({ profile: authState.profile, isGuest: true }),
}));

const pt = translations.pt;

function renderSheet(onRules?: () => void, extra: { onClose?: () => void; onOpenProfile?: () => void; keepVolume?: boolean } = {}) {
  localStorage.setItem('language', 'pt');
  if (!extra.keepVolume && localStorage.getItem('volume') === null) localStorage.setItem('volume', '65');
  render(
    <LanguageProvider>
      <VolumeProvider>
        <SettingsSheet
          open
          onClose={extra.onClose ?? (() => undefined)}
          onOpenProfile={extra.onOpenProfile ?? (() => undefined)}
          onRules={onRules}
        />
      </VolumeProvider>
    </LanguageProvider>
  );
}

describe('folha de configurações', () => {
  beforeEach(() => {
    authState.profile = null;
  });

  afterEach(() => {
    document.documentElement.classList.remove('reduce-motion');
    document.documentElement.style.fontSize = '';
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('mostra mudo, menos movimento e tamanho do texto sem reescrever o volume', async () => {
    const user = userEvent.setup();
    renderSheet();

    expect(screen.getByRole('switch', { name: pt.settingsMute })).toBeInTheDocument();
    expect(screen.getByRole('switch', { name: pt.settingsMotion })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: pt.settingsTextLarge })).toBeInTheDocument();

    await user.click(screen.getByRole('switch', { name: pt.settingsMute }));
    await user.click(screen.getByRole('switch', { name: pt.settingsMotion }));
    await user.click(screen.getByRole('radio', { name: pt.settingsTextLarge }));

    expect(localStorage.getItem('volume')).toBe('65');
    expect(localStorage.getItem('isMuted')).toBe('true');
    expect(localStorage.getItem('tuneapp.reduceMotion')).toBe('1');
    expect(localStorage.getItem('tuneapp.textSize')).toBe('lg');
    expect(document.documentElement).toHaveClass('reduce-motion');
    expect(document.documentElement.style.fontSize).toBe('22px');
  });

  it('traz regras, textos legais e convite na mesma folha, e os textos abrem o mesmo popup', async () => {
    const user = userEvent.setup();
    const onRules = vi.fn();
    renderSheet(onRules);

    for (const name of [pt.legalTerms, pt.legalPrivacy, pt.legalLicense, pt.legalCreator, pt.legalShare, pt.legalReferral]) {
      expect(screen.getByRole('button', { name })).toBeInTheDocument();
    }
    await user.click(screen.getByRole('button', { name: pt.legalTerms }));
    expect(screen.getByText(pt.legalTermsBody)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: pt.rules }));
    expect(onRules).toHaveBeenCalledTimes(1);
  });

  it('volume, sons, avisos, perfil e textos legais', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onOpenProfile = vi.fn();
    renderSheet(undefined, { onClose, onOpenProfile });

    fireEvent.change(screen.getByRole('slider', { name: pt.settingsVolume }), { target: { value: '40' } });
    expect(localStorage.getItem('volume')).toBe('40');

    await user.click(screen.getByRole('switch', { name: pt.settingsUiSounds }));
    expect(localStorage.getItem('tuneapp.uiSounds')).toBe('0');
    await user.click(screen.getByRole('switch', { name: pt.settingsNotify }));
    expect(localStorage.getItem('tuneapp.notifyInvites')).toBe('0');

    await user.click(screen.getByRole('button', { name: pt.settingsProfile }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onOpenProfile).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: pt.legalPrivacy }));
    expect(screen.getByText(pt.legalPrivacyBody)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: pt.homeClose }));
    expect(screen.queryByText(pt.legalPrivacyBody)).toBeNull();

    await user.click(screen.getByRole('button', { name: pt.legalLicense }));
    expect(screen.getByText(pt.legalLicenseBody)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: pt.homeClose }));
    await user.click(screen.getByRole('button', { name: pt.legalCreator }));
    expect(screen.getByText(pt.legalCreatorBody)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: pt.homeClose }));
  });

  it('volume invalido ou fora da faixa cai no padrao ou no limite', () => {
    localStorage.setItem('volume', 'nao-numero');
    renderSheet();
    expect(screen.getByRole('slider', { name: pt.settingsVolume })).toHaveValue('100');
  });

  it('volume acima de 100 e limitado', () => {
    localStorage.setItem('volume', '180');
    renderSheet();
    expect(screen.getByRole('slider', { name: pt.settingsVolume })).toHaveValue('100');
  });

  it('sem volume salvo usa o volume atual do contexto', () => {
    localStorage.removeItem('volume');
    renderSheet(undefined, { keepVolume: true });
    expect(screen.getByRole('slider', { name: pt.settingsVolume })).toHaveValue('100');
  });

  it('sons e avisos voltam a ligar depois de desligar', async () => {
    const user = userEvent.setup();
    renderSheet();
    await user.click(screen.getByRole('switch', { name: pt.settingsUiSounds }));
    await user.click(screen.getByRole('switch', { name: pt.settingsUiSounds }));
    expect(localStorage.getItem('tuneapp.uiSounds')).toBe('1');
    await user.click(screen.getByRole('switch', { name: pt.settingsNotify }));
    await user.click(screen.getByRole('switch', { name: pt.settingsNotify }));
    expect(localStorage.getItem('tuneapp.notifyInvites')).toBe('1');
  });

  it('compartilhar usa a folha do aparelho quando existe', async () => {
    const user = userEvent.setup();
    const share = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'share', { configurable: true, value: share });
    renderSheet();
    await user.click(screen.getByRole('button', { name: pt.legalShare }));
    expect(share).toHaveBeenCalled();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('se a folha de compartilhar falhar, nao copia', async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: vi.fn(async () => {
        throw new Error('cancel');
      }),
    });
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    renderSheet();
    await user.click(screen.getByRole('button', { name: pt.legalReferral }));
    expect(writeText).not.toHaveBeenCalled();
  });

  it('sem compartilhar, copia o link e mostra o aviso', async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, 'share', { configurable: true, writable: true, value: undefined });
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    renderSheet();
    await user.click(screen.getByRole('button', { name: pt.legalShare }));
    expect(await screen.findByRole('status')).toHaveTextContent(pt.legalCopied);
    expect(writeText).toHaveBeenCalled();
  });

  it('falha ao copiar ainda mostra o aviso', async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: vi.fn(async () => {
          throw new Error('denied');
        }),
      },
    });
    renderSheet();
    await user.click(screen.getByRole('button', { name: pt.legalReferral }));
    expect(screen.getByRole('status')).toHaveTextContent(pt.legalCopied);
  });

  it('admin abre o painel', async () => {
    const user = userEvent.setup();
    authState.profile = { isAdmin: true };
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign, origin: window.location.origin });
    renderSheet();
    await user.click(screen.getByRole('button', { name: pt.adminTitle }));
    expect(assign).toHaveBeenCalledWith('/admin');
  });
});
