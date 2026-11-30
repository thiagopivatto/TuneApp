import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import Profile from '../../src/components/Profile';
import { LanguageProvider } from '../../src/context/LanguageContext';
import { ACHIEVEMENTS } from '../../src/game/achievements';
import type { LeaderboardRow } from '../../src/services/profile';
import type { LearnedAffinity, MusicTaste } from '../../src/types/online';
import {
  makeAuth,
  makeFriend,
  makeGuestAuth,
  makeProfile,
  makeRating,
  makeRatings,
  makeSource,
  makeTaste,
  makeUser,
  type AuthValue,
} from '../helpers/g10-auth';

/* ----------------------------- Mocks hoisted ------------------------------ */
const hoisted = vi.hoisted(() => ({
  auth: { current: null as unknown },
  fetchPublicProfile: vi.fn(),
  fetchLeaderboard: vi.fn(),
  fetchFriendsList: vi.fn(),
  sendFriendRequest: vi.fn(),
  respondToFriendRequest: vi.fn(),
  getGenres: vi.fn(),
  stubArtist: { id: 'a-new', type: 'artist', name: 'Artista Novo' },
  stubGenre: { id: 'g-new', type: 'genre', name: 'Genero Novo' },
  stubPlaylist: { id: 'p-new', type: 'playlist', name: 'Playlist Nova' },
}));

vi.mock('../../src/context/AuthContext', () => ({
  useAuth: () => hoisted.auth.current,
}));

vi.mock('../../src/services/profile', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/services/profile')>()),
  fetchPublicProfile: hoisted.fetchPublicProfile,
  fetchLeaderboard: hoisted.fetchLeaderboard,
  fetchFriendsList: hoisted.fetchFriendsList,
  sendFriendRequest: hoisted.sendFriendRequest,
  respondToFriendRequest: hoisted.respondToFriendRequest,
}));

vi.mock('../../src/services/music', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/services/music')>()),
  getGenres: hoisted.getGenres,
}));

// Filhos pesados/ruidosos viram stubs controlaveis.
vi.mock('../../src/components/Search', async () => {
  const { createElement: h } = await import('react');
  return {
    default: (props: { onSelect: (s: unknown) => void; includePlaylist?: boolean }) =>
      h(
        'div',
        { 'data-testid': 'search-stub', 'data-include-playlist': String(props.includePlaylist) },
        h('button', { type: 'button', onClick: () => props.onSelect(hoisted.stubArtist) }, 'pick-artist'),
        h('button', { type: 'button', onClick: () => props.onSelect(hoisted.stubGenre) }, 'pick-genre'),
        h('button', { type: 'button', onClick: () => props.onSelect(hoisted.stubPlaylist) }, 'pick-playlist')
      ),
  };
});

vi.mock('../../src/components/profile/MusicConnectionsPanel', async () => {
  const { createElement: h } = await import('react');
  return {
    default: (props: { taste: MusicTaste; onChange: (next: MusicTaste) => Promise<void> }) =>
      h(
        'div',
        { 'data-testid': 'panel-stub', 'data-decades': props.taste.favoriteDecades.join(',') },
        h(
          'button',
          { type: 'button', onClick: () => void props.onChange({ ...props.taste, favoriteDecades: ['panel'] }) },
          'panel-change'
        )
      ),
  };
});

/* -------------------------------- Helpers --------------------------------- */
type ProfileProps = ComponentProps<typeof Profile>;

function setAuth(auth: AuthValue): AuthValue {
  hoisted.auth.current = auth;
  return auth;
}

function ui(props: Partial<ProfileProps> = {}) {
  return (
    <LanguageProvider>
      <Profile isOpen onClose={() => undefined} {...props} />
    </LanguageProvider>
  );
}

function renderProfile(props: Partial<ProfileProps> = {}) {
  const onClose = props.onClose ?? vi.fn();
  const view = render(ui({ ...props, onClose }));
  return {
    ...view,
    onClose,
    rerenderProfile: (next: Partial<ProfileProps> = {}) => view.rerender(ui({ onClose, ...props, ...next })),
  };
}

/** Auth autenticado com perfil de nuvem coerente com os campos derivados. */
function authWithProfile(
  profileOverrides: Partial<ReturnType<typeof makeProfile>> = {},
  authOverrides: Partial<AuthValue> = {}
): AuthValue {
  const profile = makeProfile(profileOverrides);
  return makeAuth({
    profile,
    displayName: profile.displayName,
    avatarUrl: profile.avatarUrl,
    titleId: profile.titleId,
    region: profile.region,
    user: makeUser(profile.id),
    ...authOverrides,
  });
}

function seedProgress(partial: Record<string, unknown>): void {
  localStorage.setItem('tuneapp.progress.v1', JSON.stringify(partial));
}

function stat(label: string): string {
  return screen.getByText(label).previousElementSibling?.textContent ?? '';
}

async function openTab(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole('tab', { name }));
}

/** Rotulos das abas, sem o emoji decorativo. */
function tabNames(): string[] {
  return screen
    .getAllByRole('tab')
    .map((el) => (el.textContent ?? '').replace(/^\p{Extended_Pictographic}\uFE0F?/u, ''));
}

function setClipboard(value: unknown): void {
  Object.defineProperty(navigator, 'clipboard', { configurable: true, writable: true, value });
}

function callReactOnClick(el: HTMLElement): void {
  const key = Object.keys(el).find((k) => k.startsWith('__reactProps$'));
  if (!key) throw new Error('props do React nao encontradas');
  (el as unknown as Record<string, { onClick: () => void }>)[key].onClick();
}

function lbRow(overrides: Partial<LeaderboardRow> = {}): LeaderboardRow {
  return {
    rank: 1,
    userId: 'lb1',
    displayName: 'Campeao',
    username: 'campeao',
    avatarUrl: '🏆',
    region: 'NA',
    mmr: 1500,
    tier: 10,
    division: 2,
    wins: 50,
    matchesPlayed: 80,
    level: 1,
    xp: 0,
    ...overrides,
  };
}

