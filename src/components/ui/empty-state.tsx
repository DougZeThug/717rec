import { m } from 'framer-motion';
import { ExternalLink, LucideIcon } from 'lucide-react';
import React from 'react';
import { Link } from 'react-router';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface EmptyStateAction {
  label: string;
  onClick: () => void;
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
 * Reusable illustrated empty state component with animated entrance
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
  const TitleHeading = m[titleAs];

  return (
    <m.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: 'easeOut' }}
      // `paper-note`: on the quiet paper pages an empty state is a plain
      // printed note, with no frame and no picture (src/styles/paper.css).
      className={cn(
        'paper-note flex flex-col items-center justify-center py-12 px-4 text-center',
        className
      )}
    >
      {/* Animated icon container with subtle pulse. Paper hides it whole
          (`paper-note-art`), so its bottom margin leaves no gap. */}
      <m.div
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.3, delay: 0.1 }}
        className="paper-note-art relative mb-6"
      >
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
      </m.div>

      {/* Title */}
      <TitleHeading
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.2 }}
        className="text-xl font-bebas tracking-wide text-foreground mb-2"
      >
        {title}
      </TitleHeading>

      {/* Description */}
      <m.p
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.3 }}
        className="text-muted-foreground max-w-sm mb-6 font-inter"
      >
        {description}
      </m.p>

      {/* Action buttons */}
      {actions.length > 0 && (
        <m.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.4 }}
          className="flex flex-wrap gap-3 justify-center"
        >
          {actions.map((action) => {
            const ActionIcon = action.icon;
            return (
              <Button
                key={action.label}
                variant={action.variant || 'default'}
                onClick={action.onClick}
                className="min-w-[120px]"
              >
                {ActionIcon && <ActionIcon className="size-4 mr-2" />}
                {action.label}
              </Button>
            );
          })}
        </m.div>
      )}

      {/* Secondary link. An in-app address goes through the router; a raw
          anchor used to reload the whole app and discard the cache. */}
      {secondaryLink && (
        <m.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3, delay: 0.5 }}
          className="mt-4"
        >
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
        </m.div>
      )}
    </m.div>
  );
};

export { EmptyState };
