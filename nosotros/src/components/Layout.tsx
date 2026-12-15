import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { CalendarDays, Gift, Home, Image as ImageIcon, LogOut, Menu, MessageCircle, Settings, Shield, StickyNote } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { useCouple } from '../lib/couple';
import { waLink } from '../lib/whatsapp';
import { Bell } from './Bell';
import { Footer } from './Footer';

const NAV = [
  { to: '/', key: 'home', Icon: Home },
  { to: '/calendar', key: 'calendar', Icon: CalendarDays },
  { to: '/notes', key: 'notes', Icon: StickyNote },
  { to: '/wishlist', key: 'wishlist', Icon: Gift },
  { to: '/gallery', key: 'gallery', Icon: ImageIcon },
];

export function Layout() {
  const { t, i18n } = useTranslation();
  const nav = useNavigate();
  const { settings, couple, readOnly } = useCouple();
  const [menu, setMenu] = useState(false);
  const [admin, setAdmin] = useState(false);
  useEffect(() => { supabase.rpc('is_superadmin').then(({ data }) => setAdmin(!!data)); }, []);

  const links = (cls: string) =>
    NAV.map(({ to, key, Icon }) => (
      <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `tab ${cls} ${isActive ? 'active' : ''}`}>
        <Icon size={22} /><span>{t(`nav.${key}`)}</span>
      </NavLink>
    ));
  const go = (to: string) => { setMenu(false); nav(to); };
  const wa = settings.whatsapp_enabled && settings.partner_phone;

  return (
    <div className="app">
      <aside className="rail">
        <div className="brand">{t('app.name')}</div>
        {links('')}
        <Footer className="f-rail" />
      </aside>
      <div className="main">
        <header className="top">
          <button className="icon menu-btn" onClick={() => setMenu(true)} aria-label={t('menu.open')}><Menu size={22} /></button>
          <h1>{t('app.name')}</h1>
          <div className="spacer" />
          {wa && (
            <a className="icon" href={waLink(settings.partner_phone!)} target="_blank" rel="noopener noreferrer" aria-label={t('whatsapp.open')}>
              <MessageCircle size={22} />
            </a>
          )}
          <Bell />
        </header>
        {readOnly && couple?.purge_after && (
          <div className="banner">
            {t('relation.banner', { date: new Intl.DateTimeFormat(i18n.language, { dateStyle: 'long' }).format(new Date(couple.purge_after)) })}
          </div>
        )}
        <main className="content"><Outlet /></main>
        <Footer className="f-main" />
      </div>
      <nav className="tabs">{links('')}</nav>

      {menu && (
        <div className="scrim" onClick={() => setMenu(false)}>
          <aside className="drawer" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ padding: '4px 12px 12px' }}>{t('app.name')}</h2>
            <button className="link" onClick={() => go('/settings')}><Settings size={20} />{t('menu.settings')}</button>
            {admin && <button className="link" onClick={() => go('/admin')}><Shield size={20} />{t('menu.admin')}</button>}
            <button className="link" onClick={() => supabase.auth.signOut()}><LogOut size={20} />{t('menu.signOut')}</button>
            <div className="spacer" />
            <Footer className="f-drawer" />
          </aside>
        </div>
      )}
    </div>
  );
}
