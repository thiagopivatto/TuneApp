import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MatchChatDrawer from '../../../src/components/online/MatchChatDrawer';
import { translations } from '../../../src/i18n/translations';
import { renderWithProviders } from '../../helpers/g8-render';

const en = translations.en;

function setup(compact = false, lines: { id: string; sender: string; text: string }[] = []) {
  const onDraft = vi.fn();
  const onSend = vi.fn();
  const view = renderWithProviders(
    <MatchChatDrawer lines={lines} draft="" onDraft={onDraft} onSend={onSend} compact={compact} />
  );
  return { ...view, onDraft, onSend, user: userEvent.setup() };
}

beforeEach(() => {
  localStorage.setItem('language', 'en');
});

describe('MatchChatDrawer', () => {
  it('no modo largo o botao abre e fecha o painel', async () => {
    const { user } = setup(false);
    const toggle = screen.getByRole('button', { name: en.chatToggle });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    expect(screen.getByText(en.lobbyChatEmpty)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.chatClose })).toHaveAttribute('aria-expanded', 'true');
    await user.click(screen.getByRole('button', { name: en.chatClose }));
    expect(screen.queryByText(en.lobbyChatEmpty)).toBeNull();
  });

  it('mostra as mensagens, o rascunho e envia', async () => {
    const onDraft = vi.fn();
    const onSend = vi.fn();
    const user = userEvent.setup();
    renderWithProviders(
      <MatchChatDrawer
        lines={[{ id: '1', sender: 'Ana', text: 'oi' }]}
        draft="ola"
        onDraft={onDraft}
        onSend={onSend}
      />
    );
    await user.click(screen.getByRole('button', { name: en.chatToggle }));
    expect(screen.getByText('Ana:')).toBeInTheDocument();
    expect(screen.getByText('oi')).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: en.lobbyChatPlaceholder }), 'x');
    expect(onDraft).toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: en.lobbyChatSend }));
    expect(onSend).toHaveBeenCalledTimes(1);
  });

  it('mensagens novas com o painel fechado mostram o contador', () => {
    const { rerender } = setup(false);
    rerender(
      <MatchChatDrawer
        lines={[{ id: '1', sender: 'Ana', text: 'oi' }]}
        draft=""
        onDraft={vi.fn()}
        onSend={vi.fn()}
      />
    );
    expect(screen.getByText('1')).toBeInTheDocument();
  });

  it('no modo docked fica sempre visivel, sem botao de abrir/fechar', () => {
    renderWithProviders(
      <MatchChatDrawer docked lines={[{ id: '1', sender: 'Ana', text: 'oi' }]} draft="" onDraft={vi.fn()} onSend={vi.fn()} />
    );
    expect(screen.getByText(en.chatToggle)).toBeInTheDocument();
    expect(screen.getByText('oi')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: en.lobbyChatPlaceholder })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: en.chatClose })).toBeNull();
  });

  it('no modo compacto o icone abre o painel flutuante', async () => {
    const { user } = setup(true);
    await user.click(screen.getByRole('button', { name: en.chatToggle }));
    expect(screen.getByText(en.lobbyChatEmpty)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: en.chatClose }));
    expect(screen.queryByText(en.lobbyChatEmpty)).toBeNull();
  });
});
