import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { carregarX1Config, listarDesafiosAbertos, listarElos } from '../lib/api';
import { useBase } from '../lib/base';
import { fmtHora, rotuloDia } from '../lib/datas';
import { mensagemErro } from '../lib/erros';
import { formatarDelta, nomeDe } from '../lib/pr';
import type { Membro, ModoX1, StatusTorneio, X1Config, X1Desafio, X1Elo, X1Partida } from '../lib/tipos';
import { useCarga } from '../lib/usarCarga';
import { eloDe, LISTA_MODOS, MODOS_X1, placarDe, prazoVencido, previaX1, rankingX1 } from '../lib/x1';
import { Contador, Segmento } from './comum';

/** Troca entre o ranking do PR Rayo e o do x1. */
export function AbasRanking() {
  return (
    <nav className="segmento segmento-largo abas-ranking" aria-label="Tipo de ranking">
      <NavLink to="/ranking" end>
        PR Rayo
      </NavLink>
      <NavLink to="/x1" end>
        X1
      </NavLink>
    </nav>
  );
}

/** "amanhã às 21:30", "hoje às 09:00" ou "sáb, 12 de dez às 20:00". */
export function quandoCurto(iso: string): string {
  const dia = rotuloDia(iso);
  return `${/^(Hoje|Amanhã|Ontem)$/.test(dia) ? dia.toLowerCase() : dia} às ${fmtHora(iso)}`;
}

export const modosOpcoes = LISTA_MODOS.map((m) => ({ valor: m, texto: MODOS_X1[m] }));

const SELO_TORNEIO: Record<StatusTorneio, { texto: string; classe: string }> = {
  inscricoes: { texto: 'Inscrições', classe: 'selo selo-vermelho' },
  andamento: { texto: 'Em andamento', classe: 'selo selo-claro' },
  encerrado: { texto: 'Encerrado', classe: 'selo' },
};

export function SeloTorneio({ status }: { status: StatusTorneio }) {
  const s = SELO_TORNEIO[status];
  return <span className={s.classe}>{s.texto}</span>;
}

// ------------------------------------------------------------ Hoje

export interface DadosMeuX1 {
  cfg: X1Config | null;
  elos: X1Elo[];
  /** Só os desafios abertos em que eu estou. */
  desafios: X1Desafio[];
}

export function useMeuX1(membroId: string | undefined) {
  return useCarga(async (): Promise<DadosMeuX1> => {
    if (!membroId) return { cfg: null, elos: [], desafios: [] };
    const [cfg, elos, desafios] = await Promise.all([carregarX1Config(), listarElos(), listarDesafiosAbertos()]);
    return { cfg, elos, desafios: desafios.filter((d) => d.desafiante === membroId || d.desafiado === membroId) };
  }, [membroId]);
}

/** Faixa do Hoje quando alguém te desafiou e o prazo ainda corre (o site não manda notificação). */
export function AvisoDesafioX1({ eu, desafios }: { eu: Membro; desafios: X1Desafio[] }) {
  const { membroPorId } = useBase();
  const esperando = desafios.filter((d) => d.desafiado === eu.id && d.status === 'pendente' && !prazoVencido(d.prazo));
  if (esperando.length === 0) return null;
  const d = esperando[0];
  const texto =
    esperando.length === 1
      ? `${nomeDe(membroPorId.get(d.desafiante))} te desafiou pro x1. Aceite e escolha o modo até ${quandoCurto(d.prazo)}.`
      : `${esperando.length} desafios de x1 esperando a sua resposta.`;
  return (
    <Link to="/x1" className="faixa" style={{ textDecoration: 'none' }}>
      {texto}
    </Link>
  );
}

