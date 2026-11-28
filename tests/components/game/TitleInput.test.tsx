import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as framerMotion from 'framer-motion';
import TitleInput from '../../../src/components/game/TitleInput';
import { maskTitle } from '../../../src/game/text';
import { renderWithProviders } from '../../helpers/g8-render';

type Props = React.ComponentProps<typeof TitleInput>;

const base: Props = {
  title: 'Hello World',
  progress: 0,
  seedKey: 'seed-1',
  disabled: false,
  revealed: false,
  attemptsUsed: 0,
  maxAttempts: 3,
  wrongSignal: 0,
  onSubmit: () => undefined,
};

function setup(overrides: Partial<Props> = {}) {
  const props: Props = { ...base, onSubmit: vi.fn(), ...overrides };
  const utils = renderWithProviders(<TitleInput {...props} />);
  const input = () => screen.getByPlaceholderText('Type the title...') as HTMLInputElement;
  const submit = () => screen.getByRole('button', { name: 'Submit' }) as HTMLButtonElement;
  return { ...utils, props, input, submit };
}

/** Texto visivel da mascara: palavras separadas por espaco. */
function maskText(container: HTMLElement): string {
  const group = container.querySelector('[aria-label="Complete the song title"]') as HTMLElement;
  return Array.from(group.children)
    .map((word) => word.textContent)
    .join(' ');
}

