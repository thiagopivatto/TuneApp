import {
  applyComfort,
  MOTION_KEY,
  readReduceMotion,
  readTextSize,
  setReduceMotion,
  setTextSize,
  subscribeComfort,
  TEXT_KEY,
} from '../../src/ui/comfort';

afterEach(() => {
  document.documentElement.classList.remove('reduce-motion');
  document.documentElement.style.fontSize = '';
});

describe('comfort', () => {
  it('le movimento reduzido e tamanho do texto a partir do storage', () => {
    expect(readReduceMotion()).toBe(false);
    expect(readTextSize()).toBe('md');

    localStorage.setItem(MOTION_KEY, '1');
    localStorage.setItem(TEXT_KEY, 'sm');
    expect(readReduceMotion()).toBe(true);
    expect(readTextSize()).toBe('sm');

    localStorage.setItem(TEXT_KEY, 'lg');
    expect(readTextSize()).toBe('lg');

    localStorage.setItem(TEXT_KEY, 'xl');
    expect(readTextSize()).toBe('md');
  });

  it('usa padroes seguros quando o storage lanca', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    expect(readReduceMotion()).toBe(false);
    expect(readTextSize()).toBe('md');
    spy.mockRestore();
  });

  it('aplica classe e tamanho no documento', () => {
    applyComfort();
    expect(document.documentElement).not.toHaveClass('reduce-motion');
    expect(document.documentElement.style.fontSize).toBe('');

    localStorage.setItem(MOTION_KEY, '1');
    localStorage.setItem(TEXT_KEY, 'sm');
    applyComfort();
    expect(document.documentElement).toHaveClass('reduce-motion');
    expect(document.documentElement.style.fontSize).toBe('14px');

    localStorage.setItem(TEXT_KEY, 'lg');
    applyComfort();
    expect(document.documentElement.style.fontSize).toBe('22px');
  });

  it('grava preferencias, reaplica e avisa os inscritos', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeComfort(listener);

    setReduceMotion(true);
    expect(localStorage.getItem(MOTION_KEY)).toBe('1');
    expect(document.documentElement).toHaveClass('reduce-motion');
    expect(listener).toHaveBeenCalledTimes(1);

    setReduceMotion(false);
    expect(localStorage.getItem(MOTION_KEY)).toBe('0');
    expect(document.documentElement).not.toHaveClass('reduce-motion');

    setTextSize('lg');
    expect(localStorage.getItem(TEXT_KEY)).toBe('lg');
    expect(document.documentElement.style.fontSize).toBe('22px');
    expect(listener).toHaveBeenCalledTimes(3);

    unsubscribe();
    setTextSize('md');
    expect(listener).toHaveBeenCalledTimes(3);
  });
});
