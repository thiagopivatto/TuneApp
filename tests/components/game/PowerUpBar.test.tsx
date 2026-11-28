import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PowerUpBar, { POWER_UP_KEYS } from '../../../src/components/game/PowerUpBar';
import type { PowerUpType } from '../../../src/types/game';
import { renderWithProviders } from '../../helpers/g8-render';

const allTrue: Record<PowerUpType, boolean> = { fifty: true, skip: true, time: true, double: true };
const oneEach: Record<PowerUpType, number> = { fifty: 1, skip: 1, time: 1, double: 1 };

describe('PowerUpBar', () => {
  it('expõe as teclas de atalho de cada power-up', () => {
    expect(POWER_UP_KEYS).toEqual({ fifty: 'Q', skip: 'W', time: 'E', double: 'R' });
  });

  it('renderiza um botao por power-up com rotulo, contagem, atalho e dica', () => {
    renderWithProviders(<PowerUpBar counts={{ fifty: 2, skip: 0, time: 1, double: 3 }} available={allTrue} doubleActive={false} onUse={vi.fn()} />);
    expect(screen.getByRole('toolbar', { name: 'Power-ups' })).toBeInTheDocument();
    const fifty = screen.getByRole('button', { name: '50/50: 2' });
    expect(fifty).toHaveAttribute('title', 'Removes two wrong options (Q)');
    expect(fifty).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Skip: 0' })).toHaveAttribute('title', 'Swap this song for another one (W)');
    expect(screen.getByRole('button', { name: '+5s: 1' })).toHaveAttribute('title', 'Adds 5 seconds to this round (E)');
    expect(screen.getByRole('button', { name: 'x2: 3' })).toHaveAttribute('title', 'Doubles the points (a wrong answer costs 100) (R)');
  });

  it('chama onUse com o tipo certo ao clicar em um power-up utilizavel', async () => {
    const user = userEvent.setup();
    const onUse = vi.fn();
    renderWithProviders(<PowerUpBar counts={oneEach} available={allTrue} doubleActive={false} onUse={onUse} />);
    await user.click(screen.getByRole('button', { name: 'Skip: 1' }));
    await user.click(screen.getByRole('button', { name: '+5s: 1' }));
    expect(onUse.mock.calls).toEqual([['skip'], ['time']]);
  });

  it('desabilita quando a contagem e zero ou quando nao esta disponivel', async () => {
    const user = userEvent.setup();
    const onUse = vi.fn();
    renderWithProviders(
      <PowerUpBar
        counts={{ fifty: 0, skip: 2, time: 2, double: 2 }}
        available={{ fifty: true, skip: false, time: true, double: true }}
        doubleActive={false}
        onUse={onUse}
      />
    );
    const noCount = screen.getByRole('button', { name: '50/50: 0' });
    const unavailable = screen.getByRole('button', { name: 'Skip: 2' });
    expect(noCount).toBeDisabled();
    expect(unavailable).toBeDisabled();
    expect(noCount).toHaveClass('cursor-not-allowed');
    expect(screen.getByRole('button', { name: '+5s: 2' })).toBeEnabled();
    await user.click(noCount);
    await user.click(unavailable);
    expect(onUse).not.toHaveBeenCalled();
  });

  it('destaca o x2 quando o dobro esta ativo (e somente ele)', () => {
    renderWithProviders(<PowerUpBar counts={oneEach} available={allTrue} doubleActive onUse={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'x2: 1' })).toHaveClass('ring-candy-yellow');
    expect(screen.getByRole('button', { name: 'x2: 1' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Skip: 1' })).not.toHaveClass('ring-candy-yellow');
    expect(screen.getByRole('button', { name: 'Skip: 1' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('botoes redondos e coloridos quando utilizaveis; esmaecidos quando nao', () => {
    renderWithProviders(
      <PowerUpBar
        counts={oneEach}
        available={{ fifty: true, skip: false, time: true, double: true }}
        doubleActive={false}
        onUse={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: '50/50: 1' })).toHaveClass('rounded-full', 'bg-candy-blue');
    expect(screen.getByRole('button', { name: '+5s: 1' })).toHaveClass('bg-candy-green');
    expect(screen.getByRole('button', { name: 'x2: 1' })).toHaveClass('bg-candy-pink');
    expect(screen.getByRole('button', { name: 'Skip: 1' })).toHaveClass('opacity-50');
  });

  it('mostra o contador e a dica de tecla dentro de cada botao', () => {
    renderWithProviders(
      <PowerUpBar counts={{ fifty: 2, skip: 0, time: 1, double: 3 }} available={allTrue} doubleActive={false} onUse={vi.fn()} />
    );
    const fifty = screen.getByRole('button', { name: '50/50: 2' });
    expect(fifty.querySelector('kbd')).toHaveTextContent('Q');
    expect(fifty).toHaveTextContent('2');
    expect(screen.getByRole('button', { name: 'x2: 3' }).querySelector('kbd')).toHaveTextContent('R');
  });
});
