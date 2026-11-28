import { fireEvent, render, screen } from '@testing-library/react';
import HudPill from '../../../src/components/game/HudPill';
import QuitButton from '../../../src/components/game/QuitButton';
import { renderWithProviders } from '../../helpers/g8-render';

describe('HudPill', () => {
  it('renderiza o conteudo numa pilula branca e repassa atributos e classe extra', () => {
    render(
      <HudPill className="extra" data-testid="pill">
        Round 1/3
      </HudPill>
    );
    const pill = screen.getByTestId('pill');
    expect(pill).toHaveTextContent('Round 1/3');
    expect(pill).toHaveClass('rounded-full', 'bg-white', 'extra');
  });

  it('classe extra e opcional', () => {
    render(<HudPill>Oi</HudPill>);
    expect(screen.getByText('Oi')).toHaveClass('rounded-full');
  });
});

describe('QuitButton', () => {
  it('botao com nome acessivel "Quit", alvo de toque de 44px e clique', () => {
    const onClick = vi.fn();
    renderWithProviders(<QuitButton onClick={onClick} />);
    const button = screen.getByRole('button', { name: 'Quit' });
    expect(button).toHaveStyle({ minHeight: '44px', minWidth: '44px' });
    expect(button).toHaveTextContent('←');
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
