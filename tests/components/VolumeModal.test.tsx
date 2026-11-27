import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import VolumeModal from '../../src/components/VolumeModal';
import { audioEngine } from '../../src/audio/audioEngine';
import { renderWithProviders } from '../helpers/g8-render';

const MUTED_ICON_PATH = 'M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2';

function getSlider(): HTMLInputElement {
  return screen.getByRole('slider') as HTMLInputElement;
}

function hasMutedIcon(): boolean {
  return Boolean(screen.getByRole('button', { name: 'Volume' }).querySelector(`path[d="${MUTED_ICON_PATH}"]`));
}

describe('VolumeModal', () => {
  it('nao renderiza nada quando fechado', () => {
    const { container } = renderWithProviders(<VolumeModal isOpen={false} onClose={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('mostra titulo, descricoes, volume salvo e slider sincronizado', () => {
    localStorage.setItem('volume', '40');
    renderWithProviders(<VolumeModal isOpen onClose={vi.fn()} />);
    expect(screen.getByText('Volume Settings')).toBeInTheDocument();
    expect(screen.getByText('Adjust the volume for song previews and sound effects.')).toBeInTheDocument();
    expect(screen.getByText('Click the speaker icon to quickly mute or unmute.')).toBeInTheDocument();
    expect(screen.getByText('40%')).toBeInTheDocument();
    expect(getSlider().value).toBe('40');
    expect(hasMutedIcon()).toBe(false);
  });

  it('mover o slider atualiza o volume, persiste no localStorage e informa o audioEngine', () => {
    const setVolume = vi.spyOn(audioEngine, 'setVolume');
    renderWithProviders(<VolumeModal isOpen onClose={vi.fn()} />);
    fireEvent.change(getSlider(), { target: { value: '25' } });
    expect(screen.getByText('25%')).toBeInTheDocument();
    expect(localStorage.getItem('volume')).toBe('25');
    expect(localStorage.getItem('isMuted')).toBe('false');
    expect(setVolume).toHaveBeenLastCalledWith(25, false);
  });

  it('levar o slider a 0 silencia automaticamente e mostra o icone mudo', () => {
    renderWithProviders(<VolumeModal isOpen onClose={vi.fn()} />);
    fireEvent.change(getSlider(), { target: { value: '0' } });
    expect(screen.getByText('0%')).toBeInTheDocument();
    expect(localStorage.getItem('volume')).toBe('0');
    expect(localStorage.getItem('isMuted')).toBe('true');
    expect(hasMutedIcon()).toBe(true);
  });

  it('subir o slider depois de silenciado remove o mudo', () => {
    localStorage.setItem('isMuted', 'true');
    renderWithProviders(<VolumeModal isOpen onClose={vi.fn()} />);
    expect(screen.getByText('0%')).toBeInTheDocument();
    fireEvent.change(getSlider(), { target: { value: '60' } });
    expect(screen.getByText('60%')).toBeInTheDocument();
    expect(localStorage.getItem('isMuted')).toBe('false');
    expect(hasMutedIcon()).toBe(false);
  });

  it('botao de alto-falante alterna mudo preservando o volume anterior', async () => {
    const user = userEvent.setup();
    renderWithProviders(<VolumeModal isOpen onClose={vi.fn()} />);
    const toggle = screen.getByRole('button', { name: 'Volume' });

    await user.click(toggle);
    expect(localStorage.getItem('isMuted')).toBe('true');
    expect(localStorage.getItem('volume')).toBe('70');
    expect(screen.getByText('0%')).toBeInTheDocument();
    expect(hasMutedIcon()).toBe(true);

    await user.click(toggle);
    expect(localStorage.getItem('isMuted')).toBe('false');
    expect(screen.getByText('70%')).toBeInTheDocument();
    expect(hasMutedIcon()).toBe(false);
  });

  it('reativar o som com volume 0 restaura 50%', async () => {
    const user = userEvent.setup();
    localStorage.setItem('volume', '0');
    localStorage.setItem('isMuted', 'true');
    renderWithProviders(<VolumeModal isOpen onClose={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Volume' }));
    expect(screen.getByText('50%')).toBeInTheDocument();
    expect(localStorage.getItem('volume')).toBe('50');
    expect(localStorage.getItem('isMuted')).toBe('false');
  });

  it('com volume 0 sem mudo mostra icone mudo e o clique silencia', async () => {
    const user = userEvent.setup();
    localStorage.setItem('volume', '0');
    localStorage.setItem('isMuted', 'false');
    renderWithProviders(<VolumeModal isOpen onClose={vi.fn()} />);
    expect(hasMutedIcon()).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Volume' }));
    expect(localStorage.getItem('isMuted')).toBe('true');
  });

  it('Escape fecha; outras teclas nao', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    renderWithProviders(<VolumeModal isOpen onClose={onClose} />);
    await user.keyboard('a');
    expect(onClose).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Escape nao dispara onClose quando fechado e o listener e removido ao desmontar', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { rerender, unmount } = renderWithProviders(<VolumeModal isOpen={false} onClose={onClose} />);
    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();

    rerender(<VolumeModal isOpen onClose={onClose} />);
    unmount();
    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('fecha pelo fundo, pelo X e pelo botao concluir, mas nao ao clicar dentro do painel', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    renderWithProviders(<VolumeModal isOpen onClose={onClose} />);

    await user.click(screen.getByText('Volume Settings'));
    expect(onClose).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(onClose).toHaveBeenCalledTimes(2);

    const backdrop = screen.getByText('Volume Settings').closest('.fixed') as HTMLElement;
    await user.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});
