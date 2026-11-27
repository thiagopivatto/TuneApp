import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Home, { OnlineLaunchRequest } from '../../src/components/Home';
import { LanguageProvider } from '../../src/context/LanguageContext';
import { VolumeProvider } from '../../src/context/VolumeContext';
import { familyLabelKey, formatRankFullName } from '../../src/game/mmr';
import { translations } from '../../src/i18n/translations';
import type { GameSettings, Source } from '../../src/types/game';
import type { UserProfile } from '../../src/types/online';
import { makeRating, makeSource, makeTaste, setAuth, type AuthValue } from '../helpers/g9-auth';
import { setReducedMotion } from '../mocks/motionState';

const pt = translations.pt;
const PREFS_KEY = 'tuneapp.prefs.v2';

const sound = vi.hoisted(() => ({ playTransitionSound: vi.fn() }));

vi.mock('../../src/utils/sound', () => ({ playTransitionSound: sound.playTransitionSound }));

vi.mock('../../src/audio/audioEngine', () => ({ audioEngine: { setVolume: vi.fn() } }));

vi.mock('../../src/context/AuthContext', async () => {
  const helper = await import('../helpers/g9-auth');
  return { useAuth: () => helper.authHolder.current };
});

// Filhos pesados com suas próprias suítes: substituídos por stubs mínimos.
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

vi.mock('../../src/components/VolumeModal', () => ({
  default: ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) => (
    <div data-testid="volume-modal" data-open={String(isOpen)}>
      <button type="button" onClick={onClose}>
        volume-close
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

vi.mock('../../src/components/Search', () => ({
  default: () => <div data-testid="search-stub" />,
}));

const DECADE_80: Source = { id: '80', type: 'decade', name: pt.decade_80, emoji: '🕺' };

interface RenderOptions {
  auth?: Partial<AuthValue>;
  prefs?: unknown;
  rawPrefs?: string;
  isLoading?: boolean;
  inspectUserId?: string | null;
  onClearInspectUser?: () => void;
}

function renderHome(options: RenderOptions = {}) {
  localStorage.setItem('language', 'pt');
  if (options.rawPrefs !== undefined) localStorage.setItem(PREFS_KEY, options.rawPrefs);
  else if (options.prefs !== undefined) localStorage.setItem(PREFS_KEY, JSON.stringify(options.prefs));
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

const rx = (text: string) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const storedPrefs = () => JSON.parse(localStorage.getItem(PREFS_KEY) as string) as Record<string, unknown>;
const primary = () => {
  const buttons = document.querySelectorAll('footer button');
  return buttons[buttons.length - 1] as HTMLButtonElement;
};
const footerButtons = () => Array.from(document.querySelectorAll('footer button')).map((b) => b.textContent);
const stepTab = (index: number) => screen.getAllByRole('tab')[index];
const radio = (name: string | RegExp) => screen.getByRole('radio', { name });
const multiButton = (label: string) => screen.getByRole('button', { name: new RegExp(`^${label}`) });
const sectionOf = (title: string) => screen.getByRole('heading', { name: rx(title) }).closest('section') as HTMLElement;

async function goOnline(user: ReturnType<typeof userEvent.setup>) {
  await user.click(radio(/Online/));
}

async function pickDecade(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('tab', { name: rx(pt.tabDecades) }));
  await user.click(screen.getByRole('button', { name: rx(pt.decade_80) }));
}

beforeEach(() => {
  // Container "grande" para o PagedGrid do SourcePicker mostrar tudo.
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 900 });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => 900 });
});

afterEach(() => {
  delete (HTMLElement.prototype as unknown as Record<string, unknown>).clientWidth;
  delete (HTMLElement.prototype as unknown as Record<string, unknown>).clientHeight;
});

