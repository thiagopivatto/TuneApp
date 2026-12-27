import { render } from '@testing-library/react';
import Mark from '../../../src/components/brand/Mark';

describe('Mark', () => {
  it('no tamanho medio mostra o monograma e o nome', () => {
    const { container } = render(<Mark />);
    expect(container.querySelector('svg')).toHaveClass('h-9', 'w-9');
    expect(container).toHaveTextContent('GTT');
    expect(container.querySelector('rect')).toHaveAttribute('fill', '#ffe14a');
  });

  it('no tamanho pequeno esconde o nome', () => {
    const { container } = render(<Mark size="sm" />);
    expect(container.querySelector('svg')).toHaveClass('h-7', 'w-7');
    expect(container).not.toHaveTextContent('GTT');
  });

  it('a variante clara inverte as cores', () => {
    const { container } = render(<Mark light />);
    expect(container.querySelector('rect')).toHaveAttribute('fill', '#1a1033');
    expect(container.querySelector('span.font-display')).toHaveClass('text-white');
  });

  it('tamanho pequeno e claro combina as duas variantes', () => {
    const { container } = render(<Mark size="sm" light />);
    expect(container.querySelector('svg')).toHaveClass('h-7');
    expect(container).not.toHaveTextContent('GTT');
  });
});
