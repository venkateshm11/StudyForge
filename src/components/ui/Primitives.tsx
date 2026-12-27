import React from 'react';
import { Loader2 } from 'lucide-react';

// Warm Premium strict opaque primitives — no glassmorphism, no gradients, no neon, 4-8px radius

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost' | 'success';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'secondary',
  size = 'md',
  loading = false,
  disabled,
  className,
  children,
  ...props
}) => {
  const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary:
      'bg-[#D9A65B] text-[#191B20] border border-[#D9A65B] hover:bg-[#E3B36C] font-semibold',
    secondary:
      'bg-[#31363E] text-[var(--text-primary)] border border-[var(--border-strong)] hover:bg-[#3A4049]',
    outline:
      'bg-transparent text-[var(--text-primary)] border border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]',
    danger:
      'bg-[#362222] text-[#E6A3A3] border border-[#B85C5C] hover:bg-[#462929]',
    success:
      'bg-[#223229] text-[#A2D4B5] border border-[#5F9A76] hover:bg-[#2A3F33]',
    ghost:
      'bg-transparent text-[var(--text-secondary)] border border-transparent hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
  };

  const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
    sm: 'px-3 py-1.5 text-xs rounded-[4px] gap-1.5',
    md: 'px-4 py-2 text-sm rounded-[6px] gap-2',
    lg: 'px-5 py-3 text-sm rounded-[6px] gap-2',
  };

  return (
    <button
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center font-medium transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#D9A65B]',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />}
      {children}
    </button>
  );
};

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  elevated?: boolean;
  accent?: boolean;
}

export const Card: React.FC<CardProps> = ({
  elevated = false,
  accent = false,
  className,
  children,
  ...props
}) => (
  <div
    className={cn(
      'rounded-[6px] border transition-colors',
      elevated ? 'bg-[var(--bg-elevated)]' : 'bg-[var(--bg-panel)]',
      accent ? 'border-[#D9A65B]' : 'border-[var(--border-subtle)]',
      className
    )}
    {...props}
  >
    {children}
  </div>
);

interface BadgeProps {
  tone?: 'neutral' | 'gold' | 'success' | 'danger' | 'warning' | 'info';
  className?: string;
  children: React.ReactNode;
}

export const Badge: React.FC<BadgeProps> = ({ tone = 'neutral', className, children }) => {
  const tones: Record<NonNullable<BadgeProps['tone']>, string> = {
    neutral: 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]',
    gold: 'bg-[#3B3124] text-[#D9A65B] border-[#785C33]',
    success: 'bg-[#223229] text-[#8AC4A0] border-[#426E53]',
    danger: 'bg-[#362222] text-[#E09A9A] border-[#7D4040]',
    warning: 'bg-[#362B1E] text-[#DEB173] border-[#7C5B31]',
    info: 'bg-[#222D36] text-[#97B8D1] border-[#40596C]',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium tracking-wide uppercase border rounded-[4px] whitespace-nowrap',
        tones[tone],
        className
      )}
    >
      {children}
    </span>
  );
};

export const FieldLabel: React.FC<{ htmlFor?: string; children: React.ReactNode; className?: string }> = ({
  htmlFor,
  children,
  className,
}) => (
  <label
    htmlFor={htmlFor}
    className={cn('block text-xs font-medium text-[var(--text-secondary)] mb-1.5', className)}
  >
    {children}
  </label>
);

export const Input: React.FC<React.InputHTMLAttributes<HTMLInputElement>> = ({ className, ...props }) => (
  <input
    className={cn(
      'w-full bg-[var(--bg-input)] text-[var(--text-primary)] border border-[var(--border-strong)] rounded-[4px] px-3 py-2 text-sm placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#D9A65B] disabled:opacity-60',
      className
    )}
    {...props}
  />
);

export const Select: React.FC<React.SelectHTMLAttributes<HTMLSelectElement>> = ({
  className,
  children,
  ...props
}) => (
  <select
    className={cn(
      'w-full bg-[var(--bg-input)] text-[var(--text-primary)] border border-[var(--border-strong)] rounded-[4px] px-3 py-2 text-sm focus:outline-none focus:border-[#D9A65B] disabled:opacity-60 cursor-pointer',
      className
    )}
    {...props}
  >
    {children}
  </select>
);

export const Textarea: React.FC<React.TextareaHTMLAttributes<HTMLTextAreaElement>> = ({
  className,
  ...props
}) => (
  <textarea
    className={cn(
      'w-full bg-[var(--bg-input)] text-[var(--text-primary)] border border-[var(--border-strong)] rounded-[4px] px-3 py-2 text-sm placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[#D9A65B] resize-y min-h-[84px]',
      className
    )}
    {...props}
  />
);

export const ProgressBar: React.FC<{
  value: number; // 0..100
  color?: string;
  height?: 'sm' | 'md' | 'lg';
  label?: string;
}> = ({ value, color = '#D9A65B', height = 'md', label }) => {
  const clamped = Math.max(0, Math.min(100, value));
  const heights = { sm: 'h-1.5', md: 'h-2.5', lg: 'h-3.5' };
  return (
    <div
      className={cn('w-full bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[3px] overflow-hidden', heights[height])}
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <div
        className="h-full transition-all duration-300 ease-out"
        style={{ width: `${clamped}%`, backgroundColor: color }}
      />
    </div>
  );
};

export const ProgressRing: React.FC<{
  percent: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  children?: React.ReactNode;
}> = ({ percent, size = 180, strokeWidth = 10, color = '#D9A65B', children }) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped / 100);

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--bg-input)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="butt"
          className="transition-all duration-500 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
        {children}
      </div>
    </div>
  );
};

export const PageHeader: React.FC<{
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}> = ({ title, subtitle, actions }) => (
  <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-5 border-b border-[var(--border-subtle)] mb-6">
    <div className="min-w-0">
      <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
        {title}
      </h1>
      {subtitle && (
        <p className="text-sm text-[var(--text-secondary)] mt-1">{subtitle}</p>
      )}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
  </header>
);

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center text-center py-10 px-4 border border-dashed border-[var(--border-strong)] rounded-[6px] bg-[var(--bg-input)]/40">
    <div className="text-[var(--text-muted)] mb-3">{icon}</div>
    <h3 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h3>
    <p className="text-xs text-[var(--text-secondary)] mt-1 max-w-sm leading-relaxed">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const SectionTitle: React.FC<{
  children: React.ReactNode;
  right?: React.ReactNode;
  className?: string;
}> = ({ children, right, className }) => (
  <div className={cn('flex items-center justify-between gap-2 mb-3', className)}>
    <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
      {children}
    </h2>
    {right}
  </div>
);
