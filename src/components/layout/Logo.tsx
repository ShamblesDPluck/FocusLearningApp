import { cn } from '@/lib/utils';

export function FocusFlowLogo({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={cn('shrink-0', className)}
      role="img"
      aria-label="FocusFlow Logo"
    >
      <rect width="32" height="32" rx="9" fill="var(--primary)" />
      <path d="M9.5 23.5V8.5H22V11.7H13.2V14.9H20.2V18H13.2V23.5H9.5Z" fill="var(--primary-foreground)" />
      <circle cx="23.3" cy="21.9" r="2.1" fill="var(--primary-foreground)" opacity="0.72" />
    </svg>
  );
}
