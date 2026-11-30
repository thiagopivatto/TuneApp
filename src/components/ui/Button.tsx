import { ButtonHTMLAttributes, MouseEvent, ReactNode, forwardRef } from 'react';
import { playUiClick } from '../../utils/uiSound';

export type ButtonVariant = 'primary' | 'green' | 'blue' | 'pink' | 'orange' | 'red' | 'light' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'xl';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Ocupa toda a largura disponivel. */
  block?: boolean;
  /** Icone/emoji exibido antes do texto. */
  icon?: ReactNode;
}

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-candy-yellow text-ink hover:brightness-105',
  green: 'bg-candy-green text-ink hover:brightness-105',
  blue: 'bg-candy-blue text-ink hover:brightness-105',
  pink: 'bg-candy-pink text-white hover:brightness-105',
  orange: 'bg-candy-orange text-ink hover:brightness-105',
  red: 'bg-candy-red text-white hover:brightness-105',
  light: 'bg-white text-ink hover:bg-grape-50',
  ghost: 'bg-white/10 text-white border-white/40 shadow-none hover:bg-white/20',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'min-h-[2.25rem] px-3 text-sm',
  md: 'min-h-[2.75rem] px-4 text-base',
  lg: 'min-h-[3.25rem] px-6 text-lg',
  xl: 'min-h-[3.75rem] px-8 text-xl',
};

/**
 * Botao "de jogo": contorno escuro, sombra dura e efeito de afundar ao pressionar.
 * Variantes de cor (`variant`) e tamanhos (`size`) cobrem toda a interface.
 */
const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', block = false, icon, className = '', children, type = 'button', onClick, ...rest },
  ref
) {
  const shadow = variant === 'ghost' ? '' : 'border-ink shadow-pop-sm active:translate-y-[3px] active:shadow-none';
  const classes = [
    'inline-flex items-center justify-center gap-2 rounded-2xl border-[3px] font-display font-semibold',
    'select-none transition-all duration-100',
    'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/70',
    'disabled:opacity-50 disabled:cursor-not-allowed disabled:active:translate-y-0',
    shadow,
    VARIANTS[variant],
    SIZES[size],
    block ? 'w-full' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      ref={ref}
      type={type}
      className={classes}
      onClick={(event: MouseEvent<HTMLButtonElement>) => {
        playUiClick();
        onClick?.(event);
      }}
      {...rest}
    >
      {icon !== undefined && icon !== null && (
        <span aria-hidden="true" className="shrink-0 leading-none">
          {icon}
        </span>
      )}
      {children}
    </button>
  );
});

export default Button;
