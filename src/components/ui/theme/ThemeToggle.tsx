import { Moon, Sun } from 'lucide-react';
import { useTheme } from 'next-themes';
import React, { useCallback } from 'react';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface ThemeToggleProps {
  className?: string;
  variant?: 'default' | 'outline' | 'ghost';
  size?: 'default' | 'sm' | 'lg' | 'icon';
}

const themeOrder: readonly string[] = ['light', 'dark'];

/** Button that cycles the app theme: light, dark. */
const ThemeToggle: React.FC<ThemeToggleProps> = ({
  className,
  variant = 'outline',
  size = 'icon',
}) => {
  // No "mounted" gate: this app renders only in the browser, and next-themes
  // reads the saved theme before the first render, so the icon is right at once.
  const { theme, setTheme, resolvedTheme } = useTheme();

  const cycleTheme = useCallback(() => {
    const currentIndex = themeOrder.indexOf(theme ?? 'dark');
    /** Wraps around to the first theme after the last one. */
    const nextIndex = (currentIndex + 1) % themeOrder.length;
    const next = themeOrder[nextIndex];
    setTheme(next);
    localStorage.setItem('theme', next);
  }, [theme, setTheme]);

  /** Picks the button icon — moon or sun — to match the active theme. */
  const getCurrentIcon = () => {
    if (resolvedTheme === 'dark' || theme === 'dark') {
      return <Moon className="size-5" />;
    }
    return <Sun className="size-5" />;
  };

  return (
    <Button
      // It paints its own edge (`border-border`), so the outline takes no paper look.
      variant={variant === 'outline' ? 'outlinePainted' : variant}
      size={size}
      className={cn(
        // `size="sm"` (the header) is 42px wide; every button here is at least 44px to tap.
        'min-w-[44px] rounded-full transition-all duration-300',
        // The top bar's orange focus outline (src/styles/paper.css) would beat the
        // paper button's ink one, so it is `!important` here (cream in dark mode).
        'paper-theme-toggle text-foreground hover:bg-muted border-border focus-visible:outline-paper-ink! dark:focus-visible:outline-paper-cream!',
        className
      )}
      aria-label="Toggle theme"
      title="Toggle theme"
      onClick={cycleTheme}
    >
      {getCurrentIcon()}
    </Button>
  );
};

export default ThemeToggle;
