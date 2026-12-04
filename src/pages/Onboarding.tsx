import { FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { useCouple } from '../lib/couple';

export function Onboarding() {
  const { t } = useTranslation();
  const { reload } = useCouple();
  const [name, setName] = useState('');
  const [since, setSince] = useState('');
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function create(e: FormEvent) {
    e.preventDefault(); setErr(''); setBusy(true);
    const { error } = await supabase.rpc('create_couple', { p_name: name, p_since: since || null });
    setBusy(false);
    if (error) setErr(error.message); else await reload();
  }
  async function join(e: FormEvent) {
    e.preventDefault(); setErr(''); setBusy(true);
    const { data, error } = await supabase.rpc('join_couple', { p_code: code });
    setBusy(false);
    if (error) setErr(error.message.includes('too_many') ? t('onboarding.tooMany') : error.message);
    else if (!data) setErr(t('onboarding.badCode'));
    else await reload();
  }

  return (
    <div className="center">
      <div className="narrow" style={{ maxWidth: 420, gap: 28 }}>
        <h2 style={{ fontSize: '1.6rem' }}>{t('onboarding.title')}</h2>
        <form className="stack" onSubmit={create}>
          <h3>{t('onboarding.createTitle')}</h3>
          <input className="input" placeholder={t('onboarding.namePlaceholder')} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
          <label className="field">{t('onboarding.since')}
            <input className="input" type="date" value={since} onChange={(e) => setSince(e.target.value)} />
          </label>
          <button className="btn primary" disabled={busy}>{t('onboarding.create')}</button>
        </form>
        <form className="stack" onSubmit={join}>
          <h3>{t('onboarding.joinTitle')}</h3>
          <input className="input" placeholder="ABCD2345" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} maxLength={8} autoCapitalize="characters" />
          <button className="btn" disabled={busy || code.trim().length < 8}>{t('onboarding.join')}</button>
        </form>
        {err && <p className="err">{err}</p>}
        <button className="btn small" onClick={() => supabase.auth.signOut()}>{t('menu.signOut')}</button>
      </div>
    </div>
  );
}
