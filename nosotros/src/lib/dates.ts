export const DAY = 86400000;

export type Ev = { id: string; title: string; notes: string | null; starts_at: string; all_day: boolean; remind_before: string; created_by: string };

export const localKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// Eventos de todo el día: starts_at = medianoche UTC de la fecha; los demás usan hora local.
export const dayKey = (e: Ev) => (e.all_day ? new Date(e.starts_at).toISOString().slice(0, 10) : localKey(new Date(e.starts_at)));

export function fmtEvent(e: Ev, lang: string) {
  const d = new Date(e.starts_at);
  return e.all_day
    ? new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeZone: 'UTC' }).format(d)
    : new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' }).format(d);
}

const parse = (k: string) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const today0 = () => { const t = new Date(); t.setHours(0, 0, 0, 0); return t; };

export const daysUntil = (e: Ev) => Math.round((parse(dayKey(e)).getTime() - today0().getTime()) / DAY);
export const daysSince = (date: string) => Math.floor((today0().getTime() - parse(date).getTime()) / DAY);

export const toInputDT = (iso: string) => {
  const d = new Date(iso);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};
export const toInputDate = (iso: string) => new Date(iso).toISOString().slice(0, 10);
