import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';

interface ToastCtx {
  avisar: (texto: string, erro?: boolean) => void;
}

const Ctx = createContext<ToastCtx>({ avisar: () => {} });

export function ProvedorToast({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ texto: string; erro: boolean } | null>(null);
  const timer = useRef<number>(0);
  const avisar = useCallback((texto: string, erro = false) => {
    window.clearTimeout(timer.current);
    setToast({ texto, erro });
    timer.current = window.setTimeout(() => setToast(null), erro ? 5000 : 2800);
  }, []);
  return (
    <Ctx.Provider value={{ avisar }}>
      {children}
      <div aria-live="polite" role="status">
        {toast && <div className={`toast${toast.erro ? ' erro' : ''}`}>{toast.texto}</div>}
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
