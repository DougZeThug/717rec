import { ExternalLink, LucideIcon } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';

import { Button } from '@/components/ui/button';
import { growingButton } from '@/components/ui/button-variants';
import { cn } from '@/lib/utils';

interface EmptyStateAction {
  label: string;
  onClick?: () => void;
  /** An in-app address: the action is then a link that looks like the button. */
  href?: string;
  variant?: 'default' | 'outline' | 'secondary' | 'ghost';
  icon?: LucideIcon;
}

interface SecondaryLink {
  label: string;
  href: string;
  external?: boolean;
}

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actions?: EmptyStateAction[];
  secondaryLink?: SecondaryLink;
  className?: string;
  iconClassName?: string;
  /**
   * Heading level for the title. Defaults to h3. Pass "h1" where the empty
   * state is the whole page, as it is on the page-not-found screen.
   */
  titleAs?: 'h1' | 'h2' | 'h3';
}

const EMPTY_ACTIONS: EmptyStateAction[] = [];

const secondaryLinkClassName =
  'text-sm text-muted-foreground hover:text-primary transition-colors inline-flex min-h-6 items-center gap-1';

/**
 * Reusable illustrated empty state component
 * Provides consistent empty states across the app with actionable CTAs
 */
const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon,
  title,
  description,
  actions = EMPTY_ACTIONS,
  secondaryLink,
  className,
  iconClassName,
  titleAs = 'h3',
}) => {
  const TitleHeading = titleAs;

  return (
    <div
      // `paper-note`: on the quiet paper pages an empty state is a plain
      // printed note, with no frame and no picture (src/styles/paper.css).
      className={cn(
        'paper-note flex flex-col items-center justify-center py-12 px-4 text-center',
        className
      )}
    >
      {/* Icon container. Paper hides it whole
          (`paper-note-art`), so its bottom margin leaves no gap. */}
      <div className="paper-note-art relative mb-6">
        {/* Background glow effect */}
        <div className="paper-glow absolute inset-0 bg-primary/10 rounded-full blur-xl scale-150" />

        {/* Icon circle. */}
        <div
          className={cn(
            'paper-note-icon relative flex items-center justify-center size-20 rounded-full',
            'bg-muted/50 border border-border/50',
            iconClassName
          )}
        >
          <Icon className="size-10 text-muted-foreground" />
        </div>
      </div>

      {/* Title */}
      <TitleHeading className="text-xl font-bebas tracking-wide text-foreground mb-2">
        {title}
      </TitleHeading>

      {/* Description */}
      <p className="text-muted-foreground max-w-sm mb-6 font-inter">{description}</p>

      {/* Action buttons */}
      {actions.length > 0 && (
        <div className="flex flex-wrap gap-3 justify-center">
          {actions.map((action) => {
            const ActionIcon = action.icon;
            const content = (
              <>
                {ActionIcon && <ActionIcon className="size-4 mr-2" />}
                {action.label}
              </>
            );
            return (
              <Button
                // A label can change while its button has focus: a link stays the same link.
                key={action.href ?? action.label}
                variant={action.variant || 'default'}
                onClick={action.onClick}
                className={cn('min-w-[120px]', growingButton)}
                asChild={Boolean(action.href)}
              >
                {action.href ? <Link to={action.href}>{content}</Link> : content}
              </Button>
            );
          })}
        </div>
      )}

      {/* Secondary link. An in-app address goes through the router; a raw
          anchor used to reload the whole app and discard the cache. */}
      {secondaryLink && (
        <div className="mt-4">
          {secondaryLink.external ? (
            <a
              href={secondaryLink.href}
              target="_blank"
              rel="noopener noreferrer"
              className={secondaryLinkClassName}
            >
              {secondaryLink.label}
              <ExternalLink className="size-3" />
            </a>
          ) : (
            <Link to={secondaryLink.href} className={secondaryLinkClassName}>
              {secondaryLink.label}
            </Link>
          )}
        </div>
      )}
    </div>
  );
};

export { EmptyState };