export function CartaoX1({ eu, dados }: { eu: Membro; dados: DadosMeuX1 }) {
  const { membroPorId } = useBase();
  if (!dados.cfg) return null;
  const meu = eloDe(eu.id, new Map(dados.elos.map((e) => [e.membro_id, e])), dados.cfg);
  const posicao = rankingX1(dados.elos, membroPorId).findIndex((l) => l.membro_id === eu.id) + 1;
  const marcados = dados.desafios.filter((d) => d.status === 'aceito' && !prazoVencido(d.prazo));
  return (
    <div className="cartao pilha" aria-label="Seu x1">
      <div className="fila entre">
        <div className="rotulo">Seu x1</div>
        {posicao > 0 && <span className="selo">{posicao}º no ranking</span>}
      </div>
      <div className="fila" style={{ alignItems: 'baseline', gap: 10 }}>
        <span className="pr-numero">{meu.elo}</span>
        <span className="muted pequeno">Elo{meu.jogos > 0 ? ` · ${meu.vitorias}V ${meu.derrotas}D` : ' · nenhum x1 ainda'}</span>
      </div>
      {marcados.map((d) => {
        const outro = membroPorId.get(d.desafiante === eu.id ? d.desafiado : d.desafiante);
        return (
          <p key={d.id} className="muted pequeno">
            x1 marcado com {nomeDe(outro)}
            {d.modo ? ` (${MODOS_X1[d.modo]})` : ''}: joguem até {quandoCurto(d.prazo)}.
          </p>
        );
      })}
      <Link className="btn btn-secundario" to="/x1">
        Abrir x1
      </Link>
    </div>
  );
}

// ------------------------------------------------------------ listas

export function LinhaPartidaX1({ partida: p, fim }: { partida: X1Partida; fim?: ReactNode }) {
  const { membroPorId } = useBase();
  const elo =
    p.delta_vencedor != null && p.delta_perdedor != null && !p.estornado_em
      ? ` · Elo ${formatarDelta(p.delta_vencedor)} / ${formatarDelta(p.delta_perdedor)}`
      : '';
  return (
    <div className="linha">
      <div className="linha-corpo">
        <div className="linha-titulo">
          {nomeDe(membroPorId.get(p.vencedor))} <span className="fraco" style={{ fontWeight: 400 }}>venceu</span> {nomeDe(membroPorId.get(p.perdedor))}
        </div>
        <div className="linha-sub">
          {rotuloDia(p.lancado_em)}
          {p.modo ? ` · ${MODOS_X1[p.modo]}` : ''}
          {p.torneio_jogo_id ? ' · torneio' : ''}
          {elo}
        </div>
        {p.estornado_em && <div className="linha-sub fraco">Estornado{p.motivo_estorno ? `: ${p.motivo_estorno}` : ''}</div>}
      </div>
      <div className="linha-fim">
        {p.estornado_em ? <span className="selo">Estornado</span> : <span className="numero" style={{ fontSize: 18 }}>{placarDe(p)}</span>}
        {fim}
      </div>
    </div>
  );
}

export function ComoFuncionaX1({ cfg }: { cfg: X1Config }) {
  return (
    <section className="secao" aria-labelledby="t-como-x1">
      <h2 id="t-como-x1">Como funciona</h2>
      <div className="cartao pilha">
        <p className="muted pequeno">
          Qualquer membro da Rayo desafia qualquer membro. Quem é desafiado tem {cfg.prazo_horas} h pra aceitar e escolher o modo: build fight, box
          fight, realistic ou zone wars. Os dois combinam no Discord e jogam dentro desse prazo.
        </p>
        <p className="muted pequeno">
          Só a staff lança o resultado. Quem não joga no prazo perde por W.O., e o W.O. conta como derrota.
        </p>
        <table className="tabela">
          <tbody>
            <tr>
              <td>Elo de quem começa</td>
              <td className="direita numero">{cfg.elo_inicial}</td>
            </tr>
            {cfg.jogos_calibracao > 0 && (
              <tr>
                <td>Pontos por x1 nos {cfg.jogos_calibracao} primeiros jogos</td>
                <td className="direita numero">até {cfg.k_calibracao}</td>
              </tr>
            )}
            <tr>
              <td>{cfg.jogos_calibracao > 0 ? 'Pontos por x1 depois disso' : 'Pontos por x1'}</td>
              <td className="direita numero">até {cfg.k_normal}</td>
            </tr>
            <tr>
              <td>PR Rayo na vitória</td>
              <td className="direita numero">{formatarDelta(cfg.pr_vitoria)}</td>
            </tr>
            <tr>
              <td>PR Rayo na derrota ou W.O.</td>
              <td className="direita numero">{formatarDelta(-cfg.pr_derrota)}</td>
            </tr>
          </tbody>
        </table>
        <p className="muted pequeno">
          Ganhar de quem tem mais Elo vale mais pontos, e perder pra quem tem menos custa mais.
          {cfg.intervalo_dias > 0 ? ` A mesma dupla pode se enfrentar de novo depois de ${cfg.intervalo_dias} ${cfg.intervalo_dias === 1 ? 'dia' : 'dias'}.` : ''} Cada
          membro pode ter até {cfg.max_abertos} {cfg.max_abertos === 1 ? 'desafio aberto' : 'desafios abertos'} ao mesmo tempo.
        </p>
        <p className="muted pequeno">
          O ranking nunca zera. No fim de cada temporada, o maior Elo entre quem fez pelo menos {Math.max(cfg.minimo_temporada, 1)} {Math.max(cfg.minimo_temporada, 1) === 1 ? 'jogo' : 'jogos'} nela entra no hall
          da fama como campeão x1. A staff também marca torneios de x1 com chave.
        </p>
      </div>
    </section>
  );
}

