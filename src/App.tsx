import { useEffect } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from './lib/auth';
import { CoupleProvider, useCouple } from './lib/couple';
import { Layout } from './components/Layout';
import { Login } from './pages/Login';
import { MfaChallenge, MfaEnroll } from './pages/Mfa';
import { Onboarding } from './pages/Onboarding';
import { Home } from './pages/Home';
import { CalendarPage } from './pages/Calendar';
import { Notes } from './pages/Notes';
import { Wishlist } from './pages/Wishlist';
import { Gallery } from './pages/Gallery';
import { SettingsPage } from './pages/Settings';
import { Admin } from './pages/Admin';

function Splash() {
  const { t } = useTranslation();
  return <div className="center"><p className="muted">{t('common.loading')}</p></div>;
}

function AppRoutes() {
  const { loading, couple } = useCouple();
  const nav = useNavigate();
  useEffect(() => {
    const next = sessionStorage.getItem('postAuth');
    if (next) { sessionStorage.removeItem('postAuth'); nav(next, { replace: true }); }
  }, [nav]);

  if (loading) return <Splash />;
  if (!couple) return <Onboarding />;
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="notes" element={<Notes />} />
        <Route path="wishlist" element={<Wishlist />} />
        <Route path="gallery" element={<Gallery />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="admin" element={<Admin />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

// Puerta de acceso: sesión Google -> TOTP (aal2) -> app.
export default function App() {
  const { session, aal, loading } = useAuth();
  if (loading) return <Splash />;
  if (!session) return <Login />;
  if (aal.current === null) return <Splash />;
  if (aal.next === 'aal1') return <MfaEnroll />;       // aún sin factor TOTP
  if (aal.current !== 'aal2') return <MfaChallenge />; // tiene factor, falta verificar
  return (
    <CoupleProvider>
      <AppRoutes />
    </CoupleProvider>
  );
}
