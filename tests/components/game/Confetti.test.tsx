import { render } from '@testing-library/react';
import Confetti from '../../../src/components/game/Confetti';
import { setReducedMotion } from '../../mocks/motionState';
import { setLiteOverride } from '../../../src/audio/liteMode';
import { createRafQueue, createRecordingContext } from '../../helpers/g8-render';

describe('Confetti', () => {
  let raf: ReturnType<typeof createRafQueue>;
  let rec: ReturnType<typeof createRecordingContext>;
  let now: number;

  beforeEach(() => {
    raf = createRafQueue();
    raf.install();
    rec = createRecordingContext();
    now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(rec.ctx as never);
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renderiza um canvas decorativo sobreposto que nao captura cliques', () => {
    const { container } = render(<Confetti burstKey={0} />);
    const canvas = container.querySelector('canvas') as HTMLCanvasElement;
    expect(canvas).toHaveAttribute('aria-hidden', 'true');
    expect(canvas).toHaveClass('pointer-events-none', 'fixed', 'inset-0');
  });

  it('burstKey 0 (ou negativo) nao dispara confete', () => {
    const { rerender } = render(<Confetti burstKey={0} />);
    rerender(<Confetti burstKey={-1} />);
    expect(raf.request).not.toHaveBeenCalled();
    expect(rec.calls).toHaveLength(0);
  });

  it('no modo leve nao dispara confete', () => {
    setLiteOverride(true);
    render(<Confetti burstKey={3} />);
    expect(raf.request).not.toHaveBeenCalled();
    setLiteOverride(null);
  });

  it('com reduced motion nao dispara confete', () => {
    setReducedMotion(true);
    render(<Confetti burstKey={3} />);
    expect(raf.request).not.toHaveBeenCalled();
  });

  it('sem contexto 2D nao agenda frames', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    render(<Confetti burstKey={1} />);
    expect(raf.request).not.toHaveBeenCalled();
  });

  it('dimensiona o canvas pela janela e devicePixelRatio e escala o contexto', () => {
    vi.stubGlobal('devicePixelRatio', 2);
    const { container } = render(<Confetti burstKey={1} />);
    const canvas = container.querySelector('canvas') as HTMLCanvasElement;
    expect(canvas.width).toBe(window.innerWidth * 2);
    expect(canvas.height).toBe(window.innerHeight * 2);
    expect(rec.calls[0]).toEqual({ name: 'scale', args: [2, 2] });
  });

  it('usa ratio 1 quando devicePixelRatio e 0', () => {
    vi.stubGlobal('devicePixelRatio', 0);
    const { container } = render(<Confetti burstKey={1} />);
    const canvas = container.querySelector('canvas') as HTMLCanvasElement;
    expect(canvas.width).toBe(window.innerWidth);
    expect(rec.calls[0]).toEqual({ name: 'scale', args: [1, 1] });
  });

  it('desenha 120 pecas por padrao a cada frame e continua agendando', () => {
    render(<Confetti burstKey={1} />);
    expect(raf.pending).toBe(1);
    raf.step(now + 16);
    expect(rec.count('fillRect')).toBe(120);
    expect(rec.count('save')).toBe(120);
    expect(rec.count('restore')).toBe(120);
    expect(rec.calls.find((c) => c.name === 'clearRect')?.args).toEqual([0, 0, window.innerWidth, window.innerHeight]);
    expect(raf.pending).toBe(1);
  });

  it('respeita a quantidade customizada e parte do ponto de origem', () => {
    render(<Confetti burstKey={1} amount={7} />);
    raf.step(now + 16);
    expect(rec.count('fillRect')).toBe(7);
    // Math.random = 0.5 => angulo pi, velocidade 8.5: vx = -8.5 * 0.992 = -8.432; vy = (0 - 5 + 0.22)
    const translate = rec.calls.find((c) => c.name === 'translate');
    const originX = window.innerWidth / 2;
    const originY = window.innerHeight * 0.35;
    expect(translate?.args[0]).toBeCloseTo(originX - 8.5 * 0.992, 3);
    expect(translate?.args[1]).toBeCloseTo(originY + (-5 + 0.22), 3);
  });

  it('mantem a opacidade total no inicio e desvanece depois de 1,8s', () => {
    render(<Confetti burstKey={1} amount={1} />);
    raf.step(now + 100);
    expect((rec.ctx as unknown as { globalAlpha: number }).globalAlpha).toBe(1);
    // elapsed 2650 => 1 - 850 / 1700 = 0.5
    raf.step(now + 2650);
    expect((rec.ctx as unknown as { globalAlpha: number }).globalAlpha).toBeCloseTo(0.5, 5);
  });

  it('para de agendar frames apos 3,5s e limpa a tela', () => {
    render(<Confetti burstKey={1} amount={1} />);
    raf.step(now + 3499);
    expect(raf.pending).toBe(1);
    rec.calls.length = 0;
    raf.step(now + 3500);
    expect(raf.pending).toBe(0);
    // Ainda desenha a ultima rodada de pecas e entao limpa duas vezes (inicio do tick + fim).
    expect(rec.count('clearRect')).toBe(2);
    expect((rec.ctx as unknown as { globalAlpha: number }).globalAlpha).toBe(0);
  });

  it('nova explosao (burstKey) cancela a anterior e inicia outra', () => {
    const { rerender } = render(<Confetti burstKey={1} amount={2} />);
    raf.step(now + 16);
    rerender(<Confetti burstKey={2} amount={2} />);
    expect(raf.cancel).toHaveBeenCalledTimes(1);
    expect(raf.pending).toBe(1);
    rec.calls.length = 0;
    raf.step(now + 16);
    expect(rec.count('fillRect')).toBe(2);
  });

  it('ao desmontar cancela o frame pendente', () => {
    const { unmount } = render(<Confetti burstKey={1} />);
    unmount();
    expect(raf.cancel).toHaveBeenCalledTimes(1);
    expect(raf.pending).toBe(0);
  });
});
