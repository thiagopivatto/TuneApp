import { act, render } from '@testing-library/react';
import AudioVisualizer from '../../../src/components/game/AudioVisualizer';
import { audioEngine } from '../../../src/audio/audioEngine';
import { setReducedMotion } from '../../mocks/motionState';
import { setLiteOverride } from '../../../src/audio/liteMode';
import { createRafQueue, createRecordingContext } from '../../helpers/g8-render';

const BARS = 36;
const dims = { width: 360, height: 100 };

type FakeAnalyser = { frequencyBinCount: number; getByteFrequencyData: ReturnType<typeof vi.fn> };

function fakeAnalyser(binCount: number, fill: number): FakeAnalyser {
  return {
    frequencyBinCount: binCount,
    getByteFrequencyData: vi.fn((data: Uint8Array) => {
      data.fill(fill);
    }),
  };
}

function useAnalyser(analyser: FakeAnalyser | null) {
  vi.spyOn(audioEngine, 'getAnalyser').mockImplementation(() => analyser as unknown as AnalyserNode | null);
}

describe('AudioVisualizer', () => {
  let raf: ReturnType<typeof createRafQueue>;
  let rec: ReturnType<typeof createRecordingContext>;

  beforeEach(() => {
    raf = createRafQueue();
    raf.install();
    rec = createRecordingContext();
    dims.width = 360;
    dims.height = 100;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(rec.ctx as never);
    Object.defineProperty(HTMLCanvasElement.prototype, 'clientWidth', { configurable: true, get: () => dims.width });
    Object.defineProperty(HTMLCanvasElement.prototype, 'clientHeight', { configurable: true, get: () => dims.height });
    useAnalyser(null);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    // Remove os getters locais para voltar aos de Element.prototype.
    delete (HTMLCanvasElement.prototype as unknown as Record<string, unknown>).clientWidth;
    delete (HTMLCanvasElement.prototype as unknown as Record<string, unknown>).clientHeight;
  });

  /** Barras desenhadas no ultimo frame: [x, y, w, h, radius]. */
  function lastBars(): number[][] {
    const all = rec.calls.filter((c) => c.name === 'roundRect').map((c) => c.args as number[]);
    return all.slice(-BARS);
  }

  it('renderiza um canvas decorativo com a classe extra e dimensiona pelo devicePixelRatio', () => {
    vi.stubGlobal('devicePixelRatio', 2);
    const { container } = render(<AudioVisualizer active className="minha-classe" />);
    const canvas = container.querySelector('canvas') as HTMLCanvasElement;
    expect(canvas).toHaveAttribute('aria-hidden', 'true');
    expect(canvas).toHaveClass('w-full', 'h-full', 'minha-classe');
    expect(canvas.width).toBe(720);
    expect(canvas.height).toBe(200);
  });

  it('usa ratio 1 quando devicePixelRatio e 0 e tamanho minimo de 1px', () => {
    vi.stubGlobal('devicePixelRatio', 0);
    dims.width = 0;
    dims.height = 0;
    const { container } = render(<AudioVisualizer active={false} />);
    const canvas = container.querySelector('canvas') as HTMLCanvasElement;
    expect(canvas.width).toBe(1);
    expect(canvas.height).toBe(1);
  });

  it('redimensiona o canvas quando a janela muda de tamanho e remove o listener ao desmontar', () => {
    const { container, unmount } = render(<AudioVisualizer active />);
    const canvas = container.querySelector('canvas') as HTMLCanvasElement;
    expect(canvas.width).toBe(360);
    dims.width = 500;
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    expect(canvas.width).toBe(500);
    unmount();
    dims.width = 900;
    window.dispatchEvent(new Event('resize'));
    expect(canvas.width).toBe(500);
  });

  it('nao agenda frames quando nao ha contexto 2D', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    render(<AudioVisualizer active />);
    expect(raf.request).not.toHaveBeenCalled();
  });

  it('inativo: barras baixas (minimo de 3px) e gradiente aplicado', () => {
    render(<AudioVisualizer active={false} />);
    raf.step();
    expect(rec.calls[0]).toEqual({ name: 'clearRect', args: [0, 0, 360, 100] });
    expect(rec.count('roundRect')).toBe(BARS);
    expect(rec.count('fill')).toBe(BARS);
    expect(rec.gradient.addColorStop.mock.calls.map((c) => c[0])).toEqual([0, 0.55, 1]);
    expect(rec.calls.find((c) => c.name === 'createLinearGradient')?.args).toEqual([0, 100, 0, 0]);
    expect((rec.ctx as unknown as { fillStyle: unknown }).fillStyle).toBe(rec.gradient);
    const first = lastBars()[0];
    // gap 10, barra 6.2, x = (10 - 6.2) / 2, altura minima 3 => y = 97
    expect(first[0]).toBeCloseTo(1.9, 5);
    expect(first[1]).toBe(97);
    expect(first[2]).toBeCloseTo(6.2, 5);
    expect(first[3]).toBe(3);
    expect(first[4]).toBeCloseTo(3.1, 5);
    expect(raf.pending).toBe(1);
  });

  it('limita o raio das barras a 6px em canvas largo', () => {
    dims.width = 3600;
    render(<AudioVisualizer active={false} />);
    raf.step();
    expect(lastBars()[0][4]).toBe(6);
  });

  it('ativo sem analisador: animacao de fallback usando seno/cosseno', () => {
    render(<AudioVisualizer active />);
    raf.step();
    const target = 0.18 + 0.3 * Math.abs(Math.sin(1 / 14)) * Math.abs(Math.cos(1 / 31));
    const expectedHeight = Math.max(3, target * 0.35 * 100);
    const bar0 = lastBars()[0];
    expect(bar0[3]).toBeCloseTo(expectedHeight, 5);
    expect(bar0[3]).toBeGreaterThan(3);
  });

  it('ativo com analisador e energia: barras seguem o espectro real', () => {
    const analyser = fakeAnalyser(64, 255);
    useAnalyser(analyser);
    render(<AudioVisualizer active />);
    raf.step();
    expect(analyser.getByteFrequencyData).toHaveBeenCalledTimes(1);
    // alvo 1 => nivel 0.35 => altura 35
    lastBars().forEach((bar) => expect(bar[3]).toBeCloseTo(35, 5));
    raf.step();
    expect(analyser.getByteFrequencyData).toHaveBeenCalledTimes(2);
    // O mesmo buffer e reutilizado; segundo frame: nivel 0.35 + 0.65 * 0.35 = 0.5775
    expect(analyser.getByteFrequencyData.mock.calls[0][0]).toBe(analyser.getByteFrequencyData.mock.calls[1][0]);
    lastBars().forEach((bar) => expect(bar[3]).toBeCloseTo(57.75, 5));
  });

  it('aloca outro buffer quando o numero de bins muda', () => {
    const analyser = fakeAnalyser(32, 255);
    useAnalyser(analyser);
    render(<AudioVisualizer active />);
    raf.step();
    analyser.frequencyBinCount = 128;
    raf.step();
    const lengths = analyser.getByteFrequencyData.mock.calls.map((c) => (c[0] as Uint8Array).length);
    expect(lengths).toEqual([32, 128]);
  });

  it('analisador em silencio (soma 0) cai no fallback animado', () => {
    useAnalyser(fakeAnalyser(32, 0));
    render(<AudioVisualizer active />);
    raf.step();
    const target = 0.18 + 0.3 * Math.abs(Math.sin(1 / 14)) * Math.abs(Math.cos(1 / 31));
    expect(lastBars()[0][3]).toBeCloseTo(target * 0.35 * 100, 5);
  });

  it('inativo ignora o analisador mesmo disponivel', () => {
    const analyser = fakeAnalyser(32, 255);
    useAnalyser(analyser);
    render(<AudioVisualizer active={false} />);
    raf.step();
    expect(analyser.getByteFrequencyData).not.toHaveBeenCalled();
    expect(lastBars()[0][3]).toBe(3);
  });

  it('no modo leve nao desenha o visualizador', () => {
    setLiteOverride(true);
    render(<AudioVisualizer active />);
    expect(raf.request).not.toHaveBeenCalled();
    setLiteOverride(null);
  });

  it('reduced motion ativo: barras fixas em 0.2 e sem leitura do analisador', () => {
    setReducedMotion(true);
    const analyser = fakeAnalyser(32, 255);
    useAnalyser(analyser);
    render(<AudioVisualizer active />);
    raf.step();
    expect(analyser.getByteFrequencyData).not.toHaveBeenCalled();
    // nivel = 0.2 * 0.35 = 0.07 => altura 7
    expect(lastBars()[0][3]).toBeCloseTo(7, 5);
  });

  it('acompanha mudancas de active sem recriar o loop de animacao', () => {
    const { rerender } = render(<AudioVisualizer active={false} />);
    raf.step();
    expect(lastBars()[0][3]).toBe(3);
    const requestsBefore = raf.request.mock.calls.length;
    rerender(<AudioVisualizer active />);
    expect(raf.request.mock.calls.length).toBe(requestsBefore);
    raf.step();
    expect(lastBars()[0][3]).toBeGreaterThan(3);
  });

  it('ao desmontar cancela o frame pendente', () => {
    const { unmount } = render(<AudioVisualizer active />);
    raf.step();
    expect(raf.pending).toBe(1);
    unmount();
    expect(raf.cancel).toHaveBeenCalledTimes(1);
    expect(raf.pending).toBe(0);
  });

  it('mudar reduced motion reinicia o efeito (cancela e agenda de novo)', () => {
    const { rerender } = render(<AudioVisualizer active />);
    setReducedMotion(true);
    rerender(<AudioVisualizer active />);
    expect(raf.cancel).toHaveBeenCalledTimes(1);
    expect(raf.pending).toBe(1);
  });
});
