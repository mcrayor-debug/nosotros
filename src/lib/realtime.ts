import { useEffect, useRef } from 'react';
import { supabase } from './supabase';

/** Llama a `cb` cuando cambia la tabla (RLS decide qué eventos le llegan a cada usuario). */
export function useRealtime(table: string, cb: () => void, filter?: string) {
  const ref = useRef(cb);
  ref.current = cb;
  useEffect(() => {
    const ch = supabase
      .channel(`rt-${table}-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table, ...(filter ? { filter } : {}) }, () => ref.current())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [table, filter]);
}
