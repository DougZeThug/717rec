import React, { useEffect } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';

import AuthContainer from '@/components/auth/AuthContainer';
import AuthForm from '@/components/auth/AuthForm';
import SocialAuthButtons from '@/components/auth/SocialAuthButtons';
import PageLayout from '@/components/layout/PageLayout';
import SeoHead from '@/components/seo/SeoHead';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/contexts/auth-context';
import { useAuthForm } from '@/hooks/useAuthForm';
import { useNativePlatform } from '@/hooks/useNativePlatform';
import { cn } from '@/lib/utils';
import { interactive } from '@/styles/design-system';
import { sanitizeReturnTo } from '@/utils/auth/sanitizeReturnTo';
import { authLog } from '@/utils/logger';

interface LocationState {
  returnTo?: string;
}

interface AuthFooterProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

const AuthFooter: React.FC<AuthFooterProps> = ({ activeTab, setActiveTab }) => (
  <p className="py-1">
    {activeTab === 'login' ? (
      <>
        Don&apos;t have an account?{' '}
        <button
          type="button"
          className={cn(interactive.link.inline, 'hit-area-44 py-2 px-1 -my-2')}
          onClick={() => setActiveTab('signup')}
        >
          Sign up
        </button>
      </>
    ) : (
      <>
        Already have an account?{' '}
        <button
          type="button"
          className={cn(interactive.link.inline, 'hit-area-44 py-2 px-1 -my-2')}
          onClick={() => setActiveTab('login')}
        >
          Sign in
        </button>
      </>
    )}
  </p>
);

type AuthFormFields = Omit<React.ComponentProps<typeof AuthForm>, 'type' | 'onSubmit'>;

interface AuthTabsProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  formProps: AuthFormFields;
  onSignIn: React.ComponentProps<typeof AuthForm>['onSubmit'];
  onSignUp: React.ComponentProps<typeof AuthForm>['onSubmit'];
}

const AuthTabs: React.FC<AuthTabsProps> = ({
  activeTab,
  setActiveTab,
  formProps,
  onSignIn,
  onSignUp,
}) => (
  <Tabs defaultValue="login" value={activeTab} onValueChange={setActiveTab} className="paper-tabs">
    <TabsList className="grid w-full grid-cols-2">
      <TabsTrigger value="login" className="whitespace-normal">
        Sign in
      </TabsTrigger>
      <TabsTrigger value="signup" className="whitespace-normal">
        Sign up
      </TabsTrigger>
    </TabsList>

    <TabsContent value="login">
      <AuthForm type="login" onSubmit={onSignIn} {...formProps} />
    </TabsContent>

    <TabsContent value="signup">
      <AuthForm type="signup" onSubmit={onSignUp} {...formProps} />
    </TabsContent>
  </Tabs>
);

const Auth = () => {
  const { user, authInitialized } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const state = location.state as LocationState | undefined;
  const returnTo = sanitizeReturnTo(searchParams.get('next') ?? state?.returnTo);

  const { isNative } = useNativePlatform();
  const {
    activeTab,
    setActiveTab,
    isSubmitting,
    emailError,
    passwordError,
    authError,
    handleSignIn,
    handleSignUp,
    handleGoogleSignIn,
    handleNativeGoogleSignIn,
  } = useAuthForm();

  // If user is already logged in, redirect to return path
  useEffect(() => {
    // Only redirect if authentication check has completed
    if (authInitialized && user) {
      authLog('User already logged in, redirecting to:', returnTo);
      // replace: Back from the page we land on should not return to the sign-in
      // page, which would only send the person forward again.
      navigate(returnTo, { replace: true });
    }
  }, [user, navigate, returnTo, authInitialized]);

  return (
    <PageLayout className="paper-plain">
      <SeoHead
        title="Sign In | 717REC"
        description="Sign in or create a 717REC account to join a team, report scores, and follow Lancaster cornhole league play."
        path="/auth"
      />
      <AuthContainer footer={<AuthFooter activeTab={activeTab} setActiveTab={setActiveTab} />}>
        <AuthTabs
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          formProps={{ isSubmitting, emailError, passwordError, authError }}
          onSignIn={handleSignIn}
          onSignUp={handleSignUp}
        />

        <SocialAuthButtons
          onGoogleSignIn={() => handleGoogleSignIn(returnTo)}
          onNativeGoogleSignIn={handleNativeGoogleSignIn}
          isNative={isNative}
          isSubmitting={isSubmitting}
        />
      </AuthContainer>
    </PageLayout>
  );
};

export default Auth;
