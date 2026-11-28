// Regressao do AuthModal (entrada de 1 clique): social, convidado, e-mail recolhido, erros e fechamento.
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AuthModal from '../../../src/components/auth/AuthModal';
import { LanguageProvider } from '../../../src/context/LanguageContext';
import { translations } from '../../../src/i18n/translations';
import { AuthValue, makeAuth } from '../../helpers/g6-auth';

const holder = vi.hoisted(() => ({ auth: null as unknown }));
const music = vi.hoisted(() => ({
  searchArtists: vi.fn(async (query: string) => {
    if (query === 'fail' || query === 'Jazz') throw new Error('no');
    const extra =
      query === 'Rock'
        ? [
            { id: 'dup', type: 'artist' as const, name: 'Band A', image: undefined },
            { id: 'blank', type: 'artist' as const, name: '  ', image: undefined },
          ]
        : [];
    return [
      ...extra,
      ...Array.from({ length: 6 }, (_, index) => ({
        id: `${query}-${index}`,
        type: 'artist' as const,
        name: index === 0 ? 'Band A' : `${query} ${index}`,
        image: index % 2 === 0 ? 'http://img' : undefined,
      })),
    ];
  }),
}));

vi.mock('../../../src/context/AuthContext', () => ({
  useAuth: () => holder.auth,
}));

vi.mock('../../../src/services/music', () => ({
  searchArtists: (query: string) => music.searchArtists(query),
}));

const T = translations.pt;

function deferred<R = void>() {
  let resolve!: (v: R) => void;
  const promise = new Promise<R>((res) => {
    resolve = res;
  });
  return { promise, resolve };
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

function chip(label: string) {
  const found = screen.getAllByRole('button').find((element) => element.textContent?.replace(/\s+/g, ' ').trim().endsWith(label) && element.textContent?.replace(/\s+/g, ' ').trim().split(' ').pop() === label);
  if (!found) throw new Error(label);
  return found;
}

function renderModal(overrides: Partial<AuthValue> = {}) {
  const auth = setAuth(overrides);
  const utils = render(ui());
  return { auth, ...utils };
}

async function openEmail(_user: ReturnType<typeof userEvent.setup>) {
  // O formulario de e-mail fica sempre aberto.
}

async function fillSignup(user: ReturnType<typeof userEvent.setup>, username = 'abc') {
  await user.type(screen.getByLabelText(T.authUsernamePlaceholder), username);
  await user.type(screen.getByLabelText(T.authEmailPlaceholder), 'a@b.co');
  await user.type(screen.getByLabelText(T.authPasswordPlaceholder), '123456');
}

beforeEach(() => {
  localStorage.setItem('language', 'pt');
});

describe('AuthModal: visibilidade e cabecalho', () => {
  it('nao renderiza nada quando fechado', () => {
    renderModal({ authModalOpen: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renderiza dialogo acessivel com o formulario de e-mail e sem Google', () => {
    renderModal();
    expect(screen.getByRole('dialog', { name: T.authTitle })).toBeInTheDocument();
    expect(screen.getByLabelText(T.authEmailPlaceholder)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: new RegExp(T.authContinueGoogle) })).toBeNull();
    expect(screen.queryByRole('button', { name: new RegExp(T.authContinueDiscord) })).toBeNull();
    expect(screen.queryByRole('button', { name: new RegExp(T.authContinueSpotify) })).toBeNull();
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

describe('AuthModal: convidado em 1 clique', () => {
  it('o botao "Jogar agora" ja vem com o apelido atual e chama continueAsGuest', async () => {
    const user = userEvent.setup();
    const { auth } = renderModal();
    expect(screen.getByLabelText(T.authGuestNickLabel)).toHaveValue('Guest#1234');
    await user.click(screen.getByRole('button', { name: new RegExp('Jogar agora como Guest#1234') }));
    expect(auth.continueAsGuest).toHaveBeenCalledWith('Guest#1234');
  });

  it('usa o apelido editado e, se ficar curto demais, mostra o apelido original no botao', async () => {
    const user = userEvent.setup();
    const { auth } = renderModal();
    const input = screen.getByLabelText(T.authGuestNickLabel);
    await user.clear(input);
    await user.type(input, 'Zeca');
    await user.click(screen.getByRole('button', { name: new RegExp('Jogar agora como Zeca') }));
    expect(auth.continueAsGuest).toHaveBeenCalledWith('Zeca');

    await user.clear(input);
    await user.type(input, 'Z');
    expect(screen.getByRole('button', { name: new RegExp('Jogar agora como Guest#1234') })).toBeInTheDocument();
  });

  it('continua habilitado sem Supabase configurado', () => {
    renderModal({ isConfigured: false });
    expect(screen.getByRole('button', { name: new RegExp('Jogar agora como') })).toBeEnabled();
  });
});

describe('AuthModal: sem login social', () => {
  it('nao oferece Google, Discord nem Spotify', () => {
    renderModal();
    expect(screen.queryByRole('button', { name: new RegExp(T.authContinueGoogle) })).toBeNull();
    expect(screen.queryByRole('button', { name: new RegExp(T.authContinueDiscord) })).toBeNull();
    expect(screen.queryByRole('button', { name: new RegExp(T.authContinueSpotify) })).toBeNull();
  });
});

describe('AuthModal: formulario de e-mail', () => {
  it('abre direto na aba de criar conta, com e-mail e username', () => {
    renderModal({ authModalTab: 'signup' });
    expect(screen.getByLabelText(T.authEmailPlaceholder)).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: T.authSignUpTab })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText(T.authUsernamePlaceholder)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: T.authUseEmailBtn })).toBeNull();
  });

  it('abre ja expandido na aba signin, sem campo de username', () => {
    renderModal({ authModalTab: 'signin' });
    expect(screen.getByRole('tab', { name: T.authSignInTab })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByLabelText(T.authUsernamePlaceholder)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: T.authSignInBtn })).toBeInTheDocument();
  });

  it('trocar de aba limpa mensagens de erro e aviso', async () => {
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

  it('sincroniza a aba quando o contexto muda e limpa erro ao reabrir', async () => {
    const user = userEvent.setup();
    const { auth, rerender } = renderModal({
      authModalTab: 'signup',
      signUpQuick: vi.fn(async () => {
        throw new Error('USERNAME_TAKEN');
      }),
    });
    await openEmail(user);
    await fillSignup(user);
    await user.click(screen.getByRole('button', { name: T.authCreateAccountBtn }));
    expect(await screen.findByText(T.authUsernameTaken)).toBeInTheDocument();

    holder.auth = { ...auth, authModalOpen: false };
    rerender(ui());
    holder.auth = { ...auth, authModalOpen: true, authModalTab: 'signin' };
    rerender(ui());
    expect(screen.queryByText(T.authUsernameTaken)).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: T.authSignInTab })).toHaveAttribute('aria-selected', 'true');
  });

  it('declara as restricoes nativas dos campos', async () => {
    const user = userEvent.setup();
    renderModal();
    await openEmail(user);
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

  it('nao envia com campos vazios nem e-mail invalido', async () => {
    const user = userEvent.setup();
    const { auth } = renderModal();
    await openEmail(user);
    await user.click(screen.getByRole('button', { name: T.authCreateAccountBtn }));
    expect(auth.signUpQuick).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText(T.authUsernamePlaceholder), 'abc');
    await user.type(screen.getByLabelText(T.authEmailPlaceholder), 'sem-arroba');
    await user.type(screen.getByLabelText(T.authPasswordPlaceholder), '123456');
    await user.click(screen.getByRole('button', { name: T.authCreateAccountBtn }));
    expect(auth.signUpQuick).not.toHaveBeenCalled();
  });

  it('desabilita o envio quando nao configurado', async () => {
    const user = userEvent.setup();
    renderModal({ isConfigured: false });
    await openEmail(user);
    expect(screen.getByRole('button', { name: T.authCreateAccountBtn })).toBeDisabled();
  });
});

