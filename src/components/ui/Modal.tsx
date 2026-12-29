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
            style={{ width: 'min(calc(100vw - 2rem), 42rem)', display: 'flex', flexDirection: 'column', alignItems: 'stretch' }}
            className={`modal-panel w-full shrink-0 items-stretch ${WIDTHS[size]} max-h-[92dvh] flex flex-col bento-card rounded-t-3xl sm:rounded-3xl border border-white/15 bg-paper text-ink shadow-pop-lg overflow-hidden`}
          >
            <div style={{ width: '100%', flexShrink: 0 }} className="modal-header w-full shrink-0 flex items-center justify-between gap-3 px-4 py-3 bg-[#1c2042] text-white border-b border-white/15">
              <h2 className="font-display text-xl font-bold truncate text-white">{title}</h2>
              <button
                type="button"
                onClick={onClose}
                aria-label={closeLabel}
                className="shrink-0 w-9 h-9 rounded-full border border-white/25 bg-white/10 text-white font-display font-bold leading-none hover:bg-white/20 active:scale-95"
              >
                <span aria-hidden="true">✕</span>
              </button>
            </div>
            <div style={{ width: '100%', flex: '1 1 auto', minHeight: 0 }} className="modal-content w-full flex min-h-0 flex-1 flex-col scroll-y p-4">{children}</div>
            {footer && <div style={{ width: '100%', flexShrink: 0 }} className="modal-footer w-full shrink-0 p-3 border-t border-white/15 bg-[#171b39]">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
