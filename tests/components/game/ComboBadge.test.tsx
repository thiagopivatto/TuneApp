import { screen } from '@testing-library/react';
import ComboBadge from '../../../src/components/game/ComboBadge';
import { MAX_COMBO_STREAK } from '../../../src/game/scoring';
import { setReducedMotion } from '../../mocks/motionState';
import { renderWithProviders } from '../../helpers/g8-render';

describe('ComboBadge', () => {
  it('sequencia fria (0): icone neutro, fundo branco e multiplicador x1', () => {
    renderWithProviders(<ComboBadge streak={0} />);
    const badge = screen.getByLabelText('Combo 0, x1');
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveClass('bg-white');
    expect(screen.getByText('✦')).toBeInTheDocument();
    expect(screen.getByText('x1')).toHaveClass('bg-grape-100');
  });

  it('sequencia 1 ainda e fria', () => {
    renderWithProviders(<ComboBadge streak={1} />);
    expect(screen.getByText('✦')).toBeInTheDocument();
    expect(screen.getByLabelText('Combo 1, x1')).toBeInTheDocument();
  });

  it('sequencia quente (2): fogo, fundo laranja e multiplicador x1.5', () => {
    renderWithProviders(<ComboBadge streak={2} />);
    expect(screen.getByText('🔥')).toBeInTheDocument();
    expect(screen.getByText('x1.5')).toHaveClass('bg-candy-yellow');
    expect(screen.getByLabelText('Combo 2, x1.5')).toHaveClass('bg-candy-orange');
  });

  it('sequencia maxima: fogo e multiplicador maximo', () => {
    renderWithProviders(<ComboBadge streak={MAX_COMBO_STREAK} />);
    expect(screen.getByText('🔥')).toBeInTheDocument();
    expect(screen.getByText('x5')).toBeInTheDocument();
  });

  it('acima do maximo continua limitado ao multiplicador maximo', () => {
    renderWithProviders(<ComboBadge streak={MAX_COMBO_STREAK + 4} />);
    expect(screen.getByText('x5')).toBeInTheDocument();
  });

  it('funciona com reduced motion', () => {
    setReducedMotion(true);
    renderWithProviders(<ComboBadge streak={3} />);
    expect(screen.getByText('x2')).toBeInTheDocument();
  });
});
