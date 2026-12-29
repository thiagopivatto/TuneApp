import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SettingsCard from '../../../src/components/home/SettingsCard';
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

function setup(
  prefs: Partial<StoredPrefs> = {},
  extra: {
    room?: boolean;
    lobbyEdit?: boolean;
    wide?: boolean;
    summary?: string;
    hasSource?: boolean;
    collapsible?: boolean;
    open?: boolean;
    stacked?: boolean;
    bare?: boolean;
  } = {}
) {
  const onChange = vi.fn();
  const onDetails = vi.fn();
  const onToggle = vi.fn();
  renderWithProviders(
    <SettingsCard
      prefs={{ ...basePrefs, ...prefs }}
      onChange={onChange}
      room={extra.room ?? false}
      lobbyEdit={extra.lobbyEdit ?? false}
      wide={extra.wide ?? false}
      summary={extra.summary}
      hasSource={extra.hasSource}
      onDetails={onDetails}
      collapsible={extra.collapsible}
      open={extra.open}
      onToggle={onToggle}
      stacked={extra.stacked}
      bare={extra.bare}
    />
  );
  return { onChange, onDetails, onToggle, user: userEvent.setup() };
}

beforeEach(() => {
  localStorage.setItem('language', 'pt');
});

describe('SettingsCard', () => {
  it('troca dificuldade, rodadas e alternativas', async () => {
    const { onChange, user } = setup();
    await user.click(screen.getByRole('radio', { name: pt.diff_hard }));
    expect(onChange).toHaveBeenLastCalledWith({ difficulty: 'hard' });
    await user.click(within(screen.getByRole('radiogroup', { name: pt.questionsCount })).getByRole('radio', { name: '15' }));
    expect(onChange).toHaveBeenLastCalledWith({ questionsCount: 15 });
    await user.click(within(screen.getByRole('radiogroup', { name: pt.settingChoices })).getByRole('radio', { name: '5' }));
    expect(onChange).toHaveBeenLastCalledWith({ choices: 5 });
    expect(screen.queryByRole('radiogroup', { name: pt.settingSnippetStart })).toBeNull();
    expect(screen.queryByRole('switch', { name: pt.settingCover })).toBeNull();
    expect(screen.getByText(pt.diff_medium_desc)).toBeInTheDocument();
    expect(screen.queryByText(/por rodada/)).toBeNull();
  });

  it('na maratona escolhe o tempo e some o numero de rodadas', async () => {
    const { onChange, user } = setup({ mode: 'marathon' });
    expect(screen.queryByRole('radiogroup', { name: pt.questionsCount })).toBeNull();
    await user.click(screen.getByRole('radio', { name: '120s' }));
    expect(onChange).toHaveBeenLastCalledWith({ marathonSeconds: 120 });
    expect(screen.getByText(pt.marathonClock.replace('{n}', '90'))).toBeInTheDocument();
  });

  it('na sobrevivencia some o numero de rodadas', () => {
    setup({ mode: 'survival' });
    expect(screen.queryByRole('radiogroup', { name: pt.questionsCount })).toBeNull();
    expect(screen.getByRole('radiogroup', { name: pt.difficulty })).toBeInTheDocument();
  });

  it('na sala mostra o teto de jogadores, salvo na edicao do lobby', async () => {
    const { onChange, user } = setup({}, { room: true });
    await user.click(screen.getByRole('radio', { name: pt.casualPlayerOption.replace('{n}', '8') }));
    expect(onChange).toHaveBeenLastCalledWith({ casualMaxPlayers: 8 });
    expect(screen.queryByRole('switch', { name: pt.powerUps })).toBeNull();
  });

  it('na edicao do lobby some o teto de jogadores', () => {
    setup({}, { room: true, lobbyEdit: true });
    expect(screen.queryByRole('radiogroup', { name: pt.casualPlayers })).toBeNull();
  });

  it('liga power-ups', async () => {
    const { onChange, user } = setup();
    await user.click(screen.getByRole('switch', { name: pt.powerUps }));
    expect(onChange).toHaveBeenLastCalledWith({ powerUps: true });
  });

  it('abre os detalhes de power-ups em um popup separado do controle de ativacao', async () => {
    const { user } = setup();
    expect(screen.getAllByRole('button', { name: pt.powerUpsTitle })).toHaveLength(1);
    expect(screen.getByRole('switch', { name: pt.powerUps })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: pt.powerUpsTitle }));
    const dialog = screen.getByRole('dialog', { name: pt.powerUpsTitle });
    expect(within(dialog).getByText(pt.powerUpsRule)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: pt.commonClose }));
    expect(screen.queryByRole('dialog', { name: pt.powerUpsTitle })).toBeNull();
  });
  it('resumo com fonte abre os detalhes', async () => {
    const { onDetails, user } = setup({}, { summary: 'Classico · Queen', hasSource: true });
    expect(screen.getByText('Classico · Queen')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: pt.sourceDetails }));
    expect(onDetails).toHaveBeenCalledTimes(1);
  });

  it('recolhe e expande os ajustes na tela larga', async () => {
    const { onToggle, user } = setup({}, { collapsible: true, open: true, wide: true });
    const toggle = screen.getByRole('button', { name: pt.settingsCollapse });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await user.click(toggle);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('fechado esconde os campos e o botao pede para expandir', () => {
    setup({}, { collapsible: true, open: false });
    expect(screen.getByRole('button', { name: pt.settingsExpand })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('radiogroup', { name: pt.difficulty })).toBeNull();
  });

  it('layout empilhado, sem moldura e tela larga', () => {
    setup({}, { stacked: true, bare: true, wide: true });
    expect(screen.getByRole('radiogroup', { name: pt.difficulty })).toBeInTheDocument();
  });
});
