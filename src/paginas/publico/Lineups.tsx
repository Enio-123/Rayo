import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useBase } from '../../lib/base';
import { CARGOS, FORMATOS, FUNCOES } from '../../lib/rotulos';
import { nomeDe } from '../../lib/pr';
import type { Membro } from '../../lib/tipos';
import { NomeDivisao } from '../../ui/blocos';
import { Avatar, CaixaErro, Carregando, Vazio } from '../../ui/comum';

const ordemCargo: Record<Membro['cargo'], number> = { dono: 0, staff: 1, capitao: 2, coach: 3, jogador: 4 };

export function Lineups() {
  const { lineups, membros, carregando, erro, recarregar } = useBase();
  const [params, setParams] = useSearchParams();
  const filtro = params.get('l');

  const ativos = useMemo(() => membros.filter((m) => m.status === 'ativo'), [membros]);
  const grupos = useMemo(() => {
    const lista = lineups.map((l) => ({ id: String(l.id), nome: l.nome, formato: l.formato, membros: ativos.filter((m) => m.lineup_id === l.id) }));
    const sem = ativos.filter((m) => !m.lineup_id || !lineups.some((l) => l.id === m.lineup_id));
    if (sem.length) lista.push({ id: 'sem', nome: 'Staff e sem line-up', formato: null, membros: sem });
    return lista.map((g) => ({
      ...g,
      membros: [...g.membros].sort((a, b) => ordemCargo[a.cargo] - ordemCargo[b.cargo] || b.pr - a.pr || nomeDe(a).localeCompare(nomeDe(b))),
    }));
  }, [lineups, ativos]);

  const visiveis = filtro ? grupos.filter((g) => g.id === filtro) : grupos;

  return (
    <div className="pagina">
      <div className="cabecalho">
        <div>
          <h1>Line-ups</h1>
          <p>Da mais forte pra base. Cada membro com a função e a divisão no PR Rayo.</p>
        </div>
      </div>

      {erro && <CaixaErro mensagem={erro} tentar={() => void recarregar()} />}

      <div className="chips" role="group" aria-label="Filtrar line-up">
        <button className="chip" aria-pressed={!filtro} onClick={() => setParams({})}>
          Todas
        </button>
        {grupos.map((g) => (
          <button key={g.id} className="chip" aria-pressed={filtro === g.id} onClick={() => setParams({ l: g.id })}>
            {g.nome}
          </button>
        ))}
      </div>

      {carregando ? (
        <Carregando linhas={4} />
      ) : visiveis.length === 0 ? (
        <Vazio titulo="Nenhuma line-up" />
      ) : (
        visiveis.map((g) => (
          <section key={g.id} className="secao" aria-label={g.nome}>
            <div className="secao-titulo">
              <h2>{g.nome}</h2>
              <span className="fraco pequeno">
                {g.formato ? `${FORMATOS[g.formato]} · ` : ''}
                {g.membros.length === 1 ? '1 membro' : `${g.membros.length} membros`}
              </span>
            </div>
            {g.membros.length === 0 ? (
              <Vazio titulo="Sem membros ainda" texto="A staff coloca os membros nas line-ups pelo painel." />
            ) : (
              <div className="lista">
                {g.membros.map((m) => (
                  <div key={m.id} className="linha">
                    <Avatar url={m.avatar_url} nome={nomeDe(m)} />
                    <div className="linha-corpo">
                      <div className="linha-titulo">{nomeDe(m)}</div>
                      <div className="linha-sub">
                        {m.funcao ? FUNCOES[m.funcao] : 'Função não definida'} · <NomeDivisao indice={m.divisao} />
                      </div>
                    </div>
                    <div className="linha-fim">
                      {m.cargo !== 'jogador' && <span className="selo">{CARGOS[m.cargo]}</span>}
                      <span className="numero" style={{ fontSize: 18 }}>{m.pr}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        ))
      )}
    </div>
  );
}
