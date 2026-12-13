import React from 'react';
import { Drawer as DrawerPrimitive } from 'vaul';

import {
  paperBackdrop,
  paperDrawer,
  paperDrawerGrip,
  paperOverlayTitle,
} from '@/components/ui/paper-overlay';
import { useSeasonalThemeBase } from '@/hooks/useSeasonalTheme';
import { cn } from '@/lib/utils';

/** Vaul drawer root; scales the page background behind the drawer by default. */
const Drawer = ({
  shouldScaleBackground = true,
  ...props
}: React.ComponentProps<typeof DrawerPrimitive.Root>) => (
  <DrawerPrimitive.Root shouldScaleBackground={shouldScaleBackground} {...props} />
);
Drawer.displayName = 'Drawer';

const DrawerPortal = DrawerPrimitive.Portal;

const DrawerOverlay = React.forwardRef<
  React.ElementRef<typeof DrawerPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DrawerPrimitive.Overlay>
>(({ className, ...props }, ref) => {
  // Paper outside winter (src/components/ui/paper-overlay.ts); winter keeps the old look.
  const paper = !useSeasonalThemeBase().isWinterTheme;
  return (
    <DrawerPrimitive.Overlay
      ref={ref}
      className={cn(
        'paper-backdrop fixed inset-0 z-50 bg-black/80',
        paper && paperBackdrop,
        className
      )}
      {...props}
    />
  );
});
DrawerOverlay.displayName = DrawerPrimitive.Overlay.displayName;

const DrawerContent = React.forwardRef<
  React.ElementRef<typeof DrawerPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DrawerPrimitive.Content>
>(({ className, children, ...props }, ref) => {
  const paper = !useSeasonalThemeBase().isWinterTheme;
  return (
    <DrawerPortal>
      <DrawerOverlay />
      <DrawerPrimitive.Content
        ref={ref}
        className={cn(
          // pb keeps the last control clear of the iPhone home bar.
          'paper-overlay paper-drawer fixed inset-x-0 bottom-0 z-50 mt-24 flex h-auto flex-col rounded-t-[10px] border bg-background pb-[env(safe-area-inset-bottom,0px)]',
          paper && paperDrawer,
          className
        )}
        {...props}
      >
        <div
          className={cn(
            'paper-drawer-grip mx-auto mt-4 h-2 w-[100px] rounded-full bg-muted',
            paper && paperDrawerGrip
          )}
        />
        {children}
      </DrawerPrimitive.Content>
    </DrawerPortal>
  );
});
DrawerContent.displayName = 'DrawerContent';

/** Padded header block, centered on small screens and left-aligned on larger ones. */
const DrawerHeader = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('grid gap-1.5 p-4 text-center sm:text-left', className)} {...props} />
);
DrawerHeader.displayName = 'DrawerHeader';

/** Bottom-pinned footer that stacks its children vertically with padding. */
const DrawerFooter = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('mt-auto flex flex-col gap-2 p-4', className)} {...props} />
);
DrawerFooter.displayName = 'DrawerFooter';

const DrawerTitle = React.forwardRef<
  React.ElementRef<typeof DrawerPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DrawerPrimitive.Title>
>(({ className, ...props }, ref) => {
  const paper = !useSeasonalThemeBase().isWinterTheme;
  return (
    <DrawerPrimitive.Title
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
DrawerTitle.displayName = DrawerPrimitive.Title.displayName;

const DrawerDescription = React.forwardRef<
  React.ElementRef<typeof DrawerPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DrawerPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DrawerPrimitive.Description
    ref={ref}
    className={cn('text-sm text-muted-foreground', className)}
    {...props}
  />
));
DrawerDescription.displayName = DrawerPrimitive.Description.displayName;

export { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle };
