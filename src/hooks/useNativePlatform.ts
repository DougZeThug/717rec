import { useState } from 'react';

import { isNativePlatform } from '@/services/auth/nativeAuth';

export const useNativePlatform = () => {
  // The platform check is synchronous and never changes, so read it once, in the first render.
  const [isNative] = useState<boolean>(isNativePlatform);

  return { isNative };
};
