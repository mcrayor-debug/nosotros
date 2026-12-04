import { ReactNode, useCallback, useEffect, useState } from 'react';
import { Copy, Download, RefreshCw, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { FUNCTIONS_URL, supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { useCouple } from '../lib/couple';
import { startStepUp, stepUpLeft } from '../lib/stepup';
import { disablePush, enablePush, isIOS, isStandalone, pushActive, pushSupported } from '../lib/push';
import { normalizeMx } from '../lib/whatsapp';
import type { Theme } from '../lib/theme';

function save(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="card stack"><h3>{title}</h3>{children}</section>
);

export function SettingsPage() {
  const { t } = useTranslation();
  const { session } = useAuth();
  const [, tick] = useState(0);
  useEffect(() => { const i = setInterval(() => tick((n) => n + 1), 15000); return () => clearInterval(i); }, []);
  const left = stepUpLeft(session?.access_token);
  const fresh = left > 0;

  return (
    <>
      <h2>{t('menu.settings')}</h2>
      <Profile />
      <Appearance />
      <WhatsApp />
      <Alerts />
      <section className="card stack">
        <h3>{t('security.title')}</h3>
        <p className="muted">{t('security.help')}</p>
        {fresh
          ? <p className="ok row"><ShieldCheck size={18} />{t('security.fresh', { min: Math.max(1, Math.ceil(left / 60)) })}</p>
          : <button className="btn" onClick={() => startStepUp('/settings')}>{t('security.verify')}</button>}
        {!fresh && <p className="muted">{t('security.verifyNote')}</p>}
      </section>
      <Agenda fresh={fresh} />
      <Export fresh={fresh} />
      <Relation fresh={fresh} />
    </>
  );
}

function Profile() {
  const { t } = useTranslation();
  const { me, myName, reload } = useCouple();
  const [name, setName] = useState(myName);
  const [ok, setOk] = useState(false);
  return (
    <Section title={t('settings.profile')}>
      <input className="input" value={name} onChange={(e) => { setName(e.target.value); setOk(false); }} maxLength={60} />
      <div className="row">
        <button className="btn small" disabled={!name.trim()} onClick={async () => { await supabase.from('profiles').update({ display_name: name.trim() }).eq('id', me); await reload(); setOk(true); }}>{t('common.save')}</button>
        {ok && <span className="ok">{t('common.saved')}</span>}
      </div>
    </Section>
  );
}

function Appearance() {
  const { t } = useTranslation();
  const { settings, saveSettings } = useCouple();
  const themes: Theme[] = ['system', 'light', 'dark'];
  return (
    <Section title={t('settings.appearance')}>
      <div className="seg" style={{ justifySelf: 'start' }}>
        {themes.map((k) => <button key={k} aria-pressed={settings.theme === k} onClick={() => saveSettings({ theme: k })}>{t(`settings.theme.${k}`)}</button>)}
      </div>
      <label className="field">{t('settings.language')}
        <select className="select" value={settings.locale} onChange={(e) => saveSettings({ locale: e.target.value })}>
          <option value="es">Español</option>
        </select>
      </label>
    </Section>
  );
}

function WhatsApp() {
  const { t } = useTranslation();
  const { settings, saveSettings, partner } = useCouple();
  const [phone, setPhone] = useState(settings.partner_phone?.replace('+52', '') ?? '');
  const [msg, setMsg] = useState('');
  async function submit() {
    setMsg('');
    if (!phone.trim()) { await saveSettings({ partner_phone: null }); return setMsg(t('common.saved')); }
    const p = normalizeMx(phone);
    if (!p) return setMsg(t('whatsapp.invalid'));
    await saveSettings({ partner_phone: p }); setPhone(p.replace('+52', '')); setMsg(t('common.saved'));
  }
  return (
    <Section title={t('whatsapp.title')}>
      <label className="check">
        <input type="checkbox" checked={settings.whatsapp_enabled} onChange={(e) => saveSettings({ whatsapp_enabled: e.target.checked })} />
        {t('whatsapp.enable')}
      </label>
      <p className="muted">{t('whatsapp.help')}</p>
      <label className="field">{t('whatsapp.phone', { name: partner?.display_name || t('wishlist.partner') })}
        <div className="row"><span>+52</span><input className="input" inputMode="tel" placeholder="55 1234 5678" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
      </label>
      <div className="row"><button className="btn small" onClick={submit}>{t('common.save')}</button>{msg && <span className="muted">{msg}</span>}</div>
    </Section>
  );
}

function Alerts() {
  const { t } = useTranslation();
  const { me } = useCouple();
  const [on, setOn] = useState(false);
  useEffect(() => { pushActive().then(setOn); }, []);
  if (!pushSupported()) return <Section title={t('notif.title')}><p className="muted">{t('notif.unsupported')}</p></Section>;
  if (isIOS() && !isStandalone()) return <Section title={t('notif.title')}><p className="muted">{t('notif.iosInstall')}</p></Section>;
  return (
    <Section title={t('notif.title')}>
      <p className="muted">{on ? t('notif.on') : t('notif.off')}</p>
      <button className="btn small" style={{ justifySelf: 'start' }} onClick={async () => { if (on) { await disablePush(); setOn(false); } else setOn(await enablePush(me)); }}>
        {on ? t('notif.disable') : t('notif.enable')}
      </button>
    </Section>
  );
}

function useGuarded() {
  const { t } = useTranslation();
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>) => {
    setErr(''); setBusy(true);
    try { await fn(); }
    catch (e: any) {
      const m = String(e.message ?? e);
      setErr(m.includes('step_up') ? t('security.needStepUp') : m.includes('rate_limited') ? t('export.rateLimited') : m);
    } finally { setBusy(false); }
  };
  return { err, busy, run };
}

function Agenda({ fresh }: { fresh: boolean }) {
  const { t } = useTranslation();
  const [token, setToken] = useState('');
  const { err, busy, run } = useGuarded();
  const link = token ? `${FUNCTIONS_URL}/ics?token=${token}` : '';
  const rpc = (fn: string) => run(async () => { const { data, error } = await supabase.rpc(fn); if (error) throw error; setToken(data); });
  return (
    <Section title={t('agenda.title')}>
      <p className="muted">{t('agenda.help')}</p>
      <div className="row wrap">
        <button className="btn small" disabled={!fresh || busy} onClick={() => rpc('get_ics_token')}>{t('agenda.show')}</button>
        <button className="btn small" disabled={!fresh || busy} onClick={() => rpc('regenerate_ics_token')}><RefreshCw size={14} />{t('agenda.regenerate')}</button>
        <button className="btn small" disabled={!fresh || busy} onClick={() => run(async () => {
          const { data, error } = await supabase.rpc('get_ics_token'); if (error) throw error;
          const r = await fetch(`${FUNCTIONS_URL}/ics?token=${data}`); if (!r.ok) throw new Error(t('agenda.failed'));
          save(await r.blob(), 'agenda.ics');
        })}><Download size={14} />{t('agenda.download')}</button>
      </div>
      {!fresh && <p className="muted">{t('security.needStepUp')}</p>}
      {link && (
        <>
          <div className="row"><input className="input" readOnly value={link} onFocus={(e) => e.target.select()} />
            <button className="icon" onClick={() => navigator.clipboard?.writeText(link)} aria-label={t('common.copy')}><Copy size={18} /></button></div>
          <p className="muted">{t('agenda.howTo')}</p>
          <p className="muted">{t('agenda.warning')}</p>
        </>
      )}
      {err && <p className="err">{err}</p>}
    </Section>
  );
}

function Export({ fresh }: { fresh: boolean }) {
  const { t } = useTranslation();
  const { err, busy, run } = useGuarded();
  return (
    <Section title={t('export.title')}>
      <p className="muted">{t('export.help')}</p>
      <button className="btn small" style={{ justifySelf: 'start' }} disabled={!fresh || busy} onClick={() => run(async () => {
        const { data, error } = await supabase.rpc('export_my_data'); if (error) throw error;
        const JSZip = (await import('jszip')).default;
        const zip = new JSZip();
        zip.file('datos.json', JSON.stringify(data, null, 2));
        const paths: string[] = [...(data.photos ?? []).flatMap((p: any) => [p.path]), ...(data.wishlist ?? []).filter((w: any) => w.photo_path).map((w: any) => w.photo_path)];
        if (paths.length) {
          const { data: urls } = await supabase.storage.from('media').createSignedUrls(paths, 600);
          for (const u of urls ?? []) {
            if (!u.signedUrl) continue; // p. ej. foto oculta de tu pareja
            const r = await fetch(u.signedUrl);
            if (r.ok) zip.file('fotos/' + u.path!.split('/').slice(1).join('_'), await r.blob());
          }
        }
        save(await zip.generateAsync({ type: 'blob' }), 'mis-datos.zip');
      })}><Download size={14} />{busy ? t('export.working') : t('export.button')}</button>
      {!fresh && <p className="muted">{t('security.needStepUp')}</p>}
      {err && <p className="err">{err}</p>}
    </Section>
  );
}

// Discreta: colapsada al final de Ajustes. El superadmin habilita el flujo; luego se archiva con step-up.
function Relation({ fresh }: { fresh: boolean }) {
  const { t, i18n } = useTranslation();
  const { couple, readOnly, reload } = useCouple();
  const [requested, setRequested] = useState(false);
  const [word, setWord] = useState('');
  const { err, busy, run } = useGuarded();
  const load = useCallback(async () => {
    const { data } = await supabase.from('end_requests').select('id').is('handled_at', null).limit(1);
    setRequested(!!data?.length);
  }, []);
  useEffect(() => { load(); }, [load]);
  const date = couple?.purge_after ? new Intl.DateTimeFormat(i18n.language, { dateStyle: 'long' }).format(new Date(couple.purge_after)) : '';

  return (
    <details className="card">
      <summary style={{ cursor: 'pointer', fontWeight: 600 }}>{t('relation.title')}</summary>
      <div className="stack" style={{ marginTop: 12 }}>
        {readOnly ? <p>{t('relation.archived', { date })}</p> : (
          <>
            <p className="muted">{t('relation.help')}</p>
            {couple?.end_flow_enabled ? (
              <>
                <label className="field">{t('relation.typeWord', { word: t('relation.word') })}
                  <input className="input" value={word} onChange={(e) => setWord(e.target.value)} />
                </label>
                <button className="btn danger" style={{ justifySelf: 'start' }} disabled={!fresh || busy || word.trim().toUpperCase() !== t('relation.word')}
                  onClick={() => run(async () => { const { error } = await supabase.rpc('end_relationship'); if (error) throw error; await reload(); })}>
                  {t('relation.end')}
                </button>
                {!fresh && <p className="muted">{t('security.needStepUp')}</p>}
              </>
            ) : requested ? <p className="ok">{t('relation.requested')}</p> : (
              <button className="btn small" style={{ justifySelf: 'start' }} disabled={busy}
                onClick={() => run(async () => { const { error } = await supabase.rpc('request_end_flow'); if (error) throw error; await load(); })}>
                {t('relation.request')}
              </button>
            )}
          </>
        )}
        {err && <p className="err">{err}</p>}
      </div>
    </details>
  );
}
