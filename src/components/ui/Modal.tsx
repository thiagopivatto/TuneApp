import { ReactNode, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  /** Titulo exibido no cabecalho e usado como nome acessivel do dialogo. */
  title: string;
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /** Texto do botao de fechar (leitores de tela). */
  closeLabel?: string;
  /** Rodape fixo (ex.: botoes de acao). */
  footer?: ReactNode;
}

const WIDTHS: Record<NonNullable<ModalProps['size']>, string> = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-md',
  lg: 'sm:max-w-2xl',
  xl: 'sm:max-w-4xl',
};

/**
 * Dialogo padrao: no celular sobe de baixo (bottom sheet), no desktop fica centralizado.
 * Fecha com Esc, clicando no fundo ou no botao X. O conteudo rola por dentro.
 */
export default function Modal({ open, onClose, title, children, size = 'md', closeLabel = 'Close', footer }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="modal-backdrop"
          data-testid="modal-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-scrim/70 sm:p-4"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            onClick={(event) => event.stopPropagation()}
            className={`w-full ${WIDTHS[size]} max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border-[3px] border-ink bg-paper text-ink shadow-pop-lg overflow-hidden`}
          >
            <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-3 bg-candy-yellow border-b-[3px] border-ink">
              <h2 className="font-display text-xl font-bold truncate">{title}</h2>
              <button
                type="button"
                onClick={onClose}
                aria-label={closeLabel}
                className="shrink-0 w-9 h-9 rounded-full border-[3px] border-ink bg-white font-display font-bold leading-none hover:bg-grape-50 active:scale-95"
              >
                <span aria-hidden="true">✕</span>
              </button>
            </div>
            <div className="flex min-h-0 flex-1 flex-col scroll-y p-4">{children}</div>
            {footer && <div className="shrink-0 p-3 border-t-[3px] border-ink bg-white">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