// ------------------------------------------------------------ formulários de resultado (staff)

export interface ResultadoX1 {
  vencedor: string;
  placarV: number | null;
  placarP: number | null;
  modo: ModoX1 | null;
  wo: boolean;
}

/** Prévia de Elo e PR pra um vencedor e um perdedor, com a conta do banco. */
function PreviaX1({ vencedor, perdedor, elos, cfg }: { vencedor: Membro | undefined; perdedor: Membro | undefined; elos: Map<string, X1Elo>; cfg: X1Config }) {
  if (!vencedor || !perdedor) return null;
  const ev = eloDe(vencedor.id, elos, cfg);
  const ep = eloDe(perdedor.id, elos, cfg);
  const d = previaX1(ev, ep, cfg);
  return (
    <div className="cartao pilha-p" style={{ background: 'var(--superficie-2)' }} aria-label="Prévia do Elo">
      <div className="rotulo">Se lançar assim</div>
      <span className="pequeno">
        {nomeDe(vencedor)}: Elo {ev.elo} → <strong>{ev.elo + d.vencedor}</strong> ({formatarDelta(d.vencedor)}) · PR {formatarDelta(cfg.pr_vitoria)}
      </span>
      <span className="pequeno">
        {nomeDe(perdedor)}: Elo {ep.elo} → <strong>{ep.elo + d.perdedor}</strong> ({formatarDelta(d.perdedor)}) · PR {formatarDelta(-cfg.pr_derrota)}
      </span>
    </div>
  );
}

