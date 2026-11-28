// Regressao dos componentes base do design system (src/components/ui).
import { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  Avatar,
  Button,
  Card,
  Chip,
  EmptyState,
  Modal,
  ScreenHeader,
  StatTile,
} from '../../../src/components/ui';

describe('ui/Button', () => {
  it('renderiza como botao do tipo button, variante primary e tamanho md por padrao', () => {
    render(<Button>Jogar</Button>);
    const button = screen.getByRole('button', { name: 'Jogar' });
    expect(button).toHaveAttribute('type', 'button');
    expect(button.className).toContain('bg-candy-yellow');
    expect(button.className).toContain('min-h-[2.75rem]');
    expect(button.className).toContain('shadow-pop-sm');
  });

  it.each([
    ['green', 'bg-candy-green'],
    ['blue', 'bg-candy-blue'],
    ['pink', 'bg-candy-pink'],
    ['orange', 'bg-candy-orange'],
    ['red', 'bg-candy-red'],
    ['light', 'bg-white'],
  ] as const)('aplica a variante %s', (variant, cls) => {
    render(<Button variant={variant}>x</Button>);
    expect(screen.getByRole('button').className).toContain(cls);
  });

  it('a variante ghost nao usa sombra dura', () => {
    render(<Button variant="ghost">x</Button>);
    const cls = screen.getByRole('button').className;
    expect(cls).toContain('bg-white/10');
    expect(cls).not.toContain('shadow-pop-sm');
  });

  it.each([
    ['sm', 'min-h-[2.25rem]'],
    ['lg', 'min-h-[3.25rem]'],
    ['xl', 'min-h-[3.75rem]'],
  ] as const)('aplica o tamanho %s', (size, cls) => {
    render(<Button size={size}>x</Button>);
    expect(screen.getByRole('button').className).toContain(cls);
  });

  it('block ocupa toda a largura e className extra e preservada', () => {
    render(
      <Button block className="extra">
        x
      </Button>
    );
    const cls = screen.getByRole('button').className;
    expect(cls).toContain('w-full');
    expect(cls).toContain('extra');
  });

  it('mostra o icone decorativo antes do texto, mas nao quando ausente', () => {
    const { rerender, container } = render(<Button icon="🎧">Ouvir</Button>);
    expect(container.querySelector('[aria-hidden="true"]')).toHaveTextContent('🎧');
    rerender(<Button icon={null}>Ouvir</Button>);
    expect(container.querySelector('[aria-hidden="true"]')).toBeNull();
    rerender(<Button>Ouvir</Button>);
    expect(container.querySelector('[aria-hidden="true"]')).toBeNull();
  });

  it('dispara onClick, respeita disabled e encaminha o ref', async () => {
    const onClick = vi.fn();
    const ref = createRef<HTMLButtonElement>();
    const { rerender } = render(
      <Button ref={ref} onClick={onClick}>
        ok
      </Button>
    );
    expect(ref.current).toBe(screen.getByRole('button'));
    await userEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(
      <Button disabled onClick={onClick}>
        ok
      </Button>
    );
    await userEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('permite type=submit', () => {
    render(<Button type="submit">enviar</Button>);
    expect(screen.getByRole('button')).toHaveAttribute('type', 'submit');
  });
});

describe('ui/Card', () => {
  it('usa o tom paper com padding por padrao', () => {
    render(<Card data-testid="c">oi</Card>);
    const el = screen.getByTestId('c');
    expect(el.className).toContain('bg-paper');
    expect(el.className).toContain('p-4');
    expect(el).toHaveTextContent('oi');
  });

  it.each([
    ['white', 'bg-white'],
    ['grape', 'bg-grape-800'],
    ['yellow', 'bg-candy-yellow'],
    ['green', 'bg-candy-green'],
    ['pink', 'bg-candy-pink'],
    ['blue', 'bg-candy-blue'],
  ] as const)('aplica o tom %s', (tone, cls) => {
    render(<Card tone={tone} data-testid="c" />);
    expect(screen.getByTestId('c').className).toContain(cls);
  });

  it('flush remove o padding e className extra e mantida', () => {
    render(<Card flush className="meu" data-testid="c" />);
    const el = screen.getByTestId('c');
    expect(el.className).not.toContain('p-4');
    expect(el.className).toContain('meu');
  });
});

describe('ui/Chip', () => {
  it('renderiza o texto com tom padrao white', () => {
    render(<Chip>Lv.3</Chip>);
    const el = screen.getByText('Lv.3');
    expect(el.className).toContain('bg-white');
  });

  it.each([
    ['yellow', 'bg-candy-yellow'],
    ['green', 'bg-candy-green'],
    ['pink', 'bg-candy-pink'],
    ['blue', 'bg-candy-blue'],
    ['orange', 'bg-candy-orange'],
    ['grape', 'bg-grape-200'],
  ] as const)('aplica o tom %s e className extra', (tone, cls) => {
    render(
      <Chip tone={tone} className="x">
        t
      </Chip>
    );
    const el = screen.getByText('t');
    expect(el.className).toContain(cls);
    expect(el.className).toContain('x');
  });
});

describe('ui/Avatar', () => {
  it('mostra o emoji e e decorativo sem label', () => {
    const { container } = render(<Avatar value="🎸" />);
    const el = container.firstElementChild as HTMLElement;
    expect(el).toHaveTextContent('🎸');
    expect(el).toHaveAttribute('aria-hidden', 'true');
    expect(el.className).toContain('w-11');
  });

  it('com label expoe role img e nome acessivel', () => {
    render(<Avatar value="🎸" label="Thiago" size="xl" />);
    const el = screen.getByRole('img', { name: 'Thiago' });
    expect(el.className).toContain('w-24');
  });

  it('usa a imagem quando o valor e uma URL e cai para 🎧 quando vazio', () => {
    const { container, rerender } = render(<Avatar value="https://x.test/a.png" size="sm" />);
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://x.test/a.png');
    rerender(<Avatar value="" size="lg" className="extra" />);
    expect(container.firstElementChild).toHaveTextContent('🎧');
    expect((container.firstElementChild as HTMLElement).className).toContain('extra');
    expect((container.firstElementChild as HTMLElement).className).toContain('w-16');
  });
});

describe('ui/ScreenHeader', () => {
  it('mostra o titulo e omite voltar e area direita quando nao informados', () => {
    render(<ScreenHeader title="Historico" />);
    expect(screen.getByRole('heading', { name: 'Historico' })).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('botao voltar usa o label informado e dispara onBack', async () => {
    const onBack = vi.fn();
    render(<ScreenHeader title="T" onBack={onBack} backLabel="Voltar" right={<span>dir</span>} />);
    await userEvent.click(screen.getByRole('button', { name: 'Voltar' }));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(screen.getByText('dir')).toBeInTheDocument();
  });

  it('o label padrao do voltar e Back', () => {
    render(<ScreenHeader title="T" onBack={() => undefined} />);
    expect(screen.getByRole('button', { name: 'Back' })).toBeInTheDocument();
  });
});

describe('ui/StatTile', () => {
  it('mostra valor e legenda, sem icone nem dica por padrao', () => {
    const { container } = render(<StatTile label="Acertos" value="87%" />);
    expect(screen.getByText('87%')).toBeInTheDocument();
    expect(screen.getByText('Acertos')).toBeInTheDocument();
    expect(container.querySelector('[aria-hidden="true"]')).toBeNull();
  });

  it('mostra icone, dica e tom customizado', () => {
    const { container } = render(<StatTile label="Combo" value={7} icon="🔥" hint="melhor" tone="yellow" />);
    expect(container.querySelector('[aria-hidden="true"]')).toHaveTextContent('🔥');
    expect(screen.getByText('melhor')).toBeInTheDocument();
    expect((container.firstElementChild as HTMLElement).className).toContain('bg-candy-yellow');
  });

  it('icone null nao renderiza o bloco do icone', () => {
    const { container } = render(<StatTile label="x" value="1" icon={null} />);
    expect(container.querySelector('[aria-hidden="true"]')).toBeNull();
  });
});

describe('ui/EmptyState', () => {
  it('mostra icone padrao e titulo, sem dica nem acao', () => {
    render(<EmptyState title="Nada aqui" />);
    expect(screen.getByRole('heading', { name: 'Nada aqui' })).toBeInTheDocument();
    expect(screen.getByText('🎵')).toBeInTheDocument();
  });

  it('mostra icone customizado, dica e acao', () => {
    render(<EmptyState icon="📜" title="Vazio" hint="Jogue uma partida" action={<button>Jogar</button>} />);
    expect(screen.getByText('📜')).toBeInTheDocument();
    expect(screen.getByText('Jogue uma partida')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Jogar' })).toBeInTheDocument();
  });
});

describe('ui/Modal', () => {
  it('nao renderiza nada quando fechado e nao escuta Esc', () => {
    const onClose = vi.fn();
    render(
      <Modal open={false} onClose={onClose} title="Ajustes">
        corpo
      </Modal>
    );
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('aberto expoe dialogo acessivel com titulo, conteudo e botao fechar padrao', async () => {
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} title="Ajustes">
        corpo
      </Modal>
    );
    const dialog = screen.getByRole('dialog', { name: 'Ajustes' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText('corpo')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('usa closeLabel e size customizados', () => {
    render(
      <Modal open onClose={() => undefined} title="T" size="xl" closeLabel="Fechar">
        x
      </Modal>
    );
    expect(screen.getByRole('button', { name: 'Fechar' })).toBeInTheDocument();
    expect(screen.getByRole('dialog').className).toContain('sm:max-w-4xl');
  });

  it.each([
    ['sm', 'sm:max-w-sm'],
    ['md', 'sm:max-w-md'],
    ['lg', 'sm:max-w-2xl'],
  ] as const)('largura %s', (size, cls) => {
    render(
      <Modal open onClose={() => undefined} title="T" size={size}>
        x
      </Modal>
    );
    expect(screen.getByRole('dialog').className).toContain(cls);
  });

  it('Esc fecha, outras teclas nao', () => {
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} title="T">
        x
      </Modal>
    );
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('clicar no fundo fecha, clicar dentro do painel nao', async () => {
    const onClose = vi.fn();
    render(
      <Modal open onClose={onClose} title="T">
        <p>dentro</p>
      </Modal>
    );
    await userEvent.click(screen.getByText('dentro'));
    expect(onClose).not.toHaveBeenCalled();
    await userEvent.click(screen.getByTestId('modal-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renderiza o rodape apenas quando informado', () => {
    const { rerender } = render(
      <Modal open onClose={() => undefined} title="T">
        x
      </Modal>
    );
    expect(screen.queryByText('rodape')).toBeNull();
    rerender(
      <Modal open onClose={() => undefined} title="T" footer={<span>rodape</span>}>
        x
      </Modal>
    );
    expect(screen.getByText('rodape')).toBeInTheDocument();
  });

  it('remove o listener de Esc ao fechar', () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <Modal open onClose={onClose} title="T">
        x
      </Modal>
    );
    rerender(
      <Modal open={false} onClose={onClose} title="T">
        x
      </Modal>
    );
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
  });
});
