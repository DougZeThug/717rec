import React from 'react';
import { Link, LinkProps } from 'react-router';

import { cn } from '@/lib/utils';
import { interactive } from '@/styles/design-system';
import { assertNever } from '@/utils/assertNever';

export interface TransitionLinkProps extends Omit<LinkProps, 'onClick'> {
  onClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
  variant?: 'default' | 'subtle' | 'underline';
}

export const TransitionLink: React.FC<TransitionLinkProps> = ({
  to,
  children,
  className,
  onClick,
  variant = 'default',
  ...rest
}) => {
  const getLinkStyle = () => {
    switch (variant) {
      case 'subtle':
        return interactive.link.subtle;
      case 'underline':
        return interactive.link.underline;
      case 'default':
        return interactive.link.default;
      default:
        // skipcq: TCV-001 -- unreachable: the switch is exhaustive and TS enforces it.
        return assertNever(variant, 'link variant');
    }
  };

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    // Call custom onClick handler if provided
    if (onClick) {
      onClick(e);
      if (e.defaultPrevented) return;
    }
  };

  return (
    <Link
      to={to}
      className={cn(
        'touch-manipulation min-h-[44px] min-w-[44px] flex items-center',
        getLinkStyle(),
        className
      )}
      onClick={handleClick}
      {...rest}
    >
      {children}
    </Link>
  );
};
