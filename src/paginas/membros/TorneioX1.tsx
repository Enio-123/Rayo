import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft, X } from 'lucide-react';
import {
  apagarTorneio, buscarTorneio, carregarX1Config, desfazerChave, gerarChave, inscricaoTorneio, listarElos, resultadoTorneio,
} from '../../lib/api';
import { useBase } from '../../lib/base';
import { mensagemErro } from '../../lib/erros';
import { nomeDe } from '../../lib/pr';
import { useSessao } from '../../lib/sessao';
import type { Membro, X1Partida, X1Torneio, X1TorneioJogo } from '../../lib/tipos';
import { useAtualizacaoPeriodica, useCarga } from '../../lib/usarCarga';
import { eloDe, MODOS_X1, nomeRodada } from '../../lib/x1';
import { Avatar, CaixaErro, Carregando, Folha, Vazio } from '../../ui/comum';
import { useToast } from '../../ui/toast';
import { FormResultadoX1, quandoCurto, SeloTorneio } from '../../ui/x1';

export function TorneioX1() {
  const { id } = useParams();
  const { eu, staff } = useSessao();
  const { membros, membroPorId } = useBase();
  const { avisar } = useToast();
  const navegar = useNavigate();
  const dados = useCarga(async () => {
    const [completo, cfg, elos] = await Promise.all([buscarTorneio(id!), carregarX1Config(), listarElos()]);
    return { completo, cfg, elos };
  }, [id]);
  useAtualizacaoPeriodica(() => void dados.recarregar(true), 30_000);
  const [lancar, setLancar] = useState<X1TorneioJogo | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [paraInscrever, setParaInscrever] = useState('');
  const elos = useMemo(() => new Map((dados.dados?.elos ?? []).map((e) => [e.membro_id, e])), [dados.dados]);

  if (dados.carregando && !dados.dados) return <Carregando linhas={4} />;
  if (!dados.dados) return <CaixaErro mensagem={dados.erro ?? 'Algo deu errado. Tente de novo.'} tentar={() => void dados.recarregar()} />;
  const { completo, cfg } = dados.dados;
  if (!completo || !cfg) {
    return <Vazio titulo="Torneio não encontrado" texto="Ele pode ter sido apagado pela staff." acao={<Link className="btn btn-secundario" to="/x1">Voltar pro x1</Link>} />;
  }
  const { torneio: t, jogadores, jogos, partidas } = completo;
  const inscritos = new Set(jogadores.map((j) => j.membro_id));
  const euInscrito = eu ? inscritos.has(eu.id) : false;
  const semente = new Map(jogadores.map((j) => [j.membro_id, j.semente]));
  const campeao = t.campeao ? membroPorId.get(t.campeao) : undefined;

  const rodar = async (fn: () => Promise<void>, ok: string) => {
    setOcupado(true);
    try {
      await fn();
      avisar(ok);
      await dados.recarregar(true);
    } catch (e) {
      avisar(mensagemErro(e), true);
    } finally {
      setOcupado(false);
    }
  };

  const apagar = async () => {
    if (!window.confirm(`Apagar o torneio ${t.nome}? Não dá pra desfazer.`)) return;
    setOcupado(true);
    try {
      await apagarTorneio(t.id);
      avisar('Torneio apagado.');
      navegar('/x1');
    } catch (e) {
      avisar(mensagemErro(e), true);
      setOcupado(false);
    }
  };

  const listaInscritos = jogadores
    .map((j) => ({ membro: membroPorId.get(j.membro_id), id: j.membro_id }))
    .sort((a, b) => eloDe(b.id, elos, cfg).elo - eloDe(a.id, elos, cfg).elo || nomeDe(a.membro).localeCompare(nomeDe(b.membro), 'pt-BR'));
  const foraDoTorneio = membros
    .filter((m) => m.status === 'ativo' && !inscritos.has(m.id))
    .sort((a, b) => nomeDe(a).localeCompare(nomeDe(b), 'pt-BR'));

  return (
    <div className="pagina">
      <div>
        <Link to="/x1" className="link fila" style={{ gap: 4, display: 'inline-flex' }}>
          <ChevronLeft size={16} /> X1
        </Link>
      </div>
      <div className="cabecalho">
        <div>
          <h1>{t.nome}</h1>
          <p>
            {quandoCurto(t.inicio).replace(/^./, (c) => c.toUpperCase())} · {MODOS_X1[t.modo]} · primeiro a {t.primeiro_a}
          </p>
        </div>
        <SeloTorneio status={t.status} />
      </div>

      {campeao && (
        <div className="cartao cartao-destaque fila" style={{ gap: 14 }} aria-label="Campeão do torneio">
          <Avatar url={campeao.avatar_url} nome={nomeDe(campeao)} tamanho={52} />
          <div>
            <div className="rotulo">Campeão</div>
            <h2 style={{ fontSize: 24 }}>{nomeDe(campeao)}</h2>
          </div>
        </div>
      )}

      {t.status === 'inscricoes' ? (
        <div className="colunas">
          <section className="secao" aria-labelledby="t-inscritos">
            <div className="secao-titulo">
              <h2 id="t-inscritos">Inscritos ({jogadores.length})</h2>
            </div>
            {eu && (
              <button
                className={`btn ${euInscrito ? 'btn-secundario' : 'btn-primario'}`}
                disabled={ocupado}
                onClick={() =>
                  void rodar(
                    () => inscricaoTorneio(t.id, eu.id, !euInscrito),
                    euInscrito ? 'Você saiu do torneio.' : 'Inscrição feita. Boa sorte!',
                  )
                }
              >
                {euInscrito ? 'Sair do torneio' : 'Me inscrever'}
              </button>
            )}
            {listaInscritos.length === 0 ? (
              <Vazio titulo="Ninguém inscrito ainda" texto="As inscrições ficam abertas até a staff montar a chave." />
            ) : (
              <div className="lista">
                {listaInscritos.map(({ membro, id: mid }) => {
                  const e = eloDe(mid, elos, cfg);
                  return (
                    <div key={mid} className="linha">
                      <Avatar url={membro?.avatar_url} nome={nomeDe(membro)} />
                      <div className="linha-corpo">
                        <div className="linha-titulo">{nomeDe(membro)}</div>
                        <div className="linha-sub">{e.jogos > 0 ? `Elo ${e.elo} · ${e.vitorias}V ${e.derrotas}D` : `Elo ${e.elo} · nenhum x1 ainda`}</div>
                      </div>
                      {staff && mid !== eu?.id && (
                        <button
                          className="btn btn-fantasma btn-icone"
                          disabled={ocupado}
                          aria-label={`Tirar ${nomeDe(membro)} do torneio`}
                          onClick={() => void rodar(() => inscricaoTorneio(t.id, mid, false), `${nomeDe(membro)} saiu do torneio.`)}
                        >
                          <X size={18} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            <p className="fraco pequeno">A chave sai pelo Elo: o 1º só pega o 2º na final. Se faltar gente pra fechar a chave, os primeiros passam direto.</p>
          </section>

          {staff && (
            <section className="secao" aria-labelledby="t-staff-torneio">
              <h2 id="t-staff-torneio">Staff</h2>
              <div className="cartao form">
                <label className="campo">
                  <span>Inscrever membro</span>
                  <select value={paraInscrever} onChange={(e) => setParaInscrever(e.target.value)}>
                    <option value="">Escolha</option>
                    {foraDoTorneio.map((m) => (
                      <option key={m.id} value={m.id}>
                        {nomeDe(m)}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  className="btn btn-secundario"
                  disabled={!paraInscrever || ocupado}
                  onClick={() => {
                    const m = membroPorId.get(paraInscrever);
                    void rodar(() => inscricaoTorneio(t.id, paraInscrever, true), `${nomeDe(m)} inscrito.`).then(() => setParaInscrever(''));
                  }}
                >
                  Inscrever
                </button>
                <div className="divisor" />
                <button
                  className="btn btn-primario"
                  disabled={jogadores.length < 2 || ocupado}
                  onClick={() => {
                    if (window.confirm(`Fechar as inscrições e montar a chave com ${jogadores.length} jogadores?`)) {
                      void rodar(() => gerarChave(t.id), 'Chave montada.');
                    }
                  }}
                >
                  Montar chave
                </button>
                <button className="btn btn-perigo" disabled={ocupado} onClick={() => void apagar()}>
                  Apagar torneio
                </button>
              </div>
            </section>
          )}
        </div>
      ) : (
        <section className="secao" aria-labelledby="t-chave">
          <div className="secao-titulo">
            <h2 id="t-chave">Chave</h2>
          </div>
          <Chave
            torneio={t}
            jogos={jogos}
            partidas={partidas}
            semente={semente}
            podeLancar={staff && t.status === 'andamento'}
            aoLancar={setLancar}
          />
          {staff && partidas.length === 0 && (
            <div className="fila">
              <button
                className="btn btn-secundario btn-pequeno"
                disabled={ocupado}
                onClick={() => {
                  if (window.confirm('Desmontar a chave e reabrir as inscrições?')) void rodar(() => desfazerChave(t.id), 'Chave desmontada. Inscrições abertas de novo.');
                }}
              >
                Desmontar chave
              </button>
              <button className="btn btn-perigo btn-pequeno" disabled={ocupado} onClick={() => void apagar()}>
                Apagar torneio
              </button>
            </div>
          )}
          {staff && partidas.length > 0 && (
            <p className="fraco pequeno">Pra corrigir um jogo, estorne o x1 no painel da staff. Ele volta pra chave sem resultado.</p>
          )}
        </section>
      )}

      <Folha aberta={Boolean(lancar)} titulo={lancar ? `Lançar ${nomeRodada(lancar.rodada, Math.max(...jogos.map((j) => j.rodada)))}` : 'Lançar'} aoFechar={() => setLancar(null)}>
        {lancar && (
          <FormResultadoX1
            jogadorA={membroPorId.get(lancar.jogador_a ?? '')}
            jogadorB={membroPorId.get(lancar.jogador_b ?? '')}
            primeiroA={t.primeiro_a}
            modoInicial={t.modo}
            pedirModo={false}
            permitirWo
            elos={elos}
            cfg={cfg}
            rotuloBotao="Lançar resultado"
            aoEnviar={async (r) => {
              await resultadoTorneio(lancar.id, r.vencedor, r.placarV, r.placarP, r.wo);
              avisar('Resultado lançado. A chave andou.');
              setLancar(null);
              await dados.recarregar(true);
            }}
          />
        )}
      </Folha>
    </div>
  );
}

function Chave({
  torneio,
  jogos,
  partidas,
  semente,
  podeLancar,
  aoLancar,
}: {
  torneio: X1Torneio;
  jogos: X1TorneioJogo[];
  partidas: X1Partida[];
  semente: Map<string, number | null>;
  podeLancar: boolean;
  aoLancar: (j: X1TorneioJogo) => void;
}) {
  const { membroPorId } = useBase();
  const total = Math.max(0, ...jogos.map((j) => j.rodada));
  if (total === 0) return <Vazio titulo="Chave vazia" />;
  const partidaDo = new Map(partidas.map((p) => [p.torneio_jogo_id, p]));
  const rodadas = Array.from({ length: total }, (_, i) => i + 1);

  return (
    <div className="chave" style={{ gridTemplateColumns: `repeat(${total}, minmax(150px, 1fr))` }} aria-label={`Chave de ${torneio.nome}`}>
      {rodadas.map((r) => (
        <div key={r} className="chave-rodada">
          <div className="rotulo">{nomeRodada(r, total)}</div>
          <div className="chave-jogos">
            {jogos
              .filter((j) => j.rodada === r)
              .sort((a, b) => a.posicao - b.posicao)
              .map((j) => {
                const p = partidaDo.get(j.id);
                const lado = (id: string | null) => ({
                  membro: id ? membroPorId.get(id) : undefined,
                  id,
                  semente: id ? semente.get(id) ?? null : null,
                });
                const a = lado(j.jogador_a);
                const b = lado(j.jogador_b);
                const pronto = Boolean(j.jogador_a && j.jogador_b && !j.vencedor);
                return (
                  <article key={j.id} className="chave-jogo" aria-label={`${nomeRodada(r, total)}, jogo ${j.posicao}`}>
                    <LadoChave lado={a} jogo={j} partida={p} />
                    <LadoChave lado={b} jogo={j} partida={p} />
                    {podeLancar && pronto && (
                      <button className="btn btn-secundario btn-pequeno" onClick={() => aoLancar(j)}>
                        Lançar
                      </button>
                    )}
                  </article>
                );
              })}
          </div>
        </div>
      ))}
    </div>
  );
}

function LadoChave({
  lado,
  jogo,
  partida,
}: {
  lado: { membro: Membro | undefined; id: string | null; semente: number | null };
  jogo: X1TorneioJogo;
  partida: X1Partida | undefined;
}) {
  const venceu = Boolean(lado.id && jogo.vencedor === lado.id);
  const perdeu = Boolean(lado.id && jogo.vencedor && jogo.vencedor !== lado.id);
  let placar = '';
  if (partida && lado.id) {
    if (partida.wo) placar = partida.perdedor === lado.id ? 'W.O.' : '';
    else placar = String(partida.vencedor === lado.id ? partida.placar_vencedor : partida.placar_perdedor);
  }
  const nome = lado.id ? nomeDe(lado.membro) : jogo.bye && jogo.rodada === 1 ? 'Sem adversário' : 'A definir';
  return (
    <div className={`chave-lado${venceu ? ' venceu' : ''}${perdeu ? ' perdeu' : ''}${lado.id ? '' : ' vazio-lado'}`}>
      <span className="chave-semente">{lado.semente ?? ''}</span>
      <span className="chave-nome">{nome}</span>
      <span className="chave-placar">{placar}</span>
    </div>
  );
}

