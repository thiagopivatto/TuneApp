import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import MusicConnectionsPanel from '../../../src/components/profile/MusicConnectionsPanel';
import { LanguageProvider } from '../../../src/context/LanguageContext';
import type { MusicTaste } from '../../../src/types/online';
import {
  makeAuth,
  makeConnection,
  makeSession,
  makeTaste,
  type AuthValue,
} from '../../helpers/g10-auth';

const hoisted = vi.hoisted(() => ({
  auth: { current: null as unknown },
  startPlatformOAuth: vi.fn(),
  syncPlatformByPublicLink: vi.fn(),
  syncSpotifyWithToken: vi.fn(),
  syncYouTubeWithToken: vi.fn(),
}));

vi.mock('../../../src/context/AuthContext', () => ({
  useAuth: () => hoisted.auth.current,
}));

vi.mock('../../../src/services/musicConnections', () => ({
  startPlatformOAuth: hoisted.startPlatformOAuth,
  syncPlatformByPublicLink: hoisted.syncPlatformByPublicLink,
  syncSpotifyWithToken: hoisted.syncSpotifyWithToken,
  syncYouTubeWithToken: hoisted.syncYouTubeWithToken,
}));

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function setAuth(overrides: Partial<AuthValue> = {}): void {
  hoisted.auth.current = makeAuth(overrides);
}

function renderPanel(taste: MusicTaste = makeTaste(), onChange = vi.fn(async () => undefined)) {
  const ui = (
    <LanguageProvider>
      <MusicConnectionsPanel taste={taste} onChange={onChange} />
    </LanguageProvider>
  ) as ReactElement;
  render(ui);
  return { onChange, taste };
}

/** Cartao (container) de uma plataforma, localizado pelo rotulo. */
function card(label: string): HTMLElement {
  return screen.getByRole('group', { name: label });
}

/** Nomes logicos dos botoes -> rotulo exibido (pt). */
const BUTTON_LABELS: Record<string, string> = {
  OAuth: 'Conectar',
  '...': 'Sincronizando...',
  '✕': 'Desconectar',
};

function cardButton(label: string, name: string): HTMLElement {
  const shown = BUTTON_LABELS[name] ?? name;
  const el = Array.from(card(label).querySelectorAll('button')).find(
    (b) => b.textContent === shown || b.getAttribute('aria-label') === shown
  );
  if (!el) throw new Error(`botao ${name} nao encontrado em ${label}`);
  return el;
}

beforeEach(() => {
  localStorage.setItem('language', 'pt');
  setAuth();
  hoisted.startPlatformOAuth.mockReset();
  hoisted.syncPlatformByPublicLink.mockReset();
  hoisted.syncSpotifyWithToken.mockReset();
  hoisted.syncYouTubeWithToken.mockReset();
});

describe('MusicConnectionsPanel - renderizacao dos cartoes', () => {
  it('mostra os 4 cartoes de plataforma, todos como nao conectados', () => {
    renderPanel();
    for (const label of ['Spotify', 'YouTube Music', 'Deezer', 'Tidal']) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.getAllByText('Opcional · Não conectado')).toHaveLength(4);
    expect(screen.queryByRole('button', { name: 'Desconectar' })).not.toBeInTheDocument();
  });

  it('so Spotify e YouTube tem botao OAuth; todos tem "Colar Link"', () => {
    renderPanel();
    expect(screen.getAllByRole('button', { name: 'Conectar' })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: 'Colar Link' })).toHaveLength(4);
    expect(within(card('Deezer')).queryByRole('button', { name: 'Conectar' })).not.toBeInTheDocument();
    expect(within(card('Tidal')).queryByRole('button', { name: 'Conectar' })).not.toBeInTheDocument();
  });

  it('mostra plataformas conectadas com nome externo e quantidade importada', () => {
    const taste = makeTaste({
      connectedPlatforms: {
        spotify: makeConnection('spotify', { externalName: 'Ana', artistsImported: 12 }),
        deezer: makeConnection('deezer', { externalName: undefined, artistsImported: 3 }),
      },
    });
    renderPanel(taste);
    expect(card('Spotify').textContent).toContain('✓ Ana (12)');
    // Sem externalName usa o rotulo da plataforma.
    expect(card('Deezer').textContent).toContain('✓ Deezer (3)');
    expect(card('YouTube Music').textContent).toContain('Opcional · Não conectado');
    expect(screen.getAllByRole('button', { name: 'Desconectar' })).toHaveLength(2);
  });

  it('desabilita o OAuth quando o Supabase nao esta configurado', () => {
    setAuth({ isConfigured: false });
    renderPanel();
    for (const btn of screen.getAllByRole('button', { name: 'Conectar' })) {
      expect(btn).toBeDisabled();
    }
    // Colar Link continua disponivel.
    expect(cardButton('Deezer', 'Colar Link')).toBeEnabled();
  });
});

