import { Slot } from '@radix-ui/react-slot';
import { type VariantProps } from 'class-variance-authority';
import React from 'react';

import { useSeasonalThemeBase } from '@/hooks/useSeasonalTheme';
import { cn } from '@/lib/utils';

import { buttonClasses, buttonVariants } from './button-variants';

interface ButtonProps
  extends
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    Omit<VariantProps<typeof buttonVariants>, 'paper'> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    // Paper outside winter (button-variants.ts). There the default button
    // stays still: no grow, no lift and no press.
    const paper = !useSeasonalThemeBase().isWinterTheme;
    const still = paper && (variant === undefined || variant === 'default');
    return (
      <Comp
        className={cn(
          buttonClasses({ variant, size, paper, className }),
          // Pressed state for solid buttons only (not ghost/outline in navbar)
          variant !== 'ghost' &&
            variant !== 'outline' &&
            !still &&
            'active:scale-[0.97] hover:shadow-md active:shadow-xs',
          // Subtle hover scale for the primary button variant only
          variant === 'default' && !still && 'hover:scale-[1.02]'
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

export { Button };