describe('Home', () => {
  describe('preferências persistidas', () => {
    it('usa os padrões (local, solo, clássico, médio, 10 questões, região do usuário) e persiste no storage', () => {
      renderHome({ auth: { region: 'EU' } });
      expect(storedPrefs()).toEqual({
        arena: 'local',
        onlineQueue: 'duel_1v1',
        regions: ['EU'],
        mode: 'classic',
        difficulty: 'medium',
        questionsCount: 10,
        multiplayer: 'solo',
        names: ['', ''],
      });
      expect(radio(/Local/)).toHaveAttribute('aria-checked', 'true');
      expect(radio(pt.diff_medium)).toHaveAttribute('aria-checked', 'true');
      expect(radio('10')).toHaveAttribute('aria-checked', 'true');
    });

    it('restaura as preferências salvas válidas', () => {
      renderHome({
        prefs: {
          arena: 'local',
          onlineQueue: 'casual',
          regions: ['NA', 'EU'],
          mode: 'artist',
          difficulty: 'hard',
          questionsCount: 15,
          multiplayer: 'duel',
          names: ['Ana', 'Beto'],
        },
      });
      expect(radio(pt.diff_hard)).toHaveAttribute('aria-checked', 'true');
      expect(radio('15')).toHaveAttribute('aria-checked', 'true');
      expect(multiButton(pt.multi_duel)).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByLabelText(pt.player1)).toHaveValue('Ana');
      expect(screen.getByLabelText(pt.player2)).toHaveValue('Beto');
      expect(screen.getByRole('button', { name: pt.mode_artist })).toHaveAttribute('aria-pressed', 'true');
      expect(storedPrefs().regions).toEqual(['NA', 'EU']);
    });

    it('mescla preferências parciais com os padrões', () => {
      renderHome({ prefs: { difficulty: 'easy' } });
      expect(radio(pt.diff_easy)).toHaveAttribute('aria-checked', 'true');
      expect(storedPrefs()).toMatchObject({ mode: 'classic', questionsCount: 10, regions: ['SA'] });
    });

    it('troca o modo para clássico quando o modo salvo é incompatível com o multijogador salvo', () => {
      renderHome({ prefs: { mode: 'survival', multiplayer: 'duel' } });
      expect(storedPrefs()).toMatchObject({ mode: 'classic', multiplayer: 'duel' });
    });

    it('usa a região padrão quando as regiões salvas estão vazias', () => {
      renderHome({ prefs: { regions: [] }, auth: { region: 'ASIA' } });
      expect(storedPrefs().regions).toEqual(['ASIA']);
    });

    it('usa a região padrão quando as regiões salvas não são uma lista', () => {
      renderHome({ prefs: { regions: 'EU' } });
      expect(storedPrefs().regions).toEqual(['SA']);
    });

    it('ignora JSON inválido e volta aos padrões', () => {
      renderHome({ rawPrefs: '{quebrado' });
      expect(storedPrefs()).toMatchObject({ arena: 'local', mode: 'classic', regions: ['SA'] });
    });

    it('persiste alterações feitas pelo usuário', async () => {
      const { user } = renderHome();
      await user.click(radio(pt.diff_hard));
      await user.click(radio('5'));
      expect(storedPrefs()).toMatchObject({ difficulty: 'hard', questionsCount: 5 });
    });
  });

  describe('cabeçalho', () => {
    it('mostra título, nome do jogador, avatar emoji e o seletor de idioma', () => {
      renderHome({ auth: { displayName: 'Thiago', avatarUrl: '🦊' } });
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(pt.title);
      const profileButton = screen.getByRole('button', { name: pt.profile });
      expect(profileButton).toHaveTextContent('🦊');
      expect(profileButton).toHaveTextContent('Thiago');
      expect(screen.getByTestId('language-selector')).toBeInTheDocument();
    });

    it('usa o emoji padrão quando o avatar é uma URL', () => {
      renderHome({ auth: { avatarUrl: 'https://cdn.exemplo.com/a.png' } });
      const profileButton = screen.getByRole('button', { name: pt.profile });
      expect(profileButton).toHaveTextContent('🎧');
      expect(profileButton).not.toHaveTextContent('https://');
    });

    it('calcula o nível a partir da pontuação local quando não há perfil', () => {
      localStorage.setItem('tuneapp.progress.v1', JSON.stringify({ totalScore: 4500 }));
      renderHome();
      expect(screen.getByText('Lv.3')).toBeInTheDocument();
    });

    it('nível 1 quando não há progresso', () => {
      renderHome();
      expect(screen.getByText('Lv.1')).toBeInTheDocument();
    });

    it('usa o nível do perfil na nuvem quando existe', () => {
      renderHome({ auth: { profile: { level: 7 } as UserProfile } });
      expect(screen.getByText('Lv.7')).toBeInTheDocument();
    });

    it('não recalcula o nível enquanto o perfil está aberto e recalcula ao fechar', async () => {
      const { user } = renderHome();
      expect(screen.getByText('Lv.1')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: pt.profile }));
      expect(screen.getByTestId('profile')).toHaveAttribute('data-open', 'true');
      localStorage.setItem('tuneapp.progress.v1', JSON.stringify({ totalScore: 2000 }));
      expect(screen.getByText('Lv.1')).toBeInTheDocument();
      await user.click(screen.getByText('profile-close'));
      expect(screen.getByTestId('profile')).toHaveAttribute('data-open', 'false');
      expect(screen.getByText('Lv.2')).toBeInTheDocument();
    });

    it('mostra o botão de entrar para visitantes e abre o modal de cadastro', async () => {
      const { user, auth } = renderHome({ auth: { isGuest: true, isAuthenticated: false } });
      await user.click(screen.getByRole('button', { name: pt.signInOrUpShort }));
      expect(auth.openAuthModal).toHaveBeenCalledWith('signup');
    });

    it('não mostra o botão de entrar para usuários autenticados', () => {
      renderHome();
      expect(screen.queryByRole('button', { name: pt.signInOrUpShort })).toBeNull();
    });

    it('ícone de volume: 🔊 por padrão', () => {
      renderHome();
      expect(screen.getByRole('button', { name: pt.volume })).toHaveTextContent('🔊');
    });

    it('ícone de volume: 🔇 quando está no mudo', () => {
      localStorage.setItem('isMuted', 'true');
      renderHome();
      expect(screen.getByRole('button', { name: pt.volume })).toHaveTextContent('🔇');
    });

    it('ícone de volume: 🔇 quando o volume é zero', () => {
      localStorage.setItem('volume', '0');
      renderHome();
      expect(screen.getByRole('button', { name: pt.volume })).toHaveTextContent('🔇');
    });

    it('abre e fecha o modal de volume', async () => {
      const { user } = renderHome();
      expect(screen.getByTestId('volume-modal')).toHaveAttribute('data-open', 'false');
      await user.click(screen.getByRole('button', { name: pt.volume }));
      expect(screen.getByTestId('volume-modal')).toHaveAttribute('data-open', 'true');
      await user.click(screen.getByText('volume-close'));
      expect(screen.getByTestId('volume-modal')).toHaveAttribute('data-open', 'false');
    });

    it('abre e fecha o modal de regras', async () => {
      const { user } = renderHome();
      expect(screen.getByTestId('rules-modal')).toHaveAttribute('data-open', 'false');
      await user.click(screen.getByRole('button', { name: rx(pt.rules) }));
      expect(screen.getByTestId('rules-modal')).toHaveAttribute('data-open', 'true');
      await user.click(screen.getByText('rules-close'));
      expect(screen.getByTestId('rules-modal')).toHaveAttribute('data-open', 'false');
    });

    it('renderiza normalmente com movimento reduzido', () => {
      setReducedMotion(true);
      renderHome();
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(pt.title);
    });
  });

  describe('perfil', () => {
    it('abre o perfil ao clicar e fecha chamando onClearInspectUser', async () => {
      const onClearInspectUser = vi.fn();
      const { user } = renderHome({ onClearInspectUser });
      expect(screen.getByTestId('profile')).toHaveAttribute('data-open', 'false');
      await user.click(screen.getByRole('button', { name: pt.profile }));
      expect(screen.getByTestId('profile')).toHaveAttribute('data-open', 'true');
      await user.click(screen.getByText('profile-close'));
      expect(screen.getByTestId('profile')).toHaveAttribute('data-open', 'false');
      expect(onClearInspectUser).toHaveBeenCalledTimes(1);
    });

    it('fecha o perfil sem erro quando onClearInspectUser não foi informado', async () => {
      const { user } = renderHome();
      await user.click(screen.getByRole('button', { name: pt.profile }));
      await user.click(screen.getByText('profile-close'));
      expect(screen.getByTestId('profile')).toHaveAttribute('data-open', 'false');
    });

    it('abre o perfil automaticamente ao receber inspectUserId e repassa o id', () => {
      renderHome({ inspectUserId: 'user-42' });
      expect(screen.getByTestId('profile')).toHaveAttribute('data-open', 'true');
      expect(screen.getByTestId('profile')).toHaveAttribute('data-inspect', 'user-42');
    });

    it('não abre o perfil automaticamente sem inspectUserId', () => {
      renderHome({ inspectUserId: null });
      expect(screen.getByTestId('profile')).toHaveAttribute('data-open', 'false');
      expect(screen.getByTestId('profile')).toHaveAttribute('data-inspect', '');
    });
  });

  describe('assistente de passos (mobile)', () => {
    it('começa no passo 1: sem botão Voltar, com Avançar e ação principal oculta', () => {
      renderHome();
      expect(stepTab(0)).toHaveAttribute('aria-selected', 'true');
      expect(stepTab(1)).toHaveAttribute('aria-selected', 'false');
      expect(footerButtons().join('|')).not.toContain(pt.back);
      expect(footerButtons().some((t) => t?.includes(pt.next))).toBe(true);
      expect(primary()).toHaveClass('hidden');
      expect(sectionOf(pt.stepPlayers).className).toContain('flex step-in');
      expect(sectionOf(pt.stepMode).className).toContain('hidden');
    });

    it('avança e volta pelos botões tocando o som de transição', async () => {
      const { user } = renderHome();
      await user.click(screen.getByRole('button', { name: rx(pt.next) }));
      expect(stepTab(1)).toHaveAttribute('aria-selected', 'true');
      expect(sound.playTransitionSound).toHaveBeenCalledTimes(1);
      expect(sound.playTransitionSound).toHaveBeenLastCalledWith(70, false);
      expect(sectionOf(pt.stepMode).className).toContain('flex step-in');
      expect(sectionOf(pt.stepPlayers).className).toContain('hidden');

      await user.click(screen.getByRole('button', { name: rx(pt.next) }));
      expect(stepTab(2)).toHaveAttribute('aria-selected', 'true');
      // No último passo não há "Avançar" e a ação principal fica visível.
      expect(screen.queryByRole('button', { name: rx(pt.next) })).toBeNull();
      expect(primary()).not.toHaveClass('hidden');

      await user.click(screen.getByRole('button', { name: rx(pt.back) }));
      expect(stepTab(1)).toHaveAttribute('aria-selected', 'true');
      await user.click(screen.getByRole('button', { name: rx(pt.back) }));
      expect(stepTab(0)).toHaveAttribute('aria-selected', 'true');
      expect(sound.playTransitionSound).toHaveBeenCalledTimes(4);
    });

    it('navega diretamente pelas abas de passos e não toca som ao clicar no passo atual', async () => {
      const { user } = renderHome();
      await user.click(stepTab(0));
      expect(sound.playTransitionSound).not.toHaveBeenCalled();
      await user.click(stepTab(2));
      expect(stepTab(2)).toHaveAttribute('aria-selected', 'true');
      expect(sound.playTransitionSound).toHaveBeenCalledTimes(1);
      await user.click(stepTab(0));
      expect(stepTab(0)).toHaveAttribute('aria-selected', 'true');
    });

    it('passa volume e mudo atuais ao som de transição', async () => {
      localStorage.setItem('volume', '35');
      localStorage.setItem('isMuted', 'true');
      const { user } = renderHome();
      await user.click(stepTab(1));
      expect(sound.playTransitionSound).toHaveBeenCalledWith(35, true);
    });

    it('marca com estilos distintos passo atual, concluídos e pendentes', async () => {
      const { user } = renderHome();
      await user.click(stepTab(1));
      expect(stepTab(0).className).toContain('border-[#4ff4f960]');
      expect(stepTab(1).className).toContain('bg-[#4ff4f9] ');
      expect(stepTab(2).className).toContain('border-[#ffffff15]');
    });
  });

  describe('jogadores locais', () => {
    it('lista solo/duelo/revezamento com solo ativo e sem campos de nome', () => {
      renderHome();
      expect(multiButton(pt.multi_solo)).toHaveAttribute('aria-pressed', 'true');
      expect(multiButton(pt.multi_duel)).toHaveAttribute('aria-pressed', 'false');
      expect(multiButton(pt.multi_turns)).toHaveAttribute('aria-pressed', 'false');
      expect(screen.queryByLabelText(pt.player1)).toBeNull();
    });

    it('em duelo mostra dois campos de nome limitados a 14 caracteres e persiste o que é digitado', async () => {
      const { user } = renderHome();
      await user.click(multiButton(pt.multi_duel));
      const p1 = screen.getByLabelText(pt.player1);
      const p2 = screen.getByLabelText(pt.player2);
      expect(p1).toHaveAttribute('maxLength', '14');
      expect(p1).toHaveAttribute('placeholder', pt.player1);
      await user.type(p1, 'Ana');
      await user.type(p2, 'Beto');
      expect(p1).toHaveValue('Ana');
      expect(p2).toHaveValue('Beto');
      expect(storedPrefs()).toMatchObject({ multiplayer: 'duel', names: ['Ana', 'Beto'] });
    });

    it('em revezamento também mostra os campos de nome', async () => {
      const { user } = renderHome();
      await user.click(multiButton(pt.multi_turns));
      expect(screen.getByLabelText(pt.player2)).toBeInTheDocument();
    });

    it('voltar para solo esconde os campos de nome mas mantém os nomes salvos', async () => {
      const { user } = renderHome();
      await user.click(multiButton(pt.multi_duel));
      await user.type(screen.getByLabelText(pt.player1), 'Ana');
      await user.click(multiButton(pt.multi_solo));
      expect(screen.queryByLabelText(pt.player1)).toBeNull();
      expect(storedPrefs().names).toEqual(['Ana', '']);
    });

    it('trocar para duelo com modo Sobrevivência volta o modo para Clássico', async () => {
      const { user } = renderHome({ prefs: { mode: 'survival' } });
      await user.click(multiButton(pt.multi_duel));
      expect(storedPrefs()).toMatchObject({ mode: 'classic', multiplayer: 'duel' });
    });

    it('trocar para duelo com modo Complete volta o modo para Clássico', async () => {
      const { user } = renderHome({ prefs: { mode: 'complete' } });
      await user.click(multiButton(pt.multi_duel));
      expect(storedPrefs()).toMatchObject({ mode: 'classic', multiplayer: 'duel' });
    });

    it('trocar para revezamento mantém o modo Complete (permitido)', async () => {
      const { user } = renderHome({ prefs: { mode: 'complete' } });
      await user.click(multiButton(pt.multi_turns));
      expect(storedPrefs()).toMatchObject({ mode: 'complete', multiplayer: 'turns' });
    });

    it('trocar para revezamento com Sobrevivência volta para Clássico', async () => {
      const { user } = renderHome({ prefs: { mode: 'survival' } });
      await user.click(multiButton(pt.multi_turns));
      expect(storedPrefs()).toMatchObject({ mode: 'classic' });
    });

    it('voltar para solo mantém o modo escolhido', async () => {
      const { user } = renderHome({ prefs: { mode: 'snippets', multiplayer: 'duel' } });
      await user.click(multiButton(pt.multi_solo));
      expect(storedPrefs()).toMatchObject({ mode: 'snippets', multiplayer: 'solo' });
    });
  });

  describe('modo, dificuldade e questões', () => {
    it('em multijogador desabilita os modos indisponíveis no ModePicker', async () => {
      const { user } = renderHome();
      await user.click(multiButton(pt.multi_duel));
      expect(screen.getByRole('button', { name: pt.mode_survival })).toBeDisabled();
      expect(screen.getByRole('button', { name: pt.mode_complete })).toBeDisabled();
      expect(screen.getByRole('button', { name: pt.mode_snippets })).toBeEnabled();
    });

    it('seleciona o modo pelo ModePicker', async () => {
      const { user } = renderHome();
      await user.click(screen.getByRole('button', { name: pt.mode_snippets }));
      expect(storedPrefs().mode).toBe('snippets');
    });

    it('mostra descrição da dificuldade e o tempo base por rodada', async () => {
      const { user } = renderHome();
      expect(screen.getByText(new RegExp(`${pt.diff_medium_desc} · 10s por rodada`))).toBeInTheDocument();
      await user.click(radio(pt.diff_hard));
      expect(screen.getByText(new RegExp(`${pt.diff_hard_desc} · 5s por rodada`))).toBeInTheDocument();
      await user.click(radio(pt.diff_easy));
      expect(screen.getByText(new RegExp(`${pt.diff_easy_desc} · 15s por rodada`))).toBeInTheDocument();
    });

    it('o tempo por rodada acompanha o modo (Complete fácil = 30s)', () => {
      renderHome({ prefs: { mode: 'complete', difficulty: 'easy' } });
      expect(screen.getByText(/30s por rodada/)).toBeInTheDocument();
    });

    it('esconde a quantidade de questões no modo Sobrevivência', () => {
      renderHome({ prefs: { mode: 'survival' } });
      expect(screen.queryByRole('radiogroup', { name: pt.questionsCount })).toBeNull();
    });

    it('mostra a quantidade de questões nos demais modos e permite trocar', async () => {
      const { user } = renderHome();
      const group = screen.getByRole('radiogroup', { name: pt.questionsCount });
      expect(within(group).getAllByRole('radio').map((r) => r.textContent)).toEqual(['5', '10', '15']);
      await user.click(radio('15'));
      expect(radio('15')).toHaveAttribute('aria-checked', 'true');
      expect(radio('10')).toHaveAttribute('aria-checked', 'false');
    });
  });

  describe('partida local', () => {
    it('sem fonte escolhida a ação principal fica desabilitada com o aviso', () => {
      renderHome();
      expect(primary()).toBeDisabled();
      expect(primary()).toHaveTextContent(pt.pickSourceFirst);
    });

    it('com fonte escolhida habilita e inicia o jogo com as configurações atuais (solo)', async () => {
      const { user, onGameStart } = renderHome({ prefs: { difficulty: 'hard', questionsCount: 5, mode: 'artist' } });
      await pickDecade(user);
      expect(primary()).toBeEnabled();
      expect(primary()).toHaveTextContent(pt.startGame);
      await user.click(primary());
      expect(onGameStart).toHaveBeenCalledTimes(1);
      expect(onGameStart).toHaveBeenCalledWith(DECADE_80, {
        mode: 'artist',
        difficulty: 'hard',
        questionsCount: 5,
        multiplayer: 'solo',
        playerNames: ['Me'],
      });
    });

    it('em solo sem nome de exibição usa "Você"', async () => {
      const { user, onGameStart } = renderHome({ auth: { displayName: '' } });
      await pickDecade(user);
      await user.click(primary());
      expect(onGameStart.mock.calls[0][1].playerNames).toEqual([pt.you]);
    });

    it('em duelo usa os nomes digitados', async () => {
      const { user, onGameStart } = renderHome({ prefs: { multiplayer: 'duel', names: ['  Ana  ', ' Beto '] } });
      await pickDecade(user);
      await user.click(primary());
      expect(onGameStart.mock.calls[0][1]).toMatchObject({ multiplayer: 'duel', playerNames: ['Ana', 'Beto'] });
    });

    it('em revezamento sem nomes usa o nome de exibição e "Jogador 2"', async () => {
      const { user, onGameStart } = renderHome({ prefs: { multiplayer: 'turns' } });
      await pickDecade(user);
      await user.click(primary());
      expect(onGameStart.mock.calls[0][1]).toMatchObject({
        multiplayer: 'turns',
        playerNames: ['Me', pt.player2],
      });
    });

    it('em duelo sem nomes e sem nome de exibição usa "Jogador 1" e "Jogador 2"', async () => {
      const { user, onGameStart } = renderHome({
        prefs: { multiplayer: 'duel' },
        auth: { displayName: '' },
      });
      await pickDecade(user);
      await user.click(primary());
      expect(onGameStart.mock.calls[0][1].playerNames).toEqual([pt.player1, pt.player2]);
    });

    it('enquanto carrega, mostra o spinner no lugar do rótulo e bloqueia a ação', async () => {
      const { user, onGameStart } = renderHome({ isLoading: true });
      await pickDecade(user);
      expect(primary()).toBeDisabled();
      expect(primary()).toHaveTextContent('🎵');
      expect(primary()).not.toHaveTextContent(pt.startGame);
      await user.click(primary());
      expect(onGameStart).not.toHaveBeenCalled();
    });

    it('enquanto carrega em modo online também bloqueia a ação', async () => {
      const { user, onOnlineStart } = renderHome({ isLoading: true });
      await goOnline(user);
      await user.click(screen.getByRole('button', { name: rx(pt.playlist_casual) }));
      expect(primary()).toBeDisabled();
      await user.click(primary());
      expect(onOnlineStart).not.toHaveBeenCalled();
    });

    it('a escolha de fonte aparece no resumo do SourcePicker', async () => {
      const { user } = renderHome();
      await pickDecade(user);
      expect(screen.getByText(pt.selectedSource)).toBeInTheDocument();
    });
  });

  describe('arena online', () => {
    it('alternar para Online mostra as playlists ranqueadas com MMR e a Casual', async () => {
      const { user } = renderHome();
      await goOnline(user);
      expect(radio(/Online/)).toHaveAttribute('aria-checked', 'true');
      expect(storedPrefs().arena).toBe('online');
      for (const label of [pt.playlist_duel_1v1, pt.playlist_doubles_2v2, pt.playlist_arena_ffa]) {
        const button = screen.getByRole('button', { name: rx(label) });
        expect(button).toHaveTextContent(label);
        expect(button).toHaveTextContent('600 MMR');
      }
      expect(screen.getByRole('button', { name: rx(pt.playlist_casual) })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: rx(pt.playlist_private) })).toBeInTheDocument();
      expect(screen.queryByLabelText(pt.player1)).toBeNull();
    });

    it('alternar de volta para Local restaura a escolha de jogadores', async () => {
      const { user } = renderHome();
      await goOnline(user);
      await user.click(radio(/Local/));
      expect(multiButton(pt.multi_solo)).toBeInTheDocument();
    });

    it('muda os títulos das colunas 2 e 3 no matchmaking', async () => {
      const { user } = renderHome();
      expect(screen.getByRole('heading', { name: rx(pt.stepMode) })).toBeInTheDocument();
      await goOnline(user);
      expect(screen.getByRole('heading', { name: rx(pt.stepRankRegion) })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: rx(pt.stepMusicPool) })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: rx(pt.stepSource) })).toBeNull();
    });

    it('seleciona a playlist ranqueada e persiste a fila', async () => {
      const { user } = renderHome();
      await goOnline(user);
      await user.click(screen.getByRole('button', { name: rx(pt.playlist_doubles_2v2) }));
      expect(storedPrefs().onlineQueue).toBe('doubles_2v2');
    });

    describe('visitante (guest)', () => {
      const guest = { isGuest: true, isAuthenticated: false } as const;

      it('trava as playlists ranqueadas: sem MMR e com cadeado', async () => {
        const { user } = renderHome({ auth: guest });
        await goOnline(user);
        const duel = screen.getByRole('button', { name: rx(pt.playlist_duel_1v1) });
        expect(duel).toHaveTextContent(`🔒 ${pt.rankedTag}`);
        expect(duel).not.toHaveTextContent('MMR');
      });

      it('mostra o aviso de bloqueio e o botão de criar perfil; clicar abre o modal de cadastro', async () => {
        const { user, auth, onOnlineStart } = renderHome({ auth: guest });
        await goOnline(user);
        expect(screen.getByText(`🔒 ${pt.rankedLockedGuestTitle}`)).toBeInTheDocument();
        expect(screen.getByText(pt.rankedLockedGuestDesc)).toBeInTheDocument();
        expect(primary()).toHaveTextContent(`🔒 ${pt.unlockRankedBtn}`);
        expect(primary()).toBeEnabled();

        await user.click(primary());
        expect(auth.openAuthModal).toHaveBeenCalledWith('signup', pt.rankedLockedGuestTitle);
        expect(onOnlineStart).not.toHaveBeenCalled();
      });

      it('na fila Casual o visitante pode buscar partida normalmente', async () => {
        const { user, onOnlineStart, auth } = renderHome({ auth: guest });
        await goOnline(user);
        await user.click(screen.getByRole('button', { name: rx(pt.playlist_casual) }));
        expect(screen.getByText(pt.casualQueueDesc)).toBeInTheDocument();
        expect(primary()).toHaveTextContent(pt.searchRegionalBtn);
        await user.click(primary());
        expect(auth.openAuthModal).not.toHaveBeenCalled();
        expect(onOnlineStart).toHaveBeenCalledWith({
          kind: 'queue',
          playlist: 'casual',
          regions: ['SA'],
          mode: 'classic',
          difficulty: 'medium',
          questionsCount: 10,
          preferredSource: null,
        });
      });

      it('sala privada também não é bloqueada para visitantes', async () => {
        const { user } = renderHome({ auth: guest });
        await goOnline(user);
        await user.click(screen.getByRole('button', { name: rx(pt.playlist_private) }));
        expect(primary()).toHaveTextContent(pt.createRoomBtn);
      });
    });

    describe('usuário autenticado', () => {
      it('mostra o painel do ranking com colocação (tier 0): progresso limitado a 10 partidas', async () => {
        const { user } = renderHome({
          auth: {
            ratings: {
              duel_1v1: makeRating('duel_1v1', { tier: 0, matchesPlayed: 14, mmr: 612 }),
              doubles_2v2: makeRating('doubles_2v2'),
              arena_ffa: makeRating('arena_ffa'),
            },
          },
        });
        await goOnline(user);
        const info = screen.getByText(/612 MMR ·/);
        expect(info).toHaveTextContent(`612 MMR · ${pt.placementProgress.replace('{n}', '10').replace('{total}', '10')}`);
      });

      it('mostra a colocação parcial (menos de 10 partidas)', async () => {
        const { user } = renderHome();
        await goOnline(user);
        expect(screen.getByText(/600 MMR ·/)).toHaveTextContent(
          pt.placementProgress.replace('{n}', '0').replace('{total}', '10')
        );
      });

      it('mostra nome completo, vitórias/derrotas e recompensa da temporada para tier ranqueado', async () => {
        const rating = makeRating('doubles_2v2', {
          tier: 5,
          division: 2,
          mmr: 1234,
          wins: 3,
          losses: 1,
          seasonRewardLevel: 3,
        });
        const { user } = renderHome({
          auth: {
            ratings: { duel_1v1: makeRating('duel_1v1'), doubles_2v2: rating, arena_ffa: makeRating('arena_ffa') },
          },
        });
        await goOnline(user);
        await user.click(screen.getByRole('button', { name: rx(pt.playlist_doubles_2v2) }));
        const expectedName = formatRankFullName(
          5,
          2,
          (fam) => pt[familyLabelKey(fam)],
          pt.divisionShort
        );
        expect(screen.getByText(expectedName)).toBeInTheDocument();
        expect(screen.getByText(/1234 MMR ·/)).toHaveTextContent('1234 MMR · 3W / 1L');
        expect(screen.getByText(new RegExp(`${pt.seasonRewardShort}:`))).toHaveTextContent(
          `${pt.seasonRewardShort}: ${pt[familyLabelKey('gold')]}`
        );
      });

      it('recompensa de temporada fora da tabela cai em "sem rank"', async () => {
        const rating = makeRating('duel_1v1', { tier: 5, division: 1, seasonRewardLevel: 99 });
        const { user } = renderHome({
          auth: {
            ratings: { duel_1v1: rating, doubles_2v2: makeRating('doubles_2v2'), arena_ffa: makeRating('arena_ffa') },
          },
        });
        await goOnline(user);
        expect(screen.getByText(new RegExp(`${pt.seasonRewardShort}:`))).toHaveTextContent(
          `${pt.seasonRewardShort}: ${pt.rank_unranked}`
        );
      });

      it('na fila Casual mostra a descrição da fila sem dados de ranking', async () => {
        const { user } = renderHome();
        await goOnline(user);
        await user.click(screen.getByRole('button', { name: rx(pt.playlist_casual) }));
        expect(screen.getByText(pt.casualQueueDesc)).toBeInTheDocument();
        expect(screen.queryByText(/MMR ·/)).toBeNull();
        expect(screen.queryByText(new RegExp(`${pt.seasonRewardShort}:`))).toBeNull();
      });

      it('inicia a busca da fila ranqueada com payload padrão ignorando as configurações locais', async () => {
        const { user, onOnlineStart } = renderHome({ prefs: { difficulty: 'hard', mode: 'artist', questionsCount: 15 } });
        await pickDecade(user);
        await goOnline(user);
        await user.click(screen.getByRole('button', { name: rx(pt.playlist_doubles_2v2) }));
        expect(primary()).toHaveTextContent(pt.searchRegionalBtn);
        await user.click(primary());
        expect(onOnlineStart).toHaveBeenCalledTimes(1);
        expect(onOnlineStart).toHaveBeenCalledWith({
          kind: 'queue',
          playlist: 'doubles_2v2',
          regions: ['SA'],
          mode: 'classic',
          difficulty: 'medium',
          questionsCount: 10,
          preferredSource: null,
        });
      });

      it('sem Supabase configurado abre o modal de cadastro com a dica e não inicia', async () => {
        const { user, auth, onOnlineStart } = renderHome({ auth: { isConfigured: false } });
        await goOnline(user);
        await user.click(primary());
        expect(auth.openAuthModal).toHaveBeenCalledWith('signup', pt.supabaseMissingHint);
        expect(onOnlineStart).not.toHaveBeenCalled();
      });
    });

    describe('regiões', () => {
      it('mostra as 4 regiões com a região padrão marcada', async () => {
        const { user } = renderHome();
        await goOnline(user);
        expect(screen.getByRole('button', { name: rx(pt.region_SA) })).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByRole('button', { name: rx(pt.region_SA) })).toHaveTextContent('✓');
        for (const label of [pt.region_NA, pt.region_EU, pt.region_ASIA]) {
          const button = screen.getByRole('button', { name: rx(label) });
          expect(button).toHaveAttribute('aria-pressed', 'false');
          expect(button).not.toHaveTextContent('✓');
        }
      });

      it('permite marcar e desmarcar regiões, mas nunca a última', async () => {
        const { user, onOnlineStart } = renderHome();
        await goOnline(user);
        const sa = screen.getByRole('button', { name: rx(pt.region_SA) });
        const eu = screen.getByRole('button', { name: rx(pt.region_EU) });

        // Não pode desmarcar a única região.
        await user.click(sa);
        expect(sa).toHaveAttribute('aria-pressed', 'true');
        expect(storedPrefs().regions).toEqual(['SA']);

        await user.click(eu);
        expect(storedPrefs().regions).toEqual(['SA', 'EU']);

        await user.click(sa);
        expect(sa).toHaveAttribute('aria-pressed', 'false');
        expect(storedPrefs().regions).toEqual(['EU']);

        await user.click(eu);
        expect(eu).toHaveAttribute('aria-pressed', 'true');

        await user.click(primary());
        expect(onOnlineStart).toHaveBeenCalledWith(expect.objectContaining({ regions: ['EU'] }));
      });
    });

    describe('pool de DNA musical', () => {
      it('sem favoritos mostra a dica de pool vazio', async () => {
        const { user } = renderHome();
        await goOnline(user);
        expect(screen.getByText(pt.musicPoolExplain)).toBeInTheDocument();
        expect(screen.getByText(pt.musicPoolEmptyHint)).toBeInTheDocument();
      });

      it('com favoritos mostra no máximo 4 itens, com imagem ou ícone padrão', async () => {
        const { user } = renderHome({
          auth: {
            taste: makeTaste({
              favoriteArtists: [
                makeSource({ id: '1', name: 'Com Imagem', image: 'http://img/1.jpg' }),
                makeSource({ id: '2', name: 'Sem Imagem' }),
                makeSource({ id: '3', name: 'Terceiro' }),
              ],
              favoriteGenres: [
                makeSource({ id: '4', type: 'genre', name: 'Quarto' }),
                makeSource({ id: '5', type: 'genre', name: 'Quinto' }),
              ],
            }),
          },
        });
        await goOnline(user);
        expect(screen.queryByText(pt.musicPoolEmptyHint)).toBeNull();
        expect(screen.getByText('Com Imagem')).toBeInTheDocument();
        expect(screen.getByText('Sem Imagem')).toBeInTheDocument();
        expect(screen.getByText('Terceiro')).toBeInTheDocument();
        expect(screen.getByText('Quarto')).toBeInTheDocument();
        expect(screen.queryByText('Quinto')).toBeNull();
        const withImage = screen.getByText('Com Imagem').parentElement as HTMLElement;
        expect(withImage.querySelector('img')).toHaveAttribute('src', 'http://img/1.jpg');
        const withoutImage = screen.getByText('Sem Imagem').parentElement as HTMLElement;
        expect(withoutImage.querySelector('img')).toBeNull();
        expect(withoutImage).toHaveTextContent('🎵');
      });

      it('o botão de personalizar abre o perfil', async () => {
        const { user } = renderHome();
        await goOnline(user);
        await user.click(screen.getByRole('button', { name: rx(pt.customizeMusicDnaBtn) }));
        expect(screen.getByTestId('profile')).toHaveAttribute('data-open', 'true');
      });
    });

    describe('sala privada', () => {
      const openPrivate = async (user: ReturnType<typeof userEvent.setup>) => {
        await goOnline(user);
        await user.click(screen.getByRole('button', { name: rx(pt.playlist_private) }));
      };

      it('mostra criar/código, o ModePicker em modo duelo e o SourcePicker', async () => {
        const { user } = renderHome();
        await openPrivate(user);
        expect(storedPrefs().onlineQueue).toBe('private');
        expect(screen.getByRole('button', { name: pt.createRoomShort })).toBeInTheDocument();
        expect(screen.getByPlaceholderText(pt.enterCodePlaceholder)).toHaveAttribute('maxLength', '8');
        expect(primary()).toHaveTextContent(pt.createRoomBtn);
        // Coluna 2 vira a de modo de jogo (com restrição de duelo) e coluna 3 o seletor de fontes.
        expect(screen.getByRole('button', { name: pt.mode_survival })).toBeDisabled();
        expect(screen.getByRole('button', { name: pt.mode_complete })).toBeDisabled();
        expect(screen.getByTestId('search-stub')).toBeInTheDocument();
        expect(screen.queryByText(pt.musicPoolExplain)).toBeNull();
      });

      it('criar sala é possível sem escolher fonte e envia payload com preferredSource nulo', async () => {
        const { user, onOnlineStart } = renderHome();
        await openPrivate(user);
        expect(primary()).toBeEnabled();
        await user.click(primary());
        expect(onOnlineStart).toHaveBeenCalledWith({
          kind: 'create_room',
          playlist: 'private',
          regions: ['SA'],
          roomCode: '',
          mode: 'classic',
          difficulty: 'medium',
          questionsCount: 10,
          preferredSource: null,
        });
      });

      it('criar sala usa modo artista quando selecionado, a fonte escolhida e as configurações', async () => {
        const { user, onOnlineStart } = renderHome({ prefs: { difficulty: 'easy', questionsCount: 5 } });
        await openPrivate(user);
        await user.click(screen.getByRole('button', { name: pt.mode_artist }));
        await pickDecade(user);
        await user.click(primary());
        expect(onOnlineStart).toHaveBeenCalledWith({
          kind: 'create_room',
          playlist: 'private',
          regions: ['SA'],
          roomCode: '',
          mode: 'artist',
          difficulty: 'easy',
          questionsCount: 5,
          preferredSource: DECADE_80,
        });
      });

      it('outros modos (ex.: trechos) são enviados como clássico na sala privada', async () => {
        const { user, onOnlineStart } = renderHome();
        await openPrivate(user);
        await user.click(screen.getByRole('button', { name: pt.mode_snippets }));
        await user.click(primary());
        expect(onOnlineStart).toHaveBeenCalledWith(expect.objectContaining({ kind: 'create_room', mode: 'classic' }));
      });

      it('digitar um código troca para entrar, converte para maiúsculas e exige 4+ caracteres', async () => {
        const { user, onOnlineStart } = renderHome();
        await openPrivate(user);
        const input = screen.getByPlaceholderText(pt.enterCodePlaceholder);
        await user.type(input, 'ab1');
        expect(input).toHaveValue('AB1');
        expect(primary()).toHaveTextContent(pt.joinRoomBtn);
        expect(primary()).toBeDisabled();

        await user.type(input, 'c');
        expect(input).toHaveValue('AB1C');
        expect(primary()).toBeEnabled();

        await user.click(primary());
        expect(onOnlineStart).toHaveBeenCalledWith({
          kind: 'join_room',
          playlist: 'private',
          regions: ['SA'],
          roomCode: 'AB1C',
          mode: 'classic',
          difficulty: 'medium',
          questionsCount: 10,
          preferredSource: null,
        });
      });

      it('espaços ao redor do código não contam e são removidos no payload', async () => {
        const { user, onOnlineStart } = renderHome();
        await openPrivate(user);
        const input = screen.getByPlaceholderText(pt.enterCodePlaceholder);
        await user.type(input, '  ab1');
        expect(primary()).toBeDisabled();
        await user.type(input, 'c ');
        expect(primary()).toBeEnabled();
        await user.click(primary());
        expect(onOnlineStart.mock.calls[0][0].roomCode).toBe('AB1C');
      });

      it('focar o campo de código seleciona "entrar" e o botão Criar volta para "criar"', async () => {
        const { user } = renderHome();
        await openPrivate(user);
        expect(primary()).toHaveTextContent(pt.createRoomBtn);
        await user.click(screen.getByPlaceholderText(pt.enterCodePlaceholder));
        expect(primary()).toHaveTextContent(pt.joinRoomBtn);
        expect(primary()).toBeDisabled();
        await user.click(screen.getByRole('button', { name: pt.createRoomShort }));
        expect(primary()).toHaveTextContent(pt.createRoomBtn);
        expect(primary()).toBeEnabled();
      });

      it('sem Supabase configurado abre o modal com a dica', async () => {
        const { user, auth, onOnlineStart } = renderHome({ auth: { isConfigured: false } });
        await openPrivate(user);
        await user.click(primary());
        expect(auth.openAuthModal).toHaveBeenCalledWith('signup', pt.supabaseMissingHint);
        expect(onOnlineStart).not.toHaveBeenCalled();
      });
    });
  });

  describe('entrar na sala de um amigo (callback do perfil)', () => {
    it('muda para online/privada, preenche o código e inicia o join com o payload esperado', async () => {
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
      expect(radio(/Online/)).toHaveAttribute('aria-checked', 'true');
      expect(screen.getByPlaceholderText(pt.enterCodePlaceholder)).toHaveValue('ABCD');
      expect(primary()).toHaveTextContent(pt.joinRoomBtn);
      expect(primary()).toBeEnabled();
    });
  });
});