describe('MusicConnectionsPanel - desconectar', () => {
  it('remove apenas a plataforma escolhida sem mutar o gosto original', async () => {
    const user = userEvent.setup();
    const taste = makeTaste({
      favoriteDecades: ['90'],
      connectedPlatforms: {
        spotify: makeConnection('spotify'),
        tidal: makeConnection('tidal'),
      },
    });
    const { onChange } = renderPanel(taste);

    await user.click(cardButton('Spotify', '✕'));

    expect(onChange).toHaveBeenCalledTimes(1);
    const next = (onChange.mock.calls[0] as unknown[])[0] as MusicTaste;
    expect(Object.keys(next.connectedPlatforms)).toEqual(['tidal']);
    expect(next.favoriteDecades).toEqual(['90']);
    expect(Object.keys(taste.connectedPlatforms).sort()).toEqual(['spotify', 'tidal']);
  });
});

describe('MusicConnectionsPanel - importar por link', () => {
  it('abre o formulario com o placeholder de cada plataforma', async () => {
    const user = userEvent.setup();
    renderPanel();
    const placeholders: Record<string, string> = {
      Spotify: 'Link público de playlist/artista no Spotify',
      'YouTube Music': 'Link público de vídeo/playlist no YouTube Music',
      Deezer: 'Link ou ID de perfil/playlist pública na Deezer',
      Tidal: 'Link de playlist pública no Tidal',
    };
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    for (const [label, placeholder] of Object.entries(placeholders)) {
      await user.click(cardButton(label, 'Colar Link'));
      expect(screen.getByPlaceholderText(placeholder)).toBeInTheDocument();
    }
  });

  it('clicar de novo na mesma plataforma fecha o formulario e limpa o texto', async () => {
    const user = userEvent.setup();
    renderPanel();
    await user.click(cardButton('Deezer', 'Colar Link'));
    await user.type(screen.getByRole('textbox'), 'abc');
    await user.click(cardButton('Deezer', 'Colar Link'));
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();

    await user.click(cardButton('Deezer', 'Colar Link'));
    expect(screen.getByRole('textbox')).toHaveValue('');
  });

  it('trocar de plataforma limpa o campo e o feedback anterior', async () => {
    const user = userEvent.setup();
    hoisted.syncPlatformByPublicLink.mockRejectedValueOnce(new Error('falhou'));
    renderPanel();
    await user.click(cardButton('Deezer', 'Colar Link'));
    await user.type(screen.getByRole('textbox'), 'x');
    await user.click(screen.getByRole('button', { name: 'Importar' }));
    expect(await screen.findByText(/Não foi possível importar/)).toBeInTheDocument();

    await user.click(cardButton('Tidal', 'Colar Link'));
    expect(screen.queryByText(/Não foi possível importar/)).not.toBeInTheDocument();
    expect(screen.getByRole('textbox')).toHaveValue('');
    expect(screen.getByPlaceholderText('Link de playlist pública no Tidal')).toBeInTheDocument();
  });

  it('Importar fica desabilitado com campo vazio ou so com espacos', async () => {
    const user = userEvent.setup();
    renderPanel();
    await user.click(cardButton('Tidal', 'Colar Link'));
    const importBtn = screen.getByRole('button', { name: 'Importar' });
    expect(importBtn).toBeDisabled();
    await user.type(screen.getByRole('textbox'), '   ');
    expect(importBtn).toBeDisabled();
    await user.type(screen.getByRole('textbox'), 'a');
    expect(importBtn).toBeEnabled();
  });

  it('importa com sucesso: chama o servico, repassa o novo gosto, fecha o form e mostra sucesso', async () => {
    const user = userEvent.setup();
    const synced = makeTaste({ favoriteDecades: ['00'] });
    hoisted.syncPlatformByPublicLink.mockResolvedValueOnce(synced);
    const taste = makeTaste();
    const { onChange } = renderPanel(taste);

    await user.click(cardButton('Deezer', 'Colar Link'));
    await user.type(screen.getByRole('textbox'), 'https://deezer.com/playlist/1');
    await user.click(screen.getByRole('button', { name: 'Importar' }));

    expect(hoisted.syncPlatformByPublicLink).toHaveBeenCalledWith('deezer', 'https://deezer.com/playlist/1', taste);
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(synced));
    expect(await screen.findByText('Gostos musicais importados para o seu DNA!')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('mostra estado de carregamento e bloqueia botoes durante a importacao', async () => {
    const user = userEvent.setup();
    const pending = deferred<MusicTaste>();
    hoisted.syncPlatformByPublicLink.mockReturnValueOnce(pending.promise);
    renderPanel();

    await user.click(cardButton('Spotify', 'Colar Link'));
    await user.type(screen.getByRole('textbox'), 'link');
    await user.click(screen.getByRole('button', { name: 'Importar' }));

    // A plataforma ocupada mostra "..." no OAuth e todos os "Colar Link" dessa plataforma ficam travados.
    expect(cardButton('Spotify', '...')).toBeDisabled();
    expect(cardButton('Spotify', 'Colar Link')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Importar' })).toBeDisabled();
    // Outras plataformas continuam clicaveis.
    expect(cardButton('Deezer', 'Colar Link')).toBeEnabled();

    await act(async () => {
      pending.resolve(makeTaste());
    });
    await waitFor(() => expect(screen.queryByText('Sincronizando...')).not.toBeInTheDocument());
    expect(screen.getByText('Gostos musicais importados para o seu DNA!')).toBeInTheDocument();
  });

  it('mostra erro generico e mantem o formulario aberto quando a importacao falha', async () => {
    const user = userEvent.setup();
    hoisted.syncPlatformByPublicLink.mockRejectedValueOnce(new Error('qualquer coisa'));
    const { onChange } = renderPanel();

    await user.click(cardButton('Tidal', 'Colar Link'));
    await user.type(screen.getByRole('textbox'), 'link-ruim');
    await user.click(screen.getByRole('button', { name: 'Importar' }));

    const msg = await screen.findByText(/Não foi possível importar desse link\/conta/);
    expect(msg).toHaveClass('bg-candy-red');
    expect(msg).toHaveAttribute('role', 'alert');
    expect(onChange).not.toHaveBeenCalled();
    // Formulario continua aberto com o texto digitado e o botao volta a ficar disponivel.
    expect(screen.getByRole('textbox')).toHaveValue('link-ruim');
    expect(screen.getByRole('button', { name: 'Importar' })).toBeEnabled();
  });

  it('sucesso usa a cor de sucesso no feedback', async () => {
    const user = userEvent.setup();
    hoisted.syncPlatformByPublicLink.mockResolvedValueOnce(makeTaste());
    renderPanel();
    await user.click(cardButton('Tidal', 'Colar Link'));
    await user.type(screen.getByRole('textbox'), 'ok');
    await user.click(screen.getByRole('button', { name: 'Importar' }));
    const ok = await screen.findByText('Gostos musicais importados para o seu DNA!');
    expect(ok).toHaveClass('bg-candy-green');
    expect(ok).toHaveAttribute('role', 'status');
  });
});

describe('MusicConnectionsPanel - OAuth', () => {
  it('sem token de provedor inicia o fluxo OAuth e deixa o botao ocupado', async () => {
    const user = userEvent.setup();
    hoisted.startPlatformOAuth.mockResolvedValueOnce(undefined);
    renderPanel();

    await user.click(cardButton('Spotify', 'OAuth'));

    expect(hoisted.startPlatformOAuth).toHaveBeenCalledWith('spotify');
    expect(hoisted.syncSpotifyWithToken).not.toHaveBeenCalled();
    // Redirecionamento em andamento: permanece "ocupado".
    expect(cardButton('Spotify', '...')).toBeDisabled();
  });

  it('YouTube sem token tambem inicia o OAuth', async () => {
    const user = userEvent.setup();
    hoisted.startPlatformOAuth.mockResolvedValueOnce(undefined);
    setAuth({ session: null });
    renderPanel();
    await user.click(cardButton('YouTube Music', 'OAuth'));
    expect(hoisted.startPlatformOAuth).toHaveBeenCalledWith('youtube');
  });

  it('sessao sem objeto user (provider_token presente) cai no fluxo OAuth', async () => {
    const user = userEvent.setup();
    hoisted.startPlatformOAuth.mockResolvedValueOnce(undefined);
    const session = { ...makeSession({ providerToken: 'tok' }), user: undefined } as unknown as AuthValue['session'];
    setAuth({ session });
    renderPanel();
    await user.click(cardButton('Spotify', 'OAuth'));
    expect(hoisted.startPlatformOAuth).toHaveBeenCalledWith('spotify');
  });

  it('com token Spotify e sessao Spotify sincroniza direto, sem redirecionar', async () => {
    const user = userEvent.setup();
    const synced = makeTaste({ favoriteDecades: ['10'] });
    hoisted.syncSpotifyWithToken.mockResolvedValueOnce(synced);
    setAuth({ session: makeSession({ providerToken: 'sp-token', provider: 'spotify' }) });
    const taste = makeTaste();
    const { onChange } = renderPanel(taste);

    await user.click(cardButton('Spotify', 'OAuth'));

    expect(hoisted.syncSpotifyWithToken).toHaveBeenCalledWith('sp-token', taste);
    expect(onChange).toHaveBeenCalledWith(synced);
    expect(hoisted.startPlatformOAuth).not.toHaveBeenCalled();
    expect(await screen.findByText('Gostos musicais importados para o seu DNA!')).toBeInTheDocument();
    expect(cardButton('Spotify', 'OAuth')).toBeEnabled();
  });

  it('com token Google e YouTube sincroniza via YouTube', async () => {
    const user = userEvent.setup();
    const synced = makeTaste({ favoriteDecades: ['80'] });
    hoisted.syncYouTubeWithToken.mockResolvedValueOnce(synced);
    setAuth({ session: makeSession({ providerToken: 'g-token', provider: 'google' }) });
    const taste = makeTaste();
    const { onChange } = renderPanel(taste);

    await user.click(cardButton('YouTube Music', 'OAuth'));

    expect(hoisted.syncYouTubeWithToken).toHaveBeenCalledWith('g-token', taste);
    expect(onChange).toHaveBeenCalledWith(synced);
    expect(hoisted.startPlatformOAuth).not.toHaveBeenCalled();
  });

  it('token de outro provedor nao e reaproveitado (Spotify com sessao Google / YouTube com sessao Spotify)', async () => {
    const user = userEvent.setup();
    hoisted.startPlatformOAuth.mockResolvedValue(undefined);

    setAuth({ session: makeSession({ providerToken: 'tok', provider: 'google' }) });
    const first = render(
      <LanguageProvider>
        <MusicConnectionsPanel taste={makeTaste()} onChange={vi.fn(async () => undefined)} />
      </LanguageProvider>
    );
    await user.click(cardButton('Spotify', 'OAuth'));
    expect(hoisted.startPlatformOAuth).toHaveBeenLastCalledWith('spotify');
    first.unmount();

    setAuth({ session: makeSession({ providerToken: 'tok', provider: 'spotify' }) });
    render(
      <LanguageProvider>
        <MusicConnectionsPanel taste={makeTaste()} onChange={vi.fn(async () => undefined)} />
      </LanguageProvider>
    );
    await user.click(cardButton('YouTube Music', 'OAuth'));
    expect(hoisted.startPlatformOAuth).toHaveBeenLastCalledWith('youtube');
    expect(hoisted.syncSpotifyWithToken).not.toHaveBeenCalled();
    expect(hoisted.syncYouTubeWithToken).not.toHaveBeenCalled();
  });

  it('propaga a mensagem de erros conhecidos (ex.: SPOTIFY_TOKEN_EXPIRED) e libera o botao', async () => {
    const user = userEvent.setup();
    hoisted.syncSpotifyWithToken.mockRejectedValueOnce(new Error('SPOTIFY_TOKEN_EXPIRED'));
    setAuth({ session: makeSession({ providerToken: 'velho', provider: 'spotify' }) });
    const { onChange } = renderPanel();

    await user.click(cardButton('Spotify', 'OAuth'));

    const msg = await screen.findByText('SPOTIFY_TOKEN_EXPIRED');
    expect(msg).toHaveClass('bg-candy-red');
    expect(onChange).not.toHaveBeenCalled();
    expect(cardButton('Spotify', 'OAuth')).toBeEnabled();
  });

  it('erro de iniciar o OAuth tambem mostra a mensagem', async () => {
    const user = userEvent.setup();
    hoisted.startPlatformOAuth.mockRejectedValueOnce(new Error('SUPABASE_NOT_CONFIGURED'));
    renderPanel();
    await user.click(cardButton('YouTube Music', 'OAuth'));
    expect(await screen.findByText('SUPABASE_NOT_CONFIGURED')).toBeInTheDocument();
    expect(cardButton('YouTube Music', 'OAuth')).toBeEnabled();
  });

  it('rejeicao que nao e Error usa a mensagem traduzida padrao', async () => {
    const user = userEvent.setup();
    hoisted.startPlatformOAuth.mockRejectedValueOnce('texto solto');
    renderPanel();
    await user.click(cardButton('Spotify', 'OAuth'));
    expect(await screen.findByText(/Não foi possível importar desse link\/conta/)).toBeInTheDocument();
  });

  it('limpa o feedback anterior ao iniciar uma nova tentativa', async () => {
    const user = userEvent.setup();
    const pending = deferred<void>();
    hoisted.startPlatformOAuth.mockRejectedValueOnce(new Error('ERRO_1')).mockReturnValueOnce(pending.promise);
    renderPanel();

    await user.click(cardButton('Spotify', 'OAuth'));
    expect(await screen.findByText('ERRO_1')).toBeInTheDocument();

    await user.click(cardButton('Spotify', 'OAuth'));
    expect(screen.queryByText('ERRO_1')).not.toBeInTheDocument();
    await act(async () => {
      pending.resolve();
    });
  });
});
