import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { atualizarMeuPerfil, haDono, listarEventosPorIds, listarMovimentos, reivindicarDono } from '../../lib/api';
import { supabase } from '../../lib/supabase';
import { useBase } from '../../lib/base';
import { fmtDataCurta } from '../../lib/datas';
import { mensagemErro } from '../../lib/erros';
import { formatarDelta, nomeDe } from '../../lib/pr';
import { CARGOS, FUNCOES, STATUS_MEMBRO } from '../../lib/rotulos';
import { useSessao } from '../../lib/sessao';
import type { Funcao, Movimento } from '../../lib/tipos';
import { useCarga } from '../../lib/usarCarga';
import { Avatar, CaixaErro, Carregando, Vazio } from '../../ui/comum';
import { CartaoInstalar, CartaoPr, GraficoPr } from '../../ui/pr';
import { useToast } from '../../ui/toast';

export function Perfil() {
  const { eu, ativo, sair, recarregarEu } = useSessao();
  const { lineupPorId, recarregar } = useBase();
  if (!eu) return <Carregando linhas={3} />;

  return (
    <div className="pagina">
      <div className="cartao fila" style={{ gap: 16 }}>
        <Avatar url={eu.avatar_url} nome={nomeDe(eu)} tamanho={64} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 style={{ fontSize: 26 }}>{nomeDe(eu)}</h1>
          <p className="muted pequeno">
            {eu.discord_nome ? `Discord: ${eu.discord_nome}` : ''}
            {eu.lineup_id ? ` · ${lineupPorId.get(eu.lineup_id)?.nome ?? ''}` : ''}
          </p>
          <div className="fila" style={{ marginTop: 8 }}>
            <span className={`selo ${eu.status === 'ativo' ? '' : 'selo-vermelho'}`}>{STATUS_MEMBRO[eu.status]}</span>
            <span className="selo">{CARGOS[eu.cargo]}</span>
          </div>
        </div>
      </div>

      {!ativo && <AguardandoLiberacao />}

      <div className="colunas">
        <div className="pagina">
          <FormPerfil
            aoSalvar={async () => {
              await recarregarEu();
              await recarregar();
            }}
          />
          {ativo && <Historico />}
        </div>
        <div className="pagina">
          {ativo && <CartaoPr membro={eu} />}
          <CartaoInstalar />
          <div className="lista">
            <Link className="linha" to="/inicio">Página inicial da Rayo</Link>
            {ativo && <Link className="linha" to="/x1">Ranking x1 e desafios</Link>}
            <Link className="linha" to="/lineups">Line-ups</Link>
            <Link className="linha" to="/conquistas">Conquistas e hall da fama</Link>
          </div>
          <button className="btn btn-secundario" onClick={() => void sair()}>
            <LogOut size={18} /> Sair
          </button>
        </div>
      </div>
    </div>
  );
}

function FormPerfil({ aoSalvar }: { aoSalvar: () => Promise<void> }) {
  const { eu } = useSessao();
  const { avisar } = useToast();
  const [nick, setNick] = useState(eu?.nick ?? '');
  const [epic, setEpic] = useState(eu?.epic_nick ?? '');
  const [funcao, setFuncao] = useState<string>(eu?.funcao ?? '');
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  if (!eu) return null;

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    const n = nick.trim();
    const ep = epic.trim();
    if (n && (n.length < 2 || n.length > 24)) return setErro('O nick precisa ter de 2 a 24 letras.');
    if (ep && (ep.length < 3 || ep.length > 32)) return setErro('O nick da Epic precisa ter de 3 a 32 letras.');
    setSalvando(true);
    try {
      await atualizarMeuPerfil(eu.id, { nick: n || null, epic_nick: ep || null, funcao: (funcao || null) as Funcao | null });
      await aoSalvar();
      avisar('Perfil salvo.');
    } catch (err) {
      setErro(mensagemErro(err));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <form className="cartao form" onSubmit={(e) => void salvar(e)} noValidate>
      <h2>Seu perfil</h2>
      <label className="campo">
        <span>Nick na Rayo</span>
        <input value={nick} onChange={(e) => setNick(e.target.value)} maxLength={24} placeholder="Como a org te chama" />
        <small>É o nome que aparece no site, no ranking e nas equipes.</small>
      </label>
      <label className="campo">
        <span>Nick na Epic</span>
        <input value={epic} onChange={(e) => setEpic(e.target.value)} maxLength={32} placeholder="Seu nome no Fortnite" />
        <small>Só quem é da Rayo vê.</small>
      </label>
      <label className="campo">
        <span>Função</span>
        <select value={funcao} onChange={(e) => setFuncao(e.target.value)}>
          <option value="">Não definida</option>
          {Object.entries(FUNCOES).map(([v, t]) => (
            <option key={v} value={v}>
              {t}
            </option>
          ))}
        </select>
      </label>
      {erro && <p className="msg-erro" role="alert">{erro}</p>}
      <button className="btn btn-primario" type="submit" disabled={salvando}>
        {salvando ? 'Salvando…' : 'Salvar perfil'}
      </button>
    </form>
  );
}

