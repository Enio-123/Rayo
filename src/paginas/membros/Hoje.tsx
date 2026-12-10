import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Pin } from 'lucide-react';
import { listarAvisos, listarEventos, listarPresencas } from '../../lib/api';
import { useBase } from '../../lib/base';
import { fmtDiaLongo, fmtHora, rotuloDia } from '../../lib/datas';
import { nomeDe } from '../../lib/pr';
import { ehCup, FORMATOS } from '../../lib/rotulos';
import { useSessao } from '../../lib/sessao';
import type { Presenca, StatusPresenca } from '../../lib/tipos';
import { useCarga } from '../../lib/usarCarga';
import { LinhaEvento, SeloTipo } from '../../ui/blocos';
import { CaixaErro, Carregando, Vazio } from '../../ui/comum';
import { ControlePresenca, resumoPresenca } from '../../ui/presenca';
import { CartaoInstalar, CartaoPr } from '../../ui/pr';
import { AvisoDesafioX1, CartaoX1, useMeuX1 } from '../../ui/x1';

const H3 = 3 * 3_600_000;

export function Hoje() {
  const { eu } = useSessao();
  const { lineupPorId, membroPorId } = useBase();
  const minhaLineup = eu?.lineup_id ?? null;
  const janela = useMemo(() => ({ desde: new Date(Date.now() - H3).toISOString(), ate: new Date(Date.now() + 21 * 86_400_000).toISOString() }), []);
  const [presencas, setPresencas] = useState<Presenca[] | null>(null);

  const dados = useCarga(async () => {
    const agora = Date.now();
    const [eventos, avisos] = await Promise.all([listarEventos(janela), listarAvisos()]);
    const meus = eventos.filter((e) => !e.lineup_id || e.lineup_id === minhaLineup)
      .filter((e) => (e.fim ? new Date(e.fim).getTime() : new Date(e.inicio).getTime() + H3) > agora);
    const pres = await listarPresencas(meus.slice(0, 1).map((e) => e.id));
    setPresencas(pres);
    return { eventos: meus, avisos: avisos.filter((a) => !a.lineup_id || a.lineup_id === minhaLineup) };
  }, [minhaLineup, janela]);
  const x1 = useMeuX1(eu?.id);

  if (!eu) return null;
  const proximo = dados.dados?.eventos[0];
  const depois = dados.dados?.eventos.slice(1, 4) ?? [];
  const presProximo = (presencas ?? []).filter((p) => p.evento_id === proximo?.id);
  const minha = presProximo.find((p) => p.membro_id === eu.id)?.status ?? null;

  const mudarPresenca = (novo: StatusPresenca | null) => {
    if (!proximo) return;
    setPresencas((lista) => {
      const sem = (lista ?? []).filter((p) => !(p.evento_id === proximo.id && p.membro_id === eu.id));
      return novo ? [...sem, { evento_id: proximo.id, membro_id: eu.id, status: novo }] : sem;
    });
  };

  return (
    <div className="pagina">
      <div className="cabecalho">
        <div>
          <h1>Fala, {nomeDe(eu)}</h1>
          <p>
            {fmtDiaLongo(new Date().toISOString())}
            {minhaLineup ? ` · ${lineupPorId.get(minhaLineup)?.nome ?? ''}` : ''}
          </p>
        </div>
      </div>

      {!eu.nick && (
        <Link to="/perfil" className="faixa" style={{ textDecoration: 'none' }}>
          Coloque o seu nick no perfil pra aparecer certo no ranking e nas equipes.
        </Link>
      )}

      {x1.dados && <AvisoDesafioX1 eu={eu} desafios={x1.dados.desafios} />}

      {dados.erro && <CaixaErro mensagem={dados.erro} tentar={() => void dados.recarregar()} />}

      <div className="colunas">
        <div className="pagina">
          <section className="secao" aria-labelledby="t-prox">
            <div className="secao-titulo">
              <h2 id="t-prox">Próximo compromisso</h2>
              <Link to="/agenda">Agenda</Link>
            </div>
            {dados.carregando ? (
              <Carregando linhas={2} />
            ) : proximo ? (
              <div className="cartao cartao-destaque pilha">
                <div className="fila entre">
                  <span className="rotulo">
                    {rotuloDia(proximo.inicio)} · {fmtHora(proximo.inicio)}
                    {proximo.fim ? `–${fmtHora(proximo.fim)}` : ''}
                  </span>
                  <SeloTipo tipo={proximo.tipo} />
                </div>
                <h3 style={{ fontSize: 22 }}>{proximo.titulo}</h3>
                <p className="muted pequeno">
                  {proximo.lineup_id ? lineupPorId.get(proximo.lineup_id)?.nome : 'Toda a org'}
                  {proximo.formato ? ` · ${FORMATOS[proximo.formato]}` : ''}
                  {proximo.quedas ? ` · ${proximo.quedas} quedas` : ''}
                </p>
                {proximo.descricao && <p className="pequeno">{proximo.descricao}</p>}
                <ControlePresenca eventoId={proximo.id} membroId={eu.id} atual={minha} aoMudar={mudarPresenca} />
                <p className="fraco pequeno">
                  {resumoPresenca(presProximo)}
                  {presProximo.filter((p) => p.status !== 'nao_vou').length > 0 &&
                    `: ${presProximo.filter((p) => p.status !== 'nao_vou').map((p) => nomeDe(membroPorId.get(p.membro_id))).join(', ')}`}
                </p>
                <div className="fila">
                  {ehCup(proximo.tipo) && (
                    <Link className="btn btn-primario" to={`/cups/${proximo.id}`}>
                      Abrir dia de cup
                    </Link>
                  )}
                  {proximo.link && (
                    <a className="btn btn-secundario" href={proximo.link} target="_blank" rel="noreferrer">
                      <ExternalLink size={16} /> Link
                    </a>
                  )}
                </div>
              </div>
            ) : (
              <Vazio titulo="Nada marcado" texto="Quando a staff marcar treino ou cup pra sua line-up, aparece aqui." />
            )}
            {depois.length > 0 && (
              <div className="lista">
                {depois.map((e) => (
                  <LinhaEvento key={e.id} evento={e} para={ehCup(e.tipo) ? `/cups/${e.id}` : '/agenda'} />
                ))}
              </div>
            )}
          </section>

          <section className="secao" aria-labelledby="t-av">
            <h2 id="t-av">Avisos</h2>
            {dados.carregando ? (
              <Carregando linhas={1} />
            ) : dados.dados && dados.dados.avisos.length > 0 ? (
              <div className="lista">
                {dados.dados.avisos.slice(0, 6).map((a) => (
                  <div key={a.id} className="linha" style={{ alignItems: 'flex-start' }}>
                    {a.fixado && <Pin size={16} aria-label="Fixado" style={{ marginTop: 3, color: 'var(--vermelho)' }} />}
                    <div className="linha-corpo">
                      <p style={{ whiteSpace: 'pre-wrap' }}>{a.texto}</p>
                      <div className="fraco pequeno" style={{ marginTop: 4 }}>
                        {a.lineup_id ? lineupPorId.get(a.lineup_id)?.nome : 'Toda a org'} · {rotuloDia(a.criado_em)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <Vazio titulo="Sem avisos" texto="Os avisos da staff aparecem aqui." />
            )}
          </section>
        </div>

        <div className="pagina">
          <CartaoPr membro={eu} />
          {x1.dados && <CartaoX1 eu={eu} dados={x1.dados} />}
          <CartaoInstalar />
        </div>
      </div>
    </div>
  );
}
