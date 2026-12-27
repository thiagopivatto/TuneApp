import { act, fireEvent, screen, within } from '@testing-library/react';
import Search from '../../src/components/Search';
import type { Source } from '../../src/types/game';
import { renderWithProviders } from '../helpers/g8-render';

const { searchCatalog } = vi.hoisted(() => ({ searchCatalog: vi.fn() }));
vi.mock('../../src/services/music', () => ({ searchCatalog }));

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}

function defer<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const artist = (n: number): Source => ({ id: `a${n}`, type: 'artist', name: `Artista ${n}`, image: `a${n}.jpg` });
const playlist = (n: number): Source => ({ id: `p${n}`, type: 'playlist', name: `Playlist ${n}` });

const rect = { left: 100, top: 50, bottom: 90, width: 400, right: 500, height: 40, x: 100, y: 50 };

function setRect(next: Partial<typeof rect>) {
  Object.assign(rect, next);
}

function setup(props: Partial<React.ComponentProps<typeof Search>> = {}) {
  const onSelect = vi.fn();
  const utils = renderWithProviders(<Search onSelect={onSelect} {...props} />);
  const input = screen.getByRole('combobox') as HTMLInputElement;
  return { onSelect, input, ...utils };
}

/** Digita (instantaneamente), espera o debounce de 300ms e deixa as promises resolverem. */
async function search(input: HTMLInputElement, value: string) {
  fireEvent.change(input, { target: { value } });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(300);
  });
}

const dropdown = () => screen.queryByRole('listbox');
const options = () => screen.queryAllByRole('option');

