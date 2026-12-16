# Guía de despliegue: Nosotros

Tiempo estimado: 60–90 minutos. Todos los comandos se escriben en la **terminal de VS Code** (menú Terminal > Nueva terminal), dentro de la carpeta del proyecto.

> Los comandos que difieren entre Windows (PowerShell) y macOS/Linux llevan ambas versiones.

## Cuentas necesarias (todas con plan gratuito)

| Servicio | Para qué |
|---|---|
| GitHub | Repositorio y automatizaciones |
| Supabase | Base de datos, login, archivos, funciones |
| Google Cloud | Solo tú, para crear las credenciales de "Iniciar sesión con Google" |
| Cloudflare | Hosting de la app (Workers) |

Los usuarios finales solo necesitan su cuenta de Google normal.

---

## Paso 0. Verificar herramientas

```bash
node -v      # debe ser v20 o superior
npm -v
git --version
```

Si falta Node, instala la versión LTS desde nodejs.org y reabre VS Code.

## Paso 1. Abrir e instalar

1. Descomprime `nosotros.zip` y abre la carpeta en VS Code (Archivo > Abrir carpeta).
2. Instala dependencias (genera `package-lock.json`, que debes subir a Git):
   ```bash
   npm install
   ```
3. Crea tu archivo de variables locales (lo llenarás en los pasos siguientes):
   ```powershell
   copy .env.example .env.local        # Windows PowerShell
   ```
   ```bash
   cp .env.example .env.local          # macOS / Linux
   ```

## Paso 2. Subir a GitHub

1. En github.com crea un repositorio **privado** llamado `nosotros` (sin README ni .gitignore).
2. En la terminal:
   ```bash
   git init
   git add .
   git commit -m "Inicio del proyecto"
   git branch -M main
   git remote add origin https://github.com/TU_USUARIO/nosotros.git
   git push -u origin main
   ```
   `.env.local` está en `.gitignore`: no se sube.

## Paso 3. Crear el proyecto en Supabase

1. supabase.com > **New project**. Nombre `nosotros`, guarda la **contraseña de la base de datos** y elige la región más cercana (East US suele dar buena latencia desde México).
2. Espera a que termine de crearse.
3. Ve a **Project Settings > API** y copia:
   - **Project URL** (`https://xxxx.supabase.co`). La parte `xxxx` es tu `PROJECT_REF`.
   - La clave **anon / publishable**.
4. Pégalas en `.env.local`:
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=la-clave-anon
   ```

> Plan gratuito: máximo 2 proyectos activos por organización, el proyecto se **pausa tras 1 semana sin actividad** y **no incluye copias de seguridad automáticas**. Ver "Antes de abrir al público".

## Paso 4. Crear la base de datos

1. En Supabase abre **SQL Editor > New query**.
2. Copia **todo** el contenido de `supabase/migrations/0001_init.sql`, pégalo y pulsa **Run**. Debe terminar en "Success".
3. Ve a **Database > Extensions** y habilita **pg_cron**.
4. Nueva query: pega `supabase/sql/schedule.sql` y ejecútala. Programa los recordatorios cada 5 minutos.

Si falla con `function extensions.gen_random_bytes does not exist`, habilita la extensión **pgcrypto** en Database > Extensions y vuelve a ejecutar solo la parte que falló.

## Paso 5. Google Cloud: credenciales de login

1. console.cloud.google.com > crea un proyecto nuevo (`nosotros`).
2. **APIs y servicios > Pantalla de consentimiento OAuth** (en versiones nuevas se llama *Google Auth Platform*):
   - Tipo de usuario: **Externo**.
   - Nombre de la app y tu correo de soporte.
   - Alcances: deja solo los básicos (`openid`, `email`, `profile`). No agregues otros.
   - **Publica la app** (estado "En producción"). En modo "Prueba" solo entran usuarios de prueba y las sesiones caducan a los 7 días.
3. **Credenciales > Crear credenciales > ID de cliente de OAuth > Aplicación web**.
4. En **URI de redireccionamiento autorizados** agrega:
   ```
   https://xxxx.supabase.co/auth/v1/callback
   ```
   (cambia `xxxx` por tu `PROJECT_REF`).
5. Copia el **ID de cliente** y el **Secreto**.
6. En Supabase: **Authentication > Providers > Google** > activa, pega ID y Secreto > **Save**.

## Paso 6. Configurar Auth en Supabase

1. **Authentication > URL Configuration**:
   - Site URL: `http://localhost:5173` por ahora (lo cambiarás en el paso 11).
   - Redirect URLs: agrega `http://localhost:5173/**`.
2. **Authentication > Sign In / Providers**: verifica que **Google** esté activo. Puedes desactivar *Email* si solo quieres Google.
3. Verifica que la autenticación multifactor **TOTP** (inscripción y verificación) esté habilitada en la configuración de Auth.

