// Regressao do AuthModal: abas, validacao, envio, OAuth, convidado, fechamento e estados de carregamento.
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AuthModal from '../../../src/components/auth/AuthModal';
import { LanguageProvider } from '../../../src/context/LanguageContext';
import { translations } from '../../../src/i18n/translations';
import { AuthValue, makeAuth } from '../../helpers/g6-auth';

const holder = vi.hoisted(() => ({ auth: null as unknown }));

vi.mock('../../../src/context/AuthContext', () => ({
  useAuth: () => holder.auth,
}));

const T = translations.pt;

function deferred<R = void>() {
  let resolve!: (v: R) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<R>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function setAuth(overrides: Partial<AuthValue> = {}) {
  const auth = makeAuth({ authModalOpen: true, ...overrides });
  holder.auth = auth;
  return auth;
}

function ui() {
  return (
    <LanguageProvider>
      <AuthModal />
    </LanguageProvider>
  );
}

function renderModal(overrides: Partial<AuthValue> = {}) {
  const auth = setAuth(overrides);
  const utils = render(ui());
  return { auth, ...utils };
}

beforeEach(() => {
  localStorage.setItem('language', 'pt');
});

describe('AuthModal: visibilidade e cabecalho', () => {
  it('nao renderiza nada quando fechado', () => {
    renderModal({ authModalOpen: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renderiza dialogo acessivel com titulo e tres abas', () => {
    renderModal();
    expect(screen.getByRole('dialog', { name: T.authTitle })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: T.authTitle })).toBeInTheDocument();
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((x) => x.textContent)).toEqual([T.authSignUpTab, T.authSignInTab, T.authGuestTab]);
  });

  it('mostra o banner de motivo apenas quando informado', () => {
    const first = renderModal({ authModalReason: 'Ranked exige conta' });
    expect(screen.getByText(/Ranked exige conta/)).toBeInTheDocument();
    first.unmount();
    renderModal({ authModalReason: null });
    expect(screen.queryByText(/🔒/)).not.toBeInTheDocument();
  });

  it('mostra a dica de Supabase ausente somente quando nao configurado', () => {
    const first = renderModal({ isConfigured: false });
    expect(screen.getByText(T.supabaseMissingHint)).toBeInTheDocument();
    first.unmount();
    renderModal({ isConfigured: true });
    expect(screen.queryByText(T.supabaseMissingHint)).not.toBeInTheDocument();
  });
});

