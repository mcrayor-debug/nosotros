import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Eye, EyeOff, ExternalLink, Gift, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { useCouple } from '../lib/couple';
import { useRealtime } from '../lib/realtime';
import { extOf, prepareImage } from '../lib/image';
import { Modal } from '../components/Modal';

type Item = {
  id: string; owner_id: string; title: string; note: string | null; url: string | null; wish_date: string | null;
  visible_to_partner: boolean; photo_path: string | null; photo_size: number; photo_visible: boolean;
};
type Resv = { item_id: string; status: 'reserved' | 'bought' };

export function Wishlist() {
  const { t, i18n } = useTranslation();
  const { me, partner, readOnly } = useCouple();
  const [tab, setTab] = useState<'mine' | 'partner'>('mine');
  const [items, setItems] = useState<Item[]>([]);
  const [resv, setResv] = useState<Record<string, Resv['status']>>({});
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [edit, setEdit] = useState<Partial<Item> | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from('wishlist_items').select('*').order('created_at', { ascending: false });
    const list = (data as Item[]) ?? [];
    setItems(list);
    const { data: r } = await supabase.from('gift_reservations').select('item_id,status'); // RLS: solo las mías
    setResv(Object.fromEntries(((r as Resv[]) ?? []).map((x) => [x.item_id, x.status])));
    const paths = list.filter((i) => i.photo_path && (i.owner_id === me || i.photo_visible)).map((i) => i.photo_path!);
    if (paths.length) {
      const { data: s } = await supabase.storage.from('media').createSignedUrls(paths, 3600);
      setUrls(Object.fromEntries((s ?? []).filter((x) => x.signedUrl).map((x) => [x.path!, x.signedUrl])));
    }
  }, [me]);
  useEffect(() => { load(); }, [load]);
  useRealtime('wishlist_items', load);
  useRealtime('gift_reservations', load);

  const mine = items.filter((i) => i.owner_id === me);
  const theirs = items.filter((i) => i.owner_id !== me);
  const list = tab === 'mine' ? mine : theirs;
  const fmt = (d: string) => new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(d));

  async function setResv_(it: Item, status: Resv['status'] | null) {
    if (status === null) await supabase.from('gift_reservations').delete().eq('item_id', it.id);
    else if (resv[it.id]) await supabase.from('gift_reservations').update({ status }).eq('item_id', it.id);
    else await supabase.from('gift_reservations').insert({ item_id: it.id, couple_id: (it as any).couple_id, reserved_by: me, status });
    load();
  }

  return (
    <>
      <div className="row">
        <h2 className="spacer">{t('nav.wishlist')}</h2>
        {tab === 'mine' && !readOnly && (
          <button className="btn small primary" onClick={() => setEdit({ title: '', visible_to_partner: true, photo_visible: true })}><Plus size={16} />{t('wishlist.add')}</button>
        )}
      </div>
      <div className="seg" role="tablist">
        <button aria-pressed={tab === 'mine'} onClick={() => setTab('mine')}>{t('wishlist.mine')}</button>
        <button aria-pressed={tab === 'partner'} onClick={() => setTab('partner')}>{partner?.display_name || t('wishlist.partner')}</button>
      </div>
      {tab === 'partner' && <p className="muted">{t('wishlist.surpriseHint')}</p>}
      {list.length === 0 ? <p className="muted">{t(tab === 'mine' ? 'wishlist.emptyMine' : 'wishlist.emptyPartner')}</p> : (
        <div className="list">
          {list.map((it) => {
            const show = it.photo_path && urls[it.photo_path];
            const st = resv[it.id];
            return (
              <div key={it.id} className="item" style={{ cursor: 'default', alignItems: 'flex-start' }}>
                {show ? <img className="thumb" src={urls[it.photo_path!]} alt="" /> : <div className="thumb" style={{ display: 'grid', placeItems: 'center' }}><Gift size={20} /></div>}
                <div className="grow stack" style={{ gap: 4 }}>
                  <div style={{ fontWeight: 600 }}>{it.title}</div>
                  {it.note && <div className="muted">{it.note}</div>}
                  <div className="row wrap">
                    {it.wish_date && <span className="chip neutral">{fmt(it.wish_date)}</span>}
                    {it.url && <a href={it.url} target="_blank" rel="noopener noreferrer" className="row" style={{ gap: 4 }}><ExternalLink size={14} />{t('wishlist.link')}</a>}
                    {tab === 'mine' && (
                      <span className="chip neutral" title={t('wishlist.visibility')}>
                        {it.visible_to_partner ? <Eye size={14} /> : <EyeOff size={14} />}
                        {it.visible_to_partner ? t('wishlist.visible') : t('wishlist.hidden')}
                      </span>
                    )}
                  </div>
                  {tab === 'partner' && !readOnly && (
                    <div className="row wrap">
                      {!st && <button className="btn small" onClick={() => setResv_(it, 'reserved')}>{t('wishlist.reserve')}</button>}
                      {st === 'reserved' && <><span className="chip">{t('wishlist.reservedByYou')}</span><button className="btn small" onClick={() => setResv_(it, 'bought')}>{t('wishlist.markBought')}</button></>}
                      {st === 'bought' && <span className="chip">{t('wishlist.boughtByYou')}</span>}
                      {st && <button className="btn small" onClick={() => setResv_(it, null)}>{t('wishlist.release')}</button>}
                    </div>
                  )}
                </div>
                {tab === 'mine' && !readOnly && <button className="btn small" onClick={() => setEdit(it)}>{t('common.edit')}</button>}
                {tab === 'mine' && readOnly && <button className="icon" onClick={async () => { await removeItem(it); load(); }} aria-label={t('common.delete')}><Trash2 size={18} /></button>}
              </div>
            );
          })}
        </div>
      )}
      {edit && <ItemForm item={edit} url={edit.photo_path ? urls[edit.photo_path] : undefined} onClose={() => setEdit(null)} onDone={() => { setEdit(null); load(); }} />}
    </>
  );
}

