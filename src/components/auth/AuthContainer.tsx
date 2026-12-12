import React from 'react';

import PageTransition from '@/components/transitions/PageTransition';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

interface AuthContainerProps {
  title?: string;
  description?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

const AuthCardHeader: React.FC<{ title: string; description?: string }> = ({
  title,
  description,
}) => (
  <CardHeader>
    <CardTitle as="h1" className="text-2xl">
      {title}
    </CardTitle>
    {/* Only a page with something to add passes a line (the password pages). */}
    {description && <CardDescription>{description}</CardDescription>}
  </CardHeader>
);

const AuthContainer: React.FC<AuthContainerProps> = ({
  title = 'Welcome to 717Rec',
  description,
  children,
  footer,
}) => {
  return (
    <PageTransition>
      {/* px-4: the card sat 4px from a phone's edge; 20px matches the other pages. */}
      <div className="flex justify-center items-center min-h-[calc(100dvh-200px)] px-4">
        <Card className="paper-sheet w-full max-w-md">
          <AuthCardHeader title={title} description={description} />
          <CardContent>{children}</CardContent>
          {footer && (
            <CardFooter className="flex justify-center text-sm text-muted-foreground">
              {footer}
            </CardFooter>
          )}
        </Card>
      </div>
    </PageTransition>
  );
};

export default AuthContainer;
