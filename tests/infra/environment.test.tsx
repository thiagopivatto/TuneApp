// Garante que o ambiente de testes e hermetico e deterministico (regressao da infraestrutura).
import { render, screen } from '@testing-library/react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { setReducedMotion } from '../mocks/motionState';

describe('ambiente de testes', () => {
  it('renderiza motion.* como elemento puro e descarta props de animacao', () => {
    render(
      <AnimatePresence>
        <motion.div data-testid="box" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="x">
          oi
        </motion.div>
      </AnimatePresence>
    );
    const box = screen.getByTestId('box');
    expect(box).toHaveTextContent('oi');
    expect(box).toHaveClass('x');
    expect(box).not.toHaveAttribute('initial');
  });

  it('permite alternar reduced motion', () => {
    function Probe() {
      return <span data-testid="p">{String(useReducedMotion())}</span>;
    }
    setReducedMotion(true);
    render(<Probe />);
    expect(screen.getByTestId('p')).toHaveTextContent('true');
  });

  it('bloqueia chamadas de rede reais', async () => {
    await expect(fetch('https://example.com/x')).rejects.toThrow(/rede inesperada/);
  });

  it('nao expoe credenciais reais do Supabase', () => {
    expect(import.meta.env.VITE_SUPABASE_URL).toBe('');
    expect(import.meta.env.VITE_SUPABASE_ANON_KEY).toBe('');
  });

  it('fornece stubs de canvas, audio e matchMedia', async () => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    expect(() => ctx.fillRect(0, 0, 1, 1)).not.toThrow();
    expect(window.matchMedia('(max-width: 1px)').matches).toBe(false);
    await expect(new Audio().play()).resolves.toBeUndefined();
  });
});
