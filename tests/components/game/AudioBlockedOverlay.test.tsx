import { fireEvent, screen } from '@testing-library/react';
import AudioBlockedOverlay from '../../../src/components/game/AudioBlockedOverlay';
import { renderWithProviders } from '../../helpers/g8-render';

describe('AudioBlockedOverlay', () => {
  it('mostra um botao grande que chama onStart', () => {
    const onStart = vi.fn();
    renderWithProviders(<AudioBlockedOverlay onStart={onStart} />);
    const button = screen.getByRole('button', { name: /Click to start the music/ });
    expect(button).toHaveClass('bg-candy-yellow');
    fireEvent.click(button);
    expect(onStart).toHaveBeenCalledTimes(1);
  });
});
