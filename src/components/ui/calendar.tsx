import { ChevronLeft, ChevronRight } from 'lucide-react';
import React from 'react';
import { DayPicker } from 'react-day-picker';

import { buttonClasses, buttonVariants } from '@/components/ui/button-variants';
import { useSeasonalThemeBase } from '@/hooks/useSeasonalTheme';
import { cn } from '@/lib/utils';

type CalendarProps = React.ComponentProps<typeof DayPicker>;

/** Date picker wrapping react-day-picker with the app's button styles and layout classes. */
function Calendar({ className, classNames, showOutsideDays = true, ...props }: CalendarProps) {
  // The month arrows take the paper outline look outside winter (button-variants.ts).
  const paper = !useSeasonalThemeBase().isWinterTheme;
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn('p-3 pointer-events-auto', className)}
      classNames={{
        months: 'flex flex-col sm:flex-row space-y-4 sm:space-x-4 sm:space-y-0',
        month: 'space-y-4',
        month_caption: 'flex justify-center pt-1 relative items-center',
        caption_label: 'text-sm font-medium',
        nav: 'space-x-1 flex items-center',
        // The arrows keep their look but are 44px wide to tap (they were 28px wide). The day cells
        // stay 36px wide on purpose: seven of them must fit a 320px phone.
        button_previous: buttonClasses({
          variant: 'outline',
          paper,
          className:
            'size-7 min-w-[44px] bg-transparent p-0 opacity-50 hover:opacity-100 absolute left-1',
        }),
        button_next: buttonClasses({
          variant: 'outline',
          paper,
          className:
            'size-7 min-w-[44px] bg-transparent p-0 opacity-50 hover:opacity-100 absolute right-1',
        }),
        month_grid: 'w-full border-collapse space-y-1',
        weekdays: 'flex',
        weekday: 'text-muted-foreground rounded-md w-9 font-normal text-[0.8rem]',
        week: 'flex w-full mt-2',
        day: 'size-9 text-center text-sm p-0 relative [&:has([aria-selected].range_end)]:rounded-r-md [&:has([aria-selected].outside)]:bg-accent/50 has-aria-[selected]:bg-accent first:has-aria-[selected]:rounded-l-md last:has-aria-[selected]:rounded-r-md focus-within:relative focus-within:z-20',
        day_button: cn(
          buttonVariants({ variant: 'ghost' }),
          'size-9 p-0 font-normal aria-selected:opacity-100'
        ),
        range_end: 'range_end',
        selected:
          'bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground',
        today: 'bg-accent text-accent-foreground',
        outside:
          'outside text-muted-foreground opacity-50 aria-selected:bg-accent/50 aria-selected:text-muted-foreground aria-selected:opacity-30',
        disabled: 'text-muted-foreground opacity-50',
        range_middle: 'aria-selected:bg-accent aria-selected:text-accent-foreground',
        hidden: 'invisible',
        ...classNames,
      }}
      components={{
        Chevron: (props) => {
          if (props.orientation === 'left') {
            return <ChevronLeft className="size-4" />;
          }
          return <ChevronRight className="size-4" />;
        },
      }}
      {...props}
    />
  );
}
Calendar.displayName = 'Calendar';

export { Calendar };
