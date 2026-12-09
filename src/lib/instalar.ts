import { useEffect, useState } from 'react';

// Botão "Instalar" dentro do app: o menu do Chrome no Android se confunde com os outros
// apps do mesmo endereço (enio-123.github.io), mas o prompt chamado pelo próprio app funciona.
type EventoInstalar = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

let evento: EventoInstalar | null = null;
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((f) => f());

export function iniciarInstalacao() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    evento = e as EventoInstalar;
    avisar();
  });
  window.addEventListener('appinstalled', () => {
    evento = null;
    avisar();
  });
}

export function estaInstalado(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function useInstalar() {
  const [, forcar] = useState(0);
  useEffect(() => {
    const f = () => forcar((x) => x + 1);
    ouvintes.add(f);
    return () => {
      ouvintes.delete(f);
    };
  }, []);
  const instalado = estaInstalado();
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  return {
    instalado,
    podeInstalar: Boolean(evento) && !instalado,
    mostrarDicaIos: ios && !instalado,
    instalar: async () => {
      if (!evento) return false;
      await evento.prompt();
      const r = await evento.userChoice;
      evento = null;
      avisar();
      return r.outcome === 'accepted';
    },
  };
}
