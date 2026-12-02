import React from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger' | 'success';
export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#0B192C] text-white hover:bg-[#13263E] border border-transparent shadow-[0_1px_2px_rgba(11,25,44,0.14)]',
  accent:
    'bg-[#D95D16] text-white hover:bg-[#C25010] border border-transparent shadow-[0_1px_2px_rgba(217,93,22,0.2)]',
  secondary:
    'bg-white text-[#0B192C] border border-[#0B192C]/15 hover:bg-[#FAF9F6] hover:border-[#0B192C]/30 shadow-[0_1px_2px_rgba(11,25,44,0.04)]',
  ghost:
    'bg-transparent text-[#0B192C]/75 hover:text-[#0B192C] hover:bg-[#0B192C]/5 border border-transparent',
  danger:
    'bg-white text-[#B91C1C] border border-[#B91C1C]/25 hover:bg-[#B91C1C]/8',
  success:
    'bg-[#15803D] text-white hover:bg-[#166534] border border-transparent',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  xs: 'h-7 px-2.5 text-[11px] rounded-md gap-1.5',
  sm: 'h-8 px-3 text-xs rounded-lg gap-1.5',
  md: 'h-9 px-4 text-xs rounded-lg gap-2',
  lg: 'h-11 px-5 text-sm rounded-lg gap-2',
};

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  leftIcon,
  rightIcon,
  disabled,
  className = '',
  children,
  type = 'button',
  ...rest
}) => {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center font-semibold tracking-tight transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...rest}
    >
      {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" /> : leftIcon}
      <span>{children}</span>
      {!loading && rightIcon}
    </button>
  );
};
