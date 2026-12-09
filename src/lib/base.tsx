import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { carregarBase, type Base } from './api';
import { mensagemErro } from './erros';
import { useSessao } from './sessao';
import type { Lineup, Membro } from './tipos';

interface BaseCtx extends Base {
  carregando: boolean;
  erro: string | null;
  recarregar: () => Promise<void>;
  membroPorId: Map<string, Membro>;
  lineupPorId: Map<number, Lineup>;
}

const Ctx = createContext<BaseCtx | null>(null);

export function ProvedorBase({ children }: { children: ReactNode }) {
  const { sessao, eu } = useSessao();
  const [base, setBase] = useState<Base>({ lineups: [], membros: [], config: null });
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const recarregar = useCallback(async () => {
    try {
      setBase(await carregarBase());
      setErro(null);
    } catch (e) {
      setErro(mensagemErro(e));
    } finally {
      setCarregando(false);
    }
  }, []);

  // Quem vê o quê muda com o login e com a liberação do acesso.
  useEffect(() => {
    void recarregar();
  }, [recarregar, sessao?.user.id, eu?.status, eu?.cargo]);

  const valor = useMemo<BaseCtx>(
    () => ({
      ...base,
      carregando,
      erro,
      recarregar,
      membroPorId: new Map(base.membros.map((m) => [m.id, m])),
      lineupPorId: new Map(base.lineups.map((l) => [l.id, l])),
    }),
    [base, carregando, erro, recarregar],
  );

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export function useBase(): BaseCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error('useBase fora do ProvedorBase');
  return v;
}
