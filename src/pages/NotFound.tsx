import { ArrowLeft, FileQuestion, Home } from 'lucide-react';
import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router';

import { EmptyState } from '@/components/ui/empty-state';
import { routeLog } from '@/utils/logger';

const NotFound = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const pathname = location.pathname;

  useEffect(() => {
    routeLog('404 Error: User attempted to access non-existent route:', pathname);
  }, [pathname]);

  return (
    // Paper ground; EmptyState prints as a paper note there.
    <div className="min-h-[70vh] flex items-center justify-center paper-ground">
      <EmptyState
        icon={FileQuestion}
        // Thursday-night voice: a bag that misses the board. The route is still
        // announced as "Page Not Found" (utils/routeName.ts).
        title="Missed the board"
        titleAs="h1"
        description="That page isn't here. It may have moved, or the link is wrong."
        className="mx-4"
        actions={[
          {
            label: 'Go home',
            onClick: () => navigate('/'),
            icon: Home,
          },
          {
            label: 'Go back',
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
