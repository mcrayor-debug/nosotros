import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { useCouple } from '../lib/couple';
import { useRealtime } from '../lib/realtime';
import { daysSince, daysUntil, fmtEvent, Ev } from '../lib/dates';

export function Home() {
  const { t, i18n } = useTranslation();
  const { couple, partner, readOnly, reload } = useCouple();
  const [events, setEvents] = useState<Ev[]>([]);
  const [notes, setNotes] = useState<{ id: string; title: string; body: string }[]>([]);
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    const since = new Date(Date.now() - 86400000).toISOString();
    const { data: e } = await supabase.from('events').select('*').gte('starts_at', since).order('starts_at').limit(12);
    setEvents(((e as Ev[]) ?? []).filter((x) => daysUntil(x) >= 0).slice(0, 5));
    const { data: n } = await supabase.from('notes').select('id,title,body').order('updated_at', { ascending: false }).limit(3);
    setNotes(n ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);
  useRealtime('events', load);
  useRealtime('notes', load);
  useRealtime('couple_members', reload);

  async function invite() {
    setErr('');
    const { data, error } = await supabase.rpc('create_invite');
    if (error) setErr(error.message); else setCode(data);
  }
  const lead = (n: number) => (n === 0 ? t('home.today') : n === 1 ? t('home.tomorrow') : t('home.inDays', { n }));
  const days = couple?.since ? daysSince(couple.since) : null;

  return (
    <>
      {days !== null && days >= 0 && (
        <section className="days">
          <b>{new Intl.NumberFormat(i18n.language).format(days)}</b>
          <span>{t('home.daysTogether', { count: days })}</span>
        </section>
      )}

      {!partner && !readOnly && (
        <section className="card stack">
          <h3>{t('home.inviteTitle')}</h3>
          <p className="muted">{t('home.inviteHelp')}</p>
          {code ? (
            <div className="row">
              <b style={{ fontSize: '1.5rem', letterSpacing: '0.12em' }}>{code}</b>
              <button className="icon" onClick={() => navigator.clipboard?.writeText(code)} aria-label={t('common.copy')}><Copy size={18} /></button>
            </div>
          ) : (
            <button className="btn primary" onClick={invite}>{t('home.inviteCreate')}</button>
          )}
          {err && <p className="err">{err}</p>}
        </section>
      )}

      <section className="stack">
        <div className="row"><h2 className="spacer">{t('home.upcoming')}</h2><Link to="/calendar">{t('home.seeAll')}</Link></div>
        {events.length === 0 ? <p className="muted">{t('home.noEvents')}</p> : (
          <div className="list">
            {events.map((e) => (
              <Link key={e.id} to="/calendar" className="item" style={{ color: 'inherit', textDecoration: 'none' }}>
                <div className="grow"><div>{e.title}</div><div className="muted">{fmtEvent(e, i18n.language)}</div></div>
                <span className="chip">{lead(daysUntil(e))}</span>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="stack">
        <div className="row"><h2 className="spacer">{t('home.notes')}</h2><Link to="/notes">{t('home.seeAll')}</Link></div>
        {notes.length === 0 ? <p className="muted">{t('home.noNotes')}</p> : (
          <div className="list">
            {notes.map((n) => (
              <Link key={n.id} to="/notes" className="item" style={{ color: 'inherit', textDecoration: 'none' }}>
                <div className="grow"><div>{n.title || t('notes.untitled')}</div><div className="muted">{n.body.slice(0, 80)}</div></div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