describe('TitleInput', () => {
  const controls = { start: vi.fn(async () => undefined), stop: vi.fn(), set: vi.fn() };

  beforeEach(() => {
    controls.start.mockClear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('mostra a primeira letra de cada palavra e esconde as demais com "_" (progresso 0)', () => {
    const { container } = setup();
    expect(maskText(container)).toBe('H____ W____');
    expect(screen.getByLabelText('Complete the song title').children).toHaveLength(2);
  });

  it('a mascara revela letras conforme o progresso, igual a maskTitle', () => {
    const { container } = setup({ progress: 1 });
    const expected = maskTitle('Hello World', 1, 'seed-1')
      .map((c) => (c.hidden ? '_' : c.char))
      .join('');
    expect(maskText(container).replace(' ', '')).toBe(expected.replace(' ', ''));
    expect(maskText(container)).not.toBe('H____ W____');
  });

  it('o progresso e arredondado em passos de 1/40 (mascara estavel entre pequenas variacoes)', () => {
    const a = setup({ progress: 0.5 });
    const first = maskText(a.container);
    a.rerender(<TitleInput {...a.props} progress={0.5 + 0.005} />);
    expect(maskText(a.container)).toBe(first);
  });

  it('revelado: mostra todas as letras em verde', () => {
    const { container } = setup({ revealed: true });
    expect(maskText(container)).toBe('Hello World');
    const letters = container.querySelectorAll('[aria-label="Complete the song title"] span');
    letters.forEach((l) => expect(l).toHaveClass('bg-candy-green'));
  });

  it('letras escondidas sao placas vazias e as reveladas ficam brancas', () => {
    const { container } = setup({ progress: 0 });
    const letters = Array.from(container.querySelectorAll('[aria-label="Complete the song title"] span'));
    expect(letters[0]).toHaveClass('bg-white'); // "H"
    expect(letters[1]).toHaveClass('text-transparent'); // "_"
  });

  it('simbolos nao sao escondidos e iniciam nova "palavra" para efeito da primeira letra', () => {
    const { container } = setup({ title: "Don't Stop", progress: 0 });
    expect(maskText(container)).toBe("D__'t S___");
  });

  it('digitar habilita o botao; vazio/so espacos mantem desabilitado', async () => {
    const user = userEvent.setup();
    const { input, submit } = setup();
    expect(submit()).toBeDisabled();
    await user.type(input(), '   ');
    expect(submit()).toBeDisabled();
    await user.type(input(), 'abc');
    expect(submit()).toBeEnabled();
  });

  it('Enter envia o texto sem espacos nas pontas', async () => {
    const user = userEvent.setup();
    const { input, props } = setup();
    await user.type(input(), '  hello world  {Enter}');
    expect(props.onSubmit).toHaveBeenCalledTimes(1);
    expect(props.onSubmit).toHaveBeenCalledWith('hello world');
  });

  it('clicar em enviar tambem chama onSubmit', async () => {
    const user = userEvent.setup();
    const { input, submit, props } = setup();
    await user.type(input(), 'abc');
    await user.click(submit());
    expect(props.onSubmit).toHaveBeenCalledWith('abc');
  });

  it('submit com campo vazio nao envia', () => {
    const { input, props } = setup();
    fireEvent.submit(input().closest('form') as HTMLFormElement);
    expect(props.onSubmit).not.toHaveBeenCalled();
  });

  it('submit forcado enquanto desabilitado nao envia', async () => {
    const user = userEvent.setup();
    const { input, props, rerender } = setup();
    await user.type(input(), 'abc');
    rerender(<TitleInput {...props} disabled />);
    expect(input()).toBeDisabled();
    fireEvent.submit(input().closest('form') as HTMLFormElement);
    expect(props.onSubmit).not.toHaveBeenCalled();
  });

  it('submit forcado apos a revelacao nao envia', async () => {
    const user = userEvent.setup();
    const { input, props, rerender } = setup();
    await user.type(input(), 'abc');
    rerender(<TitleInput {...props} revealed />);
    expect(input()).toBeDisabled();
    fireEvent.submit(input().closest('form') as HTMLFormElement);
    expect(props.onSubmit).not.toHaveBeenCalled();
  });

  it('foca o campo ao montar e limpa/foca de novo quando a rodada (seedKey) muda', async () => {
    const user = userEvent.setup();
    const { input, props, rerender } = setup();
    expect(input()).toHaveFocus();
    await user.type(input(), 'abc');
    input().blur();
    rerender(<TitleInput {...props} seedKey="seed-2" />);
    expect(input().value).toBe('');
    expect(input()).toHaveFocus();
  });

  it('nao foca quando desabilitado e foca ao reabilitar', () => {
    const { input, props, rerender } = setup({ disabled: true });
    expect(input()).not.toHaveFocus();
    rerender(<TitleInput {...props} disabled={false} />);
    expect(input()).toHaveFocus();
  });

  it('nao foca quando ja revelado', () => {
    const { input } = setup({ revealed: true });
    expect(input()).not.toHaveFocus();
  });

  it('tentativa errada (wrongSignal): dispara tremor, limpa o texto e refoca', async () => {
    vi.spyOn(framerMotion, 'useAnimationControls').mockReturnValue(controls as never);
    const user = userEvent.setup();
    const { input, props, rerender } = setup();
    await user.type(input(), 'errado');
    input().blur();
    expect(controls.start).not.toHaveBeenCalled();

    rerender(<TitleInput {...props} wrongSignal={1} attemptsUsed={1} />);
    expect(controls.start).toHaveBeenCalledTimes(1);
    expect(controls.start).toHaveBeenCalledWith({ x: [0, -10, 10, -8, 8, -4, 0], transition: { duration: 0.45 } });
    expect(input().value).toBe('');
    expect(input()).toHaveFocus();

    rerender(<TitleInput {...props} wrongSignal={2} attemptsUsed={2} />);
    expect(controls.start).toHaveBeenCalledTimes(2);
  });

  it('wrongSignal inicial 0 nao anima', () => {
    vi.spyOn(framerMotion, 'useAnimationControls').mockReturnValue(controls as never);
    setup();
    expect(controls.start).not.toHaveBeenCalled();
  });

  it('mostra um coracao por tentativa, apagados os usados, e o total restante para leitores de tela', () => {
    setup({ attemptsUsed: 2, maxAttempts: 4 });
    const hearts = screen.getAllByTestId('attempt-heart');
    expect(hearts).toHaveLength(4);
    expect(hearts[0]).toHaveClass('opacity-30');
    expect(hearts[1]).toHaveClass('opacity-30');
    expect(hearts[2]).not.toHaveClass('opacity-30');
    expect(hearts[3]).not.toHaveClass('opacity-30');
    expect(screen.getByText('Attempts')).toBeInTheDocument();
    expect(screen.getByText('2/4')).toHaveClass('sr-only');
  });

  it('o botao de enviar e verde e grande e a caixa de texto e ampla', () => {
    const { input, submit } = setup();
    expect(submit()).toHaveClass('bg-candy-green');
    expect(input()).toHaveClass('rounded-2xl', 'bg-white');
  });

  describe('mensagem "tente de novo"', () => {
    it('aparece com erro, ainda com tentativas e sem revelar', () => {
      setup({ wrongSignal: 1, attemptsUsed: 1 });
      expect(screen.getByText(/Not quite, try again!/)).toBeInTheDocument();
    });

    it('nao aparece sem erro', () => {
      setup({ wrongSignal: 0 });
      expect(screen.queryByText(/try again/)).not.toBeInTheDocument();
    });

    it('nao aparece depois de revelado', () => {
      setup({ wrongSignal: 1, attemptsUsed: 1, revealed: true });
      expect(screen.queryByText(/try again/)).not.toBeInTheDocument();
    });

    it('nao aparece quando as tentativas acabaram', () => {
      setup({ wrongSignal: 1, attemptsUsed: 3, maxAttempts: 3 });
      expect(screen.queryByText(/try again/)).not.toBeInTheDocument();
    });
  });
});
