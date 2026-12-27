import { fireEvent, render, screen, within } from '@testing-library/react';
import AnswerOptions, { type OptionPick } from '../../../src/components/game/AnswerOptions';
import { setReducedMotion } from '../../mocks/motionState';

type Props = React.ComponentProps<typeof AnswerOptions>;

const OPTIONS = ['Alpha', 'Bravo', 'Charlie', 'Delta'];

function renderOptions(overrides: Partial<Props> = {}) {
  const props: Props = {
    options: OPTIONS,
    eliminated: [],
    disabled: false,
    revealed: false,
    correctAnswer: 'Bravo',
    picks: [],
    keyLabels: [['1'], ['2'], ['3'], ['4']],
    playerTags: ['P1'],
    onSelect: vi.fn(),
    ...overrides,
  };
  const utils = render(<AnswerOptions {...props} />);
  const button = (name: string) => screen.getByText(name).closest('button') as HTMLButtonElement;
  return { ...utils, props, button };
}

describe('AnswerOptions', () => {
  it('renderiza uma opcao por botao com seus rotulos de tecla', () => {
    const { button } = renderOptions({ keyLabels: [['1'], ['A', 'J']] });
    expect(screen.getAllByRole('button')).toHaveLength(4);
    expect(button('Alpha').querySelectorAll('kbd')).toHaveLength(1);
    expect(Array.from(button('Bravo').querySelectorAll('kbd')).map((k) => k.textContent)).toEqual(['A', 'J']);
    // Sem rotulos definidos para o indice => nenhum kbd.
    expect(button('Charlie').querySelectorAll('kbd')).toHaveLength(0);
    expect(button('Delta').querySelectorAll('kbd')).toHaveLength(0);
  });

  it('dica de tecla unica some em telas muito estreitas; duelo (duas teclas) sempre aparece', () => {
    const { button } = renderOptions({ keyLabels: [['1'], ['A', 'J']] });
    expect(button('Alpha').querySelector('kbd')!.parentElement).toHaveClass('max-sm:hidden');
    expect(button('Bravo').querySelector('kbd')!.parentElement).not.toHaveClass('max-sm:hidden');
  });

  it('cada posicao tem cor e forma distintas (vermelho, azul, amarelo, verde)', () => {
    const { button } = renderOptions();
    expect(button('Alpha')).toHaveClass('bg-candy-red');
    expect(button('Bravo')).toHaveClass('bg-candy-blue');
    expect(button('Charlie')).toHaveClass('bg-candy-yellow');
    expect(button('Delta')).toHaveClass('bg-candy-green');
    expect(['Alpha', 'Bravo', 'Charlie', 'Delta'].map((o) => button(o).firstElementChild!.textContent)).toEqual([
      '▲',
      '◆',
      '●',
      '■',
    ]);
  });

  it('a altura fixa so vale a partir de 640px e respostas viram 1 coluna em telas muito estreitas', () => {
    renderOptions();
    const group = screen.getByRole('group');
    expect(group).toHaveClass('grid-cols-2', 'max-[320px]:grid-cols-1');
    expect(group).toHaveClass('sm:h-[clamp(7.5rem,23vh,13rem)]');
    // No celular a grade cresce com o conteudo: nenhuma classe de altura sem prefixo.
    const unprefixed = group.className.split(/\s+/).filter((name) => /^h-/.test(name));
    expect(unprefixed).toEqual([]);
  });

  it('no celular o titulo quebra em ate 3 linhas e o botao tem altura minima confortavel', () => {
    const { button } = renderOptions();
    const alpha = button('Alpha');
    expect(alpha.className).toContain('max-sm:min-h-[4.5rem]');
    const title = within(alpha).getByText('Alpha');
    expect(title).toHaveClass('line-clamp-2', 'max-sm:line-clamp-3', 'break-words');
  });

  it('com 5 alternativas a quinta e rosa com estrela, ocupa a linha toda e a grade fica mais alta', () => {
    const five = [...OPTIONS, 'Echo'];
    const { button, props } = renderOptions({ options: five, keyLabels: [['1'], ['2'], ['3'], ['4'], ['5']] });
    expect(screen.getAllByRole('button')).toHaveLength(5);
    expect(button('Echo')).toHaveClass('bg-candy-pink', 'col-span-2');
    expect(button('Echo').firstElementChild!.textContent).toBe('★');
    expect(button('Delta')).not.toHaveClass('col-span-2');
    expect(screen.getByRole('group')).toHaveClass('sm:h-[clamp(10rem,33vh,17rem)]');
    fireEvent.click(button('Echo'));
    expect(props.onSelect).toHaveBeenCalledWith('Echo');
  });

  it('com 3 alternativas a terceira ocupa a linha toda', () => {
    const { button } = renderOptions({ options: ['Alpha', 'Bravo', 'Charlie'], keyLabels: [['1'], ['2'], ['3']] });
    expect(button('Charlie')).toHaveClass('col-span-2');
    expect(button('Alpha')).not.toHaveClass('col-span-2');
  });

  it('todas as opcoes iniciam habilitadas e nao pressionadas', () => {
    const { button } = renderOptions();
    OPTIONS.forEach((option) => {
      expect(button(option)).toBeEnabled();
      expect(button(option)).toHaveAttribute('aria-pressed', 'false');
    });
  });

  it('clicar chama onSelect com o texto da opcao', () => {
    const { button, props } = renderOptions();
    fireEvent.click(button('Charlie'));
    expect(props.onSelect).toHaveBeenCalledWith('Charlie');
    expect(props.onSelect).toHaveBeenCalledTimes(1);
  });

  it('botao direito no pointerdown nao escolhe a opcao', () => {
    const { button, props } = renderOptions();
    fireEvent(
      button('Alpha'),
      new MouseEvent('pointerdown', { bubbles: true, cancelable: true, button: 2, buttons: 2 })
    );
    expect(props.onSelect).not.toHaveBeenCalled();
  });

  it('pointerdown marca a opcao e o clique seguinte da mesma pressao nao repete', () => {
    const { button, props } = renderOptions();
    const target = button('Alpha');
    fireEvent.pointerDown(target, { button: 0 });
    expect(target).toHaveAttribute('aria-pressed', 'true');
    expect(props.onSelect).toHaveBeenCalledTimes(1);
    fireEvent.click(target);
    expect(props.onSelect).toHaveBeenCalledTimes(1);
  });

  it('desabilita todas quando disabled=true e nao dispara onSelect', () => {
    const { button, props } = renderOptions({ disabled: true });
    OPTIONS.forEach((option) => expect(button(option)).toBeDisabled());
    fireEvent.click(button('Alpha'));
    fireEvent(button('Alpha'), new MouseEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 }));
    expect(props.onSelect).not.toHaveBeenCalled();
  });

  it('revelado ou eliminado ignora o ponteiro', () => {
    const revealed = renderOptions({ revealed: true });
    fireEvent(revealed.button('Alpha'), new MouseEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 }));
    expect(revealed.props.onSelect).not.toHaveBeenCalled();
    revealed.unmount();
    const eliminated = renderOptions({ eliminated: ['Alpha'] });
    fireEvent(eliminated.button('Alpha'), new MouseEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 }));
    expect(eliminated.props.onSelect).not.toHaveBeenCalled();
  });

  it('opcao eliminada fica desabilitada, riscada e esmaecida; as outras seguem ativas', () => {
    const { button } = renderOptions({ eliminated: ['Delta'] });
    expect(button('Delta')).toBeDisabled();
    expect(button('Delta')).toHaveClass('line-through', 'opacity-30');
    expect(button('Alpha')).toBeEnabled();
  });

  describe('selecoes dos jogadores antes da revelacao', () => {
    const picks: OptionPick[] = [
      { playerId: 0, answer: 'Alpha' },
      { playerId: 1, answer: 'Alpha' },
      { playerId: 2, answer: null },
    ];

    it('destaca a opcao escolhida (aria-pressed) e ignora respostas nulas', () => {
      const { button } = renderOptions({ picks });
      expect(button('Alpha')).toHaveClass('ring-4', 'ring-white');
      expect(button('Alpha')).toHaveAttribute('aria-pressed', 'true');
      expect(button('Bravo')).not.toHaveClass('ring-4');
      expect(button('Bravo')).toHaveAttribute('aria-pressed', 'false');
    });

    it('mostra etiquetas dos jogadores so quando ha mais de um jogador', () => {
      const multi = renderOptions({ picks, playerTags: ['P1', 'P2'] });
      const tags = Array.from(multi.button('Alpha').querySelectorAll('span.rounded-full')).map((s) => s.textContent);
      expect(tags).toEqual(['P1', 'P2']);
      expect(multi.button('Alpha').querySelector('.bg-candy-pink')).toBeInTheDocument();
      expect(multi.button('Alpha').querySelector('.bg-candy-blue.border-2')).toBeInTheDocument();
      multi.unmount();

      const solo = renderOptions({ picks, playerTags: ['P1'] });
      expect(solo.button('Alpha').querySelectorAll('span.rounded-full')).toHaveLength(0);
    });
  });

  describe('revelacao', () => {
    it('desabilita todas, destaca a correta com anel duplo, selo de check e pulso, e apaga as demais', () => {
      const { button } = renderOptions({ revealed: true });
      OPTIONS.forEach((option) => expect(button(option)).toBeDisabled());
      expect(button('Bravo')).toHaveTextContent('✓');
      expect(button('Bravo')).toHaveClass('bg-candy-blue', 'ring-4', 'ring-ink', 'ring-offset-4');
      expect(button('Bravo').querySelector('[data-testid="correct-pulse"]')).toBeInTheDocument();
      expect(button('Alpha')).toHaveClass('opacity-60', 'bg-grape-100');
      expect(button('Alpha')).not.toHaveTextContent('✓');
      expect(button('Alpha')).not.toHaveTextContent('✗');
    });

    it('marca o palpite errado com X, tracejado e riscado (sem depender de cor)', () => {
      const { button } = renderOptions({
        revealed: true,
        picks: [{ playerId: 0, answer: 'Charlie' }],
      });
      expect(button('Charlie')).toHaveTextContent('✗');
      expect(button('Charlie')).toHaveClass('bg-white', 'border-dashed', 'line-through');
      expect(button('Alpha')).toHaveClass('opacity-60');
    });

    it('palpite correto nao recebe marca de erro', () => {
      const { button } = renderOptions({
        revealed: true,
        picks: [{ playerId: 0, answer: 'Bravo' }],
      });
      expect(button('Bravo')).toHaveTextContent('✓');
      expect(button('Bravo')).not.toHaveTextContent('✗');
    });

    it('em duelo mostra as etiquetas de quem escolheu cada opcao', () => {
      const { button } = renderOptions({
        revealed: true,
        playerTags: ['P1', 'P2'],
        picks: [
          { playerId: 0, answer: 'Bravo' },
          { playerId: 1, answer: 'Delta' },
        ],
      });
      expect(button('Bravo')).toHaveTextContent('P1');
      expect(button('Delta')).toHaveTextContent('P2');
    });

    it('com reduced motion o resultado e o mesmo (sem tremor nem pulso)', () => {
      setReducedMotion(true);
      const { button } = renderOptions({ revealed: true, picks: [{ playerId: 0, answer: 'Alpha' }] });
      expect(button('Bravo')).toHaveTextContent('✓');
      expect(button('Alpha')).toHaveTextContent('✗');
    });
  });
});
