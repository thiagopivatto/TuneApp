import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Home, { OnlineLaunchRequest } from '../../src/components/Home';
import { LanguageProvider } from '../../src/context/LanguageContext';
import { VolumeProvider } from '../../src/context/VolumeContext';
import { translations } from '../../src/i18n/translations';
import type { GameSettings, Source } from '../../src/types/game';
import type { UserProfile } from '../../src/types/online';
import { makeSource, makeTaste, setAuth, type AuthValue } from '../helpers/g9-auth';
import { resetMusicMock } from '../helpers/s4-music';

const pt = translations.pt;
const PREFS_KEY = 'tuneapp.prefs.v2';

const sound = vi.hoisted(() => ({ playTransitionSound: vi.fn() }));

vi.mock('../../src/utils/sound', () => ({ playTransitionSound: sound.playTransitionSound }));

vi.mock('../../src/audio/audioEngine', () => ({ audioEngine: { setVolume: vi.fn() } }));

vi.mock('../../src/services/music', async () => (await import('../helpers/s4-music')).mockMusicModule());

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

const ROCK: Source = { id: 'rock', type: 'genre', name: 'Rock', emoji: '🤘' };

interface RenderOptions {
  auth?: Partial<AuthValue>;
  prefs?: unknown;
  rawPrefs?: string;
  isLoading?: boolean;
  inspectUserId?: string | null;
  onClearInspectUser?: () => void;
}

function renderHome(options: RenderOptions = {}) {
  if (options.rawPrefs !== undefined) localStorage.setItem(PREFS_KEY, options.rawPrefs);
  else if (options.prefs !== undefined) {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ settingsV: 3, ...(options.prefs as object) }));
  }
  const auth = setAuth(options.auth);
  const onGameStart = vi.fn<(source: Source, settings: GameSettings) => Promise<void>>(async () => undefined);
  const onOnlineStart = vi.fn<(request: OnlineLaunchRequest) => Promise<void>>(async () => undefined);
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
        />
      </VolumeProvider>
    </LanguageProvider>
  );
  return { user, auth, onGameStart, onOnlineStart };
}

type User = ReturnType<typeof userEvent.setup>;

const rx = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const storedPrefs = () => JSON.parse(localStorage.getItem(PREFS_KEY) as string) as Record<string, unknown>;
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const exact = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);

const goSolo = (user: User) => user.click(button(rx(pt.homePlaySolo)));
const goOnline = (user: User) => user.click(button(rx(pt.homePlayOnline)));
function stepHeading(label: string) {
  return screen.queryByRole('heading', { level: 2, name: label });
}

async function openStep(user: User, label: string) {
  const shown = label === pt.stepSource ? pt.musicType : label;
  if (stepHeading(shown)) return;
  // No celular os numeros 1, 2 e 3 levam direto a cada passo.
  const stepNumber = label === pt.stepMode ? '1' : label === pt.stepSettings ? '3' : '2';
  const steps = within(screen.getByTestId('wizard-steps')).getAllByRole('button');
  await user.click(steps[Number(stepNumber) - 1]);
}
async function pickDecade(user: User) {
  await openStep(user, pt.stepSource);
  await user.click(button(rx(pt.tabSuggestions)));
  await user.click(button(/^Rock/));
}
async function play(user: User) {
  const ready = () =>
    screen.queryByRole('button', { name: exact(pt.pickPlay) }) ??
    screen.queryByRole('button', { name: exact(pt.homeCreateRoom) });
  if (!ready()) await openStep(user, pt.stepSettings);
  await user.click(ready() as HTMLElement);
}

beforeEach(() => {
  localStorage.setItem('language', 'pt');
  resetMusicMock();
});

