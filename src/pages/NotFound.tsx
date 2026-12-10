import { ArrowLeft, FileQuestion, Home } from 'lucide-react';
import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router';

import { EmptyState } from '@/components/ui/empty-state';
import { useSeasonalThemeBase } from '@/hooks/useSeasonalTheme';
import { cn } from '@/lib/utils';
import { routeLog } from '@/utils/logger';

const NotFound = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const pathname = location.pathname;
  const { isWinterTheme } = useSeasonalThemeBase();

  useEffect(() => {
    routeLog('404 Error: User attempted to access non-existent route:', pathname);
  }, [pathname]);

  return (
    // Paper ground outside winter; EmptyState prints as a paper note there.
    <div
      className={cn(
        'min-h-[70vh] flex items-center justify-center',
        isWinterTheme ? 'bg-background' : 'paper-ground'
      )}
    >
      <EmptyState
        icon={FileQuestion}
        title="Page Not Found"
        titleAs="h1"
        description="Oops! The page you are looking for does not exist or has been moved."
        actions={[
          {
            label: 'Go Home',
            onClick: () => navigate('/'),
            icon: Home,
          },
          {
            label: 'Go Back',
            onClick: () => navigate(-1),
            variant: 'outline',
            icon: ArrowLeft,
          },
        ]}
      />
    </div>
  );
};

export default NotFound;