export function FormResultadoX1({
  jogadorA,
  jogadorB,
  primeiroA,
  modoInicial,
  pedirModo,
  permitirWo,
  elos,
  cfg,
  rotuloBotao,
  aoEnviar,
}: {
  jogadorA: Membro | undefined;
  jogadorB: Membro | undefined;
  primeiroA: number;
  modoInicial: ModoX1 | null;
  pedirModo: boolean;
  permitirWo: boolean;
  elos: Map<string, X1Elo>;
  cfg: X1Config;
  rotuloBotao: string;
  aoEnviar: (r: ResultadoX1) => Promise<void>;
}) {
  const [vencedor, setVencedor] = useState<string | null>(null);
  const [pv, setPv] = useState(Math.min(Math.max(primeiroA, 1), 20));
  const [pp, setPp] = useState(0);
  const [wo, setWo] = useState(false);
  const [modo, setModo] = useState<ModoX1 | null>(modoInicial);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  if (!jogadorA || !jogadorB) return null;

  const v = vencedor === jogadorA.id ? jogadorA : vencedor === jogadorB.id ? jogadorB : undefined;
  const p = v ? (v.id === jogadorA.id ? jogadorB : jogadorA) : undefined;

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    if (!v) return setErro('Escolha quem ganhou.');
    if (pedirModo && !modo) return setErro('Escolha o modo que eles jogaram.');
    setOcupado(true);
    try {
      await aoEnviar({ vencedor: v.id, placarV: wo ? null : pv, placarP: wo ? null : pp, modo, wo });
    } catch (err) {
      setErro(mensagemErro(err));
      setOcupado(false);
    }
  };

  return (
    <form className="form" onSubmit={(e) => void enviar(e)}>
      <div className="pilha-p">
        <span className="rotulo">Quem ganhou?</span>
        <Segmento<string>
          rotulo="Quem ganhou"
          opcoes={[
            { valor: jogadorA.id, texto: nomeDe(jogadorA) },
            { valor: jogadorB.id, texto: nomeDe(jogadorB) },
          ]}
          valor={vencedor}
          aoMudar={setVencedor}
          largo
        />
      </div>
      {permitirWo && (
        <label className="check">
          <input type="checkbox" checked={wo} onChange={(e) => setWo(e.target.checked)} />
          <span>Foi W.O. (quem perdeu não apareceu)</span>
        </label>
      )}
      {!wo && (
        <div className="campos-2">
          <div className="campo">
            <span>Rodadas de {v ? nomeDe(v) : 'quem ganhou'}</span>
            <Contador
              rotulo="Rodadas de quem ganhou"
              valor={pv}
              min={1}
              max={20}
              aoMudar={(x) => {
                setPv(x);
                if (pp >= x) setPp(x - 1);
              }}
            />
          </div>
          <div className="campo">
            <span>Rodadas de {p ? nomeDe(p) : 'quem perdeu'}</span>
            <Contador rotulo="Rodadas de quem perdeu" valor={pp} min={0} max={pv - 1} aoMudar={setPp} />
          </div>
        </div>
      )}
      {pedirModo && (
        <div className="pilha-p">
          <span className="rotulo">Modo</span>
          <Segmento<ModoX1> rotulo="Modo jogado" opcoes={modosOpcoes} valor={modo} aoMudar={setModo} classe="segmento-modos" />
        </div>
      )}
      <PreviaX1 vencedor={v} perdedor={p} elos={elos} cfg={cfg} />
      {erro && (
        <p className="msg-erro" role="alert">
          {erro}
        </p>
      )}
      <div className="folha-acoes">
        <button type="submit" className="btn btn-primario" disabled={ocupado}>
          {ocupado ? 'Lançando…' : rotuloBotao}
        </button>
      </div>
    </form>
  );
}

/** W.O. de um desafio: quem não jogou perde como numa derrota normal. */
export function FormWoX1({
  jogadorA,
  jogadorB,
  elos,
  cfg,
  aoEnviar,
}: {
  jogadorA: Membro | undefined;
  jogadorB: Membro | undefined;
  elos: Map<string, X1Elo>;
  cfg: X1Config;
  aoEnviar: (ausente: string) => Promise<void>;
}) {
  const [ausente, setAusente] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  if (!jogadorA || !jogadorB) return null;
  const perdedor = ausente === jogadorA.id ? jogadorA : ausente === jogadorB.id ? jogadorB : undefined;
  const vencedor = perdedor ? (perdedor.id === jogadorA.id ? jogadorB : jogadorA) : undefined;

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    if (!perdedor) return setErro('Escolha quem não jogou.');
    setOcupado(true);
    try {
      await aoEnviar(perdedor.id);
    } catch (err) {
      setErro(mensagemErro(err));
      setOcupado(false);
    }
  };

  return (
    <form className="form" onSubmit={(e) => void enviar(e)}>
      <p className="muted pequeno">Quem não jogou dentro do prazo perde por W.O., com o Elo e o PR de uma derrota normal.</p>
      <div className="pilha-p">
        <span className="rotulo">Quem não jogou?</span>
        <Segmento<string>
          rotulo="Quem não jogou"
          opcoes={[
            { valor: jogadorA.id, texto: nomeDe(jogadorA) },
            { valor: jogadorB.id, texto: nomeDe(jogadorB) },
          ]}
          valor={ausente}
          aoMudar={setAusente}
          largo
        />
      </div>
      <PreviaX1 vencedor={vencedor} perdedor={perdedor} elos={elos} cfg={cfg} />
      {erro && (
        <p className="msg-erro" role="alert">
          {erro}
        </p>
      )}
      <div className="folha-acoes">
        <button type="submit" className="btn btn-perigo" disabled={ocupado}>
          {ocupado ? 'Aplicando…' : 'Aplicar W.O.'}
        </button>
      </div>
    </form>
  );
}
