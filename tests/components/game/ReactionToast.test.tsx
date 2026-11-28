import { render, screen } from '@testing-library/react';
import ReactionToast from '../../../src/components/game/ReactionToast';
import { setReducedMotion } from '../../mocks/motionState';

describe('ReactionToast', () => {
  it('sem texto nao renderiza nada', () => {
    const { container } = render(<ReactionToast text="" correct resultId={1} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('acerto: etiqueta verde, decorativa (aria-hidden) e com classe extra', () => {
    const { container } = render(<ReactionToast text="Nice one!" correct resultId={1} className="extra" />);
    expect(screen.getByText('Nice one!')).toHaveClass('bg-candy-green');
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(container.firstElementChild).toHaveClass('extra');
  });

  it('erro: etiqueta vermelha', () => {
    render(<ReactionToast text="Oops!" correct={false} resultId={2} />);
    expect(screen.getByText('Oops!')).toHaveClass('bg-candy-red');
  });

  it('funciona com reduced motion', () => {
    setReducedMotion(true);
    render(<ReactionToast text="Fast!" correct resultId={3} />);
    expect(screen.getByText('Fast!')).toBeInTheDocument();
  });
});
