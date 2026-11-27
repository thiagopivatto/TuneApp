import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PagedGrid from '../../../src/components/home/PagedGrid';

/** ResizeObserver controlável: guarda as instâncias para disparar/observar manualmente. */
class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];
  observed: Element[] = [];
  disconnected = false;
  constructor(public callback: () => void) {
    FakeResizeObserver.instances.push(this);
  }
  observe(element: Element) {
    this.observed.push(element);
  }
  unobserve() {}
  disconnect() {
    this.disconnected = true;
  }
}

const size = { width: 800, height: 200 };
const originalObserver = window.ResizeObserver;

function resizeTo(width: number, height: number) {
  size.width = width;
  size.height = height;
  act(() => {
    FakeResizeObserver.instances.forEach((o) => !o.disconnected && o.callback());
  });
}

beforeEach(() => {
  FakeResizeObserver.instances = [];
  size.width = 800;
  size.height = 200;
  window.ResizeObserver = FakeResizeObserver as unknown as typeof ResizeObserver;
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => size.width });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get: () => size.height });
});

afterEach(() => {
  window.ResizeObserver = originalObserver;
  delete (HTMLElement.prototype as unknown as Record<string, unknown>).clientWidth;
  delete (HTMLElement.prototype as unknown as Record<string, unknown>).clientHeight;
  document.documentElement.style.fontSize = '';
});

const makeItems = (n: number) => Array.from({ length: n }, (_, i) => `item-${i + 1}`);

function renderGrid(count: number, extra: { rowRem?: number; maxCols?: number } = {}) {
  const items = makeItems(count);
  const ui = (list: string[]) => (
    <PagedGrid items={list} getKey={(i) => i} renderItem={(i) => <span data-testid="cell">{i}</span>} {...extra} />
  );
  const view = render(ui(items));
  return { ...view, rerenderWith: (n: number) => view.rerender(ui(makeItems(n))) };
}

const cellTexts = () => screen.queryAllByTestId('cell').map((c) => c.textContent);
const pager = () => screen.queryByText(/^\d+ \/ \d+$/);