describe('Search', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    setRect({ left: 100, top: 50, bottom: 90, width: 400 });
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
      () => ({ ...rect, toJSON: () => ({}) }) as DOMRect
    );
    searchCatalog.mockReset();
    searchCatalog.mockResolvedValue([artist(1), artist(2)]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('campo e busca com debounce', () => {
    it('renderiza o campo com placeholder acessivel e sem dropdown', () => {
      const { input } = setup();
      expect(input).toHaveAttribute('placeholder', 'Search Artist or Playlist');
      expect(input).toHaveAttribute('aria-label', 'Search Artist or Playlist');
      expect(input).toHaveAttribute('aria-expanded', 'false');
      expect(dropdown()).not.toBeInTheDocument();
    });

    it('busca na hora, com o texto aparado e includePlaylist=true por padrao', async () => {
      const { input } = setup();
      fireEvent.change(input, { target: { value: ' ab ' } });
      expect(input.value).toBe(' ab ');
      expect(searchCatalog).toHaveBeenCalledTimes(1);
      expect(searchCatalog).toHaveBeenCalledWith('ab', true);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
    });

    it('cada letra dispara a busca e vale a ultima', async () => {
      const { input } = setup();
      fireEvent.change(input, { target: { value: 'a' } });
      fireEvent.change(input, { target: { value: 'ab' } });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(searchCatalog).toHaveBeenCalledTimes(2);
      expect(searchCatalog).toHaveBeenLastCalledWith('ab', true);
    });

    it('repassa includePlaylist=false ao servico', async () => {
      const { input } = setup({ includePlaylist: false });
      await search(input, 'rock');
      expect(searchCatalog).toHaveBeenCalledWith('rock', false);
    });

    it('trocar includePlaylist ignora a busca antiga e usa o novo valor nas proximas', async () => {
      const { input, rerender, onSelect } = setup({ includePlaylist: true });
      fireEvent.change(input, { target: { value: 'rock' } });
      expect(searchCatalog).toHaveBeenCalledWith('rock', true);
      rerender(<Search onSelect={onSelect} includePlaylist={false} />);
      await search(input, 'rock2');
      expect(searchCatalog).toHaveBeenLastCalledWith('rock2', false);
    });

    it('desmontar ignora a resposta que chega depois', async () => {
      const pending = defer<Source[]>();
      searchCatalog.mockReturnValueOnce(pending.promise);
      const { input, unmount } = setup();
      fireEvent.change(input, { target: { value: 'ab' } });
      expect(searchCatalog).toHaveBeenCalledTimes(1);
      unmount();
      await act(async () => {
        pending.resolve([artist(1)]);
      });
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });

    it('limpar o campo (ou deixar so espacos) cancela a busca e zera tudo', async () => {
      const { input } = setup();
      await search(input, 'ab');
      expect(options()).toHaveLength(2);

      fireEvent.change(input, { target: { value: 'abc' } });
      fireEvent.change(input, { target: { value: '   ' } });
      expect(dropdown()).not.toBeInTheDocument();
      expect(screen.queryByText(/No results/)).not.toBeInTheDocument();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(searchCatalog).toHaveBeenCalledTimes(2);
    });

    it('limpar o campo durante uma busca em andamento remove o spinner e ignora a resposta', async () => {
      const pending = defer<Source[]>();
      searchCatalog.mockReturnValueOnce(pending.promise);
      const { input } = setup();
      await search(input, 'ab');
      expect(screen.getByText('🎵')).toBeInTheDocument(); // spinner

      fireEvent.change(input, { target: { value: '' } });
      expect(screen.queryByText('🎵')).not.toBeInTheDocument();
      await act(async () => {
        pending.resolve([artist(9)]);
      });
      expect(dropdown()).not.toBeInTheDocument();
    });
  });

  describe('estados de carregamento, vazio e erro', () => {
    it('mostra o spinner enquanto carrega e o esconde ao terminar', async () => {
      const pending = defer<Source[]>();
      searchCatalog.mockReturnValueOnce(pending.promise);
      const { input } = setup();
      await search(input, 'ab');
      expect(screen.getByText('🎵')).toBeInTheDocument();
      expect(screen.queryByText(/No results/)).not.toBeInTheDocument();
      await act(async () => {
        pending.resolve([artist(1)]);
      });
      expect(screen.queryByText('🎵')).not.toBeInTheDocument();
      expect(options()).toHaveLength(1);
    });

    it('mostra "sem resultados" quando a busca volta vazia', async () => {
      searchCatalog.mockResolvedValueOnce([]);
      const { input } = setup();
      await search(input, 'zzz');
      expect(screen.getByText('No results found. Try another search.')).toBeInTheDocument();
      expect(dropdown()).not.toBeInTheDocument();
    });

    it('mostra mensagem de erro quando o servico falha (e nao "sem resultados")', async () => {
      searchCatalog.mockRejectedValueOnce(new Error('boom'));
      const { input } = setup();
      await search(input, 'ab');
      expect(screen.getByText('Could not load this right now. Please try again.')).toBeInTheDocument();
      expect(screen.queryByText(/No results/)).not.toBeInTheDocument();
      expect(screen.queryByText('🎵')).not.toBeInTheDocument();
    });

    it('uma nova busca bem sucedida limpa o erro anterior', async () => {
      searchCatalog.mockRejectedValueOnce(new Error('boom'));
      const { input } = setup();
      await search(input, 'ab');
      expect(screen.getByText(/Could not load/)).toBeInTheDocument();
      await search(input, 'abc');
      expect(screen.queryByText(/Could not load/)).not.toBeInTheDocument();
      expect(options()).toHaveLength(2);
    });

    it('ignora respostas de buscas antigas (sucesso fora de ordem)', async () => {
      const first = defer<Source[]>();
      const second = defer<Source[]>();
      searchCatalog.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
      const { input } = setup();
      await search(input, 'ab');
      await search(input, 'abc');

      await act(async () => {
        first.resolve([artist(1)]);
      });
      expect(dropdown()).not.toBeInTheDocument();
      expect(screen.getByText('🎵')).toBeInTheDocument(); // ainda carregando a ultima

      await act(async () => {
        second.resolve([artist(2), artist(3)]);
      });
      expect(options()).toHaveLength(2);
      expect(screen.queryByText('🎵')).not.toBeInTheDocument();
    });

    it('ignora falhas de buscas antigas', async () => {
      const first = defer<Source[]>();
      const second = defer<Source[]>();
      searchCatalog.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
      const { input } = setup();
      await search(input, 'ab');
      await search(input, 'abc');

      await act(async () => {
        first.reject(new Error('antiga'));
      });
      expect(screen.queryByText(/Could not load/)).not.toBeInTheDocument();
      expect(screen.getByText('🎵')).toBeInTheDocument();

      await act(async () => {
        second.resolve([artist(2)]);
      });
      expect(options()).toHaveLength(1);
    });
  });

  describe('lista de resultados', () => {
    it('renderiza o dropdown em um portal no body com opcoes, imagens e tipos', async () => {
      searchCatalog.mockResolvedValueOnce([artist(1), playlist(1)]);
      const { input, container } = setup();
      await search(input, 'ab');
      const list = screen.getByRole('listbox');
      expect(list.parentElement).toBe(document.body);
      expect(container.contains(list)).toBe(false);
      expect(input).toHaveAttribute('aria-expanded', 'true');

      const [first, second] = options();
      expect(within(first).getByText('Artista 1')).toBeInTheDocument();
      expect(within(first).getByText('Artist')).toBeInTheDocument();
      expect(first.querySelector('img')).toHaveAttribute('src', 'a1.jpg');
      expect(within(second).getByText('Playlist 1')).toBeInTheDocument();
      expect(within(second).getByText('Playlist')).toBeInTheDocument();
      // Sem imagem => marcador musical.
      expect(second.querySelector('img')).toBeNull();
      expect(within(second).getByText('♪')).toBeInTheDocument();
    });

    it('limita a 6 resultados priorizando artistas quando so ha artistas', async () => {
      searchCatalog.mockResolvedValueOnce(Array.from({ length: 9 }, (_, i) => artist(i)));
      const { input } = setup();
      await search(input, 'ab');
      expect(options()).toHaveLength(6);
    });

    it('mistura artistas e playlists reservando ate 2 vagas para playlists', async () => {
      searchCatalog.mockResolvedValueOnce([
        ...Array.from({ length: 8 }, (_, i) => artist(i)),
        ...Array.from({ length: 5 }, (_, i) => playlist(i)),
      ]);
      const { input } = setup();
      await search(input, 'ab');
      const names = options().map((o) => within(o).getByText(/Artista|Playlist/, { selector: 'div.truncate' }).textContent);
      expect(names).toEqual(['Artista 0', 'Artista 1', 'Artista 2', 'Artista 3', 'Playlist 0', 'Playlist 1']);
    });

    it('com poucos artistas completa com mais playlists', async () => {
      searchCatalog.mockResolvedValueOnce([artist(0), artist(1), ...Array.from({ length: 5 }, (_, i) => playlist(i))]);
      const { input } = setup();
      await search(input, 'ab');
      expect(options()).toHaveLength(6);
      const names = options().map((o) => o.querySelector('div.truncate')?.textContent);
      expect(names).toEqual(['Artista 0', 'Artista 1', 'Playlist 0', 'Playlist 1', 'Playlist 2', 'Playlist 3']);
    });

    it('so playlists tambem funciona', async () => {
      searchCatalog.mockResolvedValueOnce([playlist(0), playlist(1)]);
      const { input } = setup();
      await search(input, 'ab');
      expect(options()).toHaveLength(2);
    });

    it('clicar em um item chama onSelect, preenche o campo e fecha a lista', async () => {
      searchCatalog.mockResolvedValueOnce([artist(1), playlist(1)]);
      const { input, onSelect } = setup();
      await search(input, 'ab');
      fireEvent.click(options()[1]);
      expect(onSelect).toHaveBeenCalledTimes(1);
      expect(onSelect).toHaveBeenCalledWith(playlist(1));
      expect(input.value).toBe('Playlist 1');
      expect(dropdown()).not.toBeInTheDocument();
      expect(screen.queryByText(/No results/)).not.toBeInTheDocument();
    });

    it('selecionar ignora a busca que ainda nao voltou', async () => {
      const { input, onSelect } = setup();
      await search(input, 'ab');
      fireEvent.change(input, { target: { value: 'abc' } });
      fireEvent.click(options()[0]);
      expect(onSelect).toHaveBeenCalledTimes(1);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(searchCatalog).toHaveBeenCalledTimes(2);
      expect(dropdown()).not.toBeInTheDocument();
    });

    it('passar o mouse marca o item como ativo', async () => {
      const { input } = setup();
      await search(input, 'ab');
      expect(options().map((o) => o.getAttribute('aria-selected'))).toEqual(['false', 'false']);
      fireEvent.mouseEnter(options()[1]);
      expect(options().map((o) => o.getAttribute('aria-selected'))).toEqual(['false', 'true']);
    });
  });

  describe('teclado', () => {
    beforeEach(() => {
      searchCatalog.mockResolvedValue([artist(1), artist(2), artist(3)]);
    });

    const selected = () => options().map((o) => o.getAttribute('aria-selected'));

    it('ArrowDown percorre os itens ciclicamente e previne o comportamento padrao', async () => {
      const { input } = setup();
      await search(input, 'ab');
      expect(fireEvent.keyDown(input, { key: 'ArrowDown' })).toBe(false);
      expect(selected()).toEqual(['true', 'false', 'false']);
      fireEvent.keyDown(input, { key: 'ArrowDown' });
      fireEvent.keyDown(input, { key: 'ArrowDown' });
      expect(selected()).toEqual(['false', 'false', 'true']);
      fireEvent.keyDown(input, { key: 'ArrowDown' });
      expect(selected()).toEqual(['true', 'false', 'false']);
    });

    it('ArrowUp sem selecao vai ao ultimo; depois sobe e volta ao ultimo ao passar do primeiro', async () => {
      const { input } = setup();
      await search(input, 'ab');
      expect(fireEvent.keyDown(input, { key: 'ArrowUp' })).toBe(false);
      expect(selected()).toEqual(['false', 'false', 'true']);
      fireEvent.keyDown(input, { key: 'ArrowUp' });
      expect(selected()).toEqual(['false', 'true', 'false']);
      fireEvent.keyDown(input, { key: 'ArrowUp' });
      expect(selected()).toEqual(['true', 'false', 'false']);
      fireEvent.keyDown(input, { key: 'ArrowUp' });
      expect(selected()).toEqual(['false', 'false', 'true']);
    });

    it('Enter sem selecao escolhe o primeiro resultado', async () => {
      const { input, onSelect } = setup();
      await search(input, 'ab');
      expect(fireEvent.keyDown(input, { key: 'Enter' })).toBe(false);
      expect(onSelect).toHaveBeenCalledWith(artist(1));
      expect(dropdown()).not.toBeInTheDocument();
    });

    it('Enter com item ativo escolhe esse item', async () => {
      const { input, onSelect } = setup();
      await search(input, 'ab');
      fireEvent.keyDown(input, { key: 'ArrowDown' });
      fireEvent.keyDown(input, { key: 'ArrowDown' });
      fireEvent.keyDown(input, { key: 'Enter' });
      expect(onSelect).toHaveBeenCalledWith(artist(2));
      expect(input.value).toBe('Artista 2');
    });

    it('Escape fecha a lista sem propagar o evento', async () => {
      const parentKeyDown = vi.fn();
      const onSelect = vi.fn();
      const { input } = (() => {
        renderWithProviders(
          <div onKeyDown={parentKeyDown}>
            <Search onSelect={onSelect} />
          </div>
        );
        return { input: screen.getByRole('combobox') as HTMLInputElement };
      })();
      await search(input, 'ab');
      fireEvent.keyDown(input, { key: 'Escape' });
      expect(dropdown()).not.toBeInTheDocument();
      expect(parentKeyDown).not.toHaveBeenCalled();
      expect(input.value).toBe('ab');
    });

    it('outras teclas com a lista aberta nao fazem nada', async () => {
      const { input, onSelect } = setup();
      await search(input, 'ab');
      expect(fireEvent.keyDown(input, { key: 'a' })).toBe(true);
      expect(selected()).toEqual(['false', 'false', 'false']);
      expect(onSelect).not.toHaveBeenCalled();
      expect(options()).toHaveLength(3);
    });

    it('com a lista fechada as teclas sao ignoradas', () => {
      const { input, onSelect } = setup();
      expect(fireEvent.keyDown(input, { key: 'ArrowDown' })).toBe(true);
      expect(fireEvent.keyDown(input, { key: 'Enter' })).toBe(true);
      expect(onSelect).not.toHaveBeenCalled();
    });
  });

  describe('fechar ao clicar fora', () => {
    it('mousedown fora do campo e do dropdown fecha a lista', async () => {
      const { input } = setup();
      await search(input, 'ab');
      fireEvent.mouseDown(document.body);
      expect(dropdown()).not.toBeInTheDocument();
    });

    it('mousedown dentro do campo ou do dropdown mantem a lista', async () => {
      const { input } = setup();
      await search(input, 'ab');
      fireEvent.mouseDown(input);
      expect(dropdown()).toBeInTheDocument();
      fireEvent.mouseDown(options()[0]);
      expect(dropdown()).toBeInTheDocument();
    });

    it('apos fechar, reabrir exige nova busca e o listener e removido ao desmontar', async () => {
      const removeSpy = vi.spyOn(document, 'removeEventListener');
      const { input, unmount } = setup();
      await search(input, 'ab');
      fireEvent.mouseDown(document.body);
      expect(screen.queryByText(/No results/)).not.toBeInTheDocument();
      unmount();
      expect(removeSpy).toHaveBeenCalledWith('mousedown', expect.any(Function));
    });
  });

  describe('posicionamento do dropdown', () => {
    const style = () => (dropdown() as HTMLElement).style;

    it('abre abaixo do campo quando ha espaco (top = bottom + 6)', async () => {
      const { input } = setup();
      await search(input, 'ab');
      expect(style().position).toBe('fixed');
      expect(style().top).toBe('96px');
      expect(style().left).toBe('100px');
      expect(style().width).toBe('400px');
      expect(style().bottom).toBe('');
      expect(style().zIndex).toBe('1000');
    });

    it('abre acima do campo quando falta espaco abaixo e ha mais espaco acima', async () => {
      setRect({ top: 660, bottom: 700, left: 100, width: 400 });
      const { input } = setup();
      await search(input, 'ab');
      // innerHeight 768: bottom = 768 - 660 + 6
      expect(style().bottom).toBe(`${window.innerHeight - 660 + 6}px`);
      expect(style().top).toBe('');
    });

    it('abre abaixo mesmo com pouco espaco se acima ha ainda menos', async () => {
      setRect({ top: 10, bottom: window.innerHeight - 100, left: 100, width: 400 });
      const { input } = setup();
      await search(input, 'ab');
      expect(style().top).toBe(`${window.innerHeight - 100 + 6}px`);
    });

    it('largura minima de 280px e margem de 8px a esquerda', async () => {
      setRect({ left: 0, width: 100 });
      const { input } = setup();
      await search(input, 'ab');
      expect(style().width).toBe('280px');
      expect(style().left).toBe('8px');
    });

    it('largura maxima limitada pela janela e posicao ajustada para nao vazar a direita', async () => {
      setRect({ left: 900, width: 2000 });
      const { input } = setup();
      await search(input, 'ab');
      expect(style().width).toBe(`${window.innerWidth - 16}px`);
      expect(style().left).toBe('8px');

      fireEvent.mouseDown(document.body);
      setRect({ left: 900, width: 300 });
      await search(input, 'abc');
      expect(style().left).toBe(`${window.innerWidth - 300 - 8}px`);
    });

    it('reposiciona ao redimensionar a janela, ao rolar (captura) e ao focar o campo', async () => {
      const { input } = setup();
      await search(input, 'ab');
      expect(style().top).toBe('96px');

      setRect({ top: 100, bottom: 140 });
      act(() => {
        window.dispatchEvent(new Event('resize'));
      });
      expect(style().top).toBe('146px');

      setRect({ top: 200, bottom: 240 });
      act(() => {
        document.body.dispatchEvent(new Event('scroll'));
      });
      expect(style().top).toBe('246px');

      setRect({ top: 300, bottom: 340 });
      act(() => {
        input.focus();
      });
      expect(style().top).toBe('346px');
    });

    it('focar o campo com a lista aberta recalcula a posicao', async () => {
      const { input } = setup();
      await search(input, 'ab');
      setRect({ top: 80, bottom: 120 });
      act(() => {
        input.focus();
      });
      expect(Element.prototype.getBoundingClientRect).toHaveBeenCalled();
    });

    it('focar o campo com a lista fechada nao calcula posicao', () => {
      const { input } = setup();
      act(() => {
        input.focus();
      });
      expect(Element.prototype.getBoundingClientRect).not.toHaveBeenCalled();
    });

    it('remove os listeners de resize/scroll quando a lista fecha', async () => {
      const removeSpy = vi.spyOn(window, 'removeEventListener');
      const { input } = setup();
      await search(input, 'ab');
      fireEvent.mouseDown(document.body);
      expect(removeSpy).toHaveBeenCalledWith('resize', expect.any(Function));
      expect(removeSpy).toHaveBeenCalledWith('scroll', expect.any(Function), true);
    });
  });
});
