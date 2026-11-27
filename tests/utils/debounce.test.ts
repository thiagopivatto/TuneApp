import { debounce } from '../../src/utils/debounce';

describe('debounce', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('nao executa imediatamente e executa uma vez apos o tempo de espera', () => {
    const fn = vi.fn();
    const debounced = debounce(fn, 300);

    debounced('a');
    expect(fn).not.toHaveBeenCalled();

    vi.advanceTimersByTime(299);
    expect(fn).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith('a');
  });

  it('reinicia o temporizador a cada chamada e usa os ultimos argumentos', () => {
    const fn = vi.fn();
    const debounced = debounce(fn, 100);

    debounced(1);
    vi.advanceTimersByTime(80);
    debounced(2);
    vi.advanceTimersByTime(80);
    debounced(3);
    expect(fn).not.toHaveBeenCalled();

    vi.advanceTimersByTime(100);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith(3);
  });

  it('repassa varios argumentos', () => {
    const fn = vi.fn();
    const debounced = debounce(fn as (a: string, b: number) => void, 10);
    debounced('x', 7);
    vi.advanceTimersByTime(10);
    expect(fn).toHaveBeenCalledWith('x', 7);
  });

  it('pode ser disparado novamente depois de executar', () => {
    const fn = vi.fn();
    const debounced = debounce(fn, 50);

    debounced('primeira');
    vi.advanceTimersByTime(50);
    debounced('segunda');
    vi.advanceTimersByTime(50);

    expect(fn).toHaveBeenCalledTimes(2);
    expect(fn).toHaveBeenNthCalledWith(1, 'primeira');
    expect(fn).toHaveBeenNthCalledWith(2, 'segunda');
  });

  it('cancel impede a execucao pendente', () => {
    const fn = vi.fn();
    const debounced = debounce(fn, 100);

    debounced();
    debounced.cancel();
    vi.advanceTimersByTime(500);

    expect(fn).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cancel sem chamada pendente (ou apos executar) e inofensivo', () => {
    const fn = vi.fn();
    const debounced = debounce(fn, 100);

    expect(() => debounced.cancel()).not.toThrow();

    debounced();
    vi.advanceTimersByTime(100);
    expect(() => debounced.cancel()).not.toThrow();
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('funciona normalmente depois de um cancel', () => {
    const fn = vi.fn();
    const debounced = debounce(fn, 100);

    debounced('a');
    debounced.cancel();
    debounced('b');
    vi.advanceTimersByTime(100);

    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith('b');
  });
});
