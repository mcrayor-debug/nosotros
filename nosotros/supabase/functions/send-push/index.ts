// Web Push. Lo dispara un Database Webhook (INSERT en public.notifications).
// Desplegar con: supabase functions deploy send-push --no-verify-jwt
// Los textos del push viven aquí (únicos textos fuera de src/i18n/es.json).
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'jsr:@supabase/supabase-js@2';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT')!, Deno.env.get('VAPID_PUBLIC_KEY')!, Deno.env.get('VAPID_PRIVATE_KEY')!);

const LEAD: Record<string, string> = { '1h': 'en 1 hora', '1d': 'en 1 día', '1w': 'en 1 semana' };
const TEXT: Record<string, (d: any) => { title: string; body: string }> = {
  event_reminder: (d) => ({ title: 'Recordatorio', body: `${d.title} · ${LEAD[d.lead] ?? ''}`.trim() }),
  event_new: (d) => ({ title: 'Nuevo evento', body: `${d.by ?? 'Tu pareja'} agregó: ${d.title}` }),
  partner_joined: (d) => ({ title: 'Ya están juntos', body: `${d.name ?? 'Tu pareja'} se unió` }),
  relationship_archived: () => ({ title: 'Espacio archivado', body: 'Ahora está en modo solo lectura' }),
};

Deno.serve(async (req) => {
  if (req.headers.get('x-webhook-secret') !== Deno.env.get('WEBHOOK_SECRET')) return new Response('forbidden', { status: 403 });
  const { record } = await req.json();
  if (!record?.user_id) return new Response('bad request', { status: 400 });

  const { data: subs } = await sb.from('push_subscriptions').select('*').eq('user_id', record.user_id);
  const msg = (TEXT[record.kind] ?? (() => ({ title: 'Nosotros', body: '' })))(record.data ?? {});

  await Promise.all((subs ?? []).map(async (s) => {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ ...msg, url: '/' }),
      );
    } catch (e: any) {
      if (e?.statusCode === 404 || e?.statusCode === 410) await sb.from('push_subscriptions').delete().eq('id', s.id);
    }
  }));
  return new Response('ok');
});
