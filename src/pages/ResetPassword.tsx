import { KeyRound, Loader2 } from 'lucide-react';
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router';

import AuthContainer from '@/components/auth/AuthContainer';
import PageLayout from '@/components/layout/PageLayout';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { growingButton } from '@/components/ui/button-variants';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LoadingState } from '@/components/ui/loading-state';
import { useAuth } from '@/contexts/auth-context';
import { useUpdatePassword } from '@/hooks/auth/useUpdatePassword';
import { passwordSchema } from '@/hooks/useAuthForm';
import { toast } from '@/hooks/useToast';
import { cn } from '@/lib/utils';
import { getUIErrorMessage } from '@/utils/errorHandler';
import { errorLog } from '@/utils/logger';

interface PasswordFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  /** The complaint about this one field, or null when it is fine. */
  error: string | null;
}

/**
 * One labelled password input and its own error. Extracted to keep the form's
 * tree shallow.
 *
 * The field owns the message rather than taking it as children, so it can point
 * at it: a red border is all a sighted reader needs, but `aria-invalid` and
 * `aria-describedby` are what tell a screen-reader user that this field is the
 * wrong one and read the reason out. Same pattern as `LockableField`.
 */
const PasswordField: React.FC<PasswordFieldProps> = ({
  id,
  label,
  value,
  onChange,
  disabled,
  error,
}) => (
  <div className="space-y-2">
    <Label htmlFor={id} className="paper-caps">
      {label}
    </Label>
    <Input
      id={id}
      type="password"
      autoComplete="new-password"
      placeholder="••••••••"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      disabled={disabled}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? `${id}-error` : undefined}
      className={error ? 'border-red-500' : ''}
    />
    {error && (
      <p id={`${id}-error`} className="text-sm text-destructive-text">
        {error}
      </p>
    )}
  </div>
);

/**
 * Set a new password after following a recovery link.
 *
 * The link carries its tokens in the URL hash, which the Supabase client
 * consumes on start-up, so by the time this renders there is a real session and
 * `useAuth()` is all that is needed. That also means this page must NOT copy
 * `/auth`'s "redirect away if signed in" rule, or it would bounce the user out
 * before they could set anything. See UX audit X-04.
 */
const ResetPassword: React.FC = () => {
  const { user, authInitialized, isLoading } = useAuth();
  const navigate = useNavigate();
  const { setNewPassword } = useUpdatePassword();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  // One error per field, not one shared between the two. A single message could
  // only ever render in one place, so the "too short" complaint about the new
  // password appeared under Confirm — a field whose value may be perfectly long
  // enough. See UX audit X-04.
  const [newPasswordError, setNewPasswordError] = useState<string | null>(null);
  const [confirmPasswordError, setConfirmPasswordError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setNewPasswordError(null);
    setConfirmPasswordError(null);

    const parsed = passwordSchema.safeParse(password);
    if (!parsed.success) {
      setNewPasswordError(parsed.error.issues[0].message);
      return;
    }
    if (password !== confirmPassword) {
      // The mismatch belongs to Confirm: the new password on its own is fine.
      setConfirmPasswordError('Passwords do not match');
      return;
    }
    setIsSubmitting(true);

    try {
      await setNewPassword(password);
      toast({
        title: 'Password updated',
        description: 'You are signed in with your new password.',
      });
      navigate('/', { replace: true });
    } catch (error) {
      errorLog('Password update failed:', error);
      setFormError(getUIErrorMessage(error, 'Failed to update your password'));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!authInitialized || isLoading) {
    return (
      <PageLayout className="paper-plain">
        <div className="flex justify-center items-center min-h-[calc(100dvh-200px)]">
          <LoadingState message="Checking your reset link..." />
        </div>
      </PageLayout>
    );
  }

  // No session means the link was already used, or the hour has run out. Say so
  // rather than redirecting, which reads as "the link did nothing".
  if (!user) {
    return (
      <PageLayout className="paper-plain">
        <AuthContainer
          title="This link has expired"
          description="Reset links work once and last one hour."
          footer={
            <Link
              to="/auth"
              // 36px tall to tap (it was 20px); the negative margin keeps the layout where it was.
              className="text-sm text-primary underline-offset-4 hover:underline py-2 -my-2"
            >
              Back to login
            </Link>
          }
        >
          <Button
            className={cn(growingButton, 'w-full')}
            onClick={() => navigate('/forgot-password')}
          >
            <KeyRound className="mr-2 size-4" />
            Send a new link
          </Button>
        </AuthContainer>
      </PageLayout>
    );
  }

  return (
    <PageLayout className="paper-plain">
      <AuthContainer
        title="Set a new password"
        description="Choose a password you have not used here before."
      >
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {formError && (
            <Alert variant="destructive">
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}
          <PasswordField
            id="new-password"
            label="New password"
            value={password}
            onChange={setPassword}
            disabled={isSubmitting}
            error={newPasswordError}
          />
          <PasswordField
            id="confirm-password"
            label="Confirm new password"
            value={confirmPassword}
            onChange={setConfirmPassword}
            disabled={isSubmitting}
            error={confirmPasswordError}
          />
          <Button type="submit" className={cn(growingButton, 'w-full')} disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" />
                Saving...
              </>
            ) : (
              'Save new password'
            )}
          </Button>
        </form>
      </AuthContainer>
    </PageLayout>
  );
};

export default ResetPassword;
