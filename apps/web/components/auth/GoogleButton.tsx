'use client';

import React, { useEffect, useRef } from 'react';
import { createNonce, GOOGLE_CLIENT_ID, loadGoogleIdentity } from '../../lib/google-identity';

export interface GoogleButtonProps {
  onToken: (token: string, nonce: string) => void;
  onError: (message: string) => void;
}

/** Google's own rendered button. */
export const GoogleButton: React.FC<GoogleButtonProps> = ({ onToken, onError }) => {
  const container = useRef<HTMLDivElement | null>(null);
  const handlers = useRef({ onToken, onError });

  useEffect(() => {
    handlers.current = { onToken, onError };
  });

  useEffect(() => {
    let active = true;
    Promise.all([loadGoogleIdentity(), createNonce()])
      .then(([google, nonce]) => {
        if (!active || !container.current) return;
        google.initialize({
          client_id: GOOGLE_CLIENT_ID,
          nonce: nonce.hashed,
          callback: (response) => handlers.current.onToken(response.credential, nonce.raw),
        });
        google.renderButton(container.current, {
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          width: Math.min(container.current.offsetWidth, 400),
        });
      })
      .catch((error: unknown) => {
        if (active) handlers.current.onError(error instanceof Error ? error.message : 'Could not load Google sign-in.');
      });
    return () => {
      active = false;
    };
  }, []);

  return <div ref={container} className="flex min-h-10 w-full justify-center" />;
};
