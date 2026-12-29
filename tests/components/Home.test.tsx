import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Home, { OnlineLaunchRequest } from '../../src/components/Home';
import { LanguageProvider } from '../../src/context/LanguageContext';
import { VolumeProvider } from '../../src/context/VolumeContext';
import { translations } from '../../src/i18n/translations';
import type { GameSettings, Source } from '../../src/types/game';
import type { ActiveMatch } from '../../src/services/social';
import type { UserProfile } from '../../src/types/online';
import { makeSource, makeTaste, setAuth, type AuthValue } from '../helpers/g9-auth';
import { resetMusicMock } from '../helpers/s4-music';

const pt = translations.pt;
const PREFS_KEY = 'tuneapp.prefs.v2';

const sound = vi.hoisted(() => ({ playTransitionSound: vi.fn() }));

vi.mock('../../src/utils/sound', () => ({ playTransitionSound: sound.playTransitionSound }));

vi.mock('../../src/audio/audioEngine', () => ({ audioEngine: { setVolume: vi.fn() } }));

vi.mock('../../src/services/music', async () => (await import('../helpers/s4-music')).mockMusicModule());

const { listOpenRooms } = vi.hoisted(() => ({
  listOpenRooms: vi.fn(async () => [] as { id: string; code: string; hostName: string; mode: string; difficulty: string; questionsCount: number; maxPlayers: number; playerCount: number }[]),
}));
vi.mock('../../src/online/matchmaking', () => ({ listOpenRooms }));

vi.mock('../../src/context/AuthContext', async () => {
  const helper = await import('../helpers/g9-auth');
  return { useAuth: () => helper.authHolder.current };
});

// Filhos com suas proprias suites: substituidos por stubs minimos.
vi.mock('../../src/components/Profile', () => ({
  default: ({
    isOpen,
    inspectUserId,
    onClose,
    onJoinFriendRoom,
  }: {
    isOpen: boolean;
    inspectUserId?: string | null;
    onClose: () => void;
    onJoinFriendRoom?: (code: string) => void;
  }) => (
    <div data-testid="profile" data-open={String(isOpen)} data-inspect={inspectUserId ?? ''}>
      <button type="button" onClick={onClose}>
        profile-close
      </button>
      <button type="button" onClick={() => onJoinFriendRoom?.('ABCD')}>
        profile-join
      </button>
    </div>
  ),
}));

vi.mock('../../src/components/RulesModal', () => ({
  default: ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) => (
    <div data-testid="rules-modal" data-open={String(isOpen)}>
      <button type="button" onClick={onClose}>
        rules-close
      </button>
    </div>
  ),
}));

vi.mock('../../src/components/LanguageSelector', () => ({
  default: () => <div data-testid="language-selector" />,
}));

const social = vi.hoisted(() => ({
  findActiveMatch: vi.fn(async (): Promise<ActiveMatch | null> => null),
}));
vi.mock('../../src/services/social', () => social);

vi.mock('../../src/components/home/FriendsPanel', () => ({
  default: ({ onJoinRoom }: { onJoinRoom: (code: string) => void }) => (
    <button type="button" onClick={() => onJoinRoom('ROOM1')}>
      friend-join
    </button>
  ),
}));

const ROCK: Source = { id: 'rock', type: 'genre', name: 'Rock', emoji: '🤘' };

interface RenderOptions {
  auth?: Partial<AuthValue>;
  prefs?: unknown;
  rawPrefs?: string;
  isLoading?: boolean;
  inspectUserId?: string | null;
  onClearInspectUser?: () => void;
  onResumeMatch?: (match: ActiveMatch) => void;
}

function renderHome(options: RenderOptions = {}) {
  if (options.rawPrefs !== undefined) localStorage.setItem(PREFS_KEY, options.rawPrefs);
  else if (options.prefs !== undefined) {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ settingsV: 4, ...(options.prefs as object) }));
  }
  const auth = setAuth(options.auth);
  const onGameStart = vi.fn<(source: Source, settings: GameSettings) => Promise<void>>(async () => undefined);
  const onOnlineStart = vi.fn<(request: OnlineLaunchRequest) => Promise<void>>(async () => undefined);
  const onResumeMatch = options.onResumeMatch ?? vi.fn();
  const user = userEvent.setup();
  render(
    <LanguageProvider>
      <VolumeProvider>
        <Home
          onGameStart={onGameStart}
          onOnlineStart={onOnlineStart}
          isLoading={options.isLoading ?? false}
          inspectUserId={options.inspectUserId}
          onClearInspectUser={options.onClearInspectUser}
          onResumeMatch={onResumeMatch}
        />
      </VolumeProvider>
    </LanguageProvider>
  );
  return { user, auth, onGameStart, onOnlineStart, onResumeMatch };
}

type User = ReturnType<typeof userEvent.setup>;

const rx = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const storedPrefs = () => JSON.parse(localStorage.getItem(PREFS_KEY) as string) as Record<string, unknown>;
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const exact = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);