describe('Home', () => {
  describe('preferencias persistidas', () => {
    it('usa os padroes (solo, classico, facil, 10 questoes, 4 alternativas, refrao, regiao do usuario) e persiste no storage', () => {
      renderHome({ auth: { region: 'EU' } });
      expect(storedPrefs()).toEqual({
        arena: 'local',
        onlineQueue: 'duel_1v1',
        onlineTab: 'ranked',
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
        settingsV: 3,
      });
    });

    it('restaura as preferencias salvas e as mostra nos ajustes', async () => {
      const { user } = renderHome({
        prefs: { mode: 'artist', difficulty: 'hard', questionsCount: 15, multiplayer: 'duel', names: ['Ana', 'Beto'] },
      });
      await goSolo(user);
      await pickDecade(user);
      expect(screen.getByRole('radio', { name: pt.diff_hard })).toHaveAttribute('aria-checked', 'true');
      expect(screen.getByRole('radio', { name: '15' })).toHaveAttribute('aria-checked', 'true');
      await openStep(user, pt.stepMode);
      expect(screen.getByRole('button', { name: exact(pt.mode_artist), pressed: true })).toBeInTheDocument();
    });

    it('na maratona da para escolher 60, 90, 120 ou 180 segundos', async () => {
      const { user, onGameStart } = renderHome();
      await user.click(button(rx(pt.mode_marathon)));
      await pickDecade(user);
      expect(screen.getByRole('radio', { name: '90s' })).toHaveAttribute('aria-checked', 'true');
      expect(screen.getByRole('radio', { name: '60s' })).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: '120s' })).toBeInTheDocument();
      expect(screen.getByRole('radio', { name: '180s' })).toBeInTheDocument();
      expect(screen.queryByRole('radio', { name: '10' })).toBeNull();
      await user.click(screen.getByRole('radio', { name: '60s' }));
      expect(storedPrefs()).toMatchObject({ mode: 'marathon', marathonSeconds: 60 });
      await goSolo(user);
      await pickDecade(user);
      await play(user);
      expect(onGameStart.mock.calls[0][1]).toMatchObject({ mode: 'marathon', marathonMs: 60_000 });
    });

    it('as pilulas novas valem so quando mudam: padrao nao envia nada, escolhidas vao para a partida', async () => {
      const { user, onGameStart } = renderHome();
      await goSolo(user);
      await pickDecade(user);
      await play(user);
      for (const key of ['powerUps', 'hideCover', 'choices']) {
        expect(onGameStart.mock.calls[0][1]).not.toHaveProperty(key);
      }
      // O trecho padrao e o refrao e vai junto.
      expect(onGameStart.mock.calls[0][1]).toMatchObject({ snippetStart: 'chorus' });

      await goSolo(user);
      await pickDecade(user);
      const group = (name: string) => within(screen.getByRole('radiogroup', { name }));
      // Power-ups e capa sao interruptores, nao pilulas Sim/Nao.
      expect(screen.queryByRole('radiogroup', { name: pt.powerUps })).toBeNull();
      await user.click(screen.getByRole('switch', { name: pt.powerUps }));
      await user.click(screen.getByRole('switch', { name: pt.settingCover }));
      await user.click(group(pt.settingChoices).getByRole('radio', { name: '5' }));
      await user.click(group(pt.settingSnippetStart).getByRole('radio', { name: pt.startRandom }));
      expect(storedPrefs()).toMatchObject({
        powerUps: true,
        hideCover: true,
        choices: 5,
        snippetStart: 'random',
      });
      await play(user);
      expect(onGameStart.mock.calls[1][1]).toMatchObject({
        powerUps: true,
        hideCover: true,
        choices: 5,
        snippetStart: 'random',
      });
      expect(onGameStart.mock.calls[1][1]).not.toHaveProperty('allowSkip');
      expect(onGameStart.mock.calls[1][1]).not.toHaveProperty('order');
    });

    it('todas as pilulas de um grupo tem o mesmo tamanho e a mesma fonte', async () => {
      const { user } = renderHome();
      await goSolo(user);
      await pickDecade(user);
      const pills = screen.getAllByRole('radio');
      expect(pills.length).toBeGreaterThan(10);
      const shape = (pill: HTMLElement) =>
        ['h-8', 'w-[3.8rem]', 'text-[11px]', 'sm:h-9', 'sm:w-[5.25rem]', 'sm:text-xs'].every((token) => pill.className.split(/\s+/).includes(token));
      expect(pills.every(shape)).toBe(true);
    });

    it('persiste alteracoes feitas nos ajustes', async () => {
      const { user } = renderHome();
      await goSolo(user);
      await pickDecade(user);
      await user.click(screen.getByRole('radio', { name: pt.diff_hard }));
      await user.click(within(screen.getByRole('radiogroup', { name: pt.questionsCount })).getByRole('radio', { name: '5' }));
      await openStep(user, pt.stepMode);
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
    it('solo mostra a escolha de tipo na propria tela e toca o som', async () => {
      const { user } = renderHome();
      await goSolo(user);
      expect(screen.getByRole('heading', { level: 2, name: pt.stepMode })).toBeInTheDocument();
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
      expect(screen.getByRole('heading', { level: 2, name: pt.stepMode })).toBeInTheDocument();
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
    it('solo: JOGAR! inicia com a fonte e as configuracoes atuais (2 toques apos a categoria)', async () => {
      const { user, onGameStart } = renderHome({ prefs: { difficulty: 'hard', questionsCount: 5, mode: 'artist' } });
      await goSolo(user);
      await pickDecade(user);
      await play(user);
      expect(onGameStart).toHaveBeenCalledTimes(1);
      expect(onGameStart).toHaveBeenCalledWith(ROCK, {
        mode: 'artist',
        difficulty: 'hard',
        questionsCount: 5,
        marathonMs: 90_000,
        multiplayer: 'solo',
        playerNames: ['Me'],
        snippetStart: 'chorus',
      });
    });

    it('padroes (classico, facil, 10) permitem jogar sem abrir os ajustes', async () => {
      const { user, onGameStart } = renderHome();
      await goSolo(user);
      await pickDecade(user);
      await play(user);
      expect(onGameStart.mock.calls[0][1]).toMatchObject({ mode: 'classic', difficulty: 'easy', questionsCount: 10 });
    });

    it('solo sem nome de exibicao usa "Voce"', async () => {
      const { user, onGameStart } = renderHome({ auth: { displayName: '' } });
      await goSolo(user);
      await pickDecade(user);
      await play(user);
      expect(onGameStart.mock.calls[0][1].playerNames).toEqual([pt.you]);
    });

    it('uma preferencia antiga de duelo inicia a partida como solo', async () => {
      const { user, onGameStart } = renderHome({ prefs: { names: ['  Ana  ', ' Beto '], multiplayer: 'duel' } });
      await goSolo(user);
      await pickDecade(user);
      await play(user);
      expect(onGameStart.mock.calls[0][1]).toMatchObject({ multiplayer: 'solo', playerNames: ['Me'] });
    });

    it('Aleatorio: "Surpreenda-me" marca a fonte e o ultimo passo inicia', async () => {
      const { user, onGameStart } = renderHome();
      await goSolo(user);
      await openStep(user, pt.stepSource);
      await user.click(button(rx(pt.tabRandom)));
      await user.click(button(exact(pt.surprise)));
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
      await openStep(first.user, pt.stepSource);
      await first.user.click(button(rx(pt.tabMusicDna)));
      const mix = screen
        .getAllByRole('button', { name: rx(pt.pickDnaMix) })
        .find((node) => !node.getAttribute('aria-label')?.startsWith(pt.sourceDetails));
      await first.user.click(mix!);
      await play(first.user);
      expect(first.onGameStart.mock.calls[0][0]).toEqual({ id: 'mix', type: 'dna', name: pt.pickDnaMix, emoji: '💜' });
    });

    it('Meu DNA sem favoritos: o botao abre o perfil', async () => {
      const { user } = renderHome();
      await goSolo(user);
      await openStep(user, pt.stepSource);
      await user.click(button(rx(pt.tabMusicDna)));
      await user.click(button(pt.customizeMusicDnaBtn));
      expect(screen.getByTestId('profile')).toHaveAttribute('data-open', 'true');
    });

    it('enquanto carrega, JOGAR! fica desabilitado', async () => {
      const { user, onGameStart } = renderHome({ isLoading: true });
      await goSolo(user);
      await pickDecade(user);
      await openStep(user, pt.stepSettings);
      const spinnerButton = screen.getAllByRole('button').find((b) => b.textContent?.includes('🎵')) as HTMLElement;
      expect(spinnerButton).toBeDisabled();
      await user.click(spinnerButton);
      expect(onGameStart).not.toHaveBeenCalled();
    });
  });

  describe('online', () => {
    it('fila ranqueada: 1v1 no modo escolhido, sempre 10 questoes', async () => {
      const { user, onOnlineStart } = renderHome({ prefs: { difficulty: 'hard', mode: 'artist', questionsCount: 15 } });
      await goOnline(user);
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
      await goOnline(user);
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
      await goOnline(user);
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

    it('a busca segue sem seletor de regiao e manda a regiao salva', async () => {
      const { user, onOnlineStart } = renderHome();
      await goOnline(user);
      expect(screen.queryByRole('button', { name: new RegExp(pt.homeRegionLabel) })).toBeNull();
      await user.click(button(rx(pt.searchRegionalBtn)));
      expect(onOnlineStart).toHaveBeenCalledWith(expect.objectContaining({ regions: ['SA'] }));
    });

    it('enquanto carrega o botao de buscar fica desabilitado', async () => {
      const { user, onOnlineStart } = renderHome({ isLoading: true });
      await goOnline(user);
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
      const openSetup = async (user: User) => {
        await openFriends(user);
        await user.click(button(pt.homeCreateRoom));
      };

      it('os ajustes visiveis entram no payload de criar sala', async () => {
        const { user, onOnlineStart } = renderHome();
        await openSetup(user);
        await user.click(button(rx(pt.mode_artist)));
        await pickDecade(user);
        await user.click(screen.getByRole('radio', { name: pt.diff_easy }));
        await user.click(within(screen.getByRole('radiogroup', { name: pt.questionsCount })).getByRole('radio', { name: '5' }));
        await play(user);
        expect(onOnlineStart).toHaveBeenCalledWith(
          expect.objectContaining({
            kind: 'create_room',
            mode: 'artist',
            difficulty: 'easy',
            questionsCount: 5,
            preferredSource: ROCK,
          })
        );
      });

      it('criar sala so abre tipos e ajustes, e confirma com a fonte escolhida', async () => {
        const { user, onOnlineStart } = renderHome();
        await openFriends(user);
        expect(screen.queryByRole('button', { name: rx(pt.tabGenres) })).toBeNull();
        await user.click(button(pt.homeCreateRoom));
        expect(onOnlineStart).not.toHaveBeenCalled();
        await openStep(user, pt.stepSource);
        expect(screen.getByRole('button', { name: rx(pt.tabGenres) })).toBeInTheDocument();
        await pickDecade(user);
        await play(user);
        expect(onOnlineStart).toHaveBeenCalledWith({
          kind: 'create_room',
          playlist: 'private',
          regions: ['SA'],
          roomCode: '',
          mode: 'classic',
          difficulty: 'easy',
          questionsCount: 10,
          preferredSource: ROCK,
          listed: false,
          maxPlayers: 4,
          settings: { snippetStart: 'chorus' },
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

      it('amigos usa o modo escolhido e o teto de jogadores do anfitriao', async () => {
        const { user, onOnlineStart } = renderHome({ prefs: { mode: 'snippets', casualMaxPlayers: 8 } });
        await openSetup(user);
        expect(button(rx(pt.mode_year))).toBeEnabled();
        await pickDecade(user);
        expect(screen.getByRole('radiogroup', { name: pt.casualPlayers })).toBeInTheDocument();
        // A sala usa os mesmos ajustes do solo, menos power-ups (sem barra deles online).
        expect(screen.getByRole('radiogroup', { name: pt.settingChoices })).toBeInTheDocument();
        expect(screen.getByRole('radiogroup', { name: pt.settingSnippetStart })).toBeInTheDocument();
        expect(screen.queryByRole('radiogroup', { name: pt.powerUps })).toBeNull();
        expect(screen.getByRole('radio', { name: pt.casualPlayerOption.replace('{n}', '8') })).toHaveAttribute(
          'aria-checked',
          'true',
        );
        await pickDecade(user);
        await play(user);
        expect(onOnlineStart).toHaveBeenCalledWith(
          expect.objectContaining({ kind: 'create_room', mode: 'snippets', maxPlayers: 8, listed: false }),
        );
      });

      it('criar sala abre os tipos sem sair do online', async () => {
        const { user, onOnlineStart } = renderHome();
        await openSetup(user);
        expect(button(rx(pt.homePlayOnline))).toHaveAttribute('aria-pressed', 'true');
        await openStep(user, pt.stepSource);
        expect(screen.getByRole('button', { name: rx(pt.tabGenres) })).toBeInTheDocument();
        expect(onOnlineStart).not.toHaveBeenCalled();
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