function affinity(overrides: Partial<LearnedAffinity> = {}): LearnedAffinity {
  return {
    key: 'artist:1',
    name: 'Banda Aprendida',
    type: 'artist',
    plays: 4,
    correct: 3,
    avgMs: 1500,
    weight: 1,
    ...overrides,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function otherBundle(overrides: Partial<ReturnType<typeof makeProfile>> = {}) {
  return {
    profile: makeProfile({
      id: 'other',
      username: 'outro',
      displayName: 'Outro Jogador',
      bio: 'Bio do outro',
      avatarUrl: '🦊',
      level: 12,
      wins: 33,
      gamesPlayed: 77,
      bestCombo: 15,
      fastestMs: 987,
      region: 'ASIA',
      titleId: 'combo_master',
      achievements: ['combo5'],
      ...overrides,
    }),
    ratings: makeRatings({ duel_1v1: { mmr: 1111, tier: 5 }, doubles_2v2: { mmr: 222 }, arena_ffa: { mmr: 333 } }),
    taste: makeTaste({
      userId: 'other',
      favoriteArtists: [makeSource('oa1', 'artist', { name: 'Artista do Outro' })],
      favoriteGenres: [makeSource('og1', 'genre', { name: 'Genero do Outro' })],
      favoriteDecades: ['80'],
      learnedAffinities: [affinity({ key: 'k-other', name: 'Aprendido do Outro' })],
    }),
  };
}

beforeEach(() => {
  localStorage.setItem('language', 'pt');
  setClipboard(undefined);
  setAuth(makeAuth());
  hoisted.fetchPublicProfile.mockReset().mockResolvedValue(otherBundle());
  hoisted.fetchLeaderboard.mockReset().mockResolvedValue([]);
  hoisted.fetchFriendsList.mockReset().mockResolvedValue([]);
  hoisted.sendFriendRequest.mockReset().mockResolvedValue(undefined);
  hoisted.respondToFriendRequest.mockReset().mockResolvedValue(undefined);
  hoisted.getGenres.mockReset().mockResolvedValue([]);
});

/* --------------------------------- Testes --------------------------------- */
describe('Profile - abertura, fechamento e teclado', () => {
  it('fechado nao renderiza nada, nao busca dados e ignora Escape', async () => {
    const user = userEvent.setup();
    const { onClose, container } = renderProfile({ isOpen: false, inspectUserId: 'other' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
    expect(hoisted.fetchPublicProfile).not.toHaveBeenCalled();
    expect(hoisted.fetchLeaderboard).not.toHaveBeenCalled();
    expect(hoisted.fetchFriendsList).not.toHaveBeenCalled();
    expect(hoisted.getGenres).not.toHaveBeenCalled();
  });

  it('ao abrir mostra o dialogo acessivel com o titulo traduzido', () => {
    const { rerenderProfile } = renderProfile({ isOpen: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    rerenderProfile({ isOpen: true });
    const dialog = screen.getByRole('dialog', { name: 'Perfil' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
  });

  it('nao mostra Top artistas; emojis so aparecem ao tocar na foto; apelido so com o lapis', async () => {
    const user = userEvent.setup();
    renderProfile();
    expect(screen.queryByText('Top artistas')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '🎷' })).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Nome de exibição')).not.toBeInTheDocument();

    const icon = screen.getByRole('button', { name: 'Trocar ícone' });
    expect(icon).toHaveAttribute('aria-expanded', 'false');
    await user.click(icon);
    expect(icon).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: '🎷' })).toBeInTheDocument();
    await user.click(icon);
    expect(screen.queryByRole('button', { name: '🎷' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Editar apelido' }));
    expect(screen.getByPlaceholderText('Nome de exibição')).toHaveFocus();
  });

  it('a lista de temas mostra so o titulo (sem bolinhas de cor)', () => {
    renderProfile();
    const themes = screen.getByRole('radiogroup', { name: 'Tema do aplicativo' });
    expect(themes.querySelectorAll('i')).toHaveLength(0);
    expect(screen.queryByText(/Tema atual/)).not.toBeInTheDocument();
  });

  it('mostra a lista de temas do aplicativo e escolher um tema o aplica na hora', async () => {
    const user = userEvent.setup();
    renderProfile();
    const themes = screen.getByRole('radiogroup', { name: 'Tema do aplicativo' });
    expect(within(themes).getAllByRole('radio')).toHaveLength(31);
    await user.click(within(themes).getByRole('radio', { name: 'Vinil Clássico' }));
    expect(document.documentElement.dataset.theme).toBe('vinyl');
    await user.click(within(themes).getByRole('radio', { name: 'Arcade (padrão)' }));
    expect(document.documentElement.dataset.theme).toBe('arcade');
    localStorage.removeItem('tuneapp.theme');
  });

  it('Escape fecha; outras teclas nao; listener e removido ao desmontar', async () => {
    const user = userEvent.setup();
    const { onClose, unmount } = renderProfile();
    await user.keyboard('a');
    expect(onClose).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
    unmount();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('clicar no fundo fecha, clicar dentro do dialogo nao', async () => {
    const user = userEvent.setup();
    const { onClose } = renderProfile();
    await user.click(screen.getByRole('dialog'));
    expect(onClose).not.toHaveBeenCalled();
    await user.click(screen.getByRole('dialog').parentElement as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('botao X (Cancelar) e "Entendi!" fecham o modal', async () => {
    const user = userEvent.setup();
    const { onClose } = renderProfile();
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Entendi!' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('reabrir volta para a aba Resumo, limpa a mensagem de amigos e recarrega o progresso local', async () => {
    const user = userEvent.setup();
    setAuth(makeAuth());
    hoisted.sendFriendRequest.mockResolvedValue(undefined);
    const { rerenderProfile } = renderProfile();
    await openTab(user, 'Amigos');
    await user.type(screen.getByPlaceholderText('@apelido'), 'bob');
    await user.click(screen.getByRole('button', { name: /Adicionar/ }));
    expect(await screen.findByText('Pedido de amizade enviado!')).toBeInTheDocument();

    rerenderProfile({ isOpen: false });
    seedProgress({ gamesPlayed: 99 });
    rerenderProfile({ isOpen: true });

    expect(screen.getByRole('tab', { name: 'Resumo' })).toHaveAttribute('aria-selected', 'true');
    expect(stat('Partidas')).toBe('99');
    await openTab(user, 'Amigos');
    expect(screen.queryByText('Pedido de amizade enviado!')).not.toBeInTheDocument();
  });
});

describe('Profile - cabecalho', () => {
  it('visitante: nome local, selo Anonimo, regiao, titulo e nivel pelo progresso local; sem codigo de amigo', () => {
    seedProgress({ totalScore: 4500 });
    setAuth(makeGuestAuth({ displayName: 'Guest#42', region: 'NA' }));
    renderProfile();
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Guest#42')).toBeInTheDocument();
    expect(within(dialog).getByText('Anônimo')).toBeInTheDocument();
    expect(within(dialog).getByText('Ouvinte Novato')).toBeInTheDocument();
    // 4500 pontos => nivel 3 (2000 por nivel).
    expect(within(dialog).getByText('Nível 3')).toBeInTheDocument();
    // ... e 500 de XP dentro do nivel (barra grossa com o texto).
    expect(within(dialog).getByText('500/2000 XP')).toBeInTheDocument();
    expect(screen.queryByText(/^@/)).not.toBeInTheDocument();
    expect(screen.queryByText('TUNE-1234')).not.toBeInTheDocument();
  });

  it('mostra o emblema do melhor rank so quando existe algum rank', () => {
    setAuth(authWithProfile({}, { ratings: makeRatings({ arena_ffa: { tier: 7, mmr: 500 } }) }));
    const { container, unmount } = renderProfile();
    expect(container.querySelector('#rk-grad-7-md')).not.toBeNull();
    unmount();

    setAuth(authWithProfile());
    const second = renderProfile();
    expect(second.container.querySelector('[id^="rk-grad-"]')).toBeNull();
  });

  it('usuario autenticado: mostra nome, @usuario, nivel e regiao do perfil e nao mostra selo Anonimo', () => {
    setAuth(authWithProfile());
    renderProfile();
    expect(screen.getByText('Tune Fan')).toBeInTheDocument();
    expect(screen.getByText('@tunefan')).toBeInTheDocument();
    expect(screen.getByText('Nível 7')).toBeInTheDocument();
    expect(screen.getByText('Raio Musical', { selector: 'span' })).toBeInTheDocument();
    expect(screen.queryByText('Anônimo')).not.toBeInTheDocument();
  });

  it('avatar http vira <img>, emoji vira texto', () => {
    setAuth(authWithProfile({ avatarUrl: 'https://cdn.exemplo.com/a.png' }));
    const { container, unmount } = renderProfile();
    const img = container.querySelector('img');
    expect(img).toHaveAttribute('src', 'https://cdn.exemplo.com/a.png');
    unmount();

    setAuth(authWithProfile({ avatarUrl: '🎸' }));
    const second = renderProfile();
    expect(second.container.querySelector('img')).toBeNull();
    expect(screen.getAllByText('🎸').length).toBeGreaterThan(0);
  });

  it('o perfil mostra o apelido e nao o codigo TUNE', () => {
    setAuth(authWithProfile());
    renderProfile();
    expect(screen.getByText('@tunefan')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'TUNE-1234' })).not.toBeInTheDocument();
    expect(screen.queryByText('TUNE-1234')).not.toBeInTheDocument();
  });
});

describe('Profile - abas', () => {
  it('perfil proprio tem 5 abas e a primeira esta ativa', () => {
    renderProfile();
    expect(tabNames()).toEqual(['Resumo', 'Ranked', 'DNA Musical', 'Amigos', 'Conquistas']);
    expect(screen.getByRole('tab', { name: 'Resumo' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Ranked' })).toHaveAttribute('aria-selected', 'false');
  });

  it('clicar numa aba troca a selecao', async () => {
    const user = userEvent.setup();
    renderProfile();
    await openTab(user, 'Conquistas');
    expect(screen.getByRole('tab', { name: 'Conquistas' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Resumo' })).toHaveAttribute('aria-selected', 'false');
  });

  it('perfil de outro jogador nao tem a aba Amigos', async () => {
    setAuth(makeAuth());
    renderProfile({ inspectUserId: 'other' });
    await screen.findByText('Outro Jogador');
    expect(tabNames()).toEqual(['Resumo', 'Ranked', 'DNA Musical', 'Conquistas']);
  });
});

describe('Profile - Resumo/Identidade (perfil proprio)', () => {
  it('estatisticas vem do progresso local quando nao ha perfil de nuvem', () => {
    seedProgress({ gamesPlayed: 10, totalCorrect: 3, totalAnswered: 4, bestCombo: 6, fastestMs: 1500 });
    setAuth(makeGuestAuth());
    renderProfile();
    expect(stat('Partidas')).toBe('10');
    expect(stat('Precisão')).toBe('75%');
    expect(stat('Melhor combo')).toBe('6');
    expect(stat('Resposta mais rápida')).toBe('1.500s');
  });

  it('sem respostas a precisao e 0% e sem recorde mostra travessao', () => {
    setAuth(makeGuestAuth());
    renderProfile();
    expect(stat('Precisão')).toBe('0%');
    expect(stat('Resposta mais rápida')).toBe('—');
  });

  it('estatisticas vem do perfil de nuvem (vitorias no lugar de precisao)', () => {
    setAuth(authWithProfile());
    renderProfile();
    expect(stat('Partidas')).toBe('42');
    expect(stat('Vitórias')).toBe('21');
    expect(stat('Melhor combo')).toBe('9');
    expect(stat('Resposta mais rápida')).toBe('1.234s');
    expect(screen.queryByText('Precisão')).not.toBeInTheDocument();
  });

  it('perfil de nuvem sem recorde de velocidade mostra travessao', () => {
    setAuth(authWithProfile({ fastestMs: null }));
    renderProfile();
    expect(stat('Resposta mais rápida')).toBe('—');
  });

  it('campos de edicao iniciam com os dados do perfil e salvar envia o patch completo', async () => {
    const user = userEvent.setup();
    const auth = setAuth(authWithProfile());
    renderProfile();
    expect(screen.getByRole('button', { name: 'Editar apelido' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Editar apelido' }));
    expect(screen.getByPlaceholderText('Nome de exibição')).toHaveValue('Tune Fan');
    expect(screen.getByPlaceholderText('Bio curta (bandas preferidas, estilo...)')).toHaveValue('Amo musica');

    await user.click(screen.getByRole('button', { name: 'Salvar Perfil' }));

    expect(auth.updateProfile).toHaveBeenCalledWith({
      displayName: 'Tune Fan',
      bio: 'Amo musica',
      avatarUrl: '🎸',
      bannerId: 'neon_sunset',
      titleId: 'speed_demon',
      region: 'EU',
    });
  });

  it('edita todos os campos e salva com nome aparado', async () => {
    const user = userEvent.setup();
    const auth = setAuth(authWithProfile({ achievements: ['first_game', 'combo5', 'speedster'] }));
    renderProfile();

    await user.click(screen.getByRole('button', { name: 'Editar apelido' }));
    const name = screen.getByPlaceholderText('Nome de exibição');
    await user.clear(name);
    await user.type(name, '  Novo Nome  ');
    await user.keyboard('{Enter}');
    // Ao confirmar, o campo some e o cabecalho ja mostra o novo apelido.
    expect(screen.queryByPlaceholderText('Nome de exibição')).not.toBeInTheDocument();
    expect(screen.getByText('Novo Nome')).toBeInTheDocument();
    const bio = screen.getByPlaceholderText('Bio curta (bandas preferidas, estilo...)');
    await user.clear(bio);
    await user.type(bio, 'nova bio');
    await user.click(screen.getByRole('button', { name: 'Trocar ícone' }));
    await user.click(screen.getByRole('button', { name: '🎷' }));
    // Escolher o emoji fecha a lista.
    expect(screen.queryByRole('button', { name: '🎺' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'ssl_aurora' }));
    await user.selectOptions(screen.getByRole('combobox'), 'combo_master');
    await user.click(screen.getByRole('button', { name: 'Salvar Perfil' }));

    expect(auth.updateProfile).toHaveBeenCalledWith({
      displayName: 'Novo Nome',
      bio: 'nova bio',
      avatarUrl: '🎷',
      bannerId: 'ssl_aurora',
      titleId: 'combo_master',
      region: 'EU',
    });
  });

  it('nome vazio cai de volta para o nome atual do usuario', async () => {
    const user = userEvent.setup();
    const auth = setAuth(authWithProfile());
    renderProfile();
    await user.click(screen.getByRole('button', { name: 'Editar apelido' }));
    await user.clear(screen.getByPlaceholderText('Nome de exibição'));
    await user.click(screen.getByRole('button', { name: 'Salvar Perfil' }));
    expect(auth.updateProfile).toHaveBeenCalledWith(expect.objectContaining({ displayName: 'Tune Fan' }));
  });

  it('o select de titulo lista os 7 titulos e as 6 faixas de banner', () => {
    setAuth(authWithProfile());
    renderProfile();
    expect(within(screen.getByRole('combobox')).getAllByRole('option')).toHaveLength(7);
    expect(screen.getByRole('button', { name: 'cyber_wave' })).toBeInTheDocument();
    expect(screen.getAllByRole('button').filter((b) => /^[a-z_]+$/.test(b.getAttribute('aria-label') ?? '')).length)
      .toBeGreaterThanOrEqual(6);
  });

  it('salvar mostra "..." e desabilita o botao ate terminar', async () => {
    const user = userEvent.setup();
    const pending = deferred<void>();
    const auth = setAuth(authWithProfile());
    (auth.updateProfile as ReturnType<typeof vi.fn>).mockReturnValueOnce(pending.promise);
    renderProfile();

    await user.click(screen.getByRole('button', { name: 'Salvar Perfil' }));
    const busy = screen.getByRole('button', { name: '...' });
    expect(busy).toBeDisabled();

    await act(async () => {
      pending.resolve();
    });
    expect(screen.getByRole('button', { name: 'Salvar Perfil' })).toBeEnabled();
  });

  it('atualiza os campos quando o perfil muda externamente', () => {
    setAuth(authWithProfile());
    const { rerenderProfile } = renderProfile();
    setAuth(authWithProfile({ displayName: 'Nome Atualizado', bio: 'bio 2' }));
    rerenderProfile();
    expect(screen.getByText('Nome Atualizado')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Bio curta (bandas preferidas, estilo...)')).toHaveValue('bio 2');
  });

  it('visitante ve o convite para criar conta e nao ve bio, banners nem titulo', async () => {
    const user = userEvent.setup();
    const auth = setAuth(makeGuestAuth());
    const { onClose } = renderProfile();
    expect(screen.getByText(/Jogando anônimo/)).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Bio curta (bandas preferidas, estilo...)')).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'cyber_wave' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Criar Conta' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(auth.openAuthModal).toHaveBeenCalledWith('signup');
  });

  it('visitante salva apenas com os padroes locais (banner/titulo/bio padrao)', async () => {
    const user = userEvent.setup();
    const auth = setAuth(makeGuestAuth({ displayName: 'Guest#7', avatarUrl: '🎧', region: 'NA' }));
    renderProfile();
    await user.click(screen.getByRole('button', { name: 'Trocar ícone' }));
    await user.click(screen.getByRole('button', { name: '🎸' }));
    await user.click(screen.getByRole('button', { name: 'Salvar Perfil' }));
    expect(auth.updateProfile).toHaveBeenCalledWith({
      displayName: 'Guest#7',
      bio: '',
      avatarUrl: '🎸',
      bannerId: 'cyber_wave',
      titleId: 'rookie_listener',
      region: 'NA',
    });
  });

  it('usuario autenticado nao ve o convite de criar conta', () => {
    setAuth(authWithProfile());
    renderProfile();
    expect(screen.queryByText(/Jogando anônimo/)).not.toBeInTheDocument();
  });
});

describe('Profile - rodape (zerar progresso e sair)', () => {
  it('cancelar a confirmacao mantem o progresso', async () => {
    const user = userEvent.setup();
    seedProgress({ gamesPlayed: 5 });
    setAuth(makeGuestAuth());
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderProfile();
    await user.click(screen.getByRole('button', { name: 'Zerar' }));
    expect(confirm).toHaveBeenCalledWith('Apagar todo o seu progresso, recordes e conquistas?');
    expect(stat('Partidas')).toBe('5');
    expect(JSON.parse(localStorage.getItem('tuneapp.progress.v1') ?? '{}').gamesPlayed).toBe(5);
  });

  it('confirmar zera o progresso local (UI e armazenamento)', async () => {
    const user = userEvent.setup();
    seedProgress({ gamesPlayed: 5, totalScore: 3000 });
    setAuth(makeGuestAuth());
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderProfile();
    expect(stat('Partidas')).toBe('5');
    await user.click(screen.getByRole('button', { name: 'Zerar' }));
    expect(stat('Partidas')).toBe('0');
    expect(JSON.parse(localStorage.getItem('tuneapp.progress.v1') ?? '{}')).toMatchObject({
      gamesPlayed: 0,
      totalScore: 0,
    });
  });

  it('botao Sair so aparece autenticado e chama signOut', async () => {
    const user = userEvent.setup();
    const auth = setAuth(authWithProfile());
    const { unmount } = renderProfile();
    await user.click(screen.getByRole('button', { name: 'Sair' }));
    expect(auth.signOut).toHaveBeenCalledTimes(1);
    unmount();

    setAuth(makeGuestAuth());
    renderProfile();
    expect(screen.queryByRole('button', { name: 'Sair' })).not.toBeInTheDocument();
  });
});

describe('Profile - perfil publico de outro jogador (modo leitura)', () => {
  it('busca o perfil pelo id e exibe cabecalho, estatisticas, bio e ranks em modo leitura', async () => {
    setAuth(makeAuth());
    renderProfile({ inspectUserId: 'other' });

    expect(await screen.findByText('Outro Jogador')).toBeInTheDocument();
    expect(hoisted.fetchPublicProfile).toHaveBeenCalledWith('other');
    expect(screen.getByText('@outro')).toBeInTheDocument();
    expect(screen.getByText('Nível 12')).toBeInTheDocument();
    expect(screen.getByText('Mestre do Combo', { selector: 'span' })).toBeInTheDocument();
    expect(screen.queryByText('ASIA')).not.toBeInTheDocument();
    expect(stat('Partidas')).toBe('77');
    expect(stat('Vitórias')).toBe('33');
    expect(stat('Melhor combo')).toBe('15');
    expect(stat('Resposta mais rápida')).toBe('0.987s');
    expect(screen.getByText('"Bio do outro"')).toBeInTheDocument();
    expect(screen.getByText('1111 MMR')).toBeInTheDocument();
    expect(screen.getByText('222 MMR')).toBeInTheDocument();
    expect(screen.getByText('333 MMR')).toBeInTheDocument();
    // Sem campos de edicao, sem codigo de amigo, sem reset/sair.
    expect(screen.queryByPlaceholderText('Nome de exibição')).not.toBeInTheDocument();
    expect(screen.queryByText('TUNE-1234')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Zerar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Sair' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Entendi!' })).toBeInTheDocument();
  });

  it('bio vazia mostra o texto padrao', async () => {
    hoisted.fetchPublicProfile.mockResolvedValue(otherBundle({ bio: '' }));
    renderProfile({ inspectUserId: 'other' });
    expect(await screen.findByText('Nenhuma bio escrita ainda.')).toBeInTheDocument();
  });

  it('perfil nao encontrado (null) mantem o modo leitura sem selo Anonimo e com progresso local', async () => {
    seedProgress({ gamesPlayed: 8 });
    hoisted.fetchPublicProfile.mockResolvedValue({
      profile: null,
      ratings: makeRatings(),
      taste: makeTaste(),
    });
    setAuth(makeAuth({ displayName: 'Eu Mesmo' }));
    renderProfile({ inspectUserId: 'ghost' });
    await waitFor(() => expect(hoisted.fetchPublicProfile).toHaveBeenCalledWith('ghost'));
    expect(screen.queryByText('Anônimo')).not.toBeInTheDocument();
    expect(screen.getByText('Eu Mesmo')).toBeInTheDocument();
    expect(stat('Partidas')).toBe('8');
    expect(screen.getByText('Nenhuma bio escrita ainda.')).toBeInTheDocument();
  });

  it('botao voltar retorna ao proprio perfil', async () => {
    const user = userEvent.setup();
    setAuth(authWithProfile());
    renderProfile({ inspectUserId: 'other' });
    await screen.findByText('Outro Jogador');
    await user.click(screen.getByRole('button', { name: '← Perfil' }));
    expect(screen.getByText('Tune Fan')).toBeInTheDocument();
    expect(screen.queryByText('Outro Jogador')).not.toBeInTheDocument();
    expect(screen.getAllByRole('tab')).toHaveLength(5);
  });

  it('inspecionar o proprio id nao entra em modo leitura nem busca perfil', () => {
    setAuth(authWithProfile());
    renderProfile({ inspectUserId: 'u1' });
    expect(hoisted.fetchPublicProfile).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Editar apelido' })).toBeInTheDocument();
  });

  it('visitante (sem user) tambem pode inspecionar outro jogador', async () => {
    setAuth(makeGuestAuth());
    renderProfile({ inspectUserId: 'other' });
    expect(await screen.findByText('Outro Jogador')).toBeInTheDocument();
    expect(screen.queryByText('Anônimo')).not.toBeInTheDocument();
  });

  it('muda o id inspecionado quando a prop muda e busca o novo perfil', async () => {
    setAuth(makeAuth());
    const { rerenderProfile } = renderProfile({ inspectUserId: null });
    expect(hoisted.fetchPublicProfile).not.toHaveBeenCalled();
    rerenderProfile({ inspectUserId: 'other' });
    expect(await screen.findByText('Outro Jogador')).toBeInTheDocument();
    expect(hoisted.fetchPublicProfile).toHaveBeenCalledTimes(1);
  });
});

describe('Profile - aba Ranked: Meus Ranks', () => {
  async function openRanked(ratings: AuthValue['ratings'], authOverrides: Partial<AuthValue> = {}) {
    const user = userEvent.setup();
    setAuth(makeAuth({ ratings, ...authOverrides }));
    const view = renderProfile();
    await openTab(user, 'Ranked');
    return { user, ...view };
  }

  it('sem ranque (tier 0) mostra o progresso da colocacao limitado a 10', async () => {
    await openRanked(
      makeRatings({
        duel_1v1: { matchesPlayed: 3, mmr: 650, wins: 2, losses: 1, peakMmr: 700 },
        doubles_2v2: { matchesPlayed: 25 },
        arena_ffa: { matchesPlayed: 0 },
      })
    );
    expect(screen.getByText('Colocação: 3/10 partidas')).toBeInTheDocument();
    expect(screen.getByText('Colocação: 10/10 partidas')).toBeInTheDocument();
    expect(screen.getByText('Colocação: 0/10 partidas')).toBeInTheDocument();
    expect(screen.getByText('650 MMR')).toBeInTheDocument();
    expect(screen.getByText('2W - 1L · Peak 700')).toBeInTheDocument();
    expect(screen.getByText('1v1 Duelo Solo')).toBeInTheDocument();
    expect(screen.getAllByText('Sem Rank').length).toBeGreaterThanOrEqual(3);
  });

  it('com ranque mostra nome completo e barra de progresso do tier', async () => {
    const { container } = await openRanked(
      makeRatings({ duel_1v1: { tier: 7, division: 3, mmr: 490, matchesPlayed: 12 } })
    );
    expect(screen.getByText('Ouro I · Div III')).toBeInTheDocument();
    // tier 7: piso = 100 + 6*60 = 460; (490-460)/60 = 50%.
    expect(container.querySelector('[style*="width: 50%"]')).not.toBeNull();
    // Os outros dois (sem ranque) continuam mostrando a colocacao.
    expect(screen.getAllByText('Colocação: 0/10 partidas')).toHaveLength(2);
  });

  it('SSL mostra apenas o nome da familia com barra cheia', async () => {
    const { container } = await openRanked(makeRatings({ arena_ffa: { tier: 22, division: 0, mmr: 2000 } }));
    expect(screen.getByText('Lenda Supersônica')).toBeInTheDocument();
    expect(container.querySelector('[style*="width: 100%"]')).not.toBeNull();
  });

  it('barra de recompensa da temporada usa o maior nivel e o maior contador de vitorias', async () => {
    // BUG: highestRewardWins e o maximo de seasonRewardWins entre TODAS as playlists, mesmo que
    // pertenca a uma playlist com nivel de recompensa menor que o maximo (aqui: 9 vitorias da duel_1v1 nivel 1
    // em vez das 4 vitorias da doubles_2v2 que tem o nivel 3). Teste documenta o comportamento atual.
    const { container } = await openRanked(
      makeRatings({
        duel_1v1: { seasonRewardLevel: 1, seasonRewardWins: 9 },
        doubles_2v2: { seasonRewardLevel: 3, seasonRewardWins: 4 },
        arena_ffa: { seasonRewardLevel: 2, seasonRewardWins: 7 },
      })
    );
    expect(screen.getByText(/Recompensa da Temporada:\s*Ouro/)).toBeInTheDocument();
    expect(screen.getByText('9/10 W')).toBeInTheDocument();
    expect(container.querySelector('[style*="width: 90%"]')).not.toBeNull();
    // Emblema do nivel 3 => tier 9.
    expect(container.querySelector('#rk-grad-9-sm')).not.toBeNull();
  });

  it('recompensa 0 mostra Sem Rank com 0/10 W e barra vazia', async () => {
    const { container } = await openRanked(makeRatings());
    expect(screen.getByText(/Recompensa da Temporada:\s*Sem Rank/)).toBeInTheDocument();
    expect(screen.getByText('0/10 W')).toBeInTheDocument();
    expect(container.querySelector('[style*="width: 0%"]')).not.toBeNull();
    expect(container.querySelector('#rk-grad-0-sm')).not.toBeNull();
  });

  it('recompensa maxima (8) mostra Lenda Supersonica, emblema SSL, sem contador de vitorias e barra cheia', async () => {
    const { container } = await openRanked(makeRatings({ duel_1v1: { seasonRewardLevel: 8, seasonRewardWins: 0 } }));
    expect(screen.getByText(/Recompensa da Temporada:\s*Lenda Supersônica/)).toBeInTheDocument();
    expect(screen.queryByText(/\/10 W/)).not.toBeInTheDocument();
    expect(container.querySelector('#rk-grad-22-sm')).not.toBeNull();
    expect(container.querySelector('[style*="width: 100%"]')).not.toBeNull();
  });

  it('nivel de recompensa fora da tabela cai em Sem Rank', async () => {
    await openRanked(makeRatings({ duel_1v1: { seasonRewardLevel: 9 } }));
    expect(screen.getByText(/Recompensa da Temporada:\s*Sem Rank/)).toBeInTheDocument();
    expect(screen.queryByText(/\/10 W/)).not.toBeInTheDocument();
  });

  it('visitante ve o bloqueio do Ranked e o botao leva a criar conta com motivo', async () => {
    const user = userEvent.setup();
    const auth = setAuth(makeGuestAuth());
    const { onClose } = renderProfile();
    await openTab(user, 'Ranked');
    expect(screen.getByText('Ranked indisponível no modo Anônimo')).toBeInTheDocument();
    expect(screen.queryByText('1v1 Duelo Solo')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Criar Conta e Liberar Ranked' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(auth.openAuthModal).toHaveBeenCalledWith('signup', 'Ranked indisponível no modo Anônimo');
  });

  it('visitante inspecionando outro jogador ve os ranks dele (sem bloqueio)', async () => {
    const user = userEvent.setup();
    setAuth(makeGuestAuth());
    renderProfile({ inspectUserId: 'other' });
    await screen.findByText('Outro Jogador');
    await openTab(user, 'Ranked');
    expect(screen.queryByText('Ranked indisponível no modo Anônimo')).not.toBeInTheDocument();
    expect(screen.getByText('1111 MMR')).toBeInTheDocument();
  });
});

describe('Profile - aba Ranked: Leaderboard', () => {
  async function openLeaderboard() {
    const user = userEvent.setup();
    const view = renderProfile();
    await openTab(user, 'Ranked');
    await user.click(screen.getByRole('button', { name: 'Leaderboard' }));
    return { user, ...view };
  }

  it('busca Global/1v1 por padrao e mostra mensagem quando vazio', async () => {
    await openLeaderboard();
    await waitFor(() => expect(hoisted.fetchLeaderboard).toHaveBeenCalledWith('duel_1v1', 'GLOBAL'));
    expect(await screen.findByText('Nenhuma partida ainda. Jogue para entrar no ranking!')).toBeInTheDocument();
  });

  it('nao busca o leaderboard enquanto esta em Meus Ranks', async () => {
    const user = userEvent.setup();
    renderProfile();
    await openTab(user, 'Ranked');
    expect(hoisted.fetchLeaderboard).not.toHaveBeenCalled();
    expect(screen.queryAllByRole('combobox')).toHaveLength(0);
  });

  it('renderiza as linhas do ranking', async () => {
    hoisted.fetchLeaderboard.mockResolvedValue([
      lbRow(),
      lbRow({ rank: 2, userId: 'lb2', displayName: 'Vice', username: 'vice', region: 'EU', mmr: 1400 }),
    ]);
    await openLeaderboard();
    expect(await screen.findByText('#1')).toBeInTheDocument();
    expect(screen.getByText('#2')).toBeInTheDocument();
    expect(screen.getByText('1500 MMR')).toBeInTheDocument();
    expect(screen.getByText('@vice')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });

  it('trocar playlist e regiao refaz a busca com os novos filtros', async () => {
    const { user } = await openLeaderboard();
    const playlistSelect = screen.getByRole('combobox');
    expect(within(playlistSelect).getAllByRole('option')).toHaveLength(3);
    expect(screen.queryByRole('combobox', { name: 'Região' })).toBeNull();

    await user.selectOptions(playlistSelect, 'arena_ffa');
    await waitFor(() => expect(hoisted.fetchLeaderboard).toHaveBeenLastCalledWith('arena_ffa', 'GLOBAL'));
  });

  it('voltar para Meus Ranks esconde os filtros', async () => {
    const { user } = await openLeaderboard();
    expect(screen.getAllByRole('combobox')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Meus Ranks' }));
    expect(screen.queryAllByRole('combobox')).toHaveLength(0);
  });

  it('clicar num jogador abre o perfil dele na aba Resumo', async () => {
    hoisted.fetchLeaderboard.mockResolvedValue([lbRow({ userId: 'other' })]);
    const { user } = await openLeaderboard();
    await user.click(await screen.findByRole('button', { name: /Campeao/ }));
    expect(await screen.findByText('Outro Jogador')).toBeInTheDocument();
    expect(hoisted.fetchPublicProfile).toHaveBeenCalledWith('other');
    expect(screen.getByRole('tab', { name: 'Resumo' })).toHaveAttribute('aria-selected', 'true');
  });
});

describe('Profile - aba DNA Musical', () => {
  async function openMusic(taste: MusicTaste = makeTaste(), authOverrides: Partial<AuthValue> = {}) {
    const user = userEvent.setup();
    const auth = setAuth(makeAuth({ taste, ...authOverrides }));
    const view = renderProfile();
    await openTab(user, 'DNA Musical');
    return { user, auth, ...view };
  }

  function genres(count: number) {
    return Array.from({ length: count }, (_, i) => makeSource(`gen${i}`, 'genre', { name: `Genero ${i}` }));
  }

  it('mostra as 3 sub-abas, favoritos vazios, busca sem playlists e as 4 decadas', async () => {
    await openMusic();
    expect(screen.getByRole('button', { name: 'Favoritos' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Conectar Apps' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Aprendido' })).toBeInTheDocument();
    expect(screen.getByTestId('search-stub')).toHaveAttribute('data-include-playlist', 'false');
    expect(screen.getByText(/Nenhuma banda ou gênero salvo ainda/)).toBeInTheDocument();
    for (const label of ['Hits dos anos 80', 'Hits dos anos 90', 'Hits dos anos 2000', 'Hits dos anos 2010']) {
      expect(screen.getByRole('button', { name: label })).toBeInTheDocument();
    }
  });

  it('carrega generos do catalogo uma unica vez e mostra no maximo 6 chips', async () => {
    hoisted.getGenres.mockResolvedValue(genres(12));
    const { user } = await openMusic();
    expect(await screen.findByRole('button', { name: '+ Genero 0' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+ Genero 5' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '+ Genero 6' })).not.toBeInTheDocument();

    await openTab(user, 'Resumo');
    await openTab(user, 'DNA Musical');
    expect(hoisted.getGenres).toHaveBeenCalledTimes(1);
  });

  it('falha ao carregar generos e ignorada (sem chips, sem erro)', async () => {
    hoisted.getGenres.mockRejectedValue(new Error('offline'));
    await openMusic();
    await waitFor(() => expect(hoisted.getGenres).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: /^\+ / })).not.toBeInTheDocument();
    expect(screen.getByTestId('search-stub')).toBeInTheDocument();
  });

  it('chip de genero adiciona o genero (com type genre) no inicio da lista', async () => {
    const existing = makeSource('gen-old', 'genre', { name: 'Antigo' });
    hoisted.getGenres.mockResolvedValue(genres(2));
    const taste = makeTaste({ favoriteGenres: [existing], favoriteArtists: [makeSource('art1')] });
    const { user, auth } = await openMusic(taste);

    await user.click(await screen.findByRole('button', { name: '+ Genero 0' }));
    expect(auth.updateTaste).toHaveBeenLastCalledWith({
      ...taste,
      favoriteGenres: [makeSource('gen0', 'genre', { name: 'Genero 0' }), existing],
      favoriteArtists: taste.favoriteArtists,
    });
  });

  it('remove genero ativo ao clicar no chip (taste ja contem o genero)', async () => {
    hoisted.getGenres.mockResolvedValue(genres(2));
    const gen1 = makeSource('gen1', 'genre', { name: 'Genero 1' });
    const other = makeSource('x', 'genre', { name: 'Outro' });
    const taste = makeTaste({ favoriteGenres: [gen1, other] });
    const { user, auth } = await openMusic(taste);
    await user.click(await screen.findByRole('button', { name: '+ Genero 1' }));
    expect(auth.updateTaste).toHaveBeenCalledWith({ ...taste, favoriteGenres: [other] });
  });

  it('Search: artista entra no inicio da lista de artistas com type artist', async () => {
    const old = makeSource('old', 'artist');
    const taste = makeTaste({ favoriteArtists: [old], favoriteGenres: [makeSource('g', 'genre')] });
    const { user, auth } = await openMusic(taste);
    await user.click(screen.getByRole('button', { name: 'pick-artist' }));
    expect(auth.updateTaste).toHaveBeenCalledWith({
      ...taste,
      favoriteArtists: [{ id: 'a-new', type: 'artist', name: 'Artista Novo' }, old],
      favoriteGenres: taste.favoriteGenres,
    });
  });

  it('Search: genero vai para a lista de generos e playlist e tratada como artista', async () => {
    const { user, auth } = await openMusic();
    await user.click(screen.getByRole('button', { name: 'pick-genre' }));
    expect(auth.updateTaste).toHaveBeenLastCalledWith(
      expect.objectContaining({
        favoriteGenres: [{ id: 'g-new', type: 'genre', name: 'Genero Novo' }],
        favoriteArtists: [],
      })
    );
    await user.click(screen.getByRole('button', { name: 'pick-playlist' }));
    // Fonte sem type "genre" cai em artista, com type forcado para artist.
    expect(auth.updateTaste).toHaveBeenLastCalledWith(
      expect.objectContaining({
        favoriteArtists: [{ id: 'p-new', type: 'artist', name: 'Playlist Nova' }],
      })
    );
  });

  it('Search: selecionar artista ja favorito remove da lista', async () => {
    const taste = makeTaste({
      favoriteArtists: [{ id: 'a-new', type: 'artist', name: 'Artista Novo' }, makeSource('keep', 'artist')],
    });
    const { user, auth } = await openMusic(taste);
    await user.click(screen.getByRole('button', { name: 'pick-artist' }));
    expect(auth.updateTaste).toHaveBeenCalledWith({ ...taste, favoriteArtists: [makeSource('keep', 'artist')] });
  });

  it('limita artistas a 24 e generos a 16 ao adicionar', async () => {
    const artists = Array.from({ length: 24 }, (_, i) => makeSource(`art${i}`, 'artist'));
    const favGenres = Array.from({ length: 16 }, (_, i) => makeSource(`fg${i}`, 'genre'));
    const taste = makeTaste({ favoriteArtists: artists, favoriteGenres: favGenres });
    const { user, auth } = await openMusic(taste);

    await user.click(screen.getByRole('button', { name: 'pick-artist' }));
    const afterArtist = (auth.updateTaste as ReturnType<typeof vi.fn>).mock.calls[0][0] as MusicTaste;
    expect(afterArtist.favoriteArtists).toHaveLength(24);
    expect(afterArtist.favoriteArtists[0].id).toBe('a-new');
    expect(afterArtist.favoriteArtists.at(-1)?.id).toBe('art22');

    await user.click(screen.getByRole('button', { name: 'pick-genre' }));
    const afterGenre = (auth.updateTaste as ReturnType<typeof vi.fn>).mock.calls[1][0] as MusicTaste;
    expect(afterGenre.favoriteGenres).toHaveLength(16);
    expect(afterGenre.favoriteGenres[0].id).toBe('g-new');
    expect(afterGenre.favoriteGenres.at(-1)?.id).toBe('fg14');
  });

  it('decadas: clicar adiciona, clicar de novo remove', async () => {
    const taste = makeTaste({ favoriteDecades: ['90'] });
    const { user, auth } = await openMusic(taste);
    await user.click(screen.getByRole('button', { name: 'Hits dos anos 80' }));
    expect(auth.updateTaste).toHaveBeenLastCalledWith({ ...taste, favoriteDecades: ['90', '80'] });
    await user.click(screen.getByRole('button', { name: 'Hits dos anos 90' }));
    expect(auth.updateTaste).toHaveBeenLastCalledWith({ ...taste, favoriteDecades: [] });
  });

  it('lista de favoritos mostra artistas e generos com imagem ou emoji e permite remover', async () => {
    const artist = makeSource('a1', 'artist', { name: 'Banda A', image: 'https://img/a1.png' });
    const noImage = makeSource('a2', 'artist', { name: 'Banda B' });
    const genre = makeSource('g1', 'genre', { name: 'Rock Fav' });
    const taste = makeTaste({ favoriteArtists: [artist, noImage], favoriteGenres: [genre] });
    const { user, auth, container } = await openMusic(taste);

    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(within(items[0]).getByText('Banda A')).toBeInTheDocument();
    expect(items[0].querySelector('img')).toHaveAttribute('src', 'https://img/a1.png');
    expect(within(items[1]).getByText('🎵')).toBeInTheDocument();
    expect(container.querySelector('img[src="https://img/a1.png"]')).not.toBeNull();

    // Remover artista
    await user.click(within(items[0]).getByRole('button', { name: 'Remover' }));
    expect(auth.updateTaste).toHaveBeenLastCalledWith({
      ...taste,
      favoriteArtists: [noImage],
      favoriteGenres: [genre],
    });
    // Remover genero
    await user.click(within(items[2]).getByRole('button', { name: 'Remover' }));
    expect(auth.updateTaste).toHaveBeenLastCalledWith({
      ...taste,
      favoriteArtists: [artist, noImage],
      favoriteGenres: [],
    });
  });

  it('so generos favoritos (sem artistas) tambem mostra a lista; so artistas idem', async () => {
    const { unmount } = (await openMusic(makeTaste({ favoriteGenres: [makeSource('g', 'genre', { name: 'So Genero' })] })));
    expect(screen.getByText('So Genero')).toBeInTheDocument();
    expect(screen.queryByText(/Nenhuma banda ou gênero/)).not.toBeInTheDocument();
    unmount();
    await openMusic(makeTaste({ favoriteArtists: [makeSource('a', 'artist', { name: 'So Artista' })] }));
    expect(screen.getByText('So Artista')).toBeInTheDocument();
  });

  it('sub-aba Aprendido: vazio mostra aviso e Favoritos volta para a busca', async () => {
    const { user } = await openMusic();
    await user.click(screen.getByRole('button', { name: 'Aprendido' }));
    expect(screen.getByText(/Jogue algumas partidas/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Aprendido' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByTestId('search-stub')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Favoritos' }));
    expect(screen.getByTestId('search-stub')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Favoritos' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('sub-aba Aprendido: mostra precisao e tempo medio, com imagem ou emoji', async () => {
    const taste = makeTaste({
      learnedAffinities: [
        affinity({ key: 'k1', name: 'Com Imagem', image: 'https://img/k1.png', plays: 4, correct: 3, avgMs: 1500 }),
        affinity({ key: 'k2', name: 'Sem Jogadas', plays: 0, correct: 0, avgMs: 0 }),
      ],
    });
    const { user, container } = await openMusic(taste);
    await user.click(screen.getByRole('button', { name: 'Aprendido' }));
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0].textContent).toContain('Com Imagem');
    expect(items[0].textContent).toContain('75% · 1.50s');
    expect(container.querySelector('img[src="https://img/k1.png"]')).not.toBeNull();
    expect(items[1].textContent).toContain('0% · 0.00s');
    expect(within(items[1]).getByText('🎧')).toBeInTheDocument();
  });

  it('sub-aba Conectar Apps renderiza o painel com o gosto atual e repassa updateTaste', async () => {
    const taste = makeTaste({ favoriteDecades: ['80', '90'] });
    const { user, auth } = await openMusic(taste);
    await user.click(screen.getByRole('button', { name: 'Conectar Apps' }));
    expect(screen.getByTestId('panel-stub')).toHaveAttribute('data-decades', '80,90');
    await user.click(screen.getByRole('button', { name: 'panel-change' }));
    expect(auth.updateTaste).toHaveBeenCalledWith({ ...taste, favoriteDecades: ['panel'] });
  });

  it('perfil de outro jogador: sem Conectar Apps, sem busca, sem chips e decadas desabilitadas', async () => {
    const user = userEvent.setup();
    hoisted.getGenres.mockResolvedValue(genres(3));
    const auth = setAuth(makeAuth());
    renderProfile({ inspectUserId: 'other' });
    await screen.findByText('Outro Jogador');
    await openTab(user, 'DNA Musical');

    expect(screen.queryByRole('button', { name: 'Conectar Apps' })).not.toBeInTheDocument();
    expect(screen.queryByTestId('search-stub')).not.toBeInTheDocument();
    // Generos do catalogo nao aparecem como chips de adicionar.
    await waitFor(() => expect(hoisted.getGenres).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: /^\+ / })).not.toBeInTheDocument();
    // Favoritos do outro, somente leitura.
    expect(screen.getByText('Artista do Outro')).toBeInTheDocument();
    expect(screen.getByText('Genero do Outro')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remover' })).not.toBeInTheDocument();
    const decade80 = screen.getByRole('button', { name: 'Hits dos anos 80' });
    expect(decade80).toBeDisabled();
    await user.click(decade80);
    expect(auth.updateTaste).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Aprendido' }));
    expect(screen.getByText('Aprendido do Outro')).toBeInTheDocument();
  });

  it('guarda defensiva: handler de decada ignora chamada em modo leitura', async () => {
    const user = userEvent.setup();
    const auth = setAuth(makeAuth());
    renderProfile({ inspectUserId: 'other' });
    await screen.findByText('Outro Jogador');
    await openTab(user, 'DNA Musical');
    await act(async () => {
      callReactOnClick(screen.getByRole('button', { name: 'Hits dos anos 90' }));
    });
    expect(auth.updateTaste).not.toHaveBeenCalled();
  });

  it('sub-aba "platforms" selecionada no proprio perfil nao aparece ao inspecionar outro jogador', async () => {
    hoisted.fetchLeaderboard.mockResolvedValue([lbRow({ userId: 'other' })]);
    const user = userEvent.setup();
    setAuth(makeAuth());
    renderProfile();
    await openTab(user, 'DNA Musical');
    await user.click(screen.getByRole('button', { name: 'Conectar Apps' }));
    expect(screen.getByTestId('panel-stub')).toBeInTheDocument();

    await openTab(user, 'Ranked');
    await user.click(screen.getByRole('button', { name: 'Leaderboard' }));
    await user.click(await screen.findByRole('button', { name: /Campeao/ }));
    await screen.findByText('Outro Jogador');
    await openTab(user, 'DNA Musical');

    expect(screen.queryByTestId('panel-stub')).not.toBeInTheDocument();
    expect(screen.queryByTestId('search-stub')).not.toBeInTheDocument();
  });
});

describe('Profile - aba Amigos', () => {
  const online = makeFriend({ profileId: 'on' });
  const queue = makeFriend({ profileId: 'qu' });
  const playing = makeFriend({ profileId: 'pl' });
  const offline = makeFriend({ profileId: 'off' });

  async function openFriends(
    friends = [online, queue, playing, offline],
    authOverrides: Partial<AuthValue> = {},
    props: Partial<ProfileProps> = {}
  ) {
    const user = userEvent.setup();
    hoisted.fetchFriendsList.mockResolvedValue(friends);
    const auth = setAuth(makeAuth(authOverrides));
    const view = renderProfile(props);
    await openTab(user, 'Amigos');
    return { user, auth, ...view };
  }

  const presence = {
    on: { status: 'online' as const },
    qu: { status: 'queue' as const },
    pl: { status: 'playing' as const, roomCode: 'ROOM9' },
  };

  it('visitante ve o convite para entrar numa conta e nao busca amigos', async () => {
    const user = userEvent.setup();
    const auth = setAuth(makeGuestAuth());
    const { onClose } = renderProfile();
    await openTab(user, 'Amigos');
    expect(screen.getByText(/Entre em um perfil para adicionar amigos/)).toBeInTheDocument();
    expect(hoisted.fetchFriendsList).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Criar Conta' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(auth.openAuthModal).toHaveBeenCalledWith('signup');
  });

  it('carrega amigos do usuario e mostra aviso quando nao ha nenhum', async () => {
    await openFriends([]);
    await waitFor(() => expect(hoisted.fetchFriendsList).toHaveBeenCalledWith('u1'));
    expect(screen.getByText('Nenhum amigo ainda. Adicione pelo apelido.')).toBeInTheDocument();
  });

  it('sem usuario logado (estado inconsistente) nao busca amigos', async () => {
    await openFriends([], { isGuest: false, user: null });
    expect(hoisted.fetchFriendsList).not.toHaveBeenCalled();
  });

  it('mostra cor da presenca: online, fila, jogando e offline (padrao)', async () => {
    await openFriends([online, queue, playing, offline], { onlinePresence: presence });
    await screen.findByText('Amigo on');
    const rowOf = (id: string) => screen.getByText(`Amigo ${id}`).closest('li') as HTMLElement;
    const dotOf = (id: string) => rowOf(id).querySelector('[data-presence]');
    expect(dotOf('on')).toHaveClass('bg-candy-green');
    expect(dotOf('on')).toHaveAttribute('data-presence', 'online');
    expect(dotOf('qu')).toHaveClass('bg-candy-yellow');
    expect(dotOf('pl')).toHaveClass('bg-candy-pink');
    expect(dotOf('off')).toHaveClass('bg-grape-300');
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    // O estado tambem aparece em texto (nao depende so da cor).
    expect(rowOf('on')).toHaveTextContent('Online');
    expect(rowOf('qu')).toHaveTextContent('Na fila');
    expect(rowOf('pl')).toHaveTextContent('Jogando');
    expect(rowOf('off')).toHaveTextContent('Offline');
  });

  it('pedido recebido: aceitar e recusar chamam o servico e recarregam a lista', async () => {
    const incoming = makeFriend({ profileId: 'inc', status: 'pending_incoming' });
    const { user } = await openFriends([incoming]);
    await screen.findByText('Amigo inc');
    hoisted.fetchFriendsList.mockResolvedValueOnce([makeFriend({ profileId: 'inc' })]);

    await user.click(screen.getByRole('button', { name: 'Aceitar' }));
    expect(hoisted.respondToFriendRequest).toHaveBeenLastCalledWith('fs_inc', true);
    await waitFor(() => expect(hoisted.fetchFriendsList).toHaveBeenCalledTimes(2));
    // Depois de aceito (lista recarregada) nao ha mais botoes de resposta.
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Aceitar' })).not.toBeInTheDocument());

    hoisted.fetchFriendsList.mockResolvedValue([incoming]);
    await openTab(user, 'Resumo');
    await openTab(user, 'Amigos');
    await user.click(await screen.findByRole('button', { name: 'Recusar' }));
    expect(hoisted.respondToFriendRequest).toHaveBeenLastCalledWith('fs_inc', false);
  });

  it('pedido enviado mostra "Pendente" sem botoes de acao', async () => {
    const outgoing = makeFriend({ profileId: 'out', status: 'pending_outgoing' });
    await openFriends([outgoing], { onlinePresence: { out: { status: 'online', roomCode: 'R' } } }, {
      activeRoomCode: 'MYROOM',
      onJoinFriendRoom: vi.fn(),
    });
    expect(await screen.findByText('Pendente')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Convidar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Entrar' })).not.toBeInTheDocument();
  });

  it('Convidar: so para amigo aceito e online, quando ha sala ativa', async () => {
    const { user, auth } = await openFriends(
      [online, offline],
      { onlinePresence: presence },
      { activeRoomCode: 'MYROOM' }
    );
    await screen.findByText('Amigo on');
    const invites = screen.getAllByRole('button', { name: 'Convidar' });
    expect(invites).toHaveLength(1);
    await user.click(invites[0]);
    expect(auth.sendRoomInvite).toHaveBeenCalledWith('on', 'MYROOM', 'Room');
  });

  it('sem sala ativa nao mostra Convidar', async () => {
    await openFriends([online], { onlinePresence: presence }, { activeRoomCode: null });
    await screen.findByText('Amigo on');
    expect(screen.queryByRole('button', { name: 'Convidar' })).not.toBeInTheDocument();
  });

  it('Entrar: fecha o modal e entra na sala do amigo', async () => {
    const onJoinFriendRoom = vi.fn();
    const { user, onClose } = await openFriends([playing, online], { onlinePresence: presence }, { onJoinFriendRoom });
    await screen.findByText('Amigo pl');
    const joins = screen.getAllByRole('button', { name: 'Entrar' });
    // So o amigo com sala ativa mostra o botao.
    expect(joins).toHaveLength(1);
    await user.click(joins[0]);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onJoinFriendRoom).toHaveBeenCalledWith('ROOM9');
  });

  it('Entrar nao aparece sem callback onJoinFriendRoom', async () => {
    await openFriends([playing], { onlinePresence: presence });
    await screen.findByText('Amigo pl');
    expect(screen.queryByRole('button', { name: 'Entrar' })).not.toBeInTheDocument();
  });

  it('clicar no nome do amigo abre o perfil dele na aba Resumo', async () => {
    const friend = makeFriend({ profileId: 'other' });
    const { user } = await openFriends([friend]);
    await user.click(await screen.findByRole('button', { name: /Amigo other/ }));
    expect(await screen.findByText('Outro Jogador')).toBeInTheDocument();
    expect(hoisted.fetchPublicProfile).toHaveBeenCalledWith('other');
    expect(screen.getByRole('tab', { name: 'Resumo' })).toHaveAttribute('aria-selected', 'true');
  });

  it('adicionar amigo: envia o codigo, limpa o campo, avisa e recarrega a lista', async () => {
    const { user } = await openFriends([]);
    await screen.findByText('Nenhum amigo ainda. Adicione pelo apelido.');
    hoisted.fetchFriendsList.mockResolvedValue([makeFriend({ profileId: 'new', status: 'pending_outgoing' })]);

    const input = screen.getByPlaceholderText('@apelido');
    await user.type(input, 'TUNE-9999');
    await user.click(screen.getByRole('button', { name: '+ Adicionar' }));

    expect(hoisted.sendFriendRequest).toHaveBeenCalledWith('u1', 'TUNE-9999');
    expect(await screen.findByText('Pedido de amizade enviado!')).toBeInTheDocument();
    expect(input).toHaveValue('');
    expect(await screen.findByText('Amigo new')).toBeInTheDocument();
  });

  it('adicionar amigo com erro mostra "Jogador nao encontrado" e mantem o texto', async () => {
    hoisted.sendFriendRequest.mockRejectedValue(new Error('not found'));
    const { user } = await openFriends([]);
    const input = screen.getByPlaceholderText('@apelido');
    await user.type(input, '@ninguem');
    await user.click(screen.getByRole('button', { name: '+ Adicionar' }));
    expect(await screen.findByText('Jogador não encontrado.')).toBeInTheDocument();
    expect(input).toHaveValue('@ninguem');
  });

  it('adicionar amigo com campo vazio ou so espacos nao faz nada', async () => {
    const { user } = await openFriends([]);
    await user.click(screen.getByRole('button', { name: '+ Adicionar' }));
    await user.type(screen.getByPlaceholderText('@apelido'), '   ');
    await user.click(screen.getByRole('button', { name: '+ Adicionar' }));
    expect(hoisted.sendFriendRequest).not.toHaveBeenCalled();
  });

  it('se o usuario sair da conta, adicionar e responder viram no-op', async () => {
    const incoming = makeFriend({ profileId: 'inc', status: 'pending_incoming' });
    const { user, rerenderProfile } = await openFriends([incoming]);
    await screen.findByText('Amigo inc');
    await user.type(screen.getByPlaceholderText('@apelido'), 'bob');

    setAuth(makeAuth({ isGuest: false, user: null }));
    rerenderProfile();
    await user.click(screen.getByRole('button', { name: '+ Adicionar' }));
    await user.click(screen.getByRole('button', { name: 'Aceitar' }));

    expect(hoisted.sendFriendRequest).not.toHaveBeenCalled();
    expect(hoisted.respondToFriendRequest).not.toHaveBeenCalled();
  });
});

describe('Profile - aba Conquistas', () => {
  it('conta conquistas desbloqueadas (perfil + local, sem duplicar) e mostra icones/cadeados', async () => {
    const user = userEvent.setup();
    seedProgress({ achievements: ['combo5', 'first_game'] });
    setAuth(authWithProfile({ achievements: ['first_game'] }));
    renderProfile();
    await openTab(user, 'Conquistas');
    expect(screen.getByText(`Conquistas (2/${ACHIEVEMENTS.length})`)).toBeInTheDocument();
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(ACHIEVEMENTS.length);
    const first = items.find((el) => el.textContent?.includes('Primeiras Notas')) as HTMLElement;
    expect(first.textContent).toContain('🎵');
    expect(first.textContent).toContain('Termine seu primeiro jogo.');
    const locked = items.filter((el) => el.textContent?.includes('🔒'));
    expect(locked).toHaveLength(ACHIEVEMENTS.length - 2);
  });

  it('visitante usa apenas as conquistas locais', async () => {
    const user = userEvent.setup();
    seedProgress({ achievements: ['perfect'] });
    setAuth(makeGuestAuth());
    renderProfile();
    await openTab(user, 'Conquistas');
    expect(screen.getByText(`Conquistas (1/${ACHIEVEMENTS.length})`)).toBeInTheDocument();
  });

  it('perfil de outro jogador ignora as conquistas locais', async () => {
    const user = userEvent.setup();
    seedProgress({ achievements: ['perfect', 'first_game', 'survivor'] });
    setAuth(makeAuth());
    renderProfile({ inspectUserId: 'other' });
    await screen.findByText('Outro Jogador');
    await openTab(user, 'Conquistas');
    // O outro jogador so tem "combo5".
    expect(screen.getByText(`Conquistas (1/${ACHIEVEMENTS.length})`)).toBeInTheDocument();
  });
});

describe('Profile - perfil com ratings default (regressao de shape)', () => {
  it('createRating helper produz tier 0 e o card de colocacao aparece para todas as playlists', async () => {
    const user = userEvent.setup();
    setAuth(
      makeAuth({
        ratings: {
          duel_1v1: makeRating('duel_1v1'),
          doubles_2v2: makeRating('doubles_2v2'),
          arena_ffa: makeRating('arena_ffa'),
        },
      })
    );
    renderProfile();
    await openTab(user, 'Ranked');
    expect(screen.getAllByText('Colocação: 0/10 partidas')).toHaveLength(3);
  });
});
