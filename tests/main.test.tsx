// Regressao do ponto de entrada (src/main.tsx).
import React from 'react';

const h = vi.hoisted(() => {
  const render = vi.fn();
  const createRoot = vi.fn(() => ({ render }));
  return { render, createRoot };
});

vi.mock('react-dom/client', () => ({ default: { createRoot: h.createRoot }, createRoot: h.createRoot }));
vi.mock('../src/App', () => ({ default: function AppStub() { return null; } }));

describe('main.tsx', () => {
  it('monta o App dentro de React.StrictMode no elemento #root', async () => {
    document.body.innerHTML = '<div id="root"></div>';
    const rootEl = document.getElementById('root');

    await import('../src/main');

    expect(h.createRoot).toHaveBeenCalledTimes(1);
    expect(h.createRoot).toHaveBeenCalledWith(rootEl);
    expect(h.render).toHaveBeenCalledTimes(1);

    const element = h.render.mock.calls[0][0] as React.ReactElement<{ children: React.ReactElement }>;
    expect(element.type).toBe(React.StrictMode);
    const App = (await import('../src/App')).default;
    expect(element.props.children.type).toBe(App);
  });
});
