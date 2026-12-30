import { AlertCircle, Loader2 } from 'lucide-react';
import React, { useState } from 'react';
import { Link } from 'react-router';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { growingButton } from '@/components/ui/button-variants';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

interface AuthFormProps {
  type: 'login' | 'signup';
  onSubmit: (email: string, password: string) => Promise<void>;
  isSubmitting: boolean;
  emailError: string | null;
  passwordError: string | null;
  authError: string | null;
}

const AuthForm: React.FC<AuthFormProps> = ({
  type,
  onSubmit,
  isSubmitting,
  emailError,
  passwordError,
  authError,
}) => {
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSubmit(email, password);
  };

  const buttonText = type === 'login' ? 'Sign in' : 'Create account';
  const loadingText = type === 'login' ? 'Logging in...' : 'Creating account...';

  return (
    <form onSubmit={handleSubmit} className="space-y-4 mt-4" noValidate>
      {authError && (
        <Alert variant="destructive" className="mb-4">
          <AlertCircle className="size-4" />
          <AlertDescription>{authError}</AlertDescription>
        </Alert>
      )}
      <div className="space-y-2">
        <Label htmlFor="email" className="paper-caps">
          Email
        </Label>
        <Input
          id="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="your.email@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={isSubmitting}
          aria-invalid={emailError ? true : undefined}
          aria-describedby={emailError ? 'email-error' : undefined}
          className={emailError ? 'border-red-500' : ''}
        />
        {emailError && (
          <p id="email-error" className="text-sm text-destructive-text">
            {emailError}
          </p>
        )}
      </div>
      <div className="space-y-2">
        {/* pb-1: the 44px tap area of "Forgot password?" stops above the field. */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
          <Label htmlFor="password" className="paper-caps">
            Password
          </Label>
          {type === 'login' && (
            <Link
              to="/forgot-password"
              // hit-area-44: 44px tall to tap (it was 20px, then 36px); the negative margin
              // keeps the layout where it was.
              className="hit-area-44 text-sm text-primary underline-offset-4 hover:underline py-2 -my-2"
            >
              Forgot password?
            </Link>
          )}
        </div>
        <Input
          id="password"
          type="password"
          autoComplete={type === 'login' ? 'current-password' : 'new-password'}
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={isSubmitting}
          aria-invalid={passwordError ? true : undefined}
          aria-describedby={passwordError ? 'password-error' : undefined}
          className={passwordError ? 'border-red-500' : ''}
        />
        {passwordError && (
          <p id="password-error" className="text-sm text-destructive-text">
            {passwordError}
          </p>
        )}
      </div>
      <Button type="submit" className={cn(growingButton, 'w-full')} disabled={isSubmitting}>
        {isSubmitting ? (
          <>
            <Loader2 className="mr-2 size-4 animate-spin" />
            {loadingText}
          </>
        ) : (
          buttonText
        )}
      </Button>
    </form>
  );
};

export default AuthForm;
