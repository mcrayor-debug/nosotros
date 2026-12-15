import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';

type Aal = { current: string | null; next: string | null };
type Ctx = { session: Session | null; aal: Aal; loading: boolean; refreshAal: () => Promise<void> };

const C = createContext<Ctx>(null as any);
export const useAuth = () => useContext(C);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [aal, setAal] = useState<Aal>({ current: null, next: null });
  const [loading, setLoading] = useState(true);

  const refreshAal = useCallback(async () => {
    const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    // Si la consulta falla, se asume aal1 para no dejar la pantalla en blanco (se verá el error al activar TOTP).
    setAal({ current: data?.currentLevel ?? (error ? 'aal1' : null), next: data?.nextLevel ?? (error ? 'aal1' : null) });
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSession(data.session);
      if (data.session) await refreshAal();
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      // No llamar a supabase de forma síncrona dentro del callback (puede bloquear).
      if (s) setTimeout(refreshAal, 0);
      else setAal({ current: null, next: null });
    });
    return () => sub.subscription.unsubscribe();
  }, [refreshAal]);

  return <C.Provider value={{ session, aal, loading, refreshAal }}>{children}</C.Provider>;
}

export const signInWithGoogle = () =>
  supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin, queryParams: { prompt: 'select_account' } },
  });
