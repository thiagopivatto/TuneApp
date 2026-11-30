import { useLanguage } from '../../context/LanguageContext';
import Button from '../ui/Button';

interface Props {
  onStart: () => void;
}

/** Aviso de audio bloqueado pelo navegador: um botao enorme para iniciar a musica. */
export default function AudioBlockedOverlay({ onStart }: Props) {
  const { t } = useLanguage();

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-scrim/80 p-4">
      <Button variant="primary" size="xl" onClick={onStart}>
        ▶ {t('audioBlocked')}
      </Button>
    </div>
  );
}
