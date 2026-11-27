import { act, renderHook } from '@testing-library/react';
import { useAnimatedNumber, useCountUp, useTypewriter } from '../../src/game/useCountUp';
import { installFakeRaf, FakeRaf } from '../helpers/g2-raf';

let raf: FakeRaf;

beforeEach(() => {
  raf = installFakeRaf();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('useCountUp', () => {
  it('desabilitado: devolve o alvo direto, sem agendar frames', () => {
    const { result, rerender } = renderHook(
      ({ target }) => useCountUp(target, 1000, false),
      { initialProps: { target: 50 } }
    );

    expect(result.current).toBe(50);
    expect(raf.requestSpy).not.toHaveBeenCalled();

    rerender({ target: 80 });
    expect(result.current).toBe(80);
    expect(raf.requestSpy).not.toHaveBeenCalled();
  });

  it('habilitado: comeca em 0 e anima com ease-out ate o alvo', () => {
    const { result } = renderHook(() => useCountUp(100, 1000, true));

    expect(result.current).toBe(0);
    expect(raf.pending()).toBe(1);

    raf.advance(500); // progresso 0.5 -> 1 - 0.5^3 = 0.875
    expect(result.current).toBe(88);
    expect(raf.pending()).toBe(1);

    raf.advance(250); // progresso 0.75 -> 1 - 0.25^3 = 0.984375
    expect(result.current).toBe(98);

    raf.advance(250); // progresso 1 -> termina
    expect(result.current).toBe(100);
    expect(raf.pending()).toBe(0);
  });

  it('limita o progresso a 100% quando o frame chega depois da duracao', () => {
    const { result } = renderHook(() => useCountUp(40, 300, true));

    raf.advance(5000);

    expect(result.current).toBe(40);
    expect(raf.pending()).toBe(0);
  });

  it('cancela o frame pendente e reinicia ao mudar o alvo', () => {
    const { result, rerender } = renderHook(
      ({ target }) => useCountUp(target, 1000, true),
      { initialProps: { target: 100 } }
    );
    raf.advance(500);
    expect(result.current).toBe(88);

    rerender({ target: 200 });
    expect(raf.cancelSpy).toHaveBeenCalledTimes(1);
    expect(raf.pending()).toBe(1);

    raf.advance(1000);
    expect(result.current).toBe(200);
  });

  it('cancela o frame ao desmontar', () => {
    const { unmount } = renderHook(() => useCountUp(100, 1000, true));

    unmount();

    expect(raf.cancelSpy).toHaveBeenCalledTimes(1);
    expect(raf.pending()).toBe(0);
  });

  it('desabilitar durante a animacao salta direto para o alvo', () => {
    const { result, rerender } = renderHook(
      ({ enabled }) => useCountUp(100, 1000, enabled),
      { initialProps: { enabled: true } }
    );
    raf.advance(100);

    rerender({ enabled: false });

    expect(result.current).toBe(100);
    expect(raf.pending()).toBe(0);
  });
});

describe('useTypewriter', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('desabilitado: mostra o texto completo e nao cria intervalo', () => {
    const { result, rerender } = renderHook(
      ({ text }) => useTypewriter(text, false),
      { initialProps: { text: 'Ola' } }
    );

    expect(result.current).toBe('Ola');
    expect(vi.getTimerCount()).toBe(0);

    rerender({ text: 'Ola mundo' });
    expect(result.current).toBe('Ola mundo');
  });

  it('habilitado: revela uma letra a cada 28ms (padrao) e encerra o intervalo', () => {
    const { result } = renderHook(() => useTypewriter('abc', true));

    expect(result.current).toBe('');
    act(() => {
      vi.advanceTimersByTime(27);
    });
    expect(result.current).toBe('');
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current).toBe('a');
    act(() => {
      vi.advanceTimersByTime(28);
    });
    expect(result.current).toBe('ab');
    act(() => {
      vi.advanceTimersByTime(28);
    });
    expect(result.current).toBe('abc');
    expect(vi.getTimerCount()).toBe(1);

    // O tick seguinte percebe que terminou e limpa o intervalo.
    act(() => {
      vi.advanceTimersByTime(28);
    });
    expect(result.current).toBe('abc');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('respeita charMs customizado', () => {
    const { result } = renderHook(() => useTypewriter('xy', true, 100));

    act(() => {
      vi.advanceTimersByTime(99);
    });
    expect(result.current).toBe('');
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current).toBe('x');
  });

  it('texto vazio encerra o intervalo no primeiro tick', () => {
    const { result } = renderHook(() => useTypewriter('', true));

    expect(vi.getTimerCount()).toBe(1);
    act(() => {
      vi.advanceTimersByTime(28);
    });

    expect(result.current).toBe('');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('reinicia a revelacao quando o texto muda', () => {
    const { result, rerender } = renderHook(
      ({ text }) => useTypewriter(text, true),
      { initialProps: { text: 'abcd' } }
    );
    act(() => {
      vi.advanceTimersByTime(56);
    });
    expect(result.current).toBe('ab');

    rerender({ text: 'xyz' });
    expect(result.current).toBe('');
    act(() => {
      vi.advanceTimersByTime(28);
    });
    expect(result.current).toBe('x');
  });

  it('desabilitar no meio mostra tudo e remove o intervalo', () => {
    const { result, rerender } = renderHook(
      ({ enabled }) => useTypewriter('abcdef', enabled),
      { initialProps: { enabled: true } }
    );
    act(() => {
      vi.advanceTimersByTime(28);
    });
    expect(result.current).toBe('a');

    rerender({ enabled: false });

    expect(result.current).toBe('abcdef');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('limpa o intervalo ao desmontar', () => {
    const { unmount } = renderHook(() => useTypewriter('abc', true));
    expect(vi.getTimerCount()).toBe(1);

    unmount();

    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('useAnimatedNumber', () => {
  it('comeca exibindo o alvo, sem animar', () => {
    const { result } = renderHook(() => useAnimatedNumber(10));

    expect(result.current).toBe(10);
    expect(raf.requestSpy).not.toHaveBeenCalled();
  });

  it('anima do valor exibido ate o novo alvo (650ms por padrao)', () => {
    const { result, rerender } = renderHook(
      ({ target }) => useAnimatedNumber(target),
      { initialProps: { target: 0 } }
    );

    rerender({ target: 100 });
    expect(raf.pending()).toBe(1);

    raf.advance(325); // 0.5 -> 0.875
    expect(result.current).toBe(88);
    raf.advance(325);
    expect(result.current).toBe(100);
    expect(raf.pending()).toBe(0);
  });

  it('respeita durationMs customizado', () => {
    const { result, rerender } = renderHook(
      ({ target }) => useAnimatedNumber(target, true, 100),
      { initialProps: { target: 0 } }
    );

    rerender({ target: 10 });
    raf.advance(100);

    expect(result.current).toBe(10);
  });

  it('um novo alvo no meio da animacao parte do valor ja exibido', () => {
    const { result, rerender } = renderHook(
      ({ target }) => useAnimatedNumber(target),
      { initialProps: { target: 0 } }
    );
    rerender({ target: 100 });
    raf.advance(325);
    expect(result.current).toBe(88);

    rerender({ target: 0 });
    expect(raf.cancelSpy).toHaveBeenCalledTimes(1);
    raf.advance(650);

    expect(result.current).toBe(0);
  });

  it('nao agenda frames quando o alvo nao mudou (re-render)', () => {
    const { result, rerender } = renderHook(
      ({ target }) => useAnimatedNumber(target),
      { initialProps: { target: 5 } }
    );

    rerender({ target: 5 });

    expect(result.current).toBe(5);
    expect(raf.requestSpy).not.toHaveBeenCalled();
  });

  it('desabilitado: atualiza imediatamente e sincroniza o valor base', () => {
    const { result, rerender } = renderHook(
      ({ target, enabled }) => useAnimatedNumber(target, enabled),
      { initialProps: { target: 0, enabled: false } }
    );

    rerender({ target: 70, enabled: false });
    expect(result.current).toBe(70);
    expect(raf.requestSpy).not.toHaveBeenCalled();

    // Reabilitado: anima a partir de 70 (nao de 0).
    rerender({ target: 170, enabled: true });
    raf.advance(325);
    expect(result.current).toBe(158); // 70 + 100 * 0.875 = 157.5 -> 158
  });

  it('cancela o frame ao desmontar', () => {
    const { rerender, unmount } = renderHook(
      ({ target }) => useAnimatedNumber(target),
      { initialProps: { target: 0 } }
    );
    rerender({ target: 10 });

    unmount();

    expect(raf.pending()).toBe(0);
    expect(raf.cancelSpy).toHaveBeenCalled();
  });
});
