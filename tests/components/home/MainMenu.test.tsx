import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MainMenu, { HomeTab } from '../../../src/components/home/MainMenu';
import { translations } from '../../../src/i18n/translations';
import { renderWithProviders } from '../../helpers/g8-render';
import { setAuth, type AuthValue } from '../../helpers/g9-auth';
import { setReducedMotion } from '../../mocks/motionState';

vi.mock('../../../src/context/AuthContext', async () => {
  const helper = await import('../../helpers/g9-auth');
  return { useAuth: () => helper.authHolder.current };
});

vi.mock('../../../src/components/LanguageSelector', () => ({
  default: () => <div data-testid="language-selector" />,
}));

const pt = translations.pt;

function setup(auth: Partial<AuthValue> = {}, level = 3, tab: HomeTab = 'solo') {
  setAuth(auth);
  const handlers = {
    onSolo: vi.fn(),
    onOnline: vi.fn(),
    onStats: vi.fn(),
    onProfile: vi.fn(),
    onPowerUps: vi.fn(),
  };
  renderWithProviders(
    <MainMenu level={level} tab={tab} settings={<div>ajustes</div>} {...handlers}>
      <div>conteudo</div>
    </MainMenu>
  );
  return { ...handlers, user: userEvent.setup() };
}

beforeEach(() => {
  localStorage.setItem('language', 'pt');
});