async function removeItem(it: Partial<Item>) {
  if (it.photo_path) await supabase.storage.from('media').remove([it.photo_path]);
  await supabase.from('wishlist_items').delete().eq('id', it.id!);
}

function ItemForm({ item, url, onClose, onDone }: { item: Partial<Item>; url?: string; onClose: () => void; onDone: () => void }) {
  const { t } = useTranslation();
  const { couple, me } = useCouple();
  const [title, setTitle] = useState(item.title ?? '');
  const [note, setNote] = useState(item.note ?? '');
  const [link, setLink] = useState(item.url ?? '');
  const [date, setDate] = useState(item.wish_date ?? '');
  const [visible, setVisible] = useState(item.visible_to_partner ?? true);
  const [photoVisible, setPhotoVisible] = useState(item.photo_visible ?? true);
  const [file, setFile] = useState<File | null>(null);
  const [dropPhoto, setDropPhoto] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault(); setErr(''); setBusy(true);
    let newPath: string | null = null; let size = item.photo_size ?? 0; let path = item.photo_path ?? null;
    try {
      if (link && !/^https?:\/\//i.test(link)) throw new Error(t('wishlist.badUrl'));
      if (file) {
        const { full } = await prepareImage(file, 1200, false);
        newPath = `${couple!.id}/wish/${me}/${crypto.randomUUID()}.${extOf(full)}`;
        const up = await supabase.storage.from('media').upload(newPath, full, { contentType: full.type });
        if (up.error) throw up.error;
        path = newPath; size = full.size;
      } else if (dropPhoto) { path = null; size = 0; }
      const row = { title: title.trim(), note: note || null, url: link || null, wish_date: date || null,
        visible_to_partner: visible, photo_visible: photoVisible, photo_path: path, photo_size: size };
      const q = item.id
        ? supabase.from('wishlist_items').update(row).eq('id', item.id)
        : supabase.from('wishlist_items').insert({ ...row, couple_id: couple!.id, owner_id: me });
      const { error } = await q;
      if (error) throw error;
      if ((file || dropPhoto) && item.photo_path) await supabase.storage.from('media').remove([item.photo_path]);
      onDone();
    } catch (ex: any) {
      if (newPath) await supabase.storage.from('media').remove([newPath]);
      setErr(String(ex.message).includes('storage_cap') ? t('gallery.capExceeded') : ex.message);
      setBusy(false);
    }
  }

  const hasPhoto = !!file || (!!item.photo_path && !dropPhoto);
  return (
    <Modal title={item.id ? t('wishlist.edit') : t('wishlist.new')} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <input className="input" placeholder={t('wishlist.title')} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} required />
        <textarea className="textarea" style={{ minHeight: 70 }} placeholder={t('wishlist.note')} value={note} onChange={(e) => setNote(e.target.value)} />
        <input className="input" inputMode="url" placeholder="https://…" value={link} onChange={(e) => setLink(e.target.value)} />
        <label className="field">{t('wishlist.date')}<input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="check"><input type="checkbox" checked={visible} onChange={(e) => setVisible(e.target.checked)} />{t('wishlist.showToPartner')}</label>
        <div className="stack" style={{ gap: 8 }}>
          {url && !file && !dropPhoto && <img src={url} alt="" style={{ maxHeight: 140, borderRadius: 12, justifySelf: 'start' }} />}
          <input type="file" accept="image/*" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setDropPhoto(false); }} />
          {item.photo_path && !file && <button type="button" className="btn small" onClick={() => setDropPhoto(!dropPhoto)}>{dropPhoto ? t('common.undo') : t('wishlist.removePhoto')}</button>}
          {hasPhoto && <label className="check"><input type="checkbox" checked={photoVisible} onChange={(e) => setPhotoVisible(e.target.checked)} />{t('wishlist.showPhotoToPartner')}</label>}
        </div>
        {err && <p className="err">{err}</p>}
        <div className="row">
          {item.id && <button type="button" className="btn danger" onClick={async () => { await removeItem(item); onDone(); }}><Trash2 size={16} />{t('common.delete')}</button>}
          <div className="spacer" />
          <button className="btn primary" disabled={busy}>{t('common.save')}</button>
        </div>
      </form>
    </Modal>
  );
}
