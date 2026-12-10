import { useEffect, useRef, type ReactNode } from 'react';
import { Minus, Plus, X } from 'lucide-react';

export function Vazio({ titulo, texto, acao }: { titulo: string; texto?: ReactNode; acao?: ReactNode }) {
  return (
    <div className="vazio">
      <h3>{titulo}</h3>
      {texto && <p>{texto}</p>}
      {acao}
    </div>
  );
}

export function Carregando({ linhas = 3 }: { linhas?: number }) {
  return (
    <div className="carregando" aria-busy="true" aria-label="Carregando">
      {Array.from({ length: linhas }, (_, i) => (
        <div key={i} className="esqueleto" />
      ))}
    </div>
  );
}

export function CaixaErro({ mensagem, tentar }: { mensagem: string; tentar?: () => void }) {
  return (
    <div className="caixa-erro" role="alert">
      <span>{mensagem}</span>
      {tentar && (
        <button className="btn btn-secundario btn-pequeno" onClick={tentar}>
          Tentar de novo
        </button>
      )}
    </div>
  );
}

export function Avatar({ url, nome, tamanho = 40 }: { url?: string | null; nome: string; tamanho?: number }) {
  const iniciais = nome.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 2).toUpperCase() || '?';
  return (
    <span className="avatar" style={{ width: tamanho, height: tamanho, fontSize: Math.round(tamanho * 0.38) }} aria-hidden="true">
      {url ? <img src={url} alt="" loading="lazy" referrerPolicy="no-referrer" /> : iniciais}
    </span>
  );
}

export function Folha({
  aberta,
  titulo,
  aoFechar,
  children,
}: {
  aberta: boolean;
  titulo: string;
  aoFechar: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (aberta && !d.open) d.showModal();
    if (!aberta && d.open) d.close();
  }, [aberta]);
  return (
    <dialog
      ref={ref}
      className="folha"
      aria-label={titulo}
      onClose={aoFechar}
      onClick={(e) => {
        if (e.target === ref.current) aoFechar();
      }}
    >
      {aberta && (
        <>
          <div className="folha-topo">
            <h2>{titulo}</h2>
            <button className="btn btn-fantasma btn-icone" onClick={aoFechar} aria-label="Fechar">
              <X size={20} />
            </button>
          </div>
          <div className="folha-corpo">{children}</div>
        </>
      )}
    </dialog>
  );
}

export function Contador({
  valor,
  aoMudar,
  min = 0,
  max = 99,
  rotulo,
}: {
  valor: number;
  aoMudar: (v: number) => void;
  min?: number;
  max?: number;
  rotulo: string;
}) {
  return (
    <div className="contador" role="group" aria-label={rotulo}>
      <button type="button" onClick={() => aoMudar(Math.max(min, valor - 1))} disabled={valor <= min} aria-label={`Menos uma: ${rotulo}`}>
        <Minus size={18} />
      </button>
      <output aria-live="polite">{valor}</output>
      <button type="button" onClick={() => aoMudar(Math.min(max, valor + 1))} disabled={valor >= max} aria-label={`Mais uma: ${rotulo}`}>
        <Plus size={18} />
      </button>
    </div>
  );
}

export function Segmento<T extends string>({
  opcoes,
  valor,
  aoMudar,
  rotulo,
  largo,
  vermelho,
  grade,
  classe,
}: {
  opcoes: { valor: T; texto: string }[];
  valor: T | null;
  aoMudar: (v: T) => void;
  rotulo: string;
  largo?: boolean;
  vermelho?: boolean;
  /** No celular, quebra em 3 colunas em vez de esconder opções na rolagem. */
  grade?: boolean;
  /** Classe extra (ex.: segmento-modos, 2 colunas no celular e 4 no computador). */
  classe?: string;
}) {
  return (
    <div className={`segmento${largo ? ' segmento-largo' : ''}${vermelho ? ' vermelho' : ''}${grade ? ' segmento-grade' : ''}${classe ? ` ${classe}` : ''}`} role="group" aria-label={rotulo}>
      {opcoes.map((o) => (
        <button key={o.valor} type="button" aria-pressed={valor === o.valor} onClick={() => aoMudar(o.valor)}>
          {o.texto}
        </button>
      ))}
    </div>
  );
}

export function Barra({ porcentagem, rotulo }: { porcentagem: number; rotulo: string }) {
  return (
    <div className="barra" role="progressbar" aria-label={rotulo} aria-valuenow={porcentagem} aria-valuemin={0} aria-valuemax={100}>
      <div style={{ width: `${Math.max(0, Math.min(100, porcentagem))}%` }} />
    </div>
  );
}
