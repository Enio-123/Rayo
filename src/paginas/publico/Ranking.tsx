import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useBase } from '../../lib/base';
import { ranking } from '../../lib/pr';
import { useSessao } from '../../lib/sessao';
import { LinhaMembro } from '../../ui/blocos';
import { CaixaErro, Carregando, Vazio } from '../../ui/comum';
import { AbasRanking } from '../../ui/x1';

const LIMITE_PUBLICO = 10;

export function Ranking() {
  const { membros, lineups, config, carregando, erro, recarregar } = useBase();
  const { ativo } = useSessao();
  const [filtro, setFiltro] = useState<number | null>(null);

  const lista = useMemo(() => {
    const r = ranking(membros).filter((m) => filtro == null || m.lineup_id === filtro);
    return ativo ? r : r.slice(0, LIMITE_PUBLICO);
  }, [membros, filtro, ativo]);

  return (
    <div className="pagina">
      <div className="cabecalho">
        <div>
          <h1>Ranking PR Rayo</h1>
          <p>O ranking da org, calculado pelas cups que a Rayo joga. Jogo bom sobe, jogo ruim desce.</p>
        </div>
      </div>
      <AbasRanking />

      {erro && <CaixaErro mensagem={erro} tentar={() => void recarregar()} />}

      <div className="colunas">
        <section className="secao" aria-label="Ranking">
          <div className="chips" role="group" aria-label="Filtrar line-up">
            <button className="chip" aria-pressed={filtro == null} onClick={() => setFiltro(null)}>
              Toda a org
            </button>
            {lineups.map((l) => (
              <button key={l.id} className="chip" aria-pressed={filtro === l.id} onClick={() => setFiltro(l.id)}>
                {l.nome}
              </button>
            ))}
          </div>
          {carregando ? (
            <Carregando linhas={5} />
          ) : lista.length === 0 ? (
            <Vazio titulo="Ninguém no ranking ainda" texto="O PR Rayo começa a contar na primeira cup confirmada pela staff." />
          ) : (
            <div className="lista">
              {lista.map((m, i) => (
                <LinhaMembro key={m.id} membro={m} posicao={i + 1} mostrarLineup={filtro == null} />
              ))}
            </div>
          )}
          {!ativo && !carregando && (
            <p className="fraco pequeno">
              Aqui aparece o top {LIMITE_PUBLICO}. O ranking completo e o histórico ficam na área dos membros.{' '}
              <Link to="/entrar">Entrar</Link>
            </p>
          )}
        </section>

        {config && (
          <section className="secao" aria-labelledby="t-regras">
            <h2 id="t-regras">Como funciona</h2>
            <div className="cartao pilha">
              <p className="muted pequeno">
                Cada partida de cup dá pontos por colocação e por eliminação, pra cada jogador da equipe. A taxa da sua divisão é
                cobrada em toda partida. Os pontos só valem depois que a staff confere o print do placar final.
              </p>
              <table className="tabela">
                <thead>
                  <tr>
                    <th>Colocação</th>
                    <th className="direita">Pontos</th>
                  </tr>
                </thead>
                <tbody>
                  {config.colocacao.map((f) => (
                    <tr key={f.ate}>
                      <td>{f.ate === 1 ? 'Vitória' : `Top ${f.ate}`}</td>
                      <td className="direita numero">+{f.pontos}</td>
                    </tr>
                  ))}
                  {config.colocacao.length > 0 && (
                    <tr>
                      <td className="muted">Fora do top {config.colocacao[config.colocacao.length - 1].ate}</td>
                      <td className="direita numero muted">0</td>
                    </tr>
                  )}
                  <tr>
                    <td>Cada eliminação sua</td>
                    <td className="direita numero">+{Number(config.pontos_elim)}</td>
                  </tr>
                </tbody>
              </table>
              <p className="muted pequeno">
                Cup oficial vale {String(Number(config.peso_oficial)).replace('.', ',')} vez os pontos; cup da comunidade vale{' '}
                {String(Number(config.peso_comunidade)).replace('.', ',')}. A taxa não muda com o peso.
              </p>
              <table className="tabela">
                <thead>
                  <tr>
                    <th>Divisão</th>
                    <th>PR</th>
                    <th className="direita">Taxa</th>
                  </tr>
                </thead>
                <tbody>
                  {config.divisoes.map((d, i) => {
                    const prox = config.divisoes[i + 1];
                    return (
                      <tr key={d.nome}>
                        <td>{d.nome}</td>
                        <td className="numero">{prox ? `${d.min} a ${prox.min - 1}` : `${d.min} ou mais`}</td>
                        <td className="direita numero">{'−'}{d.taxa}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <p className="muted pequeno">
                Você só cai de divisão quando fica mais de {config.margem_queda} pontos abaixo do limite dela. O PR nunca fica abaixo de 0.
                Na temporada nova do Fortnite, todo mundo volta pra metade e o top 3 entra no hall da fama. Os x1 entre membros também
                mexem um pouco no PR (veja na aba X1).
              </p>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
