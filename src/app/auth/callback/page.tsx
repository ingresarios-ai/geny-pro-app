'use client';

import { useEffect, useRef } from 'react';
import type { EmailOtpType } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';

export default function AuthCallbackPage() {
  const ranRef = useRef(false);

  useEffect(() => {
    if (ranRef.current) return;
    ranRef.current = true;

    async function completeAuth() {
      const searchParams = new URLSearchParams(window.location.search);
      const rawHash = window.location.hash.startsWith('#')
        ? window.location.hash.slice(1)
        : window.location.hash;
      const hashParams = new URLSearchParams(rawHash);

      const rawNext = searchParams.get('next') ?? '/';
      const nextPath =
        rawNext.startsWith('/') && !rawNext.startsWith('//') && !rawNext.startsWith('/\\')
          ? rawNext
          : '/';

      const hashError = hashParams.get('error') || hashParams.get('error_code');
      const queryError = searchParams.get('error') || searchParams.get('error_code');
      if (hashError || queryError) {
        window.location.replace('/login?error=enlace_expirado');
        return;
      }

      const hashType = hashParams.get('type');
      const queryType = searchParams.get('type');
      const effectiveType = hashType || queryType;
      const dest =
        effectiveType === 'invite' || effectiveType === 'recovery' ? '/actualizar-clave' : nextPath;

      const accessToken = hashParams.get('access_token');
      const refreshToken = hashParams.get('refresh_token');
      const tokenHash = searchParams.get('token_hash');
      const code = searchParams.get('code');

      const supabase = createClient();

      try {
        if (accessToken && refreshToken) {
          await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
        } else if (tokenHash && queryType) {
          await supabase.auth.verifyOtp({
            type: queryType as EmailOtpType,
            token_hash: tokenHash,
          });
        } else if (code) {
          const { data: preSession } = await supabase.auth.getSession();
          if (!preSession.session) {
            await supabase.auth.exchangeCodeForSession(code);
          }
        }

        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (session) {
          window.location.replace(dest);
          return;
        }
      } catch {
        // Fall through to expired link redirect
      }

      window.location.replace('/login?error=enlace_expirado');
    }

    void completeAuth();
  }, []);

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="panel glow" style={{ textAlign: 'center', padding: '28px 24px' }}>
          <h1 style={{ fontSize: 20, marginBottom: 8 }}>Activando tu acceso a Geny Lab…</h1>
          <p className="hint" style={{ margin: 0 }}>
            Validando tu sesión segura. Serás redirigido en un segundo.
          </p>
        </div>
      </div>
    </div>
  );
}
