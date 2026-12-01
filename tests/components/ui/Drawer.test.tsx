import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Drawer } from '../../../src/components/ui';

function Harness({ onClose = vi.fn() }: { onClose?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        abrir
      </button>
      <Drawer
        open={open}
        onClose={() => {
          onClose();
          setOpen(false);
        }}
        title="Menu"
        closeLabel="Fechar"
      >
        <button type="button">item</button>
      </Drawer>
    </>
  );
}

describe('Drawer', () => {
  it('fechado nao renderiza nada', () => {
    render(
      <Drawer open={false} onClose={vi.fn()} title="Menu" closeLabel="Fechar">
        <p>conteudo</p>
      </Drawer>
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('aberto e um dialogo nomeado, com o foco no botao de fechar', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'abrir' }));
    expect(screen.getByRole('dialog', { name: 'Menu' })).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByRole('heading', { name: 'Menu' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Fechar' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'item' })).toBeInTheDocument();
  });

  it('fecha pelo X, devolvendo o foco a quem abriu', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    await user.click(screen.getByRole('button', { name: 'abrir' }));
    await user.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'abrir' })).toHaveFocus();
  });

  it('fecha com Esc e toque no fundo, mas nao ao tocar dentro do painel', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    await user.click(screen.getByRole('button', { name: 'abrir' }));

    await user.click(screen.getByRole('button', { name: 'item' }));
    expect(onClose).not.toHaveBeenCalled();

    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'abrir' }));
    await user.keyboard('a');
    expect(onClose).toHaveBeenCalledTimes(1);
    await user.click(screen.getByTestId('drawer-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
