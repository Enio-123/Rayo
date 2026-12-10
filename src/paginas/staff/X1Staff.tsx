import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  aplicarWo, cancelarDesafio, carregarX1Config, estornarX1, lancarResultadoX1, listarDesafiosAbertos, listarElos, listarPartidasX1,
  listarTorneios, salvarX1Config,
} from '../../lib/api';
import { useBase } from '../../lib/base';
import { fmtHora } from '../../lib/datas';
import { mensagemErro } from '../../lib/erros';
import { nomeDe } from '../../lib/pr';
import type { X1Config, X1Desafio, X1Partida } from '../../lib/tipos';
import { useCarga } from '../../lib/usarCarga';
import { MODOS_X1, prazoVencido, tempoRestante } from '../../lib/x1';
import { DataEvento } from '../../ui/blocos';
import { CaixaErro, Carregando, Folha, Vazio } from '../../ui/comum';
import { useToast } from '../../ui/toast';
import { FormResultadoX1, FormWoX1, LinhaPartidaX1 } from '../../ui/x1';

type Acao = { tipo: 'lancar' | 'wo'; desafio: X1Desafio } | { tipo: 'estornar'; partida: X1Partida };

export function X1Staff() {
  const { membroPorId, recarregar: recarregarBase } = useBase();
  const { avisar } = useToast();
  const dados = useCarga(async () => {
    const [cfg, elos, desafios, partidas, torneios] = await Promise.all([
      carregarX1Config(),
      listarElos(),
      listarDesafiosAbertos(),
      listarPartidasX1({ limite: 15, comEstornadas: true }),
      listarTorneios(),
    ]);
    return { cfg, elos, desafios, partidas, torneios };
  }, []);
  const [acao, setAcao] = useState<Acao | null>(null);
  const elos = useMemo(() => new Map((dados.dados?.elos ?? []).map((e) => [e.membro_id, e])), [dados.dados]);

  if (dados.carregando && !dados.dados) return <Carregando linhas={3} />;
  if (!dados.dados) return <CaixaErro mensagem={dados.erro ?? 'Algo deu errado. Tente de novo.'} tentar={() => void dados.recarregar()} />;
  const { cfg, desafios, partidas, torneios } = dados.dados;
  if (!cfg) return <CaixaErro mensagem="As regras do x1 ainda não estão no banco." />;

  const depois = async (texto: string) => {
    avisar(texto);
    setAcao(null);
    await dados.recarregar(true);
    // O PR dos dois mudou.
    await recarregarBase();
  };

  const cancelar = async (d: X1Desafio) => {
    const a = nomeDe(membroPorId.get(d.desafiante));
    const b = nomeDe(membroPorId.get(d.desafiado));
    if (!window.confirm(`Cancelar o desafio ${a} x ${b}? Ninguém ganha nem perde nada.`)) return;
    try {
      await cancelarDesafio(d.id);
      avisar('Desafio cancelado.');
      await dados.recarregar(true);
    } catch (e) {
      avisar(mensagemErro(e), true);
    }
  };

  const emAndamento = torneios.filter((t) => t.status === 'andamento');
  const tituloAcao = !acao
    ? ''
    : acao.tipo === 'estornar'
      ? 'Estornar x1'
      : `${acao.tipo === 'wo' ? 'W.O.' : 'Resultado'}: ${nomeDe(membroPorId.get(acao.desafio.desafiante))} x ${nomeDe(membroPorId.get(acao.desafio.desafiado))}`;

  return (
    <>
      <section className="secao" aria-labelledby="t-x1-abertos">
        <h2 id="t-x1-abertos">Desafios abertos</h2>
        {desafios.length === 0 ? (
          <Vazio titulo="Nenhum desafio aberto" texto="Quando um membro desafiar outro, o x1 aparece aqui pra você lançar o resultado ou o W.O." />
        ) : (
          desafios.map((d) => {
            const a = nomeDe(membroPorId.get(d.desafiante));
            const b = nomeDe(membroPorId.get(d.desafiado));
            const vencido = prazoVencido(d.prazo);
            return (
              <article key={d.id} className="cartao pilha" aria-label={`Desafio ${a} x ${b}`}>
                <div className="fila entre">
                  <div style={{ minWidth: 0 }}>
                    <h3 style={{ fontSize: 18 }}>
                      {a} x {b}
                    </h3>
                    <p className="muted pequeno">
                      {d.status === 'aceito' ? `Aceito · ${d.modo ? MODOS_X1[d.modo] : 'sem modo'}` : `${b} ainda não aceitou`} · {tempoRestante(d.prazo)}
                    </p>
                  </div>
                  <span className={`selo${vencido ? ' selo-vermelho' : d.status === 'aceito' ? ' selo-claro' : ''}`}>
                    {vencido ? 'Prazo acabou' : d.status === 'aceito' ? 'Aceito' : 'Esperando'}
                  </span>
                </div>
                <div className="fila">
                  <button className="btn btn-primario btn-pequeno" onClick={() => setAcao({ tipo: 'lancar', desafio: d })}>
                    Lançar resultado
                  </button>
                  <button className="btn btn-secundario btn-pequeno" onClick={() => setAcao({ tipo: 'wo', desafio: d })}>
                    W.O.
                  </button>
                  <button className="btn btn-fantasma btn-pequeno" onClick={() => void cancelar(d)}>
                    Cancelar
                  </button>
                </div>
              </article>
            );
          })
        )}
      </section>

      {emAndamento.length > 0 && (
        <section className="secao" aria-labelledby="t-x1-torneios">
          <h2 id="t-x1-torneios">Torneios em andamento</h2>
          <div className="lista">
            {emAndamento.map((t) => (
              <Link key={t.id} className="linha" to={`/x1/torneio/${t.id}`}>
                <DataEvento iso={t.inicio} />
                <div className="linha-corpo">
                  <div className="linha-titulo">{t.nome}</div>
                  <div className="linha-sub">
                    {fmtHora(t.inicio)} · {MODOS_X1[t.modo]} · lance os jogos na chave
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="secao" aria-labelledby="t-x1-lancados">
        <h2 id="t-x1-lancados">x1 lançados recentemente</h2>
        {partidas.length === 0 ? (
          <Vazio titulo="Nenhum x1 lançado ainda" />
        ) : (
          <div className="lista">
            {partidas.map((p) => (
              <LinhaPartidaX1
                key={p.id}
                partida={p}
                fim={
                  !p.estornado_em && (
                    <button className="btn btn-perigo btn-pequeno" onClick={() => setAcao({ tipo: 'estornar', partida: p })}>
                      Estornar
                    </button>
                  )
                }
              />
            ))}
          </div>
        )}
      </section>

      <RegrasX1 cfg={cfg} aoSalvar={() => dados.recarregar(true)} />

      <Folha aberta={Boolean(acao)} titulo={tituloAcao} aoFechar={() => setAcao(null)}>
        {acao?.tipo === 'lancar' && (
          <FormResultadoX1
            jogadorA={membroPorId.get(acao.desafio.desafiante)}
            jogadorB={membroPorId.get(acao.desafio.desafiado)}
            primeiroA={7}
            modoInicial={acao.desafio.modo}
            pedirModo
            permitirWo={false}
            elos={elos}
            cfg={cfg}
            rotuloBotao="Lançar e aplicar"
            aoEnviar={async (r) => {
              await lancarResultadoX1(acao.desafio.id, r.vencedor, r.placarV ?? 0, r.placarP ?? 0, r.modo);
              await depois('Resultado lançado. Elo e PR atualizados.');
            }}
          />
        )}
        {acao?.tipo === 'wo' && (
          <FormWoX1
            jogadorA={membroPorId.get(acao.desafio.desafiante)}
            jogadorB={membroPorId.get(acao.desafio.desafiado)}
            elos={elos}
            cfg={cfg}
            aoEnviar={async (ausente) => {
              await aplicarWo(acao.desafio.id, ausente);
              await depois('W.O. aplicado.');
            }}
          />
        )}
        {acao?.tipo === 'estornar' && <FormEstorno partida={acao.partida} aoFeito={() => depois('x1 estornado. O PR voltou e o Elo foi refeito.')} />}
      </Folha>
    </>
  );
}

function FormEstorno({ partida, aoFeito }: { partida: X1Partida; aoFeito: () => Promise<void> }) {
  const { membroPorId } = useBase();
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (motivo.trim().length < 3) return setErro('Escreva o motivo do estorno.');
    setOcupado(true);
    try {
      await estornarX1(partida.id, motivo.trim());
      await aoFeito();
    } catch (err) {
      setErro(mensagemErro(err));
      setOcupado(false);
    }
  };
  return (
    <form className="form" onSubmit={(e) => void enviar(e)}>
      <p className="muted pequeno">
        Tira o x1 em que {nomeDe(membroPorId.get(partida.vencedor))} venceu {nomeDe(membroPorId.get(partida.perdedor))}: o PR volta, o Elo de todo mundo é refeito
        com os outros x1 e {partida.torneio_jogo_id ? 'o jogo volta pra chave sem resultado' : 'o desafio volta pra lista pra lançar o resultado certo'}.
      </p>
      <label className="campo">
        <span>Motivo</span>
        <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={300} placeholder="Ex.: o print mostra 7 x 5, não 7 x 3" />
      </label>
      {erro && (
        <p className="msg-erro" role="alert">
          {erro}
        </p>
      )}
      <div className="folha-acoes">
        <button type="submit" className="btn btn-perigo" disabled={ocupado}>
          {ocupado ? 'Estornando…' : 'Estornar'}
        </button>
      </div>
    </form>
  );
}

const CAMPOS: { k: keyof X1Config; rotulo: string }[] = [
  { k: 'elo_inicial', rotulo: 'Elo de quem começa' },
  { k: 'jogos_calibracao', rotulo: 'x1 de calibração' },
  { k: 'k_calibracao', rotulo: 'Elo máx. na calibração' },
  { k: 'k_normal', rotulo: 'Elo máx. depois' },
  { k: 'prazo_horas', rotulo: 'Prazo do desafio (h)' },
  { k: 'intervalo_dias', rotulo: 'Revanche da dupla (dias)' },
  { k: 'max_abertos', rotulo: 'Desafios abertos por membro' },
  { k: 'minimo_temporada', rotulo: 'x1 mínimos pra campeão' },
  { k: 'pr_vitoria', rotulo: 'PR na vitória' },
  { k: 'pr_derrota', rotulo: 'PR perdido na derrota' },
];

function RegrasX1({ cfg, aoSalvar }: { cfg: X1Config; aoSalvar: () => Promise<void> }) {
  const { avisar } = useToast();
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(CAMPOS.map((c) => [c.k, String(cfg[c.k])])));
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    const novo = Object.fromEntries(CAMPOS.map((c) => [c.k, v[c.k].trim() === '' ? NaN : Number(v[c.k])])) as unknown as X1Config;
    if (CAMPOS.some((c) => !Number.isInteger(novo[c.k]))) return setErro('Preencha todos os campos com números inteiros.');
    const mudaElo = (['elo_inicial', 'k_calibracao', 'k_normal', 'jogos_calibracao'] as const).some((k) => novo[k] !== cfg[k]);
    const aviso = mudaElo
      ? 'Salvar as regras do x1? Você mudou a conta do Elo, então o Elo de todo mundo vai ser refeito com todos os x1 já jogados.'
      : 'Salvar as regras do x1? Valem pros próximos desafios e resultados.';
    if (!window.confirm(aviso)) return;
    setSalvando(true);
    try {
      await salvarX1Config(novo);
      avisar('Regras do x1 salvas.');
      await aoSalvar();
    } catch (err) {
      setErro(mensagemErro(err));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <form className="cartao form" onSubmit={(e) => void salvar(e)} noValidate>
      <div>
        <h2>Regras do x1</h2>
        <p className="muted pequeno" style={{ marginTop: 4 }}>
          O Elo segue a conta da FIDE: quem ganha de alguém mais forte leva mais pontos. Mudar o Elo inicial, os máximos ou a calibração refaz o ranking com
          todos os x1 já jogados.
        </p>
      </div>
      <div className="campos-4">
        {CAMPOS.map((c) => (
          <label key={c.k} className="campo">
            <span>{c.rotulo}</span>
            <input type="number" inputMode="numeric" value={v[c.k]} onChange={(e) => setV((x) => ({ ...x, [c.k]: e.target.value }))} />
          </label>
        ))}
      </div>
      {erro && (
        <p className="msg-erro" role="alert">
          {erro}
        </p>
      )}
      <button className="btn btn-primario" type="submit" disabled={salvando}>
        {salvando ? 'Salvando…' : 'Salvar regras do x1'}
      </button>
    </form>
  );
}
