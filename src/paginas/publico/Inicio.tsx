import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import logo from '../../assets/logo-512.webp';
import { listarConquistas, listarEventos } from '../../lib/api';
import { useBase } from '../../lib/base';
import { fmtDataCurta } from '../../lib/datas';
import { ranking } from '../../lib/pr';
import { entrarComDiscord, useSessao } from '../../lib/sessao';
import { useCarga } from '../../lib/usarCarga';
import { LinhaEvento, LinhaMembro } from '../../ui/blocos';
import { CaixaErro, Carregando, Vazio } from '../../ui/comum';
import { FORMATOS } from '../../lib/rotulos';

export function Inicio() {
  const { lineups, membros, carregando, erro, recarregar } = useBase();
  const { sessao } = useSessao();
  const desde = useMemo(() => new Date(Date.now() - 3 * 3_600_000).toISOString(), []);
  const cups = useCarga(() => listarEventos({ desde, soCups: true, publico: true, limite: 4 }), [desde]);
  const conquistas = useCarga(() => listarConquistas(), []);

  const ativos = membros.filter((m) => m.status === 'ativo');
  const top = ranking(membros).slice(0, 5);

  return (
    <div className="pagina">
      <section className="hero">
        <img src={logo} alt="Logo da Rayo" width={176} height={176} />
        <div>
          <h1>RAYO</h1>
          <p>Org competitiva de Fortnite. Treinos, cups e o PR Rayo, o ranking da casa.</p>
          {!carregando && (
            <div className="numeros">
              <div>
                <strong>{ativos.length}</strong>
                <span>membros</span>
              </div>
              <div>
                <strong>{lineups.length}</strong>
                <span>line-ups</span>
              </div>
            </div>
          )}
          <div className="fila" style={{ marginTop: 20 }}>
            {!sessao && (
              <button className="btn btn-discord" onClick={() => void entrarComDiscord()}>
                Entrar com Discord
              </button>
            )}
            <Link className="btn btn-secundario" to="/lineups">
              Ver line-ups
            </Link>
          </div>
        </div>
      </section>

      {erro && <CaixaErro mensagem={erro} tentar={() => void recarregar()} />}

      <div className="colunas">
        <div className="pagina">
          <section className="secao" aria-labelledby="t-cups">
            <div className="secao-titulo">
              <h2 id="t-cups">Próximas cups</h2>
            </div>
            {cups.carregando ? (
              <Carregando linhas={2} />
            ) : cups.erro ? (
              <CaixaErro mensagem={cups.erro} tentar={() => void cups.recarregar()} />
            ) : cups.dados && cups.dados.length > 0 ? (
              <div className="lista">
                {cups.dados.map((e) => (
                  <LinhaEvento key={e.id} evento={e} />
                ))}
              </div>
            ) : (
              <Vazio titulo="Nenhuma cup marcada" texto="Quando a staff marcar a próxima cup, ela aparece aqui." />
            )}
          </section>

          <section className="secao" aria-labelledby="t-lineups">
            <div className="secao-titulo">
              <h2 id="t-lineups">Line-ups</h2>
              <Link to="/lineups">Ver membros</Link>
            </div>
            {carregando ? (
              <Carregando linhas={2} />
            ) : (
              <div className="lista">
                {lineups.map((l) => {
                  const qtd = ativos.filter((m) => m.lineup_id === l.id).length;
                  return (
                    <Link key={l.id} to={`/lineups?l=${l.id}`} className="linha">
                      <div className="linha-corpo">
                        <div className="linha-titulo">{l.nome}</div>
                        <div className="linha-sub">
                          {qtd === 1 ? '1 membro' : `${qtd} membros`}
                          {l.formato ? ` · ${FORMATOS[l.formato]}` : ''}
                        </div>
                      </div>
                      <ChevronRight size={18} className="fraco" aria-hidden="true" />
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        <div className="pagina">
          <section className="secao" aria-labelledby="t-top">
            <div className="secao-titulo">
              <h2 id="t-top">Top PR Rayo</h2>
              <Link to="/ranking">Ver ranking</Link>
            </div>
            {carregando ? (
              <Carregando linhas={3} />
            ) : top.length > 0 ? (
              <div className="lista">
                {top.map((m, i) => (
                  <LinhaMembro key={m.id} membro={m} posicao={i + 1} />
                ))}
              </div>
            ) : (
              <Vazio titulo="Ranking vazio" texto="O PR Rayo começa a contar na primeira cup confirmada pela staff." />
            )}
          </section>

          <section className="secao" aria-labelledby="t-conq">
            <div className="secao-titulo">
              <h2 id="t-conq">Conquistas</h2>
              <Link to="/conquistas">Ver todas</Link>
            </div>
            {conquistas.carregando ? (
              <Carregando linhas={2} />
            ) : conquistas.dados && conquistas.dados.length > 0 ? (
              <div className="lista">
                {conquistas.dados.slice(0, 3).map((c) => (
                  <div key={c.id} className="linha">
                    <div className="linha-corpo">
                      <div className="linha-titulo">{c.titulo}</div>
                      <div className="linha-sub">
                        {fmtDataCurta(c.data)}
                        {c.premiacao ? ` · ${c.premiacao}` : ''}
                      </div>
                    </div>
                    {c.resultado && <span className="selo selo-claro">{c.resultado}</span>}
                  </div>
                ))}
              </div>
            ) : (
              <Vazio titulo="Nenhuma conquista ainda" texto="Os resultados que a staff registrar aparecem aqui." />
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