describe('AuthModal: abas', () => {
  it('abre na aba indicada pelo contexto (signup)', () => {
    renderModal({ authModalTab: 'signup' });
    expect(screen.getByRole('tab', { name: T.authSignUpTab })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText(T.authUsernamePlaceholder)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: T.authCreateAccountBtn })).toBeInTheDocument();
  });

  it('abre na aba signin: sem campo de username e com botao Entrar', () => {
    renderModal({ authModalTab: 'signin' });
    expect(screen.getByRole('tab', { name: T.authSignInTab })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByLabelText(T.authUsernamePlaceholder)).not.toBeInTheDocument();
    expect(screen.getByLabelText(T.authEmailPlaceholder)).toBeInTheDocument();
    expect(screen.getByLabelText(T.authPasswordPlaceholder)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: T.authSignInBtn })).toBeInTheDocument();
  });

  it('troca de aba pelo clique e mostra o formulario anonimo com o apelido atual', async () => {
    const user = userEvent.setup();
    renderModal();
    await user.click(screen.getByRole('tab', { name: T.authGuestTab }));
    expect(screen.getByRole('tab', { name: T.authGuestTab })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(T.authGuestExplain)).toBeInTheDocument();
    expect(screen.getByLabelText(T.authGuestNickPlaceholder)).toHaveValue('Guest#1234');
    expect(screen.getByRole('button', { name: T.authContinueGuestBtn })).toBeInTheDocument();
    // Aba anonima nao mostra login social nem link anonimo.
    expect(screen.queryByText(T.authOrSocial)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Google' })).not.toBeInTheDocument();
  });

  it('sincroniza a aba quando o contexto muda e limpa erro ao reabrir', async () => {
    const user = userEvent.setup();
    const { auth, rerender } = renderModal({
      authModalTab: 'signup',
      signUpQuick: vi.fn(async () => {
        throw new Error('USERNAME_TAKEN');
      }),
    });
    await user.type(screen.getByLabelText(T.authUsernamePlaceholder), 'abc');
    await user.type(screen.getByLabelText(T.authEmailPlaceholder), 'a@b.co');
    await user.type(screen.getByLabelText(T.authPasswordPlaceholder), '123456');
    await user.click(screen.getByRole('button', { name: T.authCreateAccountBtn }));
    expect(await screen.findByText(T.authUsernameTaken)).toBeInTheDocument();

    // Fecha e reabre pedindo a aba de login: erro some e aba muda.
    holder.auth = { ...auth, authModalOpen: false };
    rerender(ui());
    holder.auth = { ...auth, authModalOpen: true, authModalTab: 'signin' };
    rerender(ui());
    expect(screen.queryByText(T.authUsernameTaken)).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: T.authSignInTab })).toHaveAttribute('aria-selected', 'true');
  });

  it('trocar de aba limpa a mensagem de erro', async () => {
    const user = userEvent.setup();
    renderModal({
      authModalTab: 'signin',
      signInPassword: vi.fn(async () => {
        throw new Error('Credenciais invalidas');
      }),
    });
    await user.type(screen.getByLabelText(T.authEmailPlaceholder), 'a@b.co');
    await user.type(screen.getByLabelText(T.authPasswordPlaceholder), '123456');
    await user.click(screen.getByRole('button', { name: T.authSignInBtn }));
    expect(await screen.findByText('Credenciais invalidas')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: T.authSignUpTab }));
    expect(screen.queryByText('Credenciais invalidas')).not.toBeInTheDocument();
  });
});

describe('AuthModal: fechamento', () => {
  it('fecha pelo botao X, pelo backdrop e pela tecla Escape', async () => {
    const user = userEvent.setup();
    const { auth } = renderModal();
    await user.click(screen.getByRole('button', { name: T.cancel }));
    expect(auth.closeAuthModal).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('dialog').parentElement!);
    expect(auth.closeAuthModal).toHaveBeenCalledTimes(2);

    await user.keyboard('{Escape}');
    expect(auth.closeAuthModal).toHaveBeenCalledTimes(3);
  });

  it('clicar dentro do dialogo ou apertar outra tecla nao fecha', async () => {
    const user = userEvent.setup();
    const { auth } = renderModal();
    await user.click(screen.getByRole('dialog'));
    await user.keyboard('a');
    expect(auth.closeAuthModal).not.toHaveBeenCalled();
  });

  it('nao escuta Escape enquanto fechado e remove o listener ao fechar', async () => {
    const user = userEvent.setup();
    const { auth, rerender } = renderModal({ authModalOpen: false });
    await user.keyboard('{Escape}');
    expect(auth.closeAuthModal).not.toHaveBeenCalled();

    holder.auth = { ...auth, authModalOpen: true };
    rerender(ui());
    holder.auth = { ...auth, authModalOpen: false };
    rerender(ui());
    await user.keyboard('{Escape}');
    expect(auth.closeAuthModal).not.toHaveBeenCalled();
  });
});

