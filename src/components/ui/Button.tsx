import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--sf-accent-primary)] text-[var(--sf-btn-primary-text)] hover:bg-[var(--sf-accent-primary-hover)] border border-transparent',
  secondary:
    'bg-[var(--sf-bg-stone-warm)] text-[var(--sf-text-primary)] hover:bg-[var(--sf-bg-subtle)] border border-[var(--sf-border-strong)]',
  outline:
    'bg-[var(--sf-bg-surface)] text-[var(--sf-text-primary)] border border-[var(--sf-border-strong)] hover:border-[var(--sf-text-primary)] hover:bg-[var(--sf-bg-subtle)]',
  ghost:
    'bg-transparent text-[var(--sf-text-secondary)] border border-transparent hover:text-[var(--sf-text-primary)] hover:bg-[var(--sf-bg-subtle)]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[40px] px-4 py-2 text-xs',
  md: 'min-h-[44px] px-5 py-2.5 text-sm',
  lg: 'min-h-[48px] px-6 py-3 text-sm',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  disabled,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled}
      className={[
        'inline-flex items-center justify-center gap-2 rounded-[var(--sf-radius-md)] font-medium tracking-tight',
        'whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer',
        'disabled:opacity-55 disabled:cursor-not-allowed',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      ].join(' ')}
      {...rest}
    >
      {children}
    </button>
  );
}