describe('MainMenu', () => {
  it('mostra o titulo, a frase, o nome, o avatar e o nivel', () => {
    setup({ displayName: 'Thiago', avatarUrl: '🦊' });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(pt.title);
    expect(screen.getByText(pt.tagline)).toBeInTheDocument();
    expect(screen.getByText('Thiago')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: pt.profile })).toHaveTextContent('👤');
    expect(screen.getByRole('button', { name: pt.profile })).not.toHaveTextContent('🦊');
    expect(screen.getByText('Nv. 3')).toBeInTheDocument();
  });

  it('o icone de quem esta logado abre o perfil', async () => {
    const { user, onProfile } = setup();
    await user.click(screen.getByRole('button', { name: pt.profile }));
    expect(onProfile).toHaveBeenCalledTimes(1);
  });

  it('visitante: o icone abre o login e o lapis edita apelido e icone', async () => {
    const auth = setAuth({ isGuest: true, isAuthenticated: false, displayName: 'Me', avatarUrl: '🎧' });
    const handlers = {
      onSolo: vi.fn(),
      onOnline: vi.fn(),
      onStats: vi.fn(),
      onProfile: vi.fn(),
    };
    renderWithProviders(
      <MainMenu level={3} tab="solo" {...handlers}>
        <div>conteudo</div>
      </MainMenu>
    );
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: pt.profile }));
    expect(auth.openAuthModal).toHaveBeenCalledWith('signup');
    expect(handlers.onProfile).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: pt.homePencil }));
    await user.click(screen.getByRole('button', { name: '🎸' }));
    expect(auth.updateProfile).toHaveBeenCalledWith({ avatarUrl: '🎸' });

    const name = screen.getByRole('textbox', { name: pt.displayNamePlaceholder });
    await user.clear(name);
    await user.type(name, 'Ana');
    await user.tab();
    expect(auth.updateProfile).toHaveBeenCalledWith({ displayName: 'Ana' });
  });

  it('visitante: nome curto, igual ou so espacos volta ao apelido atual', async () => {
    const auth = setAuth({ isGuest: true, isAuthenticated: false, displayName: 'Me', avatarUrl: '🎧' });
    renderWithProviders(
      <MainMenu level={3} tab="solo" onSolo={vi.fn()} onOnline={vi.fn()} onStats={vi.fn()} onProfile={vi.fn()}>
        <div>conteudo</div>
      </MainMenu>
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: pt.homePencil }));
    const name = screen.getByRole('textbox', { name: pt.displayNamePlaceholder });

    await user.clear(name);
    await user.type(name, 'A');
    await user.tab();
    expect(auth.updateProfile).not.toHaveBeenCalled();
    expect(name).toHaveValue('Me');

    await user.clear(name);
    await user.type(name, 'Me');
    await user.keyboard('{Enter}');
    expect(auth.updateProfile).not.toHaveBeenCalled();
    expect(name).toHaveValue('Me');

    await user.click(screen.getByRole('button', { name: '🎧' }));
    expect(auth.updateProfile).not.toHaveBeenCalled();
  });

  it('o botao Jogar solo e o Jogar online chamam seus callbacks', async () => {
    const { user, onSolo, onOnline } = setup();
    await user.click(screen.getByRole('button', { name: new RegExp(pt.homePlaySolo) }));
    await user.click(screen.getByRole('button', { name: new RegExp(pt.homePlayOnline) }));
    expect(onSolo).toHaveBeenCalledTimes(1);
    expect(onOnline).toHaveBeenCalledTimes(1);
  });

  it('a aba de duelo no mesmo aparelho nao existe', () => {
    setup();
    expect(screen.queryByRole('button', { name: new RegExp(pt.homePlayVersus) })).toBeNull();
    expect(screen.queryByRole('button', { name: new RegExp(`^${pt.multi_duel}$`) })).toBeNull();
    expect(screen.queryByRole('button', { name: new RegExp(`^${pt.multi_turns}$`) })).toBeNull();
  });

  it('atalhos: estatisticas e perfil, sem historico no topo', async () => {
    const { user, onStats, onProfile } = setup();
    expect(screen.queryByRole('button', { name: new RegExp(pt.homeHistory) })).toBeNull();
    await user.click(screen.getByRole('button', { name: new RegExp(pt.homeStats) }));
    await user.click(screen.getByRole('button', { name: pt.profile }));
    expect(onStats).toHaveBeenCalledTimes(1);
    expect(onProfile).toHaveBeenCalledTimes(1);
  });

  it('o atalho de power-ups no topo chama o callback', async () => {
    const { user, onPowerUps } = setup();
    await user.click(screen.getByRole('button', { name: pt.powerUps }));
    expect(onPowerUps).toHaveBeenCalledTimes(1);
  });

  it('nao tem rodape: regras e textos legais ficam nos ajustes e o idioma no menu', () => {
    setup();
    expect(screen.queryByRole('contentinfo')).toBeNull();
    expect(screen.queryByRole('button', { name: pt.rules })).toBeNull();
    expect(screen.queryByRole('button', { name: pt.legalTerms })).toBeNull();
    expect(screen.queryByRole('slider', { name: pt.volume })).not.toBeInTheDocument();
    expect(screen.getByTestId('language-selector')).toBeInTheDocument();
  });

  it('visitante nao ve o link solto de entrar', () => {
    setup({ isGuest: true, isAuthenticated: false });
    expect(screen.queryByRole('button', { name: pt.authSignInTab })).toBeNull();
    expect(screen.getByRole('button', { name: pt.homePencil })).toBeInTheDocument();
  });

  it('usuarios autenticados nao veem o link de entrar', () => {
    setup();
    expect(screen.queryByRole('button', { name: pt.authSignInTab })).toBeNull();
  });

  it('renderiza normalmente com movimento reduzido', () => {
    setReducedMotion(true);
    setup();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(pt.title);
  });

  describe('menu lateral (celular)', () => {
    function setupDrawer(withSettings = true) {
      setAuth({ displayName: 'Thiago' });
      const handlers = {
        onSolo: vi.fn(),
        onOnline: vi.fn(),
        onStats: vi.fn(),
        onProfile: vi.fn(),
        onSettings: withSettings ? vi.fn() : undefined,
      };
      renderWithProviders(
        <MainMenu level={3} tab="solo" {...handlers}>
          <div>conteudo</div>
        </MainMenu>
      );
      return { ...handlers, user: userEvent.setup() };
    }

    it('comeca fechado e abre pelo botao de menu', async () => {
      const { user } = setupDrawer();
      expect(screen.queryByRole('dialog')).toBeNull();
      const opener = screen.getByRole('button', { name: pt.menuOpen });
      expect(opener).toHaveAttribute('aria-expanded', 'false');
      await user.click(opener);
      expect(screen.getByRole('dialog', { name: pt.menuTitle })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: pt.menuOpen })).toHaveAttribute('aria-expanded', 'true');
    });

    it('estatisticas e ajustes fecham o menu e chamam o callback', async () => {
      const { user, onStats, onSettings } = setupDrawer();
      await user.click(screen.getByRole('button', { name: pt.menuOpen }));
      const drawer = within(screen.getByRole('dialog'));
      await user.click(drawer.getByRole('button', { name: new RegExp(pt.homeStats) }));
      expect(onStats).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('dialog')).toBeNull();

      await user.click(screen.getByRole('button', { name: pt.menuOpen }));
      await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: new RegExp(pt.settingsTitle) }));
      expect(onSettings).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('o perfil do menu fecha e abre o perfil; mostra o nome e o idioma', async () => {
      const { user, onProfile } = setupDrawer();
      await user.click(screen.getByRole('button', { name: pt.menuOpen }));
      const drawer = within(screen.getByRole('dialog'));
      expect(drawer.getByText('Thiago')).toBeInTheDocument();
      expect(drawer.getByText(pt.menuLanguage)).toBeInTheDocument();
      await user.click(drawer.getByRole('button', { name: pt.profile }));
      expect(onProfile).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('sem ajustes o item de configuracoes nao existe e o X fecha', async () => {
      const { user } = setupDrawer(false);
      await user.click(screen.getByRole('button', { name: pt.menuOpen }));
      const drawer = within(screen.getByRole('dialog'));
      expect(drawer.queryByRole('button', { name: new RegExp(pt.settingsTitle) })).toBeNull();
      await user.click(drawer.getByRole('button', { name: pt.menuClose }));
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });});
