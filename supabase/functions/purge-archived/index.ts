// Borra definitivamente las parejas archivadas cuyo plazo (30 días) venció.
// La llama GitHub Actions a diario (.github/workflows/mantenimiento.yml), lo que también
// mantiene activo el proyecto en el plan gratuito.
// Desplegar con: supabase functions deploy purge-archived --no-verify-jwt
import { createClient } from 'jsr:@supabase/supabase-js@2';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

async function removePrefix(prefix: string) {
  const { data } = await sb.storage.from('media').list(prefix, { limit: 1000 });
  const files: string[] = [];
  for (const x of data ?? []) {
    if (x.id) files.push(`${prefix}/${x.name}`);
    else await removePrefix(`${prefix}/${x.name}`);
  }
  if (files.length) await sb.storage.from('media').remove(files);
}

Deno.serve(async (req) => {
  if (req.headers.get('x-cron-secret') !== Deno.env.get('CRON_SECRET')) return new Response('forbidden', { status: 403 });
  const { data: cs } = await sb.from('couples').select('id').eq('status', 'archived').lt('purge_after', new Date().toISOString());
  for (const c of cs ?? []) {
    await removePrefix(c.id);
    await sb.from('couples').delete().eq('id', c.id); // cascada: eventos, notas, fotos, deseos...
  }
  return Response.json({ purged: cs?.length ?? 0 });
});