describe('AuthModal: criar conta', () => {
  it('envia username, e-mail e senha e mostra "..." enquanto aguarda', async () => {
    const user = userEvent.setup();
    const d = deferred<{ needsConfirmation: boolean }>();
    const { auth } = renderModal({ signUpQuick: vi.fn(() => d.promise) });
    await openEmail(user);
    await user.type(screen.getByLabelText(T.authUsernamePlaceholder), '@RockStar');
    await user.type(screen.getByLabelText(T.authEmailPlaceholder), 'rock@star.com');
    await user.type(screen.getByLabelText(T.authPasswordPlaceholder), 'segredo');
    await user.click(screen.getByRole('button', { name: T.authCreateAccountBtn }));

    expect(auth.signUpQuick).toHaveBeenCalledWith({
      username: '@RockStar',
      email: 'rock@star.com',
      password: 'segredo',
    });
    expect(screen.getByRole('button', { name: '...' })).toBeDisabled();

    await act(async () => d.resolve({ needsConfirmation: false }));
    expect(screen.getByRole('heading', { name: T.tasteStylesTitle })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: T.tasteStylesNext })).toBeDisabled();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('com confirmacao de e-mail pendente mostra o aviso verde', async () => {
    const user = userEvent.setup();
    renderModal({ signUpQuick: vi.fn(async () => ({ needsConfirmation: true })) });
    await openEmail(user);
    await fillSignup(user);
    await user.click(screen.getByRole('button', { name: T.authCreateAccountBtn }));
    expect(await screen.findByRole('status')).toHaveTextContent(T.authConfirmEmailSent);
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
    await openEmail(user);
    await fillSignup(user);
    await user.click(screen.getByRole('button', { name: T.authCreateAccountBtn }));
    expect(await screen.findByRole('alert')).toHaveTextContent(expected);
    expect(screen.getByRole('button', { name: T.authCreateAccountBtn })).toBeEnabled();
  });

  it('erro que nao e Error vira mensagem generica', async () => {
    const user = userEvent.setup();
    renderModal({
      signUpQuick: vi.fn(async () => {
        throw 'falha-estranha';
      }),
    });
    await openEmail(user);
    await fillSignup(user);
    await user.click(screen.getByRole('button', { name: T.authCreateAccountBtn }));
    expect(await screen.findByRole('alert')).toHaveTextContent(T.authGenericError);
  });
});

