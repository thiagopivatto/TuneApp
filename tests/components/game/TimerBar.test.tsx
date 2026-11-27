import { render, screen } from '@testing-library/react';
import TimerBar from '../../../src/components/game/TimerBar';
import { renderWithProviders, createRafQueue } from '../../helpers/g8-render';

type Props = React.ComponentProps<typeof TimerBar>;

describe('TimerBar', () => {
  let raf: ReturnType<typeof createRafQueue>;
  let elapsed: number;
  const getElapsed = vi.fn(() => elapsed);

  function setup(props: Partial<Props> = {}) {
    const full: Props = { getElapsed, limitMs: 10000, buffering: false, running: true, ...props };
    const utils = renderWithProviders(<TimerBar {...full} />);
    const root = utils.container.firstElementChild as HTMLElement;
    const bar = screen.getByRole('progressbar').firstElementChild as HTMLElement;
    const text = () => root.querySelector('span.font-extrabold') as HTMLElement;
    return { ...utils, full, root, bar, text };
  }

  beforeEach(() => {
    raf = createRafQueue();
    raf.install();
    elapsed = 0;
  });

  it('estado inicial: 00.000, nivel ok, barra vazia e limite exibido', () => {
    const { root, bar, text } = setup();
    expect(text()).toHaveTextContent('00.000');
    expect(root).toHaveAttribute('data-level', 'ok');
    expect(bar.style.width).toBe('0%');
    expect(screen.getByText('/ 10.000s')).toHaveAttribute('aria-label', 'limit 10.000s');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-label', 'limit');
  });

  it('a cada frame atualiza texto e largura direto no DOM e reagenda', () => {
    const { text, bar } = setup();
    elapsed = 2500;
    raf.step();
    expect(text()).toHaveTextContent('02.500');
    expect(bar.style.width).toBe('25%');
    expect(raf.pending).toBe(1);
    elapsed = 3482;
    raf.step();
    expect(text()).toHaveTextContent('03.482');
  });

  it('nivel ok ate metade do tempo (inclusive), warn depois, danger nos ultimos 3s', () => {
    const { root } = setup();
    elapsed = 5000; // ratio = 0.5 exatamente => ok
    raf.step();
    expect(root).toHaveAttribute('data-level', 'ok');
    elapsed = 5001;
    raf.step();
    expect(root).toHaveAttribute('data-level', 'warn');
    elapsed = 6999; // faltam 3001ms
    raf.step();
    expect(root).toHaveAttribute('data-level', 'warn');
    elapsed = 7000; // faltam 3000ms
    raf.step();
    expect(root).toHaveAttribute('data-level', 'danger');
  });

  it('volta ao nivel ok quando o cronometro e reiniciado', () => {
    const { root } = setup();
    elapsed = 9000;
    raf.step();
    expect(root).toHaveAttribute('data-level', 'danger');
    elapsed = 100;
    raf.step();
    expect(root).toHaveAttribute('data-level', 'ok');
  });

  it('so reescreve o nivel quando ele muda', () => {
    const { root } = setup();
    elapsed = 100;
    raf.step();
    root.dataset.level = 'marcador';
    raf.step(); // mesmo nivel (ok): nao sobrescreve
    expect(root).toHaveAttribute('data-level', 'marcador');
  });

  it('limita a barra entre 0% e 100% (tempo negativo ou estourado)', () => {
    const { bar, text, root } = setup();
    elapsed = 15000;
    raf.step();
    expect(bar.style.width).toBe('100%');
    expect(text()).toHaveTextContent('15.000');
    expect(root).toHaveAttribute('data-level', 'danger');
    elapsed = -50;
    raf.step();
    expect(bar.style.width).toBe('0%');
    expect(text()).toHaveTextContent('00.000');
  });

  it('limite zero ou negativo e tratado como 1ms (sem divisao por zero)', () => {
    const { bar } = setup({ limitMs: 0 });
    elapsed = 0;
    raf.step();
    expect(bar.style.width).toBe('0%');
    elapsed = 5;
    raf.step();
    expect(bar.style.width).toBe('100%');
  });

  it('frozenMs congela o cronometro e ignora getElapsed', () => {
    getElapsed.mockClear();
    const { text, bar } = setup({ frozenMs: 4200 });
    elapsed = 9999;
    raf.step();
    expect(text()).toHaveTextContent('04.200');
    expect(bar.style.width).toBe('42%');
    expect(getElapsed).not.toHaveBeenCalled();
  });

  it('frozenMs = 0 tambem congela (0 nao e tratado como ausente)', () => {
    const { text } = setup({ frozenMs: 0 });
    elapsed = 3000;
    raf.step();
    expect(text()).toHaveTextContent('00.000');
  });

  it.each([null, undefined])('frozenMs %s usa getElapsed', (frozenMs) => {
    const { text } = setup({ frozenMs });
    elapsed = 1234;
    raf.step();
    expect(text()).toHaveTextContent('01.234');
  });

  it('props atualizadas (frozenMs, limitMs, getElapsed) valem sem recriar o loop', () => {
    const { rerender, full, text, bar } = setup();
    const requests = raf.request.mock.calls.length;
    const otherGetter = vi.fn(() => 5000);
    rerender(<TimerBar {...full} getElapsed={otherGetter} limitMs={20000} />);
    raf.step();
    expect(text()).toHaveTextContent('05.000');
    expect(bar.style.width).toBe('25%');
    expect(screen.getByText('/ 20.000s')).toBeInTheDocument();
    rerender(<TimerBar {...full} getElapsed={otherGetter} limitMs={20000} frozenMs={1000} />);
    raf.step();
    expect(text()).toHaveTextContent('01.000');
    // O loop continua o mesmo (um unico efeito): so houve 1 + reagendamentos dos frames executados.
    expect(raf.request.mock.calls.length).toBe(requests + 2);
  });

  it('parado (running=false) mostra "carregando audio"', () => {
    setup({ running: false, buffering: true, snippetStage: 1 });
    expect(screen.getByText('Loading audio...')).toBeInTheDocument();
    expect(screen.queryByText('Buffering...')).not.toBeInTheDocument();
  });

  it('rodando com buffering mostra "carregando" e deixa a barra translucida', () => {
    const { bar } = setup({ buffering: true, snippetStage: 1 });
    expect(screen.getByText('Buffering...')).toBeInTheDocument();
    expect(bar).toHaveClass('opacity-50');
  });

  it('em trechos crescentes mostra o estagio atual (1-based) do total', () => {
    const { bar } = setup({ snippetStage: 0 });
    expect(screen.getByText('Clip 1/4')).toBeInTheDocument();
    expect(bar).not.toHaveClass('opacity-50');
  });

  it('mostra o ultimo estagio', () => {
    setup({ snippetStage: 3 });
    expect(screen.getByText('Clip 4/4')).toBeInTheDocument();
  });

  it('sem estagio e sem buffering nao mostra rotulo de status', () => {
    setup();
    expect(screen.queryByText(/Clip|Buffering|Loading audio/)).not.toBeInTheDocument();
  });

  it('ao desmontar cancela o frame pendente', () => {
    const { unmount } = setup();
    raf.step();
    expect(raf.pending).toBe(1);
    unmount();
    expect(raf.cancel).toHaveBeenCalledTimes(1);
    expect(raf.pending).toBe(0);
  });

  it('exige o LanguageProvider', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      expect(() =>
        render(<TimerBar getElapsed={getElapsed} limitMs={1000} buffering={false} running />)
      ).toThrow(/LanguageProvider/);
    } finally {
      errorSpy.mockRestore();
    }
  });
});
