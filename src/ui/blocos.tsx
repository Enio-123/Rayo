import { Link } from 'react-router-dom';
import { useBase } from '../lib/base';
import { fmtHora } from '../lib/datas';
import { FORMATOS, TIPOS_EVENTO, TIPOS_EVENTO_CURTO } from '../lib/rotulos';
import { nomeDe } from '../lib/pr';
import type { Evento, Membro } from '../lib/tipos';
import { Avatar } from './comum';

const mesCurto = new Intl.DateTimeFormat('pt-BR', { month: 'short' });

export function DataEvento({ iso }: { iso: string }) {
  const d = new Date(iso);
  return (
    <div className="evento-data" aria-hidden="true">
      <strong>{d.getDate()}</strong>
      <span>{mesCurto.format(d).replace('.', '')}</span>
    </div>
  );
}

export function SeloTipo({ tipo, curto = false }: { tipo: Evento['tipo']; curto?: boolean }) {
  const vermelho = tipo === 'cup_oficial';
  return (
    <span className={`selo${vermelho ? ' selo-vermelho' : ''}`} title={TIPOS_EVENTO[tipo]}>
      {curto ? TIPOS_EVENTO_CURTO[tipo] : TIPOS_EVENTO[tipo]}
    </span>
  );
}

/** Miolo de uma linha de evento (data, título, horário, selos). */
export function ConteudoEvento({ evento, extra, sub }: { evento: Evento; extra?: React.ReactNode; sub?: React.ReactNode }) {
  const { lineupPorId } = useBase();
  const lineup = evento.lineup_id ? lineupPorId.get(evento.lineup_id)?.nome : 'Toda a org';
  return (
    <>
      <DataEvento iso={evento.inicio} />
      <div className="linha-corpo">
        <div className="linha-titulo">{evento.titulo}</div>
        <div className="linha-sub">
          {fmtHora(evento.inicio)}
          {evento.fim ? `–${fmtHora(evento.fim)}` : ''} · {lineup}
          {evento.formato ? ` · ${FORMATOS[evento.formato]}` : ''}
        </div>
        {sub && <div className="linha-sub fraco">{sub}</div>}
      </div>
      <div className="linha-fim">
        {extra}
        <SeloTipo tipo={evento.tipo} curto />
      </div>
    </>
  );
}

export function LinhaEvento({ evento, para, extra, sub }: { evento: Evento; para?: string; extra?: React.ReactNode; sub?: React.ReactNode }) {
  const corpo = <ConteudoEvento evento={evento} extra={extra} sub={sub} />;
  return para ? (
    <Link className="linha" to={para}>
      {corpo}
    </Link>
  ) : (
    <div className="linha">{corpo}</div>
  );
}

export function NomeDivisao({ indice }: { indice: number }) {
  const { config } = useBase();
  const d = config?.divisoes[Math.min(indice, (config?.divisoes.length ?? 1) - 1)];
  return <>{d?.nome ?? '—'}</>;
}

export function LinhaMembro({ membro, posicao, mostrarLineup = true }: { membro: Membro; posicao?: number; mostrarLineup?: boolean }) {
  const { lineupPorId } = useBase();
  const lineup = membro.lineup_id ? lineupPorId.get(membro.lineup_id)?.nome : null;
  return (
    <div className="linha">
      {posicao != null && <span className={`posicao${posicao <= 3 ? ' top' : ''}`}>{posicao}</span>}
      <Avatar url={membro.avatar_url} nome={nomeDe(membro)} />
      <div className="linha-corpo">
        <div className="linha-titulo">{nomeDe(membro)}</div>
        <div className="linha-sub">
          {mostrarLineup && (lineup ?? 'Sem line-up')}
          {mostrarLineup && ' · '}
          <NomeDivisao indice={membro.divisao} />
        </div>
      </div>
      <div className="linha-fim">
        <span className="numero" style={{ fontSize: 20 }}>{membro.pr}</span>
        <span className="fraco pequeno">PR</span>
      </div>
    </div>
  );
}
