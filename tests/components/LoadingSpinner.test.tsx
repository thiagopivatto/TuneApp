import { render, screen } from '@testing-library/react';
import LoadingSpinner from '../../src/components/LoadingSpinner';
import { setReducedMotion } from '../mocks/motionState';

describe('LoadingSpinner', () => {
  it('usa o tamanho medio por padrao e e decorativo', () => {
    const { container } = render(<LoadingSpinner />);
    expect(container.firstElementChild).toHaveClass('w-10', 'h-10');
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText('🎵')).toBeInTheDocument();
  });

  it.each([
    ['small', 'w-6 h-6'],
    ['medium', 'w-10 h-10'],
    ['large', 'w-16 h-16'],
  ] as const)('aplica as classes do tamanho %s', (size, classes) => {
    const { container } = render(<LoadingSpinner size={size} />);
    classes.split(' ').forEach((cls) => expect(container.firstElementChild).toHaveClass(cls));
  });

  it('usa as cores do tema no anel (sem o visual antigo)', () => {
    const { container } = render(<LoadingSpinner />);
    const ring = container.querySelector('span.rounded-full');
    expect(ring).toHaveClass('border-t-candy-yellow', 'border-r-candy-pink', 'border-b-candy-blue');
  });

  it('renderiza tambem com reduced motion (sem girar)', () => {
    setReducedMotion(true);
    const { container } = render(<LoadingSpinner size="large" />);
    expect(container.querySelector('span.rounded-full')).toBeInTheDocument();
    expect(screen.getByText('🎵')).toBeInTheDocument();
  });
});
