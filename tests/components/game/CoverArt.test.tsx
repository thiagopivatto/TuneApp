import { render, screen } from '@testing-library/react';
import CoverArt from '../../../src/components/game/CoverArt';
import { setReducedMotion } from '../../mocks/motionState';

vi.mock('../../../src/components/game/AudioVisualizer', () => ({
  default: ({ active }: { active: boolean }) => <div data-testid="visualizer" data-active={String(active)} />,
}));

function setup(overrides: Partial<React.ComponentProps<typeof CoverArt>> = {}) {
  return render(<CoverArt src="https://cdn.test/c.jpg" blurPx={12} roundKey="r1" visualizerActive {...overrides} />);
}

describe('CoverArt', () => {
  it('mostra a capa quadrada e decorativa com o desfoque recebido', () => {
    const { container } = setup({ blurPx: 18 });
    const img = container.querySelector('img')!;
    expect(img).toHaveAttribute('src', 'https://cdn.test/c.jpg');
    expect(img).toHaveAttribute('aria-hidden', 'true');
    expect(img.style.filter).toBe('blur(18px)');
    // Quadrado limitado pela menor dimensao disponivel (altura ou largura).
    expect(container.querySelector('.aspect-square')!.className).toContain('w-[min(100cqw,100cqh)]');
  });

  it('desfoque negativo vira 0 (capa nitida)', () => {
    const { container } = setup({ blurPx: -5 });
    expect(container.querySelector('img')!.style.filter).toBe('blur(0px)');
  });

  it('repassa a atividade ao visualizador e renderiza filhos sobre a capa', () => {
    setup({ visualizerActive: false, children: <span>chamas</span> });
    expect(screen.getByTestId('visualizer')).toHaveAttribute('data-active', 'false');
    expect(screen.getByText('chamas')).toBeInTheDocument();
  });

  it('funciona com reduced motion', () => {
    setReducedMotion(true);
    const { container } = setup();
    expect(container.querySelector('img')).toBeInTheDocument();
  });
});
