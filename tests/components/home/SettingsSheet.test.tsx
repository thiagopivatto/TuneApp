import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SettingsSheet from '../../../src/components/home/SettingsSheet';
import { LanguageProvider } from '../../../src/context/LanguageContext';
import { VolumeProvider } from '../../../src/context/VolumeContext';
import { translations } from '../../../src/i18n/translations';

vi.mock('../../../src/audio/audioEngine', () => ({ audioEngine: { setVolume: vi.fn() } }));
vi.mock('../../../src/context/AuthContext', () => ({
  useAuth: () => ({ profile: null, isGuest: true }),
}));

const pt = translations.pt;

function renderSheet(onRules?: () => void) {
  localStorage.setItem('language', 'pt');
  localStorage.setItem('volume', '65');
  render(
    <LanguageProvider>
      <VolumeProvider>
        <SettingsSheet open onClose={() => undefined} onOpenProfile={() => undefined} onRules={onRules} />
      </VolumeProvider>
    </LanguageProvider>
  );
}

describe('folha de configurações', () => {
  afterEach(() => {
    document.documentElement.classList.remove('reduce-motion');
    document.documentElement.style.fontSize = '';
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
});