## Paso 7. Claves para avisos push (VAPID)

```bash
npx web-push generate-vapid-keys
```

Guarda la **Public Key** y la **Private Key**. La pública va a `.env.local`:

```
VITE_VAPID_PUBLIC_KEY=la-clave-publica
```

## Paso 8. Funciones de Supabase (CLI)

```bash
npx supabase login
npx supabase init
npx supabase link --project-ref xxxx
```

- `supabase init` crea `supabase/config.toml` sin borrar tus archivos. Si pregunta por ajustes de VS Code/IntelliJ, responde **N**.
- `link` pide la contraseña de la base de datos del paso 3.

Genera dos secretos aleatorios (uno para el webhook, otro para el mantenimiento):

```bash
node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"
```

Ejecútalo dos veces y guarda ambos valores. Luego registra los secretos (una sola línea):

```bash
npx supabase secrets set VAPID_PUBLIC_KEY=PUBLICA VAPID_PRIVATE_KEY=PRIVADA VAPID_SUBJECT=mailto:tucorreo@ejemplo.com WEBHOOK_SECRET=SECRETO_1 CRON_SECRET=SECRETO_2
```

Despliega las tres funciones:

```bash
npx supabase functions deploy ics --no-verify-jwt
npx supabase functions deploy send-push --no-verify-jwt
npx supabase functions deploy purge-archived --no-verify-jwt
```

`--no-verify-jwt` es intencional: cada función se protege con su propio secreto (token del enlace `.ics`, `WEBHOOK_SECRET`, `CRON_SECRET`).

## Paso 9. Webhook que dispara los avisos push

En Supabase: **Database > Webhooks** (o Integrations > Database Webhooks) > **Create a new hook**:

- Name: `send-push`
- Table: `notifications` · Events: **Insert**
- Type: **Supabase Edge Functions** · Function: `send-push` · Method: `POST`
- HTTP Headers: agrega `x-webhook-secret` con el valor de `SECRETO_1`.

Guarda.

## Paso 10. Probar en tu computadora

```bash
npm run dev
```

Abre http://localhost:5173 y comprueba, en orden:

1. Entrar con Google.
2. Escanear el QR con Google Authenticator y escribir el código.
3. Crear el espacio.

Después hazte superadmin (SQL Editor; usa el correo con el que entraste):

```sql
insert into public.superadmins(user_id)
select id from auth.users where email = 'TU_CORREO@gmail.com';
```

### Prueba de privacidad (RLS)

Ejecuta `supabase/tests/rls_check.sql` en el SQL Editor. La tabla final debe mostrar **PASS** en todas las filas y no deja datos (termina en ROLLBACK). Si alguna dice FAIL, no publiques.

## Paso 11. Publicar en Cloudflare Workers

### 11.1 Actualizar el repositorio

1. Copia `wrangler.jsonc` a la raíz del proyecto (junto a `package.json`).
2. En la terminal:
   ```bash
   git rm public/_redirects
   git add wrangler.jsonc
   git commit -m "Despliegue en Cloudflare Workers"
   git push
   ```

### 11.2 Configurar el proyecto en Cloudflare

Si el proyecto `nosotros` ya existe, ábrelo y revisa estos valores. Si no: **Workers & Pages > Create application > Import a repository** y elige el repo.

- Nombre del proyecto: `nosotros` (igual que `name` en `wrangler.jsonc`)
- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`
- **Settings > Build > Variables and secrets** (variables de build, no de runtime):
  ```
  VITE_SUPABASE_URL
  VITE_SUPABASE_ANON_KEY
  VITE_VAPID_PUBLIC_KEY
  ```

Vite incrusta estas variables al compilar: si cambias alguna, vuelve a desplegar.

### 11.3 Desplegar y conectar Supabase

1. El `git push` lanza el despliegue. Si configuraste las variables después, pulsa **Retry build** en el último despliegue.
2. Copia la URL `https://nosotros.TU-SUBDOMINIO.workers.dev`.
3. En Supabase > **Authentication > URL Configuration**:
   - Site URL: esa URL.
   - Redirect URLs: agrega `https://nosotros.TU-SUBDOMINIO.workers.dev/**` (deja también la de localhost).
4. Opcional: dominio propio en **Settings > Domains & Routes** del Worker (agrégalo también a Redirect URLs).

El redireccionamiento de Google (paso 5) **no cambia**: sigue apuntando al callback de Supabase.

## Paso 12. Automatización en GitHub

En el repo: **Settings > Secrets and variables > Actions > New repository secret**:

- `SUPABASE_URL` = `https://xxxx.supabase.co`
- `CRON_SECRET` = el mismo `SECRETO_2` del paso 8

