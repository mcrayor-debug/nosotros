import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, MessageCircle, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { useCouple } from '../lib/couple';
import { useRealtime } from '../lib/realtime';
import { dayKey, Ev, fmtEvent, localKey, toInputDate, toInputDT } from '../lib/dates';
import { waLink } from '../lib/whatsapp';
import { Modal } from '../components/Modal';

export function CalendarPage() {
  const { t, i18n } = useTranslation();
  const { couple, me, readOnly, settings } = useCouple();
  const [events, setEvents] = useState<Ev[]>([]);
  const [cur, setCur] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [sel, setSel] = useState(localKey(new Date()));
  const [edit, setEdit] = useState<Partial<Ev> | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from('events').select('*').order('starts_at').limit(2000);
    setEvents((data as Ev[]) ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);
  useRealtime('events', load);

  const byDay = useMemo(() => {
    const m = new Map<string, Ev[]>();
    events.forEach((e) => { const k = dayKey(e); m.set(k, [...(m.get(k) ?? []), e]); });
    return m;
  }, [events]);

  const monthLabel = new Intl.DateTimeFormat(i18n.language, { month: 'long', year: 'numeric' }).format(cur);
  const dows = [...Array(7)].map((_, i) => new Intl.DateTimeFormat(i18n.language, { weekday: 'narrow' }).format(new Date(2024, 0, 1 + i))); // lunes primero
  const start = new Date(cur); start.setDate(1 - ((cur.getDay() + 6) % 7));
  const cells = [...Array(42)].map((_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  const todayKey = localKey(new Date());
  const shift = (n: number) => setCur(new Date(cur.getFullYear(), cur.getMonth() + n, 1));
  const dayEvents = byDay.get(sel) ?? [];

  function newEvent() {
    const [y, m, d] = sel.split('-').map(Number);
    const base = new Date(y, m - 1, d, 20, 0);
    setEdit({ title: '', notes: '', all_day: false, starts_at: base.toISOString(), remind_before: 'none' });
  }

  return (
    <>
      <div className="row">
        <button className="icon" onClick={() => shift(-1)} aria-label={t('calendar.prev')}><ChevronLeft size={20} /></button>
        <h2 className="spacer" style={{ textAlign: 'center', textTransform: 'capitalize' }}>{monthLabel}</h2>
        <button className="icon" onClick={() => shift(1)} aria-label={t('calendar.next')}><ChevronRight size={20} /></button>
      </div>
      <div className="cal">
        {dows.map((d, i) => <div key={i} className="dow">{d}</div>)}
        {cells.map((d) => {
          const k = localKey(d);
          const cls = [d.getMonth() !== cur.getMonth() ? 'out' : '', k === todayKey ? 'today' : '', k === sel ? 'sel' : ''].join(' ');
          return (
            <button key={k} className={cls} onClick={() => setSel(k)}>
              <span>{d.getDate()}</span>{byDay.has(k) && <i className="dot" />}
            </button>
          );
        })}
      </div>

      <div className="row">
        <h3 className="spacer">{new Intl.DateTimeFormat(i18n.language, { dateStyle: 'full' }).format(new Date(sel + 'T00:00'))}</h3>
        {!readOnly && <button className="btn small primary" onClick={newEvent}><Plus size={16} />{t('calendar.add')}</button>}
      </div>
      {dayEvents.length === 0 ? <p className="muted">{t('calendar.empty')}</p> : (
        <div className="list">
          {dayEvents.map((e) => (
            <button key={e.id} className="item" onClick={() => setEdit(e)}>
              <div className="grow"><div>{e.title}</div><div className="muted">{fmtEvent(e, i18n.language)}</div></div>
              {e.remind_before !== 'none' && <span className="chip neutral">{t(`calendar.lead.${e.remind_before}`)}</span>}
            </button>
          ))}
        </div>
      )}

      {edit && (
        <EventForm ev={edit} readOnly={readOnly} onClose={() => setEdit(null)}
          wa={settings.whatsapp_enabled ? settings.partner_phone : null}
          onSave={async (v) => {
            const row = { title: v.title, notes: v.notes || null, starts_at: v.starts_at, all_day: v.all_day, remind_before: v.remind_before };
            const q = v.id
              ? supabase.from('events').update(row).eq('id', v.id)
              : supabase.from('events').insert({ ...row, couple_id: couple!.id, created_by: me });
            const { error } = await q;
            if (error) return error.message;
            setEdit(null); load();
          }}
          onDelete={async (id) => { await supabase.from('events').delete().eq('id', id); setEdit(null); load(); }} />
      )}
    </>
  );
}

function EventForm({ ev, readOnly, wa, onClose, onSave, onDelete }: {
  ev: Partial<Ev>; readOnly: boolean; wa: string | null; onClose: () => void;
  onSave: (v: any) => Promise<string | void>; onDelete: (id: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const [title, setTitle] = useState(ev.title ?? '');
  const [notes, setNotes] = useState(ev.notes ?? '');
  const [allDay, setAllDay] = useState(!!ev.all_day);
  const [when, setWhen] = useState(ev.all_day ? toInputDate(ev.starts_at!) : toInputDT(ev.starts_at!));
  const [lead, setLead] = useState(ev.remind_before ?? 'none');
  const [err, setErr] = useState('');

  // Al alternar "todo el día" se conserva la fecha.
  const toggleAll = (v: boolean) => { setAllDay(v); setWhen(v ? when.slice(0, 10) : `${when.slice(0, 10)}T20:00`); };
  const iso = () => (allDay ? `${when.slice(0, 10)}T00:00:00.000Z` : new Date(when).toISOString());

  async function submit(e: FormEvent) {
    e.preventDefault();
    const m = await onSave({ id: ev.id, title: title.trim(), notes, all_day: allDay, starts_at: iso(), remind_before: lead });
    if (m) setErr(m);
  }
  const waText = ev.id ? t('whatsapp.eventText', { title: ev.title, date: fmtEvent(ev as Ev, i18n.language) }) : '';

  return (
    <Modal title={ev.id ? t('calendar.edit') : t('calendar.new')} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <input className="input" placeholder={t('calendar.title')} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} required disabled={readOnly} />
        <label className="check"><input type="checkbox" checked={allDay} onChange={(e) => toggleAll(e.target.checked)} disabled={readOnly} />{t('calendar.allDay')}</label>
        <input className="input" type={allDay ? 'date' : 'datetime-local'} value={when} onChange={(e) => setWhen(e.target.value)} required disabled={readOnly} />
        <label className="field">{t('calendar.remind')}
          <select className="select" value={lead} onChange={(e) => setLead(e.target.value)} disabled={readOnly}>
            {['none', '1h', '1d', '1w'].map((k) => <option key={k} value={k}>{k === 'none' ? t('calendar.noRemind') : t(`calendar.lead.${k}`)}</option>)}
          </select>
        </label>
        <textarea className="textarea" style={{ minHeight: 80 }} placeholder={t('calendar.notes')} value={notes ?? ''} onChange={(e) => setNotes(e.target.value)} disabled={readOnly} />
        {err && <p className="err">{err}</p>}
        {!readOnly && (
          <div className="row">
            {ev.id && <button type="button" className="btn danger" onClick={() => onDelete(ev.id!)}><Trash2 size={16} />{t('common.delete')}</button>}
            <div className="spacer" />
            <button className="btn primary">{t('common.save')}</button>
          </div>
        )}
        {wa && ev.id && (
          <a className="btn small" href={waLink(wa, waText)} target="_blank" rel="noopener noreferrer"><MessageCircle size={16} />{t('whatsapp.remind')}</a>
        )}
      </form>
    </Modal>
  );
}
