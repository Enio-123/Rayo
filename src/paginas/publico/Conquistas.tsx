import { ExternalLink } from 'lucide-react';
import { listarCampeoesX1, listarConquistas, listarEventosPorIds, listarHall, listarResultadosPublicos, listarTemporadas } from '../../lib/api';
import { useBase } from '../../lib/base';
import { fmtDataCurta } from '../../lib/datas';
import { nomeDe } from '../../lib/pr';
import { useCarga } from '../../lib/usarCarga';
import { SeloTipo } from '../../ui/blocos';
import { CaixaErro, Carregando, Vazio } from '../../ui/comum';

export function Conquistas() {
  const { lineupPorId, membroPorId } = useBase();
  const conquistas = useCarga(() => listarConquistas(), []);
  const hall = useCarga(async () => {
    const [h, t, c] = await Promise.all([listarHall(), listarTemporadas(), listarCampeoesX1(true)]);
    return t
      .filter((x) => x.fim)
      .map((x) => ({ temporada: x, top: h.filter((y) => y.temporada_id === x.id), x1: c.find((y) => y.temporada_id === x.id) ?? null }))
      .filter((x) => x.top.length > 0 || x.x1);
  }, []);
  const resultados = useCarga(async () => {
    const equipes = await listarResultadosPublicos(12);
    const eventos = await listarEventosPorIds([...new Set(equipes.map((e) => e.evento_id))], true);
    return equipes.map((e) => ({ equipe: e, evento: eventos.find((x) => x.id === e.evento_id) }));
  }, []);

  return (
    <div className="pagina">
      <div className="cabecalho">
        <div>
          <h1>Conquistas</h1>
          <p>Resultados da Rayo, hall da fama do PR Rayo e do x1, e as cups confirmadas pela staff.</p>
        </div>
      </div>

      <div className="colunas">
        <div className="pagina">
          <section className="secao" aria-labelledby="t-c">
            <h2 id="t-c">Resultados da org</h2>
            {conquistas.carregando ? (
              <Carregando linhas={3} />
            ) : conquistas.erro ? (
              <CaixaErro mensagem={conquistas.erro} tentar={() => void conquistas.recarregar()} />
            ) : conquistas.dados && conquistas.dados.length > 0 ? (
              <div className="lista">
                {conquistas.dados.map((c) => (
                  <div key={c.id} className="linha">
                    <div className="linha-corpo">
                      <div className="linha-titulo">{c.titulo}</div>
                      <div className="linha-sub">
                        {fmtDataCurta(c.data)}
                        {c.lineup_id ? ` · ${lineupPorId.get(c.lineup_id)?.nome ?? ''}` : ''}
                        {c.premiacao ? ` · ${c.premiacao}` : ''}
                      </div>
                    </div>
                    <div className="linha-fim">
                      {c.resultado && <span className="selo selo-claro">{c.resultado}</span>}
                      {c.link && (
                        <a className="btn btn-fantasma btn-icone" href={c.link} target="_blank" rel="noreferrer" aria-label={`Abrir ${c.titulo}`}>
                          <ExternalLink size={18} />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <Vazio titulo="Nenhuma conquista registrada" texto="A staff registra os resultados da org pelo painel." />
            )}
          </section>

          <section className="secao" aria-labelledby="t-r">
            <h2 id="t-r">Cups confirmadas</h2>
            {resultados.carregando ? (
              <Carregando linhas={3} />
            ) : resultados.erro ? (
              <CaixaErro mensagem={resultados.erro} tentar={() => void resultados.recarregar()} />
            ) : resultados.dados && resultados.dados.length > 0 ? (
              <div className="lista">
                {resultados.dados.map(({ equipe, evento }) => {
                  const total = equipe.quedas.reduce((s, q) => s + (q.pontos_cup ?? 0), 0);
                  const melhor = equipe.quedas.length ? Math.min(...equipe.quedas.map((q) => q.colocacao)) : null;
                  const nomes = equipe.membros.map((id) => nomeDe(membroPorId.get(id))).join(', ');
                  return (
                    <div key={equipe.id} className="linha">
                      <div className="linha-corpo">
                        <div className="linha-titulo">{evento?.titulo ?? 'Cup'}</div>
                        <div className="linha-sub">
                          {evento ? fmtDataCurta(evento.inicio) : ''} · {equipe.nome}: {nomes}
                        </div>
                        <div className="linha-sub">
                          {total} pontos em {equipe.quedas.length} {equipe.quedas.length === 1 ? 'queda' : 'quedas'}
                          {melhor ? ` · melhor colocação ${melhor}º` : ''}
                          {equipe.premiacao ? ` · ${equipe.premiacao}` : ''}
                        </div>
                      </div>
                      {evento && <SeloTipo tipo={evento.tipo} />}
                    </div>
                  );
                })}
              </div>
            ) : (
              <Vazio titulo="Nenhuma cup confirmada ainda" texto="Quando a staff confirmar o resultado de uma cup, ele aparece aqui." />
            )}
          </section>
        </div>

        <section className="secao" aria-labelledby="t-h">
          <h2 id="t-h">Hall da fama</h2>
          {hall.carregando ? (
            <Carregando linhas={2} />
          ) : hall.dados && hall.dados.length > 0 ? (
            hall.dados.map(({ temporada, top, x1 }) => (
              <div key={temporada.id} className="cartao pilha">
                <div className="rotulo">{temporada.nome}</div>
                {top.map((h) => (
                  <div key={h.id} className="fila entre">
                    <span>
                      <span className="numero" style={{ marginRight: 10 }}>{h.posicao}º</span>
                      {h.nick}
                    </span>
                    <span className="numero">{h.pr} PR</span>
                  </div>
                ))}
                {x1 && top.length > 0 && <div className="divisor" />}
                {x1 && (
                  <div className="fila entre">
                    <span>{x1.nick}</span>
                    <span className="selo selo-vermelho">Campeão x1</span>
                  </div>
                )}
              </div>
            ))
          ) : (
            <Vazio titulo="Hall da fama vazio" texto="No fim de cada temporada, o top 3 do PR Rayo e o campeão do x1 entram aqui." />
          )}
        </section>
      </div>
    </div>
  );
}
