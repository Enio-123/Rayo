import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { Membro } from './tipos';

interface Sessao {
  sessao: Session | null;
  eu: Membro | null;
  carregando: boolean;
  ativo: boolean;
  staff: boolean;
  dono: boolean;
  recarregarEu: () => Promise<void>;
  sair: () => Promise<void>;
}

const Ctx = createContext<Sessao | null>(null);

export function ProvedorSessao({ children }: { children: ReactNode }) {
  const [sessao, setSessao] = useState<Session | null>(null);
  const [eu, setEu] = useState<Membro | null>(null);
  const [carregando, setCarregando] = useState(true);

  const carregarEu = useCallback(async (s: Session | null) => {
    if (!s) {
      setEu(null);
      return;
    }
    // O perfil é criado por gatilho no primeiro login; tenta de novo se ainda não apareceu.
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      const { data } = await supabase.from('membros').select('*').eq('id', s.user.id).maybeSingle();
      if (data) {
        setEu(data as Membro);
        return;
      }
      await new Promise((r) => setTimeout(r, 800));
    }
    setEu(null);
  }, []);

  useEffect(() => {
    let vivo = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!vivo) return;
      setSessao(data.session);
      await carregarEu(data.session);
      if (vivo) setCarregando(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((evento, s) => {
      if (!vivo) return;
      setSessao(s);
      if (evento === 'SIGNED_IN' || evento === 'SIGNED_OUT' || evento === 'USER_UPDATED') {
        // Fora do callback, como o supabase-js recomenda.
        setTimeout(() => {
          void carregarEu(s);
        }, 0);
      }
    });
    return () => {
      vivo = false;
      sub.subscription.unsubscribe();
    };
  }, [carregarEu]);

  const valor = useMemo<Sessao>(() => {
    const ativo = eu?.status === 'ativo';
    const staff = ativo && (eu?.cargo === 'staff' || eu?.cargo === 'dono');
    return {
      sessao,
      eu,
      carregando,
      ativo,
      staff,
      dono: ativo && eu?.cargo === 'dono',
      recarregarEu: () => carregarEu(sessao),
      sair: async () => {
        await supabase.auth.signOut();
        setEu(null);
      },
    };
  }, [sessao, eu, carregando, carregarEu]);

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export function useSessao(): Sessao {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSessao fora do ProvedorSessao');
  return v;
}

export async function entrarComDiscord(): Promise<string | null> {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'discord',
    options: { redirectTo: `${window.location.origin}${import.meta.env.BASE_URL}` },
  });
  return error ? error.message : null;
}
