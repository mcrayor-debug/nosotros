import { ChangeEvent, useCallback, useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { useCouple } from '../lib/couple';
import { useRealtime } from '../lib/realtime';
import { extOf, prepareImage } from '../lib/image';

type Photo = { id: string; path: string; thumb_path: string; album: string | null; size_bytes: number };
const mb = (n: number) => (n / 1048576).toFixed(1);

export function Gallery() {
  const { t } = useTranslation();
  const { couple, me, readOnly } = useCouple();
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [used, setUsed] = useState(0);
  const [album, setAlbum] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [view, setView] = useState<{ photo: Photo; url: string } | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from('photos').select('*').order('created_at', { ascending: false });
    const list = (data as Photo[]) ?? [];
    setPhotos(list);
    if (list.length) {
      const { data: s } = await supabase.storage.from('media').createSignedUrls(list.map((p) => p.thumb_path), 3600);
      setUrls(Object.fromEntries((s ?? []).filter((x) => x.signedUrl).map((x) => [x.path!, x.signedUrl])));
    }
    const { data: u } = await supabase.rpc('couple_usage_bytes', { c: couple!.id });
    setUsed(Number(u ?? 0));
  }, [couple]);
  useEffect(() => { load(); }, [load]);
  useRealtime('photos', load);

  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])];
    e.target.value = '';
    if (!files.length) return;
    setBusy(true); setMsg('');
    for (const f of files) {
      const id = crypto.randomUUID();
      let up: string[] = [];
      try {
        const { full, thumb } = await prepareImage(f);
        const ext = extOf(full);
        const path = `${couple!.id}/gallery/${id}.${ext}`;
        const tp = `${couple!.id}/gallery/${id}_t.${ext}`;
        const a = await supabase.storage.from('media').upload(path, full, { contentType: full.type }); if (a.error) throw a.error; up.push(path);
        const b = await supabase.storage.from('media').upload(tp, thumb!, { contentType: thumb!.type }); if (b.error) throw b.error; up.push(tp);
        const { error } = await supabase.from('photos').insert({
          couple_id: couple!.id, uploaded_by: me, path, thumb_path: tp, album: album.trim() || null, size_bytes: full.size + thumb!.size,
        });
        if (error) throw error;
      } catch (ex: any) {
        if (up.length) await supabase.storage.from('media').remove(up);
        setMsg(String(ex.message).includes('storage_cap') ? t('gallery.capExceeded') : ex.message);
        break;
      }
    }
    setBusy(false); load();
  }

  async function open(p: Photo) {
    const { data } = await supabase.storage.from('media').createSignedUrl(p.path, 600);
    if (data?.signedUrl) setView({ photo: p, url: data.signedUrl });
  }
  async function remove(p: Photo) {
    await supabase.storage.from('media').remove([p.path, p.thumb_path]);
    await supabase.from('photos').delete().eq('id', p.id);
    setView(null); load();
  }

  const cap = couple!.storage_cap_bytes;
  const albums = [...new Set(photos.map((p) => p.album || ''))];
  const albumNames = albums.filter(Boolean);

  return (
    <>
      <div className="row">
        <h2 className="spacer">{t('nav.gallery')}</h2>
        {!readOnly && (
          <label className="btn small primary" style={{ cursor: busy ? 'wait' : 'pointer' }}>
            <Plus size={16} />{busy ? t('gallery.uploading') : t('gallery.add')}
            <input type="file" accept="image/*" multiple hidden onChange={upload} disabled={busy} />
          </label>
        )}
      </div>
      {!readOnly && (
        <>
          <input className="input" list="albums" placeholder={t('gallery.albumPlaceholder')} value={album} onChange={(e) => setAlbum(e.target.value)} maxLength={60} />
          <datalist id="albums">{albumNames.map((a) => <option key={a} value={a} />)}</datalist>
        </>
      )}
      <div className="stack" style={{ gap: 6 }}>
        <div className="bar"><i style={{ width: `${Math.min(100, (used / cap) * 100)}%` }} /></div>
        <span className="muted">{t('gallery.usage', { used: mb(used), cap: mb(cap) })}</span>
      </div>
      {msg && <p className="err">{msg}</p>}
      {photos.length === 0 && <p className="muted">{t('gallery.empty')}</p>}
      {albums.map((a) => (
        <section key={a || '_'} className="stack" style={{ gap: 8 }}>
          {albums.length > 1 && <h3>{a || t('gallery.noAlbum')}</h3>}
          <div className="grid">
            {photos.filter((p) => (p.album || '') === a).map((p) => (
              <button key={p.id} onClick={() => open(p)} aria-label={t('gallery.open')}>{urls[p.thumb_path] && <img src={urls[p.thumb_path]} alt="" loading="lazy" />}</button>
            ))}
          </div>
        </section>
      ))}
      {view && (
        <div className="lightbox" onClick={() => setView(null)}>
          <img src={view.url} alt="" onClick={(e) => e.stopPropagation()} />
          <div className="row" onClick={(e) => e.stopPropagation()}>
            {!readOnly && <button className="btn danger" onClick={() => remove(view.photo)}><Trash2 size={16} />{t('common.delete')}</button>}
            <button className="btn" onClick={() => setView(null)}><X size={16} />{t('common.close')}</button>
          </div>
        </div>
      )}
    </>
  );
}
