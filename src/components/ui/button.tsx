import { Slot } from '@radix-ui/react-slot';
import { type VariantProps } from 'class-variance-authority';
import React from 'react';

import { cn } from '@/lib/utils';

import { buttonClasses, buttonVariants } from './button-variants';

interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    // The paper look (button-variants.ts). The default, danger and painted
    // buttons stay still: no grow, no lift and no press.
    const still =
      variant === undefined ||
      variant === 'default' ||
      variant === 'danger' ||
      variant === 'painted';
    return (
      <Comp
        className={cn(
          buttonClasses({ variant, size, className }),
          // Pressed state for solid buttons only (not ghost/outline in navbar)
          variant !== 'ghost' &&
            variant !== 'outline' &&
            variant !== 'outlinePainted' &&
            !still &&
            'active:scale-[0.97] hover:shadow-md active:shadow-xs'
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = 'Button';

export { Button };
