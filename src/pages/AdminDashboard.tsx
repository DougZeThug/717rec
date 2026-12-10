import { m } from 'framer-motion';
import React, { useEffect } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router';

import { AdminAccessModal } from '@/components/admin/AdminAccessModal';
import {
  DEFAULT_ADMIN_SECTION,
  isAdminSectionId,
} from '@/components/admin/dashboard/adminSections';
import AdminSidebar from '@/components/admin/dashboard/AdminSidebar';
import { useAuth } from '@/contexts/auth-context';
import { useAdminAccess } from '@/hooks/useAdminAccess';
import { useSeasonalThemeBase } from '@/hooks/useSeasonalTheme';
import { cn } from '@/lib/utils';
import { readRememberedAdminSection, rememberAdminSection } from '@/utils/adminTabs';

const AdminDashboard = () => {
  const { isAdminAccessGranted, requestAdminAccess, isLoading } = useAdminAccess();
  const { user, authInitialized } = useAuth();
  const { isWinterTheme } = useSeasonalThemeBase();
  const navigate = useNavigate();
  const location = useLocation();
  const { section } = useParams<{ section?: string }>();
  const openSection = isAdminSectionId(section) ? section : null;

  // Remember whichever section is actually on screen, so a bare /admin reopens
  // it. Recorded here rather than where a switch is requested: the switch can be
  // refused when there is unsaved work, and an address typed straight into the
  // bar never passes through a request at all.
  useEffect(() => {
    if (openSection) rememberAdminSection(openSection);
  }, [openSection]);

  // Redirect users who aren't logged in to the auth page
  useEffect(() => {
    if (authInitialized && !user) {
      navigate('/auth', {
        state: { returnTo: `${location.pathname}${location.search}${location.hash}` },
      });
    }
  }, [user, authInitialized, navigate, location.pathname, location.search, location.hash]);

  // Show loading state if still checking auth or admin status
  if (isLoading || !authInitialized) {
    return (
      <div className="container mx-auto py-8 px-4 flex items-center justify-center h-[60vh]">
        <div className="text-center">
          <div className="animate-spin rounded-full size-12 border-b-2 border-primary mx-auto mb-4" />
          <p className="text-muted-foreground">Checking access...</p>
        </div>
      </div>
    );
  }

  // If user is logged in but doesn't have admin access
  if (!isAdminAccessGranted) {
    return (
      <AdminAccessModal
        isOpen
        // requestAdminAccess shows its own message. No admin is notified: there
        // is no request feature yet, so it says to contact one.
        onRequestAccess={requestAdminAccess}
      />
    );
  }

  // The address names the section. A bare /admin reopens the last one, so the
  // user menu's "Admin Panel" link picks up where the admin left off. An id
  // that names no section — a typo, or a link from an older build — goes to the
  // default rather than the remembered section, so a bad link always lands in
  // the same predictable place.
  if (!section) {
    const remembered = readRememberedAdminSection();
    const target = isAdminSectionId(remembered) ? remembered : DEFAULT_ADMIN_SECTION;
    return <Navigate to={`/admin/${target}`} replace />;
  }
  if (!openSection) {
    return <Navigate to={`/admin/${DEFAULT_ADMIN_SECTION}`} replace />;
  }

  // Paper look outside winter (src/styles/paper.css). The outer box stays in
  // every theme, so a theme switch does not remount the open section.
  return (
    <div
      className={cn(
        !isWinterTheme &&
          'min-h-screen supports-[height:100dvh]:min-h-dvh paper-ground paper-plain paper-admin'
      )}
    >
      <m.div
        className="container mx-auto py-4 md:py-8 px-4"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.3 }}
      >
        <div className="paper-page-title paper-fit">
          <h1 className="text-2xl md:text-3xl font-bold mb-4 md:mb-8">Admin Dashboard</h1>
        </div>
        <AdminSidebar section={openSection} />
      </m.div>
    </div>
  );
};

export default AdminDashboard;