const goSolo = (user: User) => user.click(button(rx(pt.homePlaySolo)));
const goOnline = (user: User) => user.click(button(rx(pt.homePlayOnline)));
const goRanked = async (user: User) => {
  await goOnline(user);
  await user.click(button(rx(pt.onlineTabRanked)));
};
async function expandMode(user: User) {
  const toggle = screen.queryByRole('button', { name: new RegExp(`^${pt.stepMode}:`) });
  if (toggle?.getAttribute('aria-expanded') === 'false') await user.click(toggle);
}
async function openMusic(user: User) {
  const clear = screen.queryByRole('button', { name: pt.homeClearSource });
  if (clear) await user.click(clear);
}
async function pickDecade(user: User) {
  await openMusic(user);
  await user.click(button(rx(pt.tabSuggestions)));
  await user.click(button(/^Rock/));
}
async function selectAllSoloSettings(
  user: User,
  opts: { difficulty?: string; count?: string; choices?: string; marathon?: string } = {}
) {
  await user.click(screen.getByRole('radio', { name: opts.difficulty ?? pt.diff_easy }));
  if (opts.marathon) {
    await user.click(within(screen.getByRole('radiogroup', { name: pt.marathonTime })).getByRole('radio', { name: opts.marathon }));
  } else {
    await user.click(within(screen.getByRole('radiogroup', { name: pt.questionsCount })).getByRole('radio', { name: opts.count ?? '10' }));
  }
  await user.click(within(screen.getByRole('radiogroup', { name: pt.settingChoices })).getByRole('radio', { name: opts.choices ?? '4' }));
}
async function selectMode(user: User, label: string = pt.mode_classic) {
  await user.click(button(exact(label)));
}
async function play(user: User) {
  await user.click(screen.getByTestId('solo-play'));
}

beforeEach(() => {
  localStorage.setItem('language', 'pt');
  resetMusicMock();
  listOpenRooms.mockReset();
  listOpenRooms.mockResolvedValue([]);
  social.findActiveMatch.mockReset();
  social.findActiveMatch.mockResolvedValue(null);
});

