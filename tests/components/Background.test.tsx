import { render } from '@testing-library/react';
import Background from '../../src/components/Background';
import { audioEngine } from '../../src/audio/audioEngine';
import { setLiteOverride } from '../../src/audio/liteMode';
import { setReducedMotion } from '../mocks/motionState';
import { createRafQueue } from '../helpers/g8-render';

type FakeAnalyser = {
  frequencyBinCount: number;
  getByteFrequencyData: ReturnType<typeof vi.fn>;
};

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

const bass = () => document.documentElement.style.getPropertyValue('--bass');

describe('Background', () => {
  let raf: ReturnType<typeof createRafQueue>;

  beforeEach(() => {
    raf = createRafQueue();
    raf.install();
    document.documentElement.style.removeProperty('--bass');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renderiza tres orbes decorativos escondidos dos leitores de tela', () => {
    useAnalyser(null);
    const { container } = render(<Background />);
    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelectorAll('.orb')).toHaveLength(3);
  });

  it('no modo leve nao agenda frames', () => {
    setLiteOverride(true);
    useAnalyser(fakeAnalyser(8, 255));
    render(<Background />);
    expect(raf.request).not.toHaveBeenCalled();
    setLiteOverride(null);
  });

  it('com reduced motion nao agenda frames nem mexe em --bass', () => {
    setReducedMotion(true);
    useAnalyser(fakeAnalyser(8, 255));
    render(<Background />);
    expect(raf.request).not.toHaveBeenCalled();
    expect(bass()).toBe('');
  });

  it('sem analisador publica --bass = 0.000 a cada frame e continua agendando', () => {
    useAnalyser(null);
    render(<Background />);
    expect(raf.pending).toBe(1);
    raf.step();
    expect(bass()).toBe('0.000');
    expect(raf.pending).toBe(1);
  });

  it('com graves fortes a energia sobe suavemente (filtro de 25%) e satura em 1', () => {
    const analyser = fakeAnalyser(8, 255);
    useAnalyser(analyser);
    render(<Background />);
    raf.step();
    // alvo = min(1, 1^1.6 * 1.4) = 1; nivel = 0 + (1 - 0) * 0.25
    expect(Number(bass())).toBeCloseTo(0.25, 3);
    raf.step();
    expect(bass()).toBe('0.438');
    // O buffer so e alocado uma vez enquanto frequencyBinCount nao muda.
    expect(analyser.getByteFrequencyData).toHaveBeenCalledTimes(2);
    expect(analyser.getByteFrequencyData.mock.calls[0][0]).toBe(analyser.getByteFrequencyData.mock.calls[1][0]);
  });

  it('usa apenas os 5 primeiros bins para medir os graves', () => {
    const analyser = fakeAnalyser(8, 0);
    analyser.getByteFrequencyData.mockImplementation((data: Uint8Array) => {
      data.fill(0);
      for (let i = 0; i < 5; i++) data[i] = 128;
      for (let i = 5; i < data.length; i++) data[i] = 255; // nao deve influenciar
    });
    useAnalyser(analyser);
    render(<Background />);
    raf.step();
    const target = Math.min(1, Math.pow(128 / 255, 1.6) * 1.4);
    expect(Number(bass())).toBeCloseTo(target * 0.25, 3);
  });

  it('com menos de 5 bins usa todos e com 0 bins o alvo e 0', () => {
    useAnalyser(fakeAnalyser(2, 255));
    const { unmount } = render(<Background />);
    raf.step();
    expect(Number(bass())).toBeCloseTo(0.25, 3);
    unmount();

    useAnalyser(fakeAnalyser(0, 255));
    render(<Background />);
    raf.step();
    expect(bass()).toBe('0.000');
  });

  it('realoca o buffer quando o numero de bins muda', () => {
    const analyser = fakeAnalyser(4, 255);
    useAnalyser(analyser);
    render(<Background />);
    raf.step();
    analyser.frequencyBinCount = 16;
    raf.step();
    const [first, second] = analyser.getByteFrequencyData.mock.calls.map((c) => c[0] as Uint8Array);
    expect(first.length).toBe(4);
    expect(second.length).toBe(16);
  });

  it('ao desmontar cancela o frame pendente e zera --bass', () => {
    useAnalyser(fakeAnalyser(8, 255));
    const { unmount } = render(<Background />);
    raf.step();
    expect(Number(bass())).toBeGreaterThan(0);
    unmount();
    expect(raf.cancel).toHaveBeenCalledTimes(1);
    expect(raf.pending).toBe(0);
    expect(bass()).toBe('0');
  });
});
