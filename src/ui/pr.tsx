import { Download } from 'lucide-react';
import { useBase } from '../lib/base';
import { useInstalar } from '../lib/instalar';
import { progressoDivisao } from '../lib/pr';
import type { Membro, Movimento } from '../lib/tipos';
import { Barra } from './comum';

export function CartaoPr({ membro }: { membro: Membro }) {
  const { config } = useBase();
  const divisoes = config?.divisoes ?? [];
  const p = progressoDivisao(membro.pr, membro.divisao, divisoes);
  return (
    <div className="cartao cartao-destaque pr-cartao">
      <div className="fila entre">
        <div className="rotulo">Seu PR Rayo</div>
        {p.atual && <span className="selo selo-vermelho">{p.atual.nome}</span>}
      </div>
      <div className="pr-numero">{membro.pr}</div>
      {p.proxima ? (
        <div className="pilha-p">
          <Barra porcentagem={p.porcentagem} rotulo={`Progresso até ${p.proxima.nome}`} />
          <span className="muted pequeno">
            Faltam {p.faltam} pra {p.proxima.nome}. Taxa por partida hoje: {p.atual?.taxa ?? 0}.
          </span>
        </div>
      ) : (
        <span className="muted pequeno">Divisão mais alta. Taxa por partida: {p.atual?.taxa ?? 0}.</span>
      )}
    </div>
  );
}

/** Linha do PR ao longo do tempo (movimentos do mais antigo pro mais novo). */
export function GraficoPr({ movimentos }: { movimentos: Movimento[] }) {
  const ord = [...movimentos].sort((a, b) => a.id - b.id);
  if (ord.length === 0) return null;
  const serie = [Math.max(0, ord[0].pr_depois - ord[0].delta), ...ord.map((m) => m.pr_depois)];
  const max = Math.max(...serie, 1);
  const min = Math.min(...serie);
  const L = 300;
  const A = 100;
  const x = (i: number) => (i / (serie.length - 1)) * L;
  const y = (v: number) => A - 8 - ((v - min) / Math.max(max - min, 1)) * (A - 16);
  const d = serie.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  return (
    <figure style={{ margin: 0 }}>
      <svg className="grafico" viewBox={`0 0 ${L} ${A}`} preserveAspectRatio="none" role="img" aria-label={`PR de ${serie[0]} até ${serie[serie.length - 1]}`}>
        <line x1="0" x2={L} y1={y(min)} y2={y(min)} stroke="#26262d" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <path d={d} fill="none" stroke="#e3161d" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      </svg>
      <figcaption className="fila entre fraco pequeno">
        <span>mín. {min}</span>
        <span>máx. {max}</span>
      </figcaption>
    </figure>
  );
}

export function CartaoInstalar() {
  const { podeInstalar, mostrarDicaIos, instalar, instalado } = useInstalar();
  if (instalado || (!podeInstalar && !mostrarDicaIos)) return null;
  return (
    <div className="cartao fila entre">
      <div style={{ flex: 1, minWidth: 200 }}>
        <h3>Rayo no celular</h3>
        <p className="muted pequeno" style={{ marginTop: 4 }}>
          {podeInstalar
            ? 'Instale o app pra abrir a agenda e o dia de cup direto da tela inicial.'
            : 'No iPhone: toque em Compartilhar e depois em Adicionar à Tela de Início.'}
        </p>
      </div>
      {podeInstalar && (
        <button className="btn btn-secundario" onClick={() => void instalar()}>
          <Download size={18} /> Instalar
        </button>
      )}
    </div>
  );
}
