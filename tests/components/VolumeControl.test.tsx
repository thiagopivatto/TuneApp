import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import VolumeControl from '../../src/components/VolumeControl';
import { audioEngine } from '../../src/audio/audioEngine';
import { renderWithProviders } from '../helpers/g8-render';

function getSlider(): HTMLInputElement {
  return screen.getByRole('slider') as HTMLInputElement;
}

function muteButton(): HTMLElement {
  return screen.getByRole('button', { name: 'Volume' });
}

function hasMutedIcon(): boolean {
  return muteButton().textContent === '🔇';
}

describe('VolumeControl', () => {
  it('mostra o volume salvo, o slider sincronizado e o alto-falante', () => {
    localStorage.setItem('volume', '40');
    renderWithProviders(<VolumeControl />);
    expect(screen.getByText('40%')).toBeInTheDocument();
    expect(getSlider().value).toBe('40');
    expect(hasMutedIcon()).toBe(false);
  });

  it('mover o slider atualiza o volume, persiste no localStorage e informa o audioEngine', () => {
    const setVolume = vi.spyOn(audioEngine, 'setVolume');
    renderWithProviders(<VolumeControl />);
    fireEvent.change(getSlider(), { target: { value: '25' } });
    expect(screen.getByText('25%')).toBeInTheDocument();
    expect(localStorage.getItem('volume')).toBe('25');
    expect(localStorage.getItem('isMuted')).toBe('false');
    expect(setVolume).toHaveBeenLastCalledWith(25, false);
  });

  it('levar o slider a 0 silencia automaticamente e mostra o icone mudo', () => {
    renderWithProviders(<VolumeControl />);
    fireEvent.change(getSlider(), { target: { value: '0' } });
    expect(screen.getByText('0%')).toBeInTheDocument();
    expect(localStorage.getItem('volume')).toBe('0');
    expect(localStorage.getItem('isMuted')).toBe('true');
    expect(hasMutedIcon()).toBe(true);
  });

  it('subir o slider depois de silenciado remove o mudo', () => {
    localStorage.setItem('isMuted', 'true');
    renderWithProviders(<VolumeControl />);
    expect(screen.getByText('0%')).toBeInTheDocument();
    fireEvent.change(getSlider(), { target: { value: '60' } });
    expect(screen.getByText('60%')).toBeInTheDocument();
    expect(localStorage.getItem('isMuted')).toBe('false');
    expect(hasMutedIcon()).toBe(false);
  });

  it('botao de alto-falante alterna mudo preservando o volume anterior', async () => {
    const user = userEvent.setup();
    renderWithProviders(<VolumeControl />);

    await user.click(muteButton());
    expect(localStorage.getItem('isMuted')).toBe('true');
    expect(localStorage.getItem('volume')).toBe('100');
    expect(screen.getByText('0%')).toBeInTheDocument();
    expect(hasMutedIcon()).toBe(true);

    await user.click(muteButton());
    expect(localStorage.getItem('isMuted')).toBe('false');
    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(hasMutedIcon()).toBe(false);
  });

  it('reativar o som com volume 0 restaura 50%', async () => {
    const user = userEvent.setup();
    localStorage.setItem('volume', '0');
    localStorage.setItem('isMuted', 'true');
    renderWithProviders(<VolumeControl />);
    await user.click(muteButton());
    expect(screen.getByText('50%')).toBeInTheDocument();
    expect(localStorage.getItem('volume')).toBe('50');
    expect(localStorage.getItem('isMuted')).toBe('false');
  });

  it('com volume 0 sem mudo mostra icone mudo e o clique silencia', async () => {
    const user = userEvent.setup();
    localStorage.setItem('volume', '0');
    localStorage.setItem('isMuted', 'false');
    renderWithProviders(<VolumeControl />);
    expect(hasMutedIcon()).toBe(true);
    await user.click(muteButton());
    expect(localStorage.getItem('isMuted')).toBe('true');
  });
});
