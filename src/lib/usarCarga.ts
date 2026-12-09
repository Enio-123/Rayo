import { useCallback, useEffect, useRef, useState } from 'react';
import { mensagemErro } from './erros';

/** Carrega dados assíncronos com estados de carregando/erro e recarga manual. */
export function useCarga<T>(carregar: () => Promise<T>, deps: unknown[]) {
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const seq = useRef(0);

  const rodar = useCallback(async (silencioso = false) => {
    const minha = ++seq.current;
    if (!silencioso) setCarregando(true);
    try {
      const d = await carregar();
      if (minha === seq.current) {
        setDados(d);
        setErro(null);
      }
    } catch (e) {
      if (minha === seq.current) setErro(mensagemErro(e));
    } finally {
      if (minha === seq.current) setCarregando(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    void rodar();
  }, [rodar]);

  return { dados, erro, carregando, recarregar: rodar, setDados };
}

/** Recarrega em silêncio a cada `ms` enquanto a aba estiver visível, e ao voltar pra ela. */
export function useAtualizacaoPeriodica(fn: () => void, ms: number, ativo = true) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (!ativo) return;
    const tick = () => {
      if (document.visibilityState === 'visible') ref.current();
    };
    const id = window.setInterval(tick, ms);
    const aoVoltar = () => {
      if (document.visibilityState === 'visible') ref.current();
    };
    document.addEventListener('visibilitychange', aoVoltar);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', aoVoltar);
    };
  }, [ms, ativo]);
}
