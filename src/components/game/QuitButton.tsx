import { useLanguage } from '../../context/LanguageContext';
import Button from '../ui/Button';

interface Props {
  onClick: () => void;
}

/** Botao "sair" do cabecalho: seta sempre visivel, texto a partir de telas maiores (alvo de toque >= 44px). */
export default function QuitButton({ onClick }: Props) {
  const { t } = useLanguage();

  return (
    <Button
      variant="ghost"
      size="sm"
      icon="←"
      aria-label={t('quit')}
      onClick={onClick}
      style={{ minHeight: '44px', minWidth: '44px' }}
    >
      <span className="max-sm:hidden">{t('quit')}</span>
    </Button>
  );
}
