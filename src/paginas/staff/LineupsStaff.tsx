import { useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { apagarLineup, atualizarLineup, criarLineup } from '../../lib/api';
import { useBase } from '../../lib/base';
import { mensagemErro } from '../../lib/erros';
import { FORMATOS } from '../../lib/rotulos';
import type { Formato, Lineup } from '../../lib/tipos';
import { useToast } from '../../ui/toast';

export function LineupsStaff() {
  const { lineups, membros, recarregar } = useBase();
  const { avisar } = useToast();
  const [nome, setNome] = useState('');
  const [formato, setFormato] = useState('');
  const [erro, setErro] = useState<string | null>(null);

  const fazer = async (fn: () => Promise<void>, ok: string) => {
    try {
      await fn();
      avisar(ok);
      await recarregar();
    } catch (err) {
      avisar(mensagemErro(err), true);
    }
  };

  const mover = (i: number, dir: -1 | 1) => {
    const a = lineups[i];
    const b = lineups[i + dir];
    if (!a || !b) return;
    // Renumera tudo na ordem nova (1, 2, 3...) pra não depender de valores repetidos.
    const nova = [...lineups];
    nova[i] = b;
    nova[i + dir] = a;
    void fazer(async () => {
      for (const [k, l] of nova.entries()) {
        if (l.ordem !== k + 1) await atualizarLineup(l.id, { ordem: k + 1 });
      }
    }, 'Ordem atualizada.');
  };

  const criar = async (e: FormEvent) => {
    e.preventDefault();
    if (nome.trim().length < 2) return setErro('Nome de 2 a 40 letras.');
    setErro(null);
    await fazer(() => criarLineup(nome.trim(), lineups.length + 1, formato || null), 'Line-up criada.');
    setNome('');
  };

  return (
    <>
      <section className="secao" aria-label="Line-ups">
        <p className="muted pequeno">Da mais forte pra base. A ordem vale pro site público e pras listas.</p>
        <div className="lista">
          {lineups.map((l, i) => (
            <LinhaLineup
              key={l.id}
              lineup={l}
              qtd={membros.filter((m) => m.lineup_id === l.id && m.status === 'ativo').length}
              primeira={i === 0}
              ultima={i === lineups.length - 1}
              aoMover={(d) => mover(i, d)}
              aoSalvar={(dados, ok) => fazer(() => atualizarLineup(l.id, dados), ok)}
              aoApagar={() => fazer(() => apagarLineup(l.id), 'Line-up apagada.')}
            />
          ))}
        </div>
      </section>
      <form className="cartao form" onSubmit={(e) => void criar(e)}>
        <h2>Nova line-up</h2>
        <div className="campos-2">
          <label className="campo">
            <span>Nome</span>
            <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={40} placeholder="Ex.: Rayo Academy B" />
          </label>
          <label className="campo">
            <span>Formato</span>
            <select value={formato} onChange={(e) => setFormato(e.target.value)}>
              <option value="">Não definido</option>
              {Object.entries(FORMATOS).map(([v, t]) => (
                <option key={v} value={v}>
                  {t}
                </option>
              ))}
            </select>
          </label>
        </div>
        {erro && <p className="msg-erro" role="alert">{erro}</p>}
        <button className="btn btn-primario" type="submit">
          Criar line-up
        </button>
      </form>
    </>
  );
}

function LinhaLineup({
  lineup, qtd, primeira, ultima, aoMover, aoSalvar, aoApagar,
}: {
  lineup: Lineup;
  qtd: number;
  primeira: boolean;
  ultima: boolean;
  aoMover: (d: -1 | 1) => void;
  aoSalvar: (dados: Partial<Lineup>, ok: string) => Promise<void>;
  aoApagar: () => Promise<void>;
}) {
  const [nome, setNome] = useState(lineup.nome);
  const mudouNome = nome.trim() !== lineup.nome;
  return (
    <div className="linha" style={{ flexWrap: 'wrap' }}>
      <div className="fila" style={{ gap: 2 }}>
        <button className="btn btn-fantasma btn-icone" disabled={primeira} onClick={() => aoMover(-1)} aria-label={`Subir ${lineup.nome}`}>
          <ArrowUp size={18} />
        </button>
        <button className="btn btn-fantasma btn-icone" disabled={ultima} onClick={() => aoMover(1)} aria-label={`Descer ${lineup.nome}`}>
          <ArrowDown size={18} />
        </button>
      </div>
      <input className="entrada" style={{ flex: 1, minWidth: 160 }} value={nome} onChange={(e) => setNome(e.target.value)} maxLength={40} aria-label="Nome da line-up" />
      <select
        className="entrada"
        style={{ width: 120 }}
        value={lineup.formato ?? ''}
        onChange={(e) => void aoSalvar({ formato: (e.target.value || null) as Formato | null }, 'Formato salvo.')}
        aria-label="Formato"
      >
        <option value="">Formato</option>
        {Object.entries(FORMATOS).map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
      {mudouNome && (
        <button className="btn btn-primario btn-pequeno" onClick={() => void aoSalvar({ nome: nome.trim() }, 'Nome salvo.')}>
          Salvar
        </button>
      )}
      <span className="fraco pequeno">{qtd} ativos</span>
      <button
        className="btn btn-fantasma btn-icone"
        disabled={qtd > 0}
        title={qtd > 0 ? 'Tire os membros dessa line-up antes de apagar' : undefined}
        onClick={() => window.confirm(`Apagar ${lineup.nome}? Os treinos e avisos só dela também saem.`) && void aoApagar()}
        aria-label={`Apagar ${lineup.nome}`}
      >
        <Trash2 size={18} />
      </button>
    </div>
  );
}