describe('AuthModal: criar conta', () => {
  it('envia username, e-mail e senha digitados e mostra "..." enquanto aguarda', async () => {
    const user = userEvent.setup();
    const d = deferred();
    const { auth } = renderModal({ signUpQuick: vi.fn(() => d.promise) });
    await user.type(screen.getByLabelText(T.authUsernamePlaceholder), '@RockStar');
    await user.type(screen.getByLabelText(T.authEmailPlaceholder), 'rock@star.com');
    await user.type(screen.getByLabelText(T.authPasswordPlaceholder), 'segredo');
    await user.click(screen.getByRole('button', { name: T.authCreateAccountBtn }));

    expect(auth.signUpQuick).toHaveBeenCalledWith({
      username: '@RockStar',
      email: 'rock@star.com',
      password: 'segredo',
    });
    const busyBtn = screen.getByRole('button', { name: '...' });
    expect(busyBtn).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Google' })).toBeDisabled();

    await act(async () => d.resolve());
    expect(screen.getByRole('button', { name: T.authCreateAccountBtn })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Google' })).toBeEnabled();
  });

  it('declara as restricoes nativas dos 3 campos (jsdom nao aplica minLength na validacao)', () => {
    renderModal();
    const username = screen.getByLabelText(T.authUsernamePlaceholder);
    expect(username).toBeRequired();
    expect(username).toHaveAttribute('minlength', '3');
    expect(username).toHaveAttribute('maxlength', '18');
    const email = screen.getByLabelText(T.authEmailPlaceholder);
    expect(email).toBeRequired();
    expect(email).toHaveAttribute('type', 'email');
    const password = screen.getByLabelText(T.authPasswordPlaceholder);
    expect(password).toBeRequired();
    expect(password).toHaveAttribute('type', 'password');
    expect(password).toHaveAttribute('minlength', '6');
  });

  it('nao envia com e-mail invalido ou campos vazios', async () => {
    const user = userEvent.setup();
    const { auth } = renderModal();
    await user.click(screen.getByRole('button', { name: T.authCreateAccountBtn }));
    expect(auth.signUpQuick).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText(T.authUsernamePlaceholder), 'abc');
    await user.type(screen.getByLabelText(T.authEmailPlaceholder), 'sem-arroba');
    await user.type(screen.getByLabelText(T.authPasswordPlaceholder), '123456');
    await user.click(screen.getByRole('button', { name: T.authCreateAccountBtn }));
    expect(auth.signUpQuick).not.toHaveBeenCalled();
  });

  it.each([
    ['USERNAME_TAKEN', T.authUsernameTaken],
    ['INVALID_USERNAME', T.authInvalidUsername],
    ['SUPABASE_NOT_CONFIGURED', T.supabaseMissingHint],
    ['Email already registered', 'Email already registered'],
    ['', T.authGenericError],
  ])('mapeia o erro "%s" para a mensagem correta', async (code, expected) => {
    const user = userEvent.setup();
    renderModal({
      isConfigured: true,
      signUpQuick: vi.fn(async () => {
        throw new Error(code);
      }),
    });
    await user.type(screen.getByLabelText(T.authUsernamePlaceholder), 'abc');
    await user.type(screen.getByLabelText(T.authEmailPlaceholder), 'a@b.co');
    await user.type(screen.getByLabelText(T.authPasswordPlaceholder), '123456');
    await user.click(screen.getByRole('button', { name: T.authCreateAccountBtn }));
    expect(await screen.findByText(expected)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: T.authCreateAccountBtn })).toBeEnabled();
  });

  it('erro que nao e Error vira mensagem generica', async () => {
    const user = userEvent.setup();
    renderModal({
      signUpQuick: vi.fn(async () => {
        throw 'falha-estranha';
      }),
    });
    await user.type(screen.getByLabelText(T.authUsernamePlaceholder), 'abc');
    await user.type(screen.getByLabelText(T.authEmailPlaceholder), 'a@b.co');
    await user.type(screen.getByLabelText(T.authPasswordPlaceholder), '123456');
    await user.click(screen.getByRole('button', { name: T.authCreateAccountBtn }));
    expect(await screen.findByText(T.authGenericError)).toBeInTheDocument();
  });

  it('desabilita envio e login social quando nao configurado', () => {
    renderModal({ isConfigured: false });
    expect(screen.getByRole('button', { name: T.authCreateAccountBtn })).toBeDisabled();
    for (const name of ['Google', 'Spotify', 'Discord']) {
      expect(screen.getByRole('button', { name })).toBeDisabled();
    }
  });
});

