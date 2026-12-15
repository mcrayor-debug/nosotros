import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from 'react';
import i18n from '../i18n';
import { supabase } from './supabase';
import { useAuth } from './auth';
import { applyTheme, Theme } from './theme';

export type Couple = {
  id: string; name: string | null; since: string | null; status: 'active' | 'archived';
  archived_at: string | null; purge_after: string | null; end_flow_enabled: boolean; storage_cap_bytes: number;
};
export type Settings = { locale: string; theme: Theme; partner_phone: string | null; whatsapp_enabled: boolean };
type Partner = { id: string; display_name: string } | null;

type Ctx = {
  loading: boolean; me: string; couple: Couple | null; partner: Partner; myName: string; settings: Settings;
  readOnly: boolean; reload: () => Promise<void>; saveSettings: (p: Partial<Settings>) => Promise<void>;
};

const defaults: Settings = { locale: 'es', theme: 'system', partner_phone: null, whatsapp_enabled: false };
const C = createContext<Ctx>(null as any);
export const useCouple = () => useContext(C);

export function CoupleProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const me = session!.user.id;
  const [loading, setLoading] = useState(true);
  const [couple, setCouple] = useState<Couple | null>(null);
  const [partner, setPartner] = useState<Partner>(null);
  const [myName, setMyName] = useState('');
  const [settings, setSettings] = useState<Settings>(defaults);

  const reload = useCallback(async () => {
    const { data: m } = await supabase.from('couple_members').select('couple_id').eq('user_id', me).maybeSingle();
    let c: Couple | null = null;
    let p: Partner = null;
    if (m) {
      const { data } = await supabase.from('couples').select('*').eq('id', m.couple_id).maybeSingle();
      c = data as Couple;
      const { data: others } = await supabase.from('couple_members').select('user_id').eq('couple_id', m.couple_id).neq('user_id', me);
      if (others?.[0]) {
        const { data: prof } = await supabase.from('profiles').select('id, display_name').eq('id', others[0].user_id).maybeSingle();
        p = prof as Partner;
      }
    }
    const { data: mine } = await supabase.from('profiles').select('display_name').eq('id', me).maybeSingle();
    const { data: s } = await supabase.from('user_settings').select('*').eq('user_id', me).maybeSingle();
    setCouple(c); setPartner(p); setMyName(mine?.display_name ?? '');
    setSettings({ ...defaults, ...(s ?? {}) });
    setLoading(false);
  }, [me]);

  useEffect(() => { reload(); }, [reload]);
  useEffect(() => { applyTheme(settings.theme); i18n.changeLanguage(settings.locale || 'es'); }, [settings.theme, settings.locale]);

  const saveSettings = async (patch: Partial<Settings>) => {
    const { error } = await supabase.from('user_settings').update(patch).eq('user_id', me);
    if (error) throw error;
    setSettings((s) => ({ ...s, ...patch }));
  };

  return (
    <C.Provider value={{ loading, me, couple, partner, myName, settings, readOnly: couple?.status === 'archived', reload, saveSettings }}>
      {children}
    </C.Provider>
  );
}
