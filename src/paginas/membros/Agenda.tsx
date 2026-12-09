import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, Plus } from 'lucide-react';
import { listarEventos, listarPresencas } from '../../lib/api';
import { useBase } from '../../lib/base';
import { chaveDia, fmtHora, inicioDoDia, rotuloDia } from '../../lib/datas';
import { nomeDe } from '../../lib/pr';
import { ehCup, FORMATOS, PRESENCAS } from '../../lib/rotulos';
import { useSessao } from '../../lib/sessao';
import type { Evento, Presenca, StatusPresenca } from '../../lib/tipos';
import { useCarga } from '../../lib/usarCarga';
import { ConteudoEvento, SeloTipo } from '../../ui/blocos';
import { CaixaErro, Carregando, Folha, Segmento, Vazio } from '../../ui/comum';
import { FormEvento } from '../../ui/FormEvento';
import { ControlePresenca, resumoPresenca } from '../../ui/presenca';

type Filtro = 'minha' | 'todas';

export function Agenda() {
  const { eu, staff } = useSessao();
  const { lineupPorId, membroPorId } = useBase();
  const [filtro, setFiltro] = useState<Filtro>(eu?.lineup_id ? 'minha' : 'todas');
  const [anteriores, setAnteriores] = useState(false);
  const [aberto, setAberto] = useState<Evento | null>(null);
  const [form, setForm] = useState<{ aberto: boolean; evento: Evento | null }>({ aberto: false, evento: null });
  const [presencas, setPresencas] = useState<Presenca[]>([]);

  const janela = useMemo(() => {
    const hoje = inicioDoDia(new Date());
    const desde = new Date(hoje);
    if (anteriores) desde.setDate(desde.getDate() - 30);
    const ate = new Date(hoje);
    ate.setDate(ate.getDate() + 60);
    return { desde: desde.toISOString(), ate: ate.toISOString() };
  }, [anteriores]);

  const dados = useCarga(async () => {
    const eventos = await listarEventos(janela);
    setPresencas(await listarPresencas(eventos.map((e) => e.id)));
    return eventos;
  }, [janela]);

  if (!eu) return null;
  const visiveis = (dados.dados ?? []).filter((e) => filtro === 'todas' || !e.lineup_id || e.lineup_id === eu.lineup_id);
  const dias = new Map<string, Evento[]>();
  for (const e of visiveis) {
    const k = chaveDia(e.inicio);
    dias.set(k, [...(dias.get(k) ?? []), e]);
  }

  const mudar = (eventoId: string) => (novo: StatusPresenca | null) =>
    setPresencas((lista) => {
      const sem = lista.filter((p) => !(p.evento_id === eventoId && p.membro_id === eu.id));
      return novo ? [...sem, { evento_id: eventoId, membro_id: eu.id, status: novo }] : sem;
    });

  const minha = (id: string) => presencas.find((p) => p.evento_id === id && p.membro_id === eu.id)?.status ?? null;

  return (
    <div className="pagina">
      <div className="cabecalho">
        <div>
          <h1>Agenda</h1>
          <p>Treinos, cups e eventos. Marque se vai pra staff montar as line-ups.</p>
        </div>
        {staff && (
          <button className="btn btn-primario" onClick={() => setForm({ aberto: true, evento: null })}>
            <Plus size={18} /> Novo evento
          </button>
        )}
      </div>

      <div className="fila entre">
        {eu.lineup_id ? (
          <Segmento<Filtro>
            rotulo="Mostrar"
            valor={filtro}
            aoMudar={setFiltro}
            opcoes={[
              { valor: 'minha', texto: lineupPorId.get(eu.lineup_id)?.nome ?? 'Minha line-up' },
              { valor: 'todas', texto: 'Toda a org' },
            ]}
          />
        ) : (
          <span className="muted pequeno">Você ainda não está numa line-up. Mostrando tudo.</span>
        )}
        <button className="link" onClick={() => setAnteriores((v) => !v)}>
          {anteriores ? 'Esconder anteriores' : 'Ver últimos 30 dias'}
        </button>
      </div>

      {dados.erro && <CaixaErro mensagem={dados.erro} tentar={() => void dados.recarregar()} />}

      {dados.carregando ? (
        <Carregando linhas={4} />
      ) : visiveis.length === 0 ? (
        <Vazio
          titulo="Nada na agenda"
          texto={staff ? 'Crie o primeiro treino ou cup. Dá pra repetir toda semana.' : 'Quando a staff marcar treinos e cups, eles aparecem aqui.'}
        />
      ) : (
        [...dias.entries()].map(([k, eventos]) => (
          <section key={k} className="secao" aria-label={rotuloDia(eventos[0].inicio)}>
            <div className="dia-rotulo">{rotuloDia(eventos[0].inicio)}</div>
            <div className="lista">
              {eventos.map((e) => {
                const status = minha(e.id);
                return (
                  <button key={e.id} className="linha" onClick={() => setAberto(e)}>
                    <ConteudoEvento
                      evento={e}
                      sub={resumoPresenca(presencas.filter((p) => p.evento_id === e.id))}
                      extra={status && <span className={`selo ${status === 'nao_vou' ? 'selo-borda' : 'selo-claro'}`}>{PRESENCAS[status]}</span>}
                    />
                  </button>
                );
              })}
            </div>
          </section>
        ))
      )}

      <Folha aberta={Boolean(aberto)} titulo={aberto?.titulo ?? ''} aoFechar={() => setAberto(null)}>
        {aberto && (
          <div className="pilha">
            <div className="fila">
              <SeloTipo tipo={aberto.tipo} />
              <span className="selo">{aberto.lineup_id ? lineupPorId.get(aberto.lineup_id)?.nome : 'Toda a org'}</span>
              {aberto.formato && <span className="selo">{FORMATOS[aberto.formato]}</span>}
            </div>
            <p className="muted">
              {rotuloDia(aberto.inicio)}, {fmtHora(aberto.inicio)}
              {aberto.fim ? ` até ${fmtHora(aberto.fim)}` : ''}
              {aberto.quedas ? ` · ${aberto.quedas} quedas` : ''}
            </p>
            {aberto.descricao && <p style={{ whiteSpace: 'pre-wrap' }}>{aberto.descricao}</p>}
            <ControlePresenca eventoId={aberto.id} membroId={eu.id} atual={minha(aberto.id)} aoMudar={mudar(aberto.id)} />
            <ListaPresenca lista={presencas.filter((p) => p.evento_id === aberto.id)} nome={(id) => nomeDe(membroPorId.get(id))} />
            <div className="fila">
              {ehCup(aberto.tipo) && (
                <Link className="btn btn-primario" to={`/cups/${aberto.id}`}>
                  Abrir dia de cup
                </Link>
              )}
              {aberto.link && (
                <a className="btn btn-secundario" href={aberto.link} target="_blank" rel="noreferrer">
                  <ExternalLink size={16} /> Link
                </a>
              )}
              {staff && (
                <button
                  className="btn btn-secundario"
                  onClick={() => {
                    setForm({ aberto: true, evento: aberto });
                    setAberto(null);
                  }}
                >
                  Editar
                </button>
              )}
            </div>
          </div>
        )}
      </Folha>

      <FormEvento
        aberta={form.aberto}
        evento={form.evento}
        aoFechar={() => setForm({ aberto: false, evento: null })}
        aoSalvar={() => void dados.recarregar(true)}
      />
    </div>
  );
}

function ListaPresenca({ lista, nome }: { lista: Presenca[]; nome: (id: string) => string }) {
  if (lista.length === 0) return <p className="fraco pequeno">Ninguém respondeu ainda.</p>;
  const grupo = (s: StatusPresenca) => lista.filter((p) => p.status === s).map((p) => nome(p.membro_id)).sort();
  return (
    <div className="pilha-p pequeno">
      {(['vou', 'atraso', 'nao_vou'] as StatusPresenca[]).map((s) =>
        grupo(s).length ? (
          <p key={s}>
            <strong>{PRESENCAS[s]}:</strong> <span className="muted">{grupo(s).join(', ')}</span>
          </p>
        ) : null,
      )}
    </div>
  );
}
