// skipcq: JS-C1003 -- Radix documents this namespace import; its parts are used as Name.Root, Name.Content and so on.
import * as SwitchPrimitives from '@radix-ui/react-switch';
import React from 'react';

import { useSeasonalThemeBase } from '@/hooks/useSeasonalTheme';
import { cn } from '@/lib/utils';

// Paper outside winter: a square ink slot, open paper when off and logo
// orange when on, with a square ink knob (cream when off in dark mode).
// Winter keeps the round switch.
const paperSwitch =
  'rounded-none border-paper-ink data-[state=checked]:bg-paper-orange data-[state=unchecked]:bg-transparent dark:border-[rgb(244_241_234/0.6)]';
const paperSwitchThumb =
  'rounded-none shadow-none bg-paper-ink dark:data-[state=unchecked]:bg-paper-cream';

const Switch = React.forwardRef<
  React.ElementRef<typeof SwitchPrimitives.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitives.Root>
>(({ className, ...props }, ref) => {
  const paper = !useSeasonalThemeBase().isWinterTheme;
  return (
    <SwitchPrimitives.Root
      className={cn(
        'paper-switch hit-area-44 peer inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary data-[state=unchecked]:bg-input',
        paper && paperSwitch,
        className
      )}
      {...props}
      ref={ref}
    >
      <SwitchPrimitives.Thumb
        className={cn(
          'paper-switch-thumb pointer-events-none block size-5 rounded-full bg-background shadow-lg ring-0 transition-transform data-[state=checked]:translate-x-5 data-[state=unchecked]:translate-x-0',
          paper && paperSwitchThumb
        )}
      />
    </SwitchPrimitives.Root>
  );
});
Switch.displayName = SwitchPrimitives.Root.displayName;

export { Switch };
