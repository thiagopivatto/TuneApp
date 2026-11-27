import { render, screen } from '@testing-library/react';
import FloatingPoints from '../../../src/components/game/FloatingPoints';
import { setReducedMotion } from '../../mocks/motionState';

describe('FloatingPoints', () => {
  it.each([0, -5])('nao renderiza nada quando os pontos sao %i', (points) => {
    const { container } = render(<FloatingPoints resultId={1} points={points} multiplier={1} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('mostra os pontos ganhos sem o selo de multiplicador quando x1', () => {
    render(<FloatingPoints resultId={1} points={120} multiplier={1} />);
    expect(screen.getByText('+120')).toBeInTheDocument();
    expect(screen.queryByText(/^x\d/)).not.toBeInTheDocument();
  });

  it('mostra o selo de multiplicador quando maior que 1 e aplica a classe extra', () => {
    const { container } = render(<FloatingPoints resultId={2} points={300} multiplier={2.5} className="extra-pos" />);
    expect(screen.getByText('+300')).toBeInTheDocument();
    expect(screen.getByText('x2.5')).toBeInTheDocument();
    expect(container.firstElementChild).toHaveClass('extra-pos');
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
  });

  it('funciona com reduced motion ligado', () => {
    setReducedMotion(true);
    render(<FloatingPoints resultId={3} points={50} multiplier={1} />);
    expect(screen.getByText('+50')).toBeInTheDocument();
  });
});
