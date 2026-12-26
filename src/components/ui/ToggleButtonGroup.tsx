import { LucideIcon } from 'lucide-react';

import { cn } from '@/lib/utils';

export interface ToggleOption<T extends string> {
  value: T;
  label: string;
  /** A second line under the label (segmented only), such as a record: "6–4", read as words. */
  detail?: { printed: string; spoken: string };
  icon?: LucideIcon;
  activeClassName?: string;
}

export interface ToggleButtonGroupProps<T extends string> {
  options: ToggleOption<T>[];
  value: T;
  onChange: (value: T) => void;
  variant?: 'pills' | 'segmented';
  className?: string;
}

/** Single-select button group rendered as pills (default) or a segmented control. */
export function ToggleButtonGroup<T extends string>({
  options,
  value,
  onChange,
  variant = 'pills',
  className,
}: ToggleButtonGroupProps<T>) {
  if (variant === 'segmented') {
    return (
      <div
        className={cn(
          'paper-seg inline-flex max-w-full flex-wrap rounded-lg bg-muted p-0.5 shadow-xs',
          className
        )}
      >
        {options.map((option) => {
          const Icon = option.icon;
          const isActive = value === option.value;

          return (
            <button
              type="button"
              key={option.value}
              // Without this a screen reader hears a row of buttons with no way
              // to tell which one is on.
              aria-pressed={isActive}
              onClick={() => onChange(option.value)}
              className={cn(
                'min-h-11 px-3 py-1 text-sm rounded-md transition-all',
                Icon && 'flex items-center gap-1.5',
                isActive
                  ? option.activeClassName || 'bg-primary text-primary-foreground'
                  : 'hover:bg-muted-foreground/10'
              )}
            >
              {Icon && <Icon className="size-4" />}
              {option.label}
              {option.detail && (
                <>
                  <span aria-hidden="true" className="block whitespace-nowrap tabular-nums">
                    {option.detail.printed}
                  </span>
                  <span className="sr-only">, {option.detail.spoken}</span>
                </>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  // Pills variant (default)
  return (
    <div className={cn('flex gap-2', className)}>
      {options.map((option) => {
        const Icon = option.icon;
        const isActive = value === option.value;

        return (
          <button
            type="button"
            key={option.value}
            aria-pressed={isActive}
            onClick={() => onChange(option.value)}
            className={cn(
              'flex-1 min-h-11 px-3 py-1.5 rounded-lg font-medium text-sm transition-colors',
              'flex items-center justify-center gap-1.5',
              isActive
                ? option.activeClassName || 'bg-primary/10 text-primary-text dark:bg-primary/20'
                : 'bg-muted/50 text-muted-foreground hover:bg-muted'
            )}
          >
            {Icon && <Icon className="size-4" />}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
