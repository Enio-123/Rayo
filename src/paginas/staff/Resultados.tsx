import { useState, type FormEvent } from 'react';
import {
  confirmarEquipe, estornarEquipe, listarEquipesPorStatus, listarEventosPorIds, recusarEquipe, simularPr, urlDoPrint,
  type EquipeCompleta,
} from '../../lib/api';
import { useBase } from '../../lib/base';
import { fmtDataCurta, fmtHora, rotuloDia } from '../../lib/datas';
import { mensagemErro } from '../../lib/erros';
import { formatarDelta, nomeDe } from '../../lib/pr';
import type { Evento } from '../../lib/tipos';
import { useCarga } from '../../lib/usarCarga';
import { SeloTipo } from '../../ui/blocos';
import { CaixaErro, Carregando, Folha, Vazio } from '../../ui/comum';
import { useToast } from '../../ui/toast';

export function Resultados() {
  const { recarregar: recarregarBase } = useBase();
  const dados = useCarga(async () => {
    const [pendentes, confirmadas] = await Promise.all([listarEquipesPorStatus(['enviada'], 30), listarEquipesPorStatus(['confirmada'], 12)]);
    const eventos = await listarEventosPorIds([...new Set([...pendentes, ...confirmadas].map((e) => e.evento_id))]);
    return { pendentes, confirmadas, eventos: new Map(eventos.map((e) => [e.id, e])) };
  }, []);
  const [motivo, setMotivo] = useState<{ tipo: 'recusar' | 'estornar'; equipe: EquipeCompleta } | null>(null);

  const depois = async () => {
    await dados.recarregar(true);
    await recarregarBase();
  };

  if (dados.carregando) return <Carregando linhas={3} />;
  if (dados.erro) return <CaixaErro mensagem={dados.erro} tentar={() => void dados.recarregar()} />;
  const { pendentes, confirmadas, eventos } = dados.dados!;

  return (
    <>
      <section className="secao" aria-labelledby="t-pend">
        <h2 id="t-pend">Aguardando confirmação</h2>
        {pendentes.length === 0 ? (
          <Vazio titulo="Nada pra conferir" texto="Quando uma equipe enviar o resultado de uma cup, ele aparece aqui com o print." />
        ) : (
          pendentes.map((e) => (
            <CartaoPendente key={e.id} equipe={e} evento={eventos.get(e.evento_id)} aoRecusar={() => setMotivo({ tipo: 'recusar', equipe: e })} aoConfirmar={depois} />
          ))
        )}
      </section>

      <section className="secao" aria-labelledby="t-conf">
        <h2 id="t-conf">Confirmados recentemente</h2>
        {confirmadas.length === 0 ? (
          <Vazio titulo="Nenhum resultado confirmado ainda" />
        ) : (
          <div className="lista">
            {confirmadas.map((e) => {
              const ev = eventos.get(e.evento_id);
              return (
                <div key={e.id} className="linha">
                  <div className="linha-corpo">
                    <div className="linha-titulo">{ev?.titulo ?? 'Cup'} · {e.nome}</div>
                    <div className="linha-sub">
                      {e.confirmado_em ? `Confirmado em ${fmtDataCurta(e.confirmado_em)}` : ''} · {e.quedas.length} quedas
                    </div>
                  </div>
                  <button className="btn btn-perigo btn-pequeno" onClick={() => setMotivo({ tipo: 'estornar', equipe: e })}>
                    Estornar
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <FolhaMotivo alvo={motivo} aoFechar={() => setMotivo(null)} aoFeito={depois} />
    </>
  );
}

function CartaoPendente({ equipe, evento, aoRecusar, aoConfirmar }: { equipe: EquipeCompleta; evento?: Evento; aoRecusar: () => void; aoConfirmar: () => Promise<void> }) {
  const { membroPorId } = useBase();
  const { avisar } = useToast();
  const [ocupado, setOcupado] = useState(false);
  const previa = useCarga(() => simularPr(equipe.id), [equipe.id]);
  const print = useCarga(async () => (equipe.print_path ? urlDoPrint(equipe.print_path) : null), [equipe.print_path]);
  const total = equipe.quedas.reduce((s, q) => s + (q.pontos_cup ?? 0), 0);

  const confirmar = async () => {
    if (!window.confirm(`Confirmar o resultado de ${equipe.nome}? O PR Rayo de ${equipe.membros.length} jogador(es) muda agora.`)) return;
    setOcupado(true);
    try {
      await confirmarEquipe(equipe.id);
      avisar('Resultado confirmado. PR atualizado.');
      await aoConfirmar();
    } catch (e) {
      avisar(mensagemErro(e), true);
    } finally {
      setOcupado(false);
    }
  };

  return (
    <article className="cartao pilha" aria-label={`Resultado de ${equipe.nome}`}>
      <div className="fila entre">
        <div>
          <h3 style={{ fontSize: 19 }}>{evento?.titulo ?? 'Cup'}</h3>
          <p className="muted pequeno">
            {evento ? `${rotuloDia(evento.inicio)}, ${fmtHora(evento.inicio)} · ` : ''}
            {equipe.nome}: {equipe.membros.map((id) => nomeDe(membroPorId.get(id))).join(', ')}
          </p>
        </div>
        {evento && <SeloTipo tipo={evento.tipo} />}
      </div>

      <div className="rolagem-x">
        <table className="tabela">
          <thead>
            <tr>
              <th>Queda</th>
              <th>Lugar</th>
              <th>Pontos</th>
              {equipe.membros.map((id) => (
                <th key={id} className="direita">{nomeDe(membroPorId.get(id))}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {equipe.quedas.map((q) => (
              <tr key={q.id}>
                <td>{q.numero}</td>
                <td>{q.colocacao}º</td>
                <td>{q.pontos_cup ?? '—'}</td>
                {equipe.membros.map((id) => (
                  <td key={id} className="direita">{q.elims[id] ?? 0} k</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="pequeno">
        Total: <strong>{total} pontos</strong> em {equipe.quedas.length} quedas
        {equipe.premiacao ? ` · Premiação: ${equipe.premiacao}` : ''}
      </p>

      {print.dados ? (
        <a href={print.dados} target="_blank" rel="noreferrer">
          <img className="print-miniatura" src={print.dados} alt={`Print do placar de ${equipe.nome}`} />
        </a>
      ) : print.carregando ? (
        <div className="esqueleto" style={{ height: 160 }} />
      ) : (
        <p className="msg-erro">Sem print anexado.</p>
      )}

      <div>
        <div className="rotulo" style={{ marginBottom: 6 }}>PR se confirmar</div>
        {previa.dados ? (
          <div className="fila" style={{ gap: 16 }}>
            {equipe.membros.map((id) => {
              const s = previa.dados![id];
              return s ? (
                <span key={id} className="pequeno">
                  {nomeDe(membroPorId.get(id))}: {s.antes} → <strong>{s.pr}</strong> ({formatarDelta(s.pr - s.antes)})
                </span>
              ) : null;
            })}
          </div>
        ) : previa.erro ? (
          <p className="msg-erro">{previa.erro}</p>
        ) : (
          <Carregando linhas={1} />
        )}
      </div>

      <div className="fila">
        <button className="btn btn-primario" disabled={ocupado} onClick={() => void confirmar()}>
          Confirmar e aplicar PR
        </button>
        <button className="btn btn-secundario" disabled={ocupado} onClick={aoRecusar}>
          Devolver pra correção
        </button>
      </div>
    </article>
  );
}

function FolhaMotivo({ alvo, aoFechar, aoFeito }: { alvo: { tipo: 'recusar' | 'estornar'; equipe: EquipeCompleta } | null; aoFechar: () => void; aoFeito: () => Promise<void> }) {
  const titulo = alvo?.tipo === 'estornar' ? 'Estornar resultado' : 'Devolver pra correção';
  return (
    <Folha aberta={Boolean(alvo)} titulo={titulo} aoFechar={aoFechar}>
      {alvo && <CorpoMotivo alvo={alvo} aoFechar={aoFechar} aoFeito={aoFeito} />}
    </Folha>
  );
}

function CorpoMotivo({ alvo, aoFechar, aoFeito }: { alvo: { tipo: 'recusar' | 'estornar'; equipe: EquipeCompleta }; aoFechar: () => void; aoFeito: () => Promise<void> }) {
  const { avisar } = useToast();
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (motivo.trim().length < 3) return setErro('Escreva o motivo pra equipe saber o que corrigir.');
    setOcupado(true);
    try {
      if (alvo.tipo === 'estornar') await estornarEquipe(alvo.equipe.id, motivo.trim());
      else await recusarEquipe(alvo.equipe.id, motivo.trim());
      avisar(alvo.tipo === 'estornar' ? 'Resultado estornado. O PR voltou e a equipe pode corrigir.' : 'Devolvido pra equipe corrigir.');
      aoFechar();
      await aoFeito();
    } catch (err) {
      setErro(mensagemErro(err));
    } finally {
      setOcupado(false);
    }
  };
  return (
    <form className="form" onSubmit={(e) => void enviar(e)}>
      <p className="muted pequeno">
        {alvo.tipo === 'estornar'
          ? `Tira do PR o que a cup deu pra ${alvo.equipe.nome} e devolve a equipe pra correção.`
          : `${alvo.equipe.nome} recebe o motivo e pode corrigir e mandar de novo.`}
      </p>
      <label className="campo">
        <span>Motivo</span>
        <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={300} placeholder="Ex.: na queda 3 o print mostra 12º" />
      </label>
      {erro && <p className="msg-erro" role="alert">{erro}</p>}
      <div className="folha-acoes">
        <button type="submit" className={`btn ${alvo.tipo === 'estornar' ? 'btn-perigo' : 'btn-primario'}`} disabled={ocupado}>
          {alvo.tipo === 'estornar' ? 'Estornar' : 'Devolver'}
        </button>
      </div>
    </form>
  );
}