function AguardandoLiberacao() {
  const { eu, recarregarEu } = useSessao();
  const { recarregar } = useBase();
  const { avisar } = useToast();
  const temDono = useCarga(() => haDono(), []);
  const [codigo, setCodigo] = useState('');
  const [erro, setErro] = useState<string | null>(null);

  const reivindicar = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    try {
      await reivindicarDono(codigo);
      avisar('Pronto: você é o dono da Rayo.');
      await recarregarEu();
      await recarregar();
    } catch (err) {
      setErro(mensagemErro(err));
    }
  };

  return (
    <>
      <div className="faixa">
        {eu?.status === 'inativo'
          ? 'Seu acesso está pausado. Fale com a staff no Discord.'
          : 'A staff precisa liberar o seu acesso. Preencha o nick e a função abaixo pra facilitar.'}
      </div>
      {temDono.dados === false && (
        <form className="cartao form" onSubmit={(e) => void reivindicar(e)}>
          <div>
            <h2>Primeiro acesso do dono</h2>
            <p className="muted pequeno" style={{ marginTop: 4 }}>
              A Rayo ainda não tem dono no site. Se você é o dono, digite o código que veio com a entrega do site. Ele só funciona uma vez.
            </p>
          </div>
          <label className="campo">
            <span>Código de dono</span>
            <input value={codigo} onChange={(e) => setCodigo(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} />
          </label>
          {erro && <p className="msg-erro" role="alert">{erro}</p>}
          <button className="btn btn-primario" type="submit" disabled={codigo.trim().length < 6}>
            Virar dono
          </button>
        </form>
      )}
    </>
  );
}

function Historico() {
  const { eu } = useSessao();
  const { config } = useBase();
  const dados = useCarga(async () => {
    const movs = await listarMovimentos(eu!.id);
    const equipeIds = [...new Set(movs.map((m) => m.equipe_id).filter(Boolean))] as string[];
    let titulos = new Map<string, string>();
    if (equipeIds.length) {
      const { data } = await supabase.from('cup_equipes').select('id,evento_id').in('id', equipeIds);
      const eq = (data ?? []) as { id: string; evento_id: string }[];
      const evs = await listarEventosPorIds([...new Set(eq.map((x) => x.evento_id))]);
      titulos = new Map(eq.map((x) => [x.id, evs.find((e) => e.id === x.evento_id)?.titulo ?? 'Cup']));
    }
    return { movs, titulos };
  }, [eu?.id, eu?.pr]);

  const movs = dados.dados?.movs ?? [];
  const recentes = useMemo(() => movs.slice(0, 40), [movs]);

  const descricao = (m: Movimento) => {
    const d = (m.detalhe ?? {}) as Record<string, unknown>;
    if (d.x1) {
      if (m.tipo === 'estorno') return 'x1 estornado pela staff';
      const res = d.resultado === 'vitoria' ? 'vitória' : 'derrota';
      return d.wo ? `x1 contra ${d.adversario}: ${res} por W.O.` : `x1 contra ${d.adversario}: ${res} ${d.placar ?? ''}`.trim();
    }
    const cup = m.equipe_id ? dados.dados?.titulos.get(m.equipe_id) ?? 'Cup' : '';
    if (m.tipo === 'partida') return `${cup} · queda ${d.queda} · ${d.colocacao}º, ${d.elims} ${d.elims === 1 ? 'kill' : 'kills'}`;
    if (m.tipo === 'estorno') return `${cup} · estornado pela staff`;
    if (m.tipo === 'temporada') return 'Temporada nova: PR pela metade';
    return 'Ajuste da staff';
  };

  return (
    <section className="secao" aria-labelledby="t-hist">
      <h2 id="t-hist">Histórico do PR</h2>
      {dados.carregando ? (
        <Carregando linhas={3} />
      ) : dados.erro ? (
        <CaixaErro mensagem={dados.erro} tentar={() => void dados.recarregar()} />
      ) : movs.length === 0 ? (
        <Vazio titulo="Sem partidas contadas" texto="Seu PR muda quando a staff confirma uma cup que você jogou ou lança um x1 seu." />
      ) : (
        <>
          <div className="cartao">
            <GraficoPr movimentos={movs} />
          </div>
          <div className="lista">
            {recentes.map((m) => (
              <div key={m.id} className="linha">
                <div className="linha-corpo">
                  <div className="linha-titulo" style={{ fontWeight: 500 }}>{descricao(m)}</div>
                  <div className="linha-sub">
                    {fmtDataCurta(m.criado_em)} · PR {m.pr_depois}
                    {config?.divisoes[m.divisao_depois] ? ` · ${config.divisoes[m.divisao_depois].nome}` : ''}
                  </div>
                </div>
                <span className={`numero ${m.delta >= 0 ? 'positivo' : 'negativo'}`} style={{ fontSize: 18 }}>
                  {formatarDelta(m.delta)}
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
