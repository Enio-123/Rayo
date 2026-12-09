import { useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Camera, ExternalLink, Pencil, Plus } from 'lucide-react';
import {
  apagarEquipe, apagarQueda, atualizarEquipe, buscarEvento, criarEquipe, enviarEquipe, enviarPrint, listarEquipesDaCup,
  movimentosDaEquipe, reabrirEnvio, salvarQueda, simularPr, urlDoPrint, type EquipeCompleta,
} from '../../lib/api';
import { useBase } from '../../lib/base';
import { fmtHora, rotuloDia } from '../../lib/datas';
import { mensagemErro } from '../../lib/erros';
import { contaCorte, formatarDelta, nomeDe } from '../../lib/pr';
import { ehCup, FORMATOS, STATUS_EQUIPE, TAMANHO_FORMATO } from '../../lib/rotulos';
import { useSessao } from '../../lib/sessao';
import type { Evento } from '../../lib/tipos';
import { useAtualizacaoPeriodica, useCarga } from '../../lib/usarCarga';
import { SeloTipo } from '../../ui/blocos';
import { Avatar, CaixaErro, Carregando, Contador, Folha, Vazio } from '../../ui/comum';
import { useToast } from '../../ui/toast';

export function DiaDeCup() {
  const { id = '' } = useParams();
  const { eu } = useSessao();
  const dados = useCarga(async () => {
    const [evento, equipes] = await Promise.all([buscarEvento(id), listarEquipesDaCup(id)]);
    return { evento, equipes };
  }, [id]);

  const minha = dados.dados?.equipes.find((e) => eu && e.membros.includes(eu.id)) ?? null;
  const editavel = Boolean(minha && (minha.status === 'aberta' || minha.status === 'recusada'));
  // Enquanto a equipe lança, atualiza sozinho pra ver o que os parceiros lançaram.
  useAtualizacaoPeriodica(() => void dados.recarregar(true), 20_000, editavel || minha?.status === 'enviada');

  if (dados.carregando) return <Carregando linhas={4} />;
  if (dados.erro) return <CaixaErro mensagem={dados.erro} tentar={() => void dados.recarregar()} />;
  const evento = dados.dados?.evento;
  if (!evento || !ehCup(evento.tipo)) {
    return <Vazio titulo="Cup não encontrada" acao={<Link className="btn btn-secundario" to="/cups">Ver cups</Link>} />;
  }
  const outras = (dados.dados?.equipes ?? []).filter((e) => e.id !== minha?.id);

  return (
    <div className="pagina">
      <div className="pilha-p">
        <Link to="/cups" className="link fila" style={{ gap: 6 }}>
          <ArrowLeft size={16} /> Cups
        </Link>
        <div className="cabecalho">
          <div>
            <h1>{evento.titulo}</h1>
            <p>
              {rotuloDia(evento.inicio)}, {fmtHora(evento.inicio)}
              {evento.formato ? ` · ${FORMATOS[evento.formato]}` : ''}
              {evento.quedas ? ` · ${evento.quedas} quedas` : ''}
            </p>
          </div>
          <div className="fila">
            <SeloTipo tipo={evento.tipo} />
            {evento.link && (
              <a className="btn btn-secundario btn-pequeno" href={evento.link} target="_blank" rel="noreferrer">
                <ExternalLink size={16} /> Página da cup
              </a>
            )}
          </div>
        </div>
      </div>

      {minha ? (
        <MinhaEquipe evento={evento} equipe={minha} editavel={editavel} recarregar={() => dados.recarregar(true)} />
      ) : (
        <MontarEquipe evento={evento} ocupados={new Set((dados.dados?.equipes ?? []).flatMap((e) => e.membros))} aoCriar={() => void dados.recarregar(true)} />
      )}

      {outras.length > 0 && <OutrasEquipes equipes={outras} />}
    </div>
  );
}

// ------------------------------------------------------------ montar equipe

