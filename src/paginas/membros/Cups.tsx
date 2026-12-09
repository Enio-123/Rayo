import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { listarEquipesDosEventos, listarEventos, minhasEquipes } from '../../lib/api';
import { inicioDoDia } from '../../lib/datas';
import { STATUS_EQUIPE } from '../../lib/rotulos';
import { useSessao } from '../../lib/sessao';
import type { Equipe, Evento } from '../../lib/tipos';
import { useCarga } from '../../lib/usarCarga';
import { LinhaEvento } from '../../ui/blocos';
import { CaixaErro, Carregando, Vazio } from '../../ui/comum';
import { FormEvento } from '../../ui/FormEvento';

export function Cups() {
  const { eu, staff } = useSessao();
  const [form, setForm] = useState(false);
  const janela = useMemo(() => {
    const hoje = inicioDoDia(new Date());
    const desde = new Date(hoje);
    desde.setDate(desde.getDate() - 30);
    const ate = new Date(hoje);
    ate.setDate(ate.getDate() + 90);
    return { desde: desde.toISOString(), ate: ate.toISOString(), hoje: hoje.getTime() };
  }, []);

  const dados = useCarga(async () => {
    const eventos = await listarEventos({ desde: janela.desde, ate: janela.ate, soCups: true });
    const [equipes, minhas] = await Promise.all([listarEquipesDosEventos(eventos.map((e) => e.id)), minhasEquipes(eu!.id)]);
    return { eventos, equipes, minhas: new Set(minhas) };
  }, [janela, eu?.id]);

  if (!eu) return null;
  const eventos = dados.dados?.eventos ?? [];
  const proximas = eventos.filter((e) => new Date(e.inicio).getTime() >= janela.hoje);
  const passadas = eventos.filter((e) => new Date(e.inicio).getTime() < janela.hoje).reverse();

  const linha = (e: Evento) => {
    const daCup = (dados.dados?.equipes ?? []).filter((x) => x.evento_id === e.id);
    const minha: Equipe | undefined = daCup.find((x) => dados.dados?.minhas.has(x.id));
    const sub = daCup.length === 0 ? 'Nenhuma equipe da org ainda' : daCup.length === 1 ? '1 equipe da org' : `${daCup.length} equipes da org`;
    return (
      <LinhaEvento
        key={e.id}
        evento={e}
        para={`/cups/${e.id}`}
        sub={sub}
        extra={minha && <span className={`selo ${minha.status === 'confirmada' ? 'selo-claro' : minha.status === 'recusada' ? 'selo-vermelho' : ''}`}>{STATUS_EQUIPE[minha.status]}</span>}
      />
    );
  };

  return (
    <div className="pagina">
      <div className="cabecalho">
        <div>
          <h1>Cups</h1>
          <p>Monte a equipe, lance as quedas no dia e mande o print pra staff confirmar o PR Rayo.</p>
        </div>
        {staff && (
          <button className="btn btn-primario" onClick={() => setForm(true)}>
            <Plus size={18} /> Nova cup
          </button>
        )}
      </div>

      {dados.erro && <CaixaErro mensagem={dados.erro} tentar={() => void dados.recarregar()} />}

      {dados.carregando ? (
        <Carregando linhas={4} />
      ) : (
        <>
          <section className="secao" aria-labelledby="t-px">
            <h2 id="t-px">Próximas</h2>
            {proximas.length ? (
              <div className="lista">{proximas.map(linha)}</div>
            ) : (
              <Vazio titulo="Nenhuma cup marcada" texto={staff ? 'Marque a próxima cup com o botão Nova cup.' : 'Quando a staff marcar a próxima cup, ela aparece aqui.'} />
            )}
          </section>
          {passadas.length > 0 && (
            <section className="secao" aria-labelledby="t-ps">
              <h2 id="t-ps">Últimos 30 dias</h2>
              <div className="lista">{passadas.map(linha)}</div>
            </section>
          )}
        </>
      )}

      <FormEvento aberta={form} tipoInicial="cup_comunidade" aoFechar={() => setForm(false)} aoSalvar={() => void dados.recarregar(true)} />
    </div>
  );
}
