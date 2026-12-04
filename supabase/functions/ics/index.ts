// Feed .ics por token. Desplegar con: supabase functions deploy ics --no-verify-jwt
// Google Calendar lo consulta sin sesión: el token (64 hex) es el secreto. Solo eventos de agenda.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

const esc = (s: string) => (s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const fold = (l: string) => (l.length <= 73 ? l : l.match(/.{1,73}/g)!.join('\r\n '));
const utc = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const day = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, '');
const TRIGGER: Record<string, string> = { '1h': '-PT1H', '1d': '-P1D', '1w': '-P7D' };
const notFound = () => new Response('Not found', { status: 404 });

Deno.serve(async (req) => {
  const token = new URL(req.url).searchParams.get('token') ?? '';
  if (!/^[a-f0-9]{64}$/.test(token)) return notFound();

  const { data: t } = await sb.from('ics_tokens').select('user_id').eq('token', token).maybeSingle();
  if (!t) return notFound();

  const { data: m } = await sb.from('couple_members').select('couple_id, couples(status, name)').eq('user_id', t.user_id).maybeSingle();
  if (!m || (m as any).couples?.status !== 'active') return notFound();

  const { data: evs } = await sb.from('events').select('*').eq('couple_id', m.couple_id).order('starts_at');
  const now = utc(new Date());
  const L: string[] = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nosotros//ES', 'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${esc((m as any).couples?.name || 'Nosotros')}`];

  for (const e of evs ?? []) {
    const s = new Date(e.starts_at);
    L.push('BEGIN:VEVENT', `UID:${e.id}@nosotros`, `DTSTAMP:${now}`);
    if (e.all_day) {
      L.push(`DTSTART;VALUE=DATE:${day(s)}`, `DTEND;VALUE=DATE:${day(new Date(s.getTime() + 86400000))}`);
    } else {
      L.push(`DTSTART:${utc(s)}`, `DTEND:${utc(new Date(s.getTime() + 3600000))}`);
    }
    L.push(`SUMMARY:${esc(e.title)}`);
    if (e.notes) L.push(`DESCRIPTION:${esc(e.notes)}`);
    if (TRIGGER[e.remind_before]) {
      L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.title)}`, `TRIGGER:${TRIGGER[e.remind_before]}`, 'END:VALARM');
    }
    L.push('END:VEVENT');
  }
  L.push('END:VCALENDAR');

  return new Response(L.map(fold).join('\r\n') + '\r\n', {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'private, max-age=300' },
  });
});
