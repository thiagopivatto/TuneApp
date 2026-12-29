import { ReactNode, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  /** Nome acessível do menu e título exibido no topo. */
  title: string;
  closeLabel: string;
  children: ReactNode;
}

/**
 * Menu lateral (esquerda). Fecha com Esc, tocando no fundo ou no X; o foco entra no botão de fechar
 * e volta para quem abriu. O conteúdo rola por dentro quando a tela é baixa.
 */
export default function Drawer({ open, onClose, title, closeLabel, children }: DrawerProps) {
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      opener?.focus?.();
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="drawer-backdrop"
          data-testid="drawer-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-scrim/70"
          onClick={onClose}
        >
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'tween', duration: 0.2 }}
            onClick={(event) => event.stopPropagation()}
            className="bento-drawer flex h-full w-[min(20rem,85vw)] flex-col gap-3 overflow-y-auto border-r border-white/15 bg-paper p-3 pt-[max(0.75rem,env(safe-area-inset-top))] text-white shadow-pop-lg"
          >
            <div className="flex shrink-0 items-center justify-between gap-2">
              <h2 className="font-display text-xl font-bold text-white">{title}</h2>
              <button
                ref={closeRef}
                type="button"
                onClick={onClose}
                aria-label={closeLabel}
                className="h-10 w-10 shrink-0 rounded-full border border-white/25 bg-white/10 text-white font-display font-bold leading-none hover:bg-white/20 active:scale-95"
              >
                <span aria-hidden="true">✕</span>
              </button>
            </div>
            <div className="flex min-h-0 flex-1 flex-col gap-2">{children}</div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
