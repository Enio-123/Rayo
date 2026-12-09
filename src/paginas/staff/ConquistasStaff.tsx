import { useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import { apagarConquista, criarConquista, listarConquistas } from '../../lib/api';
import { useBase } from '../../lib/base';
import { fmtDataCurta, hojeISODate } from '../../lib/datas';
import { mensagemErro } from '../../lib/erros';
import { useCarga } from '../../lib/usarCarga';
import { CaixaErro, Carregando, Vazio } from '../../ui/comum';
import { useToast } from '../../ui/toast';

export function ConquistasStaff() {
  const { lineups, lineupPorId } = useBase();
  const { avisar } = useToast();
  const dados = useCarga(() => listarConquistas(), []);
  const [titulo, setTitulo] = useState('');
  const [data, setData] = useState(hojeISODate());
  const [resultado, setResultado] = useState('');
  const [premiacao, setPremiacao] = useState('');
  const [lineup, setLineup] = useState('');
  const [link, setLink] = useState('');
  const [erro, setErro] = useState<string | null>(null);

  const salvar = async (e: FormEvent) => {
    e.preventDefault();
    setErro(null);
    if (titulo.trim().length < 2) return setErro('Dê um título, ex.: Cup da Comunidade de dezembro.');
    if (link && !/^https:\/\//.test(link.trim())) return setErro('O link precisa começar com https://');
    try {
      await criarConquista({
        titulo: titulo.trim(),
        data,
        resultado: resultado.trim() || null,
        premiacao: premiacao.trim() || null,
        lineup_id: lineup ? Number(lineup) : null,
        link: link.trim() || null,
      });
      setTitulo('');
      setResultado('');
      setPremiacao('');
      setLink('');
      avisar('Conquista registrada.');
      await dados.recarregar(true);
    } catch (err) {
      setErro(mensagemErro(err));
    }
  };

  return (
    <>
      <form className="cartao form" onSubmit={(e) => void salvar(e)} noValidate>
        <h2>Registrar conquista</h2>
        <label className="campo">
          <span>Campeonato</span>
          <input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={80} placeholder="Ex.: Copa da Comunidade de dezembro" />
        </label>
        <div className="campos-2">
          <label className="campo">
            <span>Data</span>
            <input type="date" value={data} onChange={(e) => setData(e.target.value)} />
          </label>
          <label className="campo">
            <span>Resultado</span>
            <input value={resultado} onChange={(e) => setResultado(e.target.value)} maxLength={60} placeholder="Ex.: Top 3" />
          </label>
        </div>
        <div className="campos-2">
          <label className="campo">
            <span>Line-up</span>
            <select value={lineup} onChange={(e) => setLineup(e.target.value)}>
              <option value="">Toda a org</option>
              {lineups.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.nome}
                </option>
              ))}
            </select>
          </label>
          <label className="campo">
            <span>Premiação</span>
            <input value={premiacao} onChange={(e) => setPremiacao(e.target.value)} maxLength={40} placeholder="Opcional" />
          </label>
        </div>
        <label className="campo">
          <span>Link</span>
          <input type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https:// (opcional)" />
        </label>
        {erro && <p className="msg-erro" role="alert">{erro}</p>}
        <button className="btn btn-primario" type="submit">
          Registrar
        </button>
      </form>

      <section className="secao" aria-label="Conquistas registradas">
        <h2>Registradas</h2>
        {dados.carregando ? (
          <Carregando linhas={2} />
        ) : dados.erro ? (
          <CaixaErro mensagem={dados.erro} tentar={() => void dados.recarregar()} />
        ) : dados.dados && dados.dados.length > 0 ? (
          <div className="lista">
            {dados.dados.map((c) => (
              <div key={c.id} className="linha">
                <div className="linha-corpo">
                  <div className="linha-titulo">{c.titulo}</div>
                  <div className="linha-sub">
                    {fmtDataCurta(c.data)}
                    {c.resultado ? ` · ${c.resultado}` : ''}
                    {c.lineup_id ? ` · ${lineupPorId.get(c.lineup_id)?.nome ?? ''}` : ''}
                  </div>
                </div>
                <button
                  className="btn btn-fantasma btn-icone"
                  aria-label={`Apagar ${c.titulo}`}
                  onClick={async () => {
                    if (!window.confirm('Apagar esta conquista?')) return;
                    try {
                      await apagarConquista(c.id);
                      avisar('Conquista apagada.');
                      await dados.recarregar(true);
                    } catch (err) {
                      avisar(mensagemErro(err), true);
                    }
                  }}
                >
                  <Trash2 size={18} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <Vazio titulo="Nenhuma conquista" texto="O que você registrar aqui aparece na página pública de conquistas." />
        )}
      </section>
    </>
  );
}
