import { render, screen } from '@testing-library/react';
import FloatingPoints from '../../../src/components/game/FloatingPoints';
import { setReducedMotion } from '../../mocks/motionState';

describe('FloatingPoints', () => {
  it.each([0, -5])('nao renderiza nada quando os pontos sao %i', (points) => {
    const { container } = render(<FloatingPoints resultId={1} points={points} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('mostra os pontos ganhos, sem selo de multiplicador', () => {
    render(<FloatingPoints resultId={1} points={120} />);
    expect(screen.getByText('+120')).toBeInTheDocument();
    expect(screen.queryByText(/^x\d/)).not.toBeInTheDocument();
  });

  it('aplica a classe extra de posicao e fica oculto para leitores de tela', () => {
    const { container } = render(<FloatingPoints resultId={2} points={300} className="extra-pos" />);
    expect(screen.getByText('+300')).toBeInTheDocument();
    expect(container.firstElementChild).toHaveClass('extra-pos');
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
  });

  it('funciona com reduced motion ligado', () => {
    setReducedMotion(true);
    render(<FloatingPoints resultId={3} points={50} />);
    expect(screen.getByText('+50')).toBeInTheDocument();
  });
});
