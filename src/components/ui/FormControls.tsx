import React from 'react';

interface FieldProps {
  label?: string;
  htmlFor?: string;
  hint?: string;
  error?: string | null;
  required?: boolean;
  children: React.ReactNode;
  className?: string;
}

export const Field: React.FC<FieldProps> = ({
  label,
  htmlFor,
  hint,
  error,
  required,
  children,
  className = '',
}) => (
  <div className={`space-y-1.5 ${className}`}>
    {label && (
      <label
        htmlFor={htmlFor}
        className="block text-xs font-semibold text-[#0B192C]/85 tracking-tight"
      >
        {label}
        {required && <span className="text-[#D95D16] ml-0.5">*</span>}
      </label>
    )}
    {children}
    {error ? (
      <p className="text-[11px] font-medium text-[#B91C1C]">{error}</p>
    ) : hint ? (
      <p className="text-[11px] text-[#0B192C]/55">{hint}</p>
    ) : null}
  </div>
);

const CONTROL_BASE =
  'w-full bg-white border border-[#0B192C]/15 rounded-lg text-sm text-[#0B192C] placeholder:text-[#0B192C]/40 transition-colors focus:outline-none focus:border-[#D95D16] focus:ring-2 focus:ring-[#D95D16]/15 disabled:bg-[#FAF9F6] disabled:text-[#0B192C]/55';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  compact?: boolean;
  mono?: boolean;
  leftIcon?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ compact = false, mono = false, leftIcon, className = '', ...props }, ref) => (
    <div className="relative">
      {leftIcon && (
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#0B192C]/40 pointer-events-none">
          {leftIcon}
        </span>
      )}
      <input
        ref={ref}
        className={`${CONTROL_BASE} ${compact ? 'h-8 px-2.5 text-xs' : 'h-9 px-3 text-sm'} ${
          leftIcon ? 'pl-9' : ''
        } ${mono ? 'font-mono tabular-nums' : ''} ${className}`}
        {...props}
      />
    </div>
  )
);
Input.displayName = 'Input';

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  compact?: boolean;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ compact = false, className = '', children, ...props }, ref) => (
    <select
      ref={ref}
      className={`${CONTROL_BASE} ${
        compact ? 'h-8 px-2.5 text-xs' : 'h-9 px-3 text-sm'
      } cursor-pointer ${className}`}
      {...props}
    >
      {children}
    </select>
  )
);
Select.displayName = 'Select';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className = '', ...props }, ref) => (
    <textarea
      ref={ref}
      className={`${CONTROL_BASE} p-3 text-sm leading-relaxed ${className}`}
      {...props}
    />
  )
);
Textarea.displayName = 'Textarea';
