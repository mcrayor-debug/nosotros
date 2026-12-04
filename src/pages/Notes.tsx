import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { useCouple } from '../lib/couple';
import { useRealtime } from '../lib/realtime';
import { Modal } from '../components/Modal';

type Note = { id: string; title: string; body: string; updated_at: string };

export function Notes() {
  const { t, i18n } = useTranslation();
  const { couple, me, readOnly } = useCouple();
  const [notes, setNotes] = useState<Note[]>([]);
  const [edit, setEdit] = useState<Partial<Note> | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from('notes').select('*').order('updated_at', { ascending: false });
    setNotes((data as Note[]) ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);
  useRealtime('notes', load);

  return (
    <>
      <div className="row">
        <h2 className="spacer">{t('nav.notes')}</h2>
        {!readOnly && <button className="btn small primary" onClick={() => setEdit({ title: '', body: '' })}><Plus size={16} />{t('notes.add')}</button>}
      </div>
      {notes.length === 0 ? <p className="muted">{t('notes.empty')}</p> : (
        <div className="list">
          {notes.map((n) => (
            <button key={n.id} className="item" onClick={() => setEdit(n)}>
              <div className="grow">
                <div>{n.title || t('notes.untitled')}</div>
                <div className="muted">{n.body.slice(0, 90)}</div>
              </div>
              <span className="muted">{new Intl.DateTimeFormat(i18n.language, { dateStyle: 'short' }).format(new Date(n.updated_at))}</span>
            </button>
          ))}
        </div>
      )}
      {edit && <NoteForm note={edit} readOnly={readOnly} onClose={() => setEdit(null)}
        onSave={async (v) => {
          const q = v.id
            ? supabase.from('notes').update({ title: v.title, body: v.body }).eq('id', v.id)
            : supabase.from('notes').insert({ title: v.title, body: v.body, couple_id: couple!.id, created_by: me });
          const { error } = await q;
          if (error) return error.message;
          setEdit(null); load();
        }}
        onDelete={async (id) => { await supabase.from('notes').delete().eq('id', id); setEdit(null); load(); }} />}
    </>
  );
}

function NoteForm({ note, readOnly, onClose, onSave, onDelete }: {
  note: Partial<Note>; readOnly: boolean; onClose: () => void;
  onSave: (v: any) => Promise<string | void>; onDelete: (id: string) => void;
}) {
  const { t } = useTranslation();
  const [title, setTitle] = useState(note.title ?? '');
  const [body, setBody] = useState(note.body ?? '');
  const [err, setErr] = useState('');
  async function submit(e: FormEvent) { e.preventDefault(); const m = await onSave({ id: note.id, title, body }); if (m) setErr(m); }
  return (
    <Modal title={note.id ? t('notes.edit') : t('notes.new')} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <input className="input" placeholder={t('notes.title')} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} disabled={readOnly} />
        <textarea className="textarea" style={{ minHeight: 220 }} placeholder={t('notes.body')} value={body} onChange={(e) => setBody(e.target.value)} disabled={readOnly} />
        {err && <p className="err">{err}</p>}
        {!readOnly && (
          <div className="row">
            {note.id && <button type="button" className="btn danger" onClick={() => onDelete(note.id!)}><Trash2 size={16} />{t('common.delete')}</button>}
            <div className="spacer" />
            <button className="btn primary">{t('common.save')}</button>
          </div>
        )}
      </form>
    </Modal>
  );
}
