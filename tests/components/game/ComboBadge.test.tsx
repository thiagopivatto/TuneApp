import { screen } from '@testing-library/react';
import ComboBadge from '../../../src/components/game/ComboBadge';
import { MAX_COMBO_STREAK } from '../../../src/game/scoring';
import { setReducedMotion } from '../../mocks/motionState';
import { renderWithProviders } from '../../helpers/g8-render';

describe('ComboBadge', () => {
  it('sequencia fria (0): icone neutro e multiplicador x1', () => {
    renderWithProviders(<ComboBadge streak={0} />);
    expect(screen.getByLabelText('Combo 0, x1')).toBeInTheDocument();
    expect(screen.getByText('✦')).toBeInTheDocument();
    expect(screen.getByText('x1')).toHaveClass('bg-[#ffffff15]');
    expect(screen.getByLabelText('Combo 0, x1')).toHaveClass('bg-[#ffffff08]');
  });

  it('sequencia 1 ainda e fria', () => {
    renderWithProviders(<ComboBadge streak={1} />);
    expect(screen.getByText('✦')).toBeInTheDocument();
    expect(screen.getByText('Combo 1')).toBeInTheDocument();
  });

  it('sequencia quente (2): fogo e multiplicador x1.5', () => {
    renderWithProviders(<ComboBadge streak={2} />);
    expect(screen.getByText('🔥')).toBeInTheDocument();
    expect(screen.getByText('x1.5')).toHaveClass('bg-[#ffd166]');
    expect(screen.getByLabelText('Combo 2, x1.5')).toHaveClass('bg-[#ff8a3d22]');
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
