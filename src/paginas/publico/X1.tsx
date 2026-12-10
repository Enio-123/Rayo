import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Copy, Plus, Swords } from 'lucide-react';
import {
  aceitarDesafio, cancelarDesafio, carregarX1Config, criarTorneio, desafiar, listarDesafiosAbertos, listarElos, listarPartidasX1,
  listarTorneios, rankingX1Publico,
} from '../../lib/api';
import { useBase } from '../../lib/base';
import { fmtDataCurta, fmtHora, juntarDataHora, separarDataHora } from '../../lib/datas';
import { mensagemErro } from '../../lib/erros';
import { formatarDelta, nomeDe } from '../../lib/pr';
import { useSessao } from '../../lib/sessao';
import type { Membro, ModoX1, X1Config, X1Desafio, X1Elo, X1Partida, X1Torneio } from '../../lib/tipos';
import { useAtualizacaoPeriodica, useCarga } from '../../lib/usarCarga';
import {
  desafioAberto, eloDe, MODOS_X1, prazoVencido, previaX1, rankingX1, revancheEm, tempoRestante, type LinhaRankingX1,
} from '../../lib/x1';
import { DataEvento } from '../../ui/blocos';
import { Avatar, CaixaErro, Carregando, Contador, Folha, Segmento, Vazio } from '../../ui/comum';
import { useToast } from '../../ui/toast';
import { AbasRanking, ComoFuncionaX1, LinhaPartidaX1, modosOpcoes, quandoCurto, SeloTorneio } from '../../ui/x1';

export function X1() {
  const { ativo, carregando } = useSessao();
  if (carregando) return <Carregando />;
  return ativo ? <X1Membros /> : <X1Publico />;
}

function Cabecalho({ texto }: { texto: string }) {
  return (
    <>
      <div className="cabecalho">
        <div>
          <h1>Ranking x1</h1>
          <p>{texto}</p>
        </div>
      </div>
      <AbasRanking />
    </>
  );
}

// ------------------------------------------------------------ público: só posição e nick

