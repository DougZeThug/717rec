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

export function Toaster() {
  const { toasts } = useToast();
  // Toasts sit outside the page, so the paper look is set here: a square note
  // with a hard ink shadow and an orange bar (src/styles/paper.css). Winter
  // keeps the old toast.
  const paper = !useSeasonalThemeBase().isWinterTheme;

  return (
    <ToastProvider>
      {toasts.map(function ({ id, title, description, action, className, ...props }) {
        return (
          <Toast key={id} className={cn(paper && 'paper-toast', className)} {...props}>
            <div className="grid gap-1">
              {title && <ToastTitle>{title}</ToastTitle>}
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
