import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import RulesModal from '../../src/components/RulesModal';
import { GAME_MODES } from '../../src/types/game';
import { translations, type TranslationKey } from '../../src/i18n/translations';
import { renderWithProviders } from '../helpers/g8-render';

const en = translations.en;

describe('RulesModal', () => {
  it('nao renderiza quando isOpen=false', () => {
    const { container } = renderWithProviders(<RulesModal isOpen={false} onClose={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('abre por padrao (isOpen omitido) com dialogo acessivel e aba "basico" ativa', () => {
    renderWithProviders(<RulesModal onClose={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: 'How to Play' })).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByRole('tab', { name: 'Basics' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Game modes' })).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByText(en.objectiveTitle)).toBeInTheDocument();
    expect(screen.getByText(en.gameObjective)).toBeInTheDocument();
    [en.ruleSpeed, en.ruleCombo, en.ruleDifficulty, en.tip1, en.tip2, en.tip3].forEach((text) =>
      expect(screen.getByText(text)).toBeInTheDocument()
    );
  });

  it('aba de modos lista todos os modos de jogo com descricao', async () => {
    const user = userEvent.setup();
    renderWithProviders(<RulesModal onClose={vi.fn()} />);
    await user.click(screen.getByRole('tab', { name: 'Game modes' }));
    expect(screen.getByRole('tab', { name: 'Game modes' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByText(en.objectiveTitle)).not.toBeInTheDocument();
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(GAME_MODES.length);
    GAME_MODES.forEach((mode, i) => {
      expect(items[i]).toHaveTextContent(en[`mode_${mode}` as TranslationKey]);
      expect(items[i]).toHaveTextContent(en[`mode_${mode}_desc` as TranslationKey]);
    });
  });

  it('aba de extras mostra power-ups e multijogador', async () => {
    const user = userEvent.setup();
    renderWithProviders(<RulesModal onClose={vi.fn()} />);
    await user.click(screen.getByRole('tab', { name: 'Extras' }));
    expect(screen.getByText(en.powerUpsTitle)).toBeInTheDocument();
    expect(screen.getByText(en.multiTitle)).toBeInTheDocument();
    expect(screen.getByText(en.powerUpsRule)).toBeInTheDocument();
    [
      [en.puFifty, '(Q)', en.puFiftyDesc],
      [en.puSkip, '(W)', en.puSkipDesc],
      [en.puTime, '(E)', en.puTimeDesc],
      [en.puDouble, '(R)', en.puDoubleDesc],
    ].forEach(([name, key, desc]) => {
      const li = screen.getByText(name, { selector: 'b' }).closest('li');
      expect(li).toHaveTextContent(`${key}: ${desc}`);
    });
    expect(screen.getByText(`${en.multi_duel}:`, { selector: 'b' }).closest('li')).toHaveTextContent(
      `${en.multi_duel_desc} (${en.duelHint})`
    );
    expect(screen.getByText(`${en.multi_turns}:`, { selector: 'b' }).closest('li')).toHaveTextContent(en.multi_turns_desc);
  });

  it('voltar para a aba basico funciona', async () => {
    const user = userEvent.setup();
    renderWithProviders(<RulesModal onClose={vi.fn()} />);
    await user.click(screen.getByRole('tab', { name: 'Extras' }));
    await user.click(screen.getByRole('tab', { name: 'Basics' }));
    expect(screen.getByText(en.objectiveTitle)).toBeInTheDocument();
  });

  it('reabrir volta para a aba basico', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { rerender } = renderWithProviders(<RulesModal isOpen onClose={onClose} />);
    await user.click(screen.getByRole('tab', { name: 'Extras' }));
    rerender(<RulesModal isOpen={false} onClose={onClose} />);
    rerender(<RulesModal isOpen onClose={onClose} />);
    expect(screen.getByRole('tab', { name: 'Basics' })).toHaveAttribute('aria-selected', 'true');
  });

  it('Escape fecha; outras teclas nao; listener removido ao desmontar', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { unmount } = renderWithProviders(<RulesModal onClose={onClose} />);
    await user.keyboard('x');
    expect(onClose).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
    unmount();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Escape e ignorado quando fechado', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    renderWithProviders(<RulesModal isOpen={false} onClose={onClose} />);
    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('fecha pelo X, pelo botao "Got it!" e pelo fundo, mas nao ao clicar no painel', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    renderWithProviders(<RulesModal onClose={onClose} />);

    await user.click(screen.getByRole('dialog'));
    expect(onClose).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Got it!' }));
    expect(onClose).toHaveBeenCalledTimes(2);

    await user.click(screen.getByRole('dialog').parentElement as HTMLElement);
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});
