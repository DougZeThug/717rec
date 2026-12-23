import React, { ReactNode } from 'react';

interface TeamsHeaderProps {
  title: string;
  description?: string;
  children?: ReactNode;
}

const TeamsHeader: React.FC<TeamsHeaderProps> = ({ title, description, children }) => {
  return (
    // The controls sit at the right end of the title's line from 640px.
    <div className="paper-page-title paper-fit paper-rule flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-x-6 gap-y-2 pb-2 sm:pb-4 border-b border-border">
      <h1 className="font-bebas text-2xl sm:text-3xl md:text-4xl tracking-wide uppercase text-foreground">
        {title}
      </h1>
      {children}
      {description && (
        <p className="hidden sm:block text-sm md:text-base text-muted-foreground">{description}</p>
      )}
    </div>
  );
};

export default TeamsHeader;
