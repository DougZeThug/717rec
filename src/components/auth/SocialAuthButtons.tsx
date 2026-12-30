import { Globe, Loader2, Smartphone } from 'lucide-react';
import React from 'react';

import { Button } from '@/components/ui/button';
import { growingButton } from '@/components/ui/button-variants';
import { cn } from '@/lib/utils';

interface SocialAuthButtonsProps {
  onGoogleSignIn: () => Promise<void>;
  onNativeGoogleSignIn: () => Promise<void>;
  isNative: boolean;
  isSubmitting: boolean;
}

const SocialAuthButtons: React.FC<SocialAuthButtonsProps> = ({
  onGoogleSignIn,
  onNativeGoogleSignIn,
  isNative,
  isSubmitting,
}) => {
  return (
    <>
      <div className="relative my-6">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-muted" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-card px-2 text-muted-foreground">Or continue with</span>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        {/* Web Google Sign In */}
        <Button
          variant="outline"
          type="button"
          className={cn(growingButton, 'w-full flex-wrap')}
          onClick={onGoogleSignIn}
          disabled={isSubmitting}
        >
          {isSubmitting ? (
            <Loader2 className="mr-2 size-4 animate-spin" />
          ) : (
            <Globe className="mr-2 size-5" />
          )}
          Google
        </Button>

        {/* Native Google Sign In - only shown on mobile devices */}
        {isNative && (
          <Button
            variant="outline"
            type="button"
            className={cn(growingButton, 'w-full flex-wrap')}
            onClick={onNativeGoogleSignIn}
            disabled={isSubmitting}
            aria-label="Google Login"
          >
            {isSubmitting ? (
              <Loader2 className="mr-2 size-4 animate-spin" />
            ) : (
              <Smartphone className="mr-2 size-5" />
            )}
            Google (Native)
          </Button>
        )}
      </div>
    </>
  );
};

export default SocialAuthButtons;
