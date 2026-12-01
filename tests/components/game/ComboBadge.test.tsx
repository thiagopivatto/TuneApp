import { screen } from '@testing-library/react';
import ComboBadge from '../../../src/components/game/ComboBadge';
import { MAX_COMBO_STREAK } from '../../../src/game/scoring';
import { setReducedMotion } from '../../mocks/motionState';
import { renderWithProviders } from '../../helpers/g8-render';

describe('ComboBadge', () => {
  it('sequencia fria (0): icone neutro, fundo branco e so a contagem', () => {
    renderWithProviders(<ComboBadge streak={0} />);
    const badge = screen.getByLabelText('Combo 0');
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveClass('bg-white');
    expect(screen.getByText('✦')).toBeInTheDocument();
    expect(screen.queryByText(/^x\d/)).not.toBeInTheDocument();
  });

  it('sequencia 1 ainda e fria', () => {
    renderWithProviders(<ComboBadge streak={1} />);
    expect(screen.getByText('✦')).toBeInTheDocument();
    expect(screen.getByLabelText('Combo 1')).toBeInTheDocument();
  });

  it('sequencia quente (2): fogo e fundo laranja, sem multiplicador', () => {
    renderWithProviders(<ComboBadge streak={2} />);
    expect(screen.getByText('🔥')).toBeInTheDocument();
    expect(screen.getByLabelText('Combo 2')).toHaveClass('bg-candy-orange');
    expect(screen.queryByText(/^x\d/)).not.toBeInTheDocument();
  });

  it('mostra a sequencia real, inclusive acima do maximo dos efeitos', () => {
    renderWithProviders(<ComboBadge streak={MAX_COMBO_STREAK + 4} />);
    expect(screen.getByLabelText(`Combo ${MAX_COMBO_STREAK + 4}`)).toBeInTheDocument();
    expect(screen.getByText('🔥')).toBeInTheDocument();
  });

  it('funciona com reduced motion', () => {
    setReducedMotion(true);
    renderWithProviders(<ComboBadge streak={3} />);
    expect(screen.getByLabelText('Combo 3')).toBeInTheDocument();
  });
});