function X1Publico() {
  const ranking = useCarga(() => rankingX1Publico(), []);
  const cfg = useCarga(() => carregarX1Config(), []);
  return (
    <div className="pagina">
      <Cabecalho texto="Os x1 entre os membros da Rayo. Quem ganha sobe, quem perde desce." />
      <div className="colunas">
        <section className="secao" aria-label="Classificação">
          {ranking.carregando ? (
            <Carregando linhas={5} />
          ) : ranking.erro ? (
            <CaixaErro mensagem={ranking.erro} tentar={() => void ranking.recarregar()} />
          ) : !ranking.dados || ranking.dados.length === 0 ? (
            <Vazio titulo="Ninguém jogou x1 ainda" texto="O ranking aparece depois do primeiro x1 lançado pela staff." />
          ) : (
            <div className="lista">
              {ranking.dados.map((p) => (
                <div key={p.posicao} className="linha">
                  <span className={`posicao${p.posicao <= 3 ? ' top' : ''}`}>{p.posicao}</span>
                  <div className="linha-corpo">
                    <div className="linha-titulo">{p.nick}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
          <p className="fraco pequeno">
            Aqui aparecem só a posição e o nick. Elo, desafios e torneios ficam na área dos membros. <Link to="/entrar">Entrar</Link>
          </p>
        </section>
        {cfg.dados && <ComoFuncionaX1 cfg={cfg.dados} />}
      </div>
    </div>
  );
}

// ------------------------------------------------------------ membros

interface Bloqueio {
  curto: string;
  texto: string;
}

function X1Membros() {
  const { eu, staff } = useSessao();
  const { membros, membroPorId } = useBase();
  const dados = useCarga(async () => {
    const [cfg, elos, desafios, partidas, torneios] = await Promise.all([
      carregarX1Config(),
      listarElos(),
      listarDesafiosAbertos(),
      listarPartidasX1({ limite: 60 }),
      listarTorneios(),
    ]);
    return { cfg, elos, desafios, partidas, torneios };
  }, []);
  useAtualizacaoPeriodica(() => void dados.recarregar(true), 60_000);

  const [escolhendo, setEscolhendo] = useState(false);
  const [alvo, setAlvo] = useState<Membro | null>(null);
  const [novoTorneio, setNovoTorneio] = useState(false);

  const elos = useMemo(() => new Map((dados.dados?.elos ?? []).map((e) => [e.membro_id, e])), [dados.dados]);
  const lista = useMemo(() => rankingX1(dados.dados?.elos ?? [], membroPorId), [dados.dados, membroPorId]);

  if (!eu) return null;
  const texto = 'Desafie qualquer membro. Quem é desafiado escolhe o modo, a staff lança o resultado e o Elo anda.';
  if (dados.carregando && !dados.dados) {
    return (
      <div className="pagina">
        <Cabecalho texto={texto} />
        <Carregando linhas={5} />
      </div>
    );
  }
  if (!dados.dados) {
    return (
      <div className="pagina">
        <Cabecalho texto={texto} />
        <CaixaErro mensagem={dados.erro ?? 'Algo deu errado. Tente de novo.'} tentar={() => void dados.recarregar()} />
      </div>
    );
  }
  const { cfg, desafios, partidas, torneios } = dados.dados;
  if (!cfg) {
    return (
      <div className="pagina">
        <Cabecalho texto={texto} />
        <CaixaErro mensagem="As regras do x1 ainda não estão no banco." />
      </div>
    );
  }

  const meus = desafios.filter((d) => d.desafiante === eu.id || d.desafiado === eu.id);
  const abertosDe = (id: string) => desafios.filter((d) => desafioAberto(d) && (d.desafiante === id || d.desafiado === id)).length;
  const euCheio = abertosDe(eu.id) >= cfg.max_abertos;

  const bloqueio = (m: Membro): Bloqueio | null => {
    if (meus.some((d) => d.desafiante === m.id || d.desafiado === m.id)) {
      return { curto: 'Desafio aberto', texto: 'Vocês já têm um desafio aberto.' };
    }
    const libera = revancheEm(eu.id, m.id, partidas, cfg);
    if (libera) {
      const iso = libera.toISOString();
      return { curto: `Revanche ${fmtDataCurta(iso).slice(0, 5)}`, texto: `Vocês jogaram um x1 há pouco. Dá pra desafiar de novo a partir de ${quandoCurto(iso)}.` };
    }
    if (abertosDe(m.id) >= cfg.max_abertos) {
      return { curto: 'Sem vaga', texto: `${nomeDe(m)} já tem ${cfg.max_abertos} desafios abertos. Tente de novo depois.` };
    }
    return null;
  };

  const meu = eloDe(eu.id, elos, cfg);
  const posicao = lista.findIndex((l) => l.membro_id === eu.id) + 1;
  const candidatos = membros
    .filter((m) => m.status === 'ativo' && m.id !== eu.id)
    .sort((a, b) => nomeDe(a).localeCompare(nomeDe(b), 'pt-BR'));

  const ordenarTorneios = (t: X1Torneio[]) => [
    ...t.filter((x) => x.status !== 'encerrado').sort((a, b) => a.inicio.localeCompare(b.inicio)),
    ...t.filter((x) => x.status === 'encerrado'),
  ];

  const fecharDesafio = () => {
    setEscolhendo(false);
    setAlvo(null);
  };
  const depoisDeDesafiar = async () => {
    fecharDesafio();
    await dados.recarregar(true);
  };

  return (
    <div className="pagina">
      <Cabecalho texto={texto} />
      {dados.erro && <CaixaErro mensagem={dados.erro} tentar={() => void dados.recarregar()} />}

      <div className="colunas">
        <div className="pagina">
          <section className="secao" aria-labelledby="t-seu-x1">
            <h2 id="t-seu-x1" className="sr-only">
              Seu x1
            </h2>
            <div className="placar">
              <div>
                <strong>{meu.elo}</strong>
                <span>Seu Elo</span>
              </div>
              <div>
                <strong>{posicao > 0 ? `${posicao}º` : '—'}</strong>
                <span>{posicao > 0 ? `de ${lista.length} no ranking` : 'Jogue um x1 pra entrar'}</span>
              </div>
              <div>
                <strong>
                  {meu.vitorias}V {meu.derrotas}D
                </strong>
                <span>Vitórias e derrotas</span>
              </div>
            </div>
            {meu.jogos < cfg.jogos_calibracao && (
              <p className="muted pequeno">
                Calibrando: até você completar {cfg.jogos_calibracao} jogos, cada x1 vale até {cfg.k_calibracao} pontos de Elo (faltam{' '}
                {cfg.jogos_calibracao - meu.jogos}).
              </p>
            )}
            <button className="btn btn-primario" onClick={() => setEscolhendo(true)}>
              <Swords size={18} /> Desafiar alguém
            </button>
          </section>

          {meus.length > 0 && (
            <section className="secao" aria-labelledby="t-meus-desafios">
              <h2 id="t-meus-desafios">Seus desafios</h2>
              {meus.map((d) => (
                <CartaoDesafio key={d.id} desafio={d} eu={eu} aoMudar={() => dados.recarregar(true)} />
              ))}
            </section>
          )}

          <section className="secao" aria-labelledby="t-ranking-x1">
            <h2 id="t-ranking-x1">Classificação</h2>
            {lista.length === 0 ? (
              <Vazio titulo="Ninguém jogou x1 ainda" texto="O ranking aparece depois do primeiro x1 lançado pela staff. Que tal desafiar alguém?" />
            ) : (
              <div className="lista">
                {lista.map((l, i) => (
                  <LinhaRanking key={l.membro_id} linha={l} posicao={i + 1} cfg={cfg} souEu={l.membro_id === eu.id} aoDesafiar={() => setAlvo(l.membro)} />
                ))}
              </div>
            )}
            {lista.length > 0 && <p className="fraco pequeno">Toque em alguém do ranking pra desafiar.</p>}
          </section>
        </div>

        <div className="pagina">
          <section className="secao" aria-labelledby="t-torneios">
            <div className="secao-titulo">
              <h2 id="t-torneios">Torneios</h2>
              {staff && (
                <button className="btn btn-secundario btn-pequeno" onClick={() => setNovoTorneio(true)}>
                  <Plus size={16} /> Novo torneio
                </button>
              )}
            </div>
            {torneios.length === 0 ? (
              <Vazio titulo="Nenhum torneio marcado" texto="Quando a staff marcar um torneio de x1, as inscrições abrem aqui." />
            ) : (
              <div className="lista">
                {ordenarTorneios(torneios)
                  .slice(0, 6)
                  .map((t) => (
                    <Link key={t.id} className="linha" to={`/x1/torneio/${t.id}`}>
                      <DataEvento iso={t.inicio} />
                      <div className="linha-corpo">
                        <div className="linha-titulo">{t.nome}</div>
                        <div className="linha-sub">
                          {fmtHora(t.inicio)} · {MODOS_X1[t.modo]} · primeiro a {t.primeiro_a}
                        </div>
                        {t.campeao && <div className="linha-sub">Campeão: {nomeDe(membroPorId.get(t.campeao))}</div>}
                      </div>
                      <SeloTorneio status={t.status} />
                    </Link>
                  ))}
              </div>
            )}
          </section>

          <section className="secao" aria-labelledby="t-ultimos">
            <h2 id="t-ultimos">Últimos x1</h2>
            {partidas.length === 0 ? (
              <Vazio titulo="Nenhum x1 lançado" texto="Os resultados que a staff lançar aparecem aqui." />
            ) : (
              <div className="lista">
                {partidas.slice(0, 8).map((p: X1Partida) => (
                  <LinhaPartidaX1 key={p.id} partida={p} />
                ))}
              </div>
            )}
          </section>

          <ComoFuncionaX1 cfg={cfg} />
        </div>
      </div>

      <Folha aberta={escolhendo || Boolean(alvo)} titulo={alvo ? `Desafiar ${nomeDe(alvo)}` : 'Desafiar pro x1'} aoFechar={fecharDesafio}>
        {alvo ? (
          <ConfirmarDesafio
            alvo={alvo}
            eu={eu}
            elos={elos}
            cfg={cfg}
            bloqueio={euCheio ? { curto: '', texto: `Você já tem ${cfg.max_abertos} desafios abertos. Termine um antes de desafiar de novo.` } : bloqueio(alvo)}
            voltar={escolhendo ? () => setAlvo(null) : undefined}
            aoFeito={depoisDeDesafiar}
          />
        ) : (
          <EscolherMembro candidatos={candidatos} elos={elos} cfg={cfg} bloqueio={bloqueio} euCheio={euCheio} aoEscolher={setAlvo} />
        )}
      </Folha>

      <Folha aberta={novoTorneio} titulo="Novo torneio" aoFechar={() => setNovoTorneio(false)}>
        <FormNovoTorneio />
      </Folha>
    </div>
  );
}

function LinhaRanking({
  linha: l,
  posicao,
  cfg,
  souEu,
  aoDesafiar,
}: {
  linha: LinhaRankingX1;
  posicao: number;
  cfg: X1Config;
  souEu: boolean;
  aoDesafiar: () => void;
}) {
  const nome = nomeDe(l.membro);
  const corpo = (
    <>
      <span className={`posicao${posicao <= 3 ? ' top' : ''}`}>{posicao}</span>
      <Avatar url={l.membro.avatar_url} nome={nome} />
      <div className="linha-corpo">
        <div className="linha-titulo">{nome}</div>
        <div className="linha-sub">
          {souEu ? 'Você · ' : ''}
          {l.vitorias}V {l.derrotas}D{l.jogos < cfg.jogos_calibracao ? ' · calibrando' : ''}
        </div>
      </div>
      <div className="linha-fim">
        <span className="numero" style={{ fontSize: 20 }}>
          {l.elo}
        </span>
        <span className="fraco pequeno">Elo</span>
      </div>
    </>
  );
  return souEu ? (
    <div className="linha">{corpo}</div>
  ) : (
    <button type="button" className="linha" onClick={aoDesafiar}>
      {corpo}
    </button>
  );
}

function EscolherMembro({
  candidatos,
  elos,
  cfg,
  bloqueio,
  euCheio,
  aoEscolher,
}: {
  candidatos: Membro[];
  elos: Map<string, X1Elo>;
  cfg: X1Config;
  bloqueio: (m: Membro) => Bloqueio | null;
  euCheio: boolean;
  aoEscolher: (m: Membro) => void;
}) {
  const [busca, setBusca] = useState('');
  const termo = busca.trim().toLowerCase();
  const filtrados = termo ? candidatos.filter((m) => nomeDe(m).toLowerCase().includes(termo)) : candidatos;
  return (
    <div className="pilha">
      {euCheio && (
        <p className="msg-erro" role="alert">
          Você já tem {cfg.max_abertos} desafios abertos. Termine um antes de desafiar de novo.
        </p>
      )}
      <label className="campo">
        <span>Buscar membro</span>
        <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nick" autoComplete="off" />
      </label>
      {filtrados.length === 0 ? (
        <p className="muted pequeno">{candidatos.length === 0 ? 'Ainda não tem outro membro ativo pra desafiar.' : 'Ninguém com esse nick.'}</p>
      ) : (
        <div className="lista">
          {filtrados.map((m) => {
            const e = eloDe(m.id, elos, cfg);
            const b = bloqueio(m);
            return (
              <button key={m.id} type="button" className="linha" onClick={() => aoEscolher(m)}>
                <Avatar url={m.avatar_url} nome={nomeDe(m)} />
                <div className="linha-corpo">
                  <div className="linha-titulo">{nomeDe(m)}</div>
                  <div className="linha-sub">{e.jogos > 0 ? `Elo ${e.elo} · ${e.vitorias}V ${e.derrotas}D` : 'Nenhum x1 ainda'}</div>
                </div>
                {b && <span className="selo">{b.curto}</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ConfirmarDesafio({
  alvo,
  eu,
  elos,
  cfg,
  bloqueio,
  voltar,
  aoFeito,
}: {
  alvo: Membro;
  eu: Membro;
  elos: Map<string, X1Elo>;
  cfg: X1Config;
  bloqueio: Bloqueio | null;
  voltar?: () => void;
  aoFeito: () => Promise<void>;
}) {
  const { avisar } = useToast();
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const nome = nomeDe(alvo);
  const meu = eloDe(eu.id, elos, cfg);
  const dele = eloDe(alvo.id, elos, cfg);
  const seGanhar = previaX1(meu, dele, cfg).vencedor;
  const sePerder = previaX1(dele, meu, cfg).perdedor;

  const enviar = async () => {
    setOcupado(true);
    setErro(null);
    try {
      await desafiar(alvo.id);
      avisar(`Desafio enviado. Avise ${nome} no Discord.`);
      await aoFeito();
    } catch (e) {
      setErro(mensagemErro(e));
      setOcupado(false);
    }
  };

  return (
    <div className="pilha">
      <div className="fila" style={{ gap: 12 }}>
        <Avatar url={alvo.avatar_url} nome={nome} tamanho={48} />
        <div>
          <strong>{nome}</strong>
          <div className="muted pequeno">
            Elo {dele.elo}
            {dele.jogos > 0 ? ` · ${dele.vitorias}V ${dele.derrotas}D` : ' · nenhum x1 ainda'}
          </div>
        </div>
      </div>
      <div className="placar placar-2">
        <div>
          <strong>{formatarDelta(seGanhar)}</strong>
          <span>Elo se você ganhar</span>
        </div>
        <div>
          <strong>{formatarDelta(sePerder)}</strong>
          <span>Elo se você perder</span>
        </div>
      </div>
      <p className="muted pequeno">
        {nome} tem {cfg.prazo_horas} h pra aceitar e escolher o modo. Depois vocês combinam no Discord e jogam dentro do prazo. Quem não jogar perde por W.O.
        O PR Rayo também anda: {formatarDelta(cfg.pr_vitoria)} na vitória e {formatarDelta(-cfg.pr_derrota)} na derrota.
      </p>
      {(erro || bloqueio) && (
        <p className="msg-erro" role="alert">
          {erro ?? bloqueio?.texto}
        </p>
      )}
      <div className="folha-acoes">
        {voltar && (
          <button type="button" className="btn btn-fantasma" onClick={voltar}>
            Voltar
          </button>
        )}
        <button type="button" className="btn btn-primario" disabled={ocupado || Boolean(bloqueio)} onClick={() => void enviar()}>
          <Swords size={18} /> {ocupado ? 'Enviando…' : 'Desafiar'}
        </button>
      </div>
    </div>
  );
}

function CartaoDesafio({ desafio: d, eu, aoMudar }: { desafio: X1Desafio; eu: Membro; aoMudar: () => Promise<void> }) {
  const { membroPorId } = useBase();
  const { avisar } = useToast();
  const [modo, setModo] = useState<ModoX1 | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const souDesafiado = d.desafiado === eu.id;
  const outro = membroPorId.get(souDesafiado ? d.desafiante : d.desafiado);
  const nome = nomeDe(outro);
  const vencido = prazoVencido(d.prazo);
  const restante = tempoRestante(d.prazo);

  let titulo: string;
  let sub: string;
  let selo: { texto: string; classe: string };
  if (d.status === 'aceito') {
    titulo = `x1 com ${nome}`;
    sub = `${d.modo ? `${MODOS_X1[d.modo]} · ` : ''}${vencido ? restante : `${restante} pra jogar`}`;
    selo = vencido ? { texto: 'Prazo acabou', classe: 'selo selo-vermelho' } : { texto: 'Marcado', classe: 'selo selo-claro' };
  } else if (souDesafiado) {
    titulo = `${nome} te desafiou`;
    sub = vencido ? restante : `Aceite e escolha o modo · ${restante}`;
    selo = vencido ? { texto: 'Prazo acabou', classe: 'selo selo-vermelho' } : { texto: 'Sua vez', classe: 'selo selo-vermelho' };
  } else {
    titulo = `Você desafiou ${nome}`;
    sub = vencido ? restante : `Esperando ${nome} aceitar · ${restante}`;
    selo = vencido ? { texto: 'Prazo acabou', classe: 'selo selo-vermelho' } : { texto: 'Esperando', classe: 'selo' };
  }

  const rodar = async (fn: () => Promise<void>, ok: string) => {
    setOcupado(true);
    try {
      await fn();
      avisar(ok);
      await aoMudar();
    } catch (e) {
      avisar(mensagemErro(e), true);
    } finally {
      setOcupado(false);
    }
  };

  const copiarAviso = async () => {
    const link = `${window.location.origin}${window.location.pathname}#/x1`;
    const texto = `${nome}, te desafiei pro x1 na Rayo. Aceite e escolha o modo até ${quandoCurto(d.prazo)}: ${link}`;
    try {
      await navigator.clipboard.writeText(texto);
      avisar('Aviso copiado. Cole no Discord.');
    } catch {
      avisar('Não deu pra copiar. Mande o link do x1 no Discord.', true);
    }
  };

  return (
    <article className="cartao pilha" aria-label={titulo}>
      <div className="fila" style={{ gap: 12, flexWrap: 'nowrap' }}>
        <Avatar url={outro?.avatar_url} nome={nome} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <h3 style={{ fontSize: 18 }}>{titulo}</h3>
          <p className="muted pequeno">{sub}</p>
        </div>
        <span className={selo.classe}>{selo.texto}</span>
      </div>

      {vencido ? (
        <p className="muted pequeno">O prazo acabou. A staff decide o W.O.</p>
      ) : d.status === 'aceito' ? (
        <p className="muted pequeno">
          Combinem no Discord e joguem até {quandoCurto(d.prazo)}. Depois mandem o print do placar final pra staff lançar o resultado.
        </p>
      ) : souDesafiado ? (
        <>
          <Segmento<ModoX1> rotulo="Modo do x1" opcoes={modosOpcoes} valor={modo} aoMudar={setModo} classe="segmento-modos" />
          <button
            className="btn btn-primario"
            disabled={!modo || ocupado}
            onClick={() => modo && void rodar(() => aceitarDesafio(d.id, modo), `Desafio aceito: ${MODOS_X1[modo]}. Combinem no Discord.`)}
          >
            {modo ? `Aceitar: ${MODOS_X1[modo]}` : 'Escolha o modo pra aceitar'}
          </button>
        </>
      ) : null}

      {!souDesafiado && d.status === 'pendente' && (
        <div className="fila">
          {!vencido && (
            <button className="btn btn-secundario btn-pequeno" onClick={() => void copiarAviso()}>
              <Copy size={16} /> Copiar aviso pro Discord
            </button>
          )}
          <button
            className="btn btn-fantasma btn-pequeno"
            disabled={ocupado}
            onClick={() => {
              if (window.confirm(`Cancelar o desafio pra ${nome}?`)) void rodar(() => cancelarDesafio(d.id), 'Desafio cancelado.');
            }}
          >
            Cancelar desafio
          </button>
        </div>
      )}
    </article>
  );
}

function FormNovoTorneio() {
  const navegar = useNavigate();
  const { avisar } = useToast();
  const amanha = separarDataHora(new Date(Date.now() + 86_400_000).toISOString());
  const [nome, setNome] = useState('');
  const [modo, setModo] = useState<ModoX1 | null>(null);
  const [primeiroA, setPrimeiroA] = useState(3);
  const [dia, setDia] = useState(amanha.data);
  const [hora, setHora] = useState('20:00');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    if (nome.trim().length < 2) return setErro('Dê um nome pro torneio.');
    if (!modo) return setErro('Escolha o modo do torneio.');
    if (!dia || !hora) return setErro('Escolha o dia e a hora.');
    setOcupado(true);
    try {
      const id = await criarTorneio(nome.trim(), modo, primeiroA, juntarDataHora(dia, hora));
      avisar('Torneio marcado. As inscrições estão abertas.');
      navegar(`/x1/torneio/${id}`);
    } catch (err) {
      setErro(mensagemErro(err));
      setOcupado(false);
    }
  };

  return (
    <form className="form" onSubmit={(e) => void enviar(e)} noValidate>
      <label className="campo">
        <span>Nome do torneio</span>
        <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={60} placeholder="Ex.: Copa x1 de dezembro" />
      </label>
      <div className="pilha-p">
        <span className="rotulo">Modo</span>
        <Segmento<ModoX1> rotulo="Modo do torneio" opcoes={modosOpcoes} valor={modo} aoMudar={setModo} classe="segmento-modos" />
      </div>
      <div className="campo">
        <span>Primeiro a (rodadas por jogo)</span>
        <Contador rotulo="Primeiro a" valor={primeiroA} min={1} max={20} aoMudar={setPrimeiroA} />
      </div>
      <div className="campos-2">
        <label className="campo">
          <span>Dia</span>
          <input type="date" value={dia} onChange={(e) => setDia(e.target.value)} />
        </label>
        <label className="campo">
          <span>Hora</span>
          <input type="time" value={hora} onChange={(e) => setHora(e.target.value)} />
        </label>
      </div>
      <p className="fraco pequeno">Os membros se inscrevem na página do torneio. Quando você montar a chave, as sementes saem pelo Elo.</p>
      {erro && (
        <p className="msg-erro" role="alert">
          {erro}
        </p>
      )}
      <div className="folha-acoes">
        <button type="submit" className="btn btn-primario" disabled={ocupado}>
          {ocupado ? 'Marcando…' : 'Marcar torneio'}
        </button>
      </div>
    </form>
  );
}
