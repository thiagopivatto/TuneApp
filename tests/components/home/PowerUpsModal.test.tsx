import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PowerUpsModal from '../../../src/components/home/PowerUpsModal';
import { POWER_UP_TYPES } from '../../../src/types/game';
import { translations } from '../../../src/i18n/translations';
import { renderWithProviders } from '../../helpers/g8-render';

const en = translations.en;
const LABELS = [en.puFifty, en.puSkip, en.puTime, en.puDouble];
const DESCS = [en.puFiftyDesc, en.puSkipDesc, en.puTimeDesc, en.puDoubleDesc];
const ICONS = ['🎯', '⏭️', '⏱️', '✨'];
const KEYS = ['Q', 'W', 'E', 'R'];

describe('PowerUpsModal', () => {
  it('nao renderiza quando isOpen=false', () => {
    const { container } = renderWithProviders(<PowerUpsModal isOpen={false} onClose={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('lista os 4 power-ups com icone, nome, efeito e tecla', () => {
    renderWithProviders(<PowerUpsModal onClose={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: en.powerUpsTitle })).toHaveAttribute('aria-modal', 'true');
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(POWER_UP_TYPES.length);
    items.forEach((item, i) => {
      expect(item).toHaveTextContent(ICONS[i]);
      expect(item).toHaveTextContent(LABELS[i]);
      expect(item).toHaveTextContent(DESCS[i]);
      expect(item).toHaveTextContent(KEYS[i]);
    });
    expect(screen.getByText(en.powerUpsRule)).toBeInTheDocument();
  });

  it('fecha pelo X, pelo botao "Got it!", pelo fundo e com Escape', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    renderWithProviders(<PowerUpsModal onClose={onClose} />);

    await user.click(screen.getByRole('button', { name: 'Close' }));
    await user.click(screen.getByRole('button', { name: en.gotIt }));
    await user.click(screen.getByTestId('modal-backdrop'));
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(4);
  });
});
