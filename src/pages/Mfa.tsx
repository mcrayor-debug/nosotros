import { FormEvent, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';

const Out = () => {
  const { t } = useTranslation();
  return <button className="btn small" onClick={() => supabase.auth.signOut()}>{t('menu.signOut')}</button>;
};

export function MfaEnroll() {
  const { t } = useTranslation();
  const { refreshAal } = useAuth();
  const [qr, setQr] = useState('');
  const [secret, setSecret] = useState('');
  const [factorId, setFactorId] = useState('');
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    (async () => {
      const { data: f } = await supabase.auth.mfa.listFactors();
      for (const x of f?.all ?? []) if (x.status === 'unverified') await supabase.auth.mfa.unenroll({ factorId: x.id });
      const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Authenticator' });
      if (error) return setErr(error.message);
      setFactorId(data.id); setQr(data.totp.qr_code); setSecret(data.totp.secret);
    })();
  }, []);

  async function verify(e: FormEvent) {
    e.preventDefault();
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
    if (error) setErr(t('mfa.invalid')); else await refreshAal();
  }

  return (
    <div className="center">
      <form className="narrow" onSubmit={verify}>
        <h2>{t('mfa.enrollTitle')}</h2>
        <p className="muted">{t('mfa.enrollHelp')}</p>
        {qr && <img src={qr} alt="QR" width={200} height={200} style={{ background: '#fff', padding: 8, borderRadius: 12, justifySelf: 'center' }} />}
        {secret && <p className="muted" style={{ wordBreak: 'break-all' }}>{t('mfa.manualKey')}: {secret}</p>}
        <input className="input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="123456" value={code} onChange={(e) => setCode(e.target.value)} />
        {err && <p className="err">{err}</p>}
        <button className="btn primary" disabled={code.trim().length !== 6 || !factorId}>{t('mfa.verify')}</button>
        <Out />
      </form>
    </div>
  );
}

export function MfaChallenge() {
  const { t } = useTranslation();
  const { refreshAal } = useAuth();
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');

  async function verify(e: FormEvent) {
    e.preventDefault();
    const { data: f } = await supabase.auth.mfa.listFactors();
    const factor = f?.totp?.[0];
    if (!factor) return setErr(t('mfa.invalid'));
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: code.trim() });
    if (error) setErr(t('mfa.invalid')); else await refreshAal();
  }

  return (
    <div className="center">
      <form className="narrow" onSubmit={verify}>
        <h2>{t('mfa.challengeTitle')}</h2>
        <p className="muted">{t('mfa.challengeHelp')}</p>
        <input className="input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="123456" autoFocus value={code} onChange={(e) => setCode(e.target.value)} />
        {err && <p className="err">{err}</p>}
        <button className="btn primary" disabled={code.trim().length !== 6}>{t('mfa.verify')}</button>
        <Out />
      </form>
    </div>
  );
}