describe('Home', () => {
  describe('preferencias persistidas', () => {
    it('preferencia online abre direto na arena online', async () => {
      renderHome({ prefs: { arena: 'online' } });
      expect(screen.getByRole('heading', { level: 2, name: pt.arenaOnline })).toBeInTheDocument();
      expect(await screen.findByText(pt.openRoomsEmpty)).toBeInTheDocument();
    });

    it('usa os padroes (solo, classico, facil, 10 questoes, 4 alternativas, refrao, regiao do usuario) e persiste no storage', () => {
      renderHome({ auth: { region: 'EU' } });
      expect(storedPrefs()).toEqual({
        arena: 'local',
        onlineQueue: 'duel_1v1',
        onlineTab: 'casual',
        casualMaxPlayers: 4,
        rankedMode: 'classic',
        rankedPlaylist: 'duel_1v1',
        regions: ['EU'],
        mode: 'classic',
        difficulty: 'easy',
        questionsCount: 10,
        marathonSeconds: 90,
        multiplayer: 'solo',
        names: ['', ''],
        powerUps: false,
        hideCover: false,
        choices: 4,
        snippetStart: 'chorus',
        settingsV: 4,
      });
    });

    it('restaura as preferencias salvas no storage (tela inicia sem selecao ate o jogador escolher)', async () => {
      const { user } = renderHome({
        prefs: { mode: 'artist', difficulty: 'hard', questionsCount: 15, multiplayer: 'duel', names: ['Ana', 'Beto'] },
      });
      await goSolo(user);
      expect(screen.getByTestId('solo-play')).toBeDisabled();
      expect(screen.getByRole('radio', { name: pt.diff_hard })).toHaveAttribute('aria-checked', 'false');
      expect(screen.getByRole('radio', { name: '15' })).toHaveAttribute('aria-checked', 'false');
      expect(storedPrefs()).toMatchObject({ mode: 'artist', difficulty: 'hard', questionsCount: 15, multiplayer: 'solo' });
    });

    it('na maratona da para escolher 60, 90, 120 ou 180 segundos', async () => {
      const { user, onGameStart } = renderHome();
      await expandMode(user);
      await user.click(button(rx(pt.mode_marathon)));
      await pickDecade(user);
      expect(screen.getByRole('radio', { name: '90s' })).toHaveAttribute('aria-checked', 'false');
      expect(screen.getByRole('radio', { name: '60s' })).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: '120s' })).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: '180s' })).toBeInTheDocument();
      expect(screen.queryByRole('radio', { name: '10' })).toBeNull();
      await selectAllSoloSettings(user, { marathon: '60s' });
      expect(storedPrefs()).toMatchObject({ mode: 'marathon', marathonSeconds: 60 });
      await play(user);
      expect(onGameStart.mock.calls[0][1]).toMatchObject({ mode: 'marathon', marathonMs: 60_000 });
    });

    it('as pilulas novas valem so quando mudam: padrao nao envia nada, escolhidas vao para a partida', async () => {
      const { user, onGameStart } = renderHome();
      await goSolo(user);
      await selectMode(user);
      await pickDecade(user);
      await selectAllSoloSettings(user);
      await play(user);
      for (const key of ['powerUps', 'hideCover', 'choices']) {
        expect(onGameStart.mock.calls[0][1]).not.toHaveProperty(key);
      }
      expect(onGameStart.mock.calls[0][1]).toMatchObject({ snippetStart: 'chorus' });

      await goSolo(user);
      await pickDecade(user);
      const group = (name: string) => within(screen.getByRole('radiogroup', { name }));
      expect(screen.queryByRole('radiogroup', { name: pt.powerUps })).toBeNull();
      expect(screen.queryByRole('radiogroup', { name: pt.settingSnippetStart })).toBeNull();
      expect(screen.queryByRole('switch', { name: pt.settingCover })).toBeNull();
      await user.click(screen.getByRole('switch', { name: pt.powerUps }));
      await user.click(group(pt.settingChoices).getByRole('radio', { name: '5' }));
      expect(storedPrefs()).toMatchObject({
        powerUps: true,
        choices: 5,
      });
      await play(user);
      expect(onGameStart.mock.calls[1][1]).toMatchObject({
        powerUps: true,
        choices: 5,
        snippetStart: 'chorus',
      });
      expect(onGameStart.mock.calls[1][1]).not.toHaveProperty('hideCover');
      expect(onGameStart.mock.calls[1][1]).not.toHaveProperty('allowSkip');
      expect(onGameStart.mock.calls[1][1]).not.toHaveProperty('order');
    });

    it('a partida sempre envia o refrao, mesmo com trecho antigo salvo', async () => {
      const { user, onGameStart } = renderHome({ prefs: { snippetStart: 'start' } });
      await selectMode(user);
      await pickDecade(user);
      await selectAllSoloSettings(user);
      await play(user);
      expect(onGameStart.mock.calls[0][1]).toMatchObject({ snippetStart: 'chorus' });
    });

    it('todas as pilulas de um grupo tem o mesmo tamanho em botoes triplos segmentados', async () => {
      const { user } = renderHome();
      await goSolo(user);
      await pickDecade(user);
      const pills = screen.getAllByRole('radio');
      expect(pills).toHaveLength(9);
      const shape = (pill: HTMLElement) =>
        ['flex', 'min-h-10', 'min-w-0', 'text-xs', 'font-black'].every((token) => pill.className.split(/\s+/).includes(token));
      expect(pills.every(shape)).toBe(true);
    });

    it('persiste alteracoes feitas nos ajustes', async () => {
      const { user } = renderHome();
      await goSolo(user);
      await pickDecade(user);
      await user.click(screen.getByRole('radio', { name: pt.diff_hard }));
      await user.click(within(screen.getByRole('radiogroup', { name: pt.questionsCount })).getByRole('radio', { name: '5' }));
      await expandMode(user);
      await user.click(button(rx(pt.mode_snippets)));
      expect(storedPrefs()).toMatchObject({ difficulty: 'hard', questionsCount: 5, mode: 'snippets' });
    });
  });

  describe('menu inicial', () => {
    it('o lapis do visitante grava o apelido', async () => {
      const { user, auth } = renderHome({ auth: { isGuest: true, isAuthenticated: false } });
      await user.click(button(rx(pt.homePencil)));
      const name = screen.getByRole('textbox', { name: pt.displayNamePlaceholder });
      await user.clear(name);
      await user.type(name, 'Lia');
      await user.tab();
      expect(auth.updateProfile).toHaveBeenCalledWith({ displayName: 'Lia' });
    });

    it('mostra titulo, nome do jogador, nivel e os botoes principais', () => {
      renderHome({ auth: { displayName: 'Thiago', avatarUrl: '🦊' } });
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(pt.title);
      expect(screen.getByText('Thiago')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: pt.profile })).toHaveTextContent('👤');
      expect(button(rx(pt.homePlaySolo))).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: rx(pt.homePlayVersus) })).toBeNull();
      expect(button(rx(pt.homePlayOnline))).toBeInTheDocument();
      expect(screen.getByTestId('language-selector')).toBeInTheDocument();
    });

    it('calcula o nivel a partir da pontuacao local quando nao ha perfil', () => {
      localStorage.setItem('tuneapp.progress.v1', JSON.stringify({ totalScore: 4500 }));
      renderHome();
      expect(screen.getByText('Nv. 3')).toBeInTheDocument();
    });

    it('nivel 1 quando nao ha progresso', () => {
      renderHome();
      expect(screen.getByText('Nv. 1')).toBeInTheDocument();
    });

    it('usa o nivel do perfil na nuvem quando existe', () => {
      renderHome({ auth: { profile: { level: 7 } as UserProfile } });
      expect(screen.getByText('Nv. 7')).toBeInTheDocument();
    });

    it('recalcula o nivel ao fechar o perfil, nao enquanto aberto', async () => {
      const { user } = renderHome();
      expect(screen.getByText('Nv. 1')).toBeInTheDocument();
      await user.click(button(exact(pt.profile)));
      expect(screen.getByTestId('profile')).toHaveAttribute('data-open', 'true');
      localStorage.setItem('tuneapp.progress.v1', JSON.stringify({ totalScore: 2000 }));
      expect(screen.getByText('Nv. 1')).toBeInTheDocument();
      await user.click(screen.getByText('profile-close'));
      expect(screen.getByTestId('profile')).toHaveAttribute('data-open', 'false');
      expect(screen.getByText('Nv. 2')).toBeInTheDocument();
    });

    it('estatisticas abrem na area do jogo e o historico fica dentro delas', async () => {
      const { user } = renderHome();
      expect(screen.queryByRole('button', { name: exact(pt.homeHistory) })).toBeNull();
      await user.click(button(rx(pt.homeStats)));
      expect(screen.getByRole('heading', { level: 1, name: pt.statTitle })).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1, name: pt.title })).toBeInTheDocument();
      await user.click(button(exact(pt.homeHistory)));
      expect(screen.getByRole('heading', { level: 1, name: pt.histTitle })).toBeInTheDocument();
      await user.click(button(exact(pt.back)));
      expect(screen.getByRole('heading', { level: 1, name: pt.statTitle })).toBeInTheDocument();
      await user.click(button(exact(pt.back)));
      expect(screen.queryByRole('heading', { name: pt.statTitle })).not.toBeInTheDocument();
    });

    it('abre e fecha o modal de regras, sem controle de volume', async () => {
      const { user } = renderHome();
      expect(screen.queryByRole('slider', { name: pt.volume })).not.toBeInTheDocument();

      expect(screen.getByTestId('rules-modal')).toHaveAttribute('data-open', 'false');
      await user.click(button(pt.settingsTitle));
      await user.click(button(pt.rules));
      expect(screen.getByTestId('rules-modal')).toHaveAttribute('data-open', 'true');
      await user.click(screen.getByText('rules-close'));
      expect(screen.getByTestId('rules-modal')).toHaveAttribute('data-open', 'false');
    });

    it('visitante abre o login pelo icone', async () => {
      const { user, auth } = renderHome({ auth: { isGuest: true, isAuthenticated: false } });
      await user.click(button(pt.profile));
      expect(auth.openAuthModal).toHaveBeenCalledWith('signup');
      expect(auth.signInSocial).not.toHaveBeenCalled();
    });

    it('usuario autenticado nao ve o link de entrar', () => {
      renderHome();
      expect(screen.queryByRole('button', { name: pt.authSignInTab })).toBeNull();
    });
  });

  describe('perfil', () => {
    it('abre o perfil pelo cartao e fecha chamando onClearInspectUser', async () => {
      const onClearInspectUser = vi.fn();
      const { user } = renderHome({ onClearInspectUser });
      expect(screen.getByTestId('profile')).toHaveAttribute('data-open', 'false');
      await user.click(button(exact(pt.profile)));
      expect(screen.getByTestId('profile')).toHaveAttribute('data-open', 'true');
      await user.click(screen.getByText('profile-close'));
      expect(screen.getByTestId('profile')).toHaveAttribute('data-open', 'false');
      expect(onClearInspectUser).toHaveBeenCalledTimes(1);
    });

    it('o atalho Perfil tambem abre e fecha sem erro sem onClearInspectUser', async () => {
      const { user } = renderHome();
      await user.click(button(exact(pt.profile)));
      expect(screen.getByTestId('profile')).toHaveAttribute('data-open', 'true');
      await user.click(screen.getByText('profile-close'));
      expect(screen.getByTestId('profile')).toHaveAttribute('data-open', 'false');
    });

    it('abre o perfil automaticamente ao receber inspectUserId e repassa o id', () => {
      renderHome({ inspectUserId: 'user-42' });
      expect(screen.getByTestId('profile')).toHaveAttribute('data-open', 'true');
      expect(screen.getByTestId('profile')).toHaveAttribute('data-inspect', 'user-42');
    });

    it('nao abre o perfil automaticamente sem inspectUserId', () => {
      renderHome({ inspectUserId: null });
      expect(screen.getByTestId('profile')).toHaveAttribute('data-open', 'false');
      expect(screen.getByTestId('profile')).toHaveAttribute('data-inspect', '');
    });
  });

  describe('navegacao entre etapas', () => {
    it('solo mostra JOGAR desabilitado ate escolher tudo e toca o som', async () => {
      const { user } = renderHome();
      await goSolo(user);
      expect(screen.queryByTestId('quick-play')).toBeNull();
      expect(screen.getByTestId('solo-play')).toBeDisabled();
      expect(sound.playTransitionSound).toHaveBeenCalledWith(100, false);
      expect(storedPrefs()).toMatchObject({ arena: 'local', multiplayer: 'solo' });
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(pt.title);
    });

    it('ignora o volume salvo e toca a transicao no ganho do sistema', async () => {
      localStorage.setItem('volume', '35');
      localStorage.setItem('isMuted', 'true');
      const { user } = renderHome();
      await goSolo(user);
      expect(sound.playTransitionSound).toHaveBeenCalledWith(100, false);
      expect(localStorage.getItem('volume')).toBe('35');
    });

    it('online mostra a sala na propria tela, persiste a arena e a aba solo volta ao individual', async () => {
      const { user } = renderHome();
      await goOnline(user);
      expect(screen.getByRole('heading', { level: 2, name: pt.arenaOnline })).toBeInTheDocument();
      expect(storedPrefs().arena).toBe('online');
      await goSolo(user);
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(pt.title);
      expect(screen.getByTestId('solo-home')).toBeInTheDocument();
      expect(sound.playTransitionSound).toHaveBeenCalledTimes(2);
    });
  });

  describe('sem duelo no mesmo aparelho', () => {
    it('uma preferencia salva de duelo volta para o solo e mantem o modo', () => {
      renderHome({ prefs: { mode: 'snippets', multiplayer: 'duel', names: ['Ana', 'Beto'] } });
      expect(storedPrefs()).toMatchObject({ mode: 'snippets', multiplayer: 'solo' });
      expect(screen.queryByRole('button', { name: rx(pt.homePlayVersus) })).toBeNull();
      expect(screen.queryByLabelText(pt.player1)).toBeNull();
    });
  });

  describe('partida local', () => {
    it('solo: JOGAR! fica desabilitado ate selecionar modo, fonte e ajustes', async () => {
      const { user, onGameStart } = renderHome();
      await goSolo(user);
      expect(screen.getByTestId('solo-play')).toBeDisabled();
      await selectMode(user, pt.mode_artist);
      await user.click(button(rx(pt.tabRandom)));
      await user.click(button(exact(pt.surprise)));
      await selectAllSoloSettings(user, { difficulty: pt.diff_hard, count: '5', choices: '4' });
      expect(screen.getByTestId('solo-play')).toBeEnabled();
      await play(user);
      expect(onGameStart).toHaveBeenCalledTimes(1);
      expect(onGameStart).toHaveBeenCalledWith(
        { id: 'random', type: 'random', name: pt.surprise, emoji: '🎲' },
        {
          mode: 'artist',
          difficulty: 'hard',
          questionsCount: 5,
          marathonMs: 90_000,
          multiplayer: 'solo',
          playerNames: ['Me'],
          snippetStart: 'chorus',
        }
      );
    });

    it('escolher modo, fonte e ajustes mostra o nome inline no titulo Tipo de musica', async () => {
      const { user, onGameStart } = renderHome();
      await goSolo(user);
      await selectMode(user, pt.mode_year);
      await pickDecade(user);
      expect(screen.getByRole('heading', { level: 2, name: `${pt.musicType}: Rock` })).toBeInTheDocument();
      expect(screen.queryByTestId('selected-source')).toBeNull();
      await selectAllSoloSettings(user);
      await play(user);
      expect(onGameStart).toHaveBeenCalledWith(ROCK, expect.objectContaining({ mode: 'year', difficulty: 'easy', questionsCount: 10, snippetStart: 'chorus' }));
    });

    it('a home solo mostra o modo, a fonte e os ajustes na mesma tela sem selecao inicial', () => {
      renderHome();
      expect(screen.getByTestId('solo-home')).toBeInTheDocument();
      expect(screen.queryByTestId('quick-play')).toBeNull();
      expect(screen.getByRole('heading', { level: 2, name: pt.stepMode })).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 2, name: pt.musicType })).toBeInTheDocument();
      expect(screen.queryByTestId('selected-source')).toBeNull();
      expect(screen.getByRole('heading', { level: 2, name: pt.stepSettings })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: rx(pt.homeCustomize) })).toBeNull();
      expect(screen.getByTestId('solo-play')).toBeDisabled();
    });

    it('estatisticas e a aba online saem da home solo', async () => {
      const { user } = renderHome();
      await user.click(button(rx(pt.homeStats)));
      expect(screen.getByRole('heading', { level: 1, name: pt.statTitle })).toBeInTheDocument();
      await user.click(button(exact(pt.back)));
      await user.click(button(rx(pt.homePlayOnline)));
      expect(screen.getByRole('heading', { level: 2, name: pt.arenaOnline })).toBeInTheDocument();
    });

    it('continuar partida no solo e no online chama onResumeMatch', async () => {
      const live: ActiveMatch = { id: 'm1', status: 'playing', code: 'ABCD', playlist: 'casual', region: 'SA', mode: 'classic' };
      social.findActiveMatch.mockResolvedValue(live);
      const first = renderHome();
      await first.user.click(await screen.findByRole('button', { name: new RegExp(pt.socialResume) }));
      expect(first.onResumeMatch).toHaveBeenCalledWith(live);
      cleanup();
      const second = renderHome();
      await goOnline(second.user);
      await second.user.click(await screen.findByRole('button', { name: new RegExp(pt.socialResume) }));
      expect(second.onResumeMatch).toHaveBeenCalledWith(live);
    });

    it('ajustes, perfil e a aba solo continuam no menu da home', async () => {
      const { user } = renderHome();
      await user.click(button(pt.settingsTitle));
      expect(screen.getByRole('button', { name: pt.rules })).toBeInTheDocument();
      await user.click(button(pt.settingsProfile));
      expect(screen.getByTestId('profile')).toHaveAttribute('data-open', 'true');
      await user.click(screen.getByText('profile-close'));
      await user.click(button(exact(pt.profile)));
      expect(screen.getByTestId('profile')).toHaveAttribute('data-open', 'true');
      await user.click(screen.getByText('profile-close'));
      await user.click(button(rx(pt.homePlaySolo)));
      expect(screen.getByTestId('solo-home')).toBeInTheDocument();
    });

    it('a maratona mostra o relogio ao lado do titulo do tempo depois de selecionado', async () => {
      const { user } = renderHome({ prefs: { mode: 'marathon', marathonSeconds: 120 } });
      expect(screen.getByRole('heading', { level: 2, name: pt.stepSettings })).toBeInTheDocument();
      await user.click(screen.getByRole('radio', { name: '120s' }));
      expect(screen.getByRole('heading', { level: 2, name: pt.stepSettings })).toBeInTheDocument();
      expect(screen.getByText((_, el) => el?.textContent === `${pt.marathonTime}: 120s`)).toBeInTheDocument();
    });

    it('solo sem nome de exibicao usa "Voce"', async () => {
      const { user, onGameStart } = renderHome({ auth: { displayName: '' } });
      await goSolo(user);
      await selectMode(user);
      await pickDecade(user);
      await selectAllSoloSettings(user);
      await play(user);
      expect(onGameStart.mock.calls[0][1].playerNames).toEqual([pt.you]);
    });

    it('uma preferencia antiga de duelo inicia a partida como solo', async () => {
      const { user, onGameStart } = renderHome({ prefs: { names: ['  Ana  ', ' Beto '], multiplayer: 'duel' } });
      await goSolo(user);
      await selectMode(user);
      await pickDecade(user);
      await selectAllSoloSettings(user);
      await play(user);
      expect(onGameStart.mock.calls[0][1]).toMatchObject({ multiplayer: 'solo', playerNames: ['Me'] });
    });

    it('Aleatorio: "Surpreenda-me" marca a fonte e o ultimo passo inicia', async () => {
      const { user, onGameStart } = renderHome();
      await goSolo(user);
      await selectMode(user);
      await openMusic(user);
      await user.click(button(rx(pt.tabRandom)));
      await user.click(button(exact(pt.surprise)));
      await selectAllSoloSettings(user);
      expect(onGameStart).not.toHaveBeenCalled();
      await play(user);
      expect(onGameStart).toHaveBeenCalledWith(
        { id: 'random', type: 'random', name: pt.surprise, emoji: '🎲' },
        expect.objectContaining({ multiplayer: 'solo' })
      );
    });

    it('Meu DNA: o mix inicia com a fonte "dna" e a dica abre o perfil quando nao ha favoritos', async () => {
      const taste = makeTaste({ favoriteArtists: [makeSource({ id: '5', name: 'Fav' })] });
      const first = renderHome({ auth: { taste } });
      await goSolo(first.user);
      await selectMode(first.user);
      await openMusic(first.user);
      await first.user.click(button(rx(pt.tabMusicDna)));
      const mix = screen
        .getAllByRole('button', { name: rx(pt.pickDnaMix) })
        .find((node) => !node.getAttribute('aria-label')?.startsWith(pt.sourceDetails));
      await first.user.click(mix!);
      await selectAllSoloSettings(first.user);
      await play(first.user);
      expect(first.onGameStart.mock.calls[0][0]).toEqual({ id: 'mix', type: 'dna', name: pt.pickDnaMix, emoji: '💜' });
    });

    it('Meu DNA sem favoritos: o botao abre o perfil', async () => {
      const { user } = renderHome();
      await goSolo(user);
      await openMusic(user);
      await user.click(button(rx(pt.tabMusicDna)));
      await user.click(button(pt.customizeMusicDnaBtn));
      expect(screen.getByTestId('profile')).toHaveAttribute('data-open', 'true');
    });

    it('enquanto carrega, JOGAR! fica desabilitado', async () => {
      const { user, onGameStart } = renderHome({ isLoading: true });
      await goSolo(user);
      const spinnerButton = screen.getAllByRole('button').find((b) => b.textContent?.includes('🎵')) as HTMLElement;
      expect(spinnerButton).toBeDisabled();
      await user.click(spinnerButton);
      expect(onGameStart).not.toHaveBeenCalled();
    });
  });

  describe('online', () => {
    it('fila ranqueada: 1v1 no modo escolhido, sempre 10 questoes', async () => {
      const { user, onOnlineStart } = renderHome({ prefs: { difficulty: 'hard', mode: 'artist', questionsCount: 15 } });
      await goRanked(user);
      await user.click(button(rx(pt.mode_year)));
      await user.click(button(rx(pt.searchRegionalBtn)));
      expect(onOnlineStart).toHaveBeenCalledTimes(1);
      expect(onOnlineStart).toHaveBeenCalledWith({
        kind: 'queue',
        playlist: 'duel_1v1',
        regions: ['SA'],
        mode: 'year',
        difficulty: 'medium',
        questionsCount: 10,
        preferredSource: null,
      });
      expect(storedPrefs().rankedMode).toBe('year');
    });

    it('visitante: ranked bloqueado abre o cadastro e nao inicia', async () => {
      const { user, auth, onOnlineStart } = renderHome({ auth: { isGuest: true, isAuthenticated: false } });
      await goRanked(user);
      await user.click(button(rx(pt.unlockRankedBtn)));
      expect(auth.openAuthModal).toHaveBeenCalledWith('signup', pt.rankedLockedGuestTitle);
      expect(onOnlineStart).not.toHaveBeenCalled();
    });

    it('visitante no casual ve salas e criar, sem o bloqueio do ranqueado', async () => {
      const { user, onOnlineStart, auth } = renderHome({ auth: { isGuest: true, isAuthenticated: false } });
      await goOnline(user);
      await user.click(button(rx(pt.onlineTabCasual)));
      expect(screen.queryByText(pt.rankedLockedGuestTitle)).toBeNull();
      expect(button(pt.homeCreateRoom)).toBeInTheDocument();
      expect(onOnlineStart).not.toHaveBeenCalled();
      expect(auth.openAuthModal).not.toHaveBeenCalled();
    });

    it('sem Supabase configurado abre o cadastro com a dica e nao inicia', async () => {
      const { user, auth, onOnlineStart } = renderHome({ auth: { isConfigured: false } });
      await goRanked(user);
      await user.click(button(rx(pt.searchRegionalBtn)));
      expect(auth.openAuthModal).toHaveBeenCalledWith('signup', pt.supabaseMissingHint);
      expect(onOnlineStart).not.toHaveBeenCalled();
    });

    it('sem Supabase configurado a sala privada tambem abre o cadastro com a dica', async () => {
      const { user, auth, onOnlineStart } = renderHome({ auth: { isConfigured: false }, prefs: { onlineQueue: 'private' } });
      await goOnline(user);
      await user.click(button(rx(pt.onlineTabFriends)));
      await user.click(button(pt.homeCreateRoom));
      expect(auth.openAuthModal).toHaveBeenCalledWith('signup', pt.supabaseMissingHint);
      expect(onOnlineStart).not.toHaveBeenCalled();
    });

    it('criar sala ranqueada manda o payload ranqueado', async () => {
      const { user, onOnlineStart } = renderHome({ prefs: { rankedMode: 'artist', rankedPlaylist: 'duel_1v1' } });
      await goRanked(user);
      await user.click(button(pt.rankedCreateRoomBtn));
      expect(onOnlineStart).toHaveBeenCalledWith({
        kind: 'create_room',
        playlist: 'duel_1v1',
        ranked: true,
        regions: ['SA'],
        roomCode: '',
        mode: 'artist',
        difficulty: 'medium',
        questionsCount: 10,
        preferredSource: null,
        maxPlayers: undefined,
      });
    });

    it('sala ranqueada na maratona e na arena usa 24 questoes e o teto de jogadores', async () => {
      const { user, onOnlineStart } = renderHome({
        prefs: { rankedMode: 'marathon', rankedPlaylist: 'arena_ffa', casualMaxPlayers: 6 },
      });
      await goRanked(user);
      await user.click(button(pt.rankedCreateRoomBtn));
      expect(onOnlineStart).toHaveBeenCalledWith(
        expect.objectContaining({ ranked: true, playlist: 'arena_ffa', mode: 'marathon', questionsCount: 24, maxPlayers: 6 })
      );
    });

    it('fila ranqueada na maratona manda 24 questoes', async () => {
      const { user, onOnlineStart } = renderHome({ prefs: { rankedMode: 'marathon' } });
      await goRanked(user);
      await user.click(button(rx(pt.searchRegionalBtn)));
      expect(onOnlineStart).toHaveBeenCalledWith(expect.objectContaining({ kind: 'queue', questionsCount: 24 }));
    });

    it('visitante: criar sala ranqueada abre o cadastro e nao inicia', async () => {
      const { user, auth, onOnlineStart } = renderHome({ auth: { isGuest: true, isAuthenticated: false } });
      await goRanked(user);
      await user.click(button(new RegExp(pt.rankedCreateRoomBtn)));
      expect(auth.openAuthModal).toHaveBeenCalledWith('signup', pt.rankedLockedGuestTitle);
      expect(onOnlineStart).not.toHaveBeenCalled();
    });

    it('sem Supabase, criar sala ranqueada abre o cadastro com a dica', async () => {
      const { user, auth, onOnlineStart } = renderHome({ auth: { isConfigured: false } });
      await goRanked(user);
      await user.click(button(pt.rankedCreateRoomBtn));
      expect(auth.openAuthModal).toHaveBeenCalledWith('signup', pt.supabaseMissingHint);
      expect(onOnlineStart).not.toHaveBeenCalled();
    });

    it('entrar numa sala ranqueada pelo codigo nao muda a aba', async () => {
      const { user, onOnlineStart } = renderHome({ prefs: { onlineTab: 'ranked', mode: 'artist' } });
      await goOnline(user);
      await user.click(button(rx(pt.onlineTabRanked)));
      await user.type(screen.getByPlaceholderText(pt.enterCodePlaceholder), 'ab1c');
      await user.click(button(pt.joinRoomBtn));
      expect(onOnlineStart).toHaveBeenCalledWith(
        expect.objectContaining({ kind: 'join_room', playlist: 'private', roomCode: 'AB1C', mode: 'artist' })
      );
      expect(storedPrefs().onlineTab).toBe('ranked');
    });

    it('sem Supabase, entrar com codigo abre o cadastro com a dica', async () => {
      const { user, auth, onOnlineStart } = renderHome({ auth: { isConfigured: false } });
      await goOnline(user);
      await user.click(button(rx(pt.onlineTabFriends)));
      await user.type(screen.getByPlaceholderText(pt.enterCodePlaceholder), 'AB1C');
      await user.click(button(pt.joinRoomBtn));
      expect(auth.openAuthModal).toHaveBeenCalledWith('signup', pt.supabaseMissingHint);
      expect(onOnlineStart).not.toHaveBeenCalled();
    });

    it('entrar numa sala aberta manda o join casual', async () => {
      listOpenRooms.mockResolvedValue([
        { id: 'room-1', code: 'ZZ99', hostName: 'Pivatto', mode: 'classic', difficulty: 'easy', questionsCount: 10, maxPlayers: 4, playerCount: 1 },
      ]);
      const { user, onOnlineStart } = renderHome();
      await goOnline(user);
      await user.click(await screen.findByRole('button', { name: /Pivatto/ }));
      expect(onOnlineStart).toHaveBeenCalledWith({
        kind: 'join_room',
        playlist: 'casual',
        regions: ['SA'],
        roomCode: 'ZZ99',
        mode: 'classic',
        difficulty: 'medium',
        questionsCount: 10,
        preferredSource: null,
      });
    });

    it('sem Supabase, entrar numa sala aberta abre o cadastro com a dica', async () => {
      listOpenRooms.mockResolvedValue([
        { id: 'room-1', code: 'ZZ99', hostName: 'Pivatto', mode: 'classic', difficulty: 'easy', questionsCount: 10, maxPlayers: 4, playerCount: 1 },
      ]);
      const { user, auth, onOnlineStart } = renderHome({ auth: { isConfigured: false } });
      await goOnline(user);
      await user.click(await screen.findByRole('button', { name: /Pivatto/ }));
      expect(auth.openAuthModal).toHaveBeenCalledWith('signup', pt.supabaseMissingHint);
      expect(onOnlineStart).not.toHaveBeenCalled();
    });

    it('a busca segue sem seletor de regiao e manda a regiao salva', async () => {
      const { user, onOnlineStart } = renderHome();
      await goRanked(user);
      expect(screen.queryByRole('button', { name: new RegExp(pt.homeRegionLabel) })).toBeNull();
      await user.click(button(rx(pt.searchRegionalBtn)));
      expect(onOnlineStart).toHaveBeenCalledWith(expect.objectContaining({ regions: ['SA'] }));
    });

    it('enquanto carrega o botao de buscar fica desabilitado', async () => {
      const { user, onOnlineStart } = renderHome({ isLoading: true });
      await goRanked(user);
      const spinnerButton = screen.getAllByRole('button').find((b) => b.textContent === '🎵') as HTMLElement;
      expect(spinnerButton).toBeDisabled();
      await user.click(spinnerButton);
      expect(onOnlineStart).not.toHaveBeenCalled();
    });

    describe('sala privada', () => {
      const openFriends = async (user: User) => {
        await goOnline(user);
        await user.click(button(rx(pt.onlineTabFriends)));
      };
      it('os ajustes salvos entram no payload de criar sala', async () => {
        const { user, onOnlineStart } = renderHome({
          prefs: { mode: 'artist', difficulty: 'easy', questionsCount: 5 },
        });
        await openFriends(user);
        await user.click(button(pt.homeCreateRoom));
        expect(onOnlineStart).toHaveBeenCalledWith(
          expect.objectContaining({
            kind: 'create_room',
            mode: 'artist',
            difficulty: 'easy',
            questionsCount: 5,
            preferredSource: { id: 'random', type: 'random', name: pt.surprise, emoji: '🎲' },
          })
        );
      });

      it('criar sala vai direto ao lobby com a fonte atual', async () => {
        const { user, onOnlineStart } = renderHome();
        await openFriends(user);
        expect(screen.queryByRole('button', { name: rx(pt.tabGenres) })).toBeNull();
        await user.click(button(pt.homeCreateRoom));
        expect(onOnlineStart).toHaveBeenCalledWith({
          kind: 'create_room',
          playlist: 'private',
          regions: ['SA'],
          roomCode: '',
          mode: 'classic',
          difficulty: 'easy',
          questionsCount: 10,
          preferredSource: { id: 'random', type: 'random', name: pt.surprise, emoji: '🎲' },
          listed: false,
          maxPlayers: 4,
          settings: {},
        });
      });

      it('entrar com codigo: converte para maiusculas, exige 4+ caracteres e remove espacos', async () => {
        const { user, onOnlineStart } = renderHome();
        await openFriends(user);
        const input = screen.getByPlaceholderText(pt.enterCodePlaceholder);
        await user.type(input, '  ab1');
        expect(input).toHaveValue('  AB1');
        expect(button(pt.joinRoomBtn)).toBeDisabled();
        await user.type(input, 'c ');
        expect(button(pt.joinRoomBtn)).toBeEnabled();
        await user.click(button(pt.joinRoomBtn));
        expect(onOnlineStart).toHaveBeenCalledWith({
          kind: 'join_room',
          playlist: 'private',
          regions: ['SA'],
          roomCode: 'AB1C',
          mode: 'classic',
          difficulty: 'easy',
          questionsCount: 10,
          preferredSource: null,
        });
      });

      it('amigos usa o teto de jogadores e converte modo so-solo para classico', async () => {
        const { user, onOnlineStart } = renderHome({ prefs: { mode: 'snippets', casualMaxPlayers: 8 } });
        await openFriends(user);
        await user.click(button(pt.homeCreateRoom));
        expect(onOnlineStart).toHaveBeenCalledWith(
          expect.objectContaining({ kind: 'create_room', mode: 'classic', maxPlayers: 8, listed: false }),
        );
      });

      it('criar sala na maratona manda 24 questoes', async () => {
        const { user, onOnlineStart } = renderHome({ prefs: { mode: 'marathon' } });
        await goOnline(user);
        await user.click(button(pt.homeCreateRoom));
        expect(onOnlineStart).toHaveBeenCalledWith(expect.objectContaining({ mode: 'marathon', questionsCount: 24 }));
      });

      it('entrar na sala de um amigo pelo painel inicia o join privado', async () => {
        const { user, onOnlineStart } = renderHome({ prefs: { mode: 'year', difficulty: 'hard', questionsCount: 15 } });
        await goOnline(user);
        await user.click(button(rx(pt.onlineTabFriends)));
        await user.click(screen.getByRole('button', { name: 'friend-join' }));
        expect(onOnlineStart).toHaveBeenCalledWith({
          kind: 'join_room',
          playlist: 'private',
          regions: ['SA'],
          roomCode: 'ROOM1',
          mode: 'year',
          difficulty: 'hard',
          questionsCount: 15,
          preferredSource: null,
        });
      });

      it('criar sala casual lista a sala e usa a ultima fonte', async () => {
        localStorage.setItem('tuneapp.progress.v1', JSON.stringify({ recents: [ROCK] }));
        const { user, onOnlineStart } = renderHome();
        await goOnline(user);
        expect(screen.getByTestId('room-summary')).toHaveTextContent('Rock');
        await user.click(button(pt.homeCreateRoom));
        expect(onOnlineStart).toHaveBeenCalledWith(
          expect.objectContaining({
            kind: 'create_room',
            playlist: 'casual',
            listed: true,
            preferredSource: ROCK,
          }),
        );
      });
    });
  });

  describe('entrar na sala de um amigo (callback do perfil)', () => {
    it('muda para online/privada, preenche o codigo e inicia o join com o payload esperado', async () => {
      const { user, onOnlineStart } = renderHome({ prefs: { regions: ['EU', 'NA'] } });
      await user.click(screen.getByText('profile-join'));

      expect(onOnlineStart).toHaveBeenCalledTimes(1);
      expect(onOnlineStart).toHaveBeenCalledWith({
        kind: 'join_room',
        playlist: 'private',
        regions: ['EU', 'NA'],
        roomCode: 'ABCD',
        mode: 'classic',
        difficulty: 'medium',
        questionsCount: 10,
        preferredSource: null,
      });
      expect(storedPrefs()).toMatchObject({ arena: 'online', onlineQueue: 'private' });
      expect(screen.getByRole('heading', { level: 2, name: pt.arenaOnline })).toBeInTheDocument();
      expect(screen.getByPlaceholderText(pt.enterCodePlaceholder)).toHaveValue('ABCD');
      expect(button(pt.joinRoomBtn)).toBeEnabled();
    });
  });
});
