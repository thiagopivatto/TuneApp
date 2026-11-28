import { fireEvent, screen } from '@testing-library/react';
import QuitDialog from '../../../src/components/game/QuitDialog';
import { renderWithProviders } from '../../helpers/g8-render';

function setup(open = true) {
  const onContinue = vi.fn();
  const onQuit = vi.fn();
  const utils = renderWithProviders(<QuitDialog open={open} onContinue={onContinue} onQuit={onQuit} />);
  return { ...utils, onContinue, onQuit };
}

describe('QuitDialog', () => {
  it('fechado nao renderiza nada', () => {
    setup(false);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('aberto mostra o dialogo acessivel com Continuar e Sair', () => {
    const { onContinue, onQuit } = setup();
    const dialog = screen.getByRole('dialog', { name: 'Quit Game?' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(onContinue).toHaveBeenCalledTimes(1);
    expect(onQuit).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Quit' }));
    expect(onQuit).toHaveBeenCalledTimes(1);
  });

  it('Esc e o botao X do modal continuam o jogo', () => {
    const { onContinue } = setup();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onContinue).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(onContinue).toHaveBeenCalledTimes(2);
  });
});
