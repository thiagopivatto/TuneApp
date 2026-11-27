import { act, fireEvent, render, screen } from '@testing-library/react';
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

const SPARK_SELECTOR = 'span.bg-\\[\\#ffd166\\]';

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

  it('todas as opcoes iniciam habilitadas com o estilo padrao', () => {
    const { button } = renderOptions();
    OPTIONS.forEach((option) => {
      expect(button(option)).toBeEnabled();
      expect(button(option)).toHaveClass('bg-[#ffffff08]');
    });
  });

  it('clicar chama onSelect com o texto da opcao', () => {
    const { button, props } = renderOptions();
    fireEvent.click(button('Charlie'));
    expect(props.onSelect).toHaveBeenCalledWith('Charlie');
    expect(props.onSelect).toHaveBeenCalledTimes(1);
  });

  it('desabilita todas quando disabled=true e nao dispara onSelect', () => {
    const { button, props } = renderOptions({ disabled: true });
    OPTIONS.forEach((option) => expect(button(option)).toBeDisabled());
    fireEvent.click(button('Alpha'));
    expect(props.onSelect).not.toHaveBeenCalled();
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

    it('destaca a opcao escolhida (e ignora respostas nulas)', () => {
      const { button } = renderOptions({ picks });
      expect(button('Alpha')).toHaveClass('border-[#4ff4f9]');
      expect(button('Bravo')).not.toHaveClass('border-[#4ff4f9]');
    });

    it('mostra etiquetas dos jogadores so quando ha mais de um jogador', () => {
      const multi = renderOptions({ picks, playerTags: ['P1', 'P2'] });
      const tags = Array.from(multi.button('Alpha').querySelectorAll('span.rounded-full')).map((s) => s.textContent);
      expect(tags).toEqual(['P1', 'P2']);
      expect(multi.button('Alpha').querySelector('.bg-\\[\\#4ff4f9\\]')).toBeInTheDocument();
      expect(multi.button('Alpha').querySelector('.bg-\\[\\#ff6fb5\\]')).toBeInTheDocument();
      multi.unmount();

      const solo = renderOptions({ picks, playerTags: ['P1'] });
      expect(solo.button('Alpha').querySelectorAll('span.rounded-full')).toHaveLength(0);
    });
  });

  describe('revelacao', () => {
    it('desabilita todas, marca a correta com check e mostra faiscas', () => {
      const { button } = renderOptions({ revealed: true });
      OPTIONS.forEach((option) => expect(button(option)).toBeDisabled());
      expect(button('Bravo')).toHaveTextContent('✓');
      expect(button('Bravo')).toHaveClass('border-[#6dff9c]');
      expect(button('Bravo').querySelectorAll(SPARK_SELECTOR)).toHaveLength(8);
      // As demais ficam esmaecidas e sem marca.
      expect(button('Alpha')).toHaveClass('opacity-60');
      expect(button('Alpha')).not.toHaveTextContent('✓');
      expect(button('Alpha')).not.toHaveTextContent('✗');
    });

    it('marca o palpite errado com X em vermelho', () => {
      const { button } = renderOptions({
        revealed: true,
        picks: [{ playerId: 0, answer: 'Charlie' }],
      });
      expect(button('Charlie')).toHaveTextContent('✗');
      expect(button('Charlie')).toHaveClass('border-[#ff6b6b]');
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

    it('com reduced motion nao ha faiscas', () => {
      setReducedMotion(true);
      const { button } = renderOptions({ revealed: true, picks: [{ playerId: 0, answer: 'Alpha' }] });
      expect(button('Bravo').querySelectorAll(SPARK_SELECTOR)).toHaveLength(0);
      expect(button('Bravo')).toHaveTextContent('✓');
      expect(button('Alpha')).toHaveTextContent('✗');
    });
  });

  describe('ondas ao clicar (ripple)', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
        left: 10,
        top: 5,
        width: 100,
        height: 40,
        right: 110,
        bottom: 45,
        x: 10,
        y: 5,
        toJSON: () => ({}),
      });
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('cria a onda na posicao do clique, somente no botao clicado, e remove apos 650ms', () => {
      const { button } = renderOptions();
      fireEvent.click(button('Bravo'), { clientX: 40, clientY: 25 });
      const dot = button('Bravo').querySelector('.ripple-dot') as HTMLElement;
      expect(dot).toBeInTheDocument();
      expect(dot.style.left).toBe('30px');
      expect(dot.style.top).toBe('20px');
      expect(document.querySelectorAll('.ripple-dot')).toHaveLength(1);

      act(() => {
        vi.advanceTimersByTime(649);
      });
      expect(document.querySelectorAll('.ripple-dot')).toHaveLength(1);
      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(document.querySelectorAll('.ripple-dot')).toHaveLength(0);
    });

    it('cliques sem coordenadas (teclado) usam o centro do botao', () => {
      const { button } = renderOptions();
      // clientX == left e clientY == top => diferenca 0 => cai no centro.
      fireEvent.click(button('Alpha'), { clientX: 10, clientY: 5 });
      const dot = button('Alpha').querySelector('.ripple-dot') as HTMLElement;
      expect(dot.style.left).toBe('50px');
      expect(dot.style.top).toBe('20px');
    });

    it('varios cliques geram ondas independentes que expiram em ordem', () => {
      const { button } = renderOptions();
      fireEvent.click(button('Alpha'), { clientX: 20, clientY: 15 });
      act(() => {
        vi.advanceTimersByTime(300);
      });
      fireEvent.click(button('Alpha'), { clientX: 30, clientY: 15 });
      expect(document.querySelectorAll('.ripple-dot')).toHaveLength(2);
      act(() => {
        vi.advanceTimersByTime(350);
      });
      expect(document.querySelectorAll('.ripple-dot')).toHaveLength(1);
      act(() => {
        vi.advanceTimersByTime(300);
      });
      expect(document.querySelectorAll('.ripple-dot')).toHaveLength(0);
    });

    it('com reduced motion nao cria ondas, mas ainda seleciona', () => {
      setReducedMotion(true);
      const { button, props } = renderOptions();
      fireEvent.click(button('Alpha'), { clientX: 20, clientY: 15 });
      expect(document.querySelectorAll('.ripple-dot')).toHaveLength(0);
      expect(props.onSelect).toHaveBeenCalledWith('Alpha');
    });
  });
});
