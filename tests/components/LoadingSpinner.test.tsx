import { render, screen } from '@testing-library/react';
import LoadingSpinner from '../../src/components/LoadingSpinner';

describe('LoadingSpinner', () => {
  it('usa o tamanho medio por padrao', () => {
    const { container } = render(<LoadingSpinner />);
    expect(container.firstElementChild).toHaveClass('w-10', 'h-10');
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
});
