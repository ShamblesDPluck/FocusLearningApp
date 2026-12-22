import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium transition-[background-color,color,border-color,opacity,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:pointer-events-none disabled:opacity-50 select-none active:translate-y-px',
  {
    variants: {
      variant: {
        default: 'bg-primary text-[var(--primary-foreground)] hover:brightness-110 shadow-sm',
        secondary: 'bg-card2 text-foreground border border-border hover:bg-hover',
        outline: 'border border-border bg-transparent text-foreground hover:bg-hover',
        ghost: 'text-foreground hover:bg-hover',
        danger: 'bg-danger text-[#2a0808] hover:brightness-105 font-semibold',
        success: 'bg-success text-[#052e22] hover:brightness-105 font-semibold',
        subtle: 'bg-primary/12 text-primary hover:bg-primary/20',
        link: 'text-primary underline-offset-4 hover:underline px-0 h-auto',
      },
      size: {
        xs: 'h-7 px-2.5 text-xs rounded-lg gap-1.5',
        sm: 'h-8 px-3 text-xs rounded-lg',
        md: 'h-9 px-4',
        lg: 'h-11 px-5 text-[0.95rem]',
        icon: 'h-9 w-9',
        'icon-sm': 'h-8 w-8 rounded-lg',
        'icon-xs': 'h-7 w-7 rounded-lg',
      },
    },
    defaultVariants: { variant: 'default', size: 'md' },
  },
);

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, loading = false, disabled, children, type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
      {children}
    </button>
  ),
);
Button.displayName = 'Button';
