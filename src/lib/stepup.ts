import { signInWithGoogle } from './auth';

// Step-up = login con Google reciente + TOTP reciente (misma ventana que el servidor: 10 min).
const WINDOW = 600;

function amr(token: string): { method: string; timestamp: number }[] {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload.amr ?? [];
  } catch {
    return [];
  }
}

/** Segundos que le quedan a la verificación (0 = no vigente). */
export function stepUpLeft(accessToken: string | undefined): number {
  if (!accessToken) return 0;
  const a = amr(accessToken);
  const last = (m: string) => Math.max(0, ...a.filter((x) => x.method === m).map((x) => x.timestamp));
  const oldest = Math.min(last('oauth'), last('totp'));
  return Math.max(0, Math.floor(oldest + WINDOW - Date.now() / 1000));
}

/** Nuevo login con Google; al volver, la app pide el TOTP y regresa a `next`. */
export function startStepUp(next: string) {
  sessionStorage.setItem('postAuth', next);
  return signInWithGoogle();
}
