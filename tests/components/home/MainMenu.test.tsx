import { screen } from '@testing-library/react';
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
    onHistory: vi.fn(),
    onStats: vi.fn(),
    onProfile: vi.fn(),
    onRules: vi.fn(),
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
    expect(screen.getByRole('textbox', { name: pt.displayNamePlaceholder })).toHaveValue('Thiago');
    expect(screen.getByRole('button', { name: pt.profAvatar })).toHaveTextContent('🦊');
    expect(screen.getByText('Nv. 3')).toBeInTheDocument();
  });

  it('trocar o avatar e o nome grava no perfil sem abrir a tela de perfil', async () => {
    const auth = setAuth({ displayName: 'Me', avatarUrl: '🎧' });
    const handlers = {
      onSolo: vi.fn(),
      onOnline: vi.fn(),
      onHistory: vi.fn(),
      onStats: vi.fn(),
      onProfile: vi.fn(),
      onRules: vi.fn(),
    };
    renderWithProviders(
      <MainMenu level={3} tab="solo" settings={<div>ajustes</div>} {...handlers}>
        <div>conteudo</div>
      </MainMenu>
    );
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: pt.profAvatar }));
    await user.click(screen.getByRole('button', { name: '🎸' }));
    expect(auth.updateProfile).toHaveBeenCalledWith({ avatarUrl: '🎸' });
    expect(handlers.onProfile).not.toHaveBeenCalled();

    const name = screen.getByRole('textbox', { name: pt.displayNamePlaceholder });
    await user.clear(name);
    await user.type(name, 'Ana');
    await user.tab();
    expect(auth.updateProfile).toHaveBeenCalledWith({ displayName: 'Ana' });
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

  it('atalhos: historico, estatisticas e perfil', async () => {
    const { user, onHistory, onStats, onProfile } = setup();
    await user.click(screen.getByRole('button', { name: new RegExp(pt.homeHistory) }));
    await user.click(screen.getByRole('button', { name: new RegExp(pt.homeStats) }));
    await user.click(screen.getByRole('button', { name: new RegExp(`^${pt.profile}$`) }));
    expect(onHistory).toHaveBeenCalledTimes(1);
    expect(onStats).toHaveBeenCalledTimes(1);
    expect(onProfile).toHaveBeenCalledTimes(1);
  });

  it('regras chama o callback, e volume e idioma ficam no menu', async () => {
    const { user, onRules } = setup();
    expect(screen.getByRole('slider', { name: pt.volume })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: pt.volume })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: pt.rules }));
    expect(onRules).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('language-selector')).toBeInTheDocument();
  });

  it('icone de volume: 🔊 por padrao', () => {
    setup();
    expect(screen.getByRole('button', { name: pt.volume })).toHaveTextContent('🔊');
  });

  it('icone de volume: 🔇 quando esta no mudo', () => {
    localStorage.setItem('isMuted', 'true');
    setup();
    expect(screen.getByRole('button', { name: pt.volume })).toHaveTextContent('🔇');
  });

  it('icone de volume: 🔇 quando o volume e zero', () => {
    localStorage.setItem('volume', '0');
    setup();
    expect(screen.getByRole('button', { name: pt.volume })).toHaveTextContent('🔇');
  });

  it('visitantes veem o link de entrar', () => {
    setup({ isGuest: true, isAuthenticated: false });
    expect(screen.getByRole('button', { name: pt.authSignInTab })).toBeInTheDocument();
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
});
