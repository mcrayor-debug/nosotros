# Nosotros

App privada para dos: calendario con recordatorios, notas, deseos con visibilidad y reservas ocultas, galería y avisos.
React + Vite (PWA) · Supabase (Auth, Postgres con RLS, Storage, Realtime, Edge Functions) · Cloudflare Pages · GitHub.

- Despliegue paso a paso: [`docs/DEPLOY.md`](docs/DEPLOY.md)
- Nombre de la app, textos y pie de página: `src/i18n/es.json`
- Esquema y reglas de seguridad: `supabase/migrations/0001_init.sql`
- Prueba de privacidad (RLS): `supabase/tests/rls_check.sql`

```bash
npm install
npm run dev        # http://localhost:5173 (requiere .env.local, ver docs/DEPLOY.md)
npm run build
```
