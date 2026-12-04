import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { signInWithGoogle } from '../lib/auth';

export function Login() {
  const { t } = useTranslation();
  const [err, setErr] = useState('');
  return (
    <div className="center">
      <div className="narrow">
        <h2 style={{ fontSize: '2rem' }}>{t('app.name')}</h2>
        <p className="muted">{t('auth.intro')}</p>
        <button className="btn primary" onClick={async () => { const { error } = await signInWithGoogle(); if (error) setErr(error.message); }}>
          {t('auth.google')}
        </button>
        {err && <p className="err">{err}</p>}
        <p className="muted">{t('auth.twoStep')}</p>
      </div>
    </div>
  );
}
