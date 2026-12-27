import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import VolumeControl from '../../src/components/VolumeControl';
import { audioEngine } from '../../src/audio/audioEngine';
import { renderWithProviders } from '../helpers/g8-render';

function getSlider(): HTMLInputElement {
  return screen.getByRole('slider') as HTMLInputElement;
}

describe('VolumeControl', () => {
  it('mostra ganho cheio e nao aplica o volume salvo', () => {
    localStorage.setItem('volume', '40');
    localStorage.setItem('isMuted', 'true');
    renderWithProviders(<VolumeControl />);
    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(getSlider().value).toBe('100');
    expect(screen.getByRole('button', { name: 'Volume' })).toHaveTextContent('🔊');
    expect(localStorage.getItem('volume')).toBe('40');
    expect(localStorage.getItem('isMuted')).toBe('true');
  });

  it('mover o slider grava e muda o ganho do motor', () => {
    const setVolume = vi.spyOn(audioEngine, 'setVolume');
    localStorage.setItem('volume', '70');
    renderWithProviders(<VolumeControl />);
    fireEvent.change(getSlider(), { target: { value: '25' } });
    expect(screen.getByText('25%')).toBeInTheDocument();
    expect(localStorage.getItem('volume')).toBe('25');
    expect(setVolume).toHaveBeenCalledWith(25, false);
  });

  it('o botao de mudo grava isMuted', async () => {
    const user = userEvent.setup();
    renderWithProviders(<VolumeControl />);
    await user.click(screen.getByRole('button', { name: 'Volume' }));
    expect(localStorage.getItem('isMuted')).toBe('true');
    expect(screen.getByText('0%')).toBeInTheDocument();
  });

  it('tirar o mudo com volume cheio so desliga o mudo', async () => {
    const user = userEvent.setup();
    renderWithProviders(<VolumeControl />);
    const mute = screen.getByRole('button', { name: 'Volume' });
    await user.click(mute);
    await user.click(mute);
    expect(localStorage.getItem('isMuted')).toBe('false');
    expect(screen.getByText('100%')).toBeInTheDocument();
  });

  it('tirar o mudo com volume zero volta para 50', async () => {
    const user = userEvent.setup();
    renderWithProviders(<VolumeControl />);
    fireEvent.change(getSlider(), { target: { value: '0' } });
    expect(screen.getByText('0%')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Volume' }));
    expect(localStorage.getItem('isMuted')).toBe('false');
    expect(localStorage.getItem('volume')).toBe('50');
    expect(screen.getByText('50%')).toBeInTheDocument();
  });
});