Prueba: pestaña **Actions > Mantenimiento > Run workflow**. Debe terminar en verde. Este flujo corre a diario: borra espacios archivados vencidos y mantiene activo el proyecto Supabase.

## Paso 13. Lista de pruebas finales

Usa dos cuentas de Google (una en una ventana privada).

- [ ] Login + TOTP en ambas cuentas.
- [ ] Cuenta A genera código de invitación (Inicio); cuenta B lo usa. A recibe aviso en la campana.
- [ ] Evento con recordatorio de 1 hora que empiece en ~65 min: en ≤10 minutos aparece en la campana de ambos.
- [ ] Push en el teléfono. **iPhone:** abre la URL en Safari > Compartir > *Agregar a pantalla de inicio*, abre la app desde ahí y activa los avisos desde la campana.
- [ ] Deseos: un ítem oculto y otro visible; B solo ve el visible. B lo reserva; A **no** ve la reserva. Foto con visibilidad desactivada: B no la ve.
- [ ] Galería: subir fotos, ver el contador de uso.
- [ ] Ajustes > Verificar ahora (Google + TOTP): luego exportar ZIP, ver el enlace `.ics`, descargar `.ics`.
- [ ] Google Calendar > Otros calendarios > **Desde URL** > pega el enlace. Tarda horas en refrescar.
- [ ] WhatsApp: activar en Ajustes, guardar número, ver el icono y el botón en un evento.
- [ ] Tema Claro/Oscuro/Sistema.
- [ ] Fin de relación: Ajustes > Datos y relación > *Solicitar habilitación*. En `/admin` (menú) pulsa *Habilitar*. Luego A archiva con step-up. Ambos ven el banner de solo lectura.
- [ ] Borrado definitivo: en SQL `update couples set purge_after = now() - interval '1 day' where status = 'archived';` y ejecuta el workflow Mantenimiento. La respuesta debe decir `"purged":1`.

## Problemas frecuentes

| Síntoma | Causa y solución |
|---|---|
| Tras el login vuelve a la pantalla de Google | Falta la URL en **Redirect URLs** de Supabase (pasos 6 y 11) |
| `redirect_uri_mismatch` de Google | La URI del paso 5 debe ser exactamente `https://xxxx.supabase.co/auth/v1/callback` |
| "El código no es válido" en TOTP | Hora automática en el teléfono; el código dura 30 s |
| Exportar o ver enlace dice "verifica tu identidad" | Pulsa *Verificar ahora*; la verificación dura 10 min. Si persiste tras hacerlo, ver nota abajo |
| No llegan avisos | Revisa el webhook (paso 9), los secretos (paso 8) y los logs de `send-push` en Supabase > Edge Functions |
| Recordatorios no se crean | `pg_cron` habilitado y `schedule.sql` ejecutado (paso 4) |
| Proyecto pausado | Reactívalo en el panel de Supabase; ver "Antes de abrir al público" |
| Build en Cloudflare falla por Node | Agrega la variable de build `NODE_VERSION = 20` |
| Wrangler pide Vite 6 o superior | Falta `wrangler.jsonc` en la raíz del repo (paso 11.1) |
| "Infinite loop detected" en `_redirects` | Elimina `public/_redirects` (paso 11.1) |
| La app publicada carga en blanco o no conecta | Faltan las variables `VITE_*` de build (paso 11.2) |

**Nota sobre la verificación (step-up):** el servidor la valida con el claim `amr` del token de sesión (login OAuth y TOTP de los últimos 10 minutos). Está escrita según mi conocimiento de cómo Supabase emite ese claim, y no se pudo probar contra un proyecto real al generarla. Si tras *Verificar ahora* sigue rechazando, decodifica tu access token (en la consola del navegador: `JSON.parse(atob(token.split('.')[1]))`, o en jwt.io), mira el campo `amr` y ajusta la función `step_up_ok()` a los métodos y marcas de tiempo reales.

## Antes de abrir al público

- **Plan Pro de Supabase** (copias diarias, sin pausa por inactividad). El cambio de plan no requiere tocar código. En el plan gratuito, la base es de 500 MB y el almacenamiento de 1 GB; con el tope por pareja de 100 MB caben unas 10 parejas con fotos.
- **Aviso de privacidad y términos** redactados con asesoría legal. El texto no debe prometer que nadie puede ver los datos: el superadmin no tiene acceso desde la app, pero quien administra la infraestructura podría leer la base técnicamente.
- Revisa la normativa vigente de protección de datos personales en México (derechos de acceso y cancelación) y cómo atenderás solicitudes.
- Probar en iPhone y Android reales (instalación PWA y avisos).
- Cambiar el tope de almacenamiento por pareja: `update couples set storage_cap_bytes = 209715200 where id = '...';`.
