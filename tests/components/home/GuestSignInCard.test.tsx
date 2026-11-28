import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import GuestSignInCard from '../../../src/components/home/GuestSignInCard';
import { translations } from '../../../src/i18n/translations';
import { renderWithProviders } from '../../helpers/g8-render';
import { setAuth } from '../../helpers/g9-auth';

vi.mock('../../../src/context/AuthContext', async () => {
  const helper = await import('../../helpers/g9-auth');
  return { useAuth: () => helper.authHolder.current };
});

const pt = translations.pt;

beforeEach(() => {
  localStorage.setItem('language', 'pt');
});

describe('GuestSignInCard', () => {
  it('mostra so o link de entrar, sem Google', () => {
    setAuth({ isGuest: true });
    renderWithProviders(<GuestSignInCard />);
    expect(screen.getByRole('button', { name: pt.authSignInTab })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Google' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Discord' })).toBeNull();
  });

  it('o link abre o modal de e-mail', async () => {
    const auth = setAuth({ isGuest: true });
    renderWithProviders(<GuestSignInCard />);
    await userEvent.setup().click(screen.getByRole('button', { name: pt.authSignInTab }));
    expect(auth.openAuthModal).toHaveBeenCalledWith('signin');
    expect(auth.signInSocial).not.toHaveBeenCalled();
  });
});
