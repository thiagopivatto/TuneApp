import { useLanguage } from '../../context/LanguageContext';
import Button from '../ui/Button';
import Modal from '../ui/Modal';

interface Props {
  open: boolean;
  onContinue: () => void;
  onQuit: () => void;
}

/** Confirmacao de saida (usa o Modal do design system: Esc, clique no fundo e foco acessivel). */
export default function QuitDialog({ open, onContinue, onQuit }: Props) {
  const { t } = useLanguage();

  return (
    <Modal open={open} onClose={onContinue} title={t('quitConfirm')} size="sm" closeLabel={t('back')}>
      <div className="grid grid-cols-2 gap-3">
        <Button variant="blue" size="lg" block onClick={onContinue}>
          {t('continue')}
        </Button>
        <Button variant="red" size="lg" block onClick={onQuit}>
          {t('quit')}
        </Button>
      </div>
    </Modal>
  );
}
