import { useMemo, useState, type FormEvent } from 'react';
import { listarMembrosCompletos, staffAtualizarMembro } from '../../lib/api';
import { useBase } from '../../lib/base';
import { fmtDataCurta } from '../../lib/datas';
import { mensagemErro } from '../../lib/erros';
import { nomeDe } from '../../lib/pr';
import { CARGOS, FUNCOES, STATUS_MEMBRO } from '../../lib/rotulos';
import { useSessao } from '../../lib/sessao';
import type { Cargo, Membro, StatusMembro } from '../../lib/tipos';
import { useCarga } from '../../lib/usarCarga';
import { Avatar, CaixaErro, Carregando, Folha, Vazio } from '../../ui/comum';
import { useToast } from '../../ui/toast';

export function MembrosStaff() {
  const { lineupPorId, recarregar: recarregarBase } = useBase();
  const dados = useCarga(() => listarMembrosCompletos(), []);
  const [busca, setBusca] = useState('');
  const [editando, setEditando] = useState<Membro | null>(null);

  const filtrados = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return (dados.dados ?? []).filter((m) => !t || [m.nick, m.discord_nome, m.epic_nick].some((x) => x?.toLowerCase().includes(t)));
  }, [dados.dados, busca]);

  if (dados.carregando) return <Carregando linhas={4} />;
  if (dados.erro) return <CaixaErro mensagem={dados.erro} tentar={() => void dados.recarregar()} />;

  const grupos: { titulo: string; lista: Membro[] }[] = [
    { titulo: 'Aguardando liberação', lista: filtrados.filter((m) => m.status === 'pendente') },
    { titulo: 'Ativos', lista: filtrados.filter((m) => m.status === 'ativo').sort((a, b) => (a.lineup_id ?? 99) - (b.lineup_id ?? 99) || nomeDe(a).localeCompare(nomeDe(b))) },
    { titulo: 'Inativos', lista: filtrados.filter((m) => m.status === 'inativo') },
  ];

  return (
    <>
      <input className="entrada" type="search" placeholder="Buscar por nick, Discord ou Epic" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar membro" />
      {grupos.map((g) =>
        g.lista.length === 0 && g.titulo !== 'Ativos' ? null : (
          <section key={g.titulo} className="secao" aria-label={g.titulo}>
            <div className="secao-titulo">
              <h2>{g.titulo}</h2>
              <span className="fraco pequeno">{g.lista.length}</span>
            </div>
            {g.lista.length === 0 ? (
              <Vazio titulo="Ninguém aqui" />
            ) : (
              <div className="lista">
                {g.lista.map((m) => (
                  <button key={m.id} className="linha" onClick={() => setEditando(m)}>
                    <Avatar url={m.avatar_url} nome={nomeDe(m)} />
                    <div className="linha-corpo">
                      <div className="linha-titulo">{nomeDe(m)}</div>
                      <div className="linha-sub">
                        {m.discord_nome ? `Discord ${m.discord_nome}` : ''}
                        {m.epic_nick ? ` · Epic ${m.epic_nick}` : ''}
                        {m.status === 'pendente' && m.entrou_em ? ` · entrou ${fmtDataCurta(m.entrou_em)}` : ''}
                      </div>
                    </div>
                    <div className="linha-fim">
                      {m.cargo !== 'jogador' && <span className="selo">{CARGOS[m.cargo]}</span>}
                      <span className="selo selo-borda">{m.lineup_id ? lineupPorId.get(m.lineup_id)?.nome ?? '—' : 'Sem line-up'}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        ),
      )}
      <Folha aberta={Boolean(editando)} titulo={editando ? nomeDe(editando) : ''} aoFechar={() => setEditando(null)}>
        {editando && (
          <EditarMembro
            membro={editando}
            aoFechar={() => setEditando(null)}
            aoSalvar={async () => {
              await dados.recarregar(true);
              await recarregarBase();
            }}
          />
        )}
      </Folha>
    </>
  );
}

function EditarMembro({ membro, aoFechar, aoSalvar }: { membro: Membro; aoFechar: () => void; aoSalvar: () => Promise<void> }) {
  const { lineups } = useBase();
  const { dono, eu } = useSessao();
  const { avisar } = useToast();
  const [status, setStatus] = useState<StatusMembro>(membro.status === 'pendente' ? 'ativo' : membro.status);
  const [lineup, setLineup] = useState(membro.lineup_id ? String(membro.lineup_id) : '');
  const [cargo, setCargo] = useState<Cargo>(membro.cargo);
  const [funcao, setFuncao] = useState(membro.funcao ?? '');
  const [nick, setNick] = useState(membro.nick ?? '');
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const protegido = !dono && (membro.cargo === 'dono' || membro.cargo === 'staff');
  const cargosPermitidos = (Object.keys(CARGOS) as Cargo[]).filter((c) => dono || (c !== 'dono' && c !== 'staff'));

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    const n = nick.trim();
    if (n && (n.length < 2 || n.length > 24)) return setErro('O nick precisa ter de 2 a 24 letras.');
    const dados: Record<string, unknown> = {};
    if (status !== membro.status) dados.status = status;
    if ((lineup ? Number(lineup) : null) !== membro.lineup_id) dados.lineup_id = lineup ? Number(lineup) : null;
    if (cargo !== membro.cargo) dados.cargo = cargo;
    if ((funcao || null) !== membro.funcao) dados.funcao = funcao || '';
    if ((n || null) !== membro.nick) dados.nick = n || null;
    if (Object.keys(dados).length === 0) return aoFechar();
    if (cargo === 'dono' && membro.cargo !== 'dono' && !window.confirm(`Dar o cargo de dono para ${nomeDe(membro)}? Dono pode escolher quem é staff.`)) return;
    setSalvando(true);
    try {
      await staffAtualizarMembro(membro.id, dados);
      avisar(membro.status === 'pendente' && status === 'ativo' ? `${nomeDe(membro)} liberado.` : 'Membro atualizado.');
      await aoSalvar();
      aoFechar();
    } catch (err) {
      setErro(mensagemErro(err));
    } finally {
      setSalvando(false);
    }
  };

  if (protegido) {
    return <p className="muted">Só o dono muda quem é staff ou dono.</p>;
  }

  return (
    <form className="form" onSubmit={(e) => void salvar(e)} noValidate>
      <p className="muted pequeno">
        {membro.discord_nome ? `Discord: ${membro.discord_nome}` : ''}
        {membro.epic_nick ? ` · Epic: ${membro.epic_nick}` : ''}
        {membro.id === eu?.id ? ' · você' : ''}
      </p>
      <div className="campos-2">
        <label className="campo">
          <span>Acesso</span>
          <select value={status} onChange={(e) => setStatus(e.target.value as StatusMembro)}>
            {(Object.keys(STATUS_MEMBRO) as StatusMembro[]).map((s) => (
              <option key={s} value={s}>
                {s === 'pendente' ? 'Pendente' : STATUS_MEMBRO[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          <span>Line-up</span>
          <select value={lineup} onChange={(e) => setLineup(e.target.value)}>
            <option value="">Sem line-up</option>
            {lineups.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nome}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="campos-2">
        <label className="campo">
          <span>Cargo</span>
          <select value={cargo} onChange={(e) => setCargo(e.target.value as Cargo)}>
            {cargosPermitidos.map((c) => (
              <option key={c} value={c}>
                {CARGOS[c]}
              </option>
            ))}
          </select>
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
      </div>
      <label className="campo">
        <span>Nick na Rayo</span>
        <input value={nick} onChange={(e) => setNick(e.target.value)} maxLength={24} />
      </label>
      {erro && <p className="msg-erro" role="alert">{erro}</p>}
      <div className="folha-acoes">
        <button type="submit" className="btn btn-primario" disabled={salvando}>
          {salvando ? 'Salvando…' : membro.status === 'pendente' && status === 'ativo' ? 'Liberar acesso' : 'Salvar'}
        </button>
      </div>
    </form>
  );
}
