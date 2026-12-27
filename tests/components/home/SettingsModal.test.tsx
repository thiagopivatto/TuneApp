import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SettingsModal, { MatchSettingsFields } from '../../../src/components/home/SettingsModal';
import type { StoredPrefs } from '../../../src/components/home/prefs';
import { translations } from '../../../src/i18n/translations';
import { renderWithProviders } from '../../helpers/g8-render';

const pt = translations.pt;

const basePrefs: StoredPrefs = {
  arena: 'local',
  onlineQueue: 'duel_1v1',
  onlineTab: 'ranked',
  casualMaxPlayers: 4,
  rankedMode: 'classic',
  regions: ['SA'],
  mode: 'classic',
  difficulty: 'medium',
  questionsCount: 10,
  marathonSeconds: 90,
  multiplayer: 'solo',
  names: ['', ''],
  rankedPlaylist: 'duel_1v1',
  powerUps: false,
  hideCover: false,
  choices: 4,
  snippetStart: 'chorus',
  settingsV: 4,
};

function setup(prefs: Partial<StoredPrefs> = {}, extra: { room?: boolean; open?: boolean } = {}) {
  const onChange = vi.fn();
  const onClose = vi.fn();
  renderWithProviders(
    <SettingsModal
      open={extra.open ?? true}
      onClose={onClose}
      prefs={{ ...basePrefs, ...prefs }}
      onChange={onChange}
      room={extra.room}
    />
  );
  return { onChange, onClose, user: userEvent.setup() };
}

const radio = (name: string | RegExp) => screen.getByRole('radio', { name });

beforeEach(() => {
  localStorage.setItem('language', 'pt');
});

describe('SettingsModal', () => {
  it('fechado nao renderiza nada', () => {
    setup({}, { open: false });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('mostra titulo, modos, dificuldade com descricao/tempo e rodadas', () => {
    setup();
    const dialog = screen.getByRole('dialog', { name: pt.stepSettings });
    expect(within(dialog).getByText(pt.stepMode)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /./ }).length).toBeGreaterThan(5);
    expect(screen.getByText(pt.diff_medium_desc)).toBeInTheDocument();
    expect(screen.queryByText(/por rodada/)).toBeNull();
    expect(radio(pt.diff_medium)).toHaveAttribute('aria-checked', 'true');
    expect(within(screen.getByRole('radiogroup', { name: pt.questionsCount })).getAllByRole('radio').map((r) => r.textContent)).toEqual([
      '5',
      '10',
      '15',
    ]);
    expect(radio('10')).toHaveAttribute('aria-checked', 'true');
  });

  it('a descricao da dificuldade aparece sem o tempo por rodada', () => {
    setup({ mode: 'complete', difficulty: 'easy' });
    expect(screen.getByText(pt.diff_easy_desc)).toBeInTheDocument();
    expect(screen.queryByText(/por rodada/)).toBeNull();
  });

  it('trocar modo, dificuldade e rodadas repassa o patch', async () => {
    const { onChange, user } = setup();
    await user.click(screen.getByRole('button', { name: new RegExp(pt.mode_snippets) }));
    expect(onChange).toHaveBeenLastCalledWith({ mode: 'snippets' });
    await user.click(radio(pt.diff_hard));
    expect(onChange).toHaveBeenLastCalledWith({ difficulty: 'hard' });
    await user.click(radio('15'));
    expect(onChange).toHaveBeenLastCalledWith({ questionsCount: 15 });
  });

  it('esconde o numero de rodadas na sobrevivencia', () => {
    setup({ mode: 'survival' });
    expect(screen.queryByRole('radiogroup', { name: pt.questionsCount })).toBeNull();
  });

  it('na maratona mostra o relogio e troca a duracao', async () => {
    const { onChange, user } = setup({ mode: 'marathon', marathonSeconds: 90 });
    expect(screen.getByText(new RegExp(`${pt.diff_medium_desc} · 90s no relógio`))).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup', { name: pt.questionsCount })).toBeNull();
    await user.click(radio('120s'));
    expect(onChange).toHaveBeenLastCalledWith({ marathonSeconds: 120 });
  });

  it('solo nao mostra os nomes dos jogadores', () => {
    setup();
    expect(screen.queryByLabelText(pt.player1)).toBeNull();
  });

  it('no versus mostra dois campos de nome (14 caracteres) e repassa o que e digitado', async () => {
    const { onChange, user } = setup({ multiplayer: 'duel', names: ['Ana', ''] });
    const p1 = screen.getByLabelText(pt.player1);
    const p2 = screen.getByLabelText(pt.player2);
    expect(p1).toHaveAttribute('maxLength', '14');
    expect(p1).toHaveValue('Ana');
    expect(p2).toHaveAttribute('placeholder', pt.player2);
    await user.type(p2, 'B');
    expect(onChange).toHaveBeenLastCalledWith({ names: ['Ana', 'B'] });
    await user.type(p1, 'x');
    expect(onChange).toHaveBeenLastCalledWith({ names: ['Anax', ''] });
  });

  it('no versus os modos indisponiveis ficam desabilitados', () => {
    setup({ multiplayer: 'duel' });
    expect(screen.getByRole('button', { name: new RegExp(pt.mode_survival) })).toBeDisabled();
    expect(screen.queryByRole('button', { name: new RegExp(pt.mode_complete) })).toBeNull();
  });

  it('sala privada: so classico e artista, sem nomes locais', () => {
    setup({ multiplayer: 'duel', mode: 'snippets' }, { room: true });
    expect(screen.getByRole('button', { name: new RegExp(pt.mode_classic) })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: new RegExp(pt.mode_artist) })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByRole('button', { name: new RegExp(pt.mode_survival) })).toBeNull();
    expect(screen.queryByLabelText(pt.player1)).toBeNull();
  });

  it('sala privada com modo artista mantem artista ativo', () => {
    setup({ mode: 'artist' }, { room: true });
    expect(screen.getByRole('button', { name: new RegExp(pt.mode_artist) })).toHaveAttribute('aria-pressed', 'true');
  });

  it('o botao Concluir fecha o modal', async () => {
    const { onClose, user } = setup();
    await user.click(screen.getByRole('button', { name: pt.saveSettings }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('fill e hideMode mudam o layout e escondem o seletor de modo', () => {
    const onChange = vi.fn();
    renderWithProviders(
      <MatchSettingsFields prefs={basePrefs} onChange={onChange} fill hideMode hideNames />
    );
    expect(screen.queryByText(pt.stepMode)).toBeNull();
    expect(screen.getByText(pt.difficulty)).toBeInTheDocument();
  });

  it('fill sem hideMode estica o seletor de modo', () => {
    renderWithProviders(<MatchSettingsFields prefs={basePrefs} onChange={vi.fn()} fill />);
    expect(screen.getByText(pt.stepMode)).toBeInTheDocument();
  });
});

