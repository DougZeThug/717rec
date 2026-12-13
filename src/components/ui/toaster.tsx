import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from '@/components/ui/toast';
import { useSeasonalThemeBase } from '@/hooks/useSeasonalTheme';
import { useToast } from '@/hooks/useToast';
import { cn } from '@/lib/utils';

/**
 * The paper toast, outside winter: a square note with a 1.5px ink frame, a
 * 6px logo-orange bar on the left and a hard 4px ink shadow (cream in dark
 * mode). It comes after the toast's own classes, so it wins where they clash.
 * Error and success toasts keep their fill colour.
 */
const paperToast =
  'rounded-none border-[1.5px] border-solid border-paper-ink border-l-[6px] border-l-paper-orange shadow-[4px_4px_0_var(--color-paper-ink)] dark:border-paper-cream dark:border-l-paper-orange dark:shadow-[4px_4px_0_var(--color-paper-cream)]';

/** A paper toast title prints in mono caps. */
const paperToastTitle = 'font-mono uppercase tracking-[0.04em]';

export function Toaster() {
  const { toasts } = useToast();
  // Toasts sit outside the page, so the paper look is set here. Winter keeps
  // the old toast.
  const paper = !useSeasonalThemeBase().isWinterTheme;

  return (
    <ToastProvider>
      {toasts.map(function ({ id, title, description, action, className, ...props }) {
        return (
          <Toast key={id} className={cn(className, paper && paperToast)} {...props}>
            <div className="grid gap-1">
              {title && (
                <ToastTitle className={paper ? paperToastTitle : undefined}>{title}</ToastTitle>
              )}
              {description && <ToastDescription>{description}</ToastDescription>}
            </div>
            {action}
            <ToastClose />
          </Toast>
        );
      })}
      <ToastViewport />
    </ToastProvider>
  );
}
