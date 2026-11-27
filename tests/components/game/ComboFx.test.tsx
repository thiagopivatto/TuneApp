import { render, screen } from '@testing-library/react';
import ComboFx, { ComboFlames, ComboScreenGlow } from '../../../src/components/game/ComboFx';
import { setReducedMotion } from '../../mocks/motionState';
import { renderWithProviders } from '../../helpers/g8-render';

describe('ComboScreenGlow', () => {
  it.each([0, 1, 2])('nao renderiza com sequencia %i (< 3)', (streak) => {
    const { container } = render(<ComboScreenGlow streak={streak} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renderiza o brilho animado a partir da sequencia 3', () => {
    const { container } = render(<ComboScreenGlow streak={3} />);
    const glow = container.firstElementChild as HTMLElement;
    expect(glow).toHaveClass('edge-glow', 'fixed');
    expect(glow).toHaveAttribute('aria-hidden', 'true');
    // multiplicador x2 -> spread 5.4rem, alpha 0.34
    expect(glow.style.boxShadow).toContain('5.4rem');
    const alpha = Number(/rgba\(255, 138, 61, ([\d.]+)\)/.exec(glow.style.boxShadow)?.[1]);
    expect(alpha).toBeCloseTo(0.34, 5);
  });

  it('limita o espalhamento e a opacidade na sequencia maxima', () => {
    const { container } = render(<ComboScreenGlow streak={6} />);
    const glow = container.firstElementChild as HTMLElement;
    // multiplicador x5 -> spread min(9, 9) = 9rem, alpha min(0.6, 0.58) = 0.58
    expect(glow.style.boxShadow).toContain('9rem');
    expect(glow.style.boxShadow).toContain('0.58');
  });

  it('sem animacao (edge-glow) quando reduced motion esta ativo', () => {
    setReducedMotion(true);
    const { container } = render(<ComboScreenGlow streak={4} />);
    expect(container.firstElementChild).not.toHaveClass('edge-glow');
  });
});

describe('ComboFlames', () => {
  it('nao renderiza chamas com sequencia < 3', () => {
    const { container } = render(<ComboFlames streak={2} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renderiza 4 + 2*streak chamas, com posicao, atraso e tamanho calculados', () => {
    const { container } = render(<ComboFlames streak={3} />);
    const flames = container.querySelectorAll<HTMLElement>('.flame');
    expect(flames).toHaveLength(10);
    // i = 0: left 0, delay 0, size 0.6rem
    expect(flames[0].style.left).toBe('0%');
    expect(flames[0].style.animationDelay).toBe('0s');
    expect(flames[0].style.width).toBe('0.6rem');
    // i = 1: left 37 + 1, delay 0.17, size 0.6 + 13 % 5 * 0.15 = 1.05
    expect(flames[1].style.left).toBe('38%');
    expect(flames[1].style.animationDelay).toBe('0.17s');
    expect(parseFloat(flames[1].style.height)).toBeCloseTo(1.05, 5);
  });

  it('limita a 14 chamas e a posicao a 97%', () => {
    const { container } = render(<ComboFlames streak={6} />);
    const flames = container.querySelectorAll<HTMLElement>('.flame');
    expect(flames).toHaveLength(14);
    // i = 8: (296 % 100) + 2 = 98 -> limitado a 97
    expect(flames[8].style.left).toBe('97%');
  });

  it('nao renderiza com reduced motion', () => {
    setReducedMotion(true);
    const { container } = render(<ComboFlames streak={5} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('ComboFx (banner)', () => {
  it.each([0, 1])('nao mostra banner com bannerStreak %i', (bannerStreak) => {
    const { container } = renderWithProviders(<ComboFx bannerKey={1} bannerStreak={bannerStreak} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('mostra o banner "COMBO xN!" com o multiplicador da sequencia', () => {
    renderWithProviders(<ComboFx bannerKey={1} bannerStreak={2} />);
    expect(screen.getByText('COMBO x1.5!')).toBeInTheDocument();
  });

  it('troca o banner conforme a sequencia e funciona com reduced motion', () => {
    setReducedMotion(true);
    const { rerender } = renderWithProviders(<ComboFx bannerKey={1} bannerStreak={4} />);
    expect(screen.getByText('COMBO x3!')).toBeInTheDocument();
    rerender(<ComboFx bannerKey={2} bannerStreak={0} />);
    expect(screen.queryByText(/COMBO/)).not.toBeInTheDocument();
  });
});