function MontarEquipe({ evento, ocupados, aoCriar }: { evento: Evento; ocupados: Set<string>; aoCriar: () => void }) {
  const { eu } = useSessao();
  const { membros, lineupPorId } = useBase();
  const { avisar } = useToast();
  const max = TAMANHO_FORMATO[evento.formato ?? 'squad'];
  const [nome, setNome] = useState(() => (eu?.lineup_id ? lineupPorId.get(eu.lineup_id)?.nome ?? 'Rayo' : 'Rayo'));
  const [escolhidos, setEscolhidos] = useState<string[]>([]);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const candidatos = useMemo(
    () =>
      membros
        .filter((m) => m.status === 'ativo' && m.id !== eu?.id)
        .sort((a, b) => Number(b.lineup_id === eu?.lineup_id) - Number(a.lineup_id === eu?.lineup_id) || nomeDe(a).localeCompare(nomeDe(b), 'pt-BR')),
    [membros, eu],
  );

  if (!eu) return null;
  const criar = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    if (nome.trim().length < 1) return setErro('Dê um nome pra equipe.');
    setSalvando(true);
    try {
      await criarEquipe(evento.id, nome.trim(), [eu.id, ...escolhidos]);
      avisar('Equipe montada. Agora é lançar as quedas.');
      aoCriar();
    } catch (err) {
      setErro(mensagemErro(err));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <form className="cartao form" onSubmit={(e) => void criar(e)}>
      <div>
        <h2>Monte sua equipe</h2>
        <p className="muted pequeno" style={{ marginTop: 4 }}>
          {max === 1 ? 'Cup solo: a equipe é só você.' : `Escolha até ${max - 1} ${max - 1 === 1 ? 'parceiro' : 'parceiros'}. Qualquer um da equipe pode lançar as quedas.`}
        </p>
      </div>
      <label className="campo">
        <span>Nome da equipe</span>
        <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={40} />
      </label>
      {max > 1 && (
        <fieldset className="campo" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="rotulo" style={{ marginBottom: 6 }}>
            Parceiros ({escolhidos.length}/{max - 1})
          </legend>
          <div className="lista" style={{ maxHeight: 320, overflowY: 'auto' }}>
            {candidatos.map((m) => {
              const ocupado = ocupados.has(m.id);
              const marcado = escolhidos.includes(m.id);
              const cheio = !marcado && escolhidos.length >= max - 1;
              return (
                <label key={m.id} className="linha check" style={{ opacity: ocupado || cheio ? 0.5 : 1 }}>
                  <input
                    type="checkbox"
                    checked={marcado}
                    disabled={ocupado || cheio}
                    onChange={() => setEscolhidos((l) => (marcado ? l.filter((x) => x !== m.id) : [...l, m.id]))}
                  />
                  <Avatar url={m.avatar_url} nome={nomeDe(m)} tamanho={32} />
                  <span className="linha-corpo">
                    <span className="linha-titulo" style={{ display: 'block' }}>{nomeDe(m)}</span>
                    <span className="linha-sub" style={{ display: 'block' }}>
                      {ocupado ? 'Já está em outra equipe' : m.lineup_id ? lineupPorId.get(m.lineup_id)?.nome : 'Sem line-up'}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      )}
      {erro && <p className="msg-erro" role="alert">{erro}</p>}
      <button className="btn btn-primario" type="submit" disabled={salvando}>
        {salvando ? 'Montando…' : 'Montar equipe'}
      </button>
    </form>
  );
}

// ------------------------------------------------------------ equipe e quedas

function MinhaEquipe({ evento, equipe, editavel, recarregar }: { evento: Evento; equipe: EquipeCompleta; editavel: boolean; recarregar: () => Promise<void> }) {
  const { eu } = useSessao();
  const { membroPorId } = useBase();
  const { avisar } = useToast();
  const [queda, setQueda] = useState<{ aberta: boolean; numero: number | null }>({ aberta: false, numero: null });
  const [detalhes, setDetalhes] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);

  const pontos = equipe.quedas.map((q) => q.pontos_cup ?? 0);
  const conta = contaCorte(pontos, equipe.corte, evento.quedas);
  const limite = evento.quedas ?? 30;
  const proxima = equipe.quedas.length ? Math.max(...equipe.quedas.map((q) => q.numero)) + 1 : 1;

  const previa = useCarga(
    async () => (equipe.status === 'confirmada' ? null : equipe.quedas.length ? simularPr(equipe.id) : null),
    [equipe.id, equipe.status, JSON.stringify(equipe.quedas)],
  );
  const final = useCarga(async () => (equipe.status === 'confirmada' ? movimentosDaEquipe(equipe.id) : null), [equipe.id, equipe.status]);

  const acao = async (fn: () => Promise<unknown>, ok: string) => {
    setOcupado(true);
    try {
      await fn();
      avisar(ok);
      await recarregar();
    } catch (e) {
      avisar(mensagemErro(e), true);
    } finally {
      setOcupado(false);
    }
  };

  const escolherPrint = async (f: File | undefined) => {
    if (!f) return;
    await acao(() => enviarPrint(equipe.id, f, equipe.print_path), 'Print anexado.');
    if (arquivo.current) arquivo.current.value = '';
  };

  const nomes = equipe.membros.map((id) => nomeDe(membroPorId.get(id)));
  const podeEnviar = editavel && equipe.quedas.length > 0 && Boolean(equipe.print_path);

  return (
    <>
      {equipe.status === 'enviada' && (
        <div className="faixa fila entre">
          <span>Enviado pra staff. Os pontos valem quando a staff confirmar o print.</span>
          <button className="btn btn-secundario btn-pequeno" disabled={ocupado} onClick={() => void acao(() => reabrirEnvio(equipe.id), 'Envio puxado de volta.')}>
            Puxar de volta
          </button>
        </div>
      )}
      {equipe.status === 'recusada' && (
        <div className="faixa">
          <strong>Voltou pra correção.</strong> {equipe.obs_staff ?? 'A staff pediu pra conferir as quedas.'}
        </div>
      )}
      {equipe.status === 'confirmada' && <div className="faixa">Resultado confirmado pela staff. O PR Rayo já foi atualizado.</div>}

      <section className="secao" aria-labelledby="t-eq">
        <div className="secao-titulo">
          <div>
            <h2 id="t-eq">{equipe.nome}</h2>
            <p className="muted pequeno">{nomes.join(', ')}</p>
          </div>
          <div className="fila">
            <span className={`selo ${equipe.status === 'confirmada' ? 'selo-claro' : ''}`}>{STATUS_EQUIPE[equipe.status]}</span>
            {editavel && (
              <button className="btn btn-fantasma btn-icone" onClick={() => setDetalhes(true)} aria-label="Editar equipe">
                <Pencil size={18} />
              </button>
            )}
          </div>
        </div>

        <div className="placar">
          <div>
            <strong>{conta.total}</strong>
            <span>pontos na cup</span>
          </div>
          <div>
            <strong>
              {conta.jogadas}
              {evento.quedas ? <span className="fraco" style={{ fontSize: 18 }}>/{evento.quedas}</span> : null}
            </strong>
            <span>quedas</span>
          </div>
          <div>
            <strong>{conta.media}</strong>
            <span>média</span>
          </div>
        </div>

        <CorteCartao equipe={equipe} editavel={editavel} conta={conta} recarregar={recarregar} />
      </section>

      <section className="secao" aria-labelledby="t-qd">
        <div className="secao-titulo">
          <h2 id="t-qd">Quedas</h2>
          {editavel && proxima <= limite && (
            <button className="btn btn-primario btn-pequeno" onClick={() => setQueda({ aberta: true, numero: null })}>
              <Plus size={16} /> Lançar queda {proxima}
            </button>
          )}
        </div>
        {equipe.quedas.length === 0 ? (
          <Vazio titulo="Nenhuma queda lançada" texto="Depois de cada partida, lance a colocação, os pontos e as kills de cada um." />
        ) : (
          <div className="lista">
            {equipe.quedas.map((q) => (
              <div key={q.id} className="linha">
                <span className="queda-num">{q.numero}</span>
                <div className="linha-corpo">
                  <div className="linha-titulo">
                    {q.colocacao}º lugar{q.pontos_cup != null ? ` · ${q.pontos_cup} pts` : ''}
                  </div>
                  <div className="linha-sub">
                    {equipe.membros.map((id) => `${nomeDe(membroPorId.get(id))} ${q.elims[id] ?? 0}`).join(' · ')} kills
                  </div>
                </div>
                {editavel && (
                  <button className="btn btn-fantasma btn-icone" onClick={() => setQueda({ aberta: true, numero: q.numero })} aria-label={`Editar queda ${q.numero}`}>
                    <Pencil size={18} />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="secao" aria-labelledby="t-pr">
        <h2 id="t-pr">{equipe.status === 'confirmada' ? 'PR Rayo desta cup' : 'PR Rayo se a staff confirmar'}</h2>
        {equipe.status === 'confirmada' ? (
          final.dados && <ResumoFinal movimentos={final.dados} membros={equipe.membros} />
        ) : previa.carregando && !previa.dados ? (
          <Carregando linhas={1} />
        ) : previa.dados ? (
          <div className="lista">
            {equipe.membros.map((id) => {
              const s = previa.dados![id];
              if (!s) return null;
              return (
                <div key={id} className="linha">
                  <div className="linha-corpo">
                    <div className="linha-titulo">{nomeDe(membroPorId.get(id))}</div>
                    <div className="linha-sub">
                      {s.antes} → {s.pr}
                    </div>
                  </div>
                  <span className={`numero ${s.pr - s.antes >= 0 ? 'positivo' : 'negativo'}`} style={{ fontSize: 20 }}>
                    {formatarDelta(s.pr - s.antes)}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="fraco pequeno">Lance a primeira queda pra ver a prévia.</p>
        )}
      </section>

      <section className="secao" aria-labelledby="t-pt">
        <h2 id="t-pt">Print do placar final</h2>
        {equipe.print_path ? <Print caminho={equipe.print_path} /> : <p className="muted pequeno">A staff confere os pontos por esse print. Sem ele não dá pra enviar.</p>}
        {editavel && (
          <>
            <input ref={arquivo} type="file" accept="image/*" hidden onChange={(e) => void escolherPrint(e.target.files?.[0])} aria-label="Escolher print" />
            <button className="btn btn-secundario" disabled={ocupado} onClick={() => arquivo.current?.click()}>
              <Camera size={18} /> {equipe.print_path ? 'Trocar print' : 'Anexar print'}
            </button>
          </>
        )}
      </section>

      {editavel && (
        <div className="pilha">
          <button className="btn btn-primario btn-largo" disabled={!podeEnviar || ocupado} onClick={() => void acao(() => enviarEquipe(equipe.id), 'Enviado pra staff.')}>
            Enviar pra staff confirmar
          </button>
          {!podeEnviar && (
            <p className="fraco pequeno" style={{ textAlign: 'center' }}>
              {equipe.quedas.length === 0 ? 'Lance pelo menos uma queda.' : 'Anexe o print do placar final.'}
            </p>
          )}
        </div>
      )}

      <FormQueda
        aberta={queda.aberta}
        equipe={equipe}
        numero={queda.numero ?? proxima}
        nova={queda.numero == null}
        aoFechar={() => setQueda({ aberta: false, numero: null })}
        aoSalvar={recarregar}
      />
      <FormDetalhes
        aberta={detalhes}
        equipe={equipe}
        podeApagar={equipe.criado_por === eu?.id}
        aoFechar={() => setDetalhes(false)}
        aoSalvar={recarregar}
      />
    </>
  );
}

function CorteCartao({ equipe, editavel, conta, recarregar }: { equipe: EquipeCompleta; editavel: boolean; conta: ReturnType<typeof contaCorte>; recarregar: () => Promise<void> }) {
  const { avisar } = useToast();
  const [valor, setValor] = useState(equipe.corte != null ? String(equipe.corte) : '');
  const [editando, setEditando] = useState(false);
  const salvar = async () => {
    const n = valor.trim() === '' ? null : Number(valor);
    if (n != null && (!Number.isInteger(n) || n < 0 || n > 100000)) return avisar('Corte inválido.', true);
    try {
      await atualizarEquipe(equipe.id, { corte: n });
      setEditando(false);
      await recarregar();
    } catch (e) {
      avisar(mensagemErro(e), true);
    }
  };
  let texto: string;
  if (equipe.corte == null) texto = 'Digite o corte que a cup mostra pra acompanhar quanto falta.';
  else if (conta.faltam === 0) texto = `Acima do corte de ${equipe.corte} por ${conta.total - equipe.corte} pontos.`;
  else if (conta.restantes === 0) texto = `Faltaram ${conta.faltam} pontos pro corte de ${equipe.corte}.`;
  else if (conta.porQueda != null) texto = `Faltam ${conta.faltam} pontos pro corte de ${equipe.corte}: ${conta.porQueda} por queda nas ${conta.restantes} que restam.`;
  else texto = `Faltam ${conta.faltam} pontos pro corte de ${equipe.corte}.`;

  return (
    <div className="cartao fila entre">
      {editando ? (
        <div className="fila" style={{ flex: 1 }}>
          <input className="entrada" style={{ maxWidth: 160 }} type="number" inputMode="numeric" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="Corte" aria-label="Corte" autoFocus />
          <button className="btn btn-primario btn-pequeno" onClick={() => void salvar()}>
            Salvar
          </button>
          <button className="btn btn-fantasma btn-pequeno" onClick={() => setEditando(false)}>
            Cancelar
          </button>
        </div>
      ) : (
        <>
          <div style={{ flex: 1, minWidth: 200 }}>
            <div className="rotulo">Corte</div>
            <p style={{ marginTop: 4 }}>{texto}</p>
          </div>
          {editavel && (
            <button className="btn btn-secundario btn-pequeno" onClick={() => setEditando(true)}>
              {equipe.corte == null ? 'Definir corte' : 'Mudar'}
            </button>
          )}
        </>
      )}
    </div>
  );
}

function FormQueda({ aberta, equipe, numero, nova, aoFechar, aoSalvar }: { aberta: boolean; equipe: EquipeCompleta; numero: number; nova: boolean; aoFechar: () => void; aoSalvar: () => Promise<void> }) {
  return (
    <Folha aberta={aberta} titulo={nova ? `Lançar queda ${numero}` : `Queda ${numero}`} aoFechar={aoFechar}>
      {aberta && <CorpoQueda equipe={equipe} numero={numero} nova={nova} aoFechar={aoFechar} aoSalvar={aoSalvar} />}
    </Folha>
  );
}

function CorpoQueda({ equipe, numero, nova, aoFechar, aoSalvar }: { equipe: EquipeCompleta; numero: number; nova: boolean; aoFechar: () => void; aoSalvar: () => Promise<void> }) {
  const { membroPorId } = useBase();
  const { avisar } = useToast();
  const existente = equipe.quedas.find((q) => q.numero === numero);
  const [colocacao, setColocacao] = useState(existente ? String(existente.colocacao) : '');
  const [pontos, setPontos] = useState(existente?.pontos_cup != null ? String(existente.pontos_cup) : '');
  const [elims, setElims] = useState<Record<string, number>>(() => Object.fromEntries(equipe.membros.map((id) => [id, existente?.elims[id] ?? 0])));
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    const c = Number(colocacao);
    if (!Number.isInteger(c) || c < 1 || c > 100) return setErro('Colocação: um número de 1 a 100.');
    const p = pontos.trim() === '' ? null : Number(pontos);
    if (p != null && (!Number.isInteger(p) || p < 0 || p > 10000)) return setErro('Pontos: um número de 0 a 10000.');
    setSalvando(true);
    setErro(null);
    try {
      await salvarQueda(equipe.id, numero, c, p, elims);
      avisar(nova ? `Queda ${numero} lançada.` : `Queda ${numero} corrigida.`);
      await aoSalvar();
      aoFechar();
    } catch (err) {
      setErro(mensagemErro(err));
    } finally {
      setSalvando(false);
    }
  };

  const apagar = async () => {
    if (!window.confirm(`Apagar a queda ${numero}?`)) return;
    setSalvando(true);
    try {
      await apagarQueda(equipe.id, numero);
      avisar(`Queda ${numero} apagada.`);
      await aoSalvar();
      aoFechar();
    } catch (err) {
      setErro(mensagemErro(err));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <form className="form" onSubmit={(e) => void salvar(e)} noValidate>
      <div className="campos-2">
        <label className="campo">
          <span>Colocação</span>
          <input type="number" inputMode="numeric" min={1} max={100} value={colocacao} onChange={(e) => setColocacao(e.target.value)} placeholder="Ex.: 7" autoFocus={nova} />
        </label>
        <label className="campo">
          <span>Pontos da cup</span>
          <input type="number" inputMode="numeric" min={0} value={pontos} onChange={(e) => setPontos(e.target.value)} placeholder="Ex.: 42" />
          <small>O que o jogo deu nessa queda</small>
        </label>
      </div>
      <div className="pilha-p">
        <span className="rotulo">Kills de cada um</span>
        {equipe.membros.map((id) => (
          <div key={id} className="fila entre">
            <span>{nomeDe(membroPorId.get(id))}</span>
            <Contador valor={elims[id] ?? 0} aoMudar={(v) => setElims((x) => ({ ...x, [id]: v }))} rotulo={`Kills de ${nomeDe(membroPorId.get(id))}`} />
          </div>
        ))}
      </div>
      {erro && <p className="msg-erro" role="alert">{erro}</p>}
      <div className="folha-acoes">
        {!nova && (
          <button type="button" className="btn btn-perigo" onClick={() => void apagar()} disabled={salvando}>
            Apagar queda
          </button>
        )}
        <button type="submit" className="btn btn-primario" disabled={salvando}>
          {salvando ? 'Salvando…' : 'Salvar queda'}
        </button>
      </div>
    </form>
  );
}

function FormDetalhes(props: { aberta: boolean; equipe: EquipeCompleta; podeApagar: boolean; aoFechar: () => void; aoSalvar: () => Promise<void> }) {
  return (
    <Folha aberta={props.aberta} titulo="Equipe" aoFechar={props.aoFechar}>
      {props.aberta && <CorpoDetalhes {...props} />}
    </Folha>
  );
}

function CorpoDetalhes({ equipe, podeApagar, aoFechar, aoSalvar }: { equipe: EquipeCompleta; podeApagar: boolean; aoFechar: () => void; aoSalvar: () => Promise<void> }) {
  const { avisar } = useToast();
  const [nome, setNome] = useState(equipe.nome);
  const [premiacao, setPremiacao] = useState(equipe.premiacao ?? '');
  const [erro, setErro] = useState<string | null>(null);
  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    if (nome.trim().length < 1) return setErro('Dê um nome pra equipe.');
    try {
      await atualizarEquipe(equipe.id, { nome: nome.trim(), premiacao: premiacao.trim() || null });
      avisar('Equipe atualizada.');
      await aoSalvar();
      aoFechar();
    } catch (err) {
      setErro(mensagemErro(err));
    }
  };
  const apagar = async () => {
    if (!window.confirm('Apagar a equipe e todas as quedas lançadas?')) return;
    try {
      await apagarEquipe(equipe.id);
      avisar('Equipe apagada.');
      aoFechar();
      await aoSalvar();
    } catch (err) {
      setErro(mensagemErro(err));
    }
  };
  return (
    <form className="form" onSubmit={(e) => void salvar(e)}>
      <label className="campo">
        <span>Nome</span>
        <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={40} />
      </label>
      <label className="campo">
        <span>Premiação</span>
        <input value={premiacao} onChange={(e) => setPremiacao(e.target.value)} maxLength={40} placeholder="Ex.: R$ 50" />
        <small>Se a equipe ganhou prêmio nessa cup.</small>
      </label>
      {erro && <p className="msg-erro" role="alert">{erro}</p>}
      <div className="folha-acoes">
        {podeApagar && (
          <button type="button" className="btn btn-perigo" onClick={() => void apagar()}>
            Apagar equipe
          </button>
        )}
        <button type="submit" className="btn btn-primario">
          Salvar
        </button>
      </div>
    </form>
  );
}

function ResumoFinal({ movimentos, membros }: { movimentos: { membro_id: string; delta: number; pr_depois: number; tipo: string }[]; membros: string[] }) {
  const { membroPorId } = useBase();
  return (
    <div className="lista">
      {membros.map((id) => {
        const meus = movimentos.filter((m) => m.membro_id === id);
        const total = meus.reduce((s, m) => s + m.delta, 0);
        return (
          <div key={id} className="linha">
            <div className="linha-corpo">
              <div className="linha-titulo">{nomeDe(membroPorId.get(id))}</div>
              <div className="linha-sub">{meus.filter((m) => m.tipo === 'partida').length} partidas contadas</div>
            </div>
            <span className="numero" style={{ fontSize: 20 }}>{formatarDelta(total)}</span>
          </div>
        );
      })}
    </div>
  );
}

function Print({ caminho }: { caminho: string }) {
  const url = useCarga(() => urlDoPrint(caminho), [caminho]);
  if (url.carregando) return <div className="esqueleto" style={{ height: 180 }} />;
  if (url.erro || !url.dados) return <p className="fraco pequeno">Não deu pra abrir o print agora.</p>;
  return (
    <a href={url.dados} target="_blank" rel="noreferrer">
      <img className="print-miniatura" src={url.dados} alt="Print do placar final" />
    </a>
  );
}

function OutrasEquipes({ equipes }: { equipes: EquipeCompleta[] }) {
  const { membroPorId } = useBase();
  return (
    <section className="secao" aria-labelledby="t-ou">
      <h2 id="t-ou">Outras equipes da org</h2>
      <div className="lista">
        {equipes.map((e) => {
          const total = e.quedas.reduce((s, q) => s + (q.pontos_cup ?? 0), 0);
          return (
            <div key={e.id} className="linha">
              <div className="linha-corpo">
                <div className="linha-titulo">{e.nome}</div>
                <div className="linha-sub">{e.membros.map((id) => nomeDe(membroPorId.get(id))).join(', ')}</div>
              </div>
              <div className="linha-fim">
                <span className="fraco pequeno">
                  {total} pts · {e.quedas.length}q
                </span>
                <span className="selo">{STATUS_EQUIPE[e.status]}</span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
