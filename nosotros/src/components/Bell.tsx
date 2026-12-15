import { useCallback, useEffect, useState } from 'react';
import { Bell as BellIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { useCouple } from '../lib/couple';
import { useRealtime } from '../lib/realtime';
import { enablePush, isIOS, isStandalone, pushActive, pushSupported } from '../lib/push';

type N = { id: string; kind: string; data: any; read_at: string | null; created_at: string };

export function Bell() {
  const { t, i18n } = useTranslation();
  const { me } = useCouple();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<N[]>([]);
  const [push, setPush] = useState(true);

  const load = useCallback(async () => {
    const { data } = await supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(30);
    setItems((data as N[]) ?? []);
  }, []);
  useEffect(() => { load(); pushActive().then(setPush); }, [load]);
  useRealtime('notifications', load, `user_id=eq.${me}`);

  const unread = items.filter((n) => !n.read_at).length;

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next && unread) {
      await supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null);
      setTimeout(load, 1500);
    }
  }
  const text = (n: N) => t(`notif.${n.kind}`, { ...n.data, lead: n.data?.lead ? t(`calendar.lead.${n.data.lead}`) : '' });
  const needsInstall = isIOS() && !isStandalone();

  return (
    <div style={{ position: 'relative' }}>
      <button className="icon" onClick={toggle} aria-label={t('notif.title')}>
        <BellIcon size={22} />
        {unread > 0 && <span className="badge">{unread > 9 ? '9+' : unread}</span>}
      </button>
      {open && (
        <div className="panel">
          <div className="row" style={{ padding: '12px 16px' }}><h3>{t('notif.title')}</h3></div>
          {pushSupported() && !push && !needsInstall && (
            <div style={{ padding: '0 16px 12px' }}>
              <button className="btn small primary" onClick={async () => setPush(await enablePush(me))}>{t('notif.enable')}</button>
            </div>
          )}
          {needsInstall && <p className="muted" style={{ padding: '0 16px 12px' }}>{t('notif.iosInstall')}</p>}
          {items.length === 0 && <p className="muted" style={{ padding: '0 16px 16px' }}>{t('notif.empty')}</p>}
          {items.map((n) => (
            <div key={n.id} className={`item ${n.read_at ? '' : 'unread'}`} style={{ cursor: 'default' }}>
              <div className="grow">
                <div>{text(n)}</div>
                <div className="muted">{new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(n.created_at))}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