describe('AuthModal: entrar com e-mail', () => {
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

describe('AuthModal: fechamento', () => {
  it('fecha pelo botao X, pelo fundo e pela tecla Escape', async () => {
    const user = userEvent.setup();
    const { auth } = renderModal();
    await user.click(screen.getByRole('button', { name: T.cancel }));
    expect(auth.closeAuthModal).toHaveBeenCalledTimes(1);

    await user.click(screen.getByTestId('modal-backdrop'));
    expect(auth.closeAuthModal).toHaveBeenCalledTimes(2);

    await user.keyboard('{Escape}');
    expect(auth.closeAuthModal).toHaveBeenCalledTimes(3);
  });

  it('pede estilos e pelo menos 5 bandas antes de gravar o gosto', async () => {
    const user = userEvent.setup();
    const { auth } = renderModal({ signUpQuick: vi.fn(async () => ({ needsConfirmation: false })) });
    await fillSignup(user);
    await user.click(screen.getByRole('button', { name: T.authCreateAccountBtn }));
    const rock = () => chip('Rock');
    await user.click(rock());
    expect(screen.getByRole('button', { name: T.tasteStylesNext })).toBeEnabled();
    await user.click(rock());
    expect(screen.getByRole('button', { name: T.tasteStylesNext })).toBeDisabled();
    await user.click(rock());
    await user.click(screen.getByRole('button', { name: T.tasteStylesNext }));

    expect(screen.getByRole('button', { name: T.tasteBandsDone })).toBeDisabled();
    const band = await screen.findByRole('button', { name: 'Band A' });
    await user.click(band);
    await user.click(band);
    await user.click(band);
    for (let index = 1; index <= 3; index += 1) {
      await user.click(screen.getByRole('button', { name: `Rock ${index}` }));
    }
    expect(screen.getByRole('button', { name: T.tasteBandsDone })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Rock 4' }));
    expect(screen.getByRole('button', { name: T.tasteBandsDone })).toBeEnabled();

    const search = screen.getByLabelText(T.tasteBandsSearch);
    await user.type(search, 'x');
    await user.click(screen.getByRole('button', { name: T.tasteBandsSearch }));
    await user.clear(search);
    await user.type(search, 'fail');
    await user.click(screen.getByRole('button', { name: T.tasteBandsSearch }));
    await user.clear(search);
    await user.type(search, 'Metal');
    await user.click(screen.getByRole('button', { name: T.tasteBandsSearch }));
    expect(await screen.findByRole('button', { name: 'Metal 1' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: T.tasteBandsDone }));
    expect(auth.updateTaste).toHaveBeenCalledWith(
      expect.objectContaining({
        favoriteGenres: [expect.objectContaining({ type: 'genre', name: 'Rock' })],
        favoriteArtists: expect.arrayContaining([expect.objectContaining({ name: 'Band A' })]),
      })
    );
    expect(auth.closeAuthModal).toHaveBeenCalled();
  });

  it('mostra a lista vazia quando o estilo nao traz bandas', async () => {
    const user = userEvent.setup();
    renderModal({ signUpQuick: vi.fn(async () => ({ needsConfirmation: false })) });
    await fillSignup(user);
    await user.click(screen.getByRole('button', { name: T.authCreateAccountBtn }));
    await user.click(chip('Jazz'));
    await user.click(screen.getByRole('button', { name: T.tasteStylesNext }));
    expect(await screen.findByText(T.tasteBandsEmpty)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: T.tasteBack }));
    expect(screen.getByRole('heading', { name: T.tasteStylesTitle })).toBeInTheDocument();
  });

  it('mostra o erro se gravar o gosto falhar', async () => {
    const user = userEvent.setup();
    renderModal({
      signUpQuick: vi.fn(async () => ({ needsConfirmation: false })),
      updateTaste: vi.fn(async () => {
        throw new Error('USERNAME_TAKEN');
      }),
    });
    await fillSignup(user);
    await user.click(screen.getByRole('button', { name: T.authCreateAccountBtn }));
    await user.click(chip('Rock'));
    await user.click(screen.getByRole('button', { name: T.tasteStylesNext }));
    await user.click(await screen.findByRole('button', { name: 'Band A' }));
    for (let index = 1; index <= 4; index += 1) {
      await user.click(screen.getByRole('button', { name: `Rock ${index}` }));
    }
    await user.click(screen.getByRole('button', { name: T.tasteBandsDone }));
    expect(await screen.findByRole('alert')).toHaveTextContent(T.authUsernameTaken);
  });

  it('clicar dentro do dialogo ou apertar outra tecla nao fecha', async () => {
    const user = userEvent.setup();
    const { auth } = renderModal();
    await user.click(screen.getByRole('dialog'));
    await user.keyboard('a');
    expect(auth.closeAuthModal).not.toHaveBeenCalled();
  });
});