describe('AuthModal: entrar', () => {
  it('chama signInPassword com e-mail e senha', async () => {
    const user = userEvent.setup();
    const { auth } = renderModal({ authModalTab: 'signin' });
    await user.type(screen.getByLabelText(T.authEmailPlaceholder), 'a@b.co');
    await user.type(screen.getByLabelText(T.authPasswordPlaceholder), 'segredo');
    await user.click(screen.getByRole('button', { name: T.authSignInBtn }));
    expect(auth.signInPassword).toHaveBeenCalledWith({ email: 'a@b.co', password: 'segredo' });
    expect(auth.signUpQuick).not.toHaveBeenCalled();
  });

  it('mostra a mensagem do erro retornado pelo login', async () => {
    const user = userEvent.setup();
    renderModal({
      authModalTab: 'signin',
      signInPassword: vi.fn(async () => {
        throw new Error('Invalid login credentials');
      }),
    });
    await user.type(screen.getByLabelText(T.authEmailPlaceholder), 'a@b.co');
    await user.type(screen.getByLabelText(T.authPasswordPlaceholder), 'segredo');
    await user.click(screen.getByRole('button', { name: T.authSignInBtn }));
    expect(await screen.findByText('Invalid login credentials')).toBeInTheDocument();
  });
});

describe('AuthModal: anonimo', () => {
  it('envia o apelido editado para continueAsGuest sem acionar login', async () => {
    const user = userEvent.setup();
    const { auth } = renderModal();
    await user.click(screen.getByRole('tab', { name: T.authGuestTab }));
    const input = screen.getByLabelText(T.authGuestNickPlaceholder);
    await user.clear(input);
    await user.type(input, 'Zeca');
    await user.click(screen.getByRole('button', { name: T.authContinueGuestBtn }));
    expect(auth.continueAsGuest).toHaveBeenCalledWith('Zeca');
    expect(auth.signUpQuick).not.toHaveBeenCalled();
    expect(auth.signInPassword).not.toHaveBeenCalled();
  });

  it('aba anonima continua habilitada mesmo sem Supabase configurado', async () => {
    const user = userEvent.setup();
    renderModal({ isConfigured: false });
    await user.click(screen.getByRole('tab', { name: T.authGuestTab }));
    expect(screen.getByRole('button', { name: T.authContinueGuestBtn })).toBeEnabled();
  });

  it('link "Continuar anonimo" chama continueAsGuest sem argumentos', async () => {
    const user = userEvent.setup();
    const { auth } = renderModal();
    await user.click(screen.getByRole('button', { name: T.authPlayAnonymousLink }));
    expect(auth.continueAsGuest).toHaveBeenCalledTimes(1);
    expect(auth.continueAsGuest).toHaveBeenCalledWith();
  });
});

describe('AuthModal: login social', () => {
  it.each([
    ['Google', 'google'],
    ['Spotify', 'spotify'],
    ['Discord', 'discord'],
  ])('botao %s chama signInSocial("%s") e permanece ocupado (redirecionamento)', async (label, provider) => {
    const user = userEvent.setup();
    const { auth } = renderModal();
    await user.click(screen.getByRole('button', { name: label }));
    expect(auth.signInSocial).toHaveBeenCalledWith(provider);
    expect(screen.getByRole('button', { name: label })).toBeDisabled();
  });

  it('exibe a mensagem do erro e libera os botoes', async () => {
    const user = userEvent.setup();
    renderModal({
      signInSocial: vi.fn(async () => {
        throw new Error('Provider desabilitado');
      }),
    });
    await user.click(screen.getByRole('button', { name: 'Spotify' }));
    expect(await screen.findByText('Provider desabilitado')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Spotify' })).toBeEnabled();
  });

  it('erro que nao e Error vira mensagem generica', async () => {
    const user = userEvent.setup();
    renderModal({
      signInSocial: vi.fn(async () => {
        throw 42;
      }),
    });
    await user.click(screen.getByRole('button', { name: 'Discord' }));
    expect(await screen.findByText(T.authGenericError)).toBeInTheDocument();
  });
});
