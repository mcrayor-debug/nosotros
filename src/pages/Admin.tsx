import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';

type Req = { request_id: string; couple_id: string; requested_by_name: string; created_at: string; end_flow_enabled: boolean };

// Solo metadatos: el superadmin no tiene vías para leer contenido privado.
export function Admin() {
  const { t, i18n } = useTranslation();
  const [rows, setRows] = useState<Req[]>([]);
  const [denied, setDenied] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase.rpc('admin_end_requests');
    if (error) setDenied(true); else setRows((data as Req[]) ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  if (denied) return <p className="muted">{t('admin.denied')}</p>;
  return (
    <>
      <h2>{t('admin.title')}</h2>
      <p className="muted">{t('admin.help')}</p>
      {rows.length === 0 ? <p className="muted">{t('admin.empty')}</p> : (
        <div className="list">
          {rows.map((r) => (
            <div key={r.request_id} className="item" style={{ cursor: 'default' }}>
              <div className="grow">
                <div>{r.requested_by_name || t('admin.unknown')}</div>
                <div className="muted">{new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(r.created_at))}</div>
              </div>
              <button className="btn small primary" onClick={async () => { await supabase.rpc('admin_set_end_flow', { p_couple: r.couple_id, p_enabled: true }); load(); }}>
                {t('admin.enable')}
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
