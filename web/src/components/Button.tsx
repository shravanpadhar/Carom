import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

type Variant = 'primary' | 'secondary' | 'ghost';
const base =
  'inline-flex items-center justify-center gap-2 rounded-ctl font-medium min-h-[44px] px-4 text-[15px] transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed select-none';
const variants: Record<Variant, string> = {
  primary: 'bg-accent text-[#1a1408] hover:bg-[#ebb24e] active:bg-[#cf952f]',
  secondary: 'border border-line bg-surface text-ink hover:bg-surface-2',
  ghost: 'text-ink hover:bg-surface-2',
};

export const buttonClass = (v: Variant = 'primary', extra = '') => `${base} ${variants[v]} ${extra}`;

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  loading?: boolean;
  children: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, Props>(function Button(
  { variant = 'primary', loading, children, className = '', disabled, ...rest },
  ref,
) {
  return (
    <button ref={ref} className={buttonClass(variant, className)} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading && <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {children}
    </button>
  );
});

export function ButtonLink({ to, variant = 'primary', children, className = '' }: { to: string; variant?: Variant; children: ReactNode; className?: string }) {
  return (
    <Link to={to} className={buttonClass(variant, `no-underline ${className}`)}>
      {children}
    </Link>
  );
}
