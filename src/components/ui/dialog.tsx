// skipcq: JS-C1003 -- Radix documents this namespace import; its parts are used as Name.Root, Name.Content and so on.
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import React from 'react';

import { paperBackdrop, paperDialog, paperOverlayTitle } from '@/components/ui/paper-overlay';
import { useSeasonalThemeBase } from '@/hooks/useSeasonalTheme';
import { cn } from '@/lib/utils';

const Dialog = DialogPrimitive.Root;

const DialogTrigger = DialogPrimitive.Trigger;

const DialogPortal = DialogPrimitive.Portal;

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => {
  // Paper outside winter (src/components/ui/paper-overlay.ts); winter keeps the old look.
  const paper = !useSeasonalThemeBase().isWinterTheme;
  return (
    <DialogPrimitive.Overlay
      ref={ref}
      className={cn(
        'paper-backdrop fixed inset-0 z-50 bg-black/80  data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0',
        paper && paperBackdrop,
        className
      )}
      {...props}
    />
  );
});
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
>(({ className, children, ...props }, ref) => {
  const paper = !useSeasonalThemeBase().isWinterTheme;
  return (
    <DialogPortal>
      <DialogOverlay />
      {/* On a phone: a 16px gap each side, never taller than the screen, and it
          scrolls inside. The cap is dvh only (no vh fallback) on purpose: a
          caller's own max-h-[...] must replace it through tailwind-merge, and a
          supports-[...] variant would not be replaced. */}
      <DialogPrimitive.Content
        ref={ref}
        className={cn(
          'paper-overlay fixed left-[50%] top-[50%] z-50 grid w-[calc(100%-2rem)] max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto translate-x-[-50%] translate-y-[-50%] gap-4 border border-border bg-background p-6 shadow-lg duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-bottom-[2%] data-[state=open]:slide-in-from-bottom-[2%] rounded-card',
          paper && paperDialog,
          className
        )}
        {...props}
      >
        {children}
        {/* The X is 16px: hit-area-44 gives it an invisible 44px tap area. (`absolute` still wins over its `position: relative`.) */}
        <DialogPrimitive.Close className="hit-area-44 absolute right-4 top-4 rounded-input opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none data-[state=open]:bg-accent data-[state=open]:text-muted-foreground">
          <X className="size-4" />
          <span className="sr-only">Close</span>
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPortal>
  );
});
DialogContent.displayName = DialogPrimitive.Content.displayName;

/** Dialog header wrapper: stacked layout, centered on mobile and left-aligned on desktop. */
const DialogHeader = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('flex flex-col space-y-2 text-center sm:text-left', className)} {...props} />
);
DialogHeader.displayName = 'DialogHeader';

/**
 * Dialog footer: stacks actions in DOM order on mobile, so the primary action
 * (last in the markup, per MODAL_PATTERNS.md) sits lowest and nearest the thumb.
 * Right-aligns them in a row from `sm` up.
 */
const DialogFooter = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      'flex flex-col gap-2 sm:flex-row sm:gap-0 sm:justify-end sm:space-x-2',
      className
    )}
    {...props}
  />
);
DialogFooter.displayName = 'DialogFooter';

const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => {
  const paper = !useSeasonalThemeBase().isWinterTheme;
  return (
    <DialogPrimitive.Title
      ref={ref}
      className={cn(
        'paper-overlay-title text-lg font-semibold leading-none tracking-tight',
        paper && paperOverlayTitle,
        className
      )}
      {...props}
    />
  );
});
DialogTitle.displayName = DialogPrimitive.Title.displayName;

const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn('text-sm text-muted-foreground', className)}
    {...props}
  />
));
DialogDescription.displayName = DialogPrimitive.Description.displayName;

export {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
};