describe('PagedGrid', () => {
  it('mostra todos os itens e esconde o paginador quando cabem em uma página', () => {
    renderGrid(3);
    expect(cellTexts()).toEqual(['item-1', 'item-2', 'item-3']);
    expect(pager()).toBeNull();
    expect(screen.queryByLabelText('Next')).toBeNull();
  });

  it('observa o container e desconecta o ResizeObserver ao desmontar', () => {
    const { container, unmount } = renderGrid(2);
    const observer = FakeResizeObserver.instances[0];
    expect(observer.observed).toEqual([container.firstElementChild]);
    unmount();
    expect(observer.disconnected).toBe(true);
  });

  it('pagina o excedente: com 200px e 800px de largura mostra 4 itens por página (2 colunas x 2 linhas)', () => {
    renderGrid(10);
    expect(cellTexts()).toEqual(['item-1', 'item-2', 'item-3', 'item-4']);
    expect(pager()).toHaveTextContent('1 / 3');
  });

  it('usa a altura de cada célula como rowRem - 0.5rem e 2 colunas no grid', () => {
    const { container } = renderGrid(10);
    const grid = container.querySelector('.grid') as HTMLElement;
    expect(grid.style.gridTemplateColumns).toBe('repeat(2, minmax(0, 1fr))');
    expect((grid.firstElementChild as HTMLElement).style.height).toBe('3.7rem');
  });

  it('navega com as setas, respeitando os limites (anterior/próximo desabilitados)', async () => {
    const user = userEvent.setup();
    renderGrid(10);
    const prev = screen.getByLabelText('Previous');
    const next = screen.getByLabelText('Next');
    expect(prev).toBeDisabled();
    expect(next).toBeEnabled();

    await user.click(next);
    expect(pager()).toHaveTextContent('2 / 3');
    expect(cellTexts()).toEqual(['item-5', 'item-6', 'item-7', 'item-8']);
    expect(prev).toBeEnabled();

    await user.click(next);
    expect(pager()).toHaveTextContent('3 / 3');
    expect(cellTexts()).toEqual(['item-9', 'item-10']);
    expect(next).toBeDisabled();

    await user.click(prev);
    expect(pager()).toHaveTextContent('2 / 3');
    await user.click(prev);
    expect(pager()).toHaveTextContent('1 / 3');
    expect(prev).toBeDisabled();
  });

  it('funciona por teclado (Enter/Espaço nos botões focados)', async () => {
    const user = userEvent.setup();
    renderGrid(10);
    screen.getByLabelText('Next').focus();
    await user.keyboard('{Enter}');
    expect(pager()).toHaveTextContent('2 / 3');
    await user.keyboard(' ');
    expect(pager()).toHaveTextContent('3 / 3');
  });

  it('usa 1 coluna quando o container é estreito (< 24rem)', () => {
    size.width = 300;
    const { container } = renderGrid(10);
    const grid = container.querySelector('.grid') as HTMLElement;
    expect(grid.style.gridTemplateColumns).toBe('repeat(1, minmax(0, 1fr))');
    // 200px: (200 - 38.4) / 67.2 => 2 linhas x 1 coluna
    expect(cellTexts()).toEqual(['item-1', 'item-2']);
    expect(pager()).toHaveTextContent('1 / 5');
  });

  it('respeita maxCols e rowRem customizados', () => {
    size.height = 300;
    const { container } = renderGrid(20, { maxCols: 3, rowRem: 5 });
    const grid = container.querySelector('.grid') as HTMLElement;
    expect(grid.style.gridTemplateColumns).toBe('repeat(3, minmax(0, 1fr))');
    expect((grid.firstElementChild as HTMLElement).style.height).toBe('4.5rem');
    // rowPx = 80; (300 - 38.4) / 80 => 3 linhas x 3 colunas = 9 por página
    expect(cellTexts()).toHaveLength(9);
    expect(pager()).toHaveTextContent('1 / 3');
  });

  it('usa a escala de fonte (rem) atual do documento nas medições', () => {
    document.documentElement.style.fontSize = '10px';
    // rem = 10: largura 800 >= 240 => 2 colunas; rowPx = 42; altura 200 => 4 linhas sem paginador => 8 itens
    renderGrid(8);
    expect(cellTexts()).toHaveLength(8);
    expect(pager()).toBeNull();
  });

  it('assume rem = 16 quando o font-size computado não é numérico', () => {
    document.documentElement.style.fontSize = '';
    // rem = 16: largura 800 >= 384 => 2 colunas; rowPx = 67.2 => 2 linhas => 4 itens por página
    renderGrid(5);
    expect(cellTexts()).toHaveLength(4);
    expect(pager()).toHaveTextContent('1 / 2');
  });

  it('garante ao menos uma linha mesmo com container de altura zero', () => {
    size.height = 0;
    renderGrid(5);
    expect(cellTexts()).toEqual(['item-1', 'item-2']);
    expect(pager()).toHaveTextContent('1 / 3');
  });

  it('recalcula o layout quando o ResizeObserver dispara', () => {
    renderGrid(10);
    expect(cellTexts()).toHaveLength(4);
    resizeTo(800, 400);
    // 400px: (400 - 38.4) / 67.2 => 5 linhas x 2 colunas = 10 itens em uma página
    expect(cellTexts()).toHaveLength(10);
    expect(pager()).toBeNull();
    resizeTo(300, 200);
    expect(cellTexts()).toHaveLength(2);
    expect(pager()).toHaveTextContent('1 / 5');
  });

  it('ignora disparos do ResizeObserver sem mudança de tamanho (mantém a página atual)', async () => {
    const user = userEvent.setup();
    renderGrid(10);
    await user.click(screen.getByLabelText('Next'));
    resizeTo(800, 200);
    expect(pager()).toHaveTextContent('2 / 3');
    expect(cellTexts()).toEqual(['item-5', 'item-6', 'item-7', 'item-8']);
  });

  it('volta para a última página válida quando o número de páginas diminui', async () => {
    const user = userEvent.setup();
    renderGrid(10);
    await user.click(screen.getByLabelText('Next'));
    await user.click(screen.getByLabelText('Next'));
    expect(pager()).toHaveTextContent('3 / 3');
    resizeTo(800, 400);
    expect(pager()).toBeNull();
    expect(cellTexts()).toHaveLength(10);
    // Voltando a encolher, a página reinicia no 1 (a página foi limitada a 0).
    resizeTo(800, 200);
    expect(pager()).toHaveTextContent('1 / 3');
    expect(cellTexts()).toEqual(['item-1', 'item-2', 'item-3', 'item-4']);
  });

  it('ajusta a página quando a quantidade de itens diminui', async () => {
    const user = userEvent.setup();
    const { rerenderWith } = renderGrid(10);
    await user.click(screen.getByLabelText('Next'));
    await user.click(screen.getByLabelText('Next'));
    rerenderWith(6);
    expect(pager()).toHaveTextContent('2 / 2');
    expect(cellTexts()).toEqual(['item-5', 'item-6']);
    rerenderWith(2);
    expect(pager()).toBeNull();
    expect(cellTexts()).toEqual(['item-1', 'item-2']);
  });

  it('lida com lista vazia (uma página, sem células nem paginador)', () => {
    renderGrid(0);
    expect(cellTexts()).toEqual([]);
    expect(pager()).toBeNull();
  });
});
