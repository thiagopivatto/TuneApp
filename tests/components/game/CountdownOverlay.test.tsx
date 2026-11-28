import { render, screen } from '@testing-library/react';
import CountdownOverlay from '../../../src/components/game/CountdownOverlay';
import { setReducedMotion } from '../../mocks/motionState';

function setup(overrides: Partial<React.ComponentProps<typeof CountdownOverlay>> = {}) {
  return render(<CountdownOverlay title="Classic" subtitle="Guess the song" count={3} goLabel="GO!" {...overrides} />);
}

describe('CountdownOverlay', () => {
  it('mostra titulo, descricao, numero e dica', () => {
    setup({ hint: 'Use keys 1-4' });
    expect(screen.getByText('Classic')).toBeInTheDocument();
    expect(screen.getByText('Guess the song')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('Use keys 1-4')).toBeInTheDocument();
  });

  it('em zero mostra o texto de largada', () => {
    setup({ count: 0 });
    expect(screen.getByText('GO!')).toBeInTheDocument();
    expect(screen.queryByText('0')).not.toBeInTheDocument();
  });

  it('sem dica nao renderiza o paragrafo extra', () => {
    const { container } = setup();
    expect(container.querySelectorAll('p')).toHaveLength(1);
  });

  it('desenha o anel animado a cada numero, exceto com reduced motion', () => {
    const first = setup();
    expect(screen.getByTestId('countdown-ring')).toBeInTheDocument();
    first.unmount();

    setReducedMotion(true);
    setup();
    expect(screen.queryByTestId('countdown-ring')).not.toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
  });
});
