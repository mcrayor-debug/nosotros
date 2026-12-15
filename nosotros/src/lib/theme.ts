export type Theme = 'system' | 'light' | 'dark';

export function applyTheme(t: Theme) {
  const root = document.documentElement;
  if (t === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', t);
  const dark = t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0F0F0F' : '#FAFAF8');
  try { localStorage.setItem('theme', t); } catch { /* modo privado */ }
}

export function initTheme() {
  let t: Theme = 'system';
  try { t = (localStorage.getItem('theme') as Theme) || 'system'; } catch { /* noop */ }
  applyTheme(t);
}
